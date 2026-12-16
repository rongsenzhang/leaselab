# LeaseLab · V5

[Open the live reader](https://rongsenzhang.github.io/leaselab/#lease) · [V5 blind trial and limitations](V5_AUDIT.md) · [V4 comparison](V4_AUDIT.md) · [CUAD training](research/v4/README.md) · [Earlier Mac notebook](LeaseLab.ipynb)

**Can an office afford to move if the lease quotes no fixed fee?** A proposed exit date changes the time available to recover moving costs. Missing a notice deadline or failing a handback condition can remove a layout from consideration even at a zero fee.

Independent, AI-assisted research prototype. The offices, demand, energy use and cost assumptions are synthetic. Public lease exhibits test reading. No endorsement or real-world savings are claimed.

## Try the anniversary

Choose **Lease evidence → Anniversary → Analyse with Qwen**. The synthetic document names three competing starting dates. Inspect the cited term start on 1 April 2025 and the third-anniversary clause. **Plan the exit** requires selecting 1 April 2028 explicitly. The nine-month planning boundary is 1 July 2027. The unquoted price stays unknown.

On [nine unseen UK files](V5_AUDIT.md), the Mac configuration found four of ten tenant dates with a correct page. The browser 0.6B model returned no dates. Both need human review. Historical dates are included. The browser and local app share the [UK page ranker](research/v5/fit.json) and calendar logic.

## Try a dated decision

1. Open **Lease evidence**, choose **No fixed fee** and click **Analyse with Qwen**. Alternatively, use **Choose PDF** with an authorised English commercial lease. Select **Read scanned pages** for image-only pages. Check the ranges and click the fields or clause references to see the PDF. **Try two leases** demonstrates scope separation. **Saved example** opens a hash-bound replay.
2. Choose **Plan the exit**. For the fictional two-date case, select three years and 270 desks. Set the planning date to 16 December 2026, choose 31 March 2028 and set effective service to 16 December 2026. The illustrative nine-month cut-off is 30 June 2027. Select **Plan timely service** only as a hypothetical and review every condition individually.
3. Leave the payment unknown. With A, B and C at 235, 168 and 89 people, the move has 625 days to recover its costs and the maximum fee at cost parity is £16,491.79. Test **£10,000–£25,000** as a range, add a scenario note and revisit the condition checks. The result ranges from an £8,508.21 loss to a £6,491.79 saving. The interval keeps the move off the Pareto frontier.
4. Under **Months of rent**, enter a hypothetical £60,000 annual rent and three months. Add the basis and review all checks. This tests a £15,000 fee and £1,491.79 saving. Change vacant possession to **Not met** or effective service to 1 July 2027. Both put the move on hold. Switch the option to 31 March 2029 and see why even a free exit loses money over the same horizon.
5. Check the site limits, switch horizons, compare layouts or export the dated assumptions to JSON. The separate historical sensitivity illustration in **Decision room** before linking a file assumes an immediate move. It has no live contract attached.

## What runs where

| Component | Hosted browser | Mac via Open_Lab.command |
|---|---|---|
| Whole-file boundary detection, PDF.js, optional English OCR | Yes | Yes |
| Language models | Qwen3 0.6B or 1.7B, GGUF Q4_K_M via WebAssembly | Same browser models, plus available MLX models on Metal |
| Additional local choices | None | Qwen3.6 35B-A3B, Qwen3 4B baseline and optional 4B LoRA experiment |
| Date evidence | Text and anniversary calculations | Same, plus independent 35B text proposals and optional original-page reading |
| Independent second read | None | 35B re-reads broader passages and proposes literal quotes for separate review |
| Planning | Calendar-based eligibility checks, range analysis and five layouts | Same calculations |
| Experiments | Saved results | Reproducible training and evaluation scripts |

[Document structure](docs/sections.js) proposes page ranges. [Rules](docs/clauses.js) offer per-role evidence IDs to [Qwen](docs/analysis.js). The model can accept, select or abstain. [Supplementary rules](docs/terms.js) retrieve date options, service and condition evidence, including unresolved dates. [The schedule](docs/schedule.js) and [site comparison](docs/solve.js) work independently of generation. The CUAD toggle changes the order and retention of search hits for the next PDF. It never decides whether a lease permits an exit.

To compare readers, keep the same PDF open, select a different model and run the same range again. A highlighted difference links back to the source. Only the current run supplies values to the scenario. Rerunning the analysis clears the previous planning assumptions.

## Data and limits

GitHub Pages serves the app. The selected document, OCR images and prompts stay in the tab on the hosted path. The browser fetches the pinned model from Hugging Face on first use. Allow approximately 397 MB for 0.6B or 1.11 GB for 1.7B, plus working memory. The site and model host receive ordinary request metadata. Weights are verified and reused in this tab. Persistent browser caching depends on available storage. If the download fails, supply the matching GGUF via the error panel. Removing a PDF clears the scenario and releases the browser model worker. Keep exports private.

Use a trusted desktop browser. Limit of 64 MiB, 1,500 pages and 32 million normalised characters. Optional English OCR covers up to 160 sparse pages using up to four workers. The text search retains up to 80 ranked hits. Check all dates, scans, service provisions, side letters, conditions and fees manually. Verify every image reading, anniversary and unresolved date with a reviewer. The app cannot establish legal effectiveness.

## Local installation

Tested on an Apple silicon Mac with Python 3.12. The initial setup needs the internet for packages and roughly 2.3 GB of model weights. Verify you have Python 3.12 installed. Run these in a terminal at the project root.

```sh
./setup.command
./Open_Lab.command
```

Alternatively, run `./Open_Notebook.command` and execute [LeaseLab.ipynb](LeaseLab.ipynb) from the first cell. The first example downloads the public SmartKem filing if absent and checks its SHA-256. For a different contract, use a local path and its inclusive, one-based PDF range. Each MLX generation is fresh. The optional OCR workflow requires Apple command line tools. `LEASELAB_PYTHON` can point to a Python 3.12 executable. The shared runtime lives under `~/.cache/qmul-leaselab`.

After initial setup, the following optional commands install the pinned 35B model (about 20.4 GB) and train the small adapter. Run the web launcher again afterwards. The selector sends scoped excerpts to a service bound to 127.0.0.1 on this Mac. The legacy 4B reader uses the PDF directly and cannot consume in-tab OCR. The separate Python notebook retains the historical workflow with manual page ranges.

```sh
source "$HOME/.cache/qmul-leaselab/venv/bin/activate"
python -m tools.fetch_expert
python -m tools.tune_selector
python -m tools.tune_selector base tuned expert
./Open_Lab.command
```

### Optional Mac page images

After installing the 35B weights, create a separate MLX-VLM environment. The text and vision processes can each hold a copy of the weights. The test machine has 128 GB of unified memory. The 4B adapter is unnecessary for this path.

```sh
V="$HOME/.cache/qmul-leaselab/v5/vision"
"$HOME/.cache/qmul-leaselab/venv/bin/python" -m venv "$V"
"$V/bin/python" -m pip install mlx-vlm==0.8.5
./Open_Lab.command
```

Choose the 35B model. Selected image pages are rendered in the browser and sent to the loopback service on the same Mac. Verify any manuscript additions on the original. Running the static site does not provide this service.

## Related Python experiments and historical comparison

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
node --test tests/sections.mjs tests/analysis.mjs tests/terms.mjs tests/schedule.mjs tests/chronology.mjs
node tests/clauses.mjs
# With Playwright, Chromium and WebKit installed
PYTHON=python node tests/sections.cjs --ocr
node tests/live.cjs
node tests/options.cjs
node tests/anniversary.cjs https://rongsenzhang.github.io/leaselab/ small
node tests/live.cjs https://rongsenzhang.github.io/leaselab/ webkit
```

The browser checks above use Node 24. To rerun the saved experiments in a separate Python 3.12 environment, install `research/requirements.txt`, change into `research/` and run `python experiments.py`, `python bdg2.py` and `python sensitivity.py`. See the [experiment notes](research/README_ZH.md) for splits and interpretation. No third-party lease PDFs, raw meter readings or model weights are redistributed. Rebuild the fictional fixtures with `python -m tools.fixture` and `python -m tools.packet`, then `python -m tools.options_fixture` and `python -m tools.anniversary_fixture` in the MLX environment.

The interface uses locally served [wllama](docs/vendor/wllama/README.md), [Tesseract.js](docs/vendor/ocr/README.md), [PDF.js](docs/vendor/README.md), [DM Sans](docs/type/dm-sans-OFL.txt) and [Newsreader](docs/type/newsreader-OFL.txt). The sample inputs and measurements are provided for research and demonstration.

### Reproduce the four-case retest

On the configured Mac, `python -m tools.evaluate --download` retrieves missing public filings into the ignored `private/challenge` directory, verifies the bytes and uses the one-based page ranges in [exhibits.json](tests/exhibits.json). The labels are compared only after generation. Run `python -m tools.evaluate --whole` next for the unscored whole-file diagnostic. These are regression checks of the current code, not new blind tests.

For the cost sensitivity experiment, open **Lease evidence** and scroll to **Can one payment change the shortlist?** Keep 270 desks, three years and a peak of 235. The modelled break-even fee is £255,000. Substituting the £300,000 historical ADC amount for the separate SmartKem amount turns a £149,811.50 saving into £45,000 of additional cost. The hypothetical exercise uses only the fee as a parameter. Neither tenant's actual move or notice history is known.

With Playwright and its Chromium and WebKit binaries available to Node, run `node tests/site.cjs` against the public site or pass the local server URL as its first argument. It exercises both historical scenarios, a fictional PDF, rendered highlights, cleared assumptions, decision controls and five viewport widths. It checks for unexpected network requests on that path.
