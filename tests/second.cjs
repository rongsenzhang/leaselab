const assert = require("node:assert/strict"),
  { chromium } = require("playwright");
(async () => {
  const url = process.argv[2];
  assert.equal(new URL(url).hostname, "127.0.0.1");
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(90000);
    await p.goto(url + "#lease");
    await p.selectOption("#engine", "expert");
    await p.click("#tryOptions");
    await p.waitForSelector("#segments button");
    await p.click("#runAll");
    await p.waitForFunction(() => document.querySelector("#stop").hidden);
    assert.match(await p.innerText("#runKind"), /35B/);
    assert.match(await p.innerText("#values"), /9 months/);
    const prev = await p.innerText("#values");
    await p.click("#discover");
    await p.waitForFunction(() => document.querySelector("#stop").hidden);
    console.log(await p.innerText("#discovered").then((t) => t.slice(0, 137)));
    assert.equal(prev, await p.innerText("#values"));
    assert((await p.locator(".secondHit").count()) > 0);
    await p.locator(".secondHit").first().click();
    await p.waitForTimeout(400);
    console.log("35B second read verified, source link opened and primary evidence unchanged");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
