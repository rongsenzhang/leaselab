// Additional evidence for a tenant break review. These are candidates, never
// findings of timely service, fulfilment or the legal effect of a clause.
// Coordinates refer to the original PDF.js page string, in UTF-16 units.
import { extractCandidates } from "./clauses.js";

const monthNames =
  "january february march april may june july august september october november december".split(" ");
const dayMonth = /^(\d{1,2})(?:st|nd|rd|th)?\s+(?:day of\s+)?([a-z]{3,9})\.?,?\s+(\d{4})\b/i;
const iso = /^(\d{4})-(\d{2})-(\d{2})\b/;
const dateLabel =
  /["']?\b(?:(tenant|lessee|landlord|lessor)'?s?\s+)?(?:(first|second|third|fourth|fifth|sixth)\s+)?break[- ]dates?\b["']?/gi;
const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth"];
const owner =
  /\b(?:landlord|lessor)'?s?\s+(?:own\s+)?(?:break|option|right)|\b(?:landlord|lessor)\s+(?:may|can|is entitled to)\s+(?:terminate|end|determine|break|exercise)/i;
const summary =
  /does not form part of (?:the |this )?(?:lease|agreement)|non[- ](?:contractual|binding) summary|summary only|for information only|^\s*(?:lease |executive )?summary\b/i;
const feeLabel =
  /\b(?:break|early[- ]termination)[- ](?:payments?|premiums?|penalt(?:y|ies)|fees?|sum|price|charge|cost)\b/gi;
const method =
  /\b(?:registered (?:post|mail)|(?:recorded|personal|special|next[- ]day) delivery|(?:first|second)[- ]class (?:post|mail)|(?:pre[- ]?paid|by) post|(?:deliver(?:ed|ing)?|serv(?:ed|ing)) (?:personally|by hand|by courier|in person)|personally delivered|by hand|e[- ]mail|facsimile|fax|electronic (?:communication|means)|section 196|s\. ?196)\b/gi;
const deemed =
  /\b(?:notice|service|notices)\b[^.;]{0,92}?(?:deemed|treated|regarded) (?:to (?:have been|be)|as) (?:given|served|received|delivered|made)/gi;
const writing = /\b(?:written (?:break )?notice|notice in writing|notice (?:shall|must) be in writing)\b/i;
const omission =
  /\b(?:claims? (?:for|in respect)|any (?:earlier|prior|antecedent) breach|does not exercise|rent concession|reimburse\w*|refund\w*|repay\w*|without prejudice|fit(?:ting)?[- ]?out|dilapidations?|contribution towards|service charge reconciliation|incentive|inducement|rebate)\b/i;
const formula =
  /(?:\b(?:sum|amount|payment|premium|fee|charge|penalty)\b.{0,68}(?:month'?s?'?|year'?s?'?|%|per ?cent|percent(?:age)?|proportion|fraction|multiple|equal to|equivalent to|calculated (?:as|by)|times)\s*.{0,58}\b(?:rent|rental|licence fee)\b|\b(?:pay|paying|paid)\s+(?:a sum of )?(?:\w+|\d+\s*%)\s*(?:months?'?|per ?cent|%)\s+(?:of )?(?:the )?(?:annual |main |principal )?rent\b)/i;

function normalise(text) {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐‑–—]/g, "-")
    .replace(/\s/g, " ");
}

function absoluteDate(input) {
  const english = dayMonth.exec(input);
  const numeric = !english && iso.exec(input);
  if (!english && !numeric) return;
  const month = english
    ? monthNames.findIndex(
        (m) => m === english[2].toLowerCase() || m.slice(0, 3) === english[2].toLowerCase(),
      ) + 1
    : +numeric[2];
  const year = +(english ? english[3] : numeric[1]);
  const day = +(english ? english[1] : numeric[3]);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
    year < 1000
  )
    return;
  return {
    value: new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10),
    length: (english || numeric)[0].length,
  };
}

// Scope each citation to a page. A long clause may have more than one
// relevant subclause, possibly with different deadlines.
function cite(page, a, b) {
  const raw = page.raw;
  a = Math.max(0, a);
  b = Math.min(raw.length, b);
  if (a && /\w/.test(raw[a - 1]) && /\w/.test(raw[a])) a += raw.slice(a, b).match(/^\w*/)[0].length;
  if (b < raw.length && /\w/.test(raw[b]) && /\w/.test(raw[b - 1]))
    b -= raw.slice(a, b).match(/\w*$/)[0].length;
  const quote = raw.slice(a, b).trim();
  if (!quote) return;
  const start = raw.indexOf(quote, a);
  return { page: page.n, start, end: start + quote.length, quote };
}

function referenceNumbers(grants) {
  const numbers = new Set();
  for (const g of grants) {
    for (const m of normalise(g.quote).matchAll(
      /\b(?:(first|second|third|fourth|fifth|sixth)\s+)?break[- ]date\b(?:\s+(\d{1,2})\b(?!\s+[a-z]+ \d{4}))?/gi,
    )) {
      if (m[1]) numbers.add(ordinals.indexOf(m[1].toLowerCase()) + 1);
      if (m[2]) numbers.add(+m[2]);
    }
  }
  return numbers;
}

function dateEvidence(pages, grants, hasOwner, flags, dateReview) {
  const review = (page, a, b) => {
    const proof = cite(page, a, b);
    if (
      proof &&
      dateReview.length < 8 &&
      !dateReview.some((x) => x.page === page.n && x.start === proof.start)
    )
      dateReview.push(proof);
  };
  const dates = new Map();
  const noticeTriggers = new Set();
  const timingAnchors = new Set();
  const references = referenceNumbers(grants);
  const add = (page, start, cursor, rank, labelEnd = 0) => {
    const t = page.text;
    const found = [];
    for (let i = 0; i < 12; i++) {
      const d = absoluteDate(t.slice(cursor, cursor + 42));
      if (!d) break;
      cursor += d.length;
      found.push(d.value);
      const tail = t.slice(cursor, cursor + 60);
      // A range, moving threshold or relative option is not an exact list.
      if (
        /^\s*(?:[-/]|to\b|through\b|until\b|onwards?\b|or (?:later|earlier|after|before)\b|(?:and|or) (?:at |on )?(?:each|any|every|the anniversary)\b)/i.test(
          tail,
        )
      ) {
        flags.add("A date range or rolling option needs manual review.");
        return;
      }
      const sep = /^\s*(?:(?:[,;]\s*)?(?:and|or|&)\s+(?:on\s+)?|[,;]\s*)(?:\([a-z\d]{1,3}\)\s*)?/i.exec(tail);
      if (!sep || !absoluteDate(t.slice(cursor + sep[0].length, cursor + sep[0].length + 42))) break;
      if (i === 11) {
        flags.add("A long schedule exceeds the date limit. Inspect every option in the source.");
        return;
      }
      cursor += sep[0].length;
    }
    if (!found.length) {
      if (/^\d{1,2}(?:st|nd|rd|th)?\s+[a-z]{3,9}[.,]?\s+\d{4}\b/i.test(t.slice(cursor, cursor + 42)))
        flags.add("An invalid or ambiguous calendar date was set aside.");
      return;
    }
    const span = cite(page, start, Math.max(cursor, labelEnd));
    if (!span) return;
    for (const value of found)
      if (!dates.has(value) || dates.get(value).rank < rank) dates.set(value, { ...span, value, rank });
  };
  for (const page of pages.values()) {
    const t = page.text;
    const ownerSection = (at) => {
      if (!hasOwner) return false;
      const heading = [
        ...t
          .slice(Math.max(0, at - 360), at)
          .matchAll(/\b(tenant|landlord|lessee|lessor)'?s?\s+break[- ](?:right|clause|option)\b/gi),
      ].at(-1);
      return /landlord|lessor/i.test(heading?.[1] || "");
    };
    // An option to *give notice* on a specified day is not a right to
    // vacate that day. Retain the whole sentence for manual review.
    for (const m of t.matchAll(
      /\b(?:break (?:clause|option|right|date)|option to (?:determine|terminate))\b[^.;]{0,88}?\b(?:on|from|as of)\s+(?:the\s+)?/gi,
    )) {
      if (ownerSection(m.index) || owner.test(m[0])) continue;
      const pos = m.index + m[0].length;
      const date = absoluteDate(t.slice(pos, pos + 52));
      if (!date) continue;
      const tail = t.slice(pos + date.length, pos + date.length + 230).split(/[.;](?!\d)/)[0];
      if (
        !/^\s*,?\s*(?:where|when|on which|from which|and)\s+(?:either party|(?:the )?(?:tenant|lessee))\s+(?:may|can|shall be entitled to)\s+(?:give|serve)\b.{0,85}\bnotice\b/i.test(
          tail,
        )
      )
        continue;
      review(page, m.index, pos + date.length + tail.length);
      noticeTriggers.add(date.value);
      flags.add(
        "The stated date concerns giving notice. It does not establish an exit date or a notice cut-off.",
      );
    }
    for (const m of t.matchAll(
      /(?:^\s*(?:lease\s+)?dated|\b(?:years?|term)\s+(?:starting|commencing)\s+on|\bfirst payment to be made on)\s+(?:the\s+)?/gi,
    )) {
      const date = absoluteDate(t.slice(m.index + m[0].length, m.index + m[0].length + 52));
      if (date) timingAnchors.add(date.value);
    }
    // Some instruments name the date *after* the value in parentheses.
    // Require the complete date immediately before that label. Do not fill
    // missing handwritten characters from a term start or a nearby year.
    const reverse = /\(\s*["']?\s*(?:the\s+)?(?:tenant'?s?\s+)?break[- ]date\s*["']?\s*\)/gi;
    for (const tag of t.matchAll(reverse)) {
      if (ownerSection(tag.index)) continue;
      const left = t.slice(Math.max(0, tag.index - 180), tag.index);
      const dated =
        /\b(?:on\s+)?(?:the\s+)?(\d{1,2}(?:st|nd|rd|th)?\s+(?:day of\s+)?[a-z]{3,9}\.?,?\s+\d{4}|\d{4}-\d{2}-\d{2})\s*$/i.exec(
          left,
        );
      if (!dated) {
        if (/\b(?:19|20|21)\d{2}\s*$/.test(left)) {
          flags.add("A labelled break date is incomplete. Read the day and month on the original image.");
          review(page, tag.index - 88, tag.index + tag[0].length);
        }
        continue;
      }
      const prefix = left.slice(0, dated.index);
      if (
        owner.test(prefix) ||
        /\b(?:on or after|after|before|from|prior to|no later than|not|until|by|between|earlier of|later of)\s*$/i.test(
          prefix,
        )
      )
        continue;
      const start = tag.index - dated[0].length;
      add(page, start, start + dated[0].indexOf(dated[1]), 4, tag.index + tag[0].length);
    }
    for (const hit of t.matchAll(dateLabel)) {
      if (/landlord|lessor/i.test(hit[1] || "") || (!hit[1] && ownerSection(hit.index))) continue;
      const prev = t
        .slice(Math.max(0, hit.index - 115), hit.index)
        .split(/[.;](?!\d)/)
        .at(-1);
      if (
        owner.test(prev) ||
        /\b(?:not|until|after|before|prior to|following|no later than)\s+(?:the )?$/i.test(prev)
      )
        continue;
      let a = hit.index + hit[0].length;
      const tail = t.slice(a, a + 115);
      const number = /^\s*(?:no\.?\s*)?(\d{1,2})["']?\s*(?=means|is|shall mean|:|- )/i.exec(tail);
      const index = number ? +number[1] : hit[2] ? ordinals.indexOf(hit[2].toLowerCase()) + 1 : 0;
      if (index && (references.size || hasOwner) && !references.has(index)) {
        flags.add("Check which numbered dates belong to the tenant grant.");
        continue;
      }
      if (number) a += number[0].length;
      const prefix =
        /^\s*(?:[:=-]\s*)?(?:(?:means?|is|are|shall (?:mean|be)|will be)\s*)?(?:[:=-]\s*)?(?:\([a-z\d]{1,3}\)\s*)?/i.exec(
          t.slice(a, a + 95),
        )[0];
      a += prefix.length;
      if (/^the\s+(?=\d{1,2}(?:st|nd|rd|th)?\s)/i.test(t.slice(a, a + 28)))
        a += t.slice(a).match(/^the\s+/i)[0].length;
      if (
        /^(?:(?:the|a|any|first|second|third|fourth|fifth|sixth|\w+th|\d+)\s+){0,5}(?:\([^)]{1,4}\)\s*)?(?:anniversary|earlier|later|day after|on or|date falling|time after|time on)\b/i.test(
          t.slice(a, a + 94),
        )
      ) {
        flags.add("A relative or rolling break date needs manual calculation.");
        review(page, hit.index, a + 95);
        continue;
      }
      if (/^\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/.test(t.slice(a, a + 20))) {
        flags.add("Check the day and month in a numeric break date.");
        review(page, hit.index, a + 18);
        continue;
      }
      const schedule = t.slice(a, a + 165).split(/\bbreak notice\b|\bbuilding\b|\bcontractual term\b/i)[0];
      const years = schedule.match(/\b(?:19|20|21)\d{2}\b/g) || [];
      if (new Set(years).size > 1 && schedule.indexOf(years[0]) < 45 && !absoluteDate(schedule)) {
        flags.add("A possible date schedule is not fully legible. Read each option on the original page.");
        review(page, hit.index, a + schedule.length);
        continue;
      }
      add(page, hit.index, a, /\bmeans?\b/i.test(prefix) ? 4 : 2);
    }
  }
  for (const g of grants) {
    const page = pages.get(g.page);
    if (!page) continue;
    const text = page.text.slice(g.start, g.end);
    const match =
      /\b(?:terminate|end|determine|break)\s+(?:(?:the|this|its)\s+(?:contractual\s+)?(?:lease|term|tenancy|agreement)\s+)?(?:on|as of|with effect from)\s+(?:either\s+)?/i.exec(
        text,
      );
    if (match) add(page, g.start, g.start + match.index + match[0].length, 3);
  }
  for (const value of noticeTriggers) dates.delete(value);
  if (noticeTriggers.size && timingAnchors.size > 1)
    flags.add(
      "Potentially conflicting dates. Reconcile the lease date, commencement and payment timing in the source.",
    );
  if (dates.size > 12) {
    flags.add("Numerous dates found. Narrow the scope and verify each individual option.");
    return [];
  }
  if (dates.size > 1)
    flags.add("Multiple dates found. Verify which conditions and costs apply to each option.");
  return [...dates.values()].map(({ rank, ...item }) => item).sort((a, b) => a.value.localeCompare(b.value));
}

// Service clauses are often separate from the option. Preserve negations and
// qualifications and never infer a postal date from the method alone.
function serviceEvidence(pages, grants, flags) {
  const hits = [];
  // Prioritise service rules local to the tenant's grant. General notice
  // machinery may be expressly displaced by the break clause.
  const local = new Set(grants.flatMap((g) => [g.page, g.page + 1]));
  const sorted = [...pages.values()].sort((a, b) => Number(local.has(b.n)) - Number(local.has(a.n)));
  for (const page of sorted) {
    const t = page.text;
    for (const regex of [deemed, method]) {
      for (const m of t.matchAll(regex)) {
        const a = m.index;
        const before = t
          .slice(Math.max(0, a - 245), a)
          .split(/[.;](?!\d)\s+/)
          .at(-1);
        // A deemed-service exception may follow the method in parentheses.
        // Keep the qualification with its trigger instead of clipping at "shall not".
        const after = t.slice(a, a + 410).split(/\.(?!\d)\s+/)[0];
        const relevant = before + after;
        if (
          /\bbreak notice\b/i.test(relevant) &&
          /\b(?:day of deemed receipt|receipt day)\b.{0,65}\b(?:not|exclu\w*)\b/i.test(relevant)
        ) {
          flags.add("Check whether the deemed receipt day is excluded from the minimum notice period.");
        }
        if (
          !/\bnotices?\b|service (?:of|shall|is|will|must)\b/i.test(relevant) ||
          /\b(?:rent review|access for inspection|planning permission|invoice|demand for rent|waiver notice|consent to alterations)\b/i.test(
            relevant,
          )
        )
          continue;
        const quote = cite(page, a - Math.min(before.length, 176), a + after.length);
        if (quote && !hits.some((x) => x.page === page.n && x.start <= a && x.end >= a + m[0].length))
          hits.push(quote);
        if (hits.length >= 4) return hits;
      }
    }
  }
  if (!hits.length) {
    for (const page of pages.values()) {
      const definition =
        /\bbreak notice["']?\s*(?:means|:|-|shall mean)\s*(?:a |the )?written notice\b/i.exec(page.text);
      if (
        definition &&
        !owner.test(page.text.slice(Math.max(0, definition.index - 80), definition.index + 48))
      ) {
        const text = page.text.slice(definition.index, definition.index + 260).split(/[.;](?!\d)/)[0];
        const evidence = cite(page, definition.index, definition.index + text.length);
        if (evidence) hits.push(evidence);
        break;
      }
    }
  }
  if (!hits.length) {
    for (const grant of grants) {
      const page = pages.get(grant.page);
      if (!page) continue;
      const t = page.text.slice(grant.start, grant.end + 300);
      const ref = writing.exec(t);
      if (ref) {
        const evidence = cite(
          page,
          grant.start + ref.index - 82,
          grant.start + ref.index + ref[0].length + 70,
        );
        if (evidence) hits.push(evidence);
        break;
      }
    }
  }
  return hits;
}

// Bound windows to the actual tenant exercise wording. Do not import
// conditions from a neighbouring landlord grant, concession or later refund.
const endOfOption =
  /\b(?:landlord|lessor)'?s?\s+break\s+(?:option|clause|right)|\b(?:landlord|lessor) (?:may|can|is entitled to) (?:end|break|determine|terminate|exercise)|\b(?:if (?:the )?tenant does not exercise|upon termination (?:pursuant|the)|(?:the )?landlord (?:shall|will|must) (?:promptly )?(?:refund|reimburse|repay)|time (?:shall be|is) of the essence|termination of this lease (?:does|shall|will) not affect|rights? of (?:re-?entry|forfeiture)|insurance obligations|\d+\s+(?:the )?(?:tenant|lessee)'?s?\s+covenants|rent concession|rent review|contracts? \(rights of third parties\)|forfeiture|service of notices)\b/i;
function windows(pages, grants, allGrants, flags) {
  const result = [];
  for (const g of grants) {
    const page = pages.get(g.page);
    if (!page) continue;
    let budget = 1800 + g.end - g.start;
    for (let p = g.page; p <= g.page + 1 && budget > 0; p++) {
      const part = pages.get(p);
      if (!part) break;
      const text = part.text;
      let a = p === g.page ? g.start : 0;
      if (p === g.page) {
        const prev = text
          .slice(Math.max(0, a - 255), a)
          .split(/[.;](?!\d)\s+/)
          .at(-1);
        if (/\b(?:provided that|subject to|if (?:the )?(?:tenant|lessee))\b/i.test(prev) && !owner.test(prev))
          a -= prev.length;
      } else if (
        !/\b(?:break[- ](?:notice|date)|(?:pre[- ]?)?conditions?|shall not terminate|notice served by the tenant)\b/i.test(
          text.slice(0, Math.min(1050, budget)),
        )
      )
        break;
      let b = Math.min(text.length, a + budget);
      const next = allGrants.find((x) => x.page === p && (p !== g.page || x.start > g.start));
      if (next) b = Math.min(b, next.start);
      const chunk = text.slice(a, b);
      if (/\b(?:waiv(?:e|es|ed|er)|reimburs\w*|time (?:is|shall be) of the essence)\b/i.test(chunk))
        flags.add("Check waiver, reimbursement and strict timing provisions.");
      // In a shared grant "the Tenant or the Landlord may terminate"
      // introduces both parties. Only later landlord wording can end it.
      const afterActor = g.role === "both" && p === g.page ? g.end - a : 0;
      const stop = chunk.slice(afterActor).search(endOfOption);
      if (stop >= 0) b = a + afterActor + stop;
      if (b > a) result.push({ page: part, a, b });
      budget -= b - a;
      if (b < text.length) break;
    }
  }
  return result;
}

// Split at common clause boundaries, preserving decimal prices and numbered
// subclauses. A single span can support more than one review prompt.
function* segments({ page, a, b }) {
  const text = page.text.slice(a, b);
  const bounds = /[.;](?!\d)\s+|\s+(?=\d+(?:\.\d+){1,3}\s+(?!\d)|\([a-hivx]{1,4}[)}]\s)/gi;
  let start = 0;
  for (const m of text.matchAll(bounds)) {
    if (m.index > start) yield { a: a + start, b: a + m.index, q: text.slice(start, m.index) };
    start = m.index + m[0].length;
  }
  if (start < text.length) yield { a: a + start, b, q: text.slice(start) };
}

const rentTerm = /\b(?:rents?|arrears|sums? (?:due|payable|outstanding)|moneys? due)\b/i;
const rentPaid =
  /\b(?:pa(?:ys?|id|ying)|payment (?:in full|of)|clear(?:ed)? funds|settled|discharged|outstanding|arrears?|unpaid)\b/i;
const handback =
  /\b(?:vacant (?:possession|occupation)|deliver(?:ed|ing|s)? up (?:the |all )?(?:premises|property|demised premises)|vacat(?:e|ed|ing) (?:the |all |and |any )|yield(?:s|ed|ing)? up|giv(?:es?|en|ing) back (?:to )?|hand(?:s|ed|ing)? back|quit (?:the |and )|(?:remains?|remaining|not|cease to be|no longer|neither|nobody) in occupation|free (?:of|from) (?:the (?:tenant's?|lessee's?) )?(?:any |all )?(?:occupier|occupat)|no (?:other |third )?(?:person|party|occupier)s? (?:is|are|shall be|may be) in occupation)\b/i;
const noSublets =
  /\b(?:without|no|free (?:of|from)|absence of|end(?:ing)?|determin(?:e|ed|ing)|terminat(?:e|ed|ing)|surrender(?:ed|ing)?|not)\b.{0,64}\b(?:sub[- ]?(?:leases?|lettings?|tenan(?:ts?|cies|cy))|under[- ]?(?:leases?|tenan(?:ts?|cies|cy)))\b|\b(?:sub[- ]?(?:leases?|lettings?|tenan(?:ts?|cies|cy))|under[- ]?leases?)\b.{0,52}\b(?:have ended|been determined|been terminated|remain(?:s|ing)?|subsist(?:s|ing)?|surrendered|ceased)\b/i;
const complies =
  /\b(?:(?:no |not in |not (?:be|have been) in |in (?:material |substantial )?|outstanding |(?:any |a )?subsisting )(?:material |outstanding |substantial |subsisting )?(?:breach|default)|(?:observ(?:e|ed|ance)|perform(?:ed|ance)?|compl(?:y|ied|iance))\b.{0,88}\b(?:obligations?|covenants?|terms|provisions of this lease)|(?:covenants?|obligations?)\b.{0,80}\b(?:performed|complied with|observed))\b/i;
const extra =
  /\b(?:(?:break (?:right|option|notice)|right to (?:serve|give) (?:a )?break notice) (?:shall be |is )?personal to (?:the )?(?:tenant|lessee)|remove(?:d)? (?:all |its |any )?(?:fixtures|fittings|alterations|goods|chattels|equipment)|reinstat(?:e|ed) (?:the )?(?:premises|property)|(?:lease|agreement) shall (?:not )?have been granted|(?:shall|must) (?:return|deliver|provide) (?:to the landlord )?(?:the |a )?(?:keys|certificate|statutory declaration)|(?:carried out|completed) (?:the |all )?(?:repairs|works))\b/i;

function conditionsFor(zones, items, flags) {
  const found = new Map();
  const add = (key, page, fragment, match) => {
    if (found.has(key)) return;
    const i = fragment.a + match.index;
    const start = Math.max(fragment.a, i - 116);
    const proof = cite(page, start, Math.min(fragment.b, start + 342));
    if (proof) found.set(key, { key, ...proof });
  };
  for (const zone of zones) {
    const { page } = zone;
    const context = page.text.slice(zone.a, zone.b);
    if (/\b(?:unless|or)\s+(?:\(\w+\)|the tenant has)|\beither\b.{0,68}\bconditions\b/i.test(context))
      flags.add("Check alternatives and exceptions before combining the conditions.");
    if (
      /\b(?:material |subsisting )*breach\b.{0,235}\b(?:remedy|rectif\w*|resolution|endeavours)\b/i.test(
        context,
      )
    )
      flags.add(
        "Check any opportunity to remedy a breach and any alternative agreed resolution before the exit.",
      );
    for (const seg of segments(zone)) {
      const q = seg.q;
      if (!q || omission.test(q) || owner.test(q)) continue;
      // A waiver or an express exclusion must not be shown as a required step.
      if (
        /\b(?:need not|does not (?:have|need) to|(?:not|no longer) (?:be )?(?:obliged|required|necessary) to|no (?:requirement|obligation) (?:for|to)|no obligation (?:under|on)|not a (?:pre[- ]?)?condition)\b/i.test(
          q,
        )
      ) {
        flags.add("An apparent exclusion needs review against the original clause.");
        continue;
      }
      const price = items.find(
        (x) => x.field === "payment" && x.value > 0 && x.page === page.n && x.start < seg.b && x.end > seg.a,
      );
      const linked = formula.exec(q);
      const name = q.match(new RegExp(feeLabel.source, "i"));
      const negated =
        /\b(?:no (?:additional )?(?:break|early termination)|without (?:paying |payment of )?(?:an? |any )?(?:break|early termination)|waiv\w*|no obligation to pay|need not pay|shall not pay|not (?:be )?(?:due|payable|required)|nil|zero)\b|(?:£|GBP\s*)\s*0(?:\.00)?(?![\d.,])/i.test(
          q,
        );
      if (
        !negated &&
        (price || linked || (name && /\b(?:paid|payable|pays?|payment of|cleared funds|paying)\b/i.test(q)))
      ) {
        // The definition alone does not identify when a fee must be paid.
        if (!/\b(?:break|early termination) (?:payment|fee|premium) (?:means|is defined)\b/i.test(q)) {
          add("fee", page, seg, linked || name || { index: Math.max(0, price.start - seg.a) });
          if (
            /\b(?:date (?:on )?which (?:such |the )?(?:break )?notice|(?:when|before|at the time|on (?:giving|serving)) (?:such |the )?(?:break )?notice)\b/i.test(
              q,
            )
          )
            flags.add("Check whether payment is due at notice rather than at exit.");
        }
      }
      const rent = rentTerm.exec(q);
      const recurring =
        /\b(?:per annum|quarterly|monthly|annually|in (?:equal )?instalments|every quarter)\b/i.test(q) &&
        !/\b(?:break date|expiry of (?:the|such) notice|on termination)\b/i.test(q);
      if (
        rent &&
        rentPaid.test(q) &&
        !linked &&
        !price &&
        !name &&
        !recurring &&
        !/\b(?:rent-free|deposit|paid in advance|paid by the landlord)\b/i.test(q)
      )
        add("rent", page, seg, rent);
      const vacant = handback.exec(q);
      if (vacant) add("vacant", page, seg, vacant);
      const rights =
        /\b(?:free (?:of|from)|without|no continuing) (?:any |all )?third[- ]part(?:y|ies) (?:occupational rights?|rights? (?:to|of) occupation)\b/i.exec(
          q,
        );
      const sub = noSublets.exec(q);
      if (sub || rights) add("subleases", page, seg, sub || rights);
      if (rights)
        flags.add("Third-party occupation may include rights beyond subleases. Check all occupiers.");
      const comply = complies.exec(q);
      if (
        comply &&
        !/\b(?:earlier|prior|past|antecedent|existing) breach|right to bring|rights? (?:of|in respect)|claims? (?:of|in respect)|not (?:required|necessary) to comply/i.test(
          q,
        )
      )
        add("compliance", page, seg, comply);
      const other = extra.exec(q);
      if (other) add("other", page, seg, other);
    }
  }
  return [...found.values()];
}

// Zero requires an affirmative and unqualified statement tied specifically to
// the break. Absence, a possible waiver or future reimbursement cannot imply it.
const zeroBefore =
  /\b(?:no (?:additional )?|without (?:paying |payment of )?(?:an? |any )?|(?:need not|shall not|does not have to|is not required to) pay (?:an? |any |the )?)$/i;
const zeroAfter =
  /^["']?\s*(?:(?:is|are|means|shall be|will be)\s+)?(?:[:=-]\s*)?(?:(?:nil|none|zero)|(?:£|GBP\s+)\s*0(?:\.00)?|(?:is |shall be |will be )?not (?:payable|due|required))(?=\s*$|\s+(?:by (?:the )?(?:tenant|lessee)|to (?:the )?(?:landlord|lessor))\s*$)/i;
const qualifiers =
  /\b(?:unless|if|except|subject to|instead|waiv\w*|only|notwithstanding|until|provided|conditional\w*|depending|first|second|third|fourth|fifth|sixth|or|but|may|never|false|incorrect|whether|deleted|does not mean|by (?:the )?(?:landlord|lessor)|to (?:the )?(?:tenant|lessee)|in lieu of|break date \d+\b)\b/i;
function variableFees(pages, zones, selection, hasOwner, flags) {
  const { items } = selection;
  const hits = [];
  let labels = 0;
  const add = (kind, page, a, b, anchor) => {
    const start = Math.max(a, anchor - 100);
    const span = cite(page, start, Math.min(b, start + 340));
    if (
      !span ||
      hits.some((x) => x.kind === kind && x.page === span.page && x.start <= anchor && x.end > anchor)
    )
      return;
    hits.push({ kind, ...span });
  };
  for (const page of pages.values()) {
    const t = page.text;
    for (const m of t.matchAll(feeLabel)) {
      if (++labels > 80) {
        flags.add("Numerous fee references. Check that this is one instrument and review pricing manually.");
        return { feeKind: "conflict", feeEvidence: [] };
      }
      const i = m.index,
        j = i + m[0].length;
      const before = t
        .slice(Math.max(0, i - 192), i)
        .split(/[.;](?!\d)\s+/)
        .at(-1);
      const after = t.slice(j, j + 208).split(/[.;](?!\d)(?:\s+|$)/)[0];
      const q = before + m[0] + after;
      if (omission.test(q) || owner.test(q) || /\b(?:landlord|lessor) (?:shall|will|must) pay\b/i.test(q))
        continue;
      if (formula.test(q)) add("formula", page, i - before.length, j + after.length, i);
      if (zeroBefore.test(before) || zeroAfter.test(after)) {
        const simpleNo =
          zeroBefore.test(before) &&
          /^\s*(?:(?:(?:is |shall be |will be |are )?(?:payable|due|required|charged|imposed|applicable)|(?:will |shall )?apply|applies)(?: (?:by (?:the )?(?:tenant|lessee)|to (?:the )?(?:landlord|lessor)))?)?\s*$/i.test(
            after,
          );
        const simpleValue = zeroAfter.test(after) && !/\b(?:no|without|not)\b/i.test(before);
        const shared = hasOwner && !/\b(?:tenant|lessee)'?s?\b/i.test(q);
        const wording = q.replace(
          /\b(?:the )?(?:tenant|lessee) may (?:terminate|determine|end) (?:this |the )?(?:lease|term) without\b/i,
          "without",
        );
        const foreignParty =
          /\b(?:landlord|lessor|guarantor|assignor|assignee|undertenant|subtenant)\b/i.test(before);
        if ((simpleNo || simpleValue) && !qualifiers.test(wording) && !shared && !foreignParty)
          add("explicit_zero", page, i - before.length, j + after.length, i);
        else {
          flags.add("The apparent fee exclusion may be conditional or specific to a party. Check the text.");
          add("uncertain", page, i - before.length, j + after.length, i);
        }
      }
    }
  }
  for (const zone of zones) {
    for (const seg of segments(zone)) {
      if (
        omission.test(seg.q) ||
        owner.test(seg.q) ||
        /\b(?:deposit|compensation|paid to the tenant|landlord (?:shall|will|must) pay)\b/i.test(seg.q)
      )
        continue;
      const f = formula.exec(seg.q);
      if (f) add("formula", zone.page, seg.a, seg.b, seg.a + f.index);
    }
  }
  const present = (kind) => hits.some((x) => x.kind === kind);
  const prices = items.filter((x) => x.field === "payment" && x.value > 0);
  const conflict = items.some(
    (x) => x.field === "payment" && x.value == null && /(?:£|GBP\s*)\s*[1-9]/i.test(x.quote),
  );
  const mixed =
    present("explicit_zero") && (present("formula") || present("uncertain") || prices.length || conflict);
  let feeKind = "unknown";
  if (
    mixed ||
    (present("formula") && prices.length) ||
    (present("uncertain") && prices.length) ||
    selection.flags.some((m) => m.startsWith("Conflicting payment candidates"))
  ) {
    feeKind = "conflict";
    flags.add("Fee terms compete or vary by option. Review the selected date before pricing.");
  } else if (present("formula")) {
    feeKind = "formula";
    flags.add("A formula needs verified inputs. Check the applicable date, rent basis and tax.");
    if (
      hits.some(
        (x) =>
          x.kind === "formula" &&
          /\b(?:break date \d+|(first|second|third|fourth|fifth|sixth) break date)\b/i.test(x.quote),
      )
    )
      flags.add(
        "This formula appears tied to a numbered option. Check its scope before using it for another date.",
      );
  } else if (present("explicit_zero")) {
    feeKind = "explicit_zero";
    flags.add("Verify the explicit exclusion and its scope before using a zero payment.");
  }
  if (feeKind === "conflict")
    for (const p of items.filter((x) => x.field === "payment" && x.value !== 0)) {
      const { page, start, end, quote } = p;
      if (!hits.some((h) => h.page === page && h.start < end && h.end > start))
        hits.push({ page, start, end, quote });
    }
  return { feeKind, feeEvidence: hits.slice(0, 6).map(({ kind, ...evidence }) => evidence) };
}

/**
 * Examine a single inclusive one-based PDF range. General purpose evidence
 * remains available even if the ML reader abstains. No right is conferred.
 * A supported fixed amount is returned separately by the V3 evidence flow.
 */
export function extractTerms(pageTexts, start = 1, end = pageTexts.length) {
  const base = extractCandidates(pageTexts, start, end);
  const empty = {
    rolling: false,
    dateReview: [],
    dates: [],
    conditions: [],
    service: [],
    feeKind: "unknown",
    feeEvidence: [],
    flags: [],
  };
  if (base.blocking && (base.items.length || !base.flags.some((s) => s.startsWith("No supported ordinary"))))
    return { ...empty, flags: [...base.flags] };
  const all = base.items.filter((x) => x.field === "right");
  const grants = all.filter((x) => x.role === "tenant" || x.role === "both");
  if (all.length && !grants.length)
    return { ...empty, flags: ["Only landlord wording was found. Confirm a separate tenant option."] };
  const pages = new Map();
  for (let n = start; n <= end; n++) {
    const raw = pageTexts[n - 1];
    const text = normalise(raw);
    if (!summary.test(text)) pages.set(n, { n, text, raw });
  }
  const flags = new Set();
  if (!grants.length) flags.add("No tenant grant was located. Definitions alone do not establish an exit.");
  const hasOwner = all.some((x) => x.role === "landlord");
  if (hasOwner) flags.add("Confirm that the selected date and conditions apply to the tenant option.");
  const dateReview = [];
  const dates = dateEvidence(pages, grants, hasOwner, flags, dateReview);
  // A named date may open a window. It is not a substitute for the
  // reviewer's chosen date or an assumption about when notice can be given.
  const windowsFound = grants.filter((g) =>
    /\b(?:on or (?:at any time |at any date )?(?:after|following)|at any (?:time|date) (?:onwards|from|after|following)|(?:end|terminate|determine|break) (?:this |the )?(?:lease|term) (?:at any time|from (?:the )?break date)|(?:on|from) (?:the )?break date (?:and|or) (?:any time |at any time )?(?:afterwards|thereafter|later))\b/i.test(
      normalise(g.quote),
    ),
  );
  const rolling = windowsFound.length > 0;
  for (const g of windowsFound) dateReview.push({ page: g.page, start: g.start, end: g.end, quote: g.quote });
  if (rolling)
    flags.add(
      "An open-ended notice or exit window needs a reviewed date. Check when the notice can be served.",
    );
  const service = serviceEvidence(pages, grants, flags);
  const zones = windows(pages, grants, all, flags);
  const conditions = conditionsFor(zones, base.items, flags);
  const fees = variableFees(pages, zones, base, hasOwner, flags);
  if (fees.feeKind === "explicit_zero" && !grants.length) {
    fees.feeKind = "unknown";
    flags.add("Confirm the party paying any break fee before relying on the wording.");
  }
  return { rolling, dates, dateReview, conditions, service, ...fees, flags: [...flags] };
}
