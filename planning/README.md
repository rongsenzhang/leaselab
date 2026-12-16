# Five illustrative office layouts

This standalone Python 3.9+ example uses the standard library. It needs no PDF, customer records, credentials, model or network connection. All property quotes and occupancy inputs are synthetic. The sample payment is used as a hypothetical parameter. No output authorises an action.

Run from the directory containing `planning/`.

```sh
python3 -B -m unittest planning.test_pareto -v
python3 -B planning/pareto.py
```

The second command regenerates [comparison.json](comparison.json) in place. Its `cases` object includes `pending`, `before`, `after`, `short`, `unknown_fee` and `stress`. The test checks that the committed data exactly match a fresh calculation. A static page may embed this JSON at build time.

```python
from planning.pareto import evaluate

result = evaluate(peak_a=235, break_payment_gbp=105188.50,
                  horizon_years=3, lease_ok=True, peak_b=168, peak_c=89)
print(result["frontier"])  # [270, 285, 350]
for row in result["rows"]:
    print(row["capacity_a"], row["status"], row["margin"], row["saving_gbp"])
```

## Decision rule

1. Compare the same simultaneous demand snapshot at A, B and C. No transfers. At each site the planning limit is 90% of desks, rounded down. This is an example operating policy. When sites peak at different times, run each aligned snapshot separately and keep the worst margin for each site throughout the study period.
2. If any site exceeds its limit, that layout is infeasible. Missing counts or horizon put the comparison on hold. The default `lease_ok=False` holds every move. Passing True assumes the lease checks are satisfied for illustration only. If a move's payment is unknown, pass None. The move has no total or savings until the amount is supplied. Pass 0 for a confirmed zero. A stay incurs no break payment.
3. For each feasible option minimise undiscounted cost over the stated positive number of years, minimise annual electricity and maximise spare capacity **at A** within the operating limit. B and C remain at 200 and 100 desks with fixed demand. Their costs and energy cancel across options. A value is dominated when another eligible option is at least as good on all three objectives and strictly better on one. All ties survive. At five options this requires at most 20 comparisons between different layouts.
4. The frontier is a shortlist. It does not automatically choose a winner. A cash ceiling, a minimum saving or an energy target would be a separate client preference. The one-year example has negative savings on every move even though high-energy and high-cost options can trade off against headroom.

## Recompute by hand

| A desks | Annual non-electric costs | Annual electricity | Move and fit-out | Status of the input |
|---|---:|---:|---:|---|
| 350 | £1,400,000 | 500,000 kWh | £0 | Existing synthetic benchmark |
| 260 | £1,190,000 | 400,000 kWh | £300,000 | Original scenario |
| 270 | £1,235,000 | 420,000 kWh | £300,000 | Original scenario |
| 265 | £1,240,000 | 450,000 kWh | £325,000 | Added synthetic quote, deliberately dominated |
| 285 | £1,280,000 | 350,000 kWh | £410,000 | Added synthetic lower-energy quote |

Annual cost equals non-electric cost plus £0.25 per kWh. Multiply by the comparison horizon, then add move costs and the supplied payment once for each move. Savings equal stay cost minus option cost. Inputs are flat, pre-tax and undiscounted. A longer horizon presumes the same prices continue for the whole comparison. Calculations round to the nearest penny, with half-pennies rounded up. Use `cost_pence` for exact comparisons.

With 235 people over three years and an assumed £105,188.50 fee, the 260-desk offer misses the buffer by one. The 270-desk offer saves £149,811.50 and leaves eight people of headroom. It beats 265 desks on every objective. The 285-desk offer uses 70,000 fewer kWh per year than 270, adds 13 people of headroom and costs £192,500 more over three years. Staying has the largest buffer. These are calculated trade-offs from illustrative quotes.

The primary output keys are `inputs`, `rows`, `frontier` and `min_desks_a`. Each row carries `feasible`, `pareto`, `dominated_by`, `status`, `reason`, `breaches` and separate `margins`. A known monetary comparison on a held row is conditional. Missing monetary inputs stay null. The status is one of `hold`, `over_limit`, `dominated` or `frontier`.
