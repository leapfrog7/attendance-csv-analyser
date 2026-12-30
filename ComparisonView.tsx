import { Plot, tones } from "./Plot";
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
  const [trend, setTrend] = useState(false);
  const range: Window = "all";
  const [unit, setUnit] = useState<Unit | "auto">("auto"),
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
          <button
            hidden={dimension !== "period"}
            className="btn self-end"
            onClick={() => setTrend(!trend)}
          >
            {trend ? "Show columns" : "Show trend"}
          </button>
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

      <div className="overflow-auto">
        <div style={{ minWidth: data.length * 96 }}>
          <Plot
            label="Late arrival and early departure percentages by group"
            click={(index, series) => open(data[index], series)}
            option={{
              grid: { left: 45, right: 18, top: 32, bottom: 48 },
              xAxis: {
                type: "category",
                data: data.map((g) =>
                  dimension === "period" && report.unit === "week"
                    ? g.label.replace(/,? \d{4}$/, "")
                    : g.label,
                ),
                axisLabel: {
                  interval: 0,
                  width: 90,
                  overflow: "truncate",
                  fontSize: 11,
                },
                axisLine: { show: false },
                axisTick: { show: false },
              },
              yAxis: {
                type: "value",
                min: 0,
                max: 100,
                interval: 25,
                axisLabel: { formatter: "{value}%" },
                splitLine: { lineStyle: { color: "#edf0f4" } },
              },
              series: [0, 1].map((i) => ({
                name: labels[i],
                type: trend && dimension === "period" ? "line" : "bar",
                barMaxWidth: 30,
                barGap: "25%",
                symbolSize: 8,
                itemStyle: { color: tones[i], borderRadius: [5, 5, 0, 0] },
                data: data.map((g) =>
                  g.metrics[i].percent === null
                    ? null
                    : +g.metrics[i].percent!.toFixed(1),
                ),
                label: {
                  show: true,
                  position: trend && i === 1 ? "bottom" : "top",
                  fontSize: 11,
                  color: tones[i],
                  formatter: ({ dataIndex }: { dataIndex: number }) =>
                    data[dataIndex].counts[i],
                },
                tooltip: {
                  valueFormatter: (n: number) => (n == null ? "—" : n + "%"),
                },
              })),
            }}
          />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Labels show matching days / eligible days. Gaps indicate missing data.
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
