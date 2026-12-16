import React from "react";
import { paint, Table } from "./views";
const {
  names,
  bands,
  idx,
  nowMonth,
  example,
  summarise,
  trends,
} = require("./progress");
const short = (m) =>
  new Date(m + "-01T12:00:00").toLocaleDateString("en-GB", {
    month: "short",
    year: "2-digit",
  });
const date = (t) =>
  new Date(t).toLocaleString("en-GB", {
    year: "2-digit",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const pct = (n) => (n * 100).toFixed(2) + "%";
const pp = (n) => (n >= 0 ? "+" : "") + n.toFixed(2) + " pp";
const table = (headers, rows) => (
  <div className="scroll">
    <Table headers={headers} rows={rows} />
  </div>
);
const tile = (label, value, sub) => (
  <div className="progressTile">
    {label}
    <b>{value}</b>
    <span>{sub}</span>
  </div>
);
function plot(data, group) {
  const category = group === "band",
    use = group === "use",
    risk = group === "risk";
  const x0 = category ? 88 : 54,
    W = 570 - x0,
    len = data.length,
    span = risk ? len - 1 : idx(data.at(-1).month) - idx(data[0].month);
  const x = (i) =>
    span
      ? x0 + (W * (risk ? i : idx(data[i].month) - idx(data[0].month))) / span
      : x0 + W / 2;
  const top = category
    ? 2
    : use
      ? 100
      : Math.min(
          100,
          Math.max(
            10,
            10 *
              Math.ceil(
                Math.max(...data.flatMap((r) => [r.original, r.candidate])) *
                  10,
              ),
          ),
        );
  const y = (v) => 164 - (140 * v) / top;
  const lines = category
    ? ["band"]
    : use
      ? ["useTenths"]
      : ["original", "candidate"];
  const areaValue = (row) => (category ? row.band : row.useTenths / 10);
  const ticks = [];
  let previous = -100;
  for (let i = 0; i < len; i++) {
    if (
      i !== 0 &&
      i !== len - 1 &&
      (x(i) - previous < 85 || x(len - 1) - x(i) < 85)
    )
      continue;
    if (i > 0 && x(i) - previous < 55) continue;
    ticks.push(i);
    previous = x(i);
  }
  const reader = risk ? "estimate" : "month";
  return (
    <>
      <svg
        className="progressPlot"
        viewBox="0 0 610 205"
        role="img"
        aria-label={
          category
            ? "Self-reported category"
            : use
              ? "Reported utilisation"
              : "Original and candidate probabilities in save order"
        }
      >
        {[0, top / 2, top].map((v) => (
          <React.Fragment key={v}>
            <path d={`M${x0} ${y(v)}H570`} stroke="#d6e4e2" />
            <text x={x0 - 11} y={y(v) + 5} textAnchor="end">
              {category ? bands[v] : v + "%"}
            </text>
          </React.Fragment>
        ))}
        {!risk &&
          data.map(
            (row, i) =>
              i > 0 &&
              idx(row.month) - idx(data[i - 1].month) === 1 && (
                <path
                  key={row.month}
                  d={`M${x(i - 1)} 164V${y(areaValue(data[i - 1]))}L${x(i)} ${y(areaValue(row))}V164Z`}
                  fill="#def5ed"
                />
              ),
          )}
        {lines.map((key, j) => {
          const color = j ? "#8051bc" : "#00786a";
          const value = (i) => data[i][key] * (risk ? 100 : use ? 0.1 : 1);
          return (
            <React.Fragment key={key}>
              {data.map((row, i) => {
                const gap =
                  i > 0 && !risk && idx(row.month) - idx(data[i - 1].month) > 1;
                const tooltip = risk
                  ? date(row.at) + " · " + key + " " + pct(row[key])
                  : row.month +
                    " · " +
                    (category ? bands[row.band] : row.useTenths / 10 + "%");
                return (
                  <React.Fragment key={i}>
                    {i > 0 && !gap && (
                      <path
                        fill="none"
                        stroke={color}
                        strokeWidth="3"
                        strokeDasharray={j ? "7 5" : undefined}
                        d={`M${x(i - 1)} ${y(value(i - 1))} L${x(i)} ${y(value(i))}`}
                      />
                    )}
                    <circle
                      r="5"
                      fill={color}
                      stroke="white"
                      strokeWidth="1.6"
                      cx={x(i)}
                      cy={y(value(i))}
                    >
                      <title>{tooltip}</title>
                    </circle>
                  </React.Fragment>
                );
              })}
            </React.Fragment>
          );
        })}
        {ticks.map((i) => (
          <text key={i} x={x(i)} y="194" textAnchor="middle">
            {risk ? "#" + (i + 1) : short(data[i].month)}
          </text>
        ))}
      </svg>
      <div className="reader" id={reader + "Reader"}>
        <button type="button" aria-label={"Previous " + reader}>
          ‹
        </button>
        <output aria-live="polite" />
        <button type="button" aria-label={"Next " + reader}>
          ›
        </button>
      </div>
    </>
  );
}

function download(file, rows) {
  const a = document.createElement("a");
  a.download = file;
  a.href = URL.createObjectURL(
    new Blob([rows.map((row) => row.join(",")).join("\r\n")], {
      type: "text/csv",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
async function dashboard(api, root, current, tell) {
  const $ = (id) => document.getElementById(id);
  let months = [],
    rows = [],
    sample = false,
    model = "score",
    period = 6,
    metric = "band",
    first = true,
    revision = 0;
  const mock = example();
  async function load() {
    const token = ++revision;
    paint(root, <article>Loading your progress…</article>);
    const [m, r] = await Promise.allSettled([
      api.observations(),
      api.predictions(),
    ]);
    if (!current() || token !== revision) return;
    const failed = m.status === "rejected" || r.status === "rejected";
    if (failed) {
      months = [];
      rows = [];
      paint(
        root,
        <article role="alert">
          <h2>History unavailable</h2>
          <p>
            Some records could not be loaded. Editing and exports are paused
            until both histories are available.
          </p>
          <button id="retry" className="primary">
            Retry
          </button>
        </article>,
      );
      $("retry").onclick = load;
      return;
    }
    months = m.value;
    rows = r.value;
    if (first) {
      sample = api.demo && !rows.length && !months.length;
      if (rows.length) model = rows[0].model;
      first = false;
    }
    refreshDashboard();
  }
  function refreshDashboard() {
    if (!current()) return;
    const cutoff = period ? idx(nowMonth()) - period + 1 : 0;
    const selected = (sample ? mock.months : months)
      .filter((x) => idx(x.month) >= cutoff && idx(x.month) <= idx(nowMonth()))
      .sort((a, b) => idx(a.month) - idx(b.month));
    const recent = (sample ? mock.rows : rows).filter((x) => {
      const d = new Date(x.at);
      return d.getFullYear() * 12 + d.getMonth() >= cutoff;
    });
    const filtered = trends(recent, model);
    const stats = summarise(selected),
      count = selected.length;
    paint(
      root,
      <>
        <div className="between section dashHead">
          <div>
            <small>PERSONAL DASHBOARD</small>
            <h1>My progress</h1>
          </div>
          <div className="actions">
            <select id="period" aria-label="Time window" defaultValue={period}>
              <option value="3">Last 3 months</option>
              <option value="6">Last 6 months</option>
              <option value="12">Last 12 months</option>
              <option value="0">All loaded records</option>
            </select>
            <button id="toggle">{sample ? "My records" : "See example"}</button>
          </div>
        </div>
        {sample ? (
          <div className="sample">
            <b>Fictional example</b> These entries and estimates stay separate
            from your records.
          </div>
        ) : api.demo ? (
          <div className="sample">
            Offline session · Export before reloading. Records are held in
            memory only.
          </div>
        ) : (
          <p className="muted">
            Private account · Most recent 36 check-ins and 50 saved predictions.
            Filters apply to these records.
          </p>
        )}
        <div className="actions section noPrint dashActions">
          <button className="primary" id="add">
            {sample ? "+ Start my check-in" : "+ Add monthly check-in"}
          </button>
          {(count > 0 || filtered.length > 0) && (
            <button id="exportPdf">Create PDF report</button>
          )}
          <a className="link" href="#score">
            Estimate category change →
          </a>
        </div>
        <div id="editor" />
        {stats ? (
          overview(stats, count)
        ) : (
          <article className="empty">
            <small>MONTHLY CHECK-INS</small>
            <h2>No check-ins in this period</h2>
            <p>
              Add a category, payment delay and utilisation for a month.
              Predictions will never be counted as reported changes.
            </p>
          </article>
        )}
        {stats && (
          <div className="trackGrid">
            <article className="monthly">
              <div className="between">
                <small>SELF-REPORTED HISTORY</small>
                <select
                  id="metric"
                  aria-label="Chart metric"
                  defaultValue={metric}
                >
                  <option value="band">Category</option>
                  <option value="use">Utilisation</option>
                </select>
              </div>
              <h2>
                {metric === "band" ? "Credit category" : "Credit utilisation"}
              </h2>
              {plot(selected, metric)}
              <p className="muted">
                {stats.gaps
                  ? stats.gaps +
                    (stats.gaps === 1
                      ? " missing month."
                      : " missing months.") +
                    " Gaps are left open."
                  : "One point per reported month. No numerical CIBIL scores are inferred."}
              </p>
            </article>
            {insights(stats, count)}
          </div>
        )}
        <article className="riskPanel">
          <div className="between">
            <small>MODEL ESTIMATES</small>
            <select
              id="modelFilter"
              aria-label="Model variant"
              defaultValue={model}
            >
              {Object.entries(names).map(([key, name]) => (
                <option key={key} value={key}>
                  {name} ({recent.filter((row) => row.model === key).length})
                </option>
              ))}
            </select>
          </div>
          {riskView(filtered)}
          <div id="predictionWarning" />
        </article>
        {stats && (
          <article>
            <div className="between">
              <h2>Monthly records</h2>
              <button id="exportMonths">Export CSV</button>
            </div>
            {table(
              ["Month", "Category", "Days late", "Use", ""],
              selected
                .slice()
                .reverse()
                .map((row) => [
                  row.month,
                  bands[row.band],
                  row.delay,
                  row.useTenths / 10 + "%",
                  sample ? null : (
                    <>
                      <button className="edit" data-month={row.month}>
                        Edit
                      </button>{" "}
                      <button className="delMonth" data-month={row.month}>
                        Delete
                      </button>
                    </>
                  ),
                ]),
            )}
            <div id="monthWarning" />
          </article>
        )}
        <p className="muted">
          Reports reflect your entries and selected examples. Changes in model
          estimates can result from different inputs. These records do not
          establish a change in creditworthiness.
        </p>
      </>,
    );
    const { inspect } = require("./interaction");
    inspect(
      root.querySelector(".monthly svg"),
      selected,
      (r) =>
        short(r.month) +
        " · " +
        bands[r.band] +
        " · " +
        r.useTenths / 10 +
        "% used",
      "month",
    );
    inspect(
      root.querySelector(".riskPanel svg"),
      filtered,
      (r, i) =>
        "Save " +
        (i + 1) +
        " · Original " +
        pct(r.original) +
        " · Candidate " +
        pct(r.candidate),
      "estimate",
    );
    const refresh = (id) => {
      const y = $(id).getBoundingClientRect().top;
      refreshDashboard();
      $(id).focus({ preventScroll: true });
      scrollBy(0, $(id).getBoundingClientRect().top - y);
    };
    $("period").value = period;
    $("period").onchange = (e) => {
      period = +e.target.value;
      refresh("period");
    };
    $("toggle").onclick = () => {
      sample = !sample;
      refresh("toggle");
    };
    $("modelFilter").value = model;
    $("modelFilter").onchange = (e) => {
      model = e.target.value;
      refresh("modelFilter");
    };
    $("add").onclick = () => {
      if (sample) {
        sample = false;
        refreshDashboard();
      }
      edit();
    };
    if ($("exportPdf")) {
      $("exportPdf").onclick = () => {
        paint(
          $("editor"),
          <article className="section">
            <form id="pdfForm">
              <small>PDF REPORT</small>
              <h2>{sample ? "Fictional example" : "My records"}</h2>
              <p>
                {names[model]} ·{" "}
                {period ? "Last " + period + " months" : "All loaded records"}
              </p>
              <p>
                Monthly check-ins: {count} · Saved estimates: {filtered.length}
              </p>
              <label>
                Optional report name (English letters, numbers, spaces and basic
                punctuation)
                <input
                  type="text"
                  id="alias"
                  autoComplete="off"
                  maxLength={36}
                  placeholder="Student 01"
                />
              </label>
              <p className="muted">
                Generated on this device. The name appears only in the PDF.
                Email and account identifiers are excluded. Keep your copy
                private.
              </p>
              <div className="actions">
                <button className="primary" id="getPDF">
                  Download PDF
                </button>
                <button type="button" id="dismiss">
                  Cancel
                </button>
              </div>
            </form>
          </article>,
        );
        $("dismiss").onclick = () => {
          paint($("editor"), null);
          $("exportPdf").focus();
        };
        $("alias").focus({ preventScroll: true });
        $("editor").scrollIntoView({ block: "center" });
        $("pdfForm").onsubmit = async (e) => {
          e.preventDefault();
          const b = $("getPDF"),
            alias = $("alias").value.trim();
          if (!/^[A-Za-z0-9 .,'_-]{0,36}$/.test(alias))
            return tell(
              "Use English letters, digits, spaces, dots, commas, apostrophes, underscores or hyphens.",
              true,
            );
          b.disabled = true;
          try {
            const bytes = await require("./report").makeReport({
              months: selected,
              rows: filtered,
              stats,
              bands,
              title: names[model],
              alias,
              period,
              sample,
              offline: api.demo,
              metric,
            });
            if (!current() || !b.isConnected) return;
            const a = document.createElement("a");
            a.download =
              (sample ? "Example_" : "") +
              "Credit_progress_" +
              model +
              "_" +
              nowMonth() +
              ".pdf";
            const url = URL.createObjectURL(
              new Blob([bytes], { type: "application/pdf" }),
            );
            a.href = url;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            paint($("editor"), null);
            tell("PDF generated. Check your downloads.");
          } catch {
            if (current())
              tell(
                "Could not create the report. Retry with a shorter period.",
                true,
              );
          } finally {
            b.disabled = false;
          }
        };
      };
    }
    if ($("metric")) {
      $("metric").value = metric;
      $("metric").onchange = (e) => {
        metric = e.target.value;
        refresh("metric");
      };
      $("exportMonths").onclick = () =>
        download((sample ? "Example_" : "") + "Monthly_records.csv", [
          ["Month", "Category", "Signed days late", "Utilisation percent"],
          ...selected.map((r) => [
            r.month,
            bands[r.band],
            r.delay,
            r.useTenths / 10,
          ]),
        ]);
    }
    if ($("exportPred"))
      $("exportPred").onclick = () =>
        download((sample ? "Example_" : "") + "Predictions_" + model + ".csv", [
          [
            "Saved UTC",
            "Model",
            "Original probability",
            "Candidate probability",
          ],
          ...filtered.map((r) => [
            new Date(r.at).toISOString(),
            r.model,
            r.original,
            r.candidate,
          ]),
        ]);
    root
      .querySelectorAll(".edit")
      .forEach(
        (b) =>
          (b.onclick = () =>
            edit(months.find((r) => r.month === b.dataset.month))),
      );
    root
      .querySelectorAll(".delMonth")
      .forEach((b) => (b.onclick = () => remove("months", b.dataset.month, b)));
    root
      .querySelectorAll(".delPred")
      .forEach(
        (b) =>
          (b.onclick = () => remove("results", filtered[+b.dataset.i].id, b)),
      );
  }
  function overview({ first, last, ontime, change, move }, n) {
    return (
      <div className="progressTiles">
        {tile("Latest category", bands[last.band], short(last.month))}
        {tile(
          "Category movement",
          n < 2
            ? "—"
            : move === 0
              ? "Unchanged"
              : (move > 0 ? "Up " : "Down ") + Math.abs(move),
          n < 2 ? "Add another month" : "Since " + short(first.month),
        )}
        {tile("On time or early", ontime + " / " + n, "Reported months")}
        {tile(
          "Latest utilisation",
          last.useTenths / 10 + "%",
          n < 2 ? "One entry" : pp(change) + " since first entry",
        )}
      </div>
    );
  }
  function insights({ first, last, ontime, change }, n) {
    const days = Math.abs(last.delay),
      dayLabel = days === 1 ? " day" : " days";
    const timing =
      last.delay > 0
        ? "The latest payment was " +
          days +
          dayLabel +
          " late. Review the next due date."
        : last.delay < 0
          ? "The latest payment was " + days + dayLabel + " early."
          : "The latest payment was on time.";
    const usage =
      n < 2
        ? "Add another month to compare usage."
        : change === 0
          ? "Utilisation stayed at " + last.useTenths / 10 + "%."
          : "Utilisation " +
            (change > 0 ? "rose" : "fell") +
            " from " +
            first.useTenths / 10 +
            "% to " +
            last.useTenths / 10 +
            "%.";
    return (
      <article className="insights">
        <small>PAYMENT &amp; USAGE</small>
        <h2>What changed?</h2>
        <p>{timing}</p>
        <div className="meter">
          <i style={{ width: (100 * ontime) / n + "%" }} />
        </div>
        <p className="muted">
          {pct(ontime / n)} of reported months were on time or early.
        </p>
        <hr />
        <p>{usage}</p>
        <a className="link" href="#scenarios">
          Explore separate scenarios →
        </a>
      </article>
    );
  }
  function riskView(r) {
    if (!r.length) {
      const route =
        model === "score"
          ? "score"
          : model.startsWith("card")
            ? "card"
            : "core";
      return (
        <>
          <h2>No matching predictions</h2>
          <p>
            Select a different model or save a result from the{" "}
            <a className="link" href={"#" + route}>
              prediction tool
            </a>
            .
          </p>
        </>
      );
    }
    const n = r.length,
      a = r[0],
      b = r.at(-1);
    const row = (key, label) => (
      <div className="tile">
        <span className={"swatch " + key} />
        {label} · latest<b>{pct(b[key])}</b>
        {n === 1
          ? "One save"
          : pp(100 * (b[key] - a[key])) + " since first save"}
      </div>
    );
    return (
      <>
        <h2>{names[model]}</h2>
        <div className="trackGrid">
          <div>
            {plot(r, "risk")}
            <p className="muted">
              Save order, oldest first. Spacing represents saves, not elapsed
              time.
            </p>
          </div>
          <div className="deltas">
            {row("original", "Original")}
            {row("candidate", "Candidate")}
          </div>
        </div>
        <p>
          Each point uses the same model variant. Separate saves may describe
          different applicants or scenarios.
        </p>
        <details id="savedList">
          <summary>
            View {n} saved {n === 1 ? "estimate" : "estimates"}
          </summary>
          <p>
            <button id="exportPred">Export CSV</button>
          </p>
          {table(
            ["Saved", "Original", "Candidate", ""],
            r
              .map((z, i) => [
                date(z.at),
                pct(z.original),
                pct(z.candidate),
                sample ? null : (
                  <button className="delPred" data-i={i}>
                    Delete
                  </button>
                ),
              ])
              .reverse(),
          )}
        </details>
      </>
    );
  }
  function failedWrite(error, b) {
    if (!current() || !b.isConnected) return;
    b.disabled = false;
    const outlet = $("checkin")?.contains(b)
      ? $("checkinWarning")
      : $(
          b.classList.contains("delMonth")
            ? "monthWarning"
            : "predictionWarning",
        );
    const message = error.conflict
      ? "This month changed in another tab. Reload records before editing again. "
      : "Change unconfirmed. Check your connection and reload records to verify. ";
    const previous = $("writeWarning")?.parentElement;
    if (previous && previous !== outlet) paint(previous, null);
    paint(
      outlet,
      <div id="writeWarning" className="notice warning" role="alert">
        {message}
        <button type="button" id="reloadHistory" onClick={load}>
          Reload records
        </button>
      </div>,
    );
    $("writeWarning").scrollIntoView({ block: "center" });
  }
  async function remove(kind, id, b) {
    if (
      !confirm(
        "Delete this " +
          (kind === "months" ? "check-in" : "prediction summary") +
          "? This cannot be undone.",
      )
    )
      return;
    b.disabled = true;
    try {
      await api.remove(
        kind,
        id,
        months.find((r) => r.month === id),
      );
      if (current()) await load();
    } catch (e) {
      failedWrite(e, b);
    }
  }
  function edit(record) {
    const m = record?.month || nowMonth();
    paint(
      $("editor"),
      <article className="section">
        <form id="checkin">
          <small>REPORTED MONTH</small>
          <h2>{record ? "Edit check-in" : "Add a check-in"}</h2>
          <div className="two">
            <label>
              Month
              <input
                id="month"
                type="month"
                required
                min="2000-01"
                max={nowMonth()}
                defaultValue={m}
                disabled={!!record}
              />
            </label>
            <label>
              Reported category
              <select id="bandLog" required defaultValue={record?.band ?? ""}>
                <option value="">Select category</option>
                {bands.map((band, i) => (
                  <option key={band} value={i}>
                    {band}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Days late (negative if early)
              <input
                id="delayLog"
                required
                type="number"
                min="-31"
                max="365"
                defaultValue={record?.delay}
              />
            </label>
            <label>
              Utilisation (%)
              <input
                id="useLog"
                required
                type="number"
                min="0"
                max="100"
                step="0.1"
                defaultValue={record ? record.useTenths / 10 : undefined}
              />
            </label>
          </div>
          <p className="muted">
            One entry per month. Use fictional values.{" "}
            {api.demo
              ? "Entries disappear on refresh."
              : "Saving sends these fields and the update time to your private Firestore profile."}
          </p>
          <div className="actions">
            <button className="primary" id="commit">
              Save check-in
            </button>
            <button type="button" id="cancel">
              Cancel
            </button>
          </div>
        </form>
        <div id="checkinWarning" />
      </article>,
    );
    $("cancel").onclick = () => {
      paint($("editor"), null);
      $("add").focus();
    };
    $(record ? "bandLog" : "month").focus({ preventScroll: true });
    $("editor").scrollIntoView({ block: "center" });
    $("checkin").onsubmit = async (e) => {
      e.preventDefault();
      const month = $("month").value,
        band = +$("bandLog").value,
        delay = +$("delayLog").value,
        useTenths = Math.round(+$("useLog").value * 10);
      if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month) || month > nowMonth())
        return tell("Choose a valid month up to the current month.", true);
      if (!record && months.some((x) => x.month === month))
        return tell(
          "This month already exists. Edit the saved entry instead.",
          true,
        );
      if (!record && months.length >= 36 && month < months.at(-1).month)
        return tell(
          "Only the latest 36 months are displayed. Choose a newer month.",
          true,
        );
      const b = $("commit");
      b.disabled = true;
      try {
        await api.record({ month, band, delay, useTenths }, record);
        if (current()) {
          period = 0;
          await load();
          if (current()) tell("Monthly check-in saved.");
        }
      } catch (e) {
        failedWrite(e, b);
      }
    };
  }
  await load();
}
module.exports = { dashboard };
