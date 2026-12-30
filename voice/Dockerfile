# Диктор для роликів студії. Усе потрібне лежить в образі: після збирання інтернет не потрібен.
# Що звідки взято і на яких умовах, написано в README.md поруч.
FROM python:3.12-slim@sha256:df5f432ededef71dda688441d1e57f631b2427541ac6cce5cf65da41745d3f76 AS python

# Модель наголосів написано для PyTorch. Перетворюємо її тут, щоб самому диктору він не був потрібен.
FROM python AS stress
RUN pip install --no-cache-dir torch==2.11.0 --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir transformers==5.27.1 onnx==1.24.0 onnxruntime==1.32.0 numpy==2.6.0 \
 && pip install --no-cache-dir --no-deps naholos==0.1.0
ENV ORT_DISABLE_TELEMETRY=1
COPY make_stress.py ./
RUN python make_stress.py /stress.int8.onnx

FROM python
# Друга група ставиться без залежностей: інакше разом із нею приїдуть PyTorch і CUDA.
RUN pip install --no-cache-dir numpy==2.6.0 scipy==1.18.1 onnxruntime==1.32.0 pyloudnorm==0.2.0 marisa-trie==1.4.2 \
 && pip install --no-cache-dir --no-deps holos-tts-onnx==0.4 naholos==0.1.0 ukrainian-word-stress==2.1.0 \
    "ipa-uk @ https://github.com/patriotyk/ipa-uk/archive/3faf05ec50fd4880965b6c76f8e479a4f82117f5.zip"

# ONNX Runtime за замовчуванням шле Microsoft статистику використання.
ENV ORT_DISABLE_TELEMETRY=1

WORKDIR /app
RUN mkdir -p models/holos

# Голосова модель: одна певна версія, кожен файл звіряється за контрольною сумою.
ARG HOLOS=https://huggingface.co/patriotyk/HolosTTS/resolve/5d40fbaa99e55ebd3359a161bc86728ffdbd5c5f/onnx
ADD --chmod=644 --checksum=sha256:948e4ebcc0fac1c8a31f5804d65459275a841cffff78e75d11b4fb14ae183060 ${HOLOS}/encoder.onnx models/holos/
ADD --chmod=644 --checksum=sha256:ac5ca06e46b4e4c44670ecb94744e4f5d4214931bfb070b1c63e9f50dbe5e901 ${HOLOS}/prosody.onnx models/holos/
ADD --chmod=644 --checksum=sha256:8de4592bea18d15398a949a60ea794c3affec31845623179f5245d48e301c800 ${HOLOS}/decoder.onnx models/holos/
ADD --chmod=644 --checksum=sha256:d83ca98a93515eef8bb85276bf5ae7710f07f6da39b87be3e6fedbfca4476919 ${HOLOS}/holos_onnx.json models/holos/
# Готові голоси HolosTTS прибираємо: їхній автор пише, що взяв їх без згоди власників.
RUN python -c "import json; p='models/holos/holos_onnx.json'; m=json.load(open(p)); m['voices']=None; json.dump(m,open(p,'w'),ensure_ascii=False)"

COPY --from=stress --chmod=644 /stress.int8.onnx models/
COPY --chmod=644 server.py stress.txt voices.npz ./

USER nobody
EXPOSE 8190
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s \
  CMD python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8190/health',timeout=2)"
CMD ["python", "server.py"]
