"""Enumerate five illustrative office layouts with three hard site limits.

Public, standalone example. No PDF, private input, model or network is required.
Only A changes. B and C are checked separately, with their fixed costs/energy
omitted from every option. The supplied three peaks are a simultaneous stress
snapshot, not an estimate formed by summing peaks from different times.
"""
from __future__ import annotations

import json
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path

# All monetary inputs in GBP. Annual cost excludes electricity. Each quoted
# move cost excludes the separately supplied break payment, deducted just once.
# 265 and 285 are synthetic additions, not properties known to be available.
OPTIONS = [
    dict(capacity_a=350, annual_non_electric_gbp=1400000, annual_electricity_kwh=500000,
         one_off_gbp=0, extra=False),
    dict(capacity_a=260, annual_non_electric_gbp=1190000, annual_electricity_kwh=400000,
         one_off_gbp=300000, extra=False),
    dict(capacity_a=270, annual_non_electric_gbp=1235000, annual_electricity_kwh=420000,
         one_off_gbp=300000, extra=False),
    dict(capacity_a=265, annual_non_electric_gbp=1240000, annual_electricity_kwh=450000,
         one_off_gbp=325000, extra=True),
    dict(capacity_a=285, annual_non_electric_gbp=1280000, annual_electricity_kwh=350000,
         one_off_gbp=410000, extra=True),
]
PRICE_PENCE = 25
LIMIT_PCT = 90
MONEY = Decimal("0.01")
MAX_PENCE = 2**52 - 1  # retain cent-level distinction in JSON numbers


def _number(value, field, positive=False):
    if value is None:
        return None
    if type(value) not in (int, float, Decimal):
        raise ValueError(field + " must be numeric or None")
    x = Decimal(str(value))
    if not x.is_finite() or x < 0 or (positive and x == 0):
        raise ValueError(field + " is outside its numeric domain")
    if x > MAX_PENCE or (x and x.adjusted() < -12):
        raise ValueError(field + " is outside the supported numeric precision")
    return x


def _pence(amount):
    try:
        value = int(amount.quantize(MONEY, rounding=ROUND_HALF_UP) * 100)
    except (InvalidOperation, OverflowError) as exc:
        raise ValueError("Cost outside supported precision") from exc
    if abs(value) > MAX_PENCE:
        raise ValueError("Amount too large for a browser to display in pence")
    return value


def dominates(left, right):
    """One strict improvement and no deterioration, among screened rows."""
    if not left["feasible"] or not right["feasible"]:
        return False
    def objectives(r):
        return r["cost_pence"], r["annual_electricity_kwh"], -r["margin"]
    x, y = objectives(left), objectives(right)
    return x != y and all(a <= b for a, b in zip(x, y))


def evaluate(peak_a=235, break_payment_gbp=None, horizon_years=3, lease_ok=False,
             *, peak_b=168, peak_c=89):
    """Return JSON-compatible options and non-dominated capacities.

    lease_ok=True is a hypothetical review assumption for moving, never an
    authorisation. None marks missing values. Explicit zero payment differs
    from an unknown fee. A failure at B or C blocks all layouts. Fractional
    horizons prorate recurrent costs and charge each one-off amount in full.
    """
    if lease_ok is not None and type(lease_ok) is not bool:
        raise ValueError("lease_ok must be True, False or None")
    peaks = {"A": peak_a, "B": peak_b, "C": peak_c}
    for site, count in peaks.items():
        if count is not None and (type(count) is not int or count < 0 or count > 2**53-1):
            raise ValueError(f"Expected a non-negative integer peak or None at {site}")
    years = _number(horizon_years, "horizon_years", positive=True)
    fee = _number(break_payment_gbp, "break_payment_gbp")
    fee_p = None if fee is None else _pence(fee)
    missing_sites = [s for s in peaks if peaks[s] is None]
    total = None if missing_sites else sum(peaks.values())
    minimum = None if peak_a is None else (100*peak_a + LIMIT_PCT - 1)//LIMIT_PCT
    rows = []
    for option in OPTIONS:
        seats = option["capacity_a"]
        moving = seats != 350
        capacity = {"A": seats, "B": 200, "C": 100}
        limits = {s: n*LIMIT_PCT//100 for s, n in capacity.items()}
        margin = {s: None if peaks[s] is None else limits[s]-peaks[s] for s in peaks}
        breaches = [s for s, n in margin.items() if n is not None and n < 0]
        reasons = []
        if missing_sites:
            reasons.append("Missing peak at " + ", ".join(missing_sites))
        if moving and lease_ok is not True:
            reasons.append("Lease evidence needs review")
        if moving and fee_p is None:
            reasons.append("Break payment unknown")
        if years is None:
            reasons.append("Horizon unknown")
        hold = bool(reasons)
        if breaches:
            reasons.append("Above planning limit at " + ", ".join(breaches))
        cost_p = None
        annual_p = option["annual_non_electric_gbp"]*100 + option["annual_electricity_kwh"]*PRICE_PENCE
        if years is not None and (not moving or fee_p is not None):
            recurring_p = _pence(years * annual_p / 100)
            cost_p = recurring_p + option["one_off_gbp"]*100 + (fee_p if moving else 0)
            if cost_p > MAX_PENCE:
                raise ValueError("Total cost too large for exact client-side comparison")
        rows.append(dict(
            **option, peak_a=peak_a, peak_all=total, capacity_all=seats+300,
            limit_a=limits["A"], margin=margin["A"], margins=margin, breaches=breaches,
            utilisation_a_pct=None if peak_a is None else round(100*peak_a/seats, 1),
            utilisation_all_pct=None if total is None else round(100*total/(seats+300), 1),
            cost_pence=cost_p, cost_gbp=None if cost_p is None else cost_p/100,
            feasible=not reasons, status="hold" if hold else "over_limit" if breaches else "eligible",
            reason=". ".join(reasons), pareto=False, dominated_by=[],
        ))
    baseline = next(r["cost_pence"] for r in rows if r["capacity_a"] == 350)
    for r in rows:
        cost = r["cost_pence"]
        r["saving_gbp"] = None if baseline is None or cost is None else (baseline - cost)/100
        if not r["feasible"]:
            continue
        r["dominated_by"] = sorted(x["capacity_a"] for x in rows if dominates(x, r))
        r["pareto"] = not r["dominated_by"]
        if r["pareto"]:
            r.update(status="frontier", reason="No eligible option improves one objective without worsening another")
        else:
            r.update(status="dominated", reason="Dominated by " + ", ".join(map(str, r["dominated_by"])))
    return dict(
        inputs=dict(peak_a=peak_a, peak_b=peak_b, peak_c=peak_c, lease_ok=lease_ok,
                    break_payment_gbp=None if fee_p is None else fee_p/100,
                    horizon_years=None if years is None else float(years)),
        min_desks_a=minimum, rows=rows,
        frontier=sorted(r["capacity_a"] for r in rows if r["pareto"]),
    )


def comparisons():
    """Fixed, reproducible stress cases for static reports and browser tests."""
    fee = 105188.50  # hypothetical parameter, not a statement of a liability
    cases = dict(
        pending=evaluate(235, fee, 3, False),
        before=evaluate(231, fee, 3, True),
        after=evaluate(235, fee, 3, True),
        short=evaluate(235, fee, 1, True),
        unknown_fee=evaluate(235, None, 3, True),
        stress=evaluate(244, fee, 3, True),
    )
    return dict(
        version=1, synthetic=True, price_pence=PRICE_PENCE, limit_pct=LIMIT_PCT,
        fixed_desks={"B": 200, "C": 100}, options=OPTIONS,
        objectives={"cost_pence": "min", "annual_electricity_kwh": "min", "margin": "max"},
        scope="Site A cash and electricity only. Separate site limits. No transfers. Undiscounted.",
        warning="All options are synthetic. Values on hold are conditional. Frontier membership does not authorise action.",
        cases=cases,
    )


if __name__ == "__main__":
    out = Path(__file__).with_name("comparison.json")
    out.write_text(json.dumps(comparisons(), indent=2, allow_nan=False) + "\n", encoding="utf-8")
    print(out)
