#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
rt="$HOME/.cache/qmul-leaselab"
if [[ ! -x "$rt/venv/bin/python" || ! -f "$rt/model/model.safetensors" ]]; then
  echo 'Run setup.command first on an Apple silicon Mac.'
  exit 1
fi
export HF_HUB_OFFLINE=1 TOKENIZERS_PARALLELISM=false
exec "$rt/venv/bin/python" serve.py "$@"
