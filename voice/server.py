"""Диктор для рекламних роликів: текст українською -> звук WAV.

Працює лише на цьому комп'ютері, без інтернету й без відеокарти.
Адреси такі самі, як у OpenAI: /health, /v1/audio/voices, /v1/audio/speech.

Шлях репліки:  текст -> наголоси -> звуки (фонеми) -> голос -> обрізати тишу -> вирівняти гучність
"""
import io
import json
import os
import re
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unicodedata import normalize

import numpy as np
import onnxruntime as ort
import pyloudnorm
from holos_onnx import HolosTTS
from ipa_uk import ipa
from naholos import Naholos
from naholos.text import chunks, encode_bytes
from scipy.ndimage import minimum_filter1d, uniform_filter1d

HERE = Path(__file__).parent
PORT = 8190
THREADS = int(os.environ.get("THREADS", "4"))
LOUDNESS = -18.0         # гучність готової репліки, LUFS
PEAK = 0.89              # вище цього рівня звук не піднімається (-1 дБ), тож не хрипить
EDGE = 0.05              # скільки тиші лишаємо на краях, секунди
MAX_TEXT = 2000          # довші тексти не приймаємо

ACUTE = "\u0301"         # знак наголосу, стоїть одразу після голосного: за́мок
VOWELS = "аеєиіїоуюя"
LETTERS = "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя"
LOOKALIKE = str.maketrans("aceiopxyABCEHIKMOPTX", "асеіорхуАВСЕНІКМОРТХ")  # латинські двійники


class BadRequest(ValueError):
    """Помилка в запиті: сервер відповість 400 і пояснить, що не так."""


# ---------------------------------------------------------------- наголоси

class Stress(Naholos):
    """Словник наголосів, а для слів на кшталт «замок» ще й невелика модель, яка читає все речення."""

    def __init__(self, options):
        super().__init__(mode="dictionary", disambiguation="plain")
        self.net = ort.InferenceSession(str(HERE / "models/stress.int8.onnx"), options,
                                        providers=["CPUExecutionProvider"])
        self.mode, self.tagger = "hybrid", self.net
        self.known = [self.rule(line) for line in (HERE / "stress.txt").read_text("utf-8").splitlines()
                      if line.strip() and not line.startswith("#")]

    @staticmethod
    def rule(line):
        """Рядок зі stress.txt («кру́жка») -> що шукати в тексті та куди ставити наголос."""
        parts = line.strip().split(ACUTE)
        places = np.cumsum([len(part) for part in parts[:-1]]).tolist()
        plain = re.escape("".join(parts))
        return re.compile(rf"(?<![\w'{ACUTE}]){plain}(?![\w'{ACUTE}])", re.I), places

    def _scores(self, texts):
        """Наскільки ймовірний наголос на кожній букві (цього чекає бібліотека naholos)."""
        result = []
        for text in texts:
            scores = [0.0] * len(text)
            for start, piece in chunks(text, 480):
                ids, last = encode_bytes(piece)
                ids = np.array([ids], dtype=np.int64)
                out = self.net.run(None, {"ids": ids, "mask": np.ones_like(ids)})[0][0]
                scores[start:start + len(last)] = out[last].tolist()
            result.append(scores)
        return result

    def __call__(self, text):
        """Наголос від людини головніший, далі йде stress.txt, решту ставить бібліотека."""
        for pattern, places in self.known:
            def mark(found):
                word = found.group(0)
                for place in reversed(places):
                    word = word[:place] + ACUTE + word[place:]
                return word
            text = pattern.sub(mark, text)
        return self.batch([text])[0]


def clean(text):
    """Зводить текст до букв, які вміє читати голос. Чого прочитати не можна, про те кажемо одразу."""
    text = normalize("NFKC", text.replace("´", ACUTE))
    text = re.sub(r"[ʼ’`‘]", "'", text)
    text = re.sub(r"[‐‑‒–—―−]", "-", text)
    text = re.sub(r"(?i)[a-z]*[а-яєіїґ][a-zа-яєіїґ']*|\b[aio]\b", lambda m: m.group(0).translate(LOOKALIKE), text)
    text = re.sub(rf"(?i)\+([{VOWELS}])", rf"\1{ACUTE}", text)     # з+амок -> за́мок
    text = re.sub(rf"(?i)([{VOWELS}])\+", rf"\1{ACUTE}", text)     # за+мок -> за́мок
    text = re.sub(rf"(?i)(?<![{VOWELS}]){ACUTE}", "", text)         # наголос буває лише на голосному
    text = re.sub(r"(?<!\w)'|'(?!\w)", " ", text)                  # апостроф лише всередині слова
    strange = sorted(set(re.findall(r"[^\W_]", re.sub(f"(?i)[{LETTERS}]", "", text))))
    if strange:
        raise BadRequest("Не вмію прочитати: " + " ".join(strange)
                         + ". Числа й назви латиницею треба писати українськими словами.")
    text = re.sub(rf"[^\w\s{ACUTE}'.,!?:;…-]", " ", text)          # лапки, дужки, емодзі
    text = re.sub(r"\s+", " ", text).strip()
    if not re.search(f"(?i)[{LETTERS}]", text):
        raise BadRequest("Немає тексту для озвучення.")
    return text if text[-1] in ".?!:" else text.rstrip(" ,;…-") + "."


def split(text, limit=160):
    """Довгий текст ділимо на частини по кілька речень, коротку репліку читаємо цілою."""
    parts = [""]
    for sentence in re.split(r"(?<=[.!?…])\s+", text):
        if parts[-1] and len(parts[-1]) + len(sentence) > limit:
            parts.append("")
        parts[-1] = (parts[-1] + " " + sentence).strip()
    return parts


# ---------------------------------------------------------------- звук

def trim(sound, rate):
    """Прибирає тишу на краях, лишає близько 50 мс і згладжує самі краї, щоб не клацало."""
    step = rate // 200                                              # шматочки по 5 мс
    level = np.sqrt(np.mean(sound[:len(sound) // step * step].reshape(-1, step) ** 2, axis=1))
    loud = np.where(level > level.max() * 0.01)[0]                  # тихіше на 40 дБ вважаємо тишею
    keep = int(EDGE * rate)
    sound = sound[max(0, loud[0] * step - keep):(loud[-1] + 1) * step + keep].copy()
    fade = np.linspace(0, 1, step)
    sound[:step] *= fade
    sound[-step:] *= fade[::-1]
    return sound


def even_out(sound, rate):
    """Однакова гучність для всіх реплік; гострі піки м'яко притискаємо, а не зрізаємо."""
    block = min(0.4, len(sound) / rate * 0.9)
    now = pyloudnorm.Meter(rate, block_size=block).integrated_loudness(sound)
    if np.isfinite(now):
        sound = sound * 10 ** ((LOUDNESS - now) / 20)
    window = rate // 100
    gain = np.minimum(1.0, PEAK / np.maximum(np.abs(sound), 1e-9))
    gain = uniform_filter1d(minimum_filter1d(gain, 2 * window + 1), window)
    return np.clip(sound * gain, -PEAK, PEAK)


def to_wav(sound, rate):
    data = io.BytesIO()
    with wave.open(data, "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(rate)
        file.writeframes((sound * 32767).round().astype("<i2").tobytes())
    return data.getvalue()


# ---------------------------------------------------------------- диктор

class Narrator:
    def __init__(self):
        options = ort.SessionOptions()
        options.intra_op_num_threads = THREADS
        options.add_session_config_entry("session.intra_op.allow_spinning", "0")
        self.stress = Stress(options)
        self.model = HolosTTS(str(HERE / "models/holos"), session_options=options)
        saved = np.load(HERE / "voices.npz")                        # відбитки голосів, найкращий перший
        self.voices = dict(zip(saved["names"].tolist(), saved["values"]))
        self.lock = threading.Lock()                                # одна репліка за раз
        self.say("Готово.", next(iter(self.voices)))                # перша репліка завжди повільніша

    def say(self, text, voice, speed=1.0):
        if voice not in self.voices:
            raise BadRequest(f"Немає голосу «{voice}». Є: {', '.join(self.voices)}.")
        if len(text) > MAX_TEXT:
            raise BadRequest(f"Текст задовгий: {len(text)} знаків, можна до {MAX_TEXT}.")
        text = clean(text)
        rate, sounds = self.model.sample_rate, []
        with self.lock:
            marked = self.stress(text)
            for part in split(marked):
                phonemes = ipa(re.sub(r" - ", ": ", part))
                sound = self.model.generate(phonemes, voice=self.voices[voice], speed=speed)
                sounds += [trim(sound.astype(np.float64), rate), np.zeros(int(0.15 * rate))]
        return to_wav(even_out(np.concatenate(sounds[:-1]), rate), rate), marked


# ---------------------------------------------------------------- відповіді на запити

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    narrator = None

    def reply(self, code, body, kind="application/json; charset=utf-8", **headers):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        for name, value in headers.items():
            self.send_header(name.replace("_", "-"), value)
        self.end_headers()
        self.wfile.write(body)

    def fail(self, code, text):
        self.reply(code, {"error": {"message": text, "type": "invalid_request_error" if code < 500 else "server_error"}})

    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/")
        if path == "/health":
            self.reply(200, {"status": "ok", "voices": len(self.narrator.voices)})
        elif path == "/v1/audio/voices":
            self.reply(200, {"voices": list(self.narrator.voices)})
        else:
            self.fail(404, "Такої адреси немає.")

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if size > 100_000:
                self.close_connection = True
                return self.fail(413, "Запит завеликий.")
            raw = self.rfile.read(size)
            if self.path.split("?")[0].rstrip("/") != "/v1/audio/speech":
                return self.fail(404, "Такої адреси немає.")
            try:
                ask = json.loads(raw)
                text, voice = ask["input"], ask["voice"]
                speed = float(ask.get("speed") or 1.0)
                assert isinstance(text, str) and isinstance(voice, str)
            except (ValueError, KeyError, TypeError, AttributeError, AssertionError):
                raise BadRequest("Потрібен JSON з полями input і voice, а speed має бути числом.")
            if ask.get("response_format", "wav") not in ("wav", None):
                raise BadRequest("Вмію віддавати лише wav.")
            if not 0.5 <= speed <= 2.0:
                raise BadRequest("Швидкість speed має бути від 0.5 до 2.")
            started = time.perf_counter()
            sound, _ = self.narrator.say(text, voice, speed)
            print(f"{voice}: {len(text)} знаків, {time.perf_counter() - started:.2f} с", flush=True)
            self.reply(200, sound, "audio/wav")
        except BadRequest as problem:
            self.fail(400, str(problem))
        except Exception as problem:                                # noqa: BLE001 — сервер має жити далі
            print("помилка:", repr(problem), flush=True)
            self.fail(500, "Не вдалося озвучити репліку.")

    def log_message(self, *_):
        pass                                                        # тексти реклами в журнал не пишемо


if __name__ == "__main__":
    began = time.perf_counter()
    Handler.narrator = Narrator()
    print(f"Готово за {time.perf_counter() - began:.1f} с. Голоси: {', '.join(Handler.narrator.voices)}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
