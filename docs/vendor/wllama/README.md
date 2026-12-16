# In-browser inference runtime

Unmodified release files from [wllama](https://github.com/ngxson/wllama), an MIT-licensed browser binding for llama.cpp. See [LICENCE](LICENCE). The package tarballs are pinned to 4.1.0.

| npm package | Path in tarball after package/ | Local name |
|---|---|---|
| [@wllama/wllama](https://registry.npmjs.org/@wllama/wllama/-/wllama-4.1.0.tgz) | esm/index.min.js | wllama.js |
| same | esm/wasm/wllama.wasm | wllama.wasm |
| [@wllama/wllama-compat](https://registry.npmjs.org/@wllama/wllama-compat/-/wllama-compat-4.1.0.tgz) | wasm/wllama.wasm | compat.wasm |

npm SHA-512 digests in base64, main package first

```
xth8DsL5/pxqZXf48TiY7Y+kRz/mmpxe8DMwuxeid8Mbzj5NoymuLVk4NpAlHxg2R8eD3bcFJv/IIVqGlF8HxQ==
GeFY0QcMf96UJowP1vXGGT5Les1ImEKfZLTvu8lqB5BXjckXxW1F4DmuG4iV7tERR+UZ257cHqCjnt13wvGIAw==
```

The application separately fetches the [Qwen3 0.6B Q4_K_M GGUF](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/tree/50968a4468ef4233ed78cd7c3de230dd1d61a56b) on demand. The [base model](https://huggingface.co/Qwen/Qwen3-0.6B) uses Apache 2.0. The weights are excluded from Git. [inference.js](../../inference.js) checks the model size and SHA-256 before loading it. The single-threaded CPU path works without cross-origin isolation.

The larger option is [Qwen3 1.7B Q4_K_M GGUF](https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/tree/d7f544eead698dbd1f15126ef60b45a1e1933222), based on [Qwen3 1.7B](https://huggingface.co/Qwen/Qwen3-1.7B). It uses a separate cache key and pinned digest. The file is 1,107,409,472 bytes.
