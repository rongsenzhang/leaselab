// One uploaded file, two actual break dates, no fixed fee. Exercise the end-to-end workflow.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const url = process.argv[2] || "https://rongsenzhang.github.io/leaselab/";
const variant = process.argv[3] || "small";
const engine = process.env.WEBKIT ? webkit : chromium;
(async () => {
  const b = await engine.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1060 } }),
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(30000);
    const text = (id) => p.innerText("#" + id);
    const choose = (id, value) => p.selectOption("#" + id, value);
    const fill = (id, value) => p.fill("#" + id, value);
    const click = (id) => p.click("#" + id);
    const check = async () => {
      for (const c of await p.locator("#conditionList select").all()) await c.selectOption("yes");
    };
    const shot = async (name) => {
      if (process.env.LEASELAB_SHOTS)
        await p.screenshot({ path: path.join(process.env.LEASELAB_SHOTS, variant + "-" + name + ".png") });
    };
    await p.goto(url + "#lease");
    await choose("engine", variant);
    if (process.env.WEIGHTS) {
      await p.setInputFiles("#weightsFile", process.env.WEIGHTS);
      await p.waitForFunction(() => document.querySelector("#issue").textContent.includes("verified"));
    }
    await p.check("#learned");
    await shot("welcome");
    await p.setInputFiles("#upload", path.join(__dirname, "../docs/options.pdf"));
    await p.waitForSelector("#segments button");
    assert.match(await text("meta"), /CUAD/);
    await click("runAll");
    await p.waitForFunction(() => document.querySelector("#stop").hidden, null, { timeout: 300000 });
    assert.equal(await p.isVisible("#trouble"), false, await text("issue"));
    assert.match(await text("values"), /9 months/);
    assert.match(await text("values"), /Fee unknown/);
    await p.click("#trace summary");
    console.log((await text("receipt")).split("\n")[0]);
    await click("applyResult");
    await p.waitForSelector("#exitPlan");
    await fill("asOf", "2026-12-16");
    await choose("pickDate", "2028-03-31");
    assert.equal(await text("cutoff"), "2027-06-30");
    assert.equal(await text("headroom4"), "£16,491.79");
    assert.equal(await p.inputValue("#feeBasis"), "unknown");
    await choose("delivery", "planned");
    await check();
    assert.equal(await text("status4"), "Price unresolved");
    await choose("feeBasis", "range");
    await fill("feeLow", "10000");
    await fill("feeHigh", "25000");
    await fill("reason4", "Sensitivity bounds only");
    await check();
    assert.match(await text("range4"), /crosses/);
    assert.match(await text("gate"), /hold/i);
    await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector("#exitPlan").scrollIntoView());
    await shot("range");
    await choose("feeBasis", "formula");
    await fill("annualRent", "60000");
    await fill("factor", "3");
    await fill("reason4", "Illustrative rent multiple");
    await check();
    assert.match(await text("summary"), /1,491.79/);
    assert.match(await text("gate"), /Hypothetical/);
    await choose("check-vacant", "no");
    assert.match(await text("gate"), /hold/i);
    await choose("check-vacant", "yes");
    await fill("effective", "2027-07-01");
    await check();
    assert.match(await text("blocks4"), /late/);
    await choose("pickDate", "2029-03-31");
    assert.equal(await p.inputValue("#feeBasis"), "unknown");
    assert.equal(await p.inputValue("#reason4"), "");
    assert.equal(await p.inputValue("#factor"), "");
    assert.equal(await p.inputValue("#check-vacant"), "review");
    assert.match(await text("headroom4"), /Loss at/);
    assert.equal(await text("cutoff"), "2028-06-30");
    await p.click('[data-y="5"]');
    assert.match(await text("headroom4"), /£/);
    await p.click('[data-a="244"]');
    assert.match(await text("headroom4"), /Site limit/);
    await p.click('[data-a="235"]');
    const dl = p.waitForEvent("download");
    await click("download");
    const json = JSON.parse(require("node:fs").readFileSync(await (await dl).path(), "utf8"));
    assert.equal(json.timeline.exit, "2029-03-31");
    assert.equal(json.timeline.price, null);
    assert.deepEqual(json.frontier, [350]);
    assert.equal(json.assumptions.pdf_dates.length, 2);
    for (const width of [320, 390, 820, 1400]) {
      await p.setViewportSize({ width, height: 890 });
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    }
    await p.click("#conditionList .ref4");
    await p.waitForSelector("#pageNum");
    await p.waitForTimeout(150);
    assert.equal(await p.inputValue("#pageNum"), "2");
    await click("closeDoc");
    assert.equal(await p.isVisible("#exitPlan"), false);
    assert.deepEqual(errors, []);
    console.log(
      variant,
      engine.name(),
      "passed both dates, reference, fee range, formula, deadline, failed condition, resets, export, mobile and site limits",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
