#!/bin/zsh
# Rebuild the local environment on an Apple silicon Mac. No contract is uploaded.
set -euo pipefail
cd "${0:A:h}"
rt="$HOME/.cache/qmul-leaselab"
mkdir -p "$rt/model"
if [[ "$(uname -m)" != arm64 ]]; then
 echo "Fresh MLX inference needs Apple silicon. Use the online brief on other devices."
 exit 1
fi
if [[ ! -x "$rt/venv/bin/python" ]]; then
  base="${LEASELAB_PYTHON:-$(command -v python3.12 || true)}"
  if [[ ! -x "$base" ]]; then echo "Install Python 3.12 or set LEASELAB_PYTHON"; exit 1; fi
  "$base" -m venv "$rt/venv"
fi
"$rt/venv/bin/python" -m pip install --disable-pip-version-check -r requirements-lock.txt
baseurl="https://huggingface.co/mlx-community/Qwen3-4B-Instruct-2507-4bit/resolve/50d427756c6b1b2fe0c0a10f67fbda1fc8e82c1b"
while read -r digest name; do
  f="$rt/model/$name"
  if [[ -f "$f" && "$(shasum -a 256 "$f" | cut -c1-64)" == "$digest" ]]; then continue; fi
  echo "Downloading $name"
  curl -fSL --retry 3 --max-time 1200 "$baseurl/$name" -o "$f.part"
  [[ "$(shasum -a 256 "$f.part" | cut -c1-64)" == "$digest" ]] || { echo "Checksum failed: $name"; exit 1; }
  mv "$f.part" "$f"
done < tools/model.sha256
echo "LeaseLab is ready. Run Open_Notebook.command."
