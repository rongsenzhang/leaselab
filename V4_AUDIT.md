# LeaseLab V4 · from PDF to a dated move

**A no-fee quotation leaves a cost question open.** The model might have missed a clause. The parties might also have specified a formula, a separate payment or no charge. The reader never converts a missing charge to zero. A reviewer can explore the maximum affordable fee even if there is no reliable estimate.

[Open LeaseLab](https://rongsenzhang.github.io/leaselab/#lease) · [Walk-through](README.md) · [Input fingerprints and reference pages](tests/reference4.json) · [Saved predictions](research/reader) · [Earlier evidence](V3_AUDIT.md)

## Which decisions change?

The scenario links one instrument at a time to a potential change at **A**. B and C keep their current sizes and have independent peak constraints. There is no assumed transfer of people between sites. Five alternatives include keeping all 350 desks at A. The model never assigns a lease to a site by recognising an address. The reviewer makes that association.

1. Select a tenant option for the correct instrument. A landlord-only grant, an unresolved grant or a missing date holds a move. A rolling option needs a reviewed date and note. A single recognised threshold constrains that date. Relative and unclear handwritten dates need source inspection.
2. Subtract whole calendar months from the selected break date, clamping to month end. Enter the assumed effective service date, taking account of any delivery rules. A missed cut-off blocks the move unless earlier effective service is recorded with evidence. An option outside the horizon is unavailable. This arithmetic is a planning approximation. Delivery, deemed receipt, clear days, non-business days, side letters and validity require independent review.
3. Check the scope, the detected condition categories and any additional obligations. They all start unresolved. Each reference returns to the PDF. A categorical match does not interpret exceptions, logical alternatives, waivers or compliance. A failed or unreviewed check excludes the move from the feasible set. A positive comparison remains hypothetical.
4. For each layout, subtract moving costs from the operating savings left **after** the exit. The result is the maximum fee at cost parity. A negative value means a loss even at zero. Show an interval when only a range is known. Require an amount with a basis before adding a move to the frontier. Prices attached to multiple dates need individual review. Check VAT and timing separately.
5. Compare eligible layouts on total cost, annual energy and spare places at A subject to all three capacity limits. Changing the date resets condition and service checks. Switching instruments clears the linked case. Export the assumptions with the comparison.

For a horizon of H years, let D be its actual days and R the days from exit to its end. At a flat operating rate, the fee ceiling equals (annual stay cost minus annual move cost) × H × R / D minus one-off moving costs. The calculator rounds to pennies. Future rent changes, discounting, overlapping rent and fit-out delays are excluded. Energy is the layout's annual run rate. [Calendar logic](docs/schedule.js) and [layout enumeration](docs/solve.js) run outside the LLM.

### Counterfactual checks

The [fictional two-date lease](docs/options.pdf) quotes no fixed charge. Keep A/B/C at 235/168/89 people, 270 desks at A, and a three-year horizon starting 16 December 2026. Assume service effective that day. The nine-month planning cut-off for 31 March 2028 is 30 June 2027. Only 625 of 1,096 days remain.

| Change one input | Expected result |
|---|---|
| No price, all checks assumed met | £16,491.79 at cost parity. Price unresolved. |
| Test £10,000 to £25,000 | £8,508.21 loss to £6,491.79 saving. Hold. |
| Assume three months of £60,000 annual rent | £15,000 payment. £1,491.79 hypothetical saving. |
| Fail vacant possession or serve on 1 July 2027 | Move excluded, even if the scenario price would be affordable. |
| Choose 31 March 2029 | Loss at zero over three years. Recheck the new date. |
| Raise A to 244 | Above the 243-person planning limit for this layout. |

[Browser test](tests/options.cjs) · [Calendar tests](tests/schedule.mjs) · [Term and source checks](tests/terms.mjs). Before attaching a document the separate historical illustration assumes an immediate move and a £255,000 ceiling. It should never be quoted as the dated result.

## Whole-document reading trials

Each first pass used unchanged public PDF files with no supplied page numbers. Separate AI assistants prepared references without seeing predictions. No independent legal expert adjudicated them. Test material is selected, small, and includes related properties or reporting groups. New documents need not be new drafting families. The trials test our pipeline on documents withheld from its development at that stage. We cannot establish what a foundation model saw in pretraining.

The driver runs boundary detection, English OCR for qualifying sparse files, evidence search, role-specific Qwen calls when candidates exist, and supplementary term rules. The hosted interface lets the user start OCR. The driver invokes it for a missing scope or at least 66% sparse pages, subject to the cap of the tested version. No manual boundary, extracted text or recognition correction enters the run. Unreadable and over-limit documents remain in the denominator. The optional CUAD ranker and independent second read stay off.

For scoring, each file must recover the exact ordered ranges, with schedules and attachments included. Rights and periods require the matched range. A shared option requires both parties and, where they differ, both periods. Dates require a reference page and exact ISO value. They include an explicit threshold but exclude a date derived by arithmetic. Each condition requires its category on a reference condition page. Conditions can be found even when the model cannot identify a party. This measures retrieval, with no test of whether a party actually complied. An ordinary option excludes separate remedies triggered by damage, default or forfeiture.

| 35B pipeline | Exact file scopes | Correct holders | Correct notice | Dates with page | Condition categories with page |
|---|---:|---:|---:|---:|---:|
| [K–R first pass](research/reader/first-expert.json) | 4/8 | 2/7 | 1/7 | 0/4 | 2/13 |
| [K–R after inspection](research/reader/retest-expert.json) | 8/8 | 7/7 | 7/7 | 3/4 | 13/13 |
| [S–T new first pass after those changes](research/reader/followup-expert.json) | 1/2 | 1/2 | 1/2 | 1/4 | 0/6 |
| [S–T after inspection](research/reader/followup-retest-expert.json) | 2/2 | 2/2 | 2/2 | 1/4 | 6/6 |
| [U–V new first pass after the second revision](research/reader/last-expert.json) | 0/2 | 0/2 | 0/2 | 0/1 | — |
| [U–V after inspection](research/reader/last-retest-expert.json) | 2/2 | 2/2 | 1/2 | 0/1 | — |

The three first-pass rows used different versions. Do not pool them as one release benchmark. Reruns after reading the answers are regression tests. All twelve references lack a verified fixed fee, and none produced a spurious amount in these 35B runs. This sample says nothing about recall of a genuine fixed fee. Earlier [filing regressions](tests/filings.cjs) include a priced case.

- K–R exposed two incorrect splits, two long scans beyond a 40-page OCR budget and missing grant candidates. Only two files reached model selection. Increasing the scan budget, retaining attached material and broadening grant, party, date and condition detection recovered useful candidates. The browser 0.6B and 1.7B runs had the same aggregate first-pass counts as 35B. A larger selector cannot repair missing input.
- K and N have explicit dates. L is landlord-only. M has a handwritten date. O is rolling. P has a 6-month tenant period and a 9-month landlord period inside a 506-page filing. Q is a negative control for an ordinary grant. R needs a relative date checked against the original.
- S exposed the difference between a continuing right and a fixed date. Its threshold counted as a date hit on first pass even though the application initially treated it as a single option. The updated planner requests a date from the reviewer. T exceeded the second 100-page limit. At 160 sparse pages the system recovered text on 103 of 116 pages, isolated pages 72–116 and flagged page 75 for review. Three manuscript dates remain unresolved. The missed dates in M and T have not been filled from reference labels.
- A [single rerun of K–T](research/reader/final-regression-expert.json) before the U–V fixes reached 10/10 exact scopes, 9/9 holders and periods, 4/8 dated references and 19/19 condition categories. The trigger in S is included. This was an exposed set.
- U is a registered business land lease. Repeated searchable footers concealed the scanned pages, and the OCR pass later missed the first register row. The revised reader checks for repeated certification lines and adjacent register headings. U's landlord-only option remains unavailable to the tenant.
- V is a cross-sector corporate headlease. Its short cover and recital have inconsistent dates. The first run dropped the cover, which also invalidates the holder and period under exact-scope scoring. The fix checks the signing envelope, asks for boundary review and separates the ordinary option from termination of a linked agreement. The textual trigger on page 3 concerns giving notice. The date remains a miss on the textual metric and is deliberately withheld from the departure calendar. Neither U nor V supplies an affirmative tenant exercise condition for the category metric.
- On V the 35B reader abstained on the three-month notice even after retrieval found it. The [0.6B](research/reader/last-retest-small.json) and [1.7B](research/reader/last-retest-medium.json) browser models selected it. Rerunning the same scope with different readers highlights differences in the interface. Values are never merged. [The Mac regression](tests/compare.cjs) checks the actual 35B and 0.6B runs, source link and blank cut-off. Removing the file or rerunning OCR clears comparisons.

### Full regression on the revised pipeline

[All twelve original PDFs in one 35B run](research/reader/updated-expert.json) produced **12/12** exact scopes, **11/11** holders, **10/11** notice periods, **4/9** dated references and **19/19** condition categories with page evidence. Q remained without an ordinary grant. No unsupported fee was produced. All twelve files were by then known. The five date misses comprise four handwritten dates and the withheld service trigger in V. Only three of the four hits represent fixed dates. The fourth is S's rolling threshold. A regression pass shows what this code did on those bytes. It cannot predict accuracy for another upload.

## What was trained on the Mac?

[Artificial Analysis](https://artificialanalysis.ai/models/qwen3-6-35b-a3b/) informed the shortlist. Its page now marks this release deprecated and links to Qwen4. We retained the version tested with this project’s MLX environment. No current leaderboard position is claimed. The [Qwen3.6 35B-A3B model card](https://huggingface.co/Qwen/Qwen3.6-35B-A3B) and [4-bit MLX conversion](https://huggingface.co/mlx-community/Qwen3.6-35B-A3B-4bit) describe the local inference model. A general model ranking cannot establish lease accuracy. The Mac runs the published 35B mixture of experts on Metal. Its weights were kept frozen. The 4B experiment trains a small adapter. In-browser 0.6B and 1.7B use different prompts and constrained generation, so a comparison also includes those implementation differences.

**Evidence selection.** [The generator](tools/tune_selector.py) makes 480 training, 64 validation and 60 test tasks with different wording templates. Each field selects a typed ID or abstains. Two MLX LoRA runs on the 4B model used the last six layers, 2.753 million trainable parameters, rank 8, scale 20, zero dropout, prompt masking, Adam, seed 131, batch size four and 80 updates. Each validation evaluation used eight batches, a subset of the validation data. The final losses were 0.131 at 0.0001 and 0.146 at 0.00003. We retained the first adapter. We corrected parsing of empty thinking tags and repeated the synthetic scoring. This is a small development comparison. The original first-round files preserve the earlier pipeline.

| [Synthetic tasks](research/reader/fit.json) | Correct IDs including abstentions | All five correct | Wrong nonzero choice | Missed evidence |
|---|---:|---:|---:|---:|
| 4B baseline | 203/300 | 17/60 | 30 | 67 |
| 4B LoRA | 229/300 | 13/60 | 37 | 34 |
| 35B frozen | 263/300 | 35/60 | 37 | 0 |

The adapter improved field counts while reducing fully correct cases. It remains experimental. The Mac also offers a separate 35B read of broader passages. A quotation must appear exactly once among those passages. The interface discloses re-located citations. The second read cannot change a price or clear a planning check.

**Retrieval.** The [CUAD experiment](research/v4/README.md) used 510 source contracts, 7,674 training windows, 24 validation candidates and 102 official test contracts. Among the 29 test contracts with the target clause, first-place hits rose from 9 to 19 with the combined score. On nine previously reviewed UK instruments the count fell from 9 to 8. The checkbox is optional. CUAD provides a proxy for termination retrieval, with no labels for a UK lease's operative date or financial effect.

## Reproduce

Read the saved predictions independently of the app. The scorer rejects mismatched digests, page counts and duplicate IDs within a file.

```sh
python -m tools.score_reader research/reader/*-expert.json
python -m tools.score_reader research/reader/first-*.json
```

For a new run, follow [installation](README.md), obtain the public sources from [the manifest](tests/reference4.json) where permitted and keep them outside version control. Save the originals as K.pdf through V.pdf under private. Launch the local service, set LEASELAB_URL to its printed loopback URL with a trailing slash, and use Node with Playwright Chromium installed.

```sh
export LEASELAB_URL=http://127.0.0.1:51887/  # replace with the local service URL
READER=expert REPORT=private/check.json node tests/fresh.cjs private/{K,L,M,N,O,P,Q,R,S,T,U,V}.pdf
python -m tools.score_reader private/check.json
```

[The scanned-file test](tests/scan4.cjs) takes a local copy of N as its first argument. It drives the hosted UI from file selection to the five-year planning case and verifies the source link.

For the browser readers use READER=small or READER=medium and set WEIGHTS to the matching pinned GGUF. A new run of the published code uses the revised rules. It cannot reproduce a historical first pass simply by selecting a different model. Never commit third-party PDFs, exported document text or weights.
