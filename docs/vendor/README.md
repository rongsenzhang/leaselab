# PDF.js 6.5.438

Both module files come from `legacy/build/` in the [pdfjs-dist 6.5.438 npm tarball](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz). The legacy browser build includes compatibility polyfills. The worker and the main module must be updated together. The original Apache 2.0 [license](LICENSE) and module notices are included.

The tarball was checked against the npm registry integrity field before extraction.

```
sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==
```

In each module LeaseLab replaces the sole core-js dynamic global fallback `Function("return this")()` with `globalThis` and adds a modification notice. This removes dynamic code construction even from that fallback path. No viewer, scripting sandbox, remote font service, or external CDN is required at runtime.

SHA-256 of the local module files

```
8db06fc1e3f67c5b6559c52b94f637b83a86edf5ffbb4a30ab34376ecf6d2da4  vendor/pdf.min.mjs
40fb9346f7fd8bbe6da54dc82a383888bb908ddcef332ee7654033a60fe36f66  vendor/pdf.worker.min.mjs
```
