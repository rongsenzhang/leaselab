// Optional browser integration check. Install Playwright in an external environment.
// node tests/sections.cjs [--ocr] [--recover] [local PDF paths...]
// --recover applies the browser OCR pass to sparse pages of the supplied PDFs.
// No test PDFs are served by HTTP.
// For --ocr set PYTHON to an interpreter with PyMuPDF installed.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const docs = path.join(__dirname, "..", "docs");
const modules = [
  "/ranker.js",
  "/inspect.js",
  "/sections.js",
  "/vendor/pdf.min.mjs",
  "/vendor/pdf.worker.min.mjs",
];
modules.push("/vendor/ocr/jbig2_nowasm_fallback.js", "/vendor/ocr/openjpeg_nowasm_fallback.js");
const ocr = process.argv.includes("--ocr");
const recover = process.argv.includes("--recover");
const assets = ["worker.min.js", "tesseract-core-lstm.js", "tesseract-core-lstm.wasm", "eng.traineddata"].map(
  (name) => "/vendor/ocr/" + name,
);
const server = http.createServer((req, res) => {
  res.setHeader(
    "Content-Security-Policy",
    ocr || recover
      ? "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'; object-src 'none'"
      : "default-src 'self'; worker-src 'self'; connect-src 'none'; object-src 'none'",
  );
  if (req.url === "/") {
    res.setHeader("Content-Type", "text/html");
    return res.end("<!doctype html><input type=file><canvas></canvas>");
  }
  if (
    req.method !== "GET" ||
    !(modules.includes(req.url) || ((ocr || recover) && assets.includes(req.url)))
  ) {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader(
    "Content-Type",
    req.url.endsWith(".wasm")
      ? "application/wasm"
      : req.url.endsWith(".traineddata")
        ? "application/octet-stream"
        : "text/javascript",
  );
  res.end(fs.readFileSync(path.join(docs, req.url)));
});

function rasterFixture(mode) {
  const code = [
    "import sys, pymupdf as pdf",
    "src, dst = pdf.open('example.pdf'), pdf.open()",
    "mode = sys.argv[1]",
    "if mode != 'over':",
    "    for pg in src:",
    "        rect = pg.rect",
    "        image = pg.get_pixmap(matrix=pdf.Matrix(2.5,2.5), alpha=False)",
    "        page = dst.new_page(width=rect.width, height=rect.height)",
    "        page.insert_image(rect, pixmap=image)",
    "        if mode == 'footer': page.insert_text((20, rect.height-10), 'Certified copy. Please retain the registry notes page for your records.', fontsize=8)",
    "for _ in range(161 if mode == 'over' else 1): dst.new_page()",
    "sys.stdout.buffer.write(dst.tobytes(deflate=True))",
  ].join("\n");
  const buffer = require("node:child_process").execFileSync(
    process.env.PYTHON || "python3",
    ["-c", code, mode],
    { cwd: docs },
  );
  return { name: "scan.pdf", mimeType: "application/pdf", buffer };
}

async function checkScan(tab) {
  const input = tab.locator("input");
  await input.setInputFiles(rasterFixture("over"));
  await tab.evaluate(async () => {
    const { inspect } = await import("/inspect.js");
    const pdf = await inspect(document.querySelector("input").files[0]);
    try {
      await pdf.recover();
      throw Error("Accepted too many sparse pages");
    } catch (e) {
      if (!(e instanceof RangeError) || !e.message.includes("160")) throw e;
    }
    await pdf.destroy();
  });
  await input.setInputFiles(rasterFixture("footer"));
  await tab.evaluate(async () => {
    const { inspect } = await import("/inspect.js");
    const pdf = await inspect(document.querySelector("input").files[0]);
    if (pdf.imagePages !== 3 || !pdf.pageTexts[0].includes("Certified copy"))
      throw Error("Repeated footer concealed scanned lease pages");
    await pdf.destroy();
  });
  await input.setInputFiles(rasterFixture("scan"));
  const result = await tab.evaluate(async () => {
    const { inspect } = await import("/inspect.js");
    const pdf = await inspect(document.querySelector("input").files[0]);
    const { pageTexts, sections, hits, ocrPages, span, render } = pdf;
    if (pdf.imagePages !== 3 || hits.length) throw Error("Raster fixture contains unexpected text");
    const cancel = new AbortController();
    try {
      await pdf.recover((done) => {
        if (done === 1) cancel.abort();
      }, cancel.signal);
      throw Error("Cancellation ignored");
    } catch (e) {
      if (e.name !== "AbortError") throw e;
    }
    if (pageTexts.some(Boolean) || hits.length || ocrPages.length) throw Error("Partial OCR was committed");
    const progress = [];
    const recovered = await pdf.recover((done, total) => progress.push([done, total]));
    const canvas = document.querySelector("canvas");
    if (!pageTexts[0].includes("31 March 2028") || !pageTexts[1].includes("nine months"))
      throw Error("OCR text changed");
    const start = pageTexts[1].indexOf("£82,500");
    const selected = span(2, start, start + 7);
    for (const hit of [hits[0], selected]) {
      await render(hit, canvas);
      const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      let yellow = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 230 && pixels[i + 1] > 160 && pixels[i + 1] < 240 && pixels[i + 2] < 200) yellow++;
      }
      if (yellow < 100) throw Error("No OCR highlight");
    }
    const report = {
      recovered,
      ocrPages: [...ocrPages],
      pending: pdf.sparsePages,
      progress,
      confidence: sections[0].confidence,
      quote: selected.text,
    };
    await pdf.destroy();
    return report;
  });
  assert.deepEqual(result, {
    recovered: [1, 2],
    ocrPages: [1, 2],
    pending: [3],
    progress: [
      [0, 3],
      [1, 3],
      [2, 3],
      [3, 3],
    ],
    confidence: "review",
    quote: "£82,500",
  });
}

async function test(engine, origin) {
  const browser = await engine.launch({ headless: true });
  try {
    const tab = await browser.newPage();
    const errors = [];
    let allowOcr = false;
    tab.on("pageerror", (e) => errors.push(e.message));
    await tab.route("**/*", (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (
        req.method() === "GET" &&
        url.origin === origin &&
        (["/", ...modules].includes(url.pathname) || (allowOcr && assets.includes(url.pathname)))
      ) {
        return route.continue();
      }
      errors.push("Unexpected request");
      return route.abort();
    });
    await tab.goto(origin);
    const sources = [
      path.join(docs, "example.pdf"),
      ...process.argv.slice(2).filter((x) => !["--ocr", "--recover"].includes(x)),
    ];
    for (const [i, file] of sources.entries()) {
      allowOcr = i > 0 && recover;
      await tab.locator("input").setInputFiles(file);
      const output = await tab.evaluate(async (runOcr) => {
        const { inspect } = await import("/inspect.js");
        const pdf = await inspect(document.querySelector("input").files[0]);
        const { pages, pageTexts, sections, render, span } = pdf;
        if (runOcr) await pdf.recover();
        const summary = { pages, ranges: sections.map((s) => [s.start, s.end, s.confidence]) };
        if (runOcr) {
          summary.recovered = pdf.ocrPages.length;
          summary.sparse = pdf.sparsePages;
        }
        if (pageTexts.length !== pages) throw Error("Text page mismatch");
        const canvas = document.querySelector("canvas");
        let last = 0;
        for (const { start, end } of sections) {
          if (start <= last || end < start || end > pages) throw Error("Invalid range");
          last = end;
          const page = pageTexts[start - 1];
          const found = /\b(?:lease|tenant|landlord)\b/i.exec(page);
          if (!found) continue;
          const hit = span(start, found.index, found.index + found[0].length);
          if (hit.text !== found[0]) throw Error("Wrong span slice");
          await render({ ...hit }, canvas);
          const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
          let yellow = 0;
          for (let j = 0; j < pixels.length; j += 4) {
            if (pixels[j] > 220 && pixels[j + 1] > 170 && pixels[j + 1] < 240 && pixels[j + 2] < 200)
              yellow++;
          }
          if (yellow < 10) throw Error("Missing highlight");
        }
        for (const range of [
          [0, 0, 1],
          [1, -1, 0],
          [1, 0, 0],
          [1, 0, pageTexts[0].length + 1],
        ]) {
          try {
            span(...range);
            throw Error("Accepted invalid span");
          } catch (error) {
            if (!(error instanceof RangeError)) throw error;
          }
        }
        await pdf.destroy();
        if (pageTexts.length) throw Error("Text retained after close");
        return summary;
      }, allowOcr);
      if (i === 0) assert.deepEqual(output.ranges, [[1, output.pages, "high"]]);
      console.log(engine.name(), "Input", i, output);
    }
    if (ocr) {
      allowOcr = true;
      await checkScan(tab);
      console.log(engine.name(), "OCR, cancellation, page cap and unread page checks passed");
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

server.listen(0, "127.0.0.1", async () => {
  try {
    const origin = "http://127.0.0.1:" + server.address().port;
    for (const engine of [chromium, webkit]) await test(engine, origin);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
