// From LeaseLabV2 run node tests/solve.mjs (verified on Node 24).
// For older Node releases without module detection, use node --experimental-default-type=module tests/solve.mjs.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {evaluate} from "../docs/solve.js";

const oracle = JSON.parse(readFileSync(new URL("../planning/comparison.json", import.meta.url), "utf8"));
for (const [name, fixture] of Object.entries(oracle.cases)) {
  assert.deepStrictEqual(evaluate(fixture.inputs), fixture, name + " differs from Python");
}
assert.equal(Object.keys(oracle.cases).length, 6);
assert.deepStrictEqual(evaluate().inputs, {
  peak_a: 235, peak_b: 168, peak_c: 89, lease_ok: false, break_payment_gbp: null, horizon_years: 3,
});
const open = {lease_ok: true, break_payment_gbp: 0};
const row = (inputs, capacity) => evaluate(inputs).rows.find(r => r.capacity_a === capacity);
for (const bad of [42, "235", null, [], true, {fee: 10}, new Date()]) {
  assert.throws(() => evaluate(bad), TypeError);
}
for (const [key, bad] of Object.entries({
  peak_a: [null, -1, 1000, 230.1, NaN, "235", false],
  peak_b: [-1, 1000, 1.1, "168", Infinity],
  peak_c: [-1, 1000, 87.1, {}],
  break_payment_gbp: [true, "0", NaN, Infinity, -0.01, 0.009, 105188.501, 100000000.01],
  horizon_years: [0, -3, 6, 1.1, "3", null, false],
  lease_ok: ["true", 1, null, [], {}],
})) {
  for (const value of bad) {
    assert.throws(() => evaluate({[key]: value}), new RegExp(key));
  }
}

for (const fee of [0, 0.01, 0.29, 1.01, 14618.10, 105188.50, 99999999.99, 100000000]) {
  for (const years of [1, 2, 3, 4, 5]) {
    const opts = {...open, horizon_years: years, break_payment_gbp: fee};
    const expected = (235000 * years - 300000) * 100 - Math.round(fee * 100);
    assert.equal(row(opts, 260).saving_gbp, expected / 100);
    assert.equal(row(opts, 350).saving_gbp, 0);
  }
}

for (let n = 0; n < 1000; n++) {
  const res = evaluate({...open, peak_a: n});
  const expected = [260, 270, 285, 350].filter(seats => n*10 <= seats*9);
  assert.deepStrictEqual(res.frontier, expected);
  assert.equal(res.min_desks_a, Math.ceil(n/0.9));
}
for (const inputs of [{peak_b: 181}, {peak_c: 91}, {peak_a: 999, peak_b: 999, peak_c: 999}]) {
  assert.deepStrictEqual(evaluate({...open, ...inputs}).frontier, []);
}
for (const [a, pct] of [[7, 1.2], [21, 3.8]]) {
  assert.equal(row({...open, peak_a: a, peak_b: 0, peak_c: 0}, 260).utilisation_all_pct, pct);
}
const unverified = row({peak_a: 235, peak_c: 91}, 260);
assert.equal(unverified.status, "hold");
assert.deepStrictEqual(unverified.breaches, ["A", "C"]);
assert.equal(unverified.saving_gbp, null);
assert.equal(unverified.cost_pence, null);
assert.equal(unverified.pareto, false);
assert.deepStrictEqual(evaluate({lease_ok: true}).frontier, [350]);
console.log("Passed 6 Python cases, all 1,000 peak counts, fee and horizon limits, ties, invalid inputs and site gates.");
