// Whole-file comparison. No answers, page ranges, supplied text, filenames in prompts, or retries.
// Start the unmodified V4 bridge and V5 bridge on separate loopback ports.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { chromium } = require("playwright");
const out = process.env.REPORT,
  old = process.env.BASELINE === "1",
  url = process.env.LEASELAB_URL;
const mode = process.env.READER || "expert";
async function main() {
  if (!out || fs.existsSync(out) || new URL(url).hostname !== "127.0.0.1")
    throw Error("Choose a new report and a loopback service");
  const browser = await chromium.launch();
  const all = process.argv.slice(2),
    records = new Array(all.length);
  if (!all.length) throw Error("Whole PDFs required");
  try {
    let at = 0;
    async function worker() {
      const p = await browser.newPage();
      p.setDefaultTimeout(180000);
      await p.goto(url + "#lease");
      await p.evaluate(() => {
        document.querySelector("#upload").onchange = null;
      });
      if (mode !== "expert") {
        await p.selectOption("#engine", mode);
        await p.setInputFiles("#weightsFile", process.env.WEIGHTS);
        await p.waitForFunction(() => document.querySelector("#issue").textContent.includes("verified"));
      }
      while (at < all.length) {
        const index = at++,
          file = all[index],
          id = path.basename(file, ".pdf"),
          sha256 = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
        let result;
        try {
          await p.setInputFiles("#upload", file);
          result = await p.evaluate(
            async ({ mode, old }) => {
              const { inspect } = await import("./inspect.js");
              const { extractCandidates } = await import("./clauses.js"),
                { extractTerms } = await import("./terms.js");
              const { readInstrument } = await import("./analysis.js"),
                { runQwen, release } = await import("./inference.js");
              const api = mode === "expert" ? await (await fetch("/engine.json")).json() : null;
              const ask = api
                ? async (req) => {
                    const res = await fetch("/select", {
                      method: "POST",
                      headers: { "Content-Type": "application/json", "X-LeaseLab": api.token },
                      body: JSON.stringify({ role: req.role, rows: req.rows, kind: "expert" }),
                    });
                    if (!res.ok) throw Error("Selection failed");
                    return res.json();
                  }
                : runQwen;
              const doc = await inspect(document.querySelector("#upload").files[0]);
              const record = { pages: doc.pages, hash: doc.hash, ocr: 0, leases: [] };
              try {
                if (
                  doc.imagePages > 0 &&
                  doc.imagePages <= 160 &&
                  (!doc.sections.length || doc.imagePages >= doc.pages * 0.66)
                ) {
                  try {
                    record.ocr = (await doc.recover(() => {}, new AbortController().signal)).length;
                  } catch {
                    record.ocrError = true;
                  }
                }
                for (const s of doc.sections) {
                  const entry = { pages: [s.start, s.end], dates: [] };
                  record.leases.push(entry);
                  try {
                    const terms = extractTerms(doc.pageTexts, s.start, s.end);
                    let r;
                    if (old) {
                      const sel = extractCandidates(doc.pageTexts, s.start, s.end);
                      if (sel.blocking || !sel.items.length) {
                        entry.hold = true;
                        continue;
                      }
                      r = await readInstrument(doc, s, sel, ask, () => {});
                    } else {
                      const { analyseScope } = await import("./chronology.js");
                      const resp = await analyseScope(
                        doc,
                        s,
                        ask,
                        () => {},
                        new AbortController().signal,
                        api,
                      );
                      if (!resp.result) {
                        entry.hold = true;
                        if (resp.failed) entry.failed = true;
                        continue;
                      }
                      r = resp.result;
                    }
                    entry.holder =
                      r.other?.values?.right === "landlord" && r.values.right === "tenant"
                        ? "both"
                        : r.values.right || null;
                    entry.months = r.values.notice ?? null;
                    entry.ownerMonths =
                      r.other?.values?.notice ??
                      (["both", "landlord"].includes(entry.holder) ? entry.months : null);
                    entry.periodPages = r.hits.notice.filter((h) => h.chosen).map((h) => h.page);
                    entry.grantPages = r.hits.right.filter((h) => h.chosen).map((h) => h.page);
                    entry.fee = r.values.payment ?? null;
                    entry.kind = old
                      ? terms.rolling
                        ? "rolling"
                        : terms.dates.length
                          ? "fixed"
                          : "unresolved"
                      : r.calendar.kind;
                    const tenant = ["both", "tenant"].includes(r.values.right);
                    const candidates = old ? (tenant && !terms.rolling ? terms.dates : []) : r.calendar.items;
                    entry.dates = candidates.map((x) => ({
                      value: x.value,
                      page: x.page,
                      method: x.method || "literal",
                      anchor: x.anchor?.page,
                      anchorValue: x.anchor?.value,
                      months: x.months,
                      offset: x.offset,
                      visual: !!x.photograph,
                      cutoff: x.cutoff,
                      strict: x.strict,
                    }));
                    if (!old) {
                      entry.broader = !!r.broader;
                      entry.ranked = r.calendar.ranked;
                      entry.failed = !!r.calendar.failed;
                      entry.semantic = r.calendar.semantic;
                    }
                  } catch (e) {
                    entry.error = e.name;
                  }
                }
              } finally {
                await doc.destroy();
                if (!api) await release();
              }
              return record;
            },
            { mode, old },
          );
          if (result.hash !== sha256) throw Error("Hash mismatch");
          delete result.hash;
        } catch (e) {
          result = { error: e.name, leases: [] };
        }
        records[index] = { id, sha256, mode, version: old ? 4 : 5, ...result };
        fs.writeFileSync(out, JSON.stringify(records.filter(Boolean), null, 2) + "\n");
        console.log(id, "sealed");
      }
      await p.close();
    }
    await Promise.all(Array.from({ length: Math.min(all.length, mode === "expert" ? 2 : 1) }, worker));
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
