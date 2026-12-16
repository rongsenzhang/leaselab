# Optional English OCR

LeaseLab uses the versioned Tesseract.js worker protocol for local page recognition. The worker, WebAssembly and English weights load from this directory only after the reviewer requests OCR. The browser sends each page image to a dedicated local worker. No hosted recognition service or persistent OCR cache is used.

| Files | Upstream source | Licence |
| --- | --- | --- |
| `worker.min.js` | [Tesseract.js 7.0.0](https://registry.npmjs.org/tesseract.js/-/tesseract.js-7.0.0.tgz) | [Apache 2.0](LICENSE-worker.md) and [bundled notices](worker.min.js.LICENSE.txt) |
| `tesseract-core-lstm.js`, `tesseract-core-lstm.wasm` | [Tesseract.js-core 7.0.0](https://registry.npmjs.org/tesseract.js-core/-/tesseract.js-core-7.0.0.tgz) | [Apache 2.0](LICENSE-core) |
| `eng.traineddata` | [Tesseract English fast model](https://github.com/tesseract-ocr/tessdata_fast/blob/main/eng.traineddata) | [Apache 2.0](LICENSE-eng) |

Both npm archives were checked against their registry SHA-512 integrity values. The worker includes a modification notice. LeaseLab replaced the two legacy dynamic code fallbacks for the global object and regenerator runtime with `globalThis` access. The non-SIMD LSTM core and the model file are unmodified. A same-origin script and connection policy with `wasm-unsafe-eval` allows the WebAssembly engine to run without enabling JavaScript string evaluation.

Verify the bundled runtime files by running `shasum -a 256` on each file.

```
bdbc2be7167c82a9fdc6808e1e32307bd2895cb428c8ffd1cb26809cc4e41700  worker.min.js
6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85  tesseract-core-lstm.js
66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3  tesseract-core-lstm.wasm
7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2  eng.traineddata
```

## PDF image rendering

The two optional JavaScript image decoders come from the `wasm/` directory of the same [PDF.js 6.5.438 archive](../README.md) as the PDF worker. These files may load when displaying a PDF that uses fax masks, JBIG2 or JPEG 2000, even without OCR. They enable the original image to be read and rendered. Both files are unmodified.

- The CCITT/JBIG2 decoder includes [PDF.js notices](LICENSE_PDFJS_JBIG2) and [JBIG2 licensing terms](LICENSE_JBIG2).
- The JPEG 2000 decoder includes [PDF.js notices](LICENSE_PDFJS_OPENJPEG) and [OpenJPEG licensing terms](LICENSE_OPENJPEG).

```
70150223396487e1ccfef7eac61fc780074ad7fcc9e843b702a8a3bc23107494  jbig2_nowasm_fallback.js
2855f1590e7fd7abbbf204cd13a5c09d30c92fe2c9313fb72b64aa763fe8b4f3  openjpeg_nowasm_fallback.js
```
