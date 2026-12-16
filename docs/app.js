import { reviewTerms, openExit, renderExit } from "./exit.js";
import { availability, WEIGHTS, importWeights, runQwen, release, switchModel } from "./inference.js";
import { analyseScope } from "./chronology.js";
import { extractCandidates } from "./clauses.js";
import { evaluate } from "./solve.js";
import { campus } from "./campus.js";
let exitPlan = null,
  review = null,
  hasExpert = false,
  hasVision = false;
const el = (id) => document.getElementById(id);
const text = (id, value) => (el(id).textContent = value);
const money = (x, d = 2) =>
  x === null
    ? "Unknown"
    : new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "GBP",
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      })
        .format(x)
        .replace("-", "−");
const num = (x) => x.toLocaleString("en-GB");
const sample =
  "https://ir.smartkem.com/sec-filings/all-sec-filings/content/0001558370-25-011221/0001558370-25-011221.pdf";
const adc =
  "https://app.quotemedia.com/data/downloadFiling?webmasterId=101533&ref=115732338&type=PDF&symbol=ADCT&companyName=ADC+Therapeutics+SA&formType=20-F&dateFiled=2021-03-18";
const base = () => ({
  example: "smartkem",
  a: 235,
  b: 168,
  c: 89,
  years: 3,
  seats: 270,
  fee: 105188.5,
  sim: true,
  note: "Worked example. Assume timely service and satisfaction of all conditions.",
});
let state = base(),
  plot = false,
  source = null,
  file = null,
  localToken = null,
  model = null,
  epoch = 0,
  job = 0,
  range = null;
let results,
  fictional = false;
function navigate() {
  const dest = location.hash.slice(1),
    page = ["research", "lease", "brief"].includes(dest) ? dest : "lease";
  for (const view of document.querySelectorAll(".view")) view.hidden = view.id !== page;
  for (const link of document.querySelectorAll("nav a"))
    link.hash === "#" + page
      ? link.setAttribute("aria-current", "page")
      : link.removeAttribute("aria-current");
  if (page === "research" && !el(page).childElementCount) {
    import("./research.js")
      .then((m) => m.renderResearch(el(page)))
      .catch(() => text(page, "Model reports are in the research directory on GitHub."));
  }
  if (page === "lease" && !source && state.example === "adc")
    el("sensitivity").scrollIntoView({ block: "center" });
  else window.scrollTo(0, 0);
}
window.addEventListener("hashchange", navigate);
function go(id) {
  location.hash = id;
  navigate();
}
const labels = { hold: "On hold", over_limit: "Over limit", dominated: "Dominated", frontier: "Frontier" };
const statuses = (r) => '<span class="badge ' + r.status + '">' + labels[r.status] + "</span>";
const signed = (x) => (x > 0 ? "+" : "") + x;
const tone = (x) => (x === null ? "" : x < 0 ? "negative" : x > 0 ? "positive" : "");
function refresh() {
  const { a, b, c, years, seats, fee, sim, note } = state;
  let live = exitPlan ? false : sim && fee !== null;
  results = evaluate(
    {
      peak_a: a,
      peak_b: b,
      peak_c: c,
      break_payment_gbp: fee,
      horizon_years: years,
      lease_ok: sim,
    },
    exitPlan,
  );
  if (exitPlan) live = results.timeline.eligible;
  const { rows, frontier } = results;
  const row = rows.find((r) => r.capacity_a === seats);
  const peaks = { A: a, B: b, C: c },
    desks = { A: seats, B: 200, C: 100 };
  el("map").innerHTML = campus(peaks, desks);
  el("headline").innerHTML =
    seats === 350
      ? "Should we keep<br><em>350 desks?</em>"
      : "Can we release<br><em>" + (350 - seats) + " desks?</em>";
  const limit = row.limit_a;
  renderExit(results, row, years);
  const costLimit = exitPlan
    ? row.breaches.length || row.ceiling_gbp == null
      ? ""
      : row.ceiling_gbp < 0
        ? "Moving costs exceed the operating benefit even with no fee."
        : "Break-even fee · " + money(row.ceiling_gbp)
    : source
      ? ""
      : ceilingText(row, rows, years);
  const over = row.breaches.length
    ? "Site " + row.breaches.join(" and ") + " above the 90% planning limit. "
    : "";
  let msg;
  if (!row.feasible)
    msg =
      over +
      (row.status === "hold"
        ? "Moves are on hold. " +
          (exitPlan
            ? results.timeline.blocks[0] + "."
            : fee === null
              ? "The one-off fee is unknown."
              : "Review notice and exit conditions first.")
        : "Test a different layout or reduce peak demand.");
  else if (seats === 350)
    msg =
      "Staying keeps " +
      row.margin +
      " places below the planning limit at A. No move cost or break payment applies.";
  else if (row.status === "dominated")
    msg =
      "Within the limit, but " +
      row.dominated_by.join(" and ") +
      " desks perform at least as well on every objective and better on one or more.";
  else
    msg =
      "At " +
      a +
      " people, " +
      seats +
      " desks leave " +
      row.margin +
      " spare below the 90% limit. " +
      (row.saving_gbp >= 0 ? "Modelled saving of " : "Extra cost of ") +
      money(Math.abs(row.saving_gbp)) +
      " over " +
      years +
      " year" +
      (years > 1 ? "s" : "") +
      ".";
  if (source && !exitPlan && seats !== 350)
    msg = over + "No exit scenario linked. Open Lease evidence and choose Plan the exit after analysis.";
  text("verdict", msg);
  text(
    "studyMode",
    source ? (exitPlan ? "Dated scenario" : "No exit linked") : "Cost illustration · immediate move",
  );
  document.querySelectorAll("[data-a]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.a === a));
  document
    .querySelectorAll("[data-y]")
    .forEach((b) => b.setAttribute("aria-pressed", +b.dataset.y === years));
  text("gate", live ? "Hypothetical ↗" : "On hold ↗");
  el("gate").classList.toggle("hold", !live);
  text(
    "customNote",
    source && range[0] === 0
      ? "Choose a valid PDF range on Lease evidence. Previous assumptions cleared."
      : source
        ? (fictional ? "Fictional sample · pp. " : "Private PDF · pp. ") +
          range.join("–") +
          " · " +
          (exitPlan
            ? (live ? "Hypothetical only. " : "On hold. ") +
              results.timeline.remaining +
              " days after exit. " +
              note
            : "Open the exit review to test dates, terms and pricing.")
        : state.example === "adc"
          ? "ADC historical fee · £300,000 excl. VAT · Hypothetical exit only."
          : state.example === "manual" || fee !== 105188.5
            ? "Edited fee · " + (fee === null ? "Unknown" : money(fee)) + " · " + note
            : "",
  );
  document.querySelector(".quiet").firstChild.nodeValue = source ? "Review source " : "Trace the fee ";
  text(
    "explain",
    frontier.length + " of 5 layouts on the Pareto frontier · " + years + "-year comparison against staying",
  );
  el("list").hidden = plot;
  el("chart").hidden = !plot;
  el("tableToggle").setAttribute("aria-pressed", !plot);
  el("plotToggle").setAttribute("aria-pressed", plot);
  const showLimits = exitPlan && results.timeline.price === null;
  const displayQuote = (r) =>
    r.breaches.length || r.ceiling_gbp == null
      ? "—"
      : r.saving_range
        ? r.saving_range.map((v) => money(v)).join(" to ")
        : r.ceiling_gbp < 0
          ? "Loss at £0"
          : money(r.ceiling_gbp);
  const sorted = [...rows].sort((l, r) => l.capacity_a - r.capacity_a);
  el("list").innerHTML =
    "<table><thead><tr><th>Desks at A</th><th>" +
    (showLimits ? (results.timeline.low === null ? "Fee ceiling" : "Saving range") : "Saving vs stay") +
    "</th><th>kWh / yr</th><th>Spare at A</th><th>Screen</th></tr></thead><tbody>" +
    sorted
      .map(
        (r) =>
          '<tr data-seats="' +
          r.capacity_a +
          '" class="' +
          (r === row ? "selected" : "") +
          '"><td><button aria-pressed="' +
          (r === row) +
          '">' +
          r.capacity_a +
          (r.capacity_a === 350 ? " · Stay" : "") +
          '</button></td><td class="' +
          tone(r.saving_gbp) +
          '">' +
          (r.capacity_a === 350
            ? "Baseline"
            : showLimits
              ? displayQuote(r)
              : r.saving_gbp === null
                ? "—"
                : money(r.saving_gbp)) +
          "</td><td>" +
          num(r.annual_electricity_kwh) +
          '</td><td class="' +
          tone(r.margin) +
          '">' +
          signed(r.margin) +
          "</td><td>" +
          statuses(r) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>";
  if (plot) drawPlot(sorted, seats);
  text(
    "key",
    showLimits
      ? "Values are conditional on all checks passing. A ceiling is the largest fee that would break even. A fee range never qualifies a move for the frontier."
      : "Select a layout to inspect it. Lower cost and electricity use are better, as is more spare capacity. Only feasible options can enter the frontier. Amounts for excluded options are illustrative.",
  );
  const saving = row.saving_gbp;
  const sub =
    seats === 350
      ? "Cost of staying"
      : saving === null
        ? exitPlan && !results.timeline.inWindow
          ? "No exit in horizon"
          : "Unknown payment"
        : (saving < 0 ? "Additional cost" : "Net saving") + " versus staying";
  el("summary").innerHTML =
    '<div class="eyebrow">Site A &nbsp; / &nbsp; ' +
    seats +
    ' desks</div><div class="money ' +
    (saving < 0 ? "negative" : "") +
    '">' +
    (saving === null ? "On hold" : money(seats === 350 ? row.cost_gbp : Math.abs(saving))) +
    "</div><p>" +
    sub +
    " · " +
    years +
    " yr" +
    (years === 1 ? "" : "s") +
    (row.feasible ? "" : " · Excluded") +
    "</p><hr><strong>Peak load by site</strong>" +
    Object.keys(peaks)
      .map(
        (s) =>
          '<div class="site"><b>Site ' +
          s +
          '</b><span class="bar"><i class="' +
          (row.margins[s] < 0 ? "bad" : "") +
          '" style="width:' +
          Math.min(100, (100 * peaks[s]) / desks[s]) +
          '%"></i></span><span>' +
          peaks[s] +
          " / " +
          desks[s] +
          "</span></div>",
      )
      .join("") +
    "<p>Marker at 90% of desks. Site A needs at least " +
    results.min_desks_a +
    " desks for this peak.</p><hr><p>" +
    (row.pareto
      ? "Frontier member. No eligible alternative improves one objective without worsening another."
      : row.reason + ".") +
    "</p>";
  const yearly = row.annual_non_electric_gbp + row.annual_electricity_kwh * 0.25;
  el("arithmetic").innerHTML =
    "<p>At 11:35 UTC, the first extract showed 231 people at A at 11:00. A correction received at 11:41 replaced that count with 235. The other simultaneous readings were 168 and 89. The 244 preset is a stress test. You can change all three counts in Edit assumptions.</p><p>Each site must stay at or below 90% of desks, rounded down. This is a synthetic operating buffer. The sites cannot share capacity. A 260-desk office allows 234 people, so the correction can reverse a decision.</p><p><b>" +
    seats +
    " desks</b> · " +
    money(row.annual_non_electric_gbp, 0) +
    " per year plus " +
    num(row.annual_electricity_kwh) +
    " kWh at £0.25 per kWh gives " +
    money(yearly, 0) +
    " per year. Over " +
    years +
    " years add " +
    money(row.one_off_gbp, 0) +
    " to move and " +
    (seats === 350 ? "no fee" : fee === null ? "an unknown fee" : money(fee) + " as a break payment") +
    ". Modelled cost at A is " +
    money(row.cost_gbp) +
    '. Site B and C costs are held constant. Totals are undiscounted and exclude VAT and unspecified exit costs.</p><p>All layouts and workplace counts are synthetic. The worked case uses an illustrative fee from a separate public filing. No actual saving or legal entitlement is established.</p><p id="auditLine"></p>';
  if (exitPlan) {
    const terms = el("arithmetic").querySelectorAll("p");
    terms[2].textContent =
      "The existing office runs until the proposed exit. The comparison prorates the annual operating difference over " +
      results.timeline.remaining +
      " of " +
      (results.timeline.span ?? "—") +
      " calendar days, then deducts the moving cost and the fee once. Hold rows are conditional only. Electricity and headroom in the table describe the post-move layout. B and C retain their costs and individual capacity limits. Excludes VAT and unpriced conditions.";
  }
  if (row.capacity_a !== 350 && costLimit) {
    el("summary").append(node("p", costLimit, "ceiling"));
  }
  text(
    "auditLine",
    (live ? "Hypothetical · " : "Review required · ") +
      (source
        ? (fictional ? "Fictional source " : "Private source ") +
          source.hash.slice(0, 12) +
          " · pp. " +
          range.join("–")
        : state.example === "adc"
          ? "ADC historical fee, p. 488"
          : state.example === "manual"
            ? "Manual amount"
            : "SmartKem public example") +
      " · " +
      note,
  );
}
// Cost parity is meaningful even if no break fee can be priced.
// Never pass the derived ceiling back to the planner as an observed fee.
function ceilingText(row, rows, years) {
  if (row.capacity_a === 350) return "";
  if (row.breaches.length)
    return "Review capacity at " + row.breaches.join(", ") + " before comparing any fee.";
  const stay = rows.find((x) => x.capacity_a === 350);
  const annual = (r) => r.annual_non_electric_gbp * 100 + r.annual_electricity_kwh * 25;
  const parity = ((annual(stay) - annual(row)) * years - 100 * row.one_off_gbp) / 100;
  const window = years + " year" + (years === 1 ? "" : "s");
  return parity >= 0
    ? "Break-even fee at " +
        row.capacity_a +
        " desks over " +
        window +
        " · " +
        money(parity, 0) +
        ". Paying more makes staying cheaper."
    : "At " +
        row.capacity_a +
        " desks even a zero fee would cost " +
        money(-parity, 0) +
        " more than staying over " +
        window +
        ".";
}
function drawPlot(rows, selected) {
  const priced = rows.filter((r) => r.cost_gbp !== null);
  const high = Math.max(...priced.map((r) => r.cost_gbp)),
    low = Math.min(...priced.map((r) => r.cost_gbp)),
    span = Math.max(high - low, 1000);
  let svg =
    '<svg viewBox="0 0 620 285" role="img" aria-label="Total cost versus annual electricity, with capacity labels">';
  for (let i = 0; i < 4; i++) {
    let y = 40 + i * 58;
    svg +=
      '<path d="M75 ' +
      y +
      'H575" stroke="#dbe5d9"/><text x="62" y="' +
      (y + 4) +
      '" text-anchor="end" font-size="12" fill="#617169">' +
      (500 - 50 * i) +
      "k</text>";
  }
  svg += '<text x="25" y="15" font-size="12">kWh / year</text>';
  for (let i = 0; i <= 4; i++) {
    let x = 95 + i * 111;
    svg +=
      '<text x="' +
      x +
      '" y="246" text-anchor="middle" font-size="12">£' +
      ((low + (i * span) / 4) / 1e6).toFixed(3) +
      "m</text>";
  }
  svg += '<text x="310" y="274" font-size="13" text-anchor="middle">Total cost at Site A</text>';
  for (const r of priced) {
    const x = 95 + (444 * (r.cost_gbp - low)) / span,
      y = 40 + (500000 - r.annual_electricity_kwh) * 0.00116;
    svg +=
      '<g data-seats="' +
      r.capacity_a +
      '"><circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="' +
      (r.capacity_a === selected ? 11 : 7) +
      '" fill="' +
      (r.pareto ? "#2f7756" : r.feasible ? "#9bada1" : "#db8957") +
      '" stroke="#143c30" stroke-width="' +
      (r.capacity_a === selected ? 2 : 0) +
      '"/><text x="' +
      (x + 15) +
      '" y="' +
      (y + 5) +
      '" font-size="14">' +
      r.capacity_a +
      "</text></g>";
  }
  el("chart").innerHTML =
    svg +
    "</svg><div>" +
    rows
      .map(
        (r) =>
          '<button data-seats="' +
          r.capacity_a +
          '" aria-pressed="' +
          (r.capacity_a === selected) +
          '">' +
          r.capacity_a +
          " · " +
          signed(r.margin) +
          "</button>",
      )
      .join("") +
    '</div><div class="key">Desks · spare at A. Green is the frontier, grey is dominated and orange is excluded. Unpriced options are omitted.</div>';
}
function edit() {
  if (source && !rangeFromForm()) {
    go("lease");
    return;
  }
  if (source && work) {
    go("lease");
    return;
  }
  el("simpleFields").hidden = !!source;
  const f = el("editForm").elements;
  for (const k of ["a", "b", "c", "note", "fee"]) f[k].value = state[k] ?? "";
  f.sim.checked = state.sim;
  f.note.required = !source && state.sim;
  f.sim.onchange = () => {
    f.note.required = f.sim.checked;
    f.note.setCustomValidity("");
  };
  f.note.oninput = () => f.note.setCustomValidity("");
  text(
    "binding",
    source
      ? (fictional ? "Fictional sample · " : "Private PDF · ") +
          source.hash.slice(0, 12) +
          " · pp. " +
          range.join("–") +
          " · use only as a hypothetical mapping to A."
      : "Synthetic peak counts across three sites. Site A is the only location that can change size.",
  );
  text(
    "feeNote",
    source
      ? model?.values?.payment !== undefined && !model.ocr
        ? "Review candidate " +
          money(model.values.payment) +
          ". Check the page and type a reviewed scenario value."
        : "A different PDF does not inherit the worked example fee."
      : state.example === "adc"
        ? "ADC historical fee of £300,000 excluding VAT. Review page 488."
        : "The worked example uses £105,188.50 excluding VAT. Review the source on the Lease evidence tab.",
  );
  el("copyFee").hidden = model?.values?.payment === undefined || !!model?.ocr;
  el("copyFee").onclick = () => {
    f.fee.value = model.values.payment;
    f.fee.focus();
  };
  el("editor").showModal();
}
el("adjust").onclick = edit;
el("gate").onclick = () => {
  if (!source) return edit();
  if (exitPlan) return el("exitPlan").scrollIntoView();
  if (model) return el("applyResult").click();
  go("lease");
};
el("cancel").onclick = () => el("editor").close();
el("editForm").onsubmit = (e) => {
  e.preventDefault();
  const f = e.target.elements;
  if (!source && f.sim.checked && !f.note.value.trim()) {
    f.note.setCustomValidity("Describe this hypothetical exit.");
    f.note.reportValidity();
    return;
  }
  for (const k of ["a", "b", "c"]) state[k] = +f[k].value;
  if (source) {
    el("editor").close();
    refresh();
    go("brief");
    return;
  }
  const entered = f.fee.value === "" ? null : +f.fee.value;
  if (!source && entered !== state.fee) state.example = "manual";
  state.fee = entered;
  state.sim = f.sim.checked;
  state.note = f.note.value.trim();
  el("editor").close();
  refresh();
  go("brief");
};
el("brief").onclick = (e) => {
  const b = e.target.closest("[data-a],[data-y],[data-seats]");
  if (!b) return;
  const k = b.dataset.a ? "a" : b.dataset.y ? "years" : "seats";
  state[k] = +(b.dataset.a || b.dataset.y || b.dataset.seats);
  refresh();
};
el("tableToggle").onclick = () => {
  plot = false;
  refresh();
};
el("plotToggle").onclick = () => {
  plot = true;
  refresh();
};
el("reset").onclick = () => {
  plot = false;
  if (source) resetInput();
  state = source ? { ...base(), fee: null, sim: false, note: "" } : base();
  refresh();
};
el("print").onclick = () => {
  el("arithmetic").parentElement.open = true;
  window.print();
};
el("download").onclick = () => {
  if (source && !rangeFromForm()) {
    go("lease");
    return;
  }
  const a = document.createElement("a");
  const data = {
    type: "Hypothetical only. No authorisation.",
    source: source
      ? {
          sha256: source.hash,
          pages: range,
          lease: current?.title,
          scope: current?.confidence,
          evidence: model
            ? {
                mode: model.kind,
                schedule: model.calendar
                  ? {
                      kind: model.calendar.kind,
                      items: model.calendar.items.map((x) => ({
                        page: x.page,
                        value: x.value,
                        method: x.method,
                        base: x.anchor?.value,
                        base_page: x.anchor?.page,
                        add_months: x.months,
                        offset_days: x.offset,
                        image: !!x.photograph,
                        service_boundary: x.cutoff,
                        before: !!x.strict,
                      })),
                    }
                  : null,
                model: model.meta?.model,
                digest: model.meta?.digest,
                selected: model.choices,
                check: "Human review required",
                fee_source_page: model.hits.payment?.find(
                  (h) => h.value === model.values.payment && (h.chosen || model.kind !== "live"),
                )?.page,
                fee_matches_candidate: state.fee !== null && state.fee === model.values.payment,
                ocr: model.ocr || false,
              }
            : null,
        }
      : state.example === "adc"
        ? { url: adc, pages: [459, 491] }
        : state.example === "manual"
          ? { manual: true }
          : { url: sample, pages: [27, 80] },
    selected: state.seats,
    scenario_note: state.note,
    ...results,
  };
  a.download = "lease-scenario.json";
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};
el("adcFee").href = adc + "#page=488";
el("adcDate").href = adc + "#page=464";
el("replayBase").onclick = () => {
  state = base();
  refresh();
  go("brief");
};
el("replayD").onclick = () => {
  state = {
    ...base(),
    example: "adc",
    fee: 300000,
    note: "ADC payment only. Historic option assumed exercised for comparison. VAT excluded.",
  };
  refresh();
  go("brief");
};
el("filing").href = sample + "#page=27";
el("facts").innerHTML = [
  [32, "16 April 2027", "Break date in the lease particulars. Check that this is the relevant version."],
  [
    57,
    "Tenant · at least six months",
    "Clause 6.1 ties the option to written notice. The presence of a clause cannot establish that notice was served.",
  ],
  [
    57,
    "£105,188.50 excluding VAT",
    "This saved illustration varies the fee alone. Open a PDF above to test dated exit conditions.",
  ],
  [
    57,
    "Outstanding sums and occupation",
    "Review the conditions and the scope of landlord waiver in 6.2. One model quote failed exact matching. Inspect the adjacent text.",
  ],
  [58, "Service of notices", "Check the original notice provisions and any subsequent documents."],
]
  .map(
    ([page, label, copy]) =>
      '<a href="' +
      sample +
      "#page=" +
      page +
      '" target="_blank" rel="noopener"><b>' +
      label +
      "<small>PDF p. " +
      page +
      " ↗</small></b><p>" +
      copy +
      "</p></a>",
  )
  .join("");
el("exampleHold").onclick = () => {
  state = { ...base(), sim: false, note: "Check service and all conditions first." };
  refresh();
  go("brief");
};
refresh();
navigate();

// A hosted page never sends a document off the device. The MLX bridge is
// enabled only on the exact loopback origin created by serve.py.
if (location.hostname === "127.0.0.1") {
  fetch("/engine.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data?.token) return;
      localToken = data.token;
      hasVision = !!data.vision;
      hasExpert = !!data.models?.includes("expert");
      for (const kind of data.models || [])
        el("engine").add(
          new Option(
            {
              expert: "Mac · Qwen3.6 35B-A3B",
              base: "Mac · Qwen3 4B baseline",
              tuned: "Mac · 4B LoRA experiment",
            }[kind],
            kind,
          ),
        );
      if (data.models?.includes("expert") && !source && !el("engine").dataset.chosen) {
        el("engine").value = "expert";
        engineChange();
      }
      text("mode", "On this Mac · MLX and browser");
      text(
        "modeText",
        "Choose a browser model or MLX. The Mac 35B reader can inspect difficult dates on the original page when vision is installed.",
      );
      if (source) controls();
    })
    .catch(() => {});
}
el("open").onclick = el("choose").onclick = () => {
  go("lease");
  el("upload").click();
};
el("upload").onchange = (e) => {
  const f = e.target.files[0];
  if (f) readFile(f);
  e.target.value = "";
};
for (const kind of ["dragover", "drop", "dragleave"])
  el("drop").addEventListener(kind, (e) => {
    e.preventDefault();
    el("drop").classList.toggle("hover", kind === "dragover");
    if (kind === "drop" && e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
  });

let current = null,
  work = null,
  records = new Map();
const comparisons = new Map();
const fields = {
  right: "Option holder",
  timing: "Break date",
  notice: "Notice period",
  payment: "Break payment",
  conditions: "Conditions",
};
const rangeKey = (s) => s.start + "-" + s.end;
const summaryPages = (s) => (s.start === s.end ? "p. " + s.start : "pp. " + s.start + "–" + s.end);
function node(tag, content, cls = "") {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = content;
  return n;
}
async function engineChange() {
  const kind = el("engine").value;
  if (!["small", "medium"].includes(kind)) {
    text("modelReady", "Local inference · MLX / Metal");
    return;
  }
  await switchModel(kind);
  el("weightsLink").href = WEIGHTS;
  showEngine();
}
el("engine").onchange = () => {
  el("engine").dataset.chosen = "1";
  engineChange();
};
async function localSelect(request, progress, signal) {
  if (!localToken || location.hostname !== "127.0.0.1") throw Error("Mac bridge unavailable");
  progress("Reading the evidence with MLX on this Mac…");
  const res = await fetch("/select", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-LeaseLab": localToken },
    body: JSON.stringify({ rows: request.rows, role: request.role, kind: el("engine").value }),
    signal,
  });
  if (!res.ok)
    throw Error("Local model unavailable or invalid response. Review the source or choose a browser model.");
  return res.json();
}
async function showEngine() {
  if (!["small", "medium"].includes(el("engine").value)) {
    text("modelReady", "Local inference · MLX / Metal");
    return;
  }
  const status = await availability();
  text(
    "modelReady",
    {
      new: "Download on first live run",
      ready: "Model ready · on this device",
      cached: "Weights cached on this device",
      memory: "Verified weights in this tab",
    }[status],
  );
}
showEngine();
el("weightsLink").href = WEIGHTS;
el("weightsFile").onchange = async (e) => {
  const weights = e.target.files?.[0],
    id = epoch;
  if (!weights) return;
  e.target.value = "";
  text("issue", "Checking model file…");
  try {
    await importWeights(weights);
    if (id === epoch) {
      text("issue", "Model verified. Press Analyse again.");
      showEngine();
    }
  } catch {
    if (id === epoch) text("issue", "Wrong file or checksum. Use the linked Q4_K_M model.");
  }
};
function resetInput() {
  exitPlan = null;
  el("exitPlan").hidden = true;
  el("termsForm").reset();
  for (const id of [
    "origin4",
    "conditionList",
    "other4",
    "pickDate",
    "service4",
    "feeBasis",
    "blocks4",
    "range4",
    "headroom4",
    "days4",
    "cutoff",
    "effective4",
    "exit4",
    "end4",
    "fee4",
    "late4",
    "status4",
  ])
    el(id).replaceChildren();
  el("termsForm").oninput = null;
  el("clearChecks").onclick = null;
  state.fee = null;
  state.example = "manual";
  state.sim = false;
  state.note = "";
  if (el("editor").open) el("editor").close();
}
function clearOutput() {
  review = null;
  el("termEvidence").replaceChildren();
  el("chronology").replaceChildren();
  el("compareReadings").replaceChildren();
  el("discovered").replaceChildren();
  model = null;
  resetInput();
  text("modelState", "");
  el("resultCard").hidden = true;
  el("trouble").hidden = true;
  for (const k of ["hits", "titleResult", "values", "parties", "receipt", "scenarioHint", "question"])
    text(k, "");
}
function clearSource() {
  epoch++;
  work?.abort();
  work = null;
  el("engine").disabled = false;
  const prior = source;
  source = null;
  file = null;
  range = null;
  current = null;
  fictional = false;
  clearOutput();
  records.clear();
  comparisons.clear();
  el("reading").hidden = true;
  el("example").hidden = false;
  el("paper").width = 0;
  for (const k of ["segments", "filename", "meta", "pdfState", "basis", "jobLabel", "issue"]) text(k, "");
  for (const k of ["start", "end", "pageNum"]) el(k).value = "";
  el("jobBox").hidden = true;
  el("fineTune").open = false;
  prior?.destroy().catch(() => {});
  if (prior) release().then(showEngine);
  if (localToken)
    text(
      "modeText",
      "Choose a browser model or MLX. The Mac 35B reader can inspect difficult dates on the original page when vision is installed.",
    );
}
el("closeDoc").onclick = () => {
  clearSource();
  refresh();
  text(
    "pdfState",
    "File removed. All lease assumptions have been cleared. Reset restores the original worked example.",
  );
};
async function samplePDF(paired) {
  const gen = epoch;
  const options = paired === "options",
    anniversary = paired === "anniversary";
  try {
    const res = await fetch(
      anniversary ? "./anniversary.pdf" : options ? "./options.pdf" : paired ? "./pair.pdf" : "./example.pdf",
    );
    if (!res.ok) throw Error();
    const bytes = await res.arrayBuffer();
    const saved = paired ? null : await (await fetch("./example.json")).json();
    if (gen === epoch)
      await readFile(
        new File(
          [bytes],
          anniversary
            ? "Aster Studio · fictional lease.pdf"
            : options
              ? "Ash Works · fictional lease.pdf"
              : paired
                ? "Willow & Juniper · two fictional leases.pdf"
                : "Willow Studio · fictional lease.pdf",
          { type: "application/pdf" },
        ),
        saved,
        true,
      );
  } catch {
    if (gen === epoch) text("pdfState", "The example could not be opened. Try again.");
  }
}
el("tryFile").onclick = () => samplePDF(false);
el("tryOptions").onclick = () => samplePDF("options");
el("tryTime").onclick = () => samplePDF("anniversary");
el("tryPair").onclick = () => samplePDF(true);
async function readFile(f, saved = null, demo = false) {
  clearSource();
  refresh();
  const gen = epoch;
  text("pdfState", "Opening PDF on this device…");
  try {
    const { inspect } = await import("./inspect.js");
    if (gen !== epoch) return;
    const useLearned = el("learned").checked;
    const doc = await inspect(
      f,
      (p, n) => {
        if (gen === epoch && (p % 5 === 0 || p === n))
          text("pdfState", "Finding lease boundaries · page " + p + " of " + n + "…");
      },
      useLearned,
    );
    doc.ranking = useLearned ? "CUAD + rules" : "Rules";
    if (gen !== epoch) {
      await doc.destroy();
      return;
    }
    file = f;
    source = doc;
    fictional = demo;
    el("reading").hidden = false;
    el("example").hidden = true;
    text("filename", f.name);
    for (const k of ["start", "end", "pageNum"]) el(k).max = doc.pages;
    if (
      saved &&
      saved.sha256 === doc.hash &&
      doc.sections.length === 1 &&
      rangeKey(doc.sections[0]) === saved.pages.join("-")
    ) {
      saved.kind = "saved";
      records.set(rangeKey(doc.sections[0]), { result: saved });
    }
    setupSections();
    el("reading").scrollIntoView({ block: "start" });
  } catch (e) {
    if (gen === epoch) {
      clearSource();
      refresh();
      text("pdfState", "Could not read the file. " + e.message);
    }
  }
}
function setupSections() {
  const n = source.sections.length;
  text("pdfState", "");
  text(
    "meta",
    source.pages +
      " pages · " +
      source.ranking +
      " · SHA-256 " +
      source.hash.slice(0, 16) +
      "… · " +
      (fictional ? "Fictional training file" : "Private PDF · on this device"),
  );
  el("scanBox").hidden = source.imagePages === 0;
  text(
    "scanText",
    source.imagePages +
      " pages with little or no English text. They may be scans, plans or blank. " +
      (source.imagePages > 160
        ? "OCR supports up to 160 sparse pages. Use a smaller document."
        : "English OCR runs on this device. Verify any recognised text."),
  );
  el("ocr").hidden = source.imagePages > 160 || !source.recover;
  text(
    "detected",
    n ? n + " possible lease" + (n === 1 ? "" : "s") + " found" : "No confident lease boundary",
  );
  text(
    "rangeHelp",
    n
      ? "Check the proposed boundaries. Each lease is analysed separately."
      : "Inspect the file, run OCR if needed or choose a single lease in Adjust pages.",
  );
  el("runOne").hidden = n < 2;
  text("runAll", n > 1 ? "Analyse all " + n + " with Qwen →" : "Analyse with Qwen →");
  const fallback = {
    start: 1,
    end: source.pages,
    confidence: "review",
    title: "Unconfirmed scope",
    reason:
      "Automatic detection was inconclusive. Check that this is one instrument, then apply its page range.",
    unconfirmed: true,
  };
  select(source.sections[0] || fallback);
  el("fineTune").open = !n && !source.imagePages;
}
function sectionsUI() {
  const panel = el("segments");
  panel.replaceChildren();
  for (const [i, s] of source.sections.entries()) {
    const active = rangeKey(current) === rangeKey(s);
    const record = records.get(rangeKey(s));
    const btn = node("button", "");
    btn.disabled = !!work;
    btn.setAttribute("aria-pressed", active);
    btn.dataset.scope = rangeKey(s);
    const head = node("span", String(i + 1).padStart(2, "0") + " · " + s.title);
    head.append(
      node(
        "b",
        record?.result?.kind === "live"
          ? "Live result"
          : record?.result?.kind === "mac"
            ? "Mac result"
            : record?.result
              ? "Saved run"
              : record?.hold
                ? "Review"
                : s.confidence === "high"
                  ? "Detected"
                  : "Check scope",
      ),
    );
    btn.append(head, node("strong", summaryPages(s)));
    const vals = record?.result?.values;
    const status = vals
      ? [
          vals.right || "Unresolved",
          vals.notice ? vals.notice + " months" : "Review notice",
          vals.payment != null ? money(vals.payment) : "Fee unknown",
        ].join(" · ")
      : record?.hold
        ? "Inspect the source pages"
        : "Select to inspect this lease";
    btn.append(node("small", status));
    btn.onclick = () => {
      if (!work && !active) select(s);
    };
    panel.append(btn);
  }
}
function select(s) {
  clearOutput();
  current = s;
  range = [s.start, s.end];
  el("start").value = s.start;
  el("end").value = s.end;
  text("basis", s.reason);
  const previous = records.get(rangeKey(s));
  model = previous?.result || null;
  if (previous?.hold) text("modelState", previous.hold);
  displayResult();
  showHits();
  controls();
  refresh();
}
function controls() {
  if (!source) return;
  const busy = !!work;
  el("secondPanel").hidden = !hasExpert || current.unconfirmed || current.invalid;
  el("discover").disabled = busy;
  el("engine").disabled = busy;
  for (const id of ["analyse", "runOne", "runAll", "ocr", "filter", "start", "end", "linkDoc", "applyResult"])
    el(id).disabled = busy;
  el("stop").hidden = !busy;
  const usingOCR = source.ocrPages?.length > 0;
  el("analyse").hidden = !localToken || busy || usingOCR;
  if (localToken)
    text(
      "modeText",
      usingOCR
        ? "The browser and MLX selectors can read OCR. The legacy whole-PDF reader requires a searchable file."
        : "Choose a browser model or MLX. The Mac 35B reader can inspect difficult dates on the original page when vision is installed.",
    );
  const batch = source.sections.length > 1;
  el("runOne").hidden = busy || (!batch && !current.manual);
  el("runAll").hidden = busy || !!current.manual;
  if (current.manual) text("runOne", "Analyse adjusted range");
  else text("runOne", "Analyse selected");
  if (current.unconfirmed || current.invalid) {
    for (const k of ["runOne", "runAll", "analyse", "linkDoc"]) el(k).disabled = true;
  }
  sectionsUI();
}
function rangeFromForm() {
  if (!source || work) return false;
  const a = +el("start").value,
    b = +el("end").value;
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b > source.pages || a > b) {
    text("modelState", "Enter a valid inclusive page range.");
    return false;
  }
  if (!current.invalid && !current.unconfirmed && range[0] === a && range[1] === b) return true;
  const overlapping = source.sections.filter((s) => s.end >= a && s.start <= b);
  if (overlapping.length > 1) {
    text("modelState", "This interval combines separate leases. Narrow it to a single instrument.");
    return false;
  }
  const match = source.sections.find((s) => s.start === a && s.end === b);
  select(
    match || {
      start: a,
      end: b,
      title: "Reviewer range",
      reason: "Manually scoped. Confirm the complete instrument and any linked documents.",
      confidence: "review",
      manual: true,
    },
  );
  el("fineTune").open = false;
  return true;
}
el("filter").onclick = rangeFromForm;
for (const k of ["start", "end"])
  el(k).oninput = () => {
    if (!source || work) return;
    current = { ...current, start: 0, end: 0, invalid: true };
    range = [0, 0];
    clearOutput();
    el("paper").width = 0;
    text("modelState", "Page range changed. Apply it to inspect the new evidence.");
    controls();
    refresh();
  };
el("linkDoc").onclick = () => {
  if (rangeFromForm()) edit();
};
async function turnPage(hit) {
  if (!source) return;
  const d = source;
  el("pageNum").value = hit.page;
  try {
    await d.render(hit, el("paper"));
  } catch (e) {
    if (d === source) text("modelState", "Unable to render the requested evidence. Open the source file.");
  }
}
function jump(page) {
  if (source && Number.isInteger(page) && page >= 1 && page <= source.pages) turnPage({ page });
  else text("modelState", "Choose a page within the PDF.");
}
el("pageNum").onchange = (e) => jump(+e.target.value);
el("prev").onclick = () => jump(Math.max(1, +el("pageNum").value - 1));
el("next").onclick = () => jump(Math.min(source.pages, +el("pageNum").value + 1));
function showHits() {
  const panel = el("hits");
  panel.classList.remove("empty");
  panel.replaceChildren();
  panel.scrollTop = 0;
  const terms = source.hits.filter((h) => h.page >= range[0] && h.page <= range[1]);
  let first;
  function add(hit, title, passage, k, chosen = false, role = null) {
    const btn = node("button", "", chosen ? "hit selectedProof" : "hit");
    if (k) btn.dataset.field = k;
    btn.dataset.page = hit.page;
    if (role) btn.dataset.role = role;
    btn.append(node("small", "p. " + hit.page + "  ·  " + title), node("p", passage));
    btn.onclick = () => {
      panel.querySelector(".on")?.classList.remove("on");
      btn.classList.add("on");
      turnPage(hit);
    };
    panel.append(btn);
    if (!first) first = btn;
  }
  if (model) {
    for (const [k, hits] of Object.entries(model.hits)) {
      for (const h of hits) {
        if (h.page < range[0] || h.page > range[1]) continue;
        const hit =
          model.kind === "live"
            ? source.span(h.page, h.start, h.end)
            : { page: h.page, sourceBoxes: h.boxes };
        add(
          hit,
          k + " · " + (h.id ? "#" + h.id + " · " : "") + (h.summary_only ? "summary only" : h.method),
          h.quote,
          k,
          h.chosen,
          h.role,
        );
      }
    }
  }
  for (const h of terms) add(h, "Search · " + h.term, h.text);
  text(
    "hitHelp",
    model
      ? "Select a passage to check the wording. Search hits are shown below the model evidence."
      : "Keyword matches only. Choose a passage to inspect it or run the model above.",
  );
  if (first) first.click();
  else {
    panel.classList.add("empty");
    text(
      "hits",
      "No retained keyword passages in this interval. Inspect the original before drawing any conclusions.",
    );
    turnPage({ page: range[0] });
  }
}
// Only keep typed values in this tab and only while the same PDF and OCR pass
// are active. A prior reader can flag a difference, never fill a missing value.
function compareReadings(record, format) {
  const box = el("compareReadings");
  box.replaceChildren();
  if (record.kind !== "live") return;
  const key = rangeKey(current);
  const runs = comparisons.get(key) || new Map();
  const name = record.meta.model;
  const keys = ["right", "notice", "timing", "payment"];
  const values = Object.fromEntries(keys.map((k) => [k, record.values[k] ?? null]));
  runs.set(name, values);
  comparisons.set(key, runs);
  const show = (k, v) => (v == null ? "unresolved" : format(k, v));
  const row = (title, message, hits) => {
    const line = node("div", "");
    line.append(node("b", title), node("span", message));
    for (const h of hits.slice(0, 3)) {
      const jump = node("button", "p. " + h.page + " ↗", "ref4");
      jump.type = "button";
      jump.onclick = () => jumpToSource(h);
      line.append(jump);
    }
    box.append(line);
  };
  for (const k of keys) {
    const hits = record.hits[k].filter(
      (h) => h.value != null && (!h.role || h.role === "both" || h.role === record.party),
    );
    const different = [...runs.values()].some((v) => v[k] !== values[k]);
    if (different) {
      row(
        "Review " + fields[k].toLowerCase(),
        [...runs].map(([n, v]) => n + " · " + show(k, v[k])).join("  /  "),
        hits,
      );
    } else if (k === "notice" && !values[k] && hits.length) {
      row(
        "Notice candidate",
        "Unconfirmed · " +
          [...new Set(hits.map((h) => show(k, h.value)))].join(" / ") +
          ". Verify the wording.",
        hits,
      );
    }
  }
  if (box.childElementCount)
    box.append(
      node(
        "small",
        "Check the source before relying on the active run. Values are never combined across models.",
      ),
    );
}
function displayResult() {
  el("resultCard").hidden = !model;
  if (!model) return;
  const v = model.values,
    m = model.meta;
  const isLive = model.kind === "live";
  text(
    "runKind",
    isLive
      ? "Live · " + m.model + " · " + m.engine
      : model.kind === "mac"
        ? "Live · Qwen3 4B on Mac"
        : "Saved example · Qwen3 4B",
  );
  text("titleResult", summaryPages(current) + " · For review");
  text("values", "");
  const label = (k, value) =>
    k === "payment"
      ? money(value)
      : k === "notice"
        ? value + " months"
        : k === "right"
          ? { tenant: "Tenant", landlord: "Landlord", both: "Both parties" }[value] || value
          : value;
  review = reviewTerms(source, model, current, jumpToSource);
  compareReadings(model, label);
  for (const k of ["right", "timing", "notice", "payment"]) {
    const h = model.hits[k]?.find((x) => x.value != null && x.value === v[k] && (!isLive || x.chosen));
    const ok =
      !!h &&
      v[k] !== undefined &&
      (k !== "timing" ||
        !model.calendar ||
        (review.rolling && review.threshold === v[k]) ||
        (review.dates.length === 1 &&
          review.dates[0] === v[k] &&
          !review.candidates.some((x) => x.photograph || x.method === "derived")));
    const btn = node("button", "", ok ? "" : "blank");
    btn.dataset.result = k;
    btn.append(
      node("span", k === "timing" && review.rolling ? "Rolling threshold" : fields[k]),
      node(
        "b",
        ok ? label(k, v[k]) : k === "timing" && model.calendar?.items.length ? "See dates" : "Review",
      ),
      node("small", ok ? "PDF p. " + h.page + " ↗" : k === "payment" ? "Fee unknown" : "No single value"),
    );
    btn.disabled = !ok;
    btn.onclick = () => {
      const ref =
        el("hits").querySelector('[data-field="' + k + '"][data-page="' + h.page + '"]') ||
        el("hits").querySelector('[data-field="' + k + '"]');
      if (ref) {
        ref.click();
        ref.scrollIntoView({ block: "nearest" });
        el("paper").scrollIntoView({ block: "center" });
      }
    };
    el("values").append(btn);
  }

  el("applyResult").hidden = false;
  el("parties").hidden = !(model.other || model.party === "landlord");
  text("parties", "");
  if (model.other) {
    const extra = model.other;
    const page = model.hits.right.find((h) => h.role === "landlord" && h.chosen)?.page;
    el("parties").append(
      node("b", "Separate landlord option"),
      node(
        "span",
        extra.values.right === "landlord"
          ? "Landlord · " +
              (extra.values.notice ? extra.values.notice + " months" : "check notice") +
              (page ? " · p. " + page : "")
          : "Review the separate grant.",
      ),
    );
    if (page) {
      const jump = node("button", "Inspect clause ↗", "outline");
      jump.onclick = () => {
        const ref = el("hits").querySelector('[data-role="landlord"][data-field="right"].selectedProof');
        if (ref) {
          ref.click();
          ref.scrollIntoView({ block: "nearest" });
          el("paper").scrollIntoView({ block: "center" });
        }
      };
      el("parties").append(jump);
    }
  } else if (model.party === "landlord")
    text("parties", "Landlord clause. A tenant exit has not been established.");
  const obligation = model.hits.conditions?.find((x) => x.chosen);
  text("question", "");
  if (obligation) {
    const ref = node("button", "Check conditions · p. " + obligation.page + " ↗", "outline");
    ref.onclick = () => {
      el("hits").querySelector('[data-field="conditions"].selectedProof')?.click();
      el("paper").scrollIntoView({ block: "center" });
    };
    el("question").append(
      ref,
      document.createTextNode(
        model.question
          ? "  Suggested question · " + model.question
          : "  Review the original clause before relying on this scenario.",
      ),
    );
  }
  const receipt = el("receipt");
  receipt.replaceChildren();
  if (isLive) {
    receipt.append(
      node(
        "p",
        m.model +
          " · " +
          m.engine +
          " · " +
          m.origin +
          " · " +
          (m.inferenceMs / 1000).toFixed(1) +
          " s inference · " +
          m.promptTokens +
          " input / " +
          m.outputTokens +
          " output tokens.",
      ),
    );
    receipt.append(
      node(
        "p",
        "Model selections · " +
          Object.entries(model.choices)
            .map(([k, n]) => k + " " + (n ? "#" + n : "—"))
            .join(" · ") +
          ". Only exact source matches with unambiguous values are shown above.",
      ),
    );
    if (m.rejected?.length) receipt.append(node("p", "Rejected field IDs · " + m.rejected.join(", ")));
    if (m.first)
      receipt.append(
        node(
          "p",
          "Initial selection " + JSON.stringify(m.first) + " · narrow pass " + JSON.stringify(m.second),
        ),
      );
    if (model.other) {
      const a = model.other;
      receipt.append(
        node(
          "p",
          "Landlord check · " +
            (a.meta.inferenceMs / 1000).toFixed(1) +
            " s · " +
            a.meta.outputTokens +
            " output tokens. " +
            JSON.stringify(a.choices),
        ),
      );
    }
  }
  for (const msg of model.flags) receipt.append(node("p", msg));
  if (model.rejected?.length)
    receipt.append(node("p", "Unverified quotes discarded · " + model.rejected.join(", ")));
  receipt.append(node("p", "Source SHA-256 · " + source.hash));
  el("trace").open = false;
  text("modelState", "");
}
function jumpToSource(h) {
  const doc = source;
  go("lease");
  setTimeout(() => {
    if (doc && doc === source) {
      turnPage(doc.span(h.page, h.start, h.end));
      el("paper").scrollIntoView({ block: "center" });
    }
  }, 65);
}
el("applyResult").onclick = () => {
  if (
    work ||
    !source ||
    !model ||
    !review ||
    model.sha256 !== source.hash ||
    model.pages.join() !== range.join()
  )
    return;
  if (!exitPlan) {
    state.seats = 270;
    openExit(
      review,
      (p) => {
        exitPlan = p;
        state.note = p.note;
        refresh();
        state.fee = results.timeline.price;
        state.sim = results.timeline.eligible;
      },
      jumpToSource,
    );
  }
  go("brief");
  setTimeout(() => el("exitPlan").scrollIntoView({ block: "start" }), 90);
};
function loading(note, progress) {
  el("jobBox").hidden = false;
  if (progress == null) el("progress").removeAttribute("value");
  else el("progress").value = progress;
  text("jobLabel", note);
}
function begin() {
  if (work || !source) return null;
  const task = new AbortController();
  work = task;
  clearOutput();
  controls();
  refresh();
  return task;
}
function finish(task) {
  if (task !== work) return;
  work = null;
  el("jobBox").hidden = true;
  controls();
  showEngine();
}
function failed(task, err) {
  if (task !== work) return;
  if (task.signal.aborted) {
    text("modelState", "Stopped. No partial model answer was used.");
    return;
  }
  el("trouble").hidden = false;
  text(
    "issue",
    String(err.message || "Could not run Qwen.") +
      " You can still review source pages. No saved run was substituted.",
  );
}
el("stop").onclick = () => {
  if (!work) return;
  work.abort();
  work = null;
  el("jobBox").hidden = true;
  text("modelState", "Stopped. No partial model answer was used.");
  controls();
};
function commitRecord(section, record) {
  records.set(rangeKey(section), record);
  if (rangeKey(current) === rangeKey(section)) {
    model = record.result || null;
    if (record.hold) text("modelState", record.hold);
    displayResult();
    showHits();
  }
  sectionsUI();
}
async function analyseBrowser(all) {
  if (!source || work || !rangeFromForm() || current.unconfirmed) return;
  const doc = source;
  const selected = current;
  const list = all
    ? [selected, ...doc.sections.filter((s) => rangeKey(s) !== rangeKey(selected))]
    : [selected];
  const task = begin();
  if (!task) return;
  for (const s of list) records.delete(rangeKey(s));
  sectionsUI();
  showHits();
  const signal = task.signal;
  try {
    for (const [i, s] of list.entries()) {
      if (work !== task) return;
      const prefix = (list.length > 1 ? i + 1 + " / " + list.length + " · " : "") + summaryPages(s) + " · ";
      const progress = (msg, ratio) => {
        if (task === work) loading(prefix + msg, ratio);
      };
      progress("Checking source candidates…");
      const expert = el("engine").value === "expert";
      const record = await analyseScope(
        doc,
        s,
        ["small", "medium"].includes(el("engine").value) ? runQwen : localSelect,
        progress,
        signal,
        expert ? { token: localToken, vision: hasVision } : null,
      );
      if (work !== task || source !== doc) return;
      commitRecord(s, record);
    }
  } catch (e) {
    failed(task, e);
  } finally {
    finish(task);
  }
}
el("runAll").onclick = () => analyseBrowser(!current?.manual && source?.sections.length > 1);
el("runOne").onclick = () => analyseBrowser(false);
el("ocr").onclick = async () => {
  if (work || !source?.recover) return;
  const doc = source;
  const task = begin();
  if (!task) return;
  try {
    loading("Starting English OCR on this device…");
    const pages = await doc.recover((n, total) => {
      if (work === task) loading("Reading scans · " + n + " of " + total, n / total);
    }, task.signal);
    if (task !== work) return;
    records.clear();
    comparisons.clear();
    setupSections();
    text("pdfState", "OCR recovered " + pages.length + " pages. Verify all figures on the original images.");
  } catch (e) {
    failed(task, e);
  } finally {
    finish(task);
  }
};
el("analyse").onclick = async () => {
  if (!source || !localToken || source.ocrPages?.length || !rangeFromForm() || work) return;
  const task = begin();
  if (!task) return;
  const section = current;
  records.delete(rangeKey(section));
  showHits();
  loading("Analysing on this Mac using Qwen3 4B…");
  try {
    const reply = await fetch("/analyse?start=" + range[0] + "&end=" + range[1], {
      method: "POST",
      headers: { "Content-Type": "application/pdf", "X-LeaseLab": localToken },
      body: file,
      signal: task.signal,
    });
    const r = await reply.json();
    if (task !== work) return;
    if (!reply.ok || r.sha256 !== source.hash || r.pages.join() !== range.join())
      throw Error(r.error || "Source mismatch.");
    r.kind = "mac";
    commitRecord(section, { result: r });
  } catch (e) {
    failed(task, e);
  } finally {
    finish(task);
  }
};

// A second reading is an independent review aid. Quotes never fill pricing inputs.
el("discover").onclick = async () => {
  if (!hasExpert || !localToken || !source || work || !rangeFromForm() || current.unconfirmed) return;
  const doc = source,
    scope = current,
    box = el("discovered");
  const task = new AbortController();
  work = task;
  controls();
  box.replaceChildren();
  loading("Checking broader passages with Qwen3.6 on this Mac…");
  try {
    const candidates = extractCandidates(doc.pageTexts, scope.start, scope.end);
    if (candidates.flags.some((s) => /embedded instructions/i.test(s)))
      throw Error("Inspect suspicious text manually.");
    const passages = [];
    for (let page = scope.start; page <= scope.end; page++) {
      const text = doc.pageTexts[page - 1];
      for (const match of text.matchAll(
        /\b(?:break(?:ing)? (?:right|notice|dates?|clause|option|payment)|(?:early )?(?:determination|termination)|(?:end|determine|terminate) (?:this|the) (?:lease|term|tenancy)|months.{0,24}notice|vacant possession)\b/gi,
      )) {
        if (passages.some((h) => h.page === page && Math.abs(h.centre - match.index) < 730)) continue;
        const start = Math.max(0, match.index - 420),
          quote = text.slice(start, start + 1700);
        const score =
          (/break/i.test(match[0]) ? 5 : 0) +
          (/months.{0,24}notice/i.test(quote) ? 5 : 0) +
          (/tenant|lessee/i.test(quote) ? 3 : 0) +
          (/break (?:right|date|notice)/i.test(quote) ? 3 : 0);
        passages.push({ page, centre: match.index, start, quote, score });
        if (passages.length > 500) break;
      }
      if (passages.length > 500) break;
    }
    const top = passages.sort((a, b) => b.score - a.score).slice(0, 10);
    if (!top.length) throw Error("No review passages found. Inspect the original.");
    const res = await fetch("/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-LeaseLab": localToken },
      body: JSON.stringify({ chunks: top.map((x) => x.quote) }),
      signal: task.signal,
    });
    if (!res.ok) throw Error("Second read unavailable. Inspect the original pages.");
    const response = await res.json();
    if (work !== task || source !== doc || current !== scope) return;
    box.append(
      node(
        "p",
        "Independent review · " +
          response.tokens +
          " input tokens · " +
          response.discarded +
          " discarded · " +
          response.relocated +
          " passage IDs corrected by unique literal match. The suggested labels need review. Quotations do not change the simulation.",
      ),
    );
    for (const item of response.verified) {
      const h = top[item.id - 1],
        a = h?.quote.indexOf(item.quote);
      if (!h || a < 0) continue;
      const start = h.start + a,
        end = start + item.quote.length;
      if (doc.pageTexts[h.page - 1].slice(start, end) !== item.quote) continue;
      const btn = node("button", item.kind + " · p. " + h.page + " ↗   " + item.quote, "secondHit");
      btn.onclick = () => jumpToSource({ page: h.page, start, end });
      box.append(btn);
    }
    if (!box.querySelector("button"))
      box.append(node("p", "No exact proposal survived. Inspect the original."));
  } catch (e) {
    if (work === task) box.textContent = e.message;
  } finally {
    finish(task);
  }
};
