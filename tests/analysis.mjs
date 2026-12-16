// Unit tests with controlled model outputs. Live inference is exercised separately.
import test from "node:test";
import assert from "node:assert/strict";
import { requestFor, readInstrument, reconcile } from "../docs/analysis.js";
const make = (data) => {
  const pageTexts = data.map((x) => x[1]);
  const doc = { hash: "a".repeat(64), pageTexts };
  const section = { start: 1, end: pageTexts.length, confidence: "high" };
  const selection = {
    blocking: false,
    flags: [],
    items: data.map(([field, quote, value, role], i) => ({
      field,
      quote,
      value,
      role,
      start: 0,
      end: quote.length,
      id: i + 1,
      page: i + 1,
    })),
  };
  const req = requestFor(selection);
  const finish = (x) => reconcile(doc, section, selection, req, { raw: JSON.stringify(x), meta: {} });
  return { doc, section, selection, req, finish };
};
const right = ["right", "The Tenant may end this lease.", "tenant", "tenant"];
const fee = ["payment", "Break Payment means £1200.", 1200];
const terms = ["conditions", "The tenant must give vacant possession of the premises.", null];
test("Reject mismatched spans, wrong field, other instrument and invented IDs", () => {
  const a = make([right, fee]);
  assert.throws(() => a.finish({ payment: 3 }), /Unrecognised/);
  assert.throws(() => a.finish({ payment: 1 }), /Unrecognised/);
  a.section.end = 1;
  assert.throws(() => a.finish({ right: 1, payment: 2 }), /match/);
  a.section.end = 2;
  a.doc.pageTexts[1] = "Break Payment means £1800.";
  assert.throws(() => a.finish({ right: 1, payment: 2 }), /match/);
});
test("Require a grant and a unique amount even when a model selects a fee", () => {
  const a = make([right, fee]);
  assert.deepEqual(a.finish({ right: null, payment: 2 }).values, {});
  const b = make([right, fee, ["payment", "Break Payment means £3500.", 3500]]);
  assert.deepEqual(b.finish({ right: 1, payment: 2 }).values, { right: "tenant" });
  const c = make([right, ["payment", "Break Payment means £0.", 0]]);
  assert.equal(c.finish({ right: 1, payment: 2 }).values.payment, 0);
});
test("Prefer an explicit definition when particulars repeat the same date", () => {
  const a = make([
    right,
    ["timing", "Break Date : 2 April 2030", "2030-04-02"],
    ["timing", "Break Date means 2 April 2030", "2030-04-02"],
  ]);
  assert.deepEqual(a.req.ids, [1, 3]);
  assert.equal(a.finish({ right: 1, timing: 3 }).hits.timing.length, 2);
  assert.throws(() => a.finish({ right: 1, timing: 2 }), /Unrecognised/);
});
test("Bind suggested questions to the selected condition, flag OCR, handle no completion", async () => {
  const a = make([right, terms]);
  a.doc.ocrPages = [2];
  const run = async (question) =>
    readInstrument(a.doc, a.section, a.selection, async () => ({
      raw: JSON.stringify({ right: 1, conditions: 2, question }),
      meta: {},
    }));
  const r = await run("Has the tenant provided a bank guarantee?");
  assert.equal(r.question, null);
  assert.equal(r.ocr, true);
  assert.equal(
    (await run("Does the tenant give vacant possession?")).question,
    "Does the tenant give vacant possession?",
  );
  await assert.rejects(
    () =>
      readInstrument(a.doc, a.section, a.selection, async () => {
        throw Error("aborted");
      }),
    /aborted/,
  );
});
test("Split invitations to break by role and withhold a fee with uncertain attribution", async () => {
  const a = make([
    right,
    ["right", "The landlord may terminate.", "landlord", "landlord"],
    fee,
    ["notice", "Nine months", 9, "tenant"],
    ["notice", "Five months", 5, "landlord"],
  ]);
  const roles = [];
  const r = await readInstrument(
    a.doc,
    a.section,
    a.selection,
    async (req) => {
      roles.push(req.role);
      const owner = req.role === "landlord";
      assert.deepEqual(req.ids, owner ? [2, 5] : [1, 3, 4]);
      return {
        raw: JSON.stringify(owner ? { right: 2, notice: 5 } : { right: 1, payment: 3, notice: 4 }),
        meta: {},
      };
    },
    () => {},
  );
  assert.deepEqual(roles, ["tenant", "landlord"]);
  assert.deepEqual(r.values, { right: "tenant", notice: 9 });
  assert.deepEqual(r.other.values, { right: "landlord", notice: 5 });
});
