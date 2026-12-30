import {
  CalendarCheck2,
  LogOut,
  CircleCheck,
  Clock3,
  Timer,
} from "lucide-react";
import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  analyse,
  clock,
  columns,
  conditions,
  consolidate,
  dayCount,
  defaults,
  exportTable,
  groups,
  parseFile,
  seconds,
  serialize,
  summaryHeader,
} from "./analysis";
import type { Row, Source } from "./analysis";
import type { Drill } from "./ComparisonView";
const Charts = React.lazy(() =>
  import("./charts").then((module) => ({ default: module.Charts })),
);
import "./style.css";

const clean = {
  employee: "",
  file: "",
  month: "",
  from: "",
  to: "",
  status: "",
  search: "",
  card: "",
  selected: [] as string[],
  all: false,
};
const colors = [
  "bg-amber-100 text-amber-900",
  "bg-blue-100 text-blue-900",
  "bg-rose-100 text-rose-900",
];
function download(name: string, data: string) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", data], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function App() {
  const [files, setFiles] = useState<Source[]>([]),
    [rules, setRules] = useState(defaults),
    [f, setF] = useState(clean);
  const [page, setPage] = useState(0),
    [sort, setSort] = useState("date"),
    [desc, setDesc] = useState(false),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  const [scope, setScope] = useState("Filtered records"),
    [drag, setDrag] = useState(false);
  const [view, setView] = useState<"overview" | "records">("overview");
  const [drill, setDrill] = useState<Drill | null>(null);
  const openChart = (next: Drill) => {
    setF((v) => (v.card ? { ...v, card: "" } : v));
    setDrill(next);
    setPage(0);
    setView("records");
    requestAnimationFrame(() =>
      document.getElementById("record-heading")?.focus(),
    );
  };
  const showRecords = (patch: Partial<typeof clean>) => {
    change(patch);
    setView("records");
  };
  const input = useRef<HTMLInputElement>(null);
  const change = (patch: Partial<typeof clean>) => {
    setDrill(null);
    setF((v) => ({ ...v, ...patch }));
    setPage(0);
  };
  async function add(list: FileList | null) {
    if (!list?.length || busy) return;
    setBusy(true);
    const additions: Source[] = [],
      errors: string[] = [];
    for (const file of Array.from(list)) {
      try {
        if (!/\.csv$/i.test(file.name)) throw Error("Expected a CSV file");
        additions.push(
          parseFile(await file.text(), crypto.randomUUID(), file.name),
        );
      } catch (e) {
        errors.push(file.name + " — " + String(e));
      }
    }
    setFiles((v) => [...v, ...additions]);
    setNote(errors.join(" · "));
    setBusy(false);
    if (input.current) input.current.value = "";
  }
  const rows = useMemo(
    () => analyse(consolidate(files), rules),
    [files, rules],
  );
  const names = useMemo(
    () => new Map(files.map((s) => [s.id, s.name])),
    [files],
  );
  const chartSources = useMemo(
    () => (f.file ? new Map([[f.file, names.get(f.file) ?? f.file]]) : names),
    [names, f.file],
  );
  const base = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!f.employee || r.identity === f.employee) &&
          (!f.file || r.sources.includes(f.file)) &&
          (!f.month || r.date.startsWith(f.month)) &&
          (!f.from || r.date >= f.from) &&
          (!f.to || (!!r.date && r.date <= f.to)) &&
          (!f.status || r.status === f.status) &&
          (!f.search ||
            [
              r.employee,
              ...r.sources.map((s) => names.get(s)),
              ...r.raw,
              ...r.tags,
              ...r.issues,
            ]
              .join(" ")
              .toLowerCase()
              .includes(f.search.toLowerCase())) &&
          (!f.selected.length ||
            (f.all
              ? f.selected.every((c) => r.tags.includes(c))
              : f.selected.some((c) => r.tags.includes(c)))),
      ),
    [rows, f],
  );
  const cards: {
    title: string;
    test: (r: Row) => boolean;
    kind?: "days" | "avg";
    field?: "arrival" | "departure" | "stay";
    den?: boolean;
  }[] = [
    { title: "Total records", test: () => true },
    { title: "Recorded attendance", test: (r) => r.valid, kind: "days" },
    {
      title: "Late arrivals",
      test: (r) => r.tags.includes(conditions[0]),
      kind: "days",
      den: true,
    },
    {
      title: "Early departures",
      test: (r) => r.earlyDeparture,
      kind: "days",
      den: true,
    },
    {
      title: "Short stay",
      test: (r) => r.tags.includes(conditions[2]),
      kind: "days",
      den: true,
    },
    {
      title: "Departures after " + clock(rules.departure),
      test: (r) => r.laterDeparture,
      kind: "days",
      den: true,
    },
    { title: "Absent", test: (r) => r.absent, kind: "days" },
    { title: "Holiday / weekend", test: (r) => r.holiday, kind: "days" },
    ...(["stay", "arrival", "departure"] as const).map((field) => ({
      title: "Average " + field,
      test: (r: Row) => r[field] !== null,
      kind: "avg" as const,
      field,
    })),
    ...["Open", "Closed"].map((s) => ({
      title: s,
      test: (r: Row) => r.status.toLowerCase() === s.toLowerCase(),
    })),
    { title: "Incomplete", test: (r) => r.incomplete },
    { title: "Conflicts", test: (r) => r.conflict },
    { title: "Repeated records", test: (r) => r.copies > 1 },
    { title: "Validation issues", test: (r) => !!r.issues.length },
  ];
  const matchCard = cards.find((c) => c.title === f.card)?.test;
  const detail = base.filter(
    (r) =>
      (!matchCard || matchCard(r)) &&
      (!drill ||
        ((!drill.from || r.date >= drill.from) &&
          (!drill.to || r.date <= drill.to) &&
          (!drill.file || r.sources.includes(drill.file)) &&
          (!drill.employee || r.identity === drill.employee) &&
          (!drill.departure ||
            (drill.departure === "before"
              ? r.earlyDeparture
              : r.laterDeparture)) &&
          (!drill.condition || r.tags.includes(drill.condition)))),
  );
  function sortValue(r: Row) {
    switch (sort) {
      case "employee":
        return r.employee;
      case "arrival":
      case "departure":
      case "stay":
        return r[sort] ?? -1;
      case "status":
        return r.status;
      default:
        return r.date;
    }
  }
  detail.sort((a, b) => {
    const x = sortValue(a),
      y = sortValue(b);
    return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1);
  });
  const p = Math.min(page, Math.max(0, Math.ceil(detail.length / 50) - 1)),
    summary = groups(base);
  const metric = (c: (typeof cards)[number]) => {
    const early = c.title === "Early departures",
      positive = c.title.startsWith("Departures after");
    const Icon = early
      ? LogOut
      : positive
        ? CircleCheck
        : c.title === "Recorded attendance"
          ? CalendarCheck2
          : c.title === "Late arrivals"
            ? Clock3
            : c.title === "Short stay"
              ? Timer
              : null;
    const subset = base.filter(c.test),
      n = c.kind === "days" ? dayCount(subset) : subset.length,
      den = dayCount(base.filter((r) => r.valid));
    return (
      <button
        key={c.title}
        aria-pressed={f.card === c.title}
        className={
          "text-left rounded px-3 py-2 hover:bg-slate-50 " +
          (c.title === "Late arrivals"
            ? "bg-violet-50 text-violet-950 "
            : early
              ? "bg-amber-50 text-amber-950 "
              : positive
                ? "text-teal-800 "
                : "") +
          (f.card === c.title ? "ring-2 ring-teal-700" : "")
        }
        onClick={() => showRecords({ card: f.card === c.title ? "" : c.title })}
      >
        <span className="flex items-center gap-1.5 text-xs">
          {Icon && <Icon size={15} aria-hidden />}
          {c.title}
        </span>
        <b className="text-xl tabular-nums">
          {c.field
            ? clock(n ? subset.reduce((a, r) => a + r[c.field!]!, 0) / n : null)
            : n}
        </b>
        {c.den && (
          <small className="ml-2">
            {den ? Math.round((100 * n) / den) + "%" : "—"}
          </small>
        )}
      </button>
    );
  };
  function exportNow() {
    const table =
      scope === "Monthly summary"
        ? [summaryHeader, ...summary]
        : exportTable(
            scope === "All records"
              ? rows
              : scope === "Filtered records"
                ? detail
                : rows.filter((r) => r.tags.includes(scope)),
            names,
          );
    download(
      "attendance-" + scope.toLowerCase().replaceAll(" ", "-"),
      serialize(table),
    );
  }
  return (
    <>
      <header className="bg-slate-900 text-white">
        <div className="max-w-6xl mx-auto flex items-center gap-3 px-6 py-5">
          <span aria-hidden className="bg-teal-600 rounded p-2 text-xl">
            <CalendarCheck2 size={22} />
          </span>
          <h1 className="text-2xl">Attendance CSV Analyser</h1>
          <span className="ml-auto text-xs text-teal-200">
            Local processing
          </span>
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">
        <details
          key={files.length ? "loaded" : "empty"}
          open={!files.length || files.some((s) => s.errors.length > 0)}
          className="panel no-print"
        >
          <summary className="font-semibold">
            {files.length
              ? "Source files · " + files.length
              : "Import attendance files"}
          </summary>
          <div className="flex items-center justify-between mb-3">
            <button
              className="btn ml-auto"
              hidden={!files.length}
              disabled={!files.length || busy}
              onClick={() => {
                setFiles([]);
                setDrill(null);
                setView("overview");
                setF(clean);
                setNote("");
                setPage(0);
              }}
            >
              Clear data
            </button>
          </div>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              void add(e.dataTransfer.files);
            }}
            className={
              "border border-dashed rounded p-5 flex flex-wrap gap-4 items-center justify-between " +
              (drag
                ? "bg-teal-100 border-teal-600"
                : "bg-teal-50/60 border-teal-300")
            }
          >
            <div>
              <h3>Drop attendance CSV files here</h3>
              <p className="text-sm text-slate-600">
                Import one or more portal exports. Records stay in this browser
                tab.
              </p>
            </div>
            <input
              ref={input}
              type="file"
              multiple
              accept=".csv,text/csv"
              hidden
              onChange={(e) => void add(e.target.files)}
            />
            <button
              className="primary"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {busy ? "Reading files…" : "Choose CSV files"}
            </button>
          </div>
          {files.map((s) => {
            const dates = s.rows
              .map((r) => r.date)
              .filter(Boolean)
              .sort();
            return (
              <div key={s.id} className="border-b border-slate-200 py-3">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <b>{s.name}</b>
                  <span>
                    {s.rows.length} records · {dates[0] || "—"} –{" "}
                    {dates.at(-1) || "—"}
                  </span>
                  <label className="ml-auto">
                    Employee{" "}
                    <input
                      placeholder="Optional label"
                      value={s.label}
                      onChange={(e) => {
                        setFiles((v) =>
                          v.map((x) =>
                            x.id === s.id ? { ...x, label: e.target.value } : x,
                          ),
                        );
                        change({ employee: "" });
                      }}
                    />
                  </label>
                  <button
                    className="btn"
                    onClick={() => {
                      setFiles((v) => v.filter((x) => x.id !== s.id));
                      change({ file: "", employee: "" });
                    }}
                  >
                    Remove
                  </button>
                </div>
                {s.errors.length > 0 && (
                  <details>
                    <summary>{s.errors.length} import notices</summary>
                    <ul className="max-h-44 overflow-auto text-sm">
                      {s.errors.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            );
          })}
        </details>
        {files.length > 0 && (
          <>
            <nav
              aria-label="Analysis views"
              className="flex border-b border-slate-300 gap-6"
            >
              {(["overview", "records"] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={view === v}
                  className={
                    "py-2 text-sm font-semibold border-b-2 " +
                    (view === v
                      ? "border-teal-700 text-teal-900"
                      : "border-transparent text-slate-500")
                  }
                  onClick={() => {
                    if (v === "overview") setDrill(null);
                    setView(v);
                  }}
                >
                  {v === "overview"
                    ? "Overview"
                    : "Records (" + detail.length + ")"}
                </button>
              ))}
            </nav>{" "}
            <details className="panel no-print">
              <summary className="font-semibold">
                Filters{" "}
                {Object.entries(f).some(
                  ([k, v]) =>
                    k !== "all" && (Array.isArray(v) ? v.length : !!v),
                )
                  ? "· active"
                  : ""}
              </summary>
              <div className="flex justify-between">
                <button className="btn" onClick={() => change(clean)}>
                  Reset filters
                </button>
              </div>
              <div className="flex flex-wrap gap-3 my-3">
                {(
                  [
                    [
                      "employee",
                      "Employee",
                      [
                        ...new Map(
                          rows.map((r) => [r.identity, r.employee]),
                        ).entries(),
                      ],
                    ],
                    ["file", "Source file", files.map((s) => [s.id, s.name])],
                    [
                      "month",
                      "Month",
                      [
                        ...new Set(
                          rows.map((r) => r.date.slice(0, 7)).filter(Boolean),
                        ),
                      ]
                        .sort()
                        .map((s) => [s, s]),
                    ],
                    [
                      "status",
                      "Status",
                      [
                        ...new Set(rows.map((r) => r.status).filter(Boolean)),
                      ].map((s) => [s, s]),
                    ],
                  ] as [
                    keyof Pick<
                      typeof f,
                      "employee" | "file" | "month" | "status"
                    >,
                    string,
                    string[][],
                  ][]
                ).map(([k, title, options]) => (
                  <label key={k} className="field">
                    {title}
                    <select
                      value={f[k]}
                      onChange={(e) => change({ [k]: e.target.value })}
                    >
                      <option value="">All</option>
                      {options.map(([v, t]) => (
                        <option value={v} key={v}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {(["from", "to"] as const).map((k) => (
                  <label key={k} className="field capitalize">
                    {k}
                    <input
                      type="date"
                      value={f[k]}
                      onChange={(e) => change({ [k]: e.target.value })}
                    />
                  </label>
                ))}
                <label className="field">
                  Search
                  <input
                    value={f.search}
                    placeholder="Search records"
                    onChange={(e) => change({ search: e.target.value })}
                  />
                </label>
              </div>
              <div className="flex gap-4 flex-wrap items-center text-sm">
                <select
                  aria-label="Combine conditions"
                  value={f.all ? "all" : "any"}
                  onChange={(e) => change({ all: e.target.value === "all" })}
                >
                  <option value="any">Match any selected</option>
                  <option value="all">Match all selected</option>
                </select>
                {conditions.map((c) => (
                  <label key={c}>
                    <input
                      type="checkbox"
                      checked={f.selected.includes(c)}
                      onChange={(e) =>
                        change({
                          selected: e.target.checked
                            ? [...f.selected, c]
                            : f.selected.filter((v) => v !== c),
                        })
                      }
                    />{" "}
                    {c}
                  </label>
                ))}
              </div>
            </details>
            <div
              className={
                (view === "overview" ? "" : "hidden print:block ") + "space-y-4"
              }
            >
              {" "}
              <section className="panel">
                <h2>Attendance overview</h2>
                <p className="text-sm text-slate-600 mb-3">
                  Percentages use {dayCount(base.filter((r) => r.valid))}{" "}
                  employee-days with recorded attendance in this selection.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {cards.slice(2, 4).map(metric)}
                </div>
                <details className="mt-3 border-t border-slate-200 pt-2">
                  <summary className="text-sm text-slate-600">
                    More statistics
                  </summary>
                  <div className="grid grid-cols-2 md:grid-cols-4">
                    {[...cards.slice(0, 2), ...cards.slice(4)].map(metric)}
                  </div>
                </details>
              </section>
              {base.length > 0 && (
                <>
                  <React.Suspense
                    fallback={<p role="status">Loading charts…</p>}
                  >
                    <Charts
                      rows={base}
                      rules={rules}
                      sources={chartSources}
                      select={openChart}
                    />
                  </React.Suspense>
                  <details className="panel">
                    <summary className="font-semibold">
                      Employee and month summary
                    </summary>
                    <div className="overflow-auto">
                      <table className="text-sm">
                        <thead>
                          <tr>
                            {summaryHeader.map((h) => (
                              <th key={h}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {summary.map((line, i) => (
                            <tr key={i}>
                              {line.map((v, j) => (
                                <td key={j}>{v}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </>
              )}
              <details className="panel">
                <summary className="font-semibold">Analysis thresholds</summary>

                <div className="mt-3 flex flex-wrap gap-4 items-end">
                  {(["arrival", "departure", "stay"] as const).map((k, i) => (
                    <label key={k} className="field">
                      {
                        [
                          "Late at or after",
                          "Departure threshold",
                          "Minimum stay (HH:mm:ss)",
                        ][i]
                      }
                      <input
                        key={k}
                        type={k === "stay" ? "text" : "time"}
                        step="1"
                        defaultValue={clock(rules[k])}
                        onBlur={(e) => {
                          const n = seconds(e.target.value, k === "stay");
                          if (n === null) e.target.value = clock(rules[k]);
                          else setRules((v) => ({ ...v, [k]: n }));
                          change({ card: "" });
                        }}
                      />
                    </label>
                  ))}
                  <label className="field">
                    Match departures
                    <select
                      value={rules.earlier ? "before" : "after"}
                      onChange={(e) => {
                        setRules((v) => ({
                          ...v,
                          earlier: e.target.value === "before",
                        }));
                        change({ card: "" });
                      }}
                    >
                      <option value="after">Later than</option>
                      <option value="before">Earlier than</option>
                    </select>
                  </label>
                </div>
              </details>
            </div>
            <div
              className={
                (view === "records" ? "" : "hidden ") + "space-y-4 no-print"
              }
            >
              {" "}
              <section className="panel no-print">
                <div className="flex flex-wrap gap-3 items-center">
                  <h2 tabIndex={-1} id="record-heading">
                    Attendance records
                  </h2>
                  <span>
                    {detail.length} records {drill ? " · " + drill.label : ""}{" "}
                    {f.card ? " · " + f.card : ""}{" "}
                    {f.from && f.from === f.to ? " · " + f.from : ""}
                  </span>
                  {(drill || f.card || f.from || f.selected.length > 0) && (
                    <button className="btn" onClick={() => change(clean)}>
                      Show all records
                    </button>
                  )}
                  <select
                    aria-label="Sort by"
                    className="ml-auto"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    {[
                      "date",
                      "employee",
                      "arrival",
                      "departure",
                      "stay",
                      "status",
                    ].map((s) => (
                      <option key={s} value={s}>
                        Sort by {s}
                      </option>
                    ))}
                  </select>
                  <button className="btn" onClick={() => setDesc(!desc)}>
                    {desc ? "Descending" : "Ascending"}
                  </button>
                </div>
                <div className="overflow-auto mt-3">
                  <table className="text-sm">
                    <thead>
                      <tr>
                        {[
                          "Sl. no.",
                          "Employee / source",
                          "Date",
                          "Day",
                          "In time",
                          "Out time",
                          "Stay",
                          "Late by",
                          "Shortfall",
                          "Status",
                          "Matched conditions",
                        ].map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.slice(p * 50, p * 50 + 50).map((r, i) => (
                        <React.Fragment
                          key={JSON.stringify([r.sources[0], r.ordinal])}
                        >
                          <tr>
                            <td>{r.raw[0]}</td>
                            <td>{r.employee}</td>
                            <td>{r.raw[1]}</td>
                            <td>{r.weekday}</td>
                            {[
                              r.arrival,
                              r.departure,
                              r.stay,
                              r.lateBy,
                              r.shortfall,
                            ].map((n, j) => (
                              <td className="tabular-nums" key={j}>
                                {clock(n)}
                              </td>
                            ))}
                            <td>{r.status}</td>
                            <td className="space-x-1">
                              {r.tags.map((t) => (
                                <span
                                  key={t}
                                  className={
                                    "chip " +
                                    (t === conditions[1]
                                      ? r.earlyDeparture
                                        ? "bg-amber-100 text-amber-950"
                                        : "bg-teal-50 text-teal-800"
                                      : colors[conditions.indexOf(t)])
                                  }
                                >
                                  {t === conditions[1]
                                    ? r.earlyDeparture
                                      ? "Early departure"
                                      : "After cutoff"
                                    : t}
                                </span>
                              ))}
                              {[
                                ...(r.conflict ? ["Conflict"] : []),
                                ...(r.copies > 1 ? [r.copies + " copies"] : []),
                                ...(r.incomplete ? ["Incomplete"] : []),
                                ...r.issues,
                              ].map((t) => (
                                <span key={t} className="chip bg-slate-100">
                                  {t}
                                </span>
                              ))}
                            </td>
                          </tr>
                          <tr>
                            <td colSpan={11} className="!py-0">
                              <details>
                                <summary className="text-xs text-teal-800 py-1">
                                  Original fields · record {p * 50 + i + 1}
                                </summary>
                                <p>
                                  {r.sources
                                    .map((s) => names.get(s))
                                    .join(", ")}
                                </p>
                                <dl className="grid grid-cols-2 md:grid-cols-4 gap-2 py-2 whitespace-normal">
                                  {columns.map((h, j) => (
                                    <div key={h}>
                                      <dt className="text-xs text-slate-500">
                                        {h}
                                      </dt>
                                      <dd>{r.raw[j] || "—"}</dd>
                                    </div>
                                  ))}
                                </dl>
                              </details>
                            </td>
                          </tr>
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!detail.length && (
                  <p className="p-4 text-sm">
                    {files.length
                      ? "No records match this selection."
                      : "Import a CSV to see attendance records."}
                  </p>
                )}
                <div className="flex items-center gap-3 mt-3">
                  <button
                    className="btn"
                    disabled={!p}
                    onClick={() => setPage(p - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    Page {p + 1} of {Math.max(1, Math.ceil(detail.length / 50))}
                  </span>
                  <button
                    className="btn"
                    disabled={(p + 1) * 50 >= detail.length}
                    onClick={() => setPage(p + 1)}
                  >
                    Next
                  </button>
                </div>
              </section>
              <section className="panel no-print flex flex-wrap gap-3 items-center">
                <h2>Export</h2>
                <select
                  aria-label="Export scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                >
                  {[
                    "Filtered records",
                    "All records",
                    "Monthly summary",
                    ...conditions,
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button
                  className="primary"
                  disabled={!rows.length}
                  onClick={exportNow}
                >
                  Download CSV
                </button>
                <button
                  className="btn"
                  disabled={!detail.length}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        serialize(
                          [
                            [
                              "Sl. no.",
                              "Employee / source",
                              "Date",
                              "Day",
                              "In time",
                              "Out time",
                              "Stay",
                              "Late by",
                              "Shortfall",
                              "Status",
                              "Matched conditions",
                            ],
                            ...detail.map((r) => [
                              r.raw[0],
                              r.employee,
                              r.raw[1],
                              r.weekday,
                              ...[
                                r.arrival,
                                r.departure,
                                r.stay,
                                r.lateBy,
                                r.shortfall,
                              ].map(clock),
                              r.status,
                              r.tags.join(", "),
                            ]),
                          ],
                          "\t",
                        ),
                      );
                      setNote("Filtered records copied.");
                    } catch {
                      setNote("Clipboard unavailable. Use Download CSV.");
                    }
                  }}
                >
                  Copy filtered table
                </button>
                <button className="btn" onClick={() => window.print()}>
                  Print summary
                </button>
              </section>
            </div>
          </>
        )}
        <p role="status">{note}</p>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
