"""Fetch pinned MLX safetensors and tokenisation files for the optional local reader."""

import concurrent.futures, hashlib, os, subprocess, json
from pathlib import Path

MODEL = "mlx-community/Qwen3.6-35B-A3B-4bit"
REV = "38740b847e4cb78f352aba30aa41c76e08e6eb46"
ROOT = Path.home() / ".cache/qmul-leaselab/v4/expert"


def matches(p, entry):
    if not p.is_file() or p.stat().st_size != entry["size"]:
        return False
    with p.open("rb") as f:
        if "lfs" in entry:
            return (
                hashlib.file_digest(f, "sha256").hexdigest() == entry["lfs"]["sha256"]
            )
        return (
            hashlib.sha1(f"blob {p.stat().st_size}\0".encode() + f.read()).hexdigest()
            == entry["blobId"]
        )


def fetch(entry):
    name = entry["rfilename"]
    if Path(name).name != name or not name.endswith(
        (".safetensors", ".json", ".jinja")
    ):
        return
    p = ROOT / name
    if matches(p, entry):
        return
    part = ROOT / (name + ".part")
    if not matches(part, entry):
        if part.exists() and part.stat().st_size >= entry["size"]:
            part.unlink()
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--retry",
                "5",
                "--retry-all-errors",
                "--connect-timeout",
                "25",
                "--speed-limit",
                "20000",
                "--speed-time",
                "70",
                "-C",
                "-",
                "-o",
                str(part),
                f"https://huggingface.co/{MODEL}/resolve/{REV}/{name}",
            ],
            check=True,
        )
    if not matches(part, entry):
        raise ValueError("Digest mismatch " + name)
    part.replace(p)
    print("Verified", name, flush=True)


def main():
    ROOT.mkdir(exist_ok=True, parents=True)
    meta = json.loads(
        subprocess.check_output(
            [
                "curl",
                "-fsSL",
                f"https://huggingface.co/api/models/{MODEL}/revision/{REV}?blobs=true",
            ]
        )
    )
    if meta["sha"] != REV:
        raise ValueError("Revision mismatch")
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        list(pool.map(fetch, meta["siblings"]))
    (ROOT / "verified.txt").write_text(REV)


if __name__ == "__main__":
    main()
