import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  ChartColumnIncreasing,
  LogOut,
  CircleCheck,
  Clock3,
  Timer,
} from "lucide-react";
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
  departure?: "before" | "after";
  label: string;
};
const periodNames = {
  week: "Weekly",
  month: "Monthly",
  quarter: "Quarterly",
  year: "Yearly",
};
const tones = ["#76699c", "#ba702a", "#56758d", "#267969"];
const icons = [Clock3, LogOut, Timer, CircleCheck];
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
  const [measure, setMeasure] = useState(1);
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
    "Early departures",
    "Short stays",
    "Later departures",
  ];
  const cut = clock(rules.departure);
  const descriptions = [
    "Arrivals at or after " + clock(rules.arrival),
    "Out time before " + cut,
    "Reported stay below " + clock(rules.stay),
    "Out time after " + cut,
  ];
  const data = report.groups.map((g) => ({ ...g, ...g.metrics[measure] }));
  const open = (g: (typeof data)[number]) => {
    if (!g.matched) return;
    select({
      from: g.from,
      to: g.to,
      ...(measure === 1
        ? { departure: "before" as const }
        : measure === 3
          ? { departure: "after" as const }
          : { condition: conditions[measure] }),
      ...(dimension === "employee"
        ? { employee: g.key }
        : dimension === "file"
          ? { file: g.key }
          : {}),
      label: g.label + " · " + labels[measure],
    });
  };
  return (
    <section className="panel min-w-0" aria-label="Attendance comparison">
      <div className="flex flex-wrap gap-4 items-start justify-between">
        <div>
          <h2 className="flex items-center gap-2">
            <ChartColumnIncreasing
              size={19}
              className="text-slate-500"
              aria-hidden
            />
            Attendance comparison
          </h2>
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

      <div
        className="mt-5 flex flex-wrap gap-1"
        aria-label="Comparison measure"
      >
        {[1, 3, 0, 2].map((i) => {
          const Icon = icons[i];
          return (
            <button
              key={i}
              aria-pressed={measure === i}
              onClick={() => setMeasure(i)}
              className={
                "inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-sm " +
                (measure === i
                  ? "bg-slate-100 font-semibold"
                  : "text-slate-600 hover:bg-slate-50")
              }
            >
              <Icon aria-hidden size={15} color={tones[i]} />
              {labels[i]}
            </button>
          );
        })}
      </div>
      <p className="my-3 text-sm text-slate-600">
        {descriptions[measure]} · percentage of employee-days with a recorded
        value
      </p>
      {data.every(g=>g.matched===0) && <p className="mb-2 text-sm font-medium text-slate-700">{data.some(g=>g.eligible>0)?"No "+labels[measure].toLowerCase()+" in this selection.":"No eligible records for this measure."}</p>}
      <div className="overflow-auto max-h-96">
        <div style={{ height: Math.max(145, data.length * 43 + 42) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout="vertical"
              data={data}
              margin={{ left: 0, right: 52, top: 5, bottom: 0 }}
            >
              <CartesianGrid
                stroke="#e4e9e8"
                horizontal={false}
                strokeDasharray="3 4"
              />
              <XAxis
                type="number"
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={(n) => n + "%"}
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={116}
                interval={0}
                tick={{ fontSize: 11, fill: "#475569" }}
                tickFormatter={(s) =>
                  s.length > 20 ? s.slice(0, 19) + "…" : s
                }
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "#f6f8f8" }}
                content={({ active, payload }) => {
                  const g = payload?.[0]?.payload as
                    (typeof data)[number] | undefined;
                  return active && g ? (
                    <div className="rounded border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
                      <strong>{g.label}</strong>
                      <p>
                        {g.matched} of {g.eligible} eligible employee-days
                      </p>
                    </div>
                  ) : null;
                }}
              />
              <Bar
                dataKey="percent"
                fill={tones[measure]}
                isAnimationActive={false}
                barSize={16}
                radius={[0, 5, 5, 0]}
                background={{ fill: "#f3f5f4" }}
                onClick={(p) => open(p.payload)}
                cursor="pointer"
                label={{
                  position: "right",
                  fontSize: 11,
                  fill: "#334155",
                  formatter: (v: unknown) =>
                    v == null ? "—" : Math.round(Number(v)) + "%",
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <details className="mt-2 text-sm">
        <summary className="text-slate-600">View exact counts</summary>
        <div className="max-h-64 overflow-auto">
          <table>
            <thead>
              <tr>
                <th>Group</th>
                <th>{labels[measure]}</th>
                <th>Eligible days</th>
                <th>Rate</th>
              </tr>
            </thead>
            <tbody>
              {data.map((g) => (
                <tr key={g.key}>
                  <td>{g.label}</td>
                  <td>
                    <button
                      aria-label={
                        g.label +
                        " · " +
                        labels[measure] +
                        " · " +
                        g.matched +
                        " of " +
                        g.eligible
                      }
                      disabled={!g.matched}
                      className="underline"
                      onClick={() => open(g)}
                    >
                      {g.matched}
                    </button>
                  </td>
                  <td>{g.eligible}</td>
                  <td>
                    {g.percent === null ? "—" : Math.round(g.percent) + "%"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
