import React from "react";
import { paint, Table } from "./views";
const { wire, drawer: menu } = require("./interaction");
const { dashboard } = require("./progressView");
const spec = require("./openapi.json").paths;
const $ = (id) => document.getElementById(id),
  pct = (x) => (100 * x).toFixed(2) + "%",
  pp = (x) => (x > 0 ? "+" : "") + (x * 100).toFixed(2) + " pp",
  money = (x) => "₹" + x.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const paths = {
  progress: "M3 3V21H22M7 17V12M12 17V5M17 17V9",
  home: "M3 10L12 3L21 10V21H14V14H10V21H3Z",
  score: "M3 19L9 11L13 15L21 5M14 5H21V12",
  scenarios: "M3 6H8M12 6H21M3 18H13M17 18H21M8 4H12V8H8ZM13 16H17V20H13Z",
  core: "M3 9L12 3L21 9H3M6 12V18M12 12V18M18 12V18M3 21H21",
  card: "M3 5H21V19H3ZM3 10H21M6 15H10",
  finance:
    "M5 2H19V22H5ZM8 6H16M9 11H10M14 11H15M9 15H10M14 15H15M9 19H10M14 19H15",
  budget: "M3 6H20V20H3ZM3 6L16 2V6M21 11H14V15H21Z",
  research: "M3 4H9L12 6L15 4H21V19H15L12 21L9 19H3ZM12 6V21",
  account: "M4 21C4 12 20 12 20 21M17 8A5 5 0 1 1 7 8A5 5 0 1 1 17 8",
};
const icon = (k) => (
  <svg
    className="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={paths[k]} />
  </svg>
);
const pages = {
  home: ["Overview"],
  progress: ["My progress"],
  score: [
    "Credit movement",
    "Estimate next-month category changes from three months of history.",
  ],
  scenarios: [
    "What-if simulator",
    "Compare payment timing and utilisation across four scenarios.",
  ],
  core: ["Loan review", "Compare two estimates of repayment difficulty."],
  card: [
    "Card default",
    "Review six months of card activity and the next-month estimate.",
  ],
  finance: [
    "EMI planner",
    "Compare terms, interest and a one-time prepayment.",
  ],
  budget: [
    "Monthly budget",
    "Test two proposed instalments against a fall in income.",
  ],
  research: [
    "Research library",
    "Explore the data, model comparisons and test evidence.",
  ],
  account: ["My account"],
};
const names = {
  band: "Current category",
  prev: "Previous category",
  delay: "Days late now",
  d1: "Days late last month",
  d2: "Days late two months ago",
  util: "Use now (%)",
  u1: "Use last month (%)",
  u2: "Use two months ago (%)",
  months: "Credit history (months)",
  debt: "Debt / annual income (%)",
  emi: "EMI / take-home pay (%)",
  loans: "Loan count",
  queries: "Credit enquiries",
  late: "Late payments",
  minimum: "Minimum payment code",
  mix: "Credit mix",
  prior: "Days late last month",
  past: "Use last month (%)",
  goal: "Target use (%)",
  income: "Reported income",
  credit: "Requested credit",
  annuity: "Recorded annuity",
  years: "Employment years",
  contract: "Contract",
  priceMissing: "Missing price",
  s2: "External score 2",
  s3: "External score 3",
  limit: "Card limit",
  essentials: "Essential costs (₹)",
  existing: "Existing EMIs (₹)",
  reserve: "Reserve (₹)",
  drop: "Income drop (%)",
  emiA: "EMI A (₹)",
  emiB: "EMI B (₹)",
  principal: "Principal (₹)",
  rate: "Annual rate (%)",
  monthsA: "Term A (months)",
  monthsB: "Term B (months)",
  after: "After EMI number",
  extra: "Extra payment (₹)",
};
const categories = ["Poor", "Standard", "Good"],
  choices = {
    band: categories,
    prev: categories,
    minimum: ["No", "Yes", "NM / unknown"],
    mix: ["Bad", "Standard", "Good", "Unknown"],
    contract: ["Cash", "Revolving"],
    priceMissing: ["No", "Yes"],
  };
const models = {
  core: {
    core: "Application",
    expanded: "Expanded",
    external: "External benchmark",
  },
  card: { card: "Full model", card_ratio: "Ratios only" },
};
const titles = [
  "Source audit",
  "Data preparation",
  "Exploratory analysis",
  "Feature engineering",
  "Category model",
  "Repayment models",
  "Optimisation",
  "Explainable AI",
];
const table = (headers, rows) => <Table headers={headers} rows={rows} />;
const tile = (name, value) => (
  <div className="tile">
    {name}
    <b>{value}</b>
  </div>
);
const pair = (left, right) => (
  <div className="two tiles">
    {left}
    {right}
  </div>
);
const note = (message, warning = false) => (
  <div className={warning ? "notice warning" : "notice"}>{message}</div>
);
const bar = (name, f, alternate = false) => (
  <>
    <div className="between">
      <span>{name}</span>
      <b>{pct(f)}</b>
    </div>
    <div className={alternate ? "meter alt" : "meter"}>
      <i style={{ width: 100 * f + "%" }} />
    </div>
  </>
);
const op = (path) =>
  spec["/v1/" + path].post.requestBody.content["application/json"];
function NumberField({ name, schema, value, id, accessibleName }) {
  return (
    <label>
      {name}
      <input
        type="number"
        id={"f_" + id}
        required
        min={schema.minimum}
        max={schema.maximum}
        step={schema.multipleOf}
        defaultValue={value}
        aria-label={accessibleName}
        style={accessibleName ? { minWidth: 76 } : undefined}
      />
    </label>
  );
}
function Fields({ path, values }) {
  const schema = op(path).schema.properties;
  return (
    <>
      <div className="pair">
        {Object.entries(schema)
          .filter(
            ([key, field]) => field.type !== "array" && key !== "schedule",
          )
          .map(([key, field]) => {
            const name =
              key === "income" && ["budget", "finance"].includes(path)
                ? "Take-home income (₹)"
                : names[key];
            const options = choices[key];
            if (!options)
              return (
                <NumberField
                  key={key}
                  name={name}
                  schema={field}
                  value={values[key]}
                  id={key}
                />
              );
            return (
              <label key={key}>
                {name}
                <select required id={"f_" + key} defaultValue={values[key]}>
                  {values[key] === "" && (
                    <option value="" disabled>
                      Choose a value
                    </option>
                  )}
                  {options.map((value, index) => (
                    <option value={index} key={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
      </div>
      {schema.status && (
        <div className="scroll">
          <Table
            headers={["Month", "Status", "Bill", "Paid"]}
            rows={Array.from({ length: 6 }, (_, i) => [
              i === 0 ? "Latest" : "−" + i,
              ...["status", "bills", "paid"].map((key) => (
                <NumberField
                  key={key}
                  schema={schema[key].items}
                  value={values[key][i]}
                  id={key + i}
                  accessibleName={key + " month " + (i + 1)}
                />
              )),
            ])}
          />
        </div>
      )}
    </>
  );
}
function read(path) {
  const x = {};
  for (const [k, s] of Object.entries(op(path).schema.properties))
    x[k] =
      k === "schedule"
        ? 1
        : s.type === "array"
          ? Array.from({ length: 6 }, (_, i) => +$("f_" + k + i).value)
          : +$("f_" + k).value;
  return x;
}
function BalanceChart({ data }) {
  const a = data.planA,
    b = data.planB,
    n = Math.max(a.months, b.months),
    principal = a.rows_paise[0].opening;
  const points = (plan) =>
    "48,18 " +
    plan.rows_paise
      .map(
        (r) =>
          48 +
          (364 * r.month) / n +
          "," +
          (18 + 146 * (1 - r.close / principal)),
      )
      .join(" ");
  return (
    <svg
      className="chart"
      viewBox="0 0 430 212"
      role="img"
      aria-label="Remaining principal by month for Plans A and B"
    >
      <g fill="#c3e1dc" fontSize="11">
        {[0, 0.5, 1].map((f) => (
          <React.Fragment key={f}>
            <path stroke="#386165" d={`M48 ${18 + 146 * f}h364`} />
            <text x="0" y={22 + 146 * f}>
              {100 - 100 * f}%
            </text>
          </React.Fragment>
        ))}
        <polyline
          stroke="#f6c572"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          points={points(b)}
        />
        <polyline
          stroke="#83f5ce"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          points={points(a)}
        />
        <text x="48" y="183">
          Start
        </text>
        <text x="412" y="183" textAnchor="end">
          Month {n}
        </text>
        <text x="48" y="206" fill="#83f5ce">
          ● Plan A · {a.months} months
        </text>
        <text x="245" y="206" fill="#f6c572">
          ● Plan B · {b.months} months
        </text>
      </g>
    </svg>
  );
}
function home(d) {
  const a = d.planA,
    b = d.planB;
  return (
    <>
      <div className="section">
        <small>WORKSPACE OVERVIEW</small>
        <h1>Explore your options</h1>
        <p className="muted">
          Start with a fictional example, then change the inputs to compare
          outcomes.
        </p>
      </div>
      <div className="hero">
        <div>
          <small>LOAN EXAMPLE　/　₹5,00,000 AT 10%</small>
          <h2>What does a lower EMI cost?</h2>
          <p>
            Extending the term from 60 to 84 months reduces the monthly payment
            by <b>{money(a.emi_rupees - b.emi_rupees)}</b> and adds{" "}
            <b>{money((b.interest_paise - a.interest_paise) / 100)}</b> in
            interest.
          </p>
          <a href="#finance" id="explore">
            Compare plans　→
          </a>
        </div>
        <div>
          <p className="muted">Principal remaining · % of original loan</p>
          <BalanceChart data={d} />
        </div>
      </div>
      <div className="between section">
        <h2>Analysis tools</h2>
        <a href="#research" className="link">
          View research →
        </a>
      </div>
      <div className="tools">
        {["score", "scenarios", "core", "card", "finance", "budget"].map(
          (k) => (
            <a className="feature" href={"#" + k} key={k}>
              <span className="arrow">→</span>
              {icon(k)}
              <h3>{pages[k][0]}</h3>
              <p>{pages[k][1]}</p>
            </a>
          ),
        )}
      </div>
    </>
  );
}
function renderPrediction(d, e, review) {
  const score = d.model === "score",
    key = score
      ? "improve"
      : d.model.startsWith("card")
        ? "default"
        : "difficulty",
    a = d.original,
    b = d.candidate;
  const title = score
    ? "Next-month category"
    : key === "difficulty"
      ? "Repayment difficulty"
      : "Next-month card default";
  const labels = {
    improve: "Improvement",
    stable: "Stable",
    decline: "Decline",
    difficulty: "Difficulty",
    default: "Default",
  };
  const head = score
    ? "Most likely · " + labels[a.most_likely]
    : a.flag !== b.flag
      ? "The models disagree"
      : a.flag
        ? "Both models flag this case"
        : "Neither model flags this case";
  const orig = e.original.find((c) => c.target === key),
    alt = e.candidate.find((c) => c.target === key);
  const reference = op("explain/" + d.model).example.reference;
  return (
    <>
      <article>
        <small>{title.toUpperCase()}</small>
        <h2>{head}</h2>
        {pair(
          tile("Original · " + labels[key], pct(a.probability[key])),
          tile("Candidate · " + labels[key], pct(b.probability[key])),
        )}
        {score ? (
          <>
            {table(
              ["Category", "Original", "Candidate"],
              Object.keys(a.probability).map((k) => [
                labels[k],
                pct(a.probability[k]),
                pct(b.probability[k]),
              ]),
            )}
            {note(
              "Weighted alerts · " +
                labels[a.weighted_alert] +
                " / " +
                labels[b.weighted_alert] +
                ". Alert weights change the label only. The estimates describe category changes, not CIBIL points.",
            )}
          </>
        ) : (
          <>
            {bar("Original", a.probability[key])}
            {bar("Candidate", b.probability[key], true)}
            {note(
              "Study cutoffs · " +
                pct(a.study_cutoff) +
                " / " +
                pct(b.study_cutoff) +
                ". " +
                (review?.next || "A flag is for research review only."),
              a.flag || b.flag,
            )}
          </>
        )}
        {review?.near_edge?.length
          ? note(
              "Inputs near the edge of the training range · " +
                review.near_edge.join(", "),
              true,
            )
          : null}
        <div className="actions">
          <button id="save">Save summary</button>
          <span id="saveNext" hidden />
          {score && <button id="useScore">Try what-if scenarios →</button>}
        </div>
      </article>
      <article>
        <small>EXPLANATION　/　{labels[key].toUpperCase()}</small>
        <h2>What changed from the reference?</h2>
        {table(
          ["Input group", "Original", "Candidate"],
          [
            ["Reference", pct(orig.reference), pct(alt.reference)],
            ...Object.keys(orig.contributions).map((n) => [
              n,
              pp(orig.contributions[n]),
              pp(alt.contributions[n]),
            ]),
          ],
        )}
        <p className="muted">
          Grouped Shapley values show differences in percentage points (pp) from
          a fixed fictional profile. They do not establish causes.
        </p>
        <details>
          <summary>Reference inputs</summary>
          {table(
            ["Field", "Value"],
            Object.entries(reference).map(([k, v]) => [
              names[k] || k,
              choices[k]?.[v] ?? (Array.isArray(v) ? v.join(", ") : v),
            ]),
          )}
        </details>
      </article>
    </>
  );
}
function renderScenarios(d) {
  const i = d.focus === "stable" ? 1 : 2,
    labels = ["Repeat", "On time", "Lower use", "Both"],
    end = d.scenarios[3],
    focus = i === 1 ? "Stability" : "Improvement";
  return (
    <>
      <article>
        <small>BOTH CHANGES　/　{focus.toUpperCase()}</small>
        <h2>{focus} after the simulated cycle</h2>
        {pair(
          tile("Original · change", pp(end.change[0])),
          tile("Candidate · change", pp(end.change[1])),
        )}
        {table(
          ["Scenario", "Original", "Candidate", "Rows"],
          d.scenarios.map((r, j) => [
            labels[j],
            pct(r.original[i]),
            pct(r.candidate[i]),
            r.training_windows + (r.sparse ? "*" : ""),
          ]),
        )}
        {note(
          end.directions_disagree
            ? "The two models disagree on the direction of change."
            : d.caution,
          end.directions_disagree,
        )}
        <p className="muted">
          * Fewer than 30 similar training windows. Category is held fixed
          through the hypothetical cycle. For Good, the highest category, we
          show stability.
        </p>
        <h3>Original model · all outcomes</h3>
        {table(
          ["Scenario", "Decline", "Stable", "Improve"],
          d.scenarios.map((r, j) => [labels[j], ...r.original.map(pct)]),
        )}
      </article>
      <article>
        <small>CHECKLIST</small>
        {d.checklist.map((x) => (
          <p key={x}>• {x}</p>
        ))}
      </article>
    </>
  );
}
function budget(d) {
  const [a, b] = d.offers,
    shortfall = [a, b].some((o) => o.stress < 0);
  return (
    <article>
      <small>MONTHLY BUDGET</small>
      <h2>{money(d.free)} before the new EMI</h2>
      {pair(
        tile("A · after income drop", money(a.stress)),
        tile("B · after income drop", money(b.stress)),
      )}
      {table(
        ["Monthly figures", "Plan A", "Plan B"],
        [
          ["New EMI", money(a.emi), money(b.emi)],
          ["EMIs / income", pct(a.share), pct(b.share)],
          ["Remaining now", money(a.left), money(b.left)],
          ["After drop", money(a.stress), money(b.stress)],
        ],
      )}
      {note(
        "Income loss · " +
          money(d.loss) +
          ". " +
          (shortfall
            ? "A negative balance indicates a shortfall after your reserve."
            : "Both options cover the planned reserve under this scenario."),
        shortfall,
      )}
    </article>
  );
}
function finance(d) {
  const a = d.planA,
    b = d.planB,
    c = d.prepaidA;
  return (
    <>
      <article>
        <small>FIXED-RATE COMPARISON</small>
        <h2>Monthly instalments</h2>
        {pair(
          tile("Plan A", money(a.emi_rupees)),
          tile("Plan B", money(b.emi_rupees)),
        )}
        {table(
          ["Loan costs", "A", "B"],
          [
            [
              "Interest",
              money(a.interest_paise / 100),
              money(b.interest_paise / 100),
            ],
            [
              "Total paid",
              money(a.total_paise / 100),
              money(b.total_paise / 100),
            ],
            [
              "Principal limit",
              ...["A", "B"].map((k) =>
                money(d.limits_rupees_now_then_stressed[k][0]),
              ),
            ],
            [
              "After drop",
              ...["A", "B"].map((k) =>
                money(d.limits_rupees_now_then_stressed[k][1]),
              ),
            ],
          ],
        )}
        <p className="muted">
          Limits use all available funds after expenses, EMIs and reserve. They
          do not indicate lender approval.
        </p>
        {[a, b].map((p, i) => (
          <React.Fragment key={i}>
            <b>Plan {i ? "B" : "A"}</b> · Principal{" "}
            {pct(1 - p.interest_paise / p.total_paise)} / Interest{" "}
            {pct(p.interest_paise / p.total_paise)}
            <div className="stripe">
              <i
                style={{
                  width: 100 * (1 - p.interest_paise / p.total_paise) + "%",
                }}
              />
              <i style={{ flex: 1 }} />
            </div>
          </React.Fragment>
        ))}
        <h3>Plan A with prepayment</h3>
        {note(
          money(c.extra_paise / 100) +
            " applied. Interest savings of " +
            money(d.saved_interest_paise / 100) +
            " and " +
            d.saved_months +
            " months saved. Remaining in the extra payment month if funded from monthly income · " +
            money(d.extra_month_remaining_paise / 100) +
            ".",
          d.extra_month_remaining_paise < 0,
        )}
        <button id="useBudget">Review these EMIs →</button>
      </article>
      {budget(d.budget_rupees)}
      <article>
        <h2>Monthly schedule</h2>
        <select aria-label="Schedule" id="plan">
          <option value="planA">Plan A</option>
          <option value="planB">Plan B</option>
          <option value="prepaidA">Plan A with prepayment</option>
        </select>
        <div id="rows" className="scroll" />
        <button id="csv">Download CSV</button>
      </article>
    </>
  );
}
const guides = {
  score:
    "Enter three months of history. Use negative days for early payments. Debt is divided by annual income, EMI by monthly take-home pay.",
  core: "Use Home Credit study units and reporting periods. Keep the annuity separate from Indian EMI figures.",
  card: "Enter six months, newest first. Use the same currency for all amounts. Negative bills are allowed.",
  scenarios:
    "Enter two observed months. The target must be at or below current utilisation. Use 20.2–49.5% for this dataset.",
  budget:
    "Use whole rupees per month. Exclude EMIs from essential costs. Only one new EMI is counted at a time.",
  finance:
    "Enter annual interest as a percentage. The extra payment follows a Plan A instalment. No fees, taxes or rate changes are included. Monthly amounts are in rupees.",
};
const objName = {
  score: "Estimate movement",
  core: "Review loan",
  card: "Estimate default risk",
  budget: "Compare budgets",
  finance: "Calculate EMI",
  scenarios: "Compare scenarios",
};
let adapter,
  epoch = 0,
  transfer = null,
  session = [],
  timer;
function tell(s, bad = false) {
  clearTimeout(timer);
  $("message").hidden = !s;
  $("message").textContent = s;
  $("message").className = bad ? "bad" : "";
  timer = setTimeout(() => ($("message").hidden = true), 4500);
}
function schedule(d) {
  const data = () => d[$("plan").value].rows_paise;
  const headers = [
    "Month",
    "Opening",
    "Principal",
    "Interest",
    "Extra",
    "Payment",
    "Closing",
  ];
  const draw = () => {
    paint(
      $("rows"),
      table(
        headers,
        data().map((r) => [
          r.month,
          ...Object.values(r)
            .slice(1)
            .map((x) => money(x / 100)),
        ]),
      ),
    );
    $("rows").scrollTop = 0;
  };
  $("plan").onchange = draw;
  draw();
  $("csv").onclick = () => {
    const csv = [
      headers.join(","),
      ...data().map((r) =>
        [
          r.month,
          ...Object.values(r)
            .slice(1)
            .map((x) => (x / 100).toFixed(2)),
        ].join(","),
      ),
    ].join("\r\n");
    const a = document.createElement("a");
    a.download = $("plan").value + ".csv";
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}
function launch(k, model = k, initial = null, draft = null) {
  let edited = !!draft;
  const prediction = ["score", "core", "card"].includes(k),
    path = prediction ? "predict/" + model : k,
    example = op(path).example;
  const select = models[k];
  paint(
    $("canvas"),
    <>
      <div className="section">
        <small>ANALYSIS TOOLS</small>
        <h1>{pages[k][0]}</h1>
        <p>{pages[k][1]}</p>
      </div>
      <div className="cols">
        <form id="fields">
          <small>
            INPUTS　/　
            {draft
              ? "EDITED CASE"
              : initial
                ? "TRANSFERRED"
                : "FICTIONAL EXAMPLE"}
          </small>
          <p className="muted guide">{guides[k]}</p>
          {select && (
            <label>
              Model variant
              <select id="variant" defaultValue={model}>
                {Object.entries(select).map(([key, label]) => (
                  <option value={key} key={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Fields path={path} values={initial || example} />
          <div className="actions">
            <button id="go" className="primary">
              {objName[k]}
            </button>
            <button type="button" id="restore">
              Reset example
            </button>
          </div>
        </form>
        <div id="results" tabIndex={-1} aria-live="polite" />
      </div>
    </>,
  );
  if (select)
    $("variant").onchange = () => {
      const m = $("variant").value;
      if (!edited) return launch(k, m);
      // Store a local draft across variants. A missing number must never become zero.
      const held = { ...draft };
      for (const [f, s] of Object.entries(op(path).schema.properties)) {
        const value = (id) => ($(id).value === "" ? "" : Number($(id).value));
        held[f] =
          s.type === "array"
            ? Array.from({ length: 6 }, (_, i) => value("f_" + f + i))
            : value("f_" + f);
      }
      const inputs = Object.fromEntries(
        Object.keys(op("predict/" + m).schema.properties).map((f) => [
          f,
          held[f] ?? "",
        ]),
      );
      launch(k, m, inputs, held);
      $("variant").focus({ preventScroll: true });
    };
  $("restore").onclick = () => launch(k, model);
  const dest = $("results");
  const invalidate = () => {
    epoch++;
    paint(
      dest,
      note("Inputs changed. Run the calculation to refresh this result."),
    );
    $("go").disabled = false;
  };
  $("fields").oninput = (e) => {
    if (e.target.id !== "variant") {
      edited = true;
      invalidate();
    }
  };
  async function run(user) {
    if (!$("fields").checkValidity()) {
      invalidate();
      $("fields").reportValidity();
      return;
    }
    const id = ++epoch,
      x = read(path),
      api = adapter.call;
    const showError = (msg) =>
      paint(
        dest,
        <div className="notice warning" role="alert">
          {msg}
        </div>,
      );
    paint(dest, note("Calculating…"));
    $("go").disabled = true;
    try {
      if (k === "scenarios" && x.goal > x.util)
        throw Error("Choose a utilisation target at or below current use.");
      if (k === "finance" && x.after > x.monthsA)
        throw Error("Choose a prepayment month within Plan A.");
      const review = model === "core" ? await api("review", x) : null;
      if (id !== epoch) return;
      if (review?.screen === "unsupported") {
        showError(
          "Estimate withheld. Check source units for " +
            review.outside.join(", ") +
            ".",
        );
        return;
      }
      const [d, exp] = await Promise.all([
        api(path, x),
        prediction
          ? api("explain/" + model, {
              profile: x,
              reference: op("explain/" + model).example.reference,
            })
          : null,
      ]);
      if (id !== epoch) return;
      paint(
        dest,
        prediction
          ? renderPrediction(d, exp, review)
          : k === "finance"
            ? finance(d)
            : k === "budget"
              ? budget(d)
              : renderScenarios(d),
      );
      if (prediction) {
        const key =
          model === "score"
            ? "improve"
            : model.startsWith("card")
              ? "default"
              : "difficulty";
        const btn = $("save");
        btn.textContent = adapter.demo
          ? "Save in this session"
          : "Save to my account";
        const item = {
          model,
          original: d.original.probability[key],
          candidate: d.candidate.probability[key],
        };
        btn.onclick = async () => {
          btn.disabled = true;
          try {
            await adapter.save(item);
            if (id !== epoch) return;
            btn.textContent = "Saved";
            $("saveNext").hidden = false;
            paint(
              $("saveNext"),
              <a href="#progress" className="link">
                My progress →
              </a>,
            );
          } catch {
            if (id !== epoch) return;
            btn.disabled = false;
            tell(
              "Save unconfirmed. Retry this result after reconnecting.",
              true,
            );
          }
        };
        if (k === "score")
          $("useScore").onclick = () => {
            if (
              [x.util, x.u1].some((v) => v < 20.2 || v > 49.5) ||
              x.months > 400
            ) {
              tell(
                "The simulator needs use from 20.2 to 49.5% and a history of at most 400 months.",
                true,
              );
              return;
            }
            const y = { ...op("scenarios").example };
            for (const f in y) if (f in x) y[f] = x[f];
            transfer = {
              ...y,
              prior: x.d1,
              past: x.u1,
              goal: Math.max(20.2, +(x.util - 5).toFixed(1)),
            };
            location.hash = "scenarios";
          };
      }
      if (k === "finance") {
        schedule(d);
        $("useBudget").onclick = () => {
          const [a, b] = d.budget_rupees.offers;
          transfer = {
            income: x.income,
            essentials: x.essentials,
            existing: x.existing,
            reserve: x.reserve,
            drop: x.drop,
            emiA: a.emi,
            emiB: b.emi,
          };
          location.hash = "budget";
        };
      }
    } catch (e) {
      if (epoch === id) showError(e.message);
    } finally {
      if (id === epoch) {
        $("go").disabled = false;
        if (user && innerWidth <= 1100) {
          dest.focus({ preventScroll: true });
          dest.scrollIntoView({ block: "start" });
        }
      }
    }
  }
  $("fields").onsubmit = (e) => {
    e.preventDefault();
    run(true);
  };
  if (draft)
    paint(
      dest,
      note(
        "Model changed. Complete any blank fields and run the calculation to review this case.",
      ),
    );
  else run(false);
}
function library() {
  paint(
    $("canvas"),
    <>
      <small>RESEARCH LIBRARY</small>
      <h1>Evidence and methods</h1>
      <p>
        Open an original interactive study report. Examples in these reports
        stay separate from your workspace.
      </p>
      <label>
        Study report
        <select id="report">
          {titles.map((title, i) => (
            <option value={i + 1} key={title}>
              0{i + 1} · {title}
            </option>
          ))}
        </select>
      </label>
      <iframe sandbox="allow-scripts" title="Study report" id="paper" />
    </>,
  );
  const display = () => adapter.report($("paper"), +$("report").value);
  $("report").onchange = display;
  display();
}
async function navigate(initial = false) {
  if (!adapter) return;
  const hash = location.hash.slice(1) || "progress",
    k = Object.hasOwn(pages, hash) ? hash : "home",
    id = ++epoch;
  menu(false);
  tell("");
  scrollTo(0, 0);
  if (initial !== true) $("main").focus({ preventScroll: true });
  $("crumb").textContent =
    adapter.demo && k === "account" ? "Session saves" : pages[k][0];
  $("profile").hidden = k !== "account";
  $("canvas").hidden = k === "account";
  paint($("canvas"), null);
  for (const a of $("nav").querySelectorAll("a")) {
    if (a.hash === "#" + k) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  const init = transfer;
  transfer = null;
  if (k === "progress")
    return dashboard(adapter, $("canvas"), () => id === epoch, tell);
  if (k === "account") {
    if (adapter.demo) drawSaved();
    else
      await adapter
        .history()
        .catch(() => tell("Could not load saved summaries.", true));
    return;
  }
  if (k === "research") return library();
  if (k !== "home") return launch(k, k, init);
  paint($("canvas"), "Preparing the example…");
  try {
    const d = await adapter.call("finance", {
      ...op("finance").example,
      schedule: 1,
    });
    if (epoch === id) paint($("canvas"), home(d));
  } catch (e) {
    if (epoch === id)
      require("./views").failure($("canvas"), e.message, () => navigate());
  }
}
function drawSaved() {
  $("hello").textContent = "Session summaries";
  document.querySelector("#profile article").hidden = true;
  document.querySelector("#profile .cols").style.gridTemplateColumns = "1fr";
  paint(
    $("history"),
    <>
      {note(
        "Offline demo. Closing or refreshing this page clears the list. The connected version supports verified accounts.",
      )}
      {session.map((entry, i) => (
        <div className="between" key={entry.id}>
          <span>
            {entry.model} ·{" "}
            {entry.model === "score"
              ? "Improve"
              : entry.model.startsWith("card")
                ? "Default"
                : "Difficulty"}{" "}
            · {pct(entry.original)} / {pct(entry.candidate)}
          </span>
          <button
            onClick={() => {
              session.splice(i, 1);
              drawSaved();
            }}
          >
            Remove
          </button>
        </div>
      ))}
    </>,
  );
}
function start(service) {
  adapter = service;
  $("app").hidden = false;
  $("signin").hidden = true;
  $("badge").textContent = service.badge;
  if (service.demo) {
    let log = [],
      counter = 0;
    service.save = async (r) => {
      session.unshift({ ...r, at: Date.now(), id: String(++counter) });
      session = session.slice(0, 50);
    };
    service.predictions = async () => session.slice();
    service.observations = async () => log.slice();
    service.record = async (r) => {
      log = [r, ...log.filter((x) => x.month !== r.month)]
        .sort((a, b) => b.month.localeCompare(a.month))
        .slice(0, 36);
    };
    service.remove = async (kind, id) => {
      if (kind === "months") log = log.filter((x) => x.month !== id);
      else session = session.filter((x) => x.id !== id);
    };
  }
  require("./views").navigation(pages, paths, service.demo);
  $("nav").onclick = (e) => {
    if (e.target.closest("a")) menu(false);
  };
  $("menu").onclick = () => menu(!$("side").classList.contains("open"));
  wire();
  $("skip").onclick = (e) => {
    e.preventDefault();
    $("main").focus();
  };
  $("print").onclick = () => window.print();
  window.onhashchange = navigate;
  navigate(true);
}
function stop() {
  adapter = null;
  epoch++;
  transfer = null;
  paint($("canvas"), null);
  $("app").hidden = true;
  $("signin").hidden = false;
  menu(false);
}
module.exports = { start, stop, tell };
