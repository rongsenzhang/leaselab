// Genuine cold browser run. With no local server or saved trace, download the
// pinned ~397 MB model, analyse two generated leases, then test source isolation.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = process.argv[2] || "https://rongsenzhang.github.io/leaselab/";
async function test(engine) {
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 950 } });
    page.setDefaultTimeout(15000);
    const errors = [],
      external = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (r.method() !== "GET") errors.push(r.method() + " " + u.host);
      if (u.origin !== new URL(url).origin && u.protocol === "https:") {
        external.push(u.hostname);
        if (!/(^|\.)(hf\.co|huggingface\.co)$/.test(u.hostname)) errors.push("Unexpected host " + u.hostname);
      }
    });
    const click = async (s) => page.locator(s).first().click();
    const txt = (s) => page.innerText(s);
    const shot = async (name) => {
      if (process.env.LEASELAB_SHOTS)
        await page.screenshot({ path: process.env.LEASELAB_SHOTS + "/" + engine.name() + name + ".png" });
    };
    await page.goto(url + "#lease");
    await page.waitForSelector("#tryPair");
    await page.evaluate(() => document.fonts.ready);
    await shot("start");
    if (process.env.MEDIUM) await page.selectOption("#engine", "medium");
    await click("#tryPair");
    await page.waitForSelector('#segments [data-scope="3-4"]');
    assert.equal(await page.locator("#segments button").count(), 2);
    await shot("before");
    await click("#runAll");
    await page.waitForFunction(
      () => !document.getElementById("stop").hidden || !document.getElementById("trouble").hidden,
    );
    await page.waitForFunction(() => document.getElementById("stop").hidden, null, { timeout: 300000 });
    assert.equal(await page.isVisible("#trouble"), false, await txt("#issue"));
    assert.equal(
      await page.locator("#segments button").filter({ hasText: "Live result" }).count(),
      2,
      await txt("#segments"),
    );
    assert.match(await txt("#values"), /82,500/);
    assert.match(await txt("#values"), /9 months/);
    assert.match(await txt("#values"), /2028-03-31/);
    await page.evaluate(() => document.getElementById("reading").scrollIntoView());
    await shot("result");
    await click("#trace summary");
    console.log(engine.name(), (await txt("#receipt")).split("\n")[0], external);
    await click("[data-result=payment]");
    assert.equal(await page.inputValue("#pageNum"), "2");
    await page.waitForFunction(() => {
      const c = document.getElementById("paper");
      if (!c.width) return false;
      const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] > 230 && data[i + 1] > 140 && data[i + 2] < 169) n++;
      return n > 900;
    });
    await click("#applyResult");
    await page.waitForSelector("#exitPlan");
    assert.match(await txt("#gate"), /hold/i);
    await page.fill("#asOf", "2027-01-01");
    await page.selectOption("#delivery", "planned");
    for (const c of await page.locator("#conditionList select").all()) await c.selectOption("yes");
    assert.match(await txt("#gate"), /hypothetical/i);
    assert.match(await txt("#summary"), /57,906.02/);
    await page.fill("#effective", "2027-07-01");
    assert.match(await txt("#blocks4"), /late/);
    assert.match(await txt("#gate"), /hold/i);
    await click('nav a[href="#lease"]');
    await click('[data-scope="3-4"]');
    assert.match(await txt("#values"), /285,000/);
    assert.match(await txt("#values"), /6 months/);
    await click("#linkDoc");
    assert.equal(await page.inputValue("[name=fee]"), "");
    assert.equal(await page.isChecked("[name=sim]"), false);
    await click("#cancel");
    await click("#applyResult");
    await page.waitForSelector("#exitPlan");
    await page.fill("#asOf", "2027-01-01");
    assert.equal(await page.inputValue("#check-rent"), "review");
    assert.match(await txt("#feeBasis"), /285,000/);
    assert.match(await txt("#headroom4"), /Loss at/);
    assert.match(await txt("#summary"), /Additional cost/);
    await click('nav a[href="#lease"]');
    await click("#fineTune summary");
    await page.fill("#start", "1");
    await click("#filter");
    assert.match(await txt("#modelState"), /combines/);
    await click("#closeDoc");
    await click('nav a[href="#brief"]');
    assert.match(await txt("#gate"), /hold/);
    assert.deepEqual(errors, []);
    assert(external.includes("huggingface.co"));
    console.log(
      engine.name(),
      "live inference, scope separation, both fees, three sites and network checks passed",
    );
  } finally {
    await browser.close();
  }
}
test(process.argv[3] === "webkit" ? webkit : chromium).catch((e) => {
  console.error(e);
  process.exit(1);
});
