import { useMemo, useState } from "react";
import { compareAttendance } from "./comparison";
import type { Split, Unit, Window } from "./comparison";
import { conditions, clock } from "./analysis";
import type { Row, Rules } from "./analysis";
export type Drill = {
  from?: string;
  to?: string;
  file?: string;
  employee?: string;
  condition?: string;
  label: string;
};
const periodNames = {
  week: "Weekly",
  month: "Monthly",
  quarter: "Quarterly",
  year: "Yearly",
};
const shades = ["bg-amber-600", "bg-sky-700", "bg-teal-700"];
export function Comparison({
  rows,
  sources,
  rules,
  select,
}: {
  rows: Row[];
  sources: Map<string, string>;
  rules: Rules;
  select: (d: Drill) => void;
}) {
  const [range, setRange] = useState<Window>("all"),
    [unit, setUnit] = useState<Unit | "auto">("auto"),
    [split, setSplit] = useState<Split>("period");
  const dimension =
    (split === "file" && sources.size < 2) ||
    (split === "employee" && new Set(rows.map((r) => r.identity)).size < 2)
      ? "period"
      : split;
  const report = useMemo(
    () => compareAttendance(rows, sources, range, unit, dimension),
    [rows, sources, range, unit, dimension],
  );
  if (!report) return null;
  const labels = [
    "Late arrivals",
    "Departures " +
      (rules.earlier ? "before " : "after ") +
      clock(rules.departure),
    "Short stays",
  ];
  return (
    <section className="panel min-w-0" aria-label="Attendance comparison">
      <div className="flex flex-wrap gap-4 items-start justify-between">
        <div>
          <h2>Attendance comparison</h2>
          <p className="text-sm text-slate-600">
            {report.from} – {report.to}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <label className="field">
            Range
            <select
              value={range}
              onChange={(e) => setRange(e.target.value as Window)}
            >
              <option value="all">All imported dates</option>
              <option value="1">Latest month</option>
              {[3, 6, 12].map((n) => (
                <option key={n} value={n}>
                  Last {n} months
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Compare by
            <select
              value={dimension === "period" ? unit : dimension}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "file" || v === "employee") setSplit(v);
                else {
                  setSplit("period");
                  setUnit(v as Unit | "auto");
                }
              }}
            >
              <option value="auto">
                Automatic
                {unit === "auto" ? " · " + periodNames[report.unit] : ""}
              </option>
              {Object.entries(periodNames).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
              {sources.size > 1 && <option value="file">Source file</option>}
              {new Set(rows.map((r) => r.identity)).size > 1 && (
                <option value="employee">Employee / source</option>
              )}
            </select>
          </label>
        </div>
      </div>
      <div className="my-4 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {labels.map((l, i) => (
          <span key={l} className="inline-flex items-center gap-2">
            <i aria-hidden className={"size-2 rounded-full " + shades[i]} />
            {l}
          </span>
        ))}
      </div>
      <div className="max-h-[28rem] overflow-auto divide-y divide-slate-100 border-y border-slate-200">
        {report.groups.map((g) => (
          <div
            key={g.key}
            className="grid gap-2 py-3 sm:grid-cols-[minmax(8rem,1fr)_3fr] sm:items-center"
          >
            <h3 className="break-words">{g.label}</h3>
            <div className="space-y-1">
              {g.metrics.map((m, i) => {
                const name =
                  g.label +
                  " · " +
                  labels[i] +
                  " · " +
                  m.matched +
                  " of " +
                  m.eligible +
                  " eligible employee-days";
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={name}
                    title={name}
                    disabled={!m.matched}
                    onClick={() =>
                      select({
                        from: g.from,
                        to: g.to,
                        condition: conditions[i],
                        ...(dimension === "employee"
                          ? { employee: g.key }
                          : dimension === "file"
                            ? { file: g.key }
                            : {}),
                        label: g.label + " · " + labels[i],
                      })
                    }
                    className="flex w-full items-center gap-3 text-left text-xs disabled:!opacity-100 enabled:hover:bg-slate-50"
                  >
                    <span className="flex-1 rounded-sm bg-slate-100 h-2 overflow-hidden">
                      <span
                        className={
                          "comparison-bar block h-full rounded-sm " + shades[i]
                        }
                        style={{ width: (m.percent ?? 0) + "%" }}
                      />
                    </span>
                    <span className="w-12 text-right tabular-nums font-medium">
                      {m.percent === null ? "—" : Math.round(m.percent) + "%"}
                    </span>
                    <span className="w-16 text-slate-500 text-right tabular-nums">
                      {m.matched} / {m.eligible}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-600">
        Each bar shows matching days / days with a recorded value. All bars use
        a 0–100% scale. A dash means no eligible days.
      </p>
    </section>
  );
}
