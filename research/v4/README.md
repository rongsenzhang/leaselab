# Can supervised search surface an exit clause sooner?

On the official CUAD test, combining a learned score with the existing keyword rules moved the first correct result to rank one in **19 of 29** positive contracts, up from **9 of 29**. On nine previously reviewed UK lease instruments, the tenant grant page came first in **8 of 9** with the learned score and **9 of 9** with the existing rules. LeaseLab therefore keeps the existing rules as the default and offers the trained scorer as a comparison.

These are retrieval tests. A search hit cannot establish who can leave, when notice is due, which conditions have been met or what the exit costs. The model affects the ordering and retention of keyword matches. The evidence reader and the three-site calculation operate independently. No language model weights were changed in this experiment.

## Training data and separation

The Atticus Project publishes [CUAD v1](https://www.atticusprojectai.org/cuad/) under [CC BY 4.0](https://www.atticusprojectai.org/datasets/). See [the licence](https://creativecommons.org/licenses/by/4.0/) and [Hendrycks, Burns, Chen and Ball, 2021](https://arxiv.org/abs/2103.06268). The source is the [project's archive](https://github.com/TheAtticusProject/cuad/blob/main/data.zip). The download is pinned by SHA-256 in [corpus.py](corpus.py). Changes include selecting one annotation type, building keyword windows, removing duplicates, hashing features, fitting classifiers and reporting aggregate measurements. Only model parameters, code, source references, split digests and results are distributed here.

We used **Termination For Convenience**. Coverage spans commercial agreements, including contracts without such a right. This is a proxy for the search task in a UK lease. It provides no labels for break dates, fees or validity of notice.

| Split | Contracts | Contracts with the target | Gold spans | Matching keyword anchors | Other anchors |
|---|---:|---:|---:|---:|---:|
| Training | 303 | 113 | 152 | 212 | 7,462 |
| Validation | 82 | 33 | 41 | 43 | 1,752 |
| Official test | 102 | 29 | 41 | 55 | 2,121 |

The 510 source contracts include one duplicate text. We kept the official test set intact. The remaining contracts were grouped by normalised text or a title-derived issuer prefix. We excluded 17 contracts overlapping the test groups and another five sharing exact lowercased keyword windows across splits. A hash of the group controls the development split. The [manifest](split.json) lists SHA-256 text digests. The checker found no cross-split exact text, keyword window or issuer-prefix overlap among the retained records. Similar drafting and undetected corporate relationships may remain.

A window consists of a keyword anchor with up to 112 characters before and 208 after. An anchor must fall entirely within a labelled span to count as a positive. Every other matching anchor is retained as a difficult negative, including incidental termination and determination language. This convention can penalise another keyword close to the same answer. We preserved offsets by replacing each whitespace character individually. CUAD evaluation uses every match in its text, without browser page or result limits. The keywords reached 37 of the 41 test spans and at least one answer in each of the 29 positive documents. No reranker can retrieve a missing candidate.

## Model selection on Apple silicon

We mapped a small set of common variants to shared tokens, normalised numbers and encoded binary unigrams and bigrams into 8,192 FNV-1a hash buckets. Hash collisions are possible. The candidate score is the existing rule score plus six times the classifier output. It is a ranking signal, with no probability calibration.

- Twelve L2 logistic regressions used four regularisation settings and three positive-class weights.
- Four neural networks trained on the Mac GPU with MLX and Metal. Widths of 16 or 48 and positive weights of 4 or 16 produced 12 checkpoints across epochs 4, 8 and 14. They used ReLU, 25% dropout, batches of 256 and AdamW at 0.003.
- Selection maximised validation mean reciprocal rank for the combined score, with average precision and then smaller size as tie-breakers. The best logistic model reached 0.6801 versus 0.6785 for the best neural checkpoint. That small validation difference is weak evidence of comparative performance. The selected model used C = 0.03 and a positive weight of 4. [All 24 trials](validation.json) are available.

The exported [ranker.js](ranker.js) is self-contained and weighs about 81 kB. [ranker.py](ranker.py) reads the same coefficients. JavaScript and Python scores agreed within 1.2 × 10⁻¹⁵ across all 2,176 official test windows in this run. A second training run on the same Mac reproduced the exported bytes, split manifest, tuning results and test report. Other libraries and devices may introduce numerical differences.

## Official test results

The [test report](test.json) uses all 102 contracts for window metrics. First-hit rates and mean reciprocal rank use the 29 positive contracts, with a missing answer contributing zero. Ties follow source order.

| Method | First hit at 1 | First hit in top 3 | Mean reciprocal rank | Window average precision |
|---|---:|---:|---:|---:|
| Existing rules | 9/29 | 21/29 | 0.547 | 0.182 |
| Learned score alone | 19/29 | 28/29 | 0.802 | 0.343 |
| Rules plus learned score | 19/29 | 26/29 | 0.790 | 0.367 |

The combined score gained 10 first-place hits over the baseline, with 19 ties and no losses on that indicator. The paired difference was +34.5 percentage points. The descriptive 95% percentile interval from 10,000 resamples of these positive contracts was +17.2 to +51.7 points. Shared drafting could invalidate the assumption of independent contracts.

Each method also received a diagnostic threshold chosen to maximise validation window F1. These thresholds play no part in the application.

| Method | Precision | Recall | F1 | Negative contracts with at least one flag |
|---|---:|---:|---:|---:|
| Existing rules | 23.3% | 49.1% | 0.316 | 24/73 |
| Learned score alone | 29.9% | 41.8% | 0.348 | 8/73 |
| Rules plus learned score | 39.6% | 34.5% | 0.369 | 5/73 |

The combined threshold missed 36 of 55 labelled keyword anchors. That loss of recall makes this unsuitable as an automatic filter for contract rights.

## Transfer to previously examined leases

[Eight public PDFs](leases.json) supply nine reference leases from [the earlier audit](../../AUDIT.md) and [V3](../../V3_AUDIT.md). H contributes two related instruments. G reuses E and F and is excluded. These are development files previously seen in rule design. They were excluded from fitting the scorer. None of the new V4 blind cases entered this exercise.

[The Chromium replay](lease-audit.cjs) reads each complete file, including English OCR for F, and takes the search pane's global top 80. It filters these retained hits to the reference page interval after ranking. The measure is the first position of a hit **on the tenant grant page**. A correct page can still contain a different clause. This measure is weaker than CUAD's span-level anchor check.

| Method | Page at 1 | Page in top 3 | Mean reciprocal rank |
|---|---:|---:|---:|
| Existing rules | 9/9 | 9/9 | 1.000 |
| Rules plus learned score | 8/9 | 9/9 | 0.944 |

The learned score lowered E's page 164 from first to second. All other tenant pages remained first. Both landlord pages in H remained third. [Per-instrument results](lease-test.json) include changes in retained candidate counts. We observed no improvement in this lease sample. A stronger test would use independently adjudicated leases from previously unseen drafting families, including cases without ordinary tenant options.

## Reproduce

Run from this directory. Training was tested with Python 3.12, Apple silicon, a working Metal backend and Node 24. Evaluation of the saved model does not require MLX. The scripts keep the downloaded archive outside the repository. Set `LEASELAB_CUAD_CACHE` to choose another location.

```sh
python -m pip install -r requirements.txt
python -m unittest -q test_ranker
python train.py
python evaluate.py
```

Training regenerates the model and tuning artefacts here. Evaluation verifies the model digest and writes the test report. For a separate browser replay, use Playwright with Chromium, store the PDF files identified by [leases.json](leases.json) under the existing ignored folders `private/challenge/` for A–D and `private/v3_challenge/` for E, F, H and J, then run `node lease-audit.cjs`. Each filename is its case letter followed by `.pdf`. The harness checks the digest of each PDF and requires the web copy of the model to match the research copy.
