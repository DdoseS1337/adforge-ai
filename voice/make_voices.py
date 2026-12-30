"""Одноразово: відбитки голосів для HolosTTS -> voices.npz.

Голоси беремо лише з відкритих записів opentts-uk: lada, mykyta, oleksa, tetiana мають ліцензію Apache-2.0
(голос kateryna там некомерційний, його не чіпаємо). Відбиток голосу це 256 чисел, самих записів сервер не містить.
Запуск у контейнері з holos-tts 0.4, torch і torchaudio 2.11, librosa, pyarrow:
    python make_voices.py <тека opentts-uk> <voice_encoder.pt> <voices.npz>
"""
import io
import sys

import librosa
import numpy as np
import pyarrow.parquet as pq
import soundfile as sf
from holos.models import VoiceEncoder

DATA, ENCODER, OUT = sys.argv[1:]
# Яку частину записів брати: 0 це найрівніші за тоном репліки, 1 найжвавіші.
# Порядок має значення: перший голос сервер показує як найкращий.
VOICES = {"oleksa": (.82, .97), "tetiana": (.45, .75), "mykyta": (.82, .97)}


def liveliness(sound):
    """Розмах тону в півтонах: наскільки жваво прочитано репліку."""
    tone = librosa.yin(sound, fmin=65, fmax=500, sr=24000, frame_length=1920, hop_length=480)
    level = librosa.feature.rms(y=sound, frame_length=1920, hop_length=480)[0][:len(tone)]
    tone = tone[(level > level.max() * 0.15) & (tone > 70) & (tone < 480)]
    return float(np.ptp(np.percentile(12 * np.log2(tone / np.median(tone)), [10, 90]))) if len(tone) > 20 else 0.0


encoder = VoiceEncoder(ENCODER, device="cpu")
prints = []
for voice, (low, high) in VOICES.items():
    clips = []
    for part in ("validation", "test"):
        for row in pq.read_table(f"{DATA}/voices/{voice}/{part}.parquet").to_pylist():
            if (row["cer"] or 0) <= 0.02 and 3 <= row["duration"] <= 8:      # лише чисто прочитані
                sound, rate = sf.read(io.BytesIO(row["audio"]["bytes"]), dtype="float32", always_2d=True)
                clips.append(librosa.resample(sound[:, 0], orig_sr=rate, target_sr=24000))
    clips.sort(key=liveliness)
    sample = []
    for clip in clips[int(len(clips) * low):int(len(clips) * high)]:
        sample += [clip, np.zeros(2880, dtype=np.float32)]
        if sum(map(len, sample)) >= 45 * 24000:                              # досить 45 секунд
            break
    sf.write("/tmp/sample.wav", np.concatenate(sample), 24000)
    prints.append(encoder("/tmp/sample.wav", max_sec=60).squeeze(0).numpy().astype(np.float32))
np.savez(OUT, names=np.array(list(VOICES)), values=np.stack(prints))
