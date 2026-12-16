import { validDate, shift, priceOK, timeline } from "./schedule.js";
import { extractTerms } from "./terms.js";
const el = (id) => document.getElementById(id);
const money = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const captions = {
  scope: "Tenant option, dates & document scope",
  rent: "Rent and sums due",
  vacant: "Vacant possession / handback",
  subleases: "End subleases",
  fee: "Payment terms & timing",
  compliance: "Covenants and other compliance",
  other: "Additional express conditions",
  remainder: "Remaining conditions, amendments & waivers",
};
function item(tag, label, cls = "") {
  const n = document.createElement(tag);
  n.textContent = label;
  n.className = cls;
  return n;
}
function reference(hit, jump) {
  const b = item("button", "p. " + hit.page + " ↗", "ref4");
  b.type = "button";
  b.title = hit.quote;
  b.onclick = () => jump(hit);
  return b;
}
export function reviewTerms(doc, model, section, jump) {
  const t = extractTerms(doc.pageTexts, section.start, section.end);
  const valid = (h) =>
    h.page >= section.start &&
    h.page <= section.end &&
    h.quote?.trim() &&
    doc.pageTexts[h.page - 1]?.slice(h.start, h.end) === h.quote;
  for (const field of ["dates", "dateReview", "conditions", "service", "feeEvidence"])
    t[field] = t[field].filter(valid);
  const v = model.values;
  const pay = model.hits.payment.find(
    (x) => x.value === v.payment && (model.kind !== "live" || (x.chosen && valid(x))),
  );
  const allowed = ["tenant", "both"].includes(v.right);
  const parsedDates = allowed ? [...new Set(t.dates.map((x) => x.value).filter(validDate))].sort() : [];
  const cal = model.calendar;
  const timeBox = el("chronology");
  timeBox.replaceChildren();
  const candidates = (cal?.items || []).filter(
    (h) => valid(h) && validDate(h.value) && (!h.anchor || valid(h.anchor)),
  );
  const dates = !allowed
    ? []
    : cal
      ? [...new Set(candidates.map((h) => h.value))].sort()
      : t.rolling
        ? []
        : parsedDates;
  if (cal) {
    const title = {
      fixed: "Fixed date candidates",
      relative: "Anniversary calculation",
      rolling: "Rolling option",
      trigger: "Notice trigger",
      ambiguous: "Exit date unresolved",
      none: "No verified tenant date",
    };
    const label = { term: "Term starts", lease: "Lease dated", rent: "Rent begins" };
    timeBox.append(item("b", title[cal.kind] || "Check dates"));
    for (const h of candidates) {
      const line = item("div", "", "path5");
      if (h.anchor) {
        line.append(
          item("span", label[h.basis] + "  " + h.anchor.value),
          reference(h.anchor, jump),
          item("span", "+" + h.months + " months" + (h.offset ? " − 1 day" : "")),
          reference(h, jump),
          item("b", "→ " + h.value),
        );
      } else {
        line.append(
          item("b", h.value),
          item("span", h.photograph ? "Image reading · verify" : "Text evidence"),
          reference(h, jump),
        );
      }
      if (h.cutoff) line.append(item("span", "Serve " + (h.strict ? "before " : "by ") + h.cutoff));
      timeBox.append(line);
    }
    for (const n of new Set(cal.notes)) timeBox.append(item("small", n));
    for (const h of cal.pending.filter(valid).slice(0, 4)) timeBox.append(reference(h, jump));
    if (cal.ranked.length) {
      const details = item("details", "");
      details.append(item("summary", "UK clause search · highest ranked pages"));
      for (const page of cal.ranked) {
        const b = item("button", "p. " + page + " ↗", "ref4");
        b.type = "button";
        b.onclick = () => jump({ page, start: 0, end: Math.min(doc.pageTexts[page - 1].length, 95) });
        details.append(b);
      }
      timeBox.append(details);
    }
  }
  const fixed =
    allowed &&
    pay &&
    !model.ocr &&
    priceOK(v.payment) &&
    v.payment > 0 &&
    t.feeKind === "unknown" &&
    !model.other
      ? v.payment
      : null;
  const explicitZero =
    allowed &&
    !model.ocr &&
    !model.other &&
    t.feeKind === "explicit_zero" &&
    t.feeEvidence.length > 0 &&
    (v.payment == null || v.payment === 0);
  const conditions = { scope: [], remainder: [] };
  for (const h of t.conditions) (conditions[h.key] ??= []).push(h);
  const box = el("termEvidence");
  box.replaceChildren();
  const chips = [
    [t.rolling ? "Rolling right" : "Break options", cal && !t.rolling ? [] : t.dates, (x) => x.value],
    ["Date review", t.dateReview, () => "Inspect wording"],
    ["Conditions", t.conditions, (x) => captions[x.key]],
    ["Service", t.service, () => "Review wording"],
    ["Payment basis", t.feeEvidence, () => t.feeKind.replace("_", " ")],
  ];
  for (const [label, hits, caption] of chips) {
    if (!hits.length) continue;
    const row = item("div", "");
    row.append(item("b", label));
    for (const h of hits.slice(0, 12)) {
      const b = reference(h, jump);
      b.prepend(caption(h) + " · ");
      row.append(b);
    }
    box.append(row);
  }
  if (t.flags.length) box.append(item("small", t.flags.join(" ")));
  const facts = {
    candidates,
    rolling: cal ? cal.kind === "rolling" : !!t.rolling,
    threshold: cal ? (cal.threshold ?? null) : t.rolling && parsedDates.length === 1 ? parsedDates[0] : null,
    holder: v.right || "unresolved",
    months: v.notice ?? null,
    dates,
    fixed,
    explicitZero,
    conditions,
    feeKind: t.feeKind,
    service: t.service,
    ocr: !!model.ocr,
  };
  el("scenarioHint").textContent =
    (model.ocr ? "OCR · verify the original. " : "") +
    (fixed != null
      ? "Candidate fee " + money(fixed) + ". "
      : explicitZero
        ? "Explicit zero wording needs review. "
        : "No single verified fee. Test a range or calculate the maximum affordable fee. ") +
    "The next screen checks notice, conditions and the time left to recover moving costs.";
  el("applyResult").textContent = "Plan the exit →";
  return facts;
}
function numeric(id) {
  const n = el(id);
  return n.value === "" || !n.validity.valid ? null : Number(n.value);
}
function option(input, label, value) {
  input.add(new Option(label, value));
}
export function openExit(facts, change, jump) {
  const card = el("exitPlan");
  card.hidden = false;
  const f = el("termsForm");
  f.reset();
  const opts = el("pickDate");
  opts.replaceChildren();
  const requirePick = facts.candidates.some((x) => x.photograph || x.method === "derived");
  const defaultDate = requirePick
    ? ""
    : facts.dates.find((d) => d >= today() && (!facts.months || shift(d, -facts.months) >= today())) ||
      facts.dates.find((d) => d >= today()) ||
      facts.dates.at(-1) ||
      "";
  if (requirePick) option(opts, "Check evidence, then choose…", "");
  for (const d of facts.dates) option(opts, d, d);
  option(opts, "Enter reviewed date", "manual");
  opts.value = requirePick ? "" : defaultDate || "manual";
  el("asOf").value = today();
  el("effective").value = today();
  el("exitDate").value = defaultDate;
  el("months").value = facts.months ?? "";
  el("origin4").textContent =
    (facts.ocr ? "OCR · " : "") +
    (facts.holder === "tenant"
      ? "Tenant option"
      : facts.holder === "both"
        ? "Shared option"
        : "Tenant option unresolved") +
    (facts.rolling
      ? " · Rolling right. Review the threshold" +
        (facts.threshold ? " of " + facts.threshold : "") +
        " and enter a supported date."
      : " · " + facts.dates.length + " candidate date" + (facts.dates.length === 1 ? "" : "s"));
  const service = el("service4");
  service.replaceChildren();
  for (const h of facts.service.slice(0, 3)) service.append(reference(h, jump));
  const choices = el("conditionList");
  choices.replaceChildren();
  const keys = [
    "scope",
    ...Object.keys(facts.conditions).filter((k) => k !== "scope" && k !== "remainder"),
    "remainder",
  ];
  for (const key of keys) {
    const row = item("div", "", "review4");
    const title = item("span", captions[key] || key);
    row.append(title);
    for (const h of facts.conditions[key].slice(0, 2)) title.append(reference(h, jump));
    const pick = item("select", "");
    pick.id = "check-" + key;
    pick.setAttribute("aria-label", captions[key] || key);
    for (const [v, l] of [
      ["review", "Review"],
      ["yes", "Assume met"],
      ["no", "Not met"],
    ])
      option(pick, l, v);
    row.append(pick);
    choices.append(row);
  }
  const basis = el("feeBasis");
  basis.replaceChildren();
  if (facts.fixed != null) option(basis, "PDF candidate · " + money(facts.fixed), "fixed");
  if (facts.explicitZero) option(basis, "Explicit no-fee clause · verify", "zero");
  option(basis, "Unknown · show break-even", "unknown");
  option(basis, "Test a range", "range");
  option(basis, "Months of rent", "formula");
  option(basis, "Reviewed amount, including £0", "estimate");
  if (facts.dates.length !== 1) basis.value = "unknown";
  el("fee4").textContent =
    facts.fixed != null
      ? "The quoted amount is a scenario input. Check VAT and payment timing."
      : facts.explicitZero
        ? "Confirm the clause applies to this date."
        : facts.feeKind === "formula"
          ? "Formula wording found. Supply the reviewed rent and multiplier."
          : facts.feeKind === "conflict"
            ? "Conflicting terms. Resolve manually."
            : "Missing or unclear. Never default to £0.";
  function update() {
    const own = opts.value === "manual";
    el("exitDate").parentElement.hidden = !own;
    const kind = basis.value;
    for (const group of f.querySelectorAll("[data-basis]")) group.hidden = group.dataset.basis !== kind;
    const check = Object.fromEntries(keys.map((k) => [k, el("check-" + k).value]));
    const exit = own ? el("exitDate").value : opts.value;
    const candidate = !own && facts.candidates.find((x) => x.value === exit);
    el("months").disabled = !!candidate?.cutoff;
    const months = candidate?.cutoff ? null : numeric("months");
    const p = {
      asOf: el("asOf").value,
      exit,
      months,
      service: el("effective").value,
      delivery: el("delivery").value,
      conditions: check,
      holder: facts.holder,
      manual: own || requirePick || !!candidate?.cutoff || months !== facts.months,
      serviceBoundary: candidate?.cutoff || null,
      strictlyBefore: !!candidate?.strict,
      dateSource: candidate?.method || "manual",
      kind,
      explicitZero: facts.explicitZero,
      fixed: facts.fixed,
      low: kind === "range" ? numeric("feeLow") : null,
      high: kind === "range" ? numeric("feeHigh") : null,
      annualRent: kind === "formula" ? numeric("annualRent") : null,
      factor: kind === "formula" ? numeric("factor") : null,
      estimate: kind === "estimate" ? numeric("estimate") : null,
      note: el("reason4").value.trim(),
      rolling: facts.rolling,
      threshold: facts.threshold,
      pdf_dates: facts.dates,
      pdf_notice: facts.months,
      pdf_fee_basis: facts.feeKind,
      ocr: facts.ocr,
      pages_by_condition: Object.fromEntries(keys.map((k) => [k, facts.conditions[k].map((h) => h.page)])),
      service_pages: facts.service.map((h) => h.page),
    };
    el("noteLabel").firstChild.textContent =
      p.manual || p.delivery === "served" || ["range", "estimate", "formula"].includes(kind)
        ? "Assumption source · required"
        : "Scenario note";
    change(p);
  }
  f.onsubmit = (e) => e.preventDefault();
  f.oninput = (e) => {
    const key = e.target.id;
    if (["pickDate", "exitDate", "asOf", "feeBasis"].includes(key)) {
      for (const id of ["annualRent", "factor", "estimate", "feeLow", "feeHigh", "reason4"])
        el(id).value = "";
      if (key !== "feeBasis" && !["fixed", "zero"].includes(basis.value)) basis.value = "unknown";
      if (key === "pickDate" || key === "exitDate") {
        if (facts.dates.length !== 1 || opts.value === "manual") basis.value = "unknown";
      }
    }
    if (
      ["effective", "delivery", "feeBasis", "annualRent", "factor", "estimate", "feeLow", "feeHigh"].includes(
        key,
      )
    ) {
      (el("check-fee") || el("check-remainder")).value = "review";
    }
    if (["pickDate", "exitDate", "months", "asOf"].includes(key)) {
      for (const key of keys) el("check-" + key).value = "review";
      el("delivery").value = "review";
      if (e.target.id === "asOf") el("effective").value = el("asOf").value;
      if (e.target.id === "pickDate" && opts.value !== "manual") el("exitDate").value = opts.value;
    }

    update();
  };
  el("clearChecks").onclick = () => {
    for (const key of keys) el("check-" + key).value = "review";
    el("delivery").value = "review";
    update();
  };
  update();
}
export function renderExit(report, row, years) {
  const c = report.timeline,
    p = report.assumptions;
  if (!c) return;
  for (const [id, v] of Object.entries({
    cutoff: (c.strict ? "Before " : "") + (c.deadline || "Review"),
    effective4: c.service || "Review",
    exit4: c.exit || "Review",
    end4: c.end || "Review",
  }))
    el(id).textContent = v;
  el("late4").textContent =
    !c.deadline || !validDate(c.service)
      ? "Confirm dates"
      : c.service > c.deadline || (c.strict && c.service === c.deadline)
        ? "Late notice"
        : c.service < p.asOf
          ? "Check prior service"
          : "Within lead time";
  const status = el("status4");
  status.textContent = c.eligible ? "Hypothetical exit" : c.gatesPassed ? "Price unresolved" : "Exit on hold";
  status.classList.toggle("good4", c.eligible);
  const blocks = el("blocks4");
  blocks.textContent =
    c.blocks.map((s) => s.replace(/ · (\w+)$/, (_, k) => " · " + (captions[k] || k))).join("   /   ") ||
    "All lease checks assumed met for comparison. Site limits still apply.";
  const other = el("other4");
  other.replaceChildren();
  if (p.pdf_dates.length > 1)
    for (const date of p.pdf_dates) {
      const alt = timeline(
        { ...p, exit: date, serviceBoundary: date === p.exit ? p.serviceBoundary : null },
        years,
      );
      other.append(
        item(
          "span",
          date +
            " · " +
            (!alt.inWindow
              ? "outside horizon"
              : !alt.deadline
                ? "check notice"
                : alt.deadline < p.service
                  ? "late"
                  : "check conditions"),
        ),
      );
    }
  const ceiling = row.ceiling_gbp;
  el("days4").textContent = c.remaining + " / " + (c.span ?? "—") + " days";
  el("headroom4").textContent =
    row.capacity_a === 350
      ? "Staying"
      : row.breaches.length
        ? "Site limit"
        : ceiling == null
          ? "Outside horizon"
          : ceiling < 0
            ? "Loss at £0"
            : money(ceiling);
  const q = el("range4");
  q.textContent = "";
  const r = row.saving_range;
  if (row.breaches.length) q.textContent = "Capacity exceeded at " + row.breaches.join(", ") + ".";
  else if (r)
    q.textContent =
      "Conditional savings from " +
      money(r[0]) +
      " to " +
      money(r[1]) +
      ". " +
      (r[0] > 0
        ? "Positive across the interval."
        : r[1] < 0
          ? "Staying costs less across the interval."
          : "The interval touches or crosses cost parity.");
  else if (ceiling != null)
    q.textContent =
      ceiling < 0
        ? "Even a free exit costs " + money(-ceiling) + " more than staying."
        : c.price == null
          ? "Use the ceiling to screen a quote. No price or Pareto admission assumed."
          : "If all checks pass, " + money(row.saving_gbp) + " versus staying.";
  else
    q.textContent =
      row.capacity_a === 350
        ? "Select a moving layout to inspect the fee."
        : "Choose a date inside the planning horizon.";
}
