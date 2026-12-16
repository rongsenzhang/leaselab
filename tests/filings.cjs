// Supply unchanged public filings from V3_AUDIT.md as local files, in any order.
// This drives only the live site controls. Expected values never enter the app.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const cases = {
  "362c89b343534feac62206254a348d2d15289dd31bc88a6ac7569c58fc02208a": {
    id: "J",
    sections: ["308-347"],
    notice: 9,
    date: "2022-02-17",
    definition: 318,
    amount: "55,378",
    saving: "199,622",
  },
  "2c8bf725e3b3a2da0b124c04fda19a8fa4b65e715fce990033ee6481dc03e6d9": {
    id: "H",
    sections: ["598-643", "644-701"],
    notice: 9,
    date: "2018-07-22",
    landlord: true,
  },
  ccb676d4db387320748e294f9fd0941047cfb58d21d56e19ecab4375389ad366: {
    id: "E",
    sections: ["120-184"],
    notice: 6,
  },
  "67debf6776957ab4c6c2ff4b23318a9bbba0849426502b877f9ea5415f8a8b98": {
    id: "F",
    sections: ["1-24"],
    notice: 3,
    scan: true,
  },
};
const url = process.env.LEASELAB_URL || "https://rongsenzhang.github.io/leaselab/";
const engine = process.env.WEBKIT ? webkit : chromium;
async function main() {
  const inputs = process.argv.slice(2);
  assert(inputs.length, "Pass one or more public PDF paths.");
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 960 } });
    page.setDefaultTimeout(150000);
    let errors = [],
      downloads = 0;
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (r.method() !== "GET" || r.postData()) errors.push(r.method() + " " + u.hostname);
      if (u.origin !== new URL(url).origin && /^https?:$/.test(u.protocol)) {
        if (!/(^|\.)(hf\.co|huggingface\.co)$/.test(u.hostname)) errors.push("Unexpected host " + u.hostname);
        if (u.hostname === "huggingface.co" && u.pathname.endsWith(".gguf")) downloads++;
      }
    });
    const text = (s) => page.innerText(s);
    const click = (s) => page.locator(s).first().click();
    const shot = async (name) => {
      if (process.env.LEASELAB_SHOTS)
        await page.screenshot({ path: process.env.LEASELAB_SHOTS + "/" + engine.name() + name + ".png" });
    };
    const settle = async () => {
      await page.waitForFunction(() => document.getElementById("stop").hidden, null, { timeout: 300000 });
      assert.equal(await page.isVisible("#trouble"), false, await text("#issue"));
    };
    await page.goto(url + "#lease");
    await page.waitForSelector("#choose");
    for (const file of inputs) {
      const expected = cases[createHash("sha256").update(readFileSync(file)).digest("hex")];
      assert(expected, "Unknown input. Use a public source listed in V3_AUDIT.md.");
      const begin = Date.now();
      await page.setInputFiles("#upload", file);
      await page.waitForSelector("#reading");
      if (expected.scan) {
        await click("#ocr");
        await settle();
        console.log("OCR", await text("#pdfState"));
      }
      const scopes = await page
        .locator("#segments button")
        .evaluateAll((btns) => btns.map((b) => b.dataset.scope));
      console.log(expected.id, scopes, "boundary detection", Date.now() - begin, "ms");
      assert.deepEqual(scopes, expected.sections);
      assert.equal(await page.isVisible("#resultCard"), false);
      await click("#runAll");
      await settle();
      assert.equal(
        await page.locator("#segments button").filter({ hasText: "Live result" }).count(),
        scopes.length,
        (await text("#segments")) + " " + (await text("#modelState")),
      );
      for (const [index, scope] of scopes.entries()) {
        if (index) await click('[data-scope="' + scope + '"]');
        const values = await text("#values");
        await click("#trace summary");
        console.log(
          expected.id,
          scope,
          values.replace(/\s+/g, " "),
          (await text("#receipt")).split("\n")[0],
          "elapsed",
          Date.now() - begin,
          "ms",
        );
        assert.match(values, /Tenant/);
        assert(values.includes(expected.notice + " months"));
        if (expected.date) assert(values.includes(expected.date));
        else assert.match(await text("[data-result=timing]"), /Review/);
        if (expected.landlord) assert.match(await text("#parties"), /Landlord · 9 months/);
        if (expected.definition)
          assert((await text("[data-result=timing]")).includes("p. " + expected.definition));
        if (expected.amount) assert(values.includes(expected.amount));
        else assert.match(values, /Fee unknown/);
        await page.evaluate(() => document.querySelector("#reading").scrollIntoView());
        await shot(expected.id + index);
        await click("#applyResult");
        await page.waitForSelector("#summary");
        assert.match(await text("#gate"), /hold/i);
        if (expected.amount) {
          await page.fill("#asOf", "2021-01-01");
          await page.selectOption("#delivery", "planned");
          for (const c of await page.locator("#conditionList select").all()) await c.selectOption("yes");
          assert.match(await text("#cutoff"), /2021-05-17/);
          assert.match(await text("#gate"), /hypothetical/i);
        } else {
          assert.equal(await page.inputValue("#feeBasis"), "unknown");
          if (expected.id === "E") assert.equal(await page.locator("#pickDate option").count(), 3);
        }
        console.log("Three sites", await text("#days4"), await text("#headroom4"), await text("#gate"));
        await click('nav a[href="#lease"]');
      }
      await click("#closeDoc");
      assert.deepEqual(errors, []);
    }
    assert.equal(downloads, 1);
    console.log(engine.name(), "passed. One live model download. Only GET requests. No unexpected hosts.");
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
