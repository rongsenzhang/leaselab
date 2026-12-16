// Live, browser-only regression using public input N from reference4.json.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const file = process.argv[2];
const url = process.argv[3] || "https://rongsenzhang.github.io/leaselab/";
async function main() {
  assert.equal(
    createHash("sha256").update(readFileSync(file)).digest("hex"),
    require("./reference4.json").N.sha256,
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1060 } });
    page.setDefaultTimeout(180000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (r.method() !== "GET" || r.postData()) errors.push(r.method() + " " + u.hostname);
      if (
        u.origin !== new URL(url).origin &&
        /^https?:$/.test(u.protocol) &&
        !/(^|\.)(hf\.co|huggingface\.co)$/.test(u.hostname)
      )
        errors.push("Unexpected host " + u.hostname);
    });
    const text = (s) => page.innerText("#" + s);
    const click = (s) => page.click("#" + s);
    const settle = async () => {
      await page.waitForFunction(() => document.querySelector("#stop").hidden, null, { timeout: 300000 });
      assert.equal(await page.isVisible("#trouble"), false, await text("issue"));
    };
    await page.goto(url + "#lease");
    await page.setInputFiles("#upload", file);
    await page.waitForSelector("#reading");
    await click("ocr");
    await settle();
    console.log(await text("pdfState"), await text("segments"));
    assert.equal(await page.locator("#segments button").count(), 1);
    assert.equal(await page.getAttribute("#segments button", "data-scope"), "1-52");
    await click("runAll");
    await settle();
    console.log(await text("values"), await text("termEvidence"));
    assert.match(await text("values"), /Tenant/);
    assert.match(await text("values"), /6 months/);
    assert.match(await text("values"), /2030-10-01/);
    assert.match(await text("values"), /Fee unknown/);
    await page.click("#trace summary");
    console.log((await text("receipt")).split("\n")[0]);
    await click("applyResult");
    await page.waitForSelector("#exitPlan");
    await page.fill("#asOf", "2026-12-16");
    await page.click('[data-y="5"]');
    assert.equal(await text("cutoff"), "2030-04-01");
    assert.equal(await page.inputValue("#feeBasis"), "unknown");
    await page.selectOption("#delivery", "planned");
    for (const k of ["rent", "vacant", "compliance"])
      assert.equal(await page.inputValue("#check-" + k), "review");
    for (const c of await page.locator("#conditionList select").all()) await c.selectOption("yes");
    assert.match(await text("status4"), /Price unresolved/);
    assert.match(await text("headroom4"), /Loss at/);
    console.log(await text("days4"), await text("headroom4"), await text("gate"));
    await page.selectOption("#check-vacant", "no");
    assert.match(await text("blocks4"), /Failed/);
    await page.evaluate(() => document.querySelector("#exitPlan").scrollIntoView());
    if (process.env.LEASELAB_SHOTS)
      await page.screenshot({ path: process.env.LEASELAB_SHOTS + "/scan-N.png" });
    await page.click("#conditionList .ref4");
    await page.waitForFunction(() => /^(28|29)$/.test(document.querySelector("#pageNum").value), null, {
      timeout: 5000,
    });
    assert.deepEqual(errors, []);
    console.log(
      "N passed scan, boundaries, live evidence, unknown price, five-year case, condition and source link. Only GET requests.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
