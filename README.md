# LeaseLab · V3

[Try a new PDF in your browser](https://rongsenzhang.github.io/leaselab/#lease) · [Review the V3 audit](V3_AUDIT.md) · [Open the decision room](https://rongsenzhang.github.io/leaselab/#brief) · [Inspect the Mac notebook](LeaseLab.ipynb)

**Can a different lease change the decision to release 80 desks?** Open one PDF containing two fictional leases. A three-year move to 270 desks saves £172,500 with the first fee and costs an extra £30,000 with the second. Only the fee changes. A payment above £255,000 wipes out the cost advantage in this example.

Independent AI-assisted research prototype. The three offices, desk counts, costs and energy inputs are simulated. The historical leases test document reading. Their premises and outcomes are separate from the simulated offices. No endorsement, customer data or authority to exercise a break is implied.

## Try it

1. Open **Lease evidence**. Select **Try two leases** or **Choose PDF**. Use an authorised English commercial lease or a public filing. Look at the proposed ranges. No page input is needed for recognised documents. Use **Read scanned pages** for image-only text. If recognition is inconclusive, inspect **Adjust pages**.
2. Select **Analyse all 2 with Qwen** for the pair, or **Analyse with Qwen** for a single detected document. Keep the tab open. The first live run needs a modern desktop browser, enough working memory and a roughly 397 MB download from Hugging Face. No account or API key is required. **Saved example** opens a separate, clearly labelled, hash-bound replay.
3. Click the payment, date, notice or holder to check the highlighted PDF passage. **Evidence checks & run details** shows which IDs the model chose, run time, token counts and review flags. Select **Simulate three sites** to deliberately assume valid exercise and transfer a supported fee into a hypothetical comparison. Choose the second lease to repeat. Switching leases clears the last price and assumption.
4. If the fee is uncertain, **Check site limits** compares capacity and displays the break-even amount where feasible. The move remains on hold. After manual review you can use **Set assumptions** with a separate reason and payment. Blank means unknown. Zero is an explicit input.
5. In **Decision room**, compare 260 and 270 desks at peaks of 231 and 235 people. Change the time horizon and inspect **Trade-offs**. **Model tests** contains separate, precomputed experiments.

| Capability | GitHub Pages | Local Apple silicon edition |
|---|---|---|
| PDF review | PDF.js, structural boundary detection, local English OCR, evidence highlights | Same browser flow, plus optional [Vision OCR](tools/OCR.md) |
| Live inference | Qwen3 0.6B Q4_K_M via llama.cpp / WebAssembly in the tab | Same, plus a separate MLX Qwen3 4B reader for one selected exhibit |
| Decision | Three capacity checks, discrete Pareto comparison, print and JSON | Same interface, plus a Python workflow and notebook |
| Research | Saved comparisons | Python and PyTorch reruns |

The web app [proposes boundaries](docs/sections.js), [retrieves clause candidates](docs/clauses.js) and [asks Qwen](docs/analysis.js) to select evidence IDs or abstain. Code checks the actual page text and the consistency of field values. The model can also propose a short review question. A second, narrower prompt can check a missed grant. The [planner](docs/solve.js) computes costs separately. Read the [scope, first attempts and failure cases](V3_AUDIT.md) before interpreting results.

## Data and limits

GitHub Pages serves the app. Its browser reader has no remote inference endpoint. On the hosted path, selected files, OCR images, prompts and model outputs are processed in the tab. Network requests load the site assets and the pinned model. GitHub and the model host see ordinary web request metadata. A verified weight file can be supplied manually if the download fails. The app reuses weights in the current tab and attempts browser caching across visits. Availability depends on storage policy. Removing the PDF releases the model worker and clears the review and lease assumptions. Keep exports private.

Use a trusted desktop browser. Maximum input is 64 MiB, 1,500 pages and 32 million normalised characters. The text search keeps up to 80 ranked passages. OCR is optional for up to 40 sparse pages. Rules focus on ordinary English commercial break clauses with month-based notice and fixed GBP payments. Check dates, related instruments, service requirements, conditions and all OCR manually.

## Local installation

Tested on an Apple silicon Mac with Python 3.12. The initial setup needs the internet for packages and roughly 2.3 GB of model weights. Verify you have Python 3.12 installed. Run these in a terminal at the project root.

```sh
./setup.command
./Open_Lab.command
```

Alternatively, run `./Open_Notebook.command` and execute [LeaseLab.ipynb](LeaseLab.ipynb) from the first cell. The first example downloads the public SmartKem filing if absent and checks its SHA-256. For a different contract, use a local path and its inclusive, one-based PDF range. Each MLX generation is fresh. The optional OCR workflow requires Apple command line tools. `LEASELAB_PYTHON` can point to a Python 3.12 executable. The shared runtime lives under `~/.cache/qmul-leaselab`.

The MLX web bridge binds to 127.0.0.1. Only the Mac model button sends a PDF to that local process. Browser OCR stays in the tab. For MLX with scans, open a separate searchable derivative. The Python notebook retains explicit page inputs for reproducible runs. Clear its outputs before committing.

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
node --test tests/sections.mjs tests/analysis.mjs
node tests/clauses.mjs
# With Playwright, Chromium and WebKit installed
PYTHON=python node tests/sections.cjs --ocr
node tests/live.cjs
node tests/live.cjs https://rongsenzhang.github.io/leaselab/ webkit
```

The browser checks above use Node 24. To rerun the saved experiments in a separate Python 3.12 environment, install `research/requirements.txt`, change into `research/` and run `python experiments.py`, `python bdg2.py` and `python sensitivity.py`. See the [experiment notes](research/README_ZH.md) for splits and interpretation. No third-party lease PDFs, raw meter readings or model weights are redistributed. Rebuild the fictional fixtures with `python -m tools.fixture` and `python -m tools.packet` in the MLX environment.

The interface uses locally served [wllama](docs/vendor/wllama/README.md), [Tesseract.js](docs/vendor/ocr/README.md), [PDF.js](docs/vendor/README.md), [DM Sans](docs/type/dm-sans-OFL.txt) and [Newsreader](docs/type/newsreader-OFL.txt). The sample inputs and measurements are provided for research and demonstration.

### Reproduce the four-case retest

On the configured Mac, `python -m tools.evaluate --download` retrieves missing public filings into the ignored `private/challenge` directory, verifies the bytes and uses the one-based page ranges in [exhibits.json](tests/exhibits.json). The labels are compared only after generation. Run `python -m tools.evaluate --whole` next for the unscored whole-file diagnostic. These are regression checks of the current code, not new blind tests.

For the cost sensitivity experiment, open **Lease evidence** and scroll to **Can one payment change the shortlist?** Keep 270 desks, three years and a peak of 235. The modelled break-even fee is £255,000. Substituting the £300,000 historical ADC amount for the separate SmartKem amount turns a £149,811.50 saving into £45,000 of additional cost. The hypothetical exercise uses only the fee as a parameter. Neither tenant's actual move or notice history is known.

With Playwright and its Chromium and WebKit binaries available to Node, run `node tests/site.cjs` against the public site or pass the local server URL as its first argument. It exercises both historical scenarios, a fictional PDF, rendered highlights, cleared assumptions, decision controls and five viewport widths. It checks for unexpected network requests on that path.
