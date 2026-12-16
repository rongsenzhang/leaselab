# LeaseLab extraction audit

**16 December 2026 · Historical runs through commit `4cdf603`**

On the one new lease tested after the reader was frozen, the reader recovered **3 of 4** eligible fields with page evidence. It found the tenant, six months’ notice and the £300,000 payment. It missed the operative break date. A reviewer had already identified the lease’s page range. This test says little about finding the right lease in a filing or interpreting all conditions.

## Test design

The target was the ordinary tenant break option in each historical instrument. An AI collaborator read the sources independently of the model outputs and supplied the reference annotations. No human lease specialist adjudicated them. All four documents were selected for having a break provision. Two use related drafting at Milton Park. The sample cannot establish general accuracy, performance on leases without a break right, or present eligibility to exit.

We counted four possible fields per lease. Each needed a single supported value and a citation to the original PDF page establishing it. The holder and minimum notice in months were eligible in every case. Only D had a single express break date and a fixed additional payment in pounds. Candidate passages alone earned no credit. Missing, rejected and incorrectly sourced values each counted as a miss on eligible fields.

Dates in a schedule, a formula, redactions and unknown sums were excluded from the denominator. Leaving them blank earned no points. The measure does not penalise every false positive or test schedule completeness, fees inclusive of VAT, service deadlines, conditions or waivers. The fields within one lease are correlated.

## Results with a supplied page range

| Run | A | B | C | A–C only | D, separate new lease |
| --- | --- | --- | --- | --- | --- |
| Original V1, live local inference | 0/2 | 0/2 | 2/2 | 2/6 | 2/4 |
| First V2 pass, `61a6f26` | 2/2 | 1/2 | 0/2 | 3/6 | No run |
| Revised reader, `4cdf603` | 2/2 | 2/2 | 2/2 | **6/6 retrospective** | **3/4 frozen test** |

V1 retained the holder and notice for C and D only. The first V2 pass lost C entirely and retained only B’s holder. After examining A–C, the revision could recover a uniquely matching passage despite an incorrect passage identifier and reuse an already verified right clause for notice. These changes recovered C and B respectively. **A–C became development examples.** D was the only new case for the revised reader. No pooled test score is warranted.

On D, both readers retained the holder and notice on p. 488. The revision also retained the payment there. Page 464 was retrieved, but the timing evidence selected by the revision came from the non-binding summary on p. 463 and a different conditional right on p. 489. It emitted no single date. The summary repeated the right date but could not substitute for the operative definition. The scoped run also retained no verified conditions for D. Every V2 result required review.

## Source register and reference values

Links point to the original files as retrieved on 16 December 2026. Pages are one-based, inclusive and counted from the start of the PDF. Hashes cover each entire file. The underlying contracts and model transcripts are omitted.

| Source and instrument | Pages supplied | Eligible holder and minimum notice | Date and additional payment |
| --- | --- | --- | --- |
| [A · Adaptimmune, exhibit 10.3](https://www.adaptimmune.com/investors-and-media/sec-filings/all-sec-filings/content/0001104659-18-017694/0001104659-18-017694.pdf) · 39 Innovation Drive, Milton Park · 2018-02-28 | 123–141 | Tenant, 12 months, p. 133 | Four dates, pp. 123–124. First option only carries a formula, p. 133. |
| [B · Immunocore, exhibit 10.13](https://www.immunocore.com/investors/financials-filings/sec-filings/content/0001140361-21-001312/0001140361-21-001312.pdf) · 91 Park Drive, Milton Park · 2017-03-28 | 858–888 | Tenant, 6 months, p. 877 | Four dates, p. 864. No fixed additional sum identified in the option on p. 877. |
| [C · GLA Land and Property / Dockyards London](https://www.london.gov.uk/media/112063/download) · Area 2, Silvertown Square · 2022-09-09 | 1–35, excluding annexes | Tenant, 6 months, p. 23 | Date redacted on p. 6. No distinct fixed sum visible on pp. 23–24. |
| [D · ADC Therapeutics, exhibit 4.19](https://app.quotemedia.com/data/downloadFiling?webmasterId=101533&ref=115732338&type=PDF&symbol=ADCT&companyName=ADC+Therapeutics+SA&formType=20-F&dateFiled=2021-03-18) · Level 7, White City Campus, London · 2021-01-28 | 459–491 | Tenant, 6 months, p. 488 | **2026-01-28**, p. 464. **£300,000** plus applicable VAT, p. 488. Waiver and reimbursement provisions continue on p. 489. |

- **A** has a first date of 2023-02-28 derived from commencement and the fifth anniversary. The express dates are 2027-10-24, 2031-10-24 and 2036-10-24. The first payment depends on six months of principal rent at the rate immediately before that break, plus VAT. Using six months as notice would halve the actual requirement.
- **B** lists 2020-09-28, 2025-09-28, 2030-09-28 and 2035-09-28. The first option depends on another lease. Page 865 contains separate rent review dates.
- **C** is a redacted venue lease. Clause 6.11.3 governs the target option. The separate landlord and financial viability provisions cannot fill the obscured date. An unknown fee cannot be set to zero.
- **D** has a separate planning contingency on p. 489. Its ten working days cannot replace the notice period under clause 8. The ordinary date had passed by the audit date. The document does not establish what actually happened.

## Whole-file diagnostic

We repeated the revised run without supplying the exhibit boundaries. This reused the same files. The reader ranked text windows within a 32,000-character budget. The omission counts below refer to candidate text windows.

| File | PDF pages | Omitted windows | Retained single values |
| --- | ---: | ---: | --- |
| A | 174 | 11 | Tenant, 12 months |
| B | 1,074 | 66 | Tenant only, across multiple leases |
| C | 234 | 0 | Tenant, 6 months |
| D | 496 | 34 | Tenant, 6 months, £300,000 |

**B exposes a scope failure.** The reader mixed the target clause on p. 877 with clauses on pp. 911 and 944. It found six and twelve months and withheld a single notice value. Even the common holder label cannot identify the intended lease. These runs diagnose retrieval and scope. They are excluded from the field comparison.

A useful next test would require the reader to identify one instrument and its property before extracting any terms, then check that every retained page belongs to that instrument. It should prefer operative definitions to summaries and preserve separate contingent rights. Any rerun after seeing D is retrospective. A new prospective test needs fresh properties, independent expert labels and cases without a tenant break.

## Reproduction record

Both readers used local MLX inference with [Qwen3-4B-Instruct-2507, 4-bit](https://huggingface.co/mlx-community/Qwen3-4B-Instruct-2507-4bit/tree/50d427756c6b1b2fe0c0a10f67fbda1fc8e82c1b) at temperature zero. The V2 results combine model selection with Python source checks and parsing. They measure the pipeline as run. Check the file hashes before using these page references. Pin the reader version, use the indicated range, and compare retained values and cited pages against the table above. Later builds need their own results.

| Input or implementation | SHA-256 |
| --- | --- |
| A | `5ae9caf8389c089055fdcc0227c3a2edd8f11aa5f888ca8d7d8cb90514859c52` |
| B | `b5822cb2b5031e82c2a23c45c242fe7aa2dc08525b7cf041e24a5a21d58dceae` |
| C | `a6edf0daeded5a9a5b5053fd63756181efb32f5304cb2a9f8fe407aed5410e63` |
| D | `ac93f75e6278ce0fe7288e9939e919284adf69525702d72729aa453bbc04a726` |
| V1 evidence module | `7da17ddb73f6196012d5b43dc6dbf091140815a7cb7570fcea851a5c927a0523` |
| First V2 reader, `61a6f26` | `208b3cf27cb3832e99dd0e6a81a7e1075c81c47f41c54a4daec46ed0ef9190c1` |
| Frozen reader, `4cdf603` | `c1c95ce8880167f581ea239a03c6c358c25444dc8bfd41769ae431f97568fcd2` |

### Why the earlier V1 figure differs

The earlier **18/19** came from two SmartKem instruments on the same Manchester floor with related drafting. The [2022 renewal](https://ir.smartkem.com/sec-filings/all-sec-filings/content/0001558370-22-013874/0001558370-22-013874.pdf) on pp. 41–53 returned 8/9 and the [2025 lease](https://ir.smartkem.com/sec-filings/all-sec-filings/content/0001558370-25-011221/0001558370-25-011221.pdf) on pp. 27–80 returned 10/10 under a broader field list that included rent redaction, conditions and energy obligations. The 2022 service field lacked a reference and was excluded. The cases and denominators differ, so that figure cannot be compared with the results above.

| Earlier SmartKem input | SHA-256 |
| --- | --- |
| 2022 renewal | `1cd5517c1c9a4d686901ea092c301a2d0099bddd8a6303390fb5f8bd7ee3624e` |
| 2025 lease | `cc5d8810dcc0d8a56db50f0dd1e5e7ae85173a930963b90d0b285722eef4397a` |

## Release retest after opening all labels

The release checks labelled definitions separately from a non-contractual summary. In case D it now carries the date from **p. 464** and excludes the summary on p. 463, recovering **4/4 on a retrospective run**. A, B and C still recover both eligible values each. The revision preserves the four timing candidates on A and B for review. C has no single date or fixed fee. The D date has passed as of the reference snapshot. Subsequent code changes are informed by all four cases. None of these six documents remains unseen.

A second stress test passed each complete PDF to the release without the manually scoped page range. A (174 pages), B (1,074 pages) and D (496 pages) exceeded the retrieval budget. The release suppressed all scalar outputs in these cases. In B, candidate evidence crossed unrelated exhibits. C (234 pages) retained the two supported terms. The system does **not** reliably segment a set of leases. Prioritise a reviewer choosing one exhibit, checking completeness and ruling out amendments. Sparse pages and rejected quotes remain visible even when some fields match.

Tests also cover truncated amounts, deposits, upper bounds, conflicting periods, multiple dates, source substitution and changed seat counts. Synthetic checks validate code paths. They do not establish robustness to malicious PDFs or legal correctness.

A follow-up evaluation should separate drafting families and include leases without breaks, landlord-only cases, contingent rights, scans, variations and conflicting terms. Freeze the code before a lease specialist labels and adjudicates the sample. Report errors per family, unsupported claim frequency, abstention, page retrieval, review time and the number of wrong downstream releases. The present system has no production release capability.
