// node tests/sections.mjs · synthetic page strings only
import assert from "node:assert/strict";
import { test } from "node:test";
import { segment } from "../docs/sections.js";

const cover = "DATED 5 October 2020 (1) North (2) East LEASE of the upper floors";
const registry = "Prescribed clauses LR1. Date of lease LR2. Title number";
const terms = "The Landlord lets to the Tenant. The Break Date is the fifth anniversary.";
const signatures = "Executed as a deed by both parties";
const core = [cover, "Table of contents 1. Interpretation", registry, terms, signatures];

function check(pages, expected) {
  const sections = segment(pages);
  assert.deepEqual(
    sections.map(({ start, end }) => [start, end]),
    expected,
  );
  let prior = 0;
  for (const { start, end, title, reason, confidence } of sections) {
    assert.ok(start > prior && end >= start && end <= pages.length);
    assert.ok(title && reason && ["high", "review"].includes(confidence));
    prior = end;
  }
  return sections;
}

test("A lease with no exhibit number can have internal contents and an opening", () => {
  const pages = [...core.slice(0, 3), "Lease particulars", "THIS LEASE is made between two parties", terms];
  assert.equal(check(pages, [[1, pages.length]])[0].confidence, "high");
});

test("An index and a financial statement cannot substitute for a lease", () => {
  check([], []);
  check(["", "3", "Scanned image"], []);
  check(
    [
      "Exhibit index. Exhibit 3.1 Lease of premises Exhibit 3.2 Rent security deposit deed",
      "Annual report. The tenant and the landlord settled annual rent.",
      "Lease liabilities include office rents payable after the break date.",
    ],
    [],
  );
});

test("Exhibits with a detached marker, cover footer or front label stay separate", () => {
  const parts = [
    "Consolidated statements of cash flows",
    "Exhibit 8.1",
    ...core,
    cover + " Exhibit 8.2",
    terms,
    "EXHIBIT 8.3 COMMERCIAL LEASE",
    registry,
    terms,
    signatures,
    "Exhibit 9.1 Certification pursuant to reporting requirements",
  ];
  const hits = check(parts, [
    [2, 7],
    [8, 9],
    [10, 13],
  ]);
  assert.match(hits[1].title, /8\.2/);
});

test("Prior instruments mentioned inside a lease do not create new sections", () => {
  const pages = [
    "RENEWAL LEASE by reference",
    terms,
    "Previous Lease means a lease dated 25 April 2012.",
    "a deed of variation dated 8 July 2015 and made between two companies.",
    "Lease shall continue until the expiry date.",
    signatures,
    "Exhibit 1.2 RENT SECURITY DEPOSIT DEED",
    "The Tenant must pay a deposit to the Landlord.",
  ];
  assert.match(check(pages, [[1, 6]])[0].title, /Renewal/);
});

test("A separate amendment stops the candidate and prompts review", () => {
  const amendment = "First amendment to the lease between Landlord and Tenant";
  const out = check([...core, amendment, terms, signatures], [[1, core.length]]);
  assert.equal(out[0].confidence, "review");
  assert.match(out[0].reason, /amendment/);
  check([amendment, terms], []);
});

test("Two unnumbered instruments may follow each other without a blank page", () => {
  check(
    [...core, "OFFICE LEASE of the west unit", terms, signatures],
    [
      [1, 5],
      [6, 8],
    ],
  );
  const open = "THIS LEASE is dated 8 May 2021 and made between the Landlord and Tenant.";
  check(
    [open, terms, signatures, open, terms],
    [
      [1, 3],
      [4, 5],
    ],
  );
});

test("A numbered survey annex is excluded with a caveat, ordinary lease plans remain", () => {
  const normal = [...core, "Annexure 1 Plans", ""];
  check(normal, [[1, normal.length]]);
  const out = check(
    [...core, "ANNEX 1 Site condition", "Condition Survey", "Photo Survey"],
    [[1, core.length]],
  );
  assert.equal(out[0].confidence, "review");
  assert.match(out[0].reason, /annexes/);
});

test("An extract without its cover is marked for review", () => {
  assert.equal(check([registry, terms], [[1, 2]])[0].confidence, "review");
  assert.equal(
    check(["The tenant may end this lease by notice to the landlord."], [[1, 1]])[0].confidence,
    "review",
  );
});

test("Underlease particulars inside consecutive agreements do not split them", () => {
  const section = [
    "PRESCRIBED CLAUSES LRl. Date of lease LR2. Title number",
    "LR9. Rights of acquisition etc.",
    "UNDERLEASE PARTICULARS DATE 1 May 2023 LANDLORD North TENANT West",
    "Index Clause Page",
    "THIS UNDERLEASE is made between these parties",
    terms,
    signatures,
  ];
  const pages = [
    "Exhibit 3.2 UNDERLEASE of the lower floor",
    ...section,
    "Exhibit 3.3 UNDERLEASE of the upper floor",
    ...section,
  ];
  const hits = check(pages, [
    [1, section.length + 1],
    [section.length + 2, pages.length],
  ]);
  assert.match(hits[0].title, /Underlease/);
});

test("Reused exhibit numbers cannot produce overlapping ranges", () => {
  check(
    ["Exhibit 2.1 Lease of floor 1 landlord tenant", "Exhibit 2.1", "Lease of floor 2 landlord tenant"],
    [
      [1, 1],
      [2, 3],
    ],
  );
  check(
    [
      "First amendment to lease",
      "This lease is dated 1 March 2020 and made between landlord and tenant",
      terms,
    ],
    [],
  );
  check(["Commercial lease summary", terms], []);
});

test("A fresh recital after an exercise clause cannot supply the previous lease's fee", () => {
  const first =
    "Office Lease of Unit A. The landlord is Firm X and the tenant is Firm Y. " +
    "The tenant may end this lease on the Break Date by giving six months' prior written notice.";
  const next =
    "This lease is made between Firm M (Landlord) and Firm N (Tenant) for Unit B. " +
    "The break payment is £95,000.";
  const result = check(
    [first, next],
    [
      [1, 1],
      [2, 2],
    ],
  );
  assert.deepEqual(
    result.map((s) => s.confidence),
    ["review", "review"],
  );
  assert.match(result[0].reason, /boundary/);
  check(
    [cover, registry, first.slice(first.indexOf("The tenant may")), "Occupier covenants", next],
    [
      [1, 4],
      [5, 5],
    ],
  );
  check(
    [
      "Commercial lease. Break premium is GBP 2,500.",
      "This underlease is made between a landlord and a tenant.",
      terms,
    ],
    [
      [1, 1],
      [2, 3],
    ],
  );
});

test("The first formal opening belongs with its cover and registry particulars", () => {
  const title = "Office Lease of Unit A. The landlord is Firm X and the tenant is Firm Y.";
  const intro = "This lease is made between Firm X (Landlord) and Firm Y (Tenant) for Unit A.";
  check([title, intro, terms], [[1, 3]]);
  check(
    [title, registry, "Lease particulars. Annual rent £50,000. Break Date 1 April 2030.", intro, terms],
    [[1, 5]],
  );
  check([title, "Table of contents. Tenant may end this lease. Break fee £12,000.", intro, terms], [[1, 4]]);
  check(
    [
      title,
      "The tenant may terminate the lease on the break date.",
      "This lease made on the date and between the parties specified in the Prescribed Clauses.",
      terms,
    ],
    [[1, 4]],
  );
});

test("First dated recital after register entries stays with the cover until the next report appendix", () => {
  const recital = "LEASE dated BETWEEN: (1) East as Landlord (2) West as Tenant";
  const bundle = [
    "Planning Report Appendix B Lease Document",
    cover,
    registry,
    "LR5. Statements",
    "LR11. Easements",
    recital,
    terms,
    signatures,
    "Planning Report Appendix C Rating Records",
    "Rateable value of premises",
  ];
  check(bundle, [[2, 8]]);
  check(
    [cover, registry, recital, terms, recital, terms],
    [
      [1, 4],
      [5, 6],
    ],
  );
  check(
    [cover, registry, signatures, recital, terms],
    [
      [1, 3],
      [4, 5],
    ],
  );
  check(
    [cover, registry, terms, recital, terms],
    [
      [1, 3],
      [4, 5],
    ],
  );
  check(
    [cover, registry, "Exhibit 9.1 " + recital, terms],
    [
      [1, 2],
      [3, 4],
    ],
  );
});

test("A surety covenant headed new lease on disclaimer stays with the current instrument", () => {
  check(
    [
      ...core.slice(0, 4),
      "7.2 New Lease on Disclaimer etc 7.2.1 The Landlord may require the Surety to enter a new lease.",
      "7.3 The Tenant's covenants",
      signatures,
      "Lease plan",
    ],
    [[1, 8]],
  );
  check(
    [...core, "New lease of the shop", terms],
    [
      [1, 5],
      [6, 7],
    ],
  );
});

test("An OCR cover and execution page delimit a lease in a bundle of correspondence", () => {
  const file = [
    "Board meeting minutes",
    "",
    "Page 8 Datcn Lease : relating to shop premises between landlord and tenant",
    registry,
    terms,
    signatures,
    "Page 42",
    "District Council Telephone 1234 Dear Sir This concerns the property.",
    "Yours faithfully",
  ];
  const out = check(file, [[3, 6]]);
  assert.equal(out[0].confidence, "review");
  assert.match(out[0].reason, /correspondence/);
  check([...core, "", "Annex 3 Form of notice. Dear Tenant. Write to this office."], [[1, 7]]);
  check([...core, "", "Floor plans and amenities"], [[1, 7]]);
});

test("A described exhibit divider precedes the actual lease cover and attached plans", () => {
  const pages = [
    "Exhibit 2 Franchise agreement",
    "Trading obligations and commercial terms",
    signatures,
    "Exhibit 3 Lease dated 1 March 2018. Refer to the supporting statement.",
    "08 // 1 Dated March 2018 NORTH and SOUTH LEASE relating to the storage unit",
    "Table of contents",
    "This deed is dated March 2018 between the Landlord and Tenant.",
    terms,
    signatures,
    "",
    "Annex Photographic schedule of condition",
    "Warehouse plans",
    "",
  ];
  check(pages, [[5, pages.length]]);
});

test("An adjacent dated cover and first recital share an envelope, subject to source review", () => {
  const envelope = " DocuSign Envelope ID: 12345678-1234-1234-1234-123456789012";
  const intro = "LEASE dated 20 October 2020 BETWEEN: (1) Landlord (2) Tenant";
  const other = intro + envelope.slice(0, -1) + "9";
  const hit = check([cover + envelope, intro + envelope, terms], [[1, 3]]);
  assert.match(hit[0].reason, /dates and party names/);
  assert.equal(hit[0].confidence, "review");
  check([cover + envelope, other, terms], [[2, 3]]);
  check([cover + envelope, "Unrelated divider", intro + envelope, terms], [[3, 4]]);
  check(
    [cover + " " + terms + envelope, intro + envelope, terms],
    [
      [1, 1],
      [2, 3],
    ],
  );
  check([cover + envelope, "Exhibit 4.3 " + intro + envelope, terms], [[2, 3]]);
});

test("A cropped register start and an official copy's rear title sheet stay in the same lease", () => {
  const note = " This official copy is incomplete without the preceding notes page.";
  const start =
    "LR2.Title number(s) LR2.1 Landlord’s title number LR3. Parties to this lease Landlord and Tenant" + note;
  const end = cover + note;
  const packet = [
    "Official copy notes",
    start,
    terms + note,
    signatures + note,
    "Legal warning" + note,
    end,
    note,
  ];
  check(packet, [[2, 7]]);
  check(["LR2.Title number(s) and party names", terms], []);
  check(
    [...packet, terms],
    [
      [2, 5],
      [6, 8],
    ],
  );
  check(
    [start, terms + note, signatures + note, "Exhibit 1.3 " + end, terms],
    [
      [1, 3],
      [4, 5],
    ],
  );
});
