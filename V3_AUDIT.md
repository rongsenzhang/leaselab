# LeaseLab V3 · Can a visitor bring an unseen lease?

[Live reader](https://rongsenzhang.github.io/leaselab/#lease) · [Application](docs/app.js) · [Previous Mac audit](AUDIT.md)

A visitor can select a previously unseen PDF, inspect proposed lease ranges, run a small language model on each and carry a reviewed candidate into a three-site simulation. The strongest evidence is a run on an unmodified investor filing with no page hints. The failures below show why the results still need review.

## What actually runs

1. [PDF.js and optional OCR](docs/inspect.js) read a local file. The file hash, PDF page numbers and offsets into each normalised page bind evidence to the input. Click a retained field to inspect the page. An OCR highlight refers to the recognised image region. Verify the image itself.
2. [Boundary detection](docs/sections.js) uses document structure, exhibit markers, titles, parties, register entries, operative wording and the next instrument. A list of contents alone is insufficient. Each candidate is a separate scope. Uncertain boundaries are marked for checking. An unresolved file can require OCR or manual correction. The UI blocks an interval crossing two detected leases. A missed boundary remains possible.
3. [Candidate retrieval](docs/clauses.js) searches each scope for ordinary break grants, notice, dates, fees and conditions. [Qwen3](docs/inference.js) runs locally via WebAssembly, selects IDs from those passages or abstains and can draft a short question. A grammar constrains the output. With just one candidate, the task is acceptance or abstention. The LLM cannot discover terms omitted by the retriever. This is a hybrid extraction exercise, with no demonstrated improvement over a rules-only baseline.
4. [Reconciliation](docs/analysis.js) checks evidence IDs, field types, scope, literal spans and conflicting values. Separate grants receive separate prompts. A missed grant can trigger one narrower retry. IDs and timing are available under **Evidence checks & run details**. A question must share content words with the selected condition. This check cannot establish meaning. The model never supplies raw prices to the cost calculation.
5. [The decision room](docs/solve.js) checks peak capacity at A, B and C and compares feasible layouts across cost, electricity and headroom. A click explicitly simulates a valid exit using an evidenced amount. An unknown fee, OCR-derived result or unresolved attribution holds the move and allows capacity screening. A manually entered scenario is still possible. Notice periods, dates and conditions guide review. They cannot establish service or actual eligibility. Only the fee transfers to the quantitative scenario. The sites are synthetic and independent of the lease premises.

## First attempts and subsequent changes

One-based inclusive PDF pages. Reference readings came from a separate AI-assisted inspection of the sources, without expert adjudication. Development involved small, selected English-language cases. No population accuracy or production claim follows.

| Public source | Earlier frozen run on the entire file | After inspecting failures |
|---|---|---|
| [E · Hologic, 551 pages](https://d18rn0p25nwr6d.cloudfront.net/CIK-0000859737/998d256e-e166-4d04-8a28-cedc45e4c93b.pdf) | Correct range 120–184. Missed the tenant and notice. | Tenant, six months on p. 164. Multiple possible dates on p. 129 remain under review. No supported fixed fee. |
| [F · 24 scanned pages](https://s3-eu-west-1.amazonaws.com/agents-society-assets-files/9fcc4e59759211a515024796a5a0af1a-first-floor-48a-the-grove-completed-lease-signed-by-client.pdf) | No scope without OCR. | English OCR recovered text from 22 pages in a Chromium test. Range 1–24. Tenant, three months on p. 17. Check pp. 4–5 and handwritten dates on p. 2. Keep pricing on hold. |
| G · E and F concatenated locally | Found only the digital lease. | After OCR, ranges 120–184 and 552–575. Reused inputs, no additional independent observations. |
| [H · Endava, 911 pages](https://investors.endava.com/sec-filings/content/0001628280-18-008945/0001628280-18-008945.pdf) | Incorrectly split two underleases into four parts, with breaks at pp. 601 and 647. | Ranges 598–643 and 644–701. Both instruments distinguish separate tenant and landlord clauses with nine months each on pp. 621–622 and 671–672. Both use 22 July 2018. No fixed fee imported. These underleases share drafting. |

### A further file held back through the first run

[J · Summit Therapeutics, 352 pages](https://s206.q4cdn.com/652410165/files/doc_downloads/Announcements/2017/2017-Annual-Report-on-Form-on-20-F.pdf) contains [exhibit 4.25](https://www.sec.gov/Archives/edgar/data/1599298/000119312517104086/d365559dex425.htm). The reader files were frozen and run before opening the reference labels. The Chromium test supplied verified weights locally and passed the whole document. It supplied no page range or labels.

| Check | First result | Current regression target |
|---|---|---|
| Instrument | pp. 308–347 | Same |
| Holder and notice | Tenant and nine months, p. 332 | Same |
| Break date | 17 February 2022, p. 345, a repeated particulars entry | Same date, explicit definition on p. 318 |
| Fixed amount | £55,378, p. 318 | Same. Also inspect payment conditions on p. 332 and service on p. 331. |

All four scalar values agreed with the reference. The initial date citation was weaker than the definition. The change prioritises an explicit definition over a repeated identical date, retaining both candidates for audit. This correction is a retest. The document shares drafting conventions with earlier Milton Park examples. One new document cannot establish generalisation to unfamiliar drafting.

The 2022 date is historical. In a separate hypothetical, the three-year margin before an exit fee is £255,000 at 270 desks. Subtracting £55,378 leaves **£199,622**. The calculation assumes timely exercise, excludes VAT and unspecified exit costs, and says nothing about the tenant's actual savings.

## How to reproduce

Use Node 24 and a Playwright installation with Chromium and WebKit. Save the four public files above locally as J.pdf, H.pdf, E.pdf and F.pdf. Keep them outside the served directory. The driver checks each digest before use, selects the file through the browser, clicks the visible controls, then compares the displayed outputs with expectations. Page ranges and expected values stay in the test process. Only the scanned example triggers OCR.

```sh
node --test tests/analysis.mjs tests/sections.mjs
node tests/clauses.mjs
node tests/site.cjs
node tests/live.cjs
node tests/live.cjs https://rongsenzhang.github.io/leaselab/ webkit
node tests/filings.cjs private/v3_challenge/{J,H,E,F}.pdf
```

The last three commands use fresh browser contexts and download the pinned model. The paired test also checks highlighted evidence, independent fees, clearing the prior assumption, cross-scope rejection and both simulation outcomes. The filings test checks GET-only traffic, expected hosts and one model download across the session. To run from a local static server, supply its URL with a trailing slash as the first argument to the site and live tests or through LEASELAB_URL for the filings test.

Current safeguards cannot resolve every amendment, split two instruments sharing a single page, reliably interpret handwriting or detect all embedded instructions. A useful next evaluation would hold out entire drafting families, adjudicate boundaries, roles, conditions and references independently and compare rules alone with rules plus Qwen, including false fee transfers and abstentions.
