#!/usr/bin/env bash
# Виконується на орендованому сервері: ставить ComfyUI з моделями студії й тримає його запущеним.
# Сюди його надсилає scripts/gpu.ts разом із models.txt. Хід видно в ~/setup.log.
set -Eeuo pipefail
say() { echo "[$SECONDS с] $*"; }
trap 'say "НЕ ВИЙШЛО: рядок $LINENO"' ERR
cd ~

COMFY=v0.50.0
PROXY=0.2.0
# Для перевірки без відеокарти: TORCH=cpu FLAGS=--cpu
TORCH=${TORCH:-cu130}
FLAGS=${FLAGS:-}

[ "$TORCH" = cpu ] || nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv,noheader
SUDO=$(command -v sudo || true)
export DEBIAN_FRONTEND=noninteractive
apt() { $SUDO apt-get -o DPkg::Lock::Timeout=600 "$@" >>apt.log 2>&1; }
apt update -qq
apt install -y -qq git curl wget build-essential python3-venv python3-dev libgl1 libglib2.0-0
say "системні програми є"

python3 -m venv tool
tool/bin/pip install -q uv 'huggingface_hub>=1' >pip.log 2>&1
export PATH=~/tool/bin:$PATH HF_XET_HIGH_PERFORMANCE=1 HF_HUB_DISABLE_PROGRESS_BARS=1 UV_HTTP_TIMEOUT=600
[ -d ComfyUI ] || git -c advice.detachedHead=false clone -q --depth 1 --branch "$COMFY" https://github.com/Comfy-Org/ComfyUI

# Файл стає на місце лише цілим: ComfyUI не має побачити недокачаного.
take() {
  local folder=ComfyUI/models/$1 repo=${2%%/resolve/*} inside=${2#*/resolve/main/}
  local name=${2##*/}
  [ -f "$folder/$name" ] && return
  mkdir -p "$folder" "hf/$name"
  if hf download "$repo" "$inside" --local-dir "hf/$name" >>hf.log 2>&1; then
    mv "hf/$name/$inside" "$folder/$name"
  else
    wget -nv -c -O "hf/$name.part" "https://huggingface.co/$2" >>hf.log 2>&1
    mv "hf/$name.part" "$folder/$name"
  fi
  say "модель $name"
}
waiting=()
while read -r folder file; do
  take "$folder" "$file" &
  waiting+=($!)
done <models.txt

uv venv -q --allow-existing ComfyUI/.venv
export VIRTUAL_ENV=~/ComfyUI/.venv
uv pip install -q torch torchvision torchaudio --index-url "https://download.pytorch.org/whl/$TORCH"
uv pip install -q -r ComfyUI/requirements.txt "comfy-api-proxy==$PROXY"
say "ComfyUI $COMFY встановлено"
for one in "${waiting[@]}"; do wait "$one"; done
say "моделі на місці"

# Обидві програми слухають лише сам сервер. Якщо котрась упаде, підніметься знову.
export PATH=$VIRTUAL_ENV/bin:$PATH
keep() {
  local log=$1
  shift
  while :; do
    "$@" >>"$log" 2>&1 || true
    echo "--- перезапуск ---" >>"$log"
    sleep 2
  done
}
(cd ComfyUI && keep ~/comfy.log python main.py --disable-all-custom-nodes --disable-partner-nodes $FLAGS) &
keep ~/proxy.log comfy-api-proxy run --state-dir ~/comfy-proxy &
for one in 127.0.0.1:8188/system_stats 127.0.0.1:8189/api/v2/health; do
  curl -fsS -o /dev/null --retry 180 --retry-delay 1 --retry-all-errors "http://$one" 2>>curl.log
done
say "ГОТОВО"
wait
