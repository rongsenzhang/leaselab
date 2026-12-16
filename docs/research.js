// Saved results from research/replicates.csv. Each row holds the method, primary run and five-run mean.
// The primary run also appears in metrics.json or bdg2_metrics.json. Metric order follows the labels below.
const results = {
  occupancy: [
    ["Forward fill", [13.409, 14.22, 74, 0], [13.0892, 13.5984, 73.6, 0.0]],
    ["Linear interpolation", [11.889, 14.22, 74, 0], [11.4948, 13.5984, 73.6, 0.0]],
    ["Ridge regression", [3.878, 4.082, 20, 8], [3.7868, 4.0466, 18.4, 9.8]],
    ["Conditional GAN", [4.116, 4.113, 15, 13], [4.1606, 4.3458, 19.2, 10.8]],
    ["Diffusion (DDPM)", [3.972, 4.26, 18, 11], [3.9754, 4.274, 17.2, 11.4]],
  ],
  electricity: [
    ["Forward fill", [17.525, 22.263, 631, 75.84], [17.525, 22.263, 631.0, 75.84]],
    ["Same hour last week", [16.143, 16.566, 148, 17.79], [16.143, 16.566, 148.0, 17.79]],
    ["Four-week median", [14.573, 15.36, 168, 20.19], [14.573, 15.36, 168.0, 20.19]],
    ["Ridge regression", [9.588, 11.002, 182, 21.88], [9.588, 11.002, 182.0, 21.88]],
    ["Conditional GAN", [10.717, 12.036, 187, 22.48], [10.4328, 11.6968, 188.8, 22.694]],
    ["Diffusion (DDPM)", [10.678, 11.877, 156, 18.75], [10.402, 11.577, 158.4, 19.038]],
  ],
  policy: [
    ["No check", [1.35, 20, 8, 0], [1.2725, 18.4, 9.8, 0.0]],
    ["First day within ±6", [0.72, 8, 6, 58], [0.696, 8.0, 4.2, 57.4]],
    ["Q-learning", [0.7675, 9, 8, 42], [0.6585, 7.0, 7.8, 49.4]],
    ["Dynamic programming", [0.72, 8, 8, 48], [0.6595, 7.0, 8.0, 48.8]],
  ],
};

const repo = "https://github.com/rongsenzhang/leaselab";
const link = (url, name) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`;
const file = (path, name) => link(`${repo}/blob/main/research/${path}`, name);

const training = `
  <p><strong>Ridge regression</strong> learns four corrections together. An L2 penalty of 5 limits the size of the fitted coefficients. Scaling uses training data only.</p>
  <p><strong>Conditional GAN.</strong> A generator turns context and random noise into four corrections. A discriminator learns to distinguish real and generated corrections. The two alternate for 1,200 updates. The generator’s loss also includes twice the absolute error.</p>
  <p><strong>Diffusion (DDPM).</strong> The network learns to predict noise added to the corrections over 2,000 updates. To fill a gap it reverses a 32-step noise schedule, keeping observed readings intact.</p>
  <p>Both neural models use two hidden layers of 64 units and batches of 96. Each predicted value is the median of 21 draws. We have not tested the calibration of those draws. ${file("generators.py", "Training and sampling code")}</p>`;

const missed = ["Missed breaches", "Days above the limit that passed the check", 0];
const alarms = ["False alarms", "Days within the limit flagged for review", 0];
const experiments = {
  occupancy: {
    name: "Occupancy",
    title: "Can a missing hour hide a busy day?",
    source: "Synthetic · Three offices",
    scope: "400 test days · 1,600 missing counts",
    metrics: [
      ["Reading MAE", "Mean absolute error per missing count, in people", 3],
      ["Peak MAE", "Mean absolute error in Site A’s daily peak, in people", 3],
      missed,
      alarms,
    ],
    findings: [
      [
        "Five fewer misses, five more false alarms",
        "Ridge had the smallest average error. The conditional GAN missed 15 of 113 days over the limit, against 20 for ridge. It flagged 13 of 287 days within the limit, against 8 for ridge.",
      ],
      [
        "The advantage changed with the sample",
        "The conditional GAN averaged 19.2 missed days against 18.4 for ridge and 17.2 for diffusion. Ridge still had the lowest reading error at 3.787 people. Each seed generated new training and test weeks.",
      ],
    ],
    limit:
      "A day fails if any site exceeds its own 90% planning limit. The limits are 234, 180 and 90 people. The model sees readings after the gap, so this is a retrospective check.",
    method: `<p>Fit on 160 synthetic weeks and test on 80 separate weeks. Hide four 15-minute counts at Site A from 10:30 to 11:15. Forward fill repeats the last observation and interpolation joins the two ends of the gap.</p>
      <p>The fitted models correct that interpolation using two Site A readings on either side, simultaneous readings at B and C, and the weekday. ${file("experiments.py", "Simulation and scoring")}</p>${training}`,
    data: "metrics.json",
  },
  electricity: {
    name: "BDG2 electricity",
    title: "Which method misses the biggest peaks?",
    source: "Public meters · BDG2 Robin",
    scope: "16 offices · 832 test windows · 3,328 hours",
    metrics: [
      ["Hourly MAE", "Mean absolute error in the original hourly meter units", 3],
      ["Peak MAE", "Mean absolute error in each four-hour peak, in meter units", 3],
      ["Peak misses", "Windows with a peak underestimated by more than 10%", 0],
      ["Miss rate", "Share of 832 windows with a peak underestimated by more than 10%", 2, "%"],
    ],
    findings: [
      [
        "Lower error still left 34 more missed peaks",
        "Ridge had the lowest hourly error at 9.588. It underestimated 182 peaks by more than 10%. Reusing the same hour last week missed 148. Counting misses alone can reward overprediction.",
      ],
      [
        "The same meters were replayed five times",
        "Ridge averaged 9.588 units of hourly error, diffusion 10.402 and the conditional GAN 10.433. Only neural training and sampling varied. All runs used the same 2017 test windows.",
      ],
    ],
    limit:
      "These are historical electricity readings. They cannot establish how many people attended an office. Repeated windows from the same building may share patterns.",
    method: `<p>Use the Robin office meters in ${link("https://www.nature.com/articles/s41597-020-00712-x", "Building Data Genome 2")}. Train on 816 complete windows in 2016 and test on 832 in 2017. Exclude windows with missing or negative values.</p>
      <p>Mask Tuesday 10:00–13:59. Inputs are the 09:00 reading and the corresponding four hours on each of the previous four Tuesdays. Refit the models to correct the four-week median after scaling each building by its training mean. No later readings enter this estimate. ${file("bdg2.py", "Meter preparation and scoring")}</p>${training}`,
    data: "bdg2_metrics.json",
  },
  policy: {
    name: "Weekly checks",
    title: "When should we use our one check?",
    source: "Synthetic · One check per week",
    scope: "80 test weeks · All policies use ridge estimates",
    metrics: [
      ["Weekly loss", "Average penalty points per week", 4],
      missed,
      alarms,
      ["Checks used", "Independent counts requested over 80 weeks", 0],
    ],
    findings: [
      [
        "A simple threshold tied for lowest loss",
        "Checking the first day within six people of the limit cost 0.7200 points per week. Dynamic programming matched it with 48 checks instead of 58. Q-learning used 42 and cost 0.7675.",
      ],
      [
        "The two learned policies were close",
        "Q-learning averaged 0.6585 points a week and dynamic programming 0.6595. Q-learning beat the threshold in three of five runs. This small sample cannot establish a reliable lead. Each run used fresh simulated weeks.",
      ],
    ],
    limit:
      "One missed breach costs 5 points, a false alarm 1 and a check 0.2. Each check is assumed to resolve today’s uncertainty perfectly. These weights are hypothetical and have no cash value.",
    method: `<p>All four policies see the same ridge estimates. An observed breach needs no further check. The simple rule spends the weekly allowance on the first uncertain day within ±6 people of the Site A limit of 234.</p>
      <p><strong>Q-learning</strong> samples 30,000 episodes from 240 separate training weeks. A table tracks the expected return for checking or waiting, given the weekday, remaining allowance and estimated distance from the limit. Each update combines today’s negative loss with the best available value tomorrow. Friday ends the episode.</p>
      <p><strong>Dynamic programming</strong> works backwards from Friday. It compares the expected loss avoided today, less the check cost, with the expected benefit of waiting. It uses historical frequencies and assumes independent daily risk states. ${file("policy.py", "Training and evaluation code")}</p>`,
    data: "metrics.json",
  },
};

function format(value, [, , places, suffix = ""], mean) {
  // Counts can be fractional only when averaging multiple runs.
  return value.toFixed(places || Number(mean)) + suffix;
}

function chart(task, metric, mean) {
  const rows = results[task].map(([name, primary, average]) => [name, mean ? average : primary]);
  const { metrics } = experiments[task];
  const [, unit] = metrics[metric];
  const values = rows.map(([, row]) => row[metric]);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const resource = task === "policy" && metric === 3;
  return `<p>${unit}. ${resource ? "Compare with weekly loss." : "Lower is better."}</p>
    <div style="display:grid;gap:14px;margin:20px 0">
      ${rows
        .map(([name, row]) => {
          const value = row[metric];
          const lowest = !resource && value === min;
          return `<div>
          <div class="flex" style="justify-content:space-between;gap:10px">
            <span>${name}</span><strong${lowest ? ' class="badge"' : ""}>${format(value, metrics[metric], mean)}</strong>
          </div>
          <div class="bar" aria-hidden="true"><i style="width:${(value / max) * 100}%${lowest ? ";background:var(--forest)" : ""}"></i></div>
        </div>`;
        })
        .join("")}
    </div>`;
}

function table(task, mean) {
  const { metrics, name } = experiments[task];
  return `<div class="scroll" tabindex="0" role="region" aria-label="${name} results">
    <table aria-label="${name} · ${mean ? "Five-seed mean" : "Main run"}">
      <thead><tr><th scope="col">Method</th>${metrics.map(([label]) => `<th scope="col">${label}</th>`).join("")}</tr></thead>
      <tbody>${results[task]
        .map(
          ([label, primary, average]) =>
            `<tr><td>${label}</td>${(mean ? average : primary)
              .map((value, i) => {
                return `<td>${format(value, metrics[i], mean)}</td>`;
              })
              .join("")}</tr>`,
        )
        .join("")}</tbody>
    </table>
  </div>`;
}

export function renderResearch(root) {
  root.innerHTML = `
    <div class="intro">
      <div class="eyebrow">02 &nbsp; / &nbsp; Model tests</div>
      <h1>Which errors matter?</h1>
      <p>Compare lease evidence retrieval and model selection before considering occupancy and energy. The ${link(repo + "/tree/main/research", "saved experiments")} run separately from the decision room.</p>
    </div>
    <div class="panel model" style="margin:0 0 24px">
      <div class="eyebrow">V5 &nbsp; / &nbsp; New UK leases &nbsp; · &nbsp; 9 whole files &nbsp; · &nbsp; 483 pages</div>
      <h2 style="margin:13px 0 5px">Where did the dates go?</h2>
      <p>The Mac reader ranked a date page in the top three for each of six relevant leases. Only three leases retained all their dates. Four dates survived the checks, all read from images.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:18px 28px;margin:22px 0">
        ${[["V4 · Mac 35B",5,1,0,0],["V5 · Mac 35B + vision",7,5,1,4],["V5 · Browser 0.6B",7,3,1,0]].map(([label,scopes,holders,months,dates])=>`<div style="min-width:0">
        <h3>${label}</h3>
        <div style="font-size:27px;margin-top:12px;font-variant-numeric:tabular-nums"><b>${dates} / 10</b> dates</div>
        <div style="height:8px;background:#dde3d9;border-radius:4px;overflow:hidden;margin:7px 0 13px"><div style="background:#216752;width:${dates*10}%;height:100%"></div></div>
        <p>${scopes}/9 exact boundaries<br>${holders}/6 correct holder values<br>${months}/6 minimum notice periods</p></div>`).join("")}
      </div>
      <p>All three readers flagged one of three negative cases as an ordinary tenant right. In a separate two-file challenge, every configuration missed the boundaries and the one calculated date. Check the original before planning a move.</p>
      <div class="key">One independent AI reference reading per file. Dates require an exact scope, day and source page. The 1.7B browser reader was not assessed. ${link(repo + "/blob/main/V5_AUDIT.md", "Methods & failures")} · ${link(repo + "/tree/main/research/v5", "Scores & predictions")}</div>
    </div>
    <div class="panel model" style="margin:0 0 32px">
      <div class="eyebrow">Lease reader &nbsp; / &nbsp; V4 experiments</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:18px 36px;margin-top:16px">
      <div><h3>4 of 8 scopes</h3><p>The first whole-file trial missed two long scans and split two leases. Only two files reached a model. All eight scopes matched on retest. The next two unseen scans yielded one correct scope. A later land lease and headlease both missed exact boundaries. After review both matched, but 35B still missed one period.</p></div>
      <div><h3>9 → 19 first hits</h3><p>In 29 CUAD contracts with target passages, adding the trained ranker improved first place. On nine older leases it fell from nine to eight. Rules remain the default.</p></div>
      <div><h3>203 → 229 IDs</h3><p>4B LoRA chose more correct IDs out of 300 on synthetic data. Fully correct sets fell from 17 to 13 out of 60. The 35B model achieved 263 correct IDs and 35 complete sets. The adapter remains experimental.</p></div>
      </div>
      <div class="key">The first trial used whole PDFs and separate AI reference readings. The document sample was small and selected. ${link(repo + "/blob/main/V4_AUDIT.md", "Reader audit")} · ${file("v4/README.md", "CUAD training")}</div>
    </div>
    <h2>Workplace experiments</h2>
    <div class="flex" style="justify-content:space-between;flex-wrap:wrap;gap:0 16px">
      <div class="segments" role="group" aria-label="Experiment">
        ${Object.entries(experiments)
          .map(
            ([key, t]) =>
              `<button type="button" data-study="${key}" aria-controls="study">${t.name}</button>`,
          )
          .join("")}
      </div>
      <div class="segments" role="group" aria-label="Experiment runs">
        <button type="button" data-mode="main" aria-controls="study">Main run</button>
        <button type="button" data-mode="mean" aria-controls="study">5-seed mean</button>
      </div>
    </div>
    <div id="study">
      <div class="split">
        <div class="panel model">
          <div id="studyTitle"></div>
          <div class="segments" role="group" aria-label="Chart measure" id="measures" style="flex-wrap:wrap;margin:18px 0 0"></div>
          <div id="studyBars" aria-live="polite" aria-atomic="true"></div>
          <div id="studySource" class="key" style="padding:14px 0 0;border-top:1px solid var(--line)"></div>
        </div>
        <aside class="panel" id="studyNote"></aside>
      </div>
      <details class="method"><summary>All measures side by side</summary><div id="studyTable" style="margin-top:16px"></div></details>
      <details class="method"><summary>Training, inputs and limitations</summary><div id="training"></div></details>
    </div>
    <div class="sectionHead">
      <div><h2>One blind lease test</h2><p>Case D · ADC Therapeutics · Exhibit 4.19 · PDF pages 459–491 supplied in advance</p></div>
      <a class="outline" href="${repo}/blob/main/AUDIT.md" target="_blank" rel="noopener noreferrer">Read the audit ↗</a>
    </div>
    <div class="panel model">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:16px 40px">
        <div><div class="eyebrow">Frozen reader · 4cdf603</div>
          <h2 style="margin-top:13px">3 / 4 fields</h2>
          <p>The reader found the tenant, six months’ notice and the £300,000 base fee on p. 488. It missed the operative date on p. 464. The summary on p. 463 could not establish that date.</p></div>
        <div><div class="eyebrow">Same lease · Retrospective</div>
          <h2 style="margin-top:13px">4 / 4 fields</h2>
          <p>After the reader was revised, it also found 28 January 2026 on p. 464. The answer was already known. This rerun adds no new blind evidence.</p></div>
      </div>
      <div class="key" style="padding:14px 0 0;border-top:1px solid var(--line)">Each field required both the correct value and its source page. An AI collaborator prepared independent labels without legal expert review. These checks cannot establish that a break was exercised.</div>
    </div>`;

  let task = "occupancy",
    mean = false,
    metric = 0;
  const get = (selector) => root.querySelector(selector);
  const buttons = (selector) => root.querySelectorAll(selector);
  const press = (button, active) => button.setAttribute("aria-pressed", String(active));

  function drawBars() {
    buttons("[data-measure]").forEach((b) => press(b, Number(b.dataset.measure) === metric));
    get("#studyBars").innerHTML = chart(task, metric, mean);
  }

  function refresh(changeStudy = false) {
    const item = experiments[task];
    const [heading, finding] = item.findings[Number(mean)];
    buttons("[data-study]").forEach((b) => press(b, b.dataset.study === task));
    buttons("[data-mode]").forEach((b) => press(b, (b.dataset.mode === "mean") === mean));
    get("#studyTitle").innerHTML = `<h3>${item.title}</h3><p>${item.scope}</p>`;
    if (changeStudy) {
      metric = 0;
      get("#measures").innerHTML = item.metrics
        .map(
          ([label], i) =>
            `<button type="button" data-measure="${i}" aria-controls="studyBars">${label}</button>`,
        )
        .join("");
      buttons("[data-measure]").forEach(
        (b) =>
          (b.onclick = () => {
            metric = Number(b.dataset.measure);
            drawBars();
          }),
      );
    }
    drawBars();
    get("#studyNote").innerHTML = `
      <div class="eyebrow">${item.source}</div>
      <h3>${heading}</h3><p>${finding}</p><hr>
      <strong>How to read this test</strong><p>${item.limit}</p>
      <p>${file(task === "policy" ? "policy.py" : task === "occupancy" ? "experiments.py" : "bdg2.py", "View the experiment")}</p>`;
    get("#studyTable").innerHTML = table(task, mean);
    get("#studySource").innerHTML = mean
      ? `Mean of seeds 20261216, 101, 202, 303 and 404 · ${file("replicates.csv", "All runs")}`
      : `Seed 20261216 · ${file(item.data, "Saved results")}`;
    get("#training").innerHTML =
      `${item.method}<p>Five runs include the main seed. We average the recorded metrics, giving each run equal weight. They do not provide a confidence interval. ${file("sensitivity.py", "Repeat the runs")} · ${link(repo + "/tree/main/research", "Research files")}</p>`;
  }

  buttons("[data-study]").forEach(
    (b) =>
      (b.onclick = () => {
        task = b.dataset.study;
        refresh(true);
      }),
  );
  buttons("[data-mode]").forEach(
    (b) =>
      (b.onclick = () => {
        mean = b.dataset.mode === "mean";
        refresh();
      }),
  );
  refresh(true);
}
