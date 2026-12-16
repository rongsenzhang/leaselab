// A small English break-clause concordance. Only the source text can create a
// value. A model may select an ID, never supply an amount, date or permission.
// All offsets are UTF-16 indices in the original normalised PDF.js page.
const fields = ["right", "notice", "timing", "payment", "conditions"];
const suspicious =
  /(?:ignore|disregard|forget|override|bypass).{0,75}(?:instructions?|prompt|previous|rules|system)|(?:system|assistant|developer)\s*(?:prompt|message|:)|<\|(?:im_start|im_end|system|assistant)|(?:respond|return|output)\s+(?:only\s+)?(?:json|\{)/i;
const summary =
  /does not form part of (?:the |this )?(?:lease|agreement)|non[- ](?:contractual|binding) summary|summary only|for information only|^\s*(?:lease |executive )?summary\b/i;
const months = "january february march april may june july august september october november december".split(
  " ",
);
const numbers = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
const date = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:day of )?([a-z]{3,9})\.?\s+(\d{4})\b/i;
const label = /["']?\b(?:(?:tenant|landlord)'?s? )?break[- ]date(?:s)?\b["']?/gi;
const actor =
  /\b(?:the )?((?:either (?:the )?)?(?:tenant|landlord) (?:or|and) (?:the )?(?:tenant|landlord)|either party|tenant|landlord|lessee|lessor)\s+(?:may|can|(?:shall |will )?(?:have|has) (?:the |a )?(?:right|option) to|(?:is |shall be )entitled to)\b/gi;
const passive =
  /\b(?:this |the )?(?:lease|term|tenancy|agreement) (?:may|can) be (?:terminated|determined|ended) by (?:the )?(tenant|landlord|lessee|lessor|either party)\b/gi;
// A wish alone is not a right. Require the stated legal effect as well.
const election =
  /\bif (?:the )?(tenant|landlord|lessee|lessor) (?:wishes|desires|elects|opts) to (?:determine|terminate|end) (?:this |the )?(?:lease|term|tenancy|agreement) on (?:(?![.;]\s).){0,55}\bbreak dates?\b(?:(?![.;]\s).){0,180}?(?:then |, )?(?:this |the )?(?:lease|term|tenancy|agreement) (?:shall|will) (?:determine|terminate|end|cease)\b/gi;
// Some leases confer a right by allowing notice of a desire to determine.
// Require the express termination effect in the same sentence.
const noticeElection =
  /\b(?:the )?(tenant|landlord|lessee|lessor) may (?:give|serve) [^.;]{0,116}\bnotice of (?:its |their |a )?(?:desire|intention) to (?:determine|terminate|end) (?:the |this )?(?:lease|term|tenancy)\b[^.;]{0,180}\bbreak date\b[^.;]{0,110}\b(?:lease|term|tenancy) (?:shall|will) (?:cease|determine|terminate|end)\b/gi;
const action =
  /^(?:(?:by|on|upon) [^;.]{1,110}? )?(?:(?:terminate|determine|end|break) (?:this |the |its )?(?:contractual )?(?:lease|term|tenancy|agreement)|bring (?:this |the )?(?:lease|term|tenancy|agreement) to an end|(?:terminate|determine) on (?:the )?break date|(?:exercise|invoke) (?:its |the |a )?break (?:option|right)|(?:serve|give) (?:a |the )?break notice)\b/i;
// Some options put the act of service before the legal purpose.
// Insist on a notice period and an explicit right to end this instrument.
const noticeToEnd =
  /^(?:give|serve) (?:(?:the )?(?:other party|landlord|tenant|lessee|lessor) )?(?:at least |not less than |no less than )?(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:calendar )?months?'? (?:(?:written|prior|clear) ){0,2}notice(?: in writing)? to (?:end|terminate|determine) (?:this |the )?(?:lease|term|tenancy)\b/i;
// A break triggered by the failure of another contract is not an
// ordinary option, even where the sentence also defines a Break Notice.
const linkedTermination =
  /\b(?:(?:if|when|once|should|in the event(?: that)?)\b[^.;]{0,80}\b(?:agreement|contract|licen[cs]e|franchise|head ?lease|superior lease)\b[^.;]{0,52}\b(?:terminat(?:e[ds]?|ion)|expire[sd]?|ends?|cease[sd]?|cancelled|determined)|(?:upon|on|after|following|subject to|in the event of) (?:the )?(?:termination|expiry|cancellation|determination|ending) of (?:the |a |an )?[^.;]{0,45}\b(?:agreement|contract|licen[cs]e|franchise|head ?lease|superior lease))\b/i;
const exceptional =
  /\b(?:damage[ds]?|destruction|destroy\w*|insured risk|unfit for occupation|reinstat\w*|restoration|forfeit\w*|insolven\w*|material failure|breach|repudiation|compulsory purchase|default|planning permission|challenge period|financially viable|immediate (?:written )?notice|underlease|sublease)\b/i;
const duration =
  /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:\(\s*(\w+)\s*\)\s*)?(?:calendar )?months?\b/gi;
const limit =
  /\b(?:no more|at most|not more|up to|not exceed\w*|not (?:be )?more|maximum|capped|cap of|under|lesser of|greater of|at least approximately)\b/i;
const money = /(?:£|\bGBP\b)\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?!\w|[.,]\d|\s+\d)/gi;
const fee = /\b(?:break|early termination)[- ](?:payment|premium|penalty|fee|sum|price|charge|cost)\b/i;
const formula =
  /\b(?:sum|amount|payment|premium|fee)\s+(?:(?:is|of|shall be) )?(?:(?:equal|equivalent) to |calculated (?:as|by) )?[^;.]{0,80}\b(?:months?'?|years?'?|percent|percentage)\s+[^;.]{0,38}\brent\b/i;
const excluded =
  /\b(?:deposit|maintenance|compensation|repair\w*|outstanding|landlord's? break|landlord (?:shall|must|will) pay|tenant (?:receives|is owed)|proportion\w*|calculat\w*|refund\w*|reimburse\w*|security|annual rent|rent per|per annum|service charge|arrears|outstanding rent|insurance rent|rent review|estimate\w*|approx\w*|plus interest|not payable|not required|not due|no (?:break |additional )?(?:fee|payment|premium)|shall not|need not|waiv\w*|or (?:an? |the )?(?:amount|sum)|minimum|at least|not less than)\b/i;
// A sum due on the exit date can have a different purpose or flow in
// the opposite direction. Such sums are not an additional tenant premium.
const otherPurpose =
  /\b(?:dilapidations?|fit(?:ting)?[- ]?out|refurbish\w*|redecorat\w*|reinstat\w*|restor\w*|removal|make good|making good|contribution|concession|incentive|allowance|inducement|clawback|indemnity|damages?|rates|utilities|insurance|rent(?:al)?s?|taxes|interest|legal|administrati\w*|solicitor\w*|survey\w*|agent'?s? fees?|costs|expenses?|works|instalments?|rebate|credit|discount|set[- ]?off|deduct\w*|offset\w*|deductible|adjusted|(?:an?|the) (?:agent|broker|contractor)|to (?:the )?(?:tenant|lessee)|(?:landlord|lessor) (?:has|must|shall|will|is to) (?:have )?(?:pay|paid))\b/i;
const qualifiedPrice =
  /\b(?:or|not|no|unless|instead|between|exceeding|more than|less than|subject to|percent\w*|per cent|rate of|multiple of|per (?:week|quarter|day)|quarterly|monthly|weekly|daily|annually|months?|years?)\b|%/i;
const condition =
  /\b(?:arrears|vacant possession|vacated the|yields? up|no continuing subleases|(?:annual |yearly )?rent.{0,85}cleared funds|cleared funds.{0,85}(?:annual |yearly )?rent|(?:principal|main) rent.{0,90}paid|given back to the|no outstanding breach|pre-conditions?|waiv(?:e|es|ed)|reimburse the said payment)\b/i;

function parseDate(match) {
  const [, d, name, y] = match;
  const month = months.findIndex((m) => m === name.toLowerCase() || m.slice(0, 3) === name.toLowerCase());
  const stamp = new Date(Date.UTC(+y, month, +d));
  if (month < 0 || stamp.getUTCDate() !== +d || stamp.getUTCFullYear() !== +y) return null;
  return stamp.toISOString().slice(0, 10);
}

// Do not split thousands, pence or numbered clauses (e.g. 8.1.3).
function clause(text, index, before = 100, after = 150) {
  const l = text.slice(Math.max(0, index - before), index);
  const r = text.slice(index, index + after);
  const prefix = l.split(/(?:[.;](?!\d)|\b\d+(?:\.\d+){1,3})\s+/).at(-1);
  const tail = r.split(/(?:[.;](?!\d)|\s+\d+\.\d+(?:\.\d+)*\s)/)[0];
  return [index - prefix.length, index + tail.length];
}

function noticeValue(q) {
  const matches = Array.from(q.matchAll(duration));
  if (
    matches.length !== 1 ||
    limit.test(q) ||
    /\b(?:within|need not|not (?:required|necessary)|no notice|shall not|waiv\w*|not obliged|not apply|instead of|or|between)\b/i.test(
      q,
    ) ||
    /(?:less|fewer) than/i.test(q.replace(/(?:not|no) less than/gi, ""))
  )
    return null;
  const m = matches[0];
  const n = (s) => (/^\d+$/.test(s) ? Number(s) : numbers.indexOf(s.toLowerCase()));
  const count = n(m[1]);
  if (!count || (m[2] && n(m[2]) !== count)) return null;
  const left = q.slice(0, m.index);
  const right = q.slice(m.index + m[0].length);
  // Never parse the final word of "thirty-six" as a six-month term.
  if (
    /(?:\b\w+ty[ -]|[\d.,/-])$/i.test(left) ||
    /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:working )?(?:days?|weeks?|years?)\b/i.test(
      q,
    )
  )
    return null;
  // Some grants require service on the opposite party a stated minimum
  // before the relevant date, instead of saying "N months' notice".
  if (
    /\bnotice\b.{0,110}\b(?:not less than|no less than|at least) $/i.test(left) &&
    /^\s+(?:prior to|before|in advance of) (?:the )?(?:(?:relevant|applicable|chosen|specified|intended) )?break date\b/i.test(
      right,
    )
  )
    return count;
  if (
    !/^'?\s*(?:(?:prior|previous|advance|written|clear|calendar) ){0,3}notice\b/i.test(right) &&
    !/\bnotice(?: in writing)? (?:of |at least |not less than |no less than |of at least |of not less than )?$/i.test(
      left,
    )
  )
    return null;
  return count;
}

// Compare a simple whole-pound amount written twice, e.g. in words
// followed by a parenthesised figure. Other wording stays unresolved.
function agreesWithWords(q, figure) {
  if (!/\bpounds?\b/i.test(q)) return true;
  const names = [...numbers, ..."thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ")];
  const tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
  const preceding = q
    .toLowerCase()
    .split(/\bpounds?\b/)[0]
    .trim()
    .split(/[\s(,-]+/);
  const tokens = [];
  for (const word of preceding.reverse()) {
    if (!names.includes(word) && !tens.includes(word) && !["hundred", "thousand", "and"].includes(word))
      break;
    tokens.unshift(word);
  }
  if (!tokens.length || /\bpence\b/i.test(q)) return false;
  let subtotal = 0,
    total = 0;
  for (const word of tokens) {
    if (word === "and") continue;
    if (word === "hundred") subtotal *= 100;
    else if (word === "thousand") {
      total += subtotal * 1000;
      subtotal = 0;
    } else subtotal += names.includes(word) ? names.indexOf(word) : 10 * (2 + tens.indexOf(word));
  }
  return total + subtotal === figure;
}

function roleFor(actorName) {
  if (/either| and | or /i.test(actorName)) return "both";
  return /^(?:tenant|lessee)$/i.test(actorName) ? "tenant" : "landlord";
}

function noticeFor(text, a, b, body, holder, conditional) {
  // A rolling option can state an earliest exercise date before giving
  // a distinct notice period. Do not read the threshold as a fixed date.
  const separate =
    /\bbreak notice\b[^.;]{0,90}\bon or after\b[^.;]{0,62}\b(by (?:giving|serving) [^.;]{0,130}\bnotice\b)/i.exec(
      body,
    );
  if (separate) {
    const from = separate.index + separate[0].lastIndexOf(separate[1]);
    return [a + from, body.slice(from)];
  }
  // In an election the phrase "notice of that wish" follows the
  // duration. Start at service so the cited period remains verifiable.
  if (conditional) {
    const service =
      /\b(?:gives?|serves?) (?:to |on )?(?:the )?(?:tenant|landlord|lessor|lessee)\b[^.;]{0,85}\bnotice of (?:that wish|(?:its |their |a )?(?:desire|intention))\b/i.exec(
        body,
      );
    if (service) {
      const remainder = body.slice(service.index + service[0].length);
      if (/\b(?:or|unless|instead|months?|weeks?|days?)\b/i.test(remainder))
        return [a + service.index, body.slice(service.index)];
      return [a + service.index, service[0]];
    }
  }
  // In a short "may give … notice to end" grant, give the period its
  // own span. The complete party wording remains on the right candidate.
  const direct = body.search(/\b(?:give|serve) /i);
  if (direct > 0 && noticeToEnd.test(body.slice(direct))) {
    return [a + direct, body.slice(direct)];
  }
  const offset = body.search(
    /\b(?:by giving|by serving|on giving|upon giving|by notice|with |on (?:at least|not less)|notice of)\b/i,
  );
  const q = body.slice(Math.max(0, offset)).split(/\s+and (?:by )?paying\b/i)[0];
  if (/\bnotice\b/i.test(q)) return [a + Math.max(0, offset), q];

  // "Subject to X having served ... , X may terminate." The recipient
  // mentioned before the duration is not the actor exercising this right.
  const before = text.slice(Math.max(0, a - 290), a);
  const prior =
    /\b(?:the )?(tenant|landlord|lessee|lessor) having (?:served|given) [^.;]{0,70}?\bnotice\b[^.;]{0,155}?\bbreak date\b,?\s*$/i.exec(
      before,
    );
  if (prior && roleFor(prior[1]) === holder) return [a - prior[0].length, prior[0].trimEnd()];

  // A separate service condition must refer to the same grant. Only scan
  // past clause numbering where the operative words depend on conditions.
  const tail = text.slice(b, b + (conditional ? 550 : 215));
  const next = conditional
    ? /\b(?:the )?(tenant|landlord|lessee|lessor) (?:(?:shall|must|is required to) )?(?:gives?|serves?) [^.;]{0,110}?\bnotice\b[^.;]{0,100}?\bbreak date\b/i.exec(
        tail,
      )
    : /^[.;]\s+((?:the )?(tenant|landlord|lessee|lessor) (?:shall|must|is required to) (?:give|serve) [^.;]{1,155})/i.exec(
        tail,
      );
  if (next && holder === roleFor(next[conditional ? 1 : 2])) {
    const quote = conditional ? next[0] : next[1];
    const prefix = tail.slice(0, next.index);
    if (/\b(?:may|can) (?:end|terminate|determine)\b/i.test(prefix)) return;
    return [b + next.index + next[0].indexOf(quote), quote];
  }
}

// Decide whether the figure itself is tied to the grant. A nearby
// mention of "cleared funds" or "Break Date" is not evidence of purpose.
function paymentBasis(text, rights, q, pageOffset, amountOffset, amountEnd) {
  const before = q.slice(0, amountOffset);
  const after = q.slice(amountEnd);
  const name = fee.exec(before);
  if (name) {
    const link = before.slice(name.index + name[0].length).trim();
    if (
      /^["']?\s*(?:(?:is|of|means|shall be|will be|in the (?:amount|sum) of|amounts to|equal to|being)\s*)?(?:[a-z -]{2,76} pounds?\s*)?[:(\-]?$/i.test(
        link,
      )
    )
      return "label";
  }
  if (
    /^\s+as (?:a |the )?(?:break|early termination)[- ](?:payment|premium|penalty|fee|sum|price|charge|cost)\b/i.test(
      after,
    ) ||
    (/\b(?:pay|paid)\b.{0,45}$/i.test(before) &&
      /^\s+(?:to exercise|for exercising|to invoke|to activate) (?:the |its )?break\b/i.test(after))
  )
    return "label";

  // An unlabelled sum must form part of the same continuous list of
  // conditions. Do not cross a full stop into a separate obligation.
  const grant = rights.filter((r) => r.end <= pageOffset).at(-1);
  if (!grant || grant.role !== "tenant" || pageOffset - grant.end > 1050) return null;
  const link = text.slice(grant.end, pageOffset);
  if (
    !/^\s*(?:provided (?:always )?that|subject to|only if|following which.{0,105}\bif\b)/i.test(link) ||
    /\.(?!\d)\s/.test(link)
  )
    return null;
  if (
    !/\b(?:tenant|lessee)\b.{0,70}\b(?:paid|pay)\s+to (?:the )?(?:landlord|lessor)\b/i.test(before) ||
    !/\b(?:cleared funds|break date)\b/i.test(before) ||
    !/\b(?:sum of|amount (?:equal to|of))\s+(?:[a-z -]{2,76} pounds?\s*)?\(?$/i.test(before)
  )
    return null;
  // Permit an explicit VAT qualification and a continuation about payment
  // mechanics. An unexplained purpose or an added cost requires review.
  const tail = after.replace(
    /^\)?\s*(?:\(?(?:plus|exclusive of|excluding|excl|including)\s+(?:any )?VAT(?: payable on that amount)?\)?)?\s*/i,
    "",
  );
  return !tail || /^and for this purpose\b/i.test(tail) ? "condition" : null;
}

export function extractCandidates(pageTexts, start = 1, end = pageTexts.length) {
  if (
    !Array.isArray(pageTexts) ||
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 1 ||
    end > pageTexts.length ||
    end < start
  )
    throw new RangeError("Select one inclusive PDF page range.");
  const flags = new Set();
  const rows = [];
  const withheld = new Set();
  let blocking = false;
  let size = 0;
  const halt = (reason) => ({ items: [], flags: [reason], blocking: true });
  const warn = (field, reason) => {
    withheld.add(field);
    flags.add(reason);
  };
  const texts = new Map();
  for (let p = start; p <= end; p++) {
    const source = pageTexts[p - 1];
    if (typeof source !== "string") throw new TypeError("Missing PDF page text.");
    size += source.length;
    if (size > 4_000_000 || source.length > 250_000)
      return halt("Text limit reached. Select a smaller exhibit.");
    const t = source.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑–]/g, "-").replace(/\s/g, " ");
    if (suspicious.test(t.replace(/[\u200b-\u200f\ufeff]/g, "")))
      return halt("Possible embedded instructions. Inspect the source manually.");
    if (!/[a-z]{2}/i.test(t)) {
      flags.add("Some pages lack readable text. Check images and OCR.");
      continue;
    }
    if (summary.test(t)) {
      flags.add("Summary excluded. Check the operative document.");
      continue;
    }
    texts.set(p, t);
  }
  function add(field, page, a, b, value = null, priority = 0, role) {
    const raw = pageTexts[page - 1];
    // Trim partial words at a clipped window boundary, without reflowing the source.
    if (a && /\w/.test(raw[a - 1]) && /\w/.test(raw[a])) a += raw.slice(a, b).match(/^\w*/)[0].length;
    if (b < raw.length && /\w/.test(raw[b]) && /\w/.test(raw[b - 1]))
      b -= raw.slice(a, b).match(/\w*$/)[0].length;
    const quote = raw.slice(a, b).trim();
    if (!quote) return;
    a = raw.indexOf(quote, a);
    b = a + quote.length;
    if (rows.some((r) => r.page === page && r.field === field && r.start === a && r.end === b)) return;
    rows.push({
      field,
      page,
      start: a,
      end: b,
      quote,
      value,
      priority,
      ...(role ? { role } : {}),
      context: raw.slice(Math.max(0, a - 68), b + 96),
    });
  }

  // Look for actual grants, never a heading or a bare reference to a notice.
  for (const [p, t] of texts) {
    // A second grant can begin after a comma, on the same line. Bound
    // evidence at its start so one party never acquires the other's notice.
    const grants = [...t.matchAll(actor)].filter((m) => {
      const after = m.index + m[0].length;
      const wording = t
        .slice(after, after + 225)
        .trimStart()
        .replace(/^,\s*/, "");
      return action.test(wording) || noticeToEnd.test(wording);
    });
    grants.push(...t.matchAll(passive), ...t.matchAll(election), ...t.matchAll(noticeElection));
    grants.sort((a, b) => a.index - b.index);
    for (const [index, m] of grants.entries()) {
      const a = m.index;
      const conditional = /^if /i.test(m[0]) || /notice of .*\b(?:desire|intention) to /i.test(m[0]);
      const endOfGrant = conditional ? a + m[0].length : clause(t, a, 0, 340)[1];
      // OCR can turn a following numbered service clause into "11 2".
      // Require both the complete date reference and a new notice sentence.
      const serviceClause = t
        .slice(a, endOfGrant)
        .search(
          /(?<=\bbreak date)\s+\d{1,3}\s+\d{1,2}\s+(?:the |a )?break notice (?:shall|must|may|is|has|will|can)\b/i,
        );
      const b = Math.min(
        endOfGrant,
        serviceClause < 0 ? t.length : a + serviceClause,
        grants[index + 1]?.index ?? t.length,
      );
      // A reservation of claims for past breaches does not establish a
      // default trigger. Keep it visible in context but outside the grant.
      const q = t.slice(a, b).split(/\s+(?:but )?without prejudice to (?:any |the )?(?:claim|right)/i)[0];
      const left = t
        .slice(Math.max(0, a - 145), a)
        .split(/[.;]\s/)
        .at(-1);
      if (linkedTermination.test(left) || linkedTermination.test(q)) {
        flags.add("Linked-contract termination wording excluded. Check the separate event and its effect.");
        continue;
      }
      if (
        exceptional.test(q) ||
        exceptional.test(left) ||
        /\b(?:may|can) not\b|no right|not entitled|shall have no effect/i.test(q) ||
        /(?:not the case that|no provision that|whether|does not mean that)\s*$/i.test(left)
      )
        continue;
      const holder = roleFor(m[1]);
      const named = /\bbreak[- ](?:dates?|notice|right|option)\b/i.test(q);
      const score = (named ? 4 : 0) + (holder === "tenant" ? 2 : 0);
      let body = conditional ? q : q.split(/\s+(?:provided (?:always )?that|subject to)\b/i)[0];
      const first = body.split(/\s+following which\b/i)[0];
      if (/\bbreak date\b/i.test(first)) body = first;
      if (b < endOfGrant) body = body.replace(/,?\s+(?:and|but|while|whereas)\s*$/i, "");
      add("right", p, a, a + body.length, holder, score, holder);
      const service = noticeFor(t, a, b, body, holder, conditional);
      if (service && !/rent review|access|inspection|repair|alteration|renewal/i.test(service[1])) {
        const [offset, notice] = service;
        const count = noticeValue(notice);
        // A bare reference to a defined Break Notice can rely on a
        // separately defined period. Resolve that only after every grant.
        if (
          count === null &&
          /\bbreak notice\b/i.test(notice) &&
          !/\b(?:years?|months?|days?|weeks?)\b/i.test(notice)
        ) {
          flags.add("Check the defined Break Notice and its delivery requirements.");
        } else {
          add("notice", p, offset, offset + notice.length, count, score, holder);
          if (count == null) warn("notice:" + holder, "Check the notice duration for " + holder + ".");
        }
      }
      if (/\bbreak[- ]date \d+\b(?!\s+[a-z]{3,9} \d{4})/i.test(body)) {
        warn("timing:" + holder, "Numbered break schedule. Check every option.");
      }
      const on = /\bon\s+(?:the )?(\d{1,2}(?:st|nd|rd|th)? (?:day of )?[a-z]+ \d{4})\b/i.exec(body);
      if (on) {
        const d = date.exec(on[1]);
        const relative =
          /\b(?:or|after|before|earlier|later|from|between|until|anniversary)\b/i.test(body) ||
          date.test(body.slice(on.index + on[0].length));
        add("timing", p, a, a + body.length, d && !relative ? parseDate(d) : null, 0, holder);
        if (relative) warn("timing:" + holder, "Alternative or relative dates need review.");
      }
      if (rows.length > 100) return halt("Too many grants. Select one instrument.");
    }
  }

  const rights = rows.filter((r) => r.field === "right");
  if (rights.length && rights.at(-1).page - rights[0].page > 12) {
    flags.add("Distant break clauses. Select one instrument.");
    blocking = true;
  }
  const holders = new Set(rights.map((r) => r.role));
  if (holders.size > 1) {
    flags.add("Separate break clauses. Check each holder's notice and conditions independently.");
    if (holders.has("both")) {
      flags.add("Overlapping individual and shared grants. Check the scope.");
      blocking = true;
    }
  }
  // Link a rolling Break Date definition only to an unambiguous
  // exercise grant. A definition on its own cannot confer a right.
  if (rights.length === 1 && /\bbreak notice\b/i.test(rights[0].quote)) {
    const holder = rights[0].role;
    for (const [p, t] of texts) {
      for (const m of t.matchAll(
        /\bbreak date["']?\s*(?::|means|is)\s*(?:a |the )?date (?:which is |falling )?(?:at least |not less than |no less than )?(?:\d{1,2}|[a-z]{3,7}) (?:calendar )?months? after (?:the )?service of (?:the |a )?break notice\b/gi,
      )) {
        if (/\b(?:tenant|landlord|lessor|lessee)'?s?\s*$/i.test(t.slice(Math.max(0, m.index - 20), m.index)))
          continue;
        const rest = t.slice(m.index + m[0].length, m.index + m[0].length + 28);
        if (/^\s+(?:or|and|unless|provided|except|if|but|subject to)\b/i.test(rest)) continue;
        const match = [...m[0].matchAll(duration)];
        if (match.length !== 1) continue;
        const count = Number(match[0][1]) || numbers.indexOf(match[0][1].toLowerCase());
        if (count < 1) continue;
        add("notice", p, m.index, m.index + m[0].length, count, 1, holder);
        flags.add("Rolling option. Check when the notice may be given and when service takes effect.");
      }
    }
  }
  for (const role of holders) {
    const periods = new Set(
      rows.filter((r) => r.field === "notice" && r.role === role && r.value != null).map((r) => r.value),
    );
    if (periods.size > 1) warn("notice:" + role, "Conflicting notice periods for " + role + ".");
  }

  for (const [p, t] of texts) {
    for (const m of t.matchAll(label)) {
      const a = m.index;
      const tail = t.slice(a + m[0].length, a + m[0].length + 190);
      const def =
        /^\s*(?:(\d{1,2})["']?\s*(?=means|is|shall mean|:))?(?:(?:means|is|shall mean|[:=-])\s*)?/i.exec(
          tail,
        );
      const article =
        /^the (?=\d{1,2}(?:st|nd|rd|th)? (?:day of )?[a-z]{3,9} \d{4})/i.exec(
          tail.slice(def[0].length),
        )?.[0] || "";
      const content = tail.slice(def[0].length + article.length);
      const d = date.exec(content);
      const schedule =
        !!def[1] ||
        (/dates\b/i.test(m[0]) &&
          (d?.index < 20 || /\b(?:anniversary|redacted)\b/i.test(content.slice(0, 50))));
      const relative =
        /^(?:the )?(?:\w{1,15}\s+){0,4}(?:anniversary|earlier|later|after|before|from|between|on or|any time)\b/i.test(
          content,
        );
      const blank = /^(?:\[|redacted\b|to be agreed|landlord's option|_{2,})/i.test(content);
      if (!schedule && !relative && !blank && d?.index !== 0) continue;
      const begin = a + m[0].length + def[0].length + article.length;
      const rest = content.slice(d?.[0].length || 0);
      const alternatives =
        /^\s*(?:or\b|and\b|until\b|to\b|onwards|[-/]|,\s*(?:\d|or\b|and\b))/i.test(rest) ||
        date.test(rest.split(/[.;]/, 1)[0]);
      const ambiguous = schedule || relative || blank || alternatives;
      const value = !ambiguous && d?.index === 0 ? parseDate(d) : null;
      const stop = value
        ? begin + d[0].length
        : begin + content.split(/[;.]|(?:\s+break date )/i)[0].slice(0, 110).length;
      const trimmed = t
        .slice(a, stop)
        .split(/\s*\|?\s+break notice\s*:/i)[0]
        .replace(/(\b\d{4})\s+\d{1,2}$/, "$1");
      const heading = /\b(tenant|landlord|lessee|lessor)'?s? break (?:right|option)\b[^;]{0,120}$/i.exec(
        t.slice(Math.max(0, a - 145), a),
      );
      const namedHolder = /\b(tenant|landlord)\b/i.exec(m[0]);
      const dateRole = namedHolder || heading ? roleFor((namedHolder || heading)[1]) : undefined;
      add("timing", p, a, a + trimmed.length, value, 2, dateRole);
      if (!value)
        warn(
          dateRole ? "timing:" + dateRole : "timing",
          "No single supported break date. Review definitions and schedules.",
        );
      if (rows.length > 100) return halt("Too many date candidates. Select one instrument.");
    }

    // The vicinity of a break is not enough to call an amount a break fee.
    // Require a labelled price or a sum expressly paid as an exercise condition.
    const definedFormula = formula.exec(t);
    if (
      definedFormula &&
      fee.test(definedFormula.input.slice(Math.max(0, definedFormula.index - 22), definedFormula.index + 8))
    ) {
      const [a, b] = clause(t, definedFormula.index, 44, 216);
      add("payment", p, a, b);
      warn("payment", "Rent-linked formula. No single fixed payment.");
    }
    const nearby = rights.filter((r) => r.page === p);
    for (const hit of t.matchAll(/£|\bGBP\b/gi)) {
      const i = hit.index;
      let [a, b] = clause(t, i, 178, 105);
      // In a combined grant, a notice minimum only qualifies the period.
      // Keep any cap, negation or alternative in the payment arm itself.
      const separate = /\bnotice(?: in writing)?\s+and\s+(?=(?:by )?paying\b)/i.exec(t.slice(a, i));
      if (separate) a += separate.index + separate[0].length;
      const q = t.slice(a, b);
      const amounts = Array.from(q.matchAll(money));
      const figure =
        amounts.length === 1 && a + amounts[0].index === i ? +amounts[0][1].replaceAll(",", "") : null;
      const amountEnd = figure == null ? null : amounts[0].index + amounts[0][0].length;
      // A broken thousands or decimal separator can look like a complete
      // amount at a sentence boundary. Check the original page, not the clip.
      const splitAmount =
        amountEnd != null && /^\s*[,.]\s*\d/.test(t.slice(a + amountEnd, a + amountEnd + 12));
      const basis = amountEnd == null ? null : paymentBasis(t, nearby, q, a, i - a, amountEnd);
      if (!basis && !fee.test(q)) continue;
      const invalid =
        !basis ||
        splitAmount ||
        otherPurpose.test(q) ||
        excluded.test(q) ||
        limit.test(q) ||
        formula.test(q) ||
        qualifiedPrice.test(q.replace(/on or before/gi, "")) ||
        !agreesWithWords(q, figure) ||
        /(?:£|\bGBP\b).{0,34}(?:%|per (?:month|year)|million|thousand)/i.test(q) ||
        !Number.isFinite(figure) ||
        figure > Number.MAX_SAFE_INTEGER / 100;
      add("payment", p, a, b, invalid ? null : figure, basis === "label" ? 3 : 2);
      if (invalid) warn("payment", "Possible qualification or competing amount. Check the payment wording.");
      if (rows.length > 100) return halt("Too many possible payments. Narrow the scope.");
    }

    for (const r of rights) {
      if (r.page !== p && r.page + 1 !== p) continue;
      const base = r.page === p ? r.end : 0;
      const next = rights.find((x) => x.page === p && x.start >= base && x.role !== r.role);
      const tail = t.slice(base, Math.min(base + (base ? 1150 : 1050), next?.start ?? t.length));
      if (!base && !/break (?:date|notice)|pre-conditions?|shall not terminate/i.test(tail)) continue;
      const f = formula.exec(tail);
      if (
        f &&
        !rows.some(
          (x) => x.field === "payment" && x.page === p && x.start <= base + f.index && x.end > base + f.index,
        )
      ) {
        const [a, b] = clause(t, base + f.index, 115, 235);
        add("payment", p, a, b);
        warn("payment", "Rent-linked formula. No single fixed payment.");
      }
      const c = condition.exec(tail);
      if (c) {
        const i = base + c.index;
        const [a] = clause(t, i, 82);
        const b = Math.min(base + tail.length, i + t.slice(i, i + 265).split(/\.(?!\d)/, 1)[0].length);
        if (/rent concession|does not exercise/i.test(t.slice(a, b))) continue;
        add("conditions", p, a, b, null, 0, r.role);
        if (/\b(?:waiv\w*|reimburse\w*)\b/i.test(tail))
          flags.add("Check waiver and reimbursement provisions.");
      }
    }
  }

  if (!rights.length) flags.add("No supported ordinary break grant. Absence of a right is unproven.");
  for (const field of ["timing", "payment"]) {
    const values = new Set(rows.filter((r) => r.field === field && r.value !== null).map((r) => r.value));
    if (values.size < 2) continue;
    const references = rows.filter((r) => r.field === field && r.value !== null);
    // Distinct options may have different dates. Keep each tied to its own
    // holder. A conflicting unscoped definition still blocks both.
    if (field === "timing" && references.every((r) => r.role)) {
      for (const role of new Set(references.map((r) => r.role))) {
        if (new Set(references.filter((r) => r.role === role).map((r) => r.value)).size > 1)
          warn("timing:" + role, "Conflicting timing candidates. Verify the source.");
      }
    } else warn(field, "Conflicting " + field + " candidates. Verify the source.");
  }
  if (!rows.length) blocking = true;
  const items = [];
  for (const field of fields) {
    const group = rows.filter((r) => r.field === field).sort((a, b) => b.priority - a.priority);
    const max = field === "timing" ? 5 : field === "conditions" ? 2 : 3;
    if (group.length > max) {
      flags.add("Candidate limit reached. Select one instrument.");
      blocking = true;
    }
    for (const { priority, ...item } of group.slice(0, max)) items.push({ ...item, id: items.length + 1 });
  }
  for (const item of items)
    if (blocking || withheld.has(item.field) || withheld.has(item.field + ":" + item.role)) item.value = null;
  return { items, flags: [...flags], blocking };
}
