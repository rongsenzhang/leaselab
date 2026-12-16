import { evaluate } from "./solve.js";
import { campus } from "./campus.js";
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
    page = ["research", "lease", "brief"].includes(dest) ? dest : "brief";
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
  const live = sim && fee !== null;
  results = evaluate({
    peak_a: a,
    peak_b: b,
    peak_c: c,
    break_payment_gbp: fee,
    horizon_years: years,
    lease_ok: sim,
  });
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
  const over = row.breaches.length
    ? "Site " + row.breaches.join(" and ") + " above the 90% planning limit. "
    : "";
  let msg;
  if (!row.feasible)
    msg =
      over +
      (row.status === "hold"
        ? "Moves are on hold. " +
          (fee === null ? "The one-off fee is unknown." : "Review notice and exit conditions first.")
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
  text("verdict", msg);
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
          (live ? "Manual scenario only. " + note : "No fee or legal clearance is imported automatically.")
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
  const sorted = [...rows].sort((l, r) => l.capacity_a - r.capacity_a);
  el("list").innerHTML =
    "<table><thead><tr><th>Desks at A</th><th>Saving vs stay</th><th>kWh / yr</th><th>Spare at A</th><th>Screen</th></tr></thead><tbody>" +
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
          (r.capacity_a === 350 ? "Baseline" : r.saving_gbp === null ? "—" : money(r.saving_gbp)) +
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
    "Select a layout to inspect it. Lower cost and electricity use are better, as is more spare capacity. Only feasible options can enter the frontier. Amounts for excluded options are illustrative.",
  );
  const saving = row.saving_gbp;
  const sub =
    seats === 350
      ? "Cost of staying"
      : saving === null
        ? "Unknown payment"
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
  const f = el("editForm").elements;
  for (const k of ["a", "b", "c", "note", "fee"]) f[k].value = state[k] ?? "";
  f.sim.checked = state.sim;
  f.note.required = state.sim;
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
      ? model?.values?.payment !== undefined
        ? "Local candidate " +
          money(model.values.payment) +
          ". Check the page and type a reviewed scenario value."
        : "A different PDF does not inherit the worked example fee."
      : state.example === "adc"
        ? "ADC historical fee of £300,000 excluding VAT. Review page 488."
        : "The worked example uses £105,188.50 excluding VAT. Review the source on the Lease evidence tab.",
  );
  el("copyFee").hidden = model?.values?.payment === undefined;
  el("copyFee").onclick = () => {
    f.fee.value = model.values.payment;
    f.fee.focus();
  };
  el("editor").showModal();
}
el("adjust").onclick = el("gate").onclick = el("linkDoc").onclick = edit;
el("cancel").onclick = () => el("editor").close();
el("editForm").onsubmit = (e) => {
  e.preventDefault();
  const f = e.target.elements;
  if (f.sim.checked && !f.note.value.trim()) {
    f.note.setCustomValidity("Describe this hypothetical exit.");
    f.note.reportValidity();
    return;
  }
  for (const k of ["a", "b", "c"]) state[k] = +f[k].value;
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
      ? { sha256: source.hash, pages: range }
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
    "The amount in clause 6.1 is separate from annual rent. Only this amount is carried into the hypothetical comparison.",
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
      text("mode", "Local edition · Qwen3 4B + PDF.js");
      text(
        "modeText",
        "Search on this Mac. Select the exhibit, then run Qwen on the local Python server. Documents are handled in memory.",
      );
      el("analyse").hidden = false;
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
function clearModel() {
  job++;
  model = null;
  text("modelState", "");
  el("analyse").disabled = false;
  state.example = "manual";
  state.fee = null;
  state.sim = false;
  state.note = "";
}
function clearSource() {
  epoch++;
  clearModel();
  const prior = source;
  source = null;
  file = null;
  range = null;
  fictional = false;
  el("reading").hidden = true;
  el("example").hidden = false;
  el("paper").width = 0;
  for (const id of ["hits", "pdfState", "meta", "filename", "modelState"]) text(id, "");
  for (const id of ["start", "end", "pageNum"]) el(id).value = "";
  if (prior) prior.destroy().catch(() => {});
}
el("closeDoc").onclick = () => {
  clearSource();
  state = { ...base(), fee: null, sim: false, note: "" };
  refresh();
  text(
    "pdfState",
    "Removed from this session. Review the public example below or choose another file. Reset restores the worked example.",
  );
};
el("tryFile").onclick = async () => {
  const attempt = epoch;
  try {
    const [pdf, res] = await Promise.all([fetch("./example.pdf"), fetch("./example.json")]);
    if (!pdf.ok || !res.ok) throw Error();
    const raw = await pdf.arrayBuffer(),
      saved = await res.json();
    if (attempt === epoch)
      await readFile(
        new File([raw], "Willow Studio · fictional lease.pdf", { type: "application/pdf" }),
        saved,
      );
  } catch {
    if (attempt === epoch) text("pdfState", "Unable to load the example. Please try again.");
  }
};
async function readFile(f, saved = null) {
  clearSource();
  refresh();
  const gen = epoch;
  text("pdfState", "Opening document on this device…");
  try {
    const { inspect } = await import("./inspect.js");
    if (gen !== epoch) return;
    const doc = await inspect(f, (p, n) => {
      if (gen === epoch) text("pdfState", "Reading page " + p + " of " + n + "…");
    });
    if (gen !== epoch) {
      await doc.destroy();
      return;
    }
    file = f;
    source = doc;
    range = [1, doc.pages];
    el("reading").hidden = false;
    el("example").hidden = true;
    text("filename", f.name);
    text(
      "meta",
      doc.pages +
        " pages · SHA-256 " +
        doc.hash.slice(0, 16) +
        "… · " +
        doc.imagePages +
        " pages without usable English text. Inspect scans and blanks.",
    );
    for (const k of ["start", "end", "pageNum"]) el(k).max = doc.pages;
    el("start").value = 1;
    el("end").value = doc.pages;
    text(
      "pdfState",
      "A new PDF clears previous assumptions. Search returns up to 80 passages across the document.",
    );
    if (saved && saved.sha256 === doc.hash && saved.pages.join() === range.join()) {
      fictional = true;
      model = saved;
      text(
        "pdfState",
        "Fictional two-page example. Click an evidence card to highlight the original quotation.",
      );
      text(
        "modelState",
        "Saved local Qwen run · " +
          saved.values.right +
          " · " +
          saved.values.timing +
          " · " +
          saved.values.notice +
          " months · " +
          money(saved.values.payment) +
          " excluding VAT. Review the original and set a hypothetical fee to compare layouts.",
      );
    }
    showHits();
    refresh();
  } catch (e) {
    if (gen === epoch) text("pdfState", "Unable to review this PDF. " + e.message);
  }
}
function rangeFromForm() {
  if (!source) return false;
  const a = Number(el("start").value),
    b = Number(el("end").value);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b > source.pages || a > b) {
    text("modelState", "Check the page range. Use whole numbers in ascending order.");
    return false;
  }
  if (range[0] !== a || range[1] !== b) {
    clearModel();
    range = [a, b];
    showHits();
    refresh();
  }
  return true;
}
el("filter").onclick = rangeFromForm;
for (const id of ["start", "end"])
  el(id).oninput = () => {
    clearModel();
    text("hits", "");
    text("modelState", "Range edited. Apply the page filter or run local inference again.");
    range = [0, 0];
    refresh();
  };
el("linkDoc").onclick = () => {
  if (rangeFromForm()) edit();
};
async function turnPage(hit) {
  if (!source) return;
  const doc = source;
  el("pageNum").value = hit.page;
  try {
    await doc.render(hit, el("paper"));
  } catch (e) {
    if (doc === source) text("modelState", "Page rendering failed. Inspect the original.");
  }
}
function jump(page) {
  if (source && Number.isInteger(page) && page >= 1 && page <= source.pages) turnPage({ page });
  else text("modelState", "Enter a page number within this PDF.");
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
  function add(hit, title, passage) {
    const btn = document.createElement("button");
    btn.className = "hit";
    const label = document.createElement("small");
    label.textContent = "p. " + hit.page + "  ·  " + title;
    const para = document.createElement("p");
    para.textContent = passage;
    btn.append(label, para);
    btn.onclick = () => {
      panel.querySelector(".on")?.classList.remove("on");
      btn.classList.add("on");
      turnPage(hit);
    };
    panel.append(btn);
    if (!first) first = btn;
  }
  if (model) {
    for (const [k, hits] of Object.entries(model.hits))
      for (const h of hits) {
        add(
          { page: h.page, sourceBoxes: h.boxes },
          k + " · " + (h.summary_only ? "summary only" : h.method),
          h.quote,
        );
      }
  }
  for (const h of terms) add(h, h.term, h.text);
  if (first) first.click();
  else {
    panel.classList.add("empty");
    text(
      "hits",
      "No retained passage here. Inspect the PDF or apply OCR to scans. This does not establish that no option exists.",
    );
    turnPage({ page: range[0] });
  }
}
el("analyse").onclick = async () => {
  if (!source || !localToken || !rangeFromForm()) return;
  clearModel();
  refresh();
  showHits();
  const ticket = job;
  el("analyse").disabled = true;
  text("modelState", "Running Qwen on this Mac. Checking every quotation against the PDF…");
  try {
    const reply = await fetch("/analyse?start=" + range[0] + "&end=" + range[1], {
      method: "POST",
      headers: { "Content-Type": "application/pdf", "X-LeaseLab": localToken },
      body: file,
    });
    const r = await reply.json();
    if (ticket !== job) return;
    if (!reply.ok || r.sha256 !== source.hash || r.pages.join() !== range.join())
      throw Error(r.error || "Source mismatch.");
    model = r;
    const v = r.values;
    const msg =
      "Local candidates · " +
      (v.right || "Holder unresolved") +
      " · " +
      (v.timing || "No single date") +
      " · " +
      (v.notice ? v.notice + " months" : "Notice unresolved") +
      " · " +
      (v.payment !== undefined ? money(v.payment) : "Payment unresolved");
    text(
      "modelState",
      msg +
        ". " +
        r.flags.join(" ") +
        " Inspect source pages before setting a scenario. No automatic transfer.",
    );
    showHits();
  } catch (e) {
    if (ticket === job) text("modelState", "Analysis stopped. " + e.message);
  } finally {
    if (ticket === job) el("analyse").disabled = false;
  }
};
