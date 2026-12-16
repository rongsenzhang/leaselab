import test from "node:test";
import assert from "node:assert/strict";
import { evaluate } from "../docs/solve.js";
import { timeline, shift, validDate } from "../docs/schedule.js";
const p = {
  asOf: "2027-01-01",
  exit: "2028-01-01",
  months: 6,
  service: "2027-07-01",
  delivery: "planned",
  conditions: { scope: "yes", rent: "yes", remainder: "yes" },
  holder: "tenant",
  kind: "fixed",
  fixed: 25000,
};
const calc = (patch = {}, inputs = {}) => evaluate(inputs, { ...p, ...patch });
const row = (patch, inputs) => calc(patch, inputs).rows.find((r) => r.capacity_a === 270);
test("Calendar months clamp month ends, reject invalid and missing dates", () => {
  assert.equal(shift("2028-03-31", -1), "2028-02-29");
  assert.equal(shift("2028-02-29", 12), "2029-02-28");
  assert.equal(shift("2028-03-31", -9), "2027-06-30");
  assert(!validDate("2029-02-29"));
  assert(!validDate(""));
  assert.equal(timeline(p, 3).deadline, "2027-07-01");
});
test("Calendar horizon shortens savings even when the timing gate passes", () => {
  const a = row();
  assert.equal(a.feasible, true);
  assert.equal(a.post_exit_days, 731);
  assert.equal(a.saving_gbp, (Math.round((55500000 * 731) / 1096) - 32500000) / 100);
  assert.equal(
    row({ exit: "2027-01-01", service: "2026-07-01", delivery: "served", note: "earlier service assumed" })
      .saving_gbp,
    230000,
  );
  assert.equal(row({ exit: "2030-01-01" }).cost_gbp, null);
  assert.equal(row({ exit: "2026-12-31" }).ceiling_gbp, null);
  assert.equal(row({}, { horizon_years: 1 }).status, "hold");
});
test("Planning gates cannot be bypassed with a price or old checkbox", () => {
  for (const patch of [
    { months: null },
    { service: "2027-07-02" },
    { delivery: "served" },
    { delivery: "review" },
    { holder: "landlord" },
    { holder: "unresolved" },
    { manual: true },
    { conditions: {} },
    { conditions: { ...p.conditions, rent: "no" } },
    { conditions: { ...p.conditions, rent: "review" } },
    { service: "2026-12-31" },
  ]) {
    const r = calc(patch, { lease_ok: true, break_payment_gbp: 0 });
    assert.deepEqual(r.frontier, [350], JSON.stringify(patch));
    assert(r.rows.every((x) => x.capacity_a === 350 || x.status === "hold"));
  }
});
test("Unpriced interval, exact zero and formula are separate cases", () => {
  const r = row({ kind: "unknown" });
  assert.equal(r.saving_gbp, null);
  assert(r.ceiling_gbp > 0);
  assert.equal(r.status, "hold");
  const bounds = row({ kind: "range", low: 10000, high: 90000, note: "two quotes" });
  assert.equal(bounds.status, "hold");
  assert(bounds.saving_range[0] < 0 && bounds.saving_range[1] > 0);
  assert.equal(row({ kind: "range", low: 2, high: 1, note: "invalid" }).saving_range, null);
  assert.equal(
    row({ kind: "formula", annualRent: 120000, factor: 2.5, note: "model only" }).cost_gbp,
    row().cost_gbp,
  );
  assert.equal(row({ kind: "zero" }).feasible, false);
  assert.equal(row({ kind: "zero", explicitZero: true }).saving_gbp, r.ceiling_gbp);
  assert.equal(row({ kind: "estimate", estimate: 0, note: "" }).status, "hold");
  assert.equal(row({ kind: "estimate", estimate: 0, note: "verified scenario" }).feasible, true);
});
test("B or C overload prevents every layout even if the lease passes", () => {
  for (const input of [{ peak_b: 181 }, { peak_c: 91 }]) assert.deepEqual(calc({}, input).frontier, []);
  assert.deepEqual(row({}, { peak_a: 244 }).breaches, ["A"]);
});

test("Prior service needs an audit note. A rolling threshold is never itself a clearance.", () => {
  assert.equal(row({ service: "2026-05-12", delivery: "served" }).status, "hold");
  assert.equal(
    row({ rolling: true, threshold: "2028-03-01", manual: true, note: "hypothesis" }).status,
    "hold",
  );
});
