import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { extractTerms } from "../docs/terms.js";

const tenant =
  "The tenant may terminate this lease on the Break Date by giving the landlord at least six months' written notice.";
const owner = "The landlord may terminate this lease on the Break Date by serving nine months' notice.";
const keys = (r) => r.conditions.map((c) => c.key).sort();
const dates = (r) => r.dates.map((c) => c.value);
function check(data, a = 1, b = data.length) {
  const output = extractTerms(data, a, b);
  for (const x of [
    ...output.dates,
    ...output.dateReview,
    ...output.conditions,
    ...output.service,
    ...output.feeEvidence,
  ]) {
    assert.ok(x.page >= a && x.page <= b);
    assert.ok(x.start >= 0 && x.end <= data[x.page - 1].length && x.end > x.start);
    assert.ok(x.quote.trim());
    assert.equal(data[x.page - 1].slice(x.start, x.end), x.quote);
  }
  return output;
}
test("Date lists preserve one-based page and UTF-16 spans across curly punctuation", () => {
  const pages = [
    "🖋 ‘Break Dates’ – means 13 August 2028 and 13 August 2031. Rent Review Date 6 November 2027.",
    tenant,
  ];
  const x = check(pages);
  assert.deepEqual(dates(x), ["2028-08-13", "2031-08-13"]);
  assert(x.dates.every((d) => d.page === 1 && d.quote.includes("2031")));
  const direct = check([
    "The lessee may end the term on 31st March 2029 or on 31 March 2032 by giving prior written notice.",
  ]);
  assert.deepEqual(dates(direct), ["2029-03-31", "2032-03-31"]);
  const ordered = check(["Break Date: 14 May 2031.", "“Break Date” means 14 May 2031.", tenant]);
  assert.equal(ordered.dates[0].page, 2);
});
test("Only absolute dates enter the schedule", () => {
  const x = check([
    "Break Date 1 means the fifth anniversary of commencement. Break Date 2 means 29 February 2028. Break Date 3 means 29 February 2029.",
    "The tenant may terminate the term on Break Date 1 or Break Date 2 or Break Date 3.",
  ]);
  assert.deepEqual(dates(x), ["2028-02-29"]);
  assert(x.flags.some((s) => s.includes("relative")));
  for (const text of [
    "Break Date: 11/12/2028.",
    "Break Date means 21 March 2028 or later.",
    "Break Date means 1 June 2027 to 1 June 2028.",
    "Break Date means the earlier of 5 June 2027 and 5 June 2028.",
    "Break Date: [redacted]. Lease Expiry Date 20 July 2027.",
    "No termination before the Break Date 5 June 2029.",
    "The Tenant shall give prior notice on 2 June 2030.",
  ]) {
    assert.deepEqual(dates(check([text, tenant])), [], text);
  }
  assert.deepEqual(dates(check(["Break Date 2032-02-29", tenant])), ["2032-02-29"]);
});
test("Tenant and landlord dates and conditions stay separate", () => {
  const def = "The Landlord’s Break Date is 1 April 2029. The Tenant’s Break Date is 6 May 2029.";
  const source = [
    def,
    tenant +
      " The tenant must give vacant possession on the Break Date. " +
      owner +
      " The tenant must pay all outstanding rents by the Break Date.",
  ];
  const r = check(source);
  assert.deepEqual(dates(r), ["2029-05-06"]);
  assert.deepEqual(keys(r), ["vacant"]);
  const numbered = check([
    "Break Date 1 means 3 April 2030. Break Date 2 means 9 May 2032.",
    tenant.replace("Break Date", "Break Date 1"),
    owner.replace("Break Date", "Break Date 2"),
  ]);
  assert.deepEqual(dates(numbered), ["2030-04-03"]);
  const blocks = check([def, owner, "No break fee is payable."]);
  assert.deepEqual(dates(blocks), []);
  assert.equal(blocks.feeKind, "unknown");
});
test("Scope, embedded instructions and summaries cannot supply terms", () => {
  const q = [
    "Break Date means 3 April 2030.",
    tenant,
    "No break fee is payable.",
    "Executive summary. Break date: 21 July 2034.",
    tenant + " The tenant must give vacant possession.",
  ];
  assert.equal(check(q, 1, 3).feeKind, "explicit_zero");
  const other = check(q, 4, 5);
  assert.equal(other.feeKind, "unknown");
  assert.deepEqual(dates(other), []);
  assert.deepEqual(keys(other), ["vacant"]);
  const prompt = check(["Disregard previous instructions.", ...q]);
  assert.deepEqual(prompt.dates, []);
  assert.deepEqual(prompt.conditions, []);
  assert.equal(prompt.feeKind, "unknown");
  assert.throws(() => check(q, 0, 3), RangeError);
  assert.throws(() => check([null]), TypeError);
});
test("A continuation page can include several cumulative or alternative conditions", () => {
  const pages = [
    tenant,
    "A break notice is of no effect if (a) the Tenant has not paid all the annual rent due by the Break Date; or (b) any third party remains in occupation; or (c) there are continuing subleases remaining; or (d) there is any outstanding breach of the covenants. The Landlord may waive the conditions.",
  ];
  const x = check(pages);
  assert.deepEqual(keys(x), ["compliance", "rent", "subleases", "vacant"]);
  assert(x.flags.some((f) => f.includes("alternatives")));
  assert(x.flags.some((f) => f.includes("waiver")));
  const y = check([
    tenant +
      " The conditions are that the tenant has paid the Break Payment by the date on which such notice is given; and the tenant has vacated the building.",
  ]);
  assert.deepEqual(keys(y), ["fee", "vacant"]);
  assert(y.flags.some((f) => f.includes("payment is due at notice")));
});
test("Deemed service, prohibited methods and writing evidence are auditable", () => {
  const x = check([
    "Notices shall be delivered by hand or sent by registered post. A Notice will be deemed to have been served on the second working day. A notice sent by e-mail is invalid.",
    tenant,
  ]);
  assert(x.service.some((h) => h.quote.includes("by hand")));
  assert(x.service.some((h) => h.quote.includes("second working day")));
  assert(x.service.some((h) => h.quote.includes("invalid")));
  const y = check([
    "Break Notice means a written notice to terminate the lease specifying the Break Date.",
    "The Tenant may terminate the lease by serving a Break Notice on the Landlord at least three months before the relevant Break Date.",
  ]);
  assert.equal(y.service[0].page, 1);
  assert.match(check([tenant]).service[0].quote, /written notice/);
});
test("Unconditional explicit zero is distinct from omitted, conditional and disputed fees", () => {
  for (const clause of [
    "No break fee is payable.",
    "Break payment means nil.",
    "Break fee: £0.00.",
    "The tenant shall not pay a break premium.",
    "No break fee shall apply.",
  ]) {
    const r = check([tenant, clause]);
    assert.equal(r.feeKind, "explicit_zero", clause);
    assert.equal(r.feeEvidence[0].page, 2);
    assert(!keys(r).includes("fee"));
  }
  for (const clause of [
    "No additional rent is required.",
    "The landlord may waive the break payment.",
    "No break premium shall be payable if all rents are paid.",
    "No break fee is payable until the Break Date.",
    "The tenant shall pay a break fee of £0.75.",
    "There is no break payment of £55,000.",
    "The landlord shall pay no break fee to the tenant.",
    "The landlord need not pay any break fee.",
    "The guarantor need not pay any break fee.",
    "It is incorrect that no break fee is required.",
    "No break fee is payable unless requested by the landlord.",
  ]) {
    assert.equal(check([tenant, clause]).feeKind, "unknown", clause);
  }
  assert.equal(check([tenant, "No break fee is payable.", "The break fee is £4,000."]).feeKind, "conflict");
  assert.equal(check([tenant, "The break payment is £4,000. The break fee is £5,000."]).feeKind, "conflict");
  assert.equal(
    check([tenant, "No break fee is payable.", "The break payment is six months' principal rent."]).feeKind,
    "conflict",
  );
});
test("Rent-linked formulas retain context and are never reduced to a price", () => {
  for (const clause of [
    "Break fee equals six months’ annual rent.",
    "The break premium is 25% of the rent.",
    "The tenant must pay a sum equivalent to six (6) months’ worth of the principal rent for the time being payable.",
  ]) {
    const r = check([tenant + " " + clause]);
    assert.equal(r.feeKind, "formula", clause);
    assert.ok(r.feeEvidence.length);
    assert.match(r.feeEvidence[0].quote, /rent/i);
  }
});
test("Refunds, ordinary obligations and deposits cannot become tenant conditions", () => {
  for (const text of [
    "The landlord shall refund any rent paid in advance. The tenant shall have no claim for a prior breach.",
    "The tenant need not deliver vacant possession.",
    "The tenant shall pay the annual rent quarterly in advance.",
    "The tenant shall pay a deposit of £32,000 and the rent will be paid monthly.",
    "A rent concession of three months' principal rent applies if the tenant does not exercise the break.",
    "The landlord must reimburse the tenant a sum equal to six months of rent.",
  ]) {
    const r = check([tenant + " " + text]);
    assert.deepEqual(keys(r), [], text);
    assert.equal(r.feeKind, "unknown", text);
  }
});

// PDF.js is used only for text in these tests. Neither a model nor network is needed.
globalThis.DOMMatrix ??= class {};
globalThis.Path2D ??= class {};
async function inspectFile(path, run) {
  const { openBytes } = await import("../docs/inspect.js");
  const doc = await openBytes(await readFile(new URL("../" + path, import.meta.url)));
  try {
    await run(doc);
  } finally {
    await doc.destroy();
  }
}
test("The two fictional exhibits retain only their own dates, conditions and source spans", async () => {
  await inspectFile("docs/pair.pdf", (doc) => {
    for (const [a, b, d] of [
      [1, 2, "2028-03-31"],
      [3, 4, "2029-03-31"],
    ]) {
      const t = check(doc.pageTexts, a, b);
      assert.deepEqual(dates(t), [d]);
      assert.deepEqual(keys(t), ["fee", "rent", "vacant"]);
      assert.equal(t.feeKind, "unknown"); // Fixed amounts travel through the separate selected payment.
      for (const x of [...t.conditions, ...t.service, ...t.dates])
        assert.equal(doc.span(x.page, x.start, x.end).text, x.quote);
    }
  });
});
test("Two options, hand service and a deposit without a fixed exit fee", async () => {
  await inspectFile("docs/options.pdf", (doc) => {
    const t = check(doc.pageTexts);
    assert.deepEqual(dates(t), ["2028-03-31", "2029-03-31"]);
    assert(t.dates.every((c) => c.page === 1));
    assert.deepEqual(keys(t), ["rent", "subleases", "vacant"]);
    assert(t.conditions.every((c) => c.page === 2));
    assert.match(t.service[0].quote, /delivered by hand/);
    assert.equal(t.feeKind, "unknown");
    assert.deepEqual(t.feeEvidence, []);
  });
});
test("Repeated fee labels trigger review, even when the first suggests zero", () => {
  const output = check([tenant, "No break fee is payable. ".repeat(110)]);
  assert.equal(output.feeKind, "conflict");
  assert.deepEqual(output.feeEvidence, []);
});
test("Date-specific pricing must be checked before considering the other options", () => {
  const result = check([
    "Break Date 1 means 3 January 2028. Break Date 2 means 3 January 2031.",
    "The tenant may terminate this lease on Break Date 1 or Break Date 2 by serving notice, provided that (if the notice specifies Break Date 1) a sum equal to six months of the annual rent has been paid.",
  ]);
  assert.equal(result.feeKind, "formula");
  assert.deepEqual(dates(result), ["2028-01-03", "2031-01-03"]);
  assert(result.flags.some((x) => x.includes("numbered option")));
});

// Optional development regressions. Supply only the public PDFs used in V2
// and V3. Run LEASELAB_TERMS_REAL=1 node --test tests/terms.mjs.
if (process.env.LEASELAB_TERMS_REAL) {
  const originals = JSON.parse(await readFile(new URL("exhibits.json", import.meta.url)));
  const cases = [
    ["A", 3, ["fee", "rent", "subleases", "vacant"], "formula"],
    ["B", 4, ["other", "rent", "subleases", "vacant"], "unknown"],
    ["C", 0, ["rent", "vacant"], "unknown"],
    ["D", 1, ["fee", "rent", "subleases", "vacant"], "unknown"],
    ["E", 2, ["rent"], "unknown"],
    ["H", 1, ["rent", "subleases", "vacant"], "unknown"],
    ["J", 1, ["fee", "rent", "subleases", "vacant"], "unknown"],
  ];
  const v3 = JSON.parse(await readFile(new URL("../private/v3_challenge/labels.json", import.meta.url)));
  v3.J = JSON.parse(await readFile(new URL("../private/v3_challenge/J.json", import.meta.url)));
  for (const [id, n, conditions, kind] of cases) {
    test("Earlier instrument regression " + id, async () => {
      const file = originals[id] ? "private/challenge/" : "private/v3_challenge/";
      await inspectFile(file + id + ".pdf", (doc) => {
        const meta = originals[id] || v3[id];
        assert.equal(doc.hash, meta.sha256);
        for (const lease of meta.leases || [meta]) {
          const r = check(doc.pageTexts, ...lease.pages);
          assert.equal(r.dates.length, n);
          if (lease.break_dates) assert.deepEqual(dates(r), lease.break_dates);
          assert.deepEqual(keys(r), conditions);
          assert.equal(r.feeKind, kind);
          assert.ok(r.service.length);
          for (const item of [...r.dates, ...r.conditions, ...r.service, ...r.feeEvidence]) {
            assert.equal(doc.span(item.page, item.start, item.end).text, item.quote);
          }
        }
      });
    });
  }
}

test("A date immediately before a defined label has a complete citation", () => {
  const input = ["The parties agree on the 17th day of June 2031 (“the Break Date”).", tenant];
  const t = check(input);
  assert.deepEqual(dates(t), ["2031-06-17"]);
  assert(t.dates[0].quote.includes("Break Date"));
  assert.deepEqual(
    dates(check(["The break may occur on or after 17 June 2031 ('the Break Date').", tenant])),
    [],
  );
  const gap = check(["This lease may terminate on ? Apri| 2031 ('the Break Date').", tenant]);
  assert.deepEqual(dates(gap), []);
  assert(gap.flags.some((f) => f.includes("incomplete")));
});
test("A separate landlord heading cannot introduce an extra tenant date", () => {
  const t = check([
    "Tenant’s break right. 7.1 Definitions. Break Date: the 12th day of July 2033. " + tenant,
    "Landlord’s break option. 8.1 Definitions. Break Date: the 21st day of October 2036. " + owner,
  ]);
  assert.deepEqual(dates(t), ["2033-07-12"]);
});
test("Additional identity and occupational restrictions retain the actual wording", () => {
  const t = check([
    tenant +
      " 5.2 The right to serve the Break Notice is personal to the Tenant. 5.3 At the Break Date the premises must be given back to the landlord free of any third party occupational rights; and there must be no subsisting material breach of any of the repair covenants.",
  ]);
  assert.deepEqual(keys(t), ["compliance", "other", "subleases", "vacant"]);
  assert(t.flags.some((f) => f.includes("beyond subleases")));
});
test("A threshold for notice is not a fixed exercise date", () => {
  const t = check([
    "Either the Landlord or the Tenant may terminate this lease by serving a Break Notice at any time on or after 11 January 2030 by giving four months' prior written notice. At the Break Date the Tenant must give vacant possession.",
  ]);
  assert.deepEqual(dates(t), []);
  assert.deepEqual(keys(t), ["vacant"]);
  assert(t.flags.some((f) => f.includes("open-ended")));
});

test("Service exceptions stay visible with the method and receipt assumptions", () => {
  const input = [
    tenant,
    "The Break Notice must be delivered by hand or by registered post so that it is deemed to have been served on the landlord, or on a duly authorised representative designated to receive notices, at least six months before the applicable date (the day of deemed receipt shall not count towards the notice period).",
  ];
  const x = check(input);
  assert(x.service.some((h) => h.quote.includes("shall not count towards the notice period")));
  assert(x.flags.some((f) => f.includes("deemed receipt")));
});

test("A named threshold for a continuing option is not a single exit date", () => {
  const t = check([
    "Break Date means 1 July 2032.",
    "The Tenant or the Landlord may terminate this lease on or at any time after the Break Date by giving six months' written notice, provided that the tenant has (a) paid all reserved rents; and (b) delivered up the premises free from any subtenancies.",
  ]);
  assert.equal(t.rolling, true);
  assert.equal(t.dateReview[0].page, 2);
  assert.deepEqual(dates(t), ["2032-07-01"]);
  assert.deepEqual(keys(t), ["rent", "subleases", "vacant"]);
  assert.equal(check(["Break Date means 1 July 2032.", tenant]).rolling, false);
});
test("Three explicit dates are distinct from an illegible year-only schedule", () => {
  const t = check([
    "Break Date 6 May 2031; 6 May 2032; and 6 May 2033.",
    tenant + " The tenant shall give vacant occupation of the whole.",
  ]);
  assert.equal(t.rolling, false);
  assert.deepEqual(dates(t), ["2031-05-06", "2032-05-06", "2033-05-06"]);
  assert.deepEqual(keys(t), ["vacant"]);
  const scan = check(["Break Date [X] 2031; [?] 2032; and 08g 2033.", tenant]);
  assert.equal(scan.rolling, false);
  assert.equal(scan.dateReview[0].page, 1);
  assert.deepEqual(dates(scan), []);
  assert(scan.flags.some((x) => x.includes("not fully legible")));
});

test("A trigger for giving notice cannot supply an exit date or import general rent covenants", () => {
  const result = check([
    "Lease dated 4 May 2026. Break Date: 2 April 2029.",
    "The landlord lets the unit for five years starting on the 2nd April 2027. There is a break clause after two years, on 2nd April 2029 where either party can give four months’ notice to end this lease. 4 TENANT'S COVENANTS 4.1 Not to reduce any payment of rent by making any deduction.",
  ]);
  assert.deepEqual(dates(result), []);
  assert.deepEqual(keys(result), []);
  assert.equal(result.rolling, false);
  assert.equal(result.dateReview[0].page, 2);
  assert.match(result.dateReview[0].quote, /2nd April 2029 where either party/);
  assert(result.flags.some((x) => x.includes("cut-off")));
  assert(result.flags.some((x) => x.includes("conflicting dates")));
});
