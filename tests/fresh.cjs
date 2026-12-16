// Local blind-test driver. Inputs are whole PDFs only. No label file is read.
// Use a running serve.py origin. Browser weights can be supplied offline.
// Fresh, separate browser contexts for each model. The result has no quotations.
const { chromium } = require("playwright");
const path = require("node:path"),
  fs = require("node:fs");
const home = process.env.HOME + "/.cache/qmul-leaselab/v4";
const url = process.env.LEASELAB_URL || "http://127.0.0.1:51887/";
const variant = process.env.READER || "small";
const out = process.env.REPORT;
async function run() {
  if (new URL(url).hostname !== "127.0.0.1") throw Error("Local origin only");
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    await p.goto(url + "#lease");
    await p.evaluate(() => {
      document.querySelector("#upload").onchange = null;
    });
    const browser = variant === "small" || variant === "medium";
    if (browser) {
      await p.selectOption("#engine", variant);
      const weights =
        process.env.WEIGHTS || (variant === "small" ? home + "/../v3/test.gguf" : home + "/medium.gguf");
      await p.setInputFiles("#weightsFile", weights);
      await p.waitForFunction(() => document.querySelector("#issue").textContent.includes("verified"));
    }
    const records = [];
    for (const file of process.argv.slice(2)) {
      await p.setInputFiles("#upload", file);
      const record = await p.evaluate(
        async ({ variant, browser }) => {
          const { inspect } = await import("./inspect.js"),
            { extractCandidates } = await import("./clauses.js"),
            { extractTerms } = await import("./terms.js");
          const { runQwen, release } = await import("./inference.js"),
            { readInstrument } = await import("./analysis.js");
          const token = browser ? null : (await (await fetch("/engine.json")).json()).token;
          const ask = browser
            ? runQwen
            : async (request) => {
                const reply = await fetch("/select", {
                  method: "POST",
                  headers: { "Content-Type": "application/json", "X-LeaseLab": token },
                  body: JSON.stringify({ rows: request.rows, role: request.role, kind: variant }),
                });
                if (!reply.ok) throw Error("No validated response");
                return reply.json();
              };
          const doc = await inspect(document.querySelector("#upload").files[0]);
          const record = {
            sha256: doc.hash,
            model: variant,
            pages: doc.pages,
            initial: doc.sections.map((x) => [x.start, x.end]),
            ocr: [],
            leases: [],
          };
          if (
            doc.imagePages > 0 &&
            doc.imagePages <= 160 &&
            (!doc.sections.length || doc.imagePages >= doc.pages * 0.66)
          ) {
            try {
              record.ocr = await doc.recover(() => {}, new AbortController().signal);
            } catch {
              record.ocrError = true;
            }
          }
          for (const section of doc.sections) {
            const { start, end } = section;
            const text = doc.pageTexts;
            const terms = extractTerms(text, start, end);
            const selection = extractCandidates(text, start, end);
            const entry = {
              pages: [start, end],
              dates: terms.dates.map((x) => [x.value, x.page]),
              conditions: terms.conditions.map((x) => [x.key, x.page]),
              service: terms.service.map((x) => x.page),
              feeKind: terms.feeKind,
              rolling: !!terms.rolling,
              dateReview: terms.dateReview.map((t) => t.page),
            };
            record.leases.push(entry);
            if (selection.blocking || !selection.items.length) {
              entry.hold = true;
              continue;
            }
            try {
              const r = await readInstrument(doc, section, selection, ask, () => {});
              entry.values = r.values;
              entry.other = r.other?.values;
              entry.choices = r.choices;
              entry.provenance = Object.fromEntries(
                Object.entries(r.hits).map(([k, h]) => [k, h.filter((x) => x.chosen).map((x) => x.page)]),
              );
              entry.ms = r.meta.inferenceMs + (r.other?.meta.inferenceMs || 0);
              entry.heldFee =
                !!r.ocr ||
                !!r.other ||
                !["tenant", "both"].includes(r.values.right) ||
                terms.feeKind !== "unknown" ||
                !r.values.payment;
            } catch (e) {
              entry.error = String(e.message).slice(0, 100);
            }
          }
          await doc.destroy();
          if (browser) await release();
          return record;
        },
        { variant, browser },
      );
      record.id = path.basename(file, ".pdf");
      records.push(record);
      if (out) fs.writeFileSync(out, JSON.stringify(records, null, 2));
      console.log(record.id, variant, "processed");
    }
    if (!out) console.log(JSON.stringify(records));
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exit(1);
});
