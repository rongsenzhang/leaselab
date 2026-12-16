# LeaseLab V5 · Can the reader find the right date in a new lease?

**Partly.** The revised Mac reader recovered four of ten tenant exit dates with the correct source page. All four came from images. It missed six and returned only one of six notice periods. The browser reader returned no tenant dates on this collection. The evidence supports assisted review. It cannot justify automatic deadline capture, operational reliance or issuing notice.

[Live demo](https://rongsenzhang.github.io/leaselab/#lease) · [Frozen implementation](https://github.com/rongsenzhang/leaselab/commit/ada82f6bcc1bd2352b2e4c775e507197ae3b07a5) · [Protocol](research/v5/protocol.md) · [Reference](research/v5/holdout/reference.json) · [Predictions and hashes](research/v5/holdout/) · [V4 history](V4_AUDIT.md)

## What changed

V4 improved on reviewed documents through repeated changes to patterns and document boundaries. Those retests are useful regression checks. They do not establish that unseen leases will work. V5 retains rules and adds a trained page ranker, a separate Mac reading of retrieved text, optional local page images, and auditable calendar operations.

* The [ranker](docs/signal.js) computes 28 binary indicators on overlapping text windows. It learns to put pages containing a grant or break date earlier. It has no property names, absolute page positions, literal amounts or specific days as model inputs. Handwritten features and candidate filters still limit generalisation.
* The [independent Mac pass](engine/chronology.py) can propose an additional grant when the original candidate generator found none. A second selector votes on typed evidence IDs. Unsupported selections are rejected. A provisional month count can disappear at this step. This is a measured failure mode.
* The [chronology](docs/chronology.js) separates a date written in text, a reading from an image, an anniversary with two references, a rolling threshold and a trigger for notice. It checks competing lease, term and rent dates. It can retain an express service boundary, including strictly before. Unresolved anchors and invalid anniversary dates require review. The UI requires an explicit selection for calculated and visual dates. A cited page does not prove the interpretation.
* The [planning model](docs/schedule.js) checks timing and conditions before comparing layouts at A subject to limits at A, B and C. Moving costs must be recovered in the time remaining. No quoted fee leaves the amount unknown. Dates, fees and conditions still need human checks against the full agreement.

## Development and training

The new [development register](research/v5/development.json) contains 28 public UK PDFs, 1,538 pages and 30 lease instruments across 18 approximate property or drafting groups. The 1,288 pages in labelled ranges include 19 fixed, one relative, two rolling, one trigger and seven no-ordinary-break cases at instrument level. These are non-residential premises. Twenty-four files were published on one retail agent's site. That site supplies 1,287 of 1,829 pages after earlier material is included. Four local-authority publications add offices, community and leisure premises. Those uses differ from market office lettings. E01 and E02 have selected lease ranges only. Counting other instruments in these two files would require additional labels. Visible execution marks do not establish validity. D24 includes a historical clause removed by a separate variation on p.48. Its historical text remains a retrieval target only.

Combining these files with 16 earlier development or regression files produced [1,829 labelled pages in 46 ranges from 44 files](research/v5/features.json), 32 groups and 58 positive page labels. Earlier holdouts used for this fitting are retired. We trained class-balanced, L2-regularised logistic regression on CPU with scikit-learn 1.10.0. The pre-trained 35B model weights stayed frozen. MLX and Metal perform inference on the test Mac.

| Development diagnostic | First page | Top 3 | Top 6 |
|---|---:|---:|---:|
| Three keyword features | 25/58 | 43/58 | 49/58 |
| Leave-one-group-out, selected C = 0.1 | 29/58 | 47/58 | 53/58 |

The table counts positive **pages** covered by the first k pages per PDF inside annotated ranges. The four candidate regularisation settings used the same folds for selection. This is a tuning diagnostic with weak labels, approximate family separation and shared source biases. It is not blind end-to-end evidence. A handwritten month was misread during development. A confident page image reading still needs checking.

## Sealed primary trial

An independent AI collector selected and read nine additional whole PDFs, 483 pages, from UK planning submissions and commercial agency material. These English commercial leases cover retail, industrial and other uses. Public signed or redacted counterparts were eligible. All 53 files across this primary comparison and development have distinct SHA-256 digests. Both test hosting channels also appear in the earlier collection. This is a file-level holdout with no guarantee of publisher or template independence. No developer-supplied page ranges, labels, prompts with filenames, manual corrections, retries or exclusions after scoring. The [runner](tests/trial5.cjs) used the production functions under Chromium including the same automated policy for invoking optional English OCR. On the website a person starts OCR. Each arm received every file from disk. The browser arm used preloaded 0.6B weights without an MLX bridge. All three predictions were hashed before unlocking the reference.

| Metric | V4 Mac 35B | V5 Mac 35B with vision | V5 browser 0.6B |
|---|---:|---:|---:|
| Whole file has exactly the right ordered ranges | 5/9 | 7/9 | 7/9 |
| Correct holder when a right exists, exact scope | 1/6 | 5/6 | 3/6 |
| Correct minimum notice and holder, exact scope | 0/6 | 1/6 | 1/6 |
| Date recall, exact scope, day and source page | 0/10 | 4/10 | 0/10 |
| Correct out of dates actually suggested | undefined (0 outputs) | 4/4 | undefined (0 outputs) |
| Complete date set in a date-positive instrument | 0/6 | 3/6 | 0/6 |
| Unsupported ordinary tenant right in negative cases | 1/3 | 1/3 | 1/3 |
| False date in a negative case | 0/3 | 0/3 | 0/3 |

Of the six date-positive cases, only H02 combined correct scope, holder, minimum months and the full date set. This is an additional diagnostic and its date is historical. No arm established that the lease could be exercised today. The trial does not score all conditions or fees. The benchmark does not exercise the hosted 1.7B reader. No execution exceptions were recorded by the runner.

### Where the Mac pipeline lost the answer

| File | Key evidence | Frozen result and issue |
|---|---|---|
| H01 | p.17, redevelopment and relocation | Reported a mutual option outside the ordinary-right definition. No fixed date suggested. Scope of the negative label is debatable. |
| H02 | p.35, one date and three months | Matched 2012-08-06 on the image. V4 split the lease. |
| H03 | p.10, two years sharing the same day and month | First retrieved page was right. The final selector lost the holder, so both dates were withheld. |
| H04 | Full 41-page instrument | Missed the opening page. No date returned. |
| H05 | p.59, handwritten series and notice in a footnote | Found the mutual grant, missed three dates and the period. |
| H06 | pp.9 and 42, definitions | Recovered 2024-08-01 from p.9. The period did not pass selection. Definition-only drafting needs professional review. |
| H07 | Full 29-page instrument | Omitted the first two pages. No date returned. |
| H08 | p.42, two dates sharing a day and month | Recovered 2027-05-26 and 2032-05-26. Missed the notice window and a payment specific to the first date. Do not transfer terms across dates. |
| H09 | p.6 definition, p.38 grant | Correct holder value but selected p.53 and treated the option as rolling. Missed the fixed date. |

Post-hoc, the first three pages ranked by V5 Mac included labelled date and notice pages in **6/6** positive leases. A provisional month count matched in **5/6**, but the final holder-and-period result was **1/6**. Accepting raw proposals would remove evidence checks. Likewise, only **4/6** positive grants had both the correct holder and a labelled grant page. The main holder score checks the value and scope only. Correcting document boundaries alone cannot recover the missing dates. In a separate unscored UI replay on the local Mac, both H08 dates linked to p.42. The fee and notice period remained unresolved and the move stayed on hold.

### What the trial leaves open

This was a small purposive sample with a single independent AI reference reading, no legal adjudication, and no assurance about pretraining exposure or common templates. Several dates share one clause. The ten dates are not ten independent instruments. All six positive cases have fixed dates. The synthetic Anniversary example tests arithmetic only. The study compares complete systems, so the ranker, prompts, extraction changes and vision cannot be credited separately. The primary set is now retired from blind testing.

A future trial should recruit different drafting families, include relative dates, continuing options and amendments, obtain two independent ratings with resolution of disputes, and test complete tuples of holder, source, date, conditions, payment and notice bounds. Report the time and errors of human verification beside unaided review. No source PDFs, signatures, source excerpts or model weights from the sealed test are distributed here.

## Separate challenge for non-calendar wording

The primary set turned out to contain no relative or rolling tenant options. A collector subsequently sealed [two additional whole files](research/v5/extension/) with 290 pages. This was a targeted follow-up, separate from the initial trial. The frozen versions, three configurations, scorer and OCR policy stayed unchanged. All three new prediction files were hashed before opening the extra labels.

* **X01, restaurant counterpart.** The deed date on pp.1 and 4 plus 15 years in item G on p.7 yields 2024-02-03. The grant and six-month provision are on pp.52–53. All three pipelines split at p.62 instead of ending the lease at p.64. The Mac reader ranked pp.52 and 7 first and second and its provisional reading detected a relative date. No reader produced the exit date. Even ignoring the boundary, recovery is 0/1.
* **X02, infrastructure land in a bundle.** The lease spans pp.88–106. All three readers extended it to p.200. They identified a rolling tenant option with one month's notice and avoided reporting the landlord's fixed date as a tenant exit. The incorrect scope prevents full credit.

All three scored **0/2** exact scopes. The supplement limits what the synthetic demonstration can establish. The published results remain the frozen readings.

## Reproduce the numbers

From the repository root on the pinned Python environment, run

```sh
python research/v5/verify.py
python research/v5/train.py research/v5/features.json
git diff --exit-code -- docs/pageweights.js research/v5/fit.json
for batch in holdout extension
do
  for arm in v4-mac v5-mac v5-web
  do
    python research/v5/score.py "research/v5/$batch/reference.json" "research/v5/$batch/$arm.json"
  done
done
```

The matrix rows contain group, file ID, page, binary reference and binary features. [training.mjs](research/v5/training.mjs) reconstructs the matrix from local, one-based PDF.js page texts stored as arrays in ocr_ID.json files. Scoring uses the same reference fields after dropping source addresses and group names. [Integrity metadata](research/v5/holdout/integrity.json) records both reference hashes. The public files allow rescoring. Full document replay requires the original bytes, pinned weights and OCR software. Work only with material you are authorised to process.
