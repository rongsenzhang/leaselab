#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
rt="$HOME/.cache/qmul-leaselab"
if [[ ! -x "$rt/venv/bin/python" || ! -f "$rt/model/model.safetensors" ]]; then
  echo "Run setup.command first to restore the runtime and model."
  exit 1
fi
export PATH="$rt/venv/bin:$PATH" HF_HUB_OFFLINE=1 TOKENIZERS_PARALLELISM=false
export JUPYTER_CONFIG_DIR="$rt/config" JUPYTER_RUNTIME_DIR="$rt/runtime" JUPYTER_PREFER_ENV_PATH=1
mkdir -p "$JUPYTER_CONFIG_DIR" "$JUPYTER_RUNTIME_DIR"
chmod 700 "$JUPYTER_RUNTIME_DIR"
exec "$rt/venv/bin/python" -m jupyterlab --ServerApp.ip=127.0.0.1 --ServerApp.root_dir="$PWD" LeaseLab.ipynb --ServerApp.allow_remote_access=False --ServerApp.port=8895 "$@"
