const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path");
(async () => {
  const browser = await chromium.launch(),
    mode = process.argv[3] || "small";
  const p = await browser.newPage({ viewport: { width: 1440, height: 980 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  try {
    const shot = async (name) => {
      if (process.env.LEASELAB_SHOTS)
        await p.screenshot({ path: path.join(process.env.LEASELAB_SHOTS, mode + "-" + name + ".png") });
    };
    await p.goto(process.argv[2] + "#lease");
    await p.selectOption("#engine", mode);
    if (process.env.WEIGHTS) {
      await p.setInputFiles("#weightsFile", process.env.WEIGHTS);
      await p.waitForFunction(() => document.querySelector("#issue").textContent.includes("verified"));
    }
    await p.check("#learned");
    await shot("home");
    await p.click("#tryTime");
    await p.waitForSelector("#segments button");
    await p.click("#runAll");
    await p.waitForFunction(() => document.querySelector("#stop").hidden, null, { timeout: 300000 });
    assert.equal(await p.isVisible("#trouble"), false, await p.innerText("#issue"));
    await p.locator("#chronology").scrollIntoViewIfNeeded();
    const report = await p.innerText("#chronology");
    console.log(report);
    assert.match(report, /2025-04-01/);
    assert.match(report, /36 months/);
    assert.match(report, /2028-04-01/);
    assert.ok((await p.locator("#chronology .path5 .ref4").count()) >= 2);
    await shot("proof");
    await p.click("#applyResult");
    await p.waitForSelector("#exitPlan");
    assert.equal(await p.inputValue("#pickDate"), "");
    await p.fill("#asOf", "2026-12-16");
    await p.selectOption("#pickDate", "2028-04-01");
    assert.equal(await p.innerText("#cutoff"), "2027-07-01");
    assert.equal(await p.inputValue("#feeBasis"), "unknown");
    await p.setViewportSize({ width: 375, height: 760 });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await shot("phone");
    assert.deepEqual(errors, []);
    console.log("PASS", mode, await p.innerText("#cutoff"));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
