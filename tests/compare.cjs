// Regression for two live models disagreeing on the same public V clause.
// Run with a Mac bridge, and WEIGHTS set to the pinned browser 0.6B GGUF.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
async function main() {
  const [url, file] = process.argv.slice(2);
  assert.equal(new URL(url).hostname, "127.0.0.1");
  assert.equal(
    createHash("sha256").update(readFileSync(file)).digest("hex"),
    require("./reference4.json").V.sha256,
  );
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1380, height: 980 } });
    p.setDefaultTimeout(90000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const text = (id) => p.innerText("#" + id);
    const run = async () => {
      await p.click("#runAll");
      await p.waitForFunction(() => document.querySelector("#stop").hidden);
      assert.equal(await p.isVisible("#trouble"), false, await text("issue"));
      console.log(await text("runKind"), await text("compareReadings"));
    };
    await p.goto(url + "#lease");
    await p.selectOption("#engine", "expert");
    await p.setInputFiles("#upload", file);
    await p.waitForSelector('[data-scope="1-15"]');
    await run();
    assert.match(await text("compareReadings"), /Unconfirmed · 3 months/);
    assert.match(await text("termEvidence"), /giving notice/);
    await p.click("#applyResult");
    await p.waitForSelector("#exitPlan");
    assert.equal(await p.inputValue("#months"), "");
    assert.equal(await p.inputValue("#exitDate"), "");
    assert.equal(await text("cutoff"), "Review");
    await p.click('nav a[href="#lease"]');
    await p.selectOption("#engine", "small");
    if (process.env.WEIGHTS) {
      await p.setInputFiles("#weightsFile", process.env.WEIGHTS);
      await p.waitForFunction(() => document.querySelector("#issue").textContent.includes("verified"));
    }
    await run();
    for (const match of [/35B/, /0\.6B/, /unresolved/, /3 months/])
      assert.match(await text("compareReadings"), match);
    await p.evaluate(() => document.querySelector("#resultCard").scrollIntoView());
    if (process.env.LEASELAB_SHOTS)
      await p.screenshot({ path: process.env.LEASELAB_SHOTS + "/difference.png" });
    await p.click("#compareReadings .ref4");
    await p.waitForFunction(() => document.querySelector("#pageNum").value === "3");
    await p.click("#applyResult");
    await p.waitForSelector("#exitPlan");
    assert.equal(await p.inputValue("#months"), "3");
    assert.equal(await p.inputValue("#exitDate"), "");
    assert.equal(await text("cutoff"), "Review");
    assert.match(await text("gate"), /hold/i);
    await p.click('nav a[href="#lease"]');
    await p.click("#closeDoc");
    assert.equal(await p.textContent("#compareReadings"), "");
    assert.deepEqual(errors, []);
    console.log("V passed independent model runs, original page, no invented cut-off and PDF reset.");
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
