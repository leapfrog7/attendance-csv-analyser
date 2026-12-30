import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { ChartColumnIncreasing, LogOut, Clock3 } from "lucide-react";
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
const labels = [
  "Late arrivals",
  "Early departures",
  "Short stays",
  "Later departures",
];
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

  const data = report.groups.map((g) => ({
    ...g,
    late: g.metrics[0].percent ?? 0,
    early: g.metrics[1].percent ?? 0,
    counts: g.metrics.map((m) =>
      m.eligible ? m.matched + " / " + m.eligible : "—",
    ),
  }));
  const open = (g: (typeof data)[number], measure: number) => {
    if (!g.metrics[measure].matched) return;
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
            Late arrivals and early departures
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

      <div className="my-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <span className="inline-flex items-center gap-2">
          <Clock3 aria-hidden size={16} color={tones[0]} />
          Late arrivals <small>≥ {clock(rules.arrival)}</small>
        </span>
        <span className="inline-flex items-center gap-2">
          <LogOut aria-hidden size={16} color={tones[1]} />
          Early departures <small>&lt; {clock(rules.departure)}</small>
        </span>
      </div>
      <div className="overflow-auto max-h-[30rem]">
        <div style={{ height: Math.max(155, data.length * 60 + 38) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              barGap={5}
              margin={{ top: 3, right: 3, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                horizontal={false}
                stroke="#e1e6e7"
                strokeDasharray="3 5"
              />
              <XAxis
                type="number"
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={(n) => n + "%"}
                tick={{ fontSize: 11, fill: "#64748b" }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                type="category"
                dataKey="key"
                width={128}
                interval={0}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "#334155" }}
                tickFormatter={(key) => {
                  const g = data.find((g) => g.key === key);
                  return g
                    ? dimension === "period" && report.unit === "week"
                      ? g.label.replace(/,? \d{4}$/, "")
                      : g.label.slice(0, 18)
                    : "";
                }}
              />
              <YAxis
                yAxisId="counts"
                orientation="right"
                type="category"
                dataKey="key"
                width={52}
                interval={0}
                axisLine={false}
                tickLine={false}
                tick={({ x, y, index }) => (
                  <g
                    className="comparison-counts"
                    transform={"translate(" + x + "," + y + ")"}
                  >
                    {[0, 1].map((i) => (
                      <text
                        key={i}
                        x={0}
                        y={i ? 12 : -5}
                        fill={tones[i]}
                        fontSize={11}
                      >
                        {data[index]?.counts[i]}
                      </text>
                    ))}
                  </g>
                )}
              />
              <Tooltip
                cursor={{ fill: "#f6f8fa" }}
                content={({ active, payload }) => {
                  const g = payload?.[0]?.payload as
                    (typeof data)[number] | undefined;
                  return active && g ? (
                    <div className="bg-white border border-slate-200 rounded p-3 text-xs shadow-sm">
                      <strong>{g.label}</strong>
                      {[0, 1].map((i) => (
                        <p key={i}>
                          {labels[i]} · {g.counts[i]}
                        </p>
                      ))}
                    </div>
                  ) : null;
                }}
              />
              {(["late", "early"] as const).map((key, i) => (
                <Bar
                  key={key}
                  dataKey={key}
                  name={labels[i]}
                  fill={tones[i]}
                  background={{ fill: i === 0 ? "#f5f3f8" : "#faf5ef" }}
                  barSize={12}
                  radius={[0, 4, 4, 0]}
                  isAnimationActive={false}
                  cursor="pointer"
                  onClick={(p) => open(p.payload, i)}
                ></Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <p className="text-xs text-slate-600">
        Bar length shows the percentage. Labels show matching days / days with a
        recorded time. A dash means no recorded time.
      </p>
      <details className="mt-3 text-sm">
        <summary>Comparison data</summary>
        <div className="overflow-auto max-h-64">
          <table>
            <thead>
              <tr>
                <th>Group</th>
                {labels.map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((g) => (
                <tr key={g.key}>
                  <th scope="row">{g.label}</th>
                  {labels.map((label, i) => (
                    <td key={label}>
                      <button
                        disabled={!g.metrics[i].matched}
                        className="enabled:underline disabled:!opacity-100"
                        aria-label={
                          g.label + " · " + label + " · " + g.counts[i]
                        }
                        onClick={() => open(g, i)}
                      >
                        {g.counts[i]}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
