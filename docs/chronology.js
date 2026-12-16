// Independent retrieval and time normalisation for a single instrument.
// All offsets are in original PDF.js page text. No prompts supply reference data.
import { windows } from "./signal.js";
import { weights } from "./pageweights.js";
import { validDate, shift } from "./schedule.js";
import { extractTerms } from "./terms.js";
import { extractCandidates } from "./clauses.js";
import { readInstrument } from "./analysis.js";

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const ORDER =
  "zero first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split(
    " ",
  );
const CARDINAL =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const names = { lease: "Lease date", term: "Term commencement", rent: "Rent commencement" };
const cues = {
  lease:
    /\b(?:date of (?:this |the )?lease|this lease (?:is |was )?dated|lease dated|date of (?:this |the )?deed)\b/gi,
  term: /\b(?:(?:term |contractual term )?(?:commencement|start) date|term (?:of [\w() ]{1,32} )?(?:commencing|beginning|starting|from)(?: on| and including)?)\b/gi,
  rent: /\b(?:rent (?:commencement|start) date|rent commencing on)\b/gi,
};
const excluded =
  /non[- ](?:contractual|binding) summary|for information only|^.{0,36}(?:lease summary|contents\b)|does not form part of (?:the |this )?lease/i;
const risk =
  /\b(?:forfeit\w*|insolv\w*|damage|destruction|reinstatement|if .{0,30}breach|default by|superior lease|underlease|undertenant)\b/i;
const option =
  /\b(?:break(?:[- ](?:option|right|date|day|clause|notice))?|(?:terminate|determine|end) (?:this |the )?(?:lease|term|tenancy)|early (?:termination|determination))\b/i;
const threshold =
  /\b(?:at any time|on or (?:at any time )?after|on or following|or at any time thereafter|and thereafter|on any date|any time (?:after|following)|not earlier than|following service of|after (?:service|receipt) of)\b/i;
const trigger =
  /\b(?:where|when|on which|from which) (?:either party|the tenant) (?:may|can) (?:give|serve)\b/i;
const methodText =
  /\b(?:break dates?|break rights?|break option|break clause|termination date|option to (?:terminate|determine)|(?:determine|terminate|end) (?:this |the )?(?:lease|term|tenancy) on)\b/i;
const numeric = (word) =>
  Math.max(0, parseInt(word) || ORDER.indexOf(word.toLowerCase()), CARDINAL.indexOf(word.toLowerCase()));
const unique = (a) => Array.from(new Set(a));
const two = (n) => String(n).padStart(2, "0");
function citation(t, page, a, b) {
  const start = Math.max(0, a),
    end = Math.min(t.length, b);
  return { page, start, end, quote: t.slice(start, end) };
}
export function datesIn(s) {
  const hits = [];
  for (const m of s.matchAll(
    /\b(?:(\d\d?)(?:st|nd|rd|th)?(?:\s+day\s+of)?[\s.\/-]+([a-z]{3,9}|\d\d?)[\s.,\/-]+((?:19|20|21)\d{2})|((?:19|20|21)\d\d)-(\d\d)-(\d\d))\b/gi,
  )) {
    const month = m[5] || +m[2] || MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
    const value = [m[4] || m[3], two(month), two(m[6] || m[1])].join("-");
    if (validDate(value)) hits.push({ value, at: m.index, len: m[0].length });
  }
  return hits;
}
export function retrieve(texts, start, end) {
  const pages = [],
    anchors = [];
  for (let p = start; p <= end; p++) {
    const t = texts[p - 1];
    if (excluded.test(t)) continue;
    const rows = windows(t, p);
    if (rows.length) {
      const max = weights.map((_, i) => +rows.some((r) => r.x[i]));
      const score = (x) => x.reduce((s, v, i) => s + v * weights[i], 0);
      const best = rows.sort((a, b) => score(b.x) - score(a.x))[0];
      const { x, ...hit } = best;
      pages.push({ ...citation(t, p, hit.start - 225, hit.end + 310), score: score(max) });
    }
    for (const [basis, pattern] of Object.entries(cues)) {
      for (const m of t.matchAll(pattern)) {
        if (basis === "term" && /\brent\s*$/i.test(t.slice(0, m.index))) continue;
        const rest = t.slice(m.index + m[0].length, m.index + m[0].length + 97);
        const literal = datesIn(rest)[0];
        const ok =
          literal &&
          /^[\s:.,;'"“”‘’()/_=-]*(?:(?:means|is|being|of|the|from|and|including|on)\s+)*$/i.test(
            rest.slice(0, literal.at),
          );
        if (
          !ok &&
          !/\d{4}/.test(rest.slice(0, 55)) &&
          p > start + 6 &&
          !/^\s*["’']?\s*(?:means|is|:)/i.test(rest)
        )
          continue;
        if (/^\s*(?:and )?(?:ending|expiring|until|to and including)\b/i.test(rest)) continue;
        anchors.push({
          ...citation(t, p, m.index - 12, m.index + m[0].length + 110),
          basis,
          value: ok ? literal.value : null,
          priority: /\blr\s*1|date of (?:this )?lease/i.test(t.slice(Math.max(0, m.index - 7), m.index + 22))
            ? 2
            : 1,
        });
      }
    }
  }
  pages.sort((a, b) => b.score - a.score);
  anchors.sort((a, b) => b.priority - a.priority || Number(!!b.value) - Number(!!a.value));
  const hits = pages.slice(0, 8);
  // Keep definition pages even when their main vocabulary differs from a grant.
  for (const page of pages) {
    if (hits.length >= 12) break;
    if (!hits.includes(page) && methodText.test(page.quote)) hits.push(page);
  }
  for (const key of Object.keys(names)) hits.push(...anchors.filter((x) => x.basis === key).slice(0, 3));
  return { hits, anchors, pages };
}
function link(t, page, index, m, amount, unit, offset) {
  const before = t.slice(Math.max(0, index - 172), index);
  // Bind to the closest field heading. A neighbouring rent review may
  // use the same anniversary with a different day offset.
  const last = [
    ...before.matchAll(
      /\b(?:rent review date|review date|break dates?|termination date|rent commencement date|early termination|determine this lease|terminate this lease)\b/gi,
    ),
  ].at(-1);
  if (last && /review date|rent commencement/i.test(last[0])) return;
  const context = t.slice(Math.max(0, index - 145), index + m.length + 72);
  if (
    !option.test(context) ||
    risk.test(context) ||
    /\b(?:landlord|lessor)['’]?s? (?:break|option)|\b(?:landlord|lessor) may\b/i.test(context)
  )
    return;
  const basis = /rent/i.test(m) ? "rent" : /commenc|term|start date/i.test(m) ? "term" : "lease";
  if (!amount || amount > 50) return;
  return {
    ...citation(t, page, index - 125, index + m.length + 55),
    months: amount * (unit === "month" ? 1 : 12),
    offset,
    basis,
    rolling: threshold.test(context),
  };
}
export function relations(texts, start, end) {
  const links = [];
  for (let page = start; page <= end; page++) {
    const t = texts[page - 1];
    if (excluded.test(t)) continue;
    for (const m of t.matchAll(
      /\b((?:[a-z]+|\d{1,2}(?:st|nd|rd|th)?)(?:(?:,\s*|\s+(?:and|or)\s+)(?:[a-z]+|\d{1,2}(?:st|nd|rd|th)?)){0,5})\s+(?:anniversar(?:y|ies) (?:of|from)|(?:calendar )?(years?|months?) (?:from|after)) (?:the )?(date of (?:this |the )?(?:deed|lease)|(?:term |rent )?(?:commencement|start) date|commencement of (?:the )?term|lease date)\b/gi,
    )) {
      const prefix = t.slice(Math.max(0, m.index - 86), m.index);
      if (/\b(?:within|not less than|at least|no later than|by)\s+(?:the )?$/i.test(prefix)) continue;
      const dayBefore =
        /\b(?:day (?:immediately )?(?:before|preceding|prior to)|day earlier than)\s+(?:the )?$/i.test(
          prefix,
        );
      for (const word of m[1].split(/,?\s+(?:and |or )?|,\s*/)) {
        const r = link(
          t,
          page,
          m.index,
          m[0],
          numeric(word),
          m[2]?.toLowerCase().startsWith("month") ? "month" : "year",
          dayBefore ? -1 : 0,
        );
        if (r) links.push(r);
      }
    }
  }
  return links;
}
export function derive(value, months, offset = 0) {
  const d = shift(value, months);
  if (!d || d.slice(-2) !== value.slice(-2) || ![0, -1].includes(offset)) return null;
  return new Date(Date.parse(d) + offset * 86400000).toISOString().slice(0, 10);
}
function printed(texts, start, end) {
  const out = [];
  for (let page = start; page <= end; page++) {
    const t = texts[page - 1];
    if (excluded.test(t)) continue;
    for (const d of datesIn(t)) {
      const prefix = t.slice(Math.max(0, d.at - 176), d.at),
        post = t.slice(d.at + d.len, d.at + d.len + 110);
      const s = prefix.slice(-108);
      if (
        /landlord|lessor|review date|rent commencement|payment|expiry|expiration|before|prior to|not later than/i.test(
          s,
        ) ||
        threshold.test(s + post.slice(0, 42)) ||
        trigger.test(post) ||
        risk.test(s)
      )
        continue;
      if (
        !/(?:\b(?:tenant['’]?s? )?(?:break|optional termination|early termination) (?:date|day)s?|(?:determine|end|terminate) (?:this|the) (?:lease|term|tenancy) on)\s*[:–\-“”'’"]*\s*(?:(?:shall (?:mean|be)|is|means|the|on)\s+)*$/i.test(
          s,
        )
      )
        continue;
      out.push({ ...citation(t, page, d.at - 105, d.at + d.len + 65), value: d.value, method: "literal" });
    }
  }
  return out;
}
function period(s) {
  const hits = [...s.matchAll(/\b(\d{1,2}|[A-Za-z]+)\s*(?:\(\s*\d+\s*\)\s*)?(?:calendar )?months?\b/gi)]
    .map((m) => numeric(m[1]))
    .filter(Boolean);
  return unique(hits);
}
function pageReading(doc, token, signal) {
  async function post(path, body) {
    if (location.hostname !== "127.0.0.1" || !token) throw Error("Local inference only");
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-LeaseLab": token },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) throw Error("Mac reader unavailable");
    return res.json();
  }
  return {
    scan: (hits) => post("/chronology", { passages: hits.map((x) => x.quote) }),
    async image(page, mode) {
      const canvas = document.createElement("canvas");
      await doc.render({ page }, canvas);
      const image = canvas.toDataURL("image/jpeg", 0.94).split(",")[1];
      canvas.width = canvas.height = 0;
      const res = await post("/read-page", { image, mode });
      if (res.failed) throw Error("No validated image response");
      return unique((res.dates || []).filter(validDate));
    },
  };
}
// A retrieved clause can be proposed to the existing typed selector even when
// an unfamiliar grant construction prevented V4 from producing any IDs.
export function broaden(base, pool, proposal) {
  if (
    base.items.some((x) => x.field === "right") ||
    !base.flags.some((x) => x.startsWith("No supported ordinary"))
  )
    return base;
  let grant = pool.hits[proposal?.grant - 1],
    role = proposal?.holder;
  if (!proposal || !grant || !option.test(grant.quote)) {
    grant = pool.pages.find(
      (r) =>
        /\b(?:break (?:date|clause|notice)|early termination)\b/i.test(r.quote) &&
        /\b(?:the )?tenant (?:shall |must |may |can )?(?:give|serve)s?\b.{0,70}\bnotice\b/i.test(r.quote) &&
        /\b(?:terminat|determin|end )/i.test(r.quote) &&
        !risk.test(r.quote),
    );
    role = "tenant";
  }
  if (!grant || !["tenant", "landlord", "both"].includes(role) || !option.test(grant.quote)) return base;
  const s = grant.quote;
  if (
    !/\b(?:tenant|landlord|either party|lessee|lessor|parties)\b/i.test(s) ||
    !/\b(?:may|option|can|right|shall|notice|entitled|wish|desire|will)\b/i.test(s)
  )
    return base;
  if (risk.test(s) && !/\b(?:break (?:clause|option|date)|early (?:termination|determination))\b/i.test(s))
    return base;
  const rows = [{ ...grant, id: 1, field: "right", role, value: role, context: s }];
  const notice = pool.hits[proposal?.notice - 1] || grant,
    ns = period(notice.quote);
  if (ns.length === 1 && (!proposal || proposal.months === ns[0]) && /notice/i.test(notice.quote))
    rows.push({ ...notice, id: 2, field: "notice", role, value: ns[0], context: notice.quote });
  return {
    items: rows,
    blocking: false,
    proposed: true,
    flags: ["Broader retrieval found a possible grant. Check its scope and exceptions before use."],
  };
}
export function exactService(texts, start, end) {
  const options = [];
  for (let page = start; page <= end; page++) {
    const t = texts[page - 1];
    if (excluded.test(t)) continue;
    const ds = datesIn(t);
    for (let i = 0; i < ds.length - 1; i++) {
      const a = ds[i],
        b = ds[i + 1];
      const before = t.slice(Math.max(0, a.at - 145), a.at);
      const between = t.slice(a.at + a.len, b.at);
      const op = /\b(no later than|not later than|on or before|before|by)\s*$/i.exec(before);
      if (!op || between.length > 182 || a.value >= b.value) continue;
      if (
        !/\b(?:tenant|lessee)\b/i.test(before + between) ||
        !/\bnotice\b/i.test(before + between) ||
        !/\b(?:terminat\w*|determin\w*|end|break)\b.{0,53}\bon\s*$/i.test(between)
      )
        continue;
      if (risk.test(before + between) || /\b(?:landlord|lessor) (?:serves?|gives?|may)\b/i.test(between))
        continue;
      options.push({
        ...citation(t, page, a.at - 122, b.at + b.len + 15),
        value: b.value,
        cutoff: a.value,
        strict: op[1].toLowerCase() === "before",
        method: "literal",
      });
    }
  }
  return options;
}
function localised(texts, h, value) {
  const d = datesIn(h.quote).find((x) => x.value === value);
  if (!d) return null;
  const a = h.start + d.at;
  return { ...citation(texts[h.page - 1], h.page, a - 112, a + d.len + 68), value, method: "literal" };
}
export async function resolveDates(doc, section, model, terms, pool, semantic, image, progress = () => {}) {
  const { start, end } = section,
    texts = doc.pageTexts,
    notes = [];
  const links = relations(texts, start, end);
  const targeted = pool.hits[semantic?.timing - 1];
  const checked = exactService(texts, start, end);
  let items = [],
    pending = [];
  const anchorPages = pool.anchors;
  const add = (obj) => {
    if (obj && validDate(obj.value) && !items.some((x) => x.value === obj.value)) items.push(obj);
  };
  const status = (kind) => ({
    kind,
    items,
    notes,
    pending,
    ranked: pool.pages.slice(0, 6).map((x) => x.page),
    semantic: semantic ? { holder: semantic.holder, kind: semantic.kind, months: semantic.months } : null,
  });
  if (!["tenant", "both"].includes(model.values.right)) {
    notes.push("No supported tenant grant. Review the operative clause first.");
    return status("none");
  }
  const serviceTrigger = terms.flags.some((f) => f.includes("date concerns giving notice"));
  if (serviceTrigger || semantic?.kind === "trigger") {
    notes.push("The date may control service, not departure. Check the trigger and its effect.");
    return status("trigger");
  }
  const next = terms.dates.map((x) => ({ ...x, method: "literal" }));
  if (terms.rolling || semantic?.kind === "rolling" || links.some((x) => x.rolling)) {
    notes.push("A window needs a specific reviewed departure date. Its lower bound is not an exit.");
    return { ...status("rolling"), threshold: next.length === 1 ? next[0].value : null };
  }
  if (
    semantic?.holder === "landlord" ||
    (semantic?.holder === "none" && semantic?.kind === "none" && model.broader)
  ) {
    notes.push("The grant is disputed. Check the party and exercise wording.");
    return status("ambiguous");
  }
  for (const x of checked) add(x);
  for (const x of next) add(x);
  if (!items.length) for (const h of printed(texts, start, end)) add(h);
  if (semantic?.kind === "fixed" && !items.length) {
    for (const value of semantic.dates) {
      for (const h of pool.pages.slice(0, 6)) {
        const found = localised(texts, h, value);
        if (
          found &&
          option.test(found.quote) &&
          !risk.test(found.quote) &&
          !threshold.test(found.quote) &&
          !trigger.test(found.quote) &&
          !/review date|notice (?:before|by)|landlord.s option/i.test(found.quote)
        )
          add(found);
      }
    }
  }
  if (semantic?.kind === "fixed" && targeted && option.test(targeted.quote) && !risk.test(targeted.quote)) {
    for (const value of semantic.dates) {
      const h = localised(texts, targeted, value);
      if (
        h &&
        !items.length &&
        !/rent review|commencement date|landlord.s option|expiry date/i.test(h.quote) &&
        !threshold.test(h.quote) &&
        !trigger.test(h.quote)
      )
        add(h);
    }
  }
  const visual = async (h, mode) => {
    if (!image || !h) return [];
    try {
      progress("Checking the original image on this Mac · p. " + h.page + "…");
      return await image(h.page, mode);
    } catch (e) {
      if (e.name === "AbortError") throw e;
      notes.push("Image check unavailable. Inspect page " + h.page + ".");
      return [];
    }
  };
  const anchorMemo = new Map();
  if (!items.length && links.length) {
    for (const link of links) {
      const alias =
        link.basis === "term" &&
        anchorPages.find(
          (x) =>
            x.basis === "term" &&
            /term (?:commencement|start) date["'’]?\s*(?:means|:|is)\s+(?:the )?date of (?:this|the) lease/i.test(
              x.quote,
            ),
        );
      const basis = alias ? "lease" : link.basis;
      const relevant = anchorPages.filter(
        (x) =>
          x.basis === basis &&
          (!alias || x.page !== alias.page) &&
          (x.page !== link.page || x.value || !/anniversar/i.test(x.quote)),
      );
      if (alias) pending.push(alias);
      relevant.sort(
        (a, b) =>
          Number(/(?:commencement|start) date["'’]?\s*(?:means|:|is|\d)/i.test(b.quote)) -
          Number(/(?:commencement|start) date["'’]?\s*(?:means|:|is|\d)/i.test(a.quote)),
      );
      const candidates = unique(relevant.map((x) => x.value).filter(Boolean));
      let at = relevant.find((x) => x.value === candidates[0]);
      let base = candidates[0],
        photograph = false;
      if (!candidates.length && relevant.length) {
        at = relevant[0];
        if (!anchorMemo.has(link.basis)) anchorMemo.set(link.basis, await visual(at, basis));
        const vals = anchorMemo.get(link.basis);
        if (vals.length === 1) {
          base = vals[0];
          photograph = true;
        }
      }
      if (!base || candidates.length > 1) {
        pending.push(link, ...relevant.slice(0, 2));
        notes.push("Check the " + names[link.basis].toLowerCase() + " before calculating this anniversary.");
        continue;
      }
      const value = derive(base, link.months, link.offset);
      const endYears = unique(
        texts
          .slice(start - 1, end)
          .flatMap((s) =>
            [
              ...s.matchAll(
                /\b(?:expir(?:y date|ing|es)|ending|term end date)\s*(?:on|:)?[,\s]*(?:and including )?[^.;]{0,32}?\b((?:19|20|21)\d\d)\b/gi,
              ),
            ].map((m) => +m[1]),
          ),
      );
      if (endYears.length === 1 && value && +value.slice(0, 4) > endYears[0]) {
        pending.push(link, at);
        notes.push("The calculation falls beyond the stated term. Check the anchor on the original.");
        continue;
      }
      if (!value) {
        pending.push(link, at);
        notes.push("Date arithmetic needs review, including month-end conventions.");
        continue;
      }
      add({
        ...link,
        value,
        method: "derived",
        anchor: { ...at, value: base },
        alias: alias || undefined,
        photograph,
      });
    }
  }
  if (!items.length && !links.length) {
    const hint = pool.hits[semantic?.inspect - 1];
    const labelled = pool.pages.filter((h) =>
      /\bbreak dates?\s*[:\-]?\s*(?:\d|[A-Z][^.;]{0,20}\d{4})/i.test(h.quote),
    );
    const preferred = [...labelled, ...terms.dateReview, hint, targeted, ...pool.pages.slice(0, 6)].filter(
      Boolean,
    );
    const proof = preferred.find(
      (x) =>
        option.test(x.quote) &&
        (!risk.test(x.quote) || labelled.includes(x)) &&
        !/prior to the break date|before the break date/i.test(x.quote.slice(0, 54)) &&
        (/\b(?:19|20|21)\d\d\b/.test(x.quote) ||
          hint?.page === x.page ||
          /\b(?:determine|terminate) (?:the|this) lease on\b/i.test(x.quote)),
    );
    if (
      proof &&
      semantic &&
      !["rolling", "trigger"].includes(semantic.kind) &&
      !threshold.test(proof.quote) &&
      !trigger.test(proof.quote)
    ) {
      const vs = await visual(proof, "exit");
      for (const v of vs) add({ ...proof, value: v, method: "image", photograph: true });
      if (!vs.length) pending.push(proof);
    }
  }
  if (items.some((x) => x.photograph))
    notes.push(
      "Image reading · check the handwriting and any cancellations on the original. No exact text match is implied.",
    );
  if (items.some((x) => x.method === "derived"))
    notes.push(
      "Calculated from two pieces of evidence. Verify the reference date and anniversary convention.",
    );
  if (items.some((x) => x.cutoff))
    notes.push("A service boundary appears in the document. Check time of day and the delivery clause.");
  if (!items.length)
    notes.push("No fixed departure date was verified. Record an assumption only after reviewing the source.");
  return status(
    items.length
      ? items.some((x) => x.method === "derived")
        ? "relative"
        : "fixed"
      : links.length
        ? "relative"
        : "ambiguous",
  );
}
export async function analyseScope(doc, section, ask, progress = () => {}, signal, bridge) {
  const texts = doc.pageTexts,
    { start, end } = section;
  const initial = extractCandidates(texts, start, end);
  if (initial.blocking && !initial.flags.some((f) => f.startsWith("No supported ordinary")))
    return { hold: "On hold · " + initial.flags.join(" ") };
  const pool = retrieve(texts, start, end);
  let semantic = null,
    failed = false;
  const api = bridge ? pageReading(doc, bridge.token, signal) : null;
  if (api && pool.hits.length) {
    try {
      progress("Independent search across the lease · checking dates and grants…");
      semantic = await api.scan(pool.hits);
    } catch (e) {
      if (signal?.aborted) throw e;
      failed = true;
    }
  }
  let selection = broaden(initial, pool, semantic);
  const boundary = exactService(texts, start, end);
  if (
    !selection.items.some((x) => x.field === "right") &&
    boundary.length === 1 &&
    initial.flags.some((x) => x.startsWith("No supported ordinary"))
  ) {
    const h = boundary[0];
    selection = {
      items: [{ ...h, id: 1, field: "right", role: "tenant", value: "tenant", context: h.quote }],
      blocking: false,
      proposed: true,
      flags: ["Check the express notice boundary on the original."],
    };
  }
  if (selection.blocking || !selection.items.length)
    return {
      hold:
        "On hold · " +
        (semantic ? "Independent read found no verified grant. " : "") +
        selection.flags.join(" "),
      failed,
    };
  const r = await readInstrument(doc, section, selection, ask, progress, signal);
  r.broader = !!selection.proposed;
  const terms = extractTerms(texts, start, end);
  r.calendar = await resolveDates(
    doc,
    section,
    r,
    terms,
    pool,
    semantic,
    bridge?.vision ? api.image : null,
    progress,
  );
  if (failed) r.calendar.notes.push("Independent pass unavailable. Review retrieval coverage.");
  if (r.broader)
    r.calendar.notes.push(
      "Grant retrieved outside the original candidate list. Verify obligations manually.",
    );
  r.calendar.failed = failed;
  return { result: r };
}
