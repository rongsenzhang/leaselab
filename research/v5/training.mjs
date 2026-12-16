// Make a page-labelled development matrix. No blind documents are read.
import { windows } from "../../docs/signal.js";
import fs from "node:fs";
import path from "node:path";
const dir = process.argv[2];
const load = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const source = load("tests/reference4.json");
const group = (key) => ({ K: "retail", Q: "retail", S: "estate", O: "estate" })[key] || key;
for (const [id, ex] of Object.entries(load("tests/exhibits.json"))) {
  source[id] = {
    leases: [
      {
        pages: ex.pages,
        evidence: {
          holder: [ex.expected.right[1]],
          break_dates: ex.expected.timing ? [ex.expected.timing[1]] : [],
        },
      },
    ],
  };
}
Object.assign(source, load(process.argv[3]));
const out = [];
for (const [id, ex] of Object.entries(source)) {
  const file = path.join(dir, "ocr_" + id + ".json");
  if (!fs.existsSync(file)) throw Error("Missing development text " + id);
  const texts = load(file);
  for (const lease of ex.leases) {
    const [a, b] = lease.pages;
    const gold = new Set([...(lease.evidence.holder || []), ...(lease.evidence.break_dates || [])]);
    for (let p = a; p <= b; p++) {
      const rows = windows(texts[p - 1], p).map((row) => row.x);
      if (!rows.length) {
        out.push([ex.family || group(id), id, p, +gold.has(p), Array(28).fill(0)]);
        continue;
      }
      // Multiple-instance features. A labelled page need not consist wholly of useful paragraphs.
      const maxima = rows[0].map((_, j) => Math.max(...rows.map((r) => r[j])));
      out.push([ex.family || group(id), id, p, +gold.has(p), maxima]);
    }
  }
}
console.log(JSON.stringify(out));
