import test from "node:test";
import assert from "node:assert/strict";
import { datesIn, retrieve, relations, resolveDates, derive, exactService } from "../docs/chronology.js";
import { timeline } from "../docs/schedule.js";
async function resolve(texts, right = "tenant", semantic = null) {
  return resolveDates(
    { pageTexts: texts },
    { start: 1, end: texts.length },
    { values: { right } },
    { dates: [], dateReview: [], flags: [], rolling: false },
    retrieve(texts, 1, texts.length),
    semantic,
  );
}
test("UK numeric, ISO and dates with ordinal words are parsed, impossible dates rejected", () => {
  assert.deepEqual(
    datesIn("20th day of March 2021, 07/11/2029, 2028-02-29, 31/04/2023").map((x) => x.value),
    ["2021-03-20", "2029-11-07", "2028-02-29"],
  );
});
test("Use the named anchor not the first date, preserve both sources and apply a day offset", async () => {
  const pages = [
    "Date of this Lease: 1/3/2024. Rent Start Date: 9/3/2024.",
    "Term commencement date: 7 March 2024.",
    "Break Date: the day before the fifth anniversary of the Term Commencement Date.",
  ];
  const r = await resolve(pages);
  assert.deepEqual(
    r.items.map((x) => [x.value, x.page, x.anchor.page]),
    [["2029-03-06", 3, 2]],
  );
  assert.equal((await resolve(pages, "landlord")).items.length, 0);
  assert.equal((await resolve(pages, "tenant", { kind: "trigger" })).items.length, 0);
});
test("Multiple anniversaries and a rolling threshold stay distinct", async () => {
  const h = "Break Dates: third and fifth anniversaries of the date of this lease.";
  assert.deepEqual(
    relations([h], 1, 1).map((x) => x.months),
    [36, 60],
  );
  const r = await resolve([
    "Date of this lease: 14 June 2022",
    "Break option on or after the fifth anniversary of the date of this lease",
  ]);
  assert.equal(r.items.length, 0);
  assert.equal(r.kind, "rolling");
});
test("Do not clamp leap days, use conflicting definitions, or promote rent reviews", async () => {
  assert.equal(derive("2024-02-29", 12), null);
  const r = await resolve([
    "Term start date: 5 April 2021",
    "Term start date: 6 April 2021",
    "Break Date: the fifth anniversary of the term start date",
  ]);
  assert.equal(r.items.length, 0);
  assert.ok(r.pending.length);
  assert.equal(
    relations(["Break Date 4/5/2025. Rent review date: fifth anniversary of the term start date."], 1, 1)
      .length,
    0,
  );
});
test("Explicit service cutoff and strict inequality override month arithmetic", () => {
  const text = "The Tenant may give notice before 3 May 2028 to terminate this lease on 23 August 2028.";
  const [x] = exactService([text], 1, 1);
  assert.equal(x.value, "2028-08-23");
  assert.equal(x.strict, true);
  const input = {
    serviceBoundary: x.cutoff,
    strictlyBefore: x.strict,
    exit: x.value,
    asOf: "2027-01-01",
    service: x.cutoff,
    months: 0,
    delivery: "planned",
    holder: "tenant",
    conditions: { scope: "yes", remainder: "yes" },
  };
  assert.ok(timeline(input, 3).blocks.includes("Notice would be late"));
  assert.ok(!timeline({ ...input, strictlyBefore: false }, 3).blocks.includes("Notice would be late"));
});
