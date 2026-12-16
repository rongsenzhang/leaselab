# LeaseLab

[Open the interactive demo](https://rongsenzhang.github.io/leaselab/) · [Read the extraction audit](AUDIT.md) · [Inspect the notebook](LeaseLab.ipynb)

**Can an office with 350 desks release 80?** In a synthetic three-site case, a late correction changes the peak at Site A from 231 to 235 people. That puts 260 desks above a 90% operating limit. A 270-desk layout still fits. With the example exit payment and all conditions assumed satisfied, it costs £220,188.50 more than staying over one year and £149,811.50 less over three years. One-off costs change the answer.

An independent, AI-assisted research prototype. It uses public historical exhibits, synthetic workplace data and a separate public electricity experiment. It has no customer data, institutional endorsement or authority to give notice. The properties in the PDFs are not the simulated sites.

## Try it in two minutes

1. In **Decision room** select 260 desks. Toggle the 231 and 235 readings. Then try 270 desks over one and three years. Select **Trade-offs** to compare costs, annual energy and spare capacity.
2. In **Lease evidence**, open the links to PDF pp. 32, 57 and 58 of the [2025 issuer filing](https://ir.smartkem.com/sec-filings/all-sec-filings/content/0001558370-25-011221/0001558370-25-011221.pdf). Notice service is unverified. Press **See the case on hold**. The initial brief uses a clearly hypothetical exit for illustration.
3. Choose **Try sample PDF** to replay a saved Qwen run on a fictional two-page lease. Click a quotation to see the page highlight. The replay is bound to the SHA-256 of the included fixture. Or choose your own PDF to search it in the browser. This resets the fee and exit assumption. On the local edition select one exhibit, run Qwen and review each candidate. Deliberately enter a fee, a hypothetical exit assumption and a note to compare a new scenario. A blank payment and £0 have different meanings.
4. In **Model tests** compare the ridge, generative and policy baselines. The measured results include cases where the simpler method wins.

| Capability | GitHub Pages | Local Apple silicon edition |
|---|---|---|
| Layout comparison, print and scenario JSON | Live JavaScript | Same interface |
| PDF inspection | On-device PDF.js search and highlighted pages | Same, plus local inference |
| Language model | Saved SmartKem facts, no live model | MLX Qwen3 4B, pinned 4-bit weights |
| Exact source audit | Links to original pages for the example | Page, span, bounding boxes, file digest and notebook screenshots |
| Scans | Flags pages without usable English text | Optional [Vision OCR](tools/OCR.md) to a separate file |
| Experiments | Precomputed metrics | Python and PyTorch reruns |

## Local installation

Tested on an Apple silicon Mac with Python 3.12. The initial setup needs the internet for packages and roughly 2.3 GB of model weights. Verify you have Python 3.12 installed. Run these in a terminal at the project root.

```sh
./setup.command
./Open_Lab.command
```

Alternatively, run `./Open_Notebook.command` and execute [LeaseLab.ipynb](LeaseLab.ipynb) from the first cell. The first example downloads the public SmartKem filing if absent and checks its SHA-256. For a different contract, use a local path and its inclusive, one-based PDF range. Each MLX generation is fresh. The optional OCR workflow requires Apple command line tools. `LEASELAB_PYTHON` can point to a Python 3.12 executable. The shared runtime lives under `~/.cache/qmul-leaselab`.

The Mac web edition binds to 127.0.0.1 and accepts PDFs in memory only from its own origin. The hosted edition has no model endpoint. It loads static assets and processes selected documents in the browser. Browser inspection supports up to 64 MiB and 1,500 pages and shows up to 80 ranked passages. The page filter restricts these results. Select one exhibit before local inference. Use authorised documents on a trusted machine. Notebook outputs, local OCR derivatives and exported scenarios can be sensitive. Keep them private. Clear notebook outputs before any commit.

## What the software checks

- [Reader](engine/reader.py) retrieves page windows without prescribing a page number. Qwen proposes quotations. Python searches for the literal text, keeps PDF coordinates, rejects unverifiable claims and separately checks explicit definitions. A quote match cannot prove contractual scope. Multiple dates, missing fees and omitted windows trigger review. Whole filings can mix different contracts.
- [Workflow](engine/workflow.py) ties a deliberate scenario to a source digest. It rebuilds the corrected three-site feed and checks the simultaneous peak. Documents never clear a move automatically.
- [Planning](planning/README.md) enumerates five illustrative layouts. Screen each site separately, then minimise cost and electricity and maximise spare places at A. No assumed transfer between sites. Currency is compared in pence.
- [Experiments](research/) compare conditional GAN and DDPM gap filling with simple baselines. Tabular Q-learning allocates a limited review opportunity. The main case uses measured synthetic peaks, with no generated counts substituted. A separate [BDG2](https://www.nature.com/articles/s41597-020-00712-x) check concerns electricity only.

[Audit and source links](AUDIT.md) cover four additional commercial leases. On the one new case after a revision, the reader retained 3 of 4 eligible facts with correct source pages. The subsequent 4 of 4 is a retest after inspecting that case. There is no accuracy estimate for arbitrary leases.

## Checks

```sh
source "$HOME/.cache/qmul-leaselab/venv/bin/activate"
python -m unittest discover -s tests -p 'test_*.py'
python -m unittest planning.test_pareto tools.test_scan_ocr
node tests/solve.mjs
```

The browser checks above use Node 24. To rerun the saved experiments in a separate Python 3.12 environment, install `research/requirements.txt`, change into `research/` and run `python experiments.py`, `python bdg2.py` and `python sensitivity.py`. See the [experiment notes](research/README_ZH.md) for splits and interpretation. No third-party lease PDFs, raw meter readings or model weights are redistributed. The two-page training PDF is fictional and can be rebuilt with `python -m tools.fixture` in the MLX environment.

The interface uses locally served [PDF.js](docs/vendor/README.md), [DM Sans](docs/type/dm-sans-OFL.txt) and [Newsreader](docs/type/newsreader-OFL.txt). The sample inputs and measurements are provided for research and demonstration.

### Reproduce the four-case retest

On the configured Mac, `python -m tools.evaluate --download` retrieves missing public filings into the ignored `private/challenge` directory, verifies the bytes and uses the one-based page ranges in [exhibits.json](tests/exhibits.json). The labels are compared only after generation. Run `python -m tools.evaluate --whole` next for the unscored whole-file diagnostic. These are regression checks of the current code, not new blind tests.

For the cost sensitivity experiment, open **Lease evidence** and scroll to **Can one payment change the shortlist?** Keep 270 desks, three years and a peak of 235. The modelled break-even fee is £255,000. Substituting the £300,000 historical ADC amount for the separate SmartKem amount turns a £149,811.50 saving into £45,000 of additional cost. The hypothetical exercise uses only the fee as a parameter. Neither tenant's actual move or notice history is known.

With Playwright and its Chromium and WebKit binaries available to Node, run `node tests/site.cjs` against the public site or pass the local server URL as its first argument. It exercises both historical scenarios, a fictional PDF, rendered highlights, cleared assumptions, decision controls and five viewport widths. It checks for unexpected network requests on that path.
