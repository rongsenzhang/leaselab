// Optional. Run with Node 24 and Playwright installed in an external environment.
// Only opens the site's fictional training copy. No personal documents required.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = process.argv[2] || "https://rongsenzhang.github.io/leaselab/";
async function test(engine) {
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 950 } });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (r.method() !== "GET" || !r.url().startsWith(new URL(url).origin))
        errors.push(r.method() + " " + r.url());
    });
    await page.goto(url + "#brief");
    const click = (id) => page.locator(id).first().click();
    const onLease = () => click('nav a[href="#lease"]');
    const summary = () => page.innerText("#summary");
    await page.waitForSelector("#summary .money");
    assert.match(await summary(), /149,811.50/);
    await click('[data-y="1"]');
    assert.match(await summary(), /220,188.50/);
    await click('[data-a="231"]');
    await click('[data-seats="260"]');
    assert.match(await summary(), /Frontier/);
    await click('[data-a="235"]');
    assert.match(await page.innerText("#verdict"), /above/);
    await click("#plotToggle");
    await click('#chart button[data-seats="285"]');
    await click("#adjust");
    await page.fill("[name=c]", "91");
    await click("[type=submit]");
    assert.match(await page.innerText("#explain"), /^0 of/);
    await onLease();
    await click("#replayD");
    assert.match(await summary(), /45,000.00/);
    assert.match(await summary(), /Additional cost/);
    await onLease();
    await click("#replayBase");
    assert.match(await summary(), /149,811.50/);
    await onLease();
    await click("#exampleHold");
    assert.match(await page.innerText("#gate"), /hold/);
    await onLease();
    await click("#tryFile");
    await page.locator("#hits button").filter({ hasText: "payment ·" }).first().click();
    await page.waitForFunction(() => {
      const c = document.querySelector("canvas");
      if (!c.width) return false;
      const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] > 230 && data[i + 1] > 140 && data[i + 2] < 169) n++;
      return n > 900;
    });
    await click("#linkDoc");
    assert.equal(await page.inputValue("[name=fee]"), "");
    assert.equal(await page.isVisible("#simpleFields"), false);
    await click("#cancel");
    await click("#applyResult");
    await page.waitForSelector("#exitPlan");
    assert.match(await page.innerText("#gate"), /hold/i);
    await page.fill("#asOf", "2027-01-01");
    await page.selectOption("#delivery", "planned");
    for (const c of await page.locator("#conditionList select").all()) await c.selectOption("yes");
    assert.match(await summary(), /57,906.02/);
    assert.match(await page.innerText("#headroom4"), /24,593.98/);
    await page.selectOption("#check-vacant", "no");
    assert.match(await page.innerText("#gate"), /hold/i);
    await onLease();
    await click("#fineTune summary");
    await page.fill("#end", "1");
    await click("#filter");
    await click("#linkDoc");
    assert.equal(await page.inputValue("[name=fee]"), "");
    assert.equal(await page.isChecked("[name=sim]"), false);
    assert.equal(await page.isVisible("#copyFee"), false);
    await click("#cancel");
    await click("#closeDoc");
    await click('nav a[href="#research"]');
    await page.waitForSelector("#research button");
    for (const width of [320, 390, 768, 990, 1360]) {
      await page.setViewportSize({ width, height: 880 });
      for (const section of ["brief", "lease", "research"]) {
        await click('nav a[href="#' + section + '"]');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      "passed decision replay, source highlights, file reset, network and viewport checks",
    );
  } finally {
    await browser.close();
  }
}
(async () => {
  for (const engine of [chromium, webkit]) await test(engine);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
