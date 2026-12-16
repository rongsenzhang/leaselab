// Evaluate only the placement of tenant grant pages in the keyword search pane.
// This private, loopback-only harness never serves a PDF or stores extracted text.
const { chromium } = require("playwright");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const docs = path.resolve(__dirname, "../../docs");
const samples = require("./leases.json");
const file = (k) =>
  path.resolve(__dirname, "../../private", k < "E" ? "challenge" : "v3_challenge", k + ".pdf");
const hash = (data) => createHash("sha256").update(data).digest("hex");
const ranker = fs.readFileSync(path.join(__dirname, "ranker.js"));
const check = require("./validation.json");
assert.equal(hash(ranker), check.ranker_sha256);
const app = fs.readFileSync(path.join(docs, "inspect.js"), "utf-8");
assert(app.includes("useLearned"), "Audit requires an explicit choice of ranking method.");
assert.equal(hash(fs.readFileSync(path.join(docs, "ranker.js"))), check.ranker_sha256);
const allow = new Set([
  "/sections.js",
  "/vendor/pdf.min.mjs",
  "/vendor/pdf.worker.min.mjs",
  ...[
    "jbig2_nowasm_fallback.js",
    "openjpeg_nowasm_fallback.js",
    "worker.min.js",
    "tesseract-core-lstm.js",
    "tesseract-core-lstm.wasm",
    "eng.traineddata",
  ].map((name) => "/vendor/ocr/" + name),
]);
function start() {
  const server = http.createServer((req, res) => {
    const name = req.url;
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'; object-src 'none'",
    );
    if (req.method !== "GET") {
      res.writeHead(405);
      return res.end();
    }
    if (name === "/") {
      res.setHeader("Content-Type", "text/html");
      return res.end("<!DOCTYPE html><input type=file>");
    }
    res.setHeader(
      "Content-Type",
      name.endsWith(".wasm")
        ? "application/wasm"
        : name.endsWith(".traineddata")
          ? "application/octet-stream"
          : "text/javascript",
    );
    if (name === "/ranker.js") return res.end(ranker);
    if (name === "/inspect.js") return res.end(app);
    if (!allow.has(name)) {
      res.writeHead(404);
      return res.end();
    }
    res.end(fs.readFileSync(path.join(docs, name)));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}
async function measure(browser, ablate) {
  const server = await start();
  const page = await browser.newPage();
  try {
    await page.goto("http://127.0.0.1:" + server.address().port + "/");
    const report = {};
    for (const [key, data] of Object.entries(samples)) {
      assert.equal(hash(fs.readFileSync(file(key))), data.sha256);
      await page.setInputFiles("input", file(key));
      const pages = await page.evaluate(
        async ({ ocr, useLearned }) => {
          const { inspect } = await import("./inspect.js");
          const doc = await inspect(document.querySelector("input").files[0], () => {}, useLearned);
          if (ocr) await doc.recover();
          const result = doc.hits.map((x) => x.page);
          await doc.destroy();
          return result;
        },
        { ocr: key === "F", useLearned: !ablate },
      );
      for (const [i, t] of data.targets.entries()) {
        const [a, b] = t.range;
        // Only after ranking and taking the application-wide top 80 do we
        // filter to the reference interval, in the same order as the UI.
        const view = pages.filter((n) => a <= n && n <= b);
        const pos = (n) => (view.includes(n) ? view.indexOf(n) + 1 : null);
        const label = key + (data.targets.length === 1 ? "" : i + 1);
        report[label] = { retained: view.length, tenant: pos(t.tenant_page) };
        if (t.landlord_page) report[label].landlord = pos(t.landlord_page);
        console.log(ablate ? "baseline" : "combined", label, report[label]);
      }
    }
    const ranks = Object.values(report).map((x) => x.tenant ?? Infinity);
    return {
      cases: report,
      hit1: ranks.filter((x) => x === 1).length,
      hit3: ranks.filter((x) => x <= 3).length,
      total: ranks.length,
      mrr: Number((ranks.reduce((a, b) => a + 1 / b, 0) / ranks.length).toFixed(6)),
    };
  } finally {
    await page.close();
    server.close();
  }
}
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const [baseline, combined] = await Promise.all([measure(browser, true), measure(browser, false)]);
    const result = { ranker_sha256: hash(ranker), engine: browser.version(), baseline, combined };
    fs.writeFileSync(path.resolve(__dirname, "lease-test.json"), JSON.stringify(result, null, 2) + "\n");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
