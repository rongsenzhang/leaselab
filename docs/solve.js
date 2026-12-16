import { timeline, datedEconomics } from "./schedule.js";
// Browser counterpart of planning/pareto.py, restricted to form-safe inputs.
// Annual non-electric GBP, annual kWh, relocation GBP and extra-quote flag.
const OPTIONS = [
  [350, 1400000, 500000, 0, false],
  [260, 1190000, 400000, 300000, false],
  [270, 1235000, 420000, 300000, false],
  [265, 1240000, 450000, 325000, true],
  [285, 1280000, 350000, 410000, true],
];
const FIELDS = new Set(["peak_a", "peak_b", "peak_c", "break_payment_gbp", "horizon_years", "lease_ok"]);

function integer(value, name, low, high) {
  if (!Number.isInteger(value) || value < low || value > high) {
    throw new RangeError(name + " must be an integer from " + low + " to " + high);
  }
}

function feeInPence(fee) {
  if (fee === null) return null;
  // Converting back to pounds catches fractional pence without rejecting 0.29.
  const money = typeof fee === "number" ? Math.round(fee * 100) : NaN;
  if (!Number.isSafeInteger(money) || money < 0 || money > 10000000000 || money / 100 !== fee) {
    throw new RangeError("break_payment_gbp must be null or £0–£100,000,000 with at most two decimal places");
  }
  return money;
}

function percent(count, capacity) {
  // Match round(value, 1) on the Python layouts. Half-tenths occur at
  // exactly representable quarters on the 560-desk combined layout.
  const numerator = count * 1000;
  const q = Math.floor(numerator / capacity);
  const twice = 2 * (numerator % capacity);
  return (q + Number(twice > capacity || (twice === capacity && q % 2 === 1))) / 10;
}

function dominates(x, y) {
  if (!x.feasible || !y.feasible) return false;
  const cost = y.cost_pence - x.cost_pence;
  const power = y.annual_electricity_kwh - x.annual_electricity_kwh;
  const room = x.margin - y.margin;
  return cost >= 0 && power >= 0 && room >= 0 && (cost > 0 || power > 0 || room > 0);
}

function capacities(rows) {
  return rows.map((row) => row.capacity_a).sort((a, b) => a - b);
}

/** Evaluate one synchronous snapshot. This does not authorise an exit. */
export function evaluate(options = {}, plan = null) {
  if (
    !options ||
    typeof options !== "object" ||
    Array.isArray(options) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(options))
  ) {
    throw new TypeError("Expected a plain object of planning inputs");
  }
  for (const field of Object.keys(options)) {
    if (!FIELDS.has(field)) throw new TypeError("Unexpected planning input: " + field);
  }
  const {
    peak_a = 235,
    peak_b = 168,
    peak_c = 89,
    break_payment_gbp = null,
    horizon_years = 3,
    lease_ok = false,
  } = options;
  integer(peak_a, "peak_a", 0, 999);
  integer(peak_b, "peak_b", 0, 999);
  integer(peak_c, "peak_c", 0, 999);
  integer(horizon_years, "horizon_years", 1, 5);
  if (typeof lease_ok !== "boolean") throw new TypeError("lease_ok must be a boolean");
  const clock = plan ? timeline(plan, horizon_years) : null;
  const fee = feeInPence(clock ? clock.price : break_payment_gbp);
  const ready = clock ? clock.gatesPassed : lease_ok;
  const peak_all = peak_a + peak_b + peak_c;
  const rows = OPTIONS.map(
    ([capacity_a, annual_non_electric_gbp, annual_electricity_kwh, one_off_gbp, extra]) => {
      const moving = capacity_a !== 350;
      const capacity_all = capacity_a + 300;
      const limit_a = Math.floor((90 * capacity_a) / 100);
      const margins = { A: limit_a - peak_a, B: 180 - peak_b, C: 90 - peak_c };
      const breaches = Object.keys(margins).filter((site) => margins[site] < 0);
      const reasons = [];
      if (moving && !ready) reasons.push("Lease evidence needs review");
      if (moving && fee === null) reasons.push("Break payment unknown");
      const hold = reasons.length > 0;
      if (breaches.length) reasons.push("Above planning limit at " + breaches.join(", "));
      const annual = annual_non_electric_gbp * 100 + annual_electricity_kwh * 25;
      const stay = OPTIONS[0][1] * 100 + OPTIONS[0][2] * 25;
      const impact =
        clock && moving ? datedEconomics(clock, horizon_years, stay, annual, one_off_gbp * 100) : null;
      const cost_pence = impact
        ? impact.cost
        : moving && fee === null
          ? null
          : annual * horizon_years + one_off_gbp * 100 + (moving ? fee : 0);
      return {
        ...(impact
          ? {
              ceiling_gbp: impact.ceiling_gbp,
              saving_range: impact.saving_range,
              post_exit_days: impact.post_exit_days,
            }
          : {}),
        capacity_a,
        annual_non_electric_gbp,
        annual_electricity_kwh,
        one_off_gbp,
        extra,
        peak_a,
        peak_all,
        capacity_all,
        limit_a,
        margin: margins.A,
        margins,
        breaches,
        utilisation_a_pct: percent(peak_a, capacity_a),
        utilisation_all_pct: percent(peak_all, capacity_all),
        cost_pence,
        cost_gbp: cost_pence === null ? null : cost_pence / 100,
        feasible: !reasons.length,
        status: hold ? "hold" : breaches.length ? "over_limit" : "eligible",
        reason: reasons.join(". "),
        pareto: false,
        dominated_by: [],
      };
    },
  );
  const base = rows.find((r) => r.capacity_a === 350).cost_pence;
  for (const row of rows) {
    row.saving_gbp = row.cost_pence === null ? null : (base - row.cost_pence) / 100;
    if (!row.feasible) continue;
    row.dominated_by = capacities(rows.filter((other) => dominates(other, row)));
    row.pareto = !row.dominated_by.length;
    row.status = row.pareto ? "frontier" : "dominated";
    row.reason = row.pareto
      ? "No eligible option improves one objective without worsening another"
      : "Dominated by " + row.dominated_by.join(", ");
  }
  return {
    ...(clock ? { timeline: clock, assumptions: plan } : {}),
    inputs: {
      peak_a,
      peak_b,
      peak_c,
      lease_ok: ready,
      break_payment_gbp: clock ? clock.price : break_payment_gbp,
      horizon_years,
    },
    min_desks_a: Math.ceil((100 * peak_a) / 90),
    rows,
    frontier: capacities(rows.filter((row) => row.pareto)),
  };
}
