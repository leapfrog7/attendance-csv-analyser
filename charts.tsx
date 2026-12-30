import { Plot, tones } from "./Plot";
import { CalendarDays, Activity } from "lucide-react";
import { useState } from "react";
import { arrivalDay, clock } from "./analysis";
import { Comparison } from "./ComparisonView";
import type { Drill } from "./ComparisonView";
import type { Row, Rules } from "./analysis";
function partition(rows: Row[], key: (r: Row) => string) {
  const map = new Map<string, Row[]>();
  for (const r of rows) {
    const k = key(r);
    if (!k) continue;
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}
export function Charts({
  rows,
  rules,
  sources,
  select,
}: {
  rows: Row[];
  rules: Rules;
  sources: Map<string, string>;
  select: (d: Drill) => void;
}) {
  const { stay: minimum, arrival: cutoff } = rules;
  const months = partition(rows, (r) => r.date.slice(0, 7));
  const [selected, setSelected] = useState(""),
    month = months.some(([m]) => m === selected)
      ? selected
      : months.at(-1)?.[0];
  if (!month) return null;
  const daily = new Map(
    partition(months.find(([m]) => m === month)![1], (r) => r.date),
  );
  const dateClick = (d: string) => select({ from: d, to: d, label: d });
  const first = new Date(month + "-01T00:00:00Z"),
    length = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
    ).getUTCDate();
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.3fr]">
        <section className="panel">
          <h2 className="flex items-center gap-2">
            <CalendarDays size={18} className="text-slate-500" aria-hidden />
            Attendance calendar
          </h2>
          <label className="field">
            Calendar month
            <select value={month} onChange={(e) => setSelected(e.target.value)}>
              {months.map(([m]) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-7 gap-1 mt-2 text-center text-xs">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((s) => (
              <b key={s}>{s}</b>
            ))}
            {Array.from({ length: first.getUTCDay() }, (_, i) => (
              <span key={"empty" + i} />
            ))}
            {Array.from({ length }, (_, i) => {
              const d = month + "-" + String(i + 1).padStart(2, "0"),
                rs = daily.get(d) || [],
                { late, recorded } = arrivalDay(rs),
                early = rs.filter((r) => r.earlyDeparture).length,
                out = rs.filter((r) => r.departure !== null).length,
                description = !rs.length
                  ? "No record"
                  : [
                      recorded
                        ? late + " late of " + recorded + " arrivals"
                        : "No arrival time",
                      out
                        ? early + " early of " + out + " departures"
                        : "No out time",
                    ].join(" · ");
              return (
                <button
                  key={d}
                  disabled={!rs.length}
                  title={d + " · " + description}
                  aria-label={d + " · " + description}
                  className={
                    "rounded border py-1 text-sm " +
                    (rs.some((r) => r.edit)
                      ? "bg-sky-100 "
                      : rs.some((r) => r.absent)
                        ? "bg-rose-100 "
                        : rs.some((r) => r.valid)
                          ? "bg-teal-50 "
                          : rs.length
                            ? "bg-slate-100 "
                            : "") +
                    (late || early
                      ? "border-slate-300 font-semibold"
                      : "border-transparent text-slate-600 hover:bg-slate-50")
                  }
                  onClick={() => dateClick(d)}
                >
                  {i + 1}
                  <span
                    aria-hidden
                    className="h-2 flex items-center justify-center gap-1"
                  >
                    {!!late && (
                      <i className="size-1.5 bg-[#76699c] rounded-full" />
                    )}
                    {!!early && (
                      <i className="size-1.5 bg-[#ba702a] rotate-45" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-xs mt-2">
            <span className="block mb-2">
              Teal · attended　 Rose · absent　 Blue · adjusted　 Grey · no
              punches
            </span>
            <span className="inline-flex items-center gap-1.5 mr-4">
              <i aria-hidden className="size-2 rounded-full bg-[#76699c]" />
              Late arrival
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i aria-hidden className="size-2 rotate-45 bg-[#ba702a]" />
              Early departure
            </span>
          </p>
        </section>
        <Comparison
          rows={rows}
          rules={rules}
          sources={sources}
          select={select}
        />{" "}
      </div>
      <DailyTrend
        daily={daily}
        month={month}
        days={length}
        cutoff={cutoff}
        minimum={minimum}
        departure={rules.departure}
        onDay={dateClick}
      />
    </>
  );
}

function DailyTrend({
  daily,
  month,
  days,
  cutoff,
  minimum,
  onDay,
  departure,
}: {
  daily: Map<string, Row[]>;
  month: string;
  days: number;
  cutoff: number;
  minimum: number;
  onDay: (date: string) => void;
  departure: number;
}) {
  const [field, setField] = useState<
    "timeline" | "arrival" | "departure" | "stay"
  >("timeline");
  const timeline = field === "timeline";
  const punches = [...daily.values()]
    .flat()
    .filter(
      (r) =>
        r.arrival !== null && r.departure !== null && r.departure >= r.arrival,
    );
  const points = Array.from({ length: days }, (_, i) => {
    const date = month + "-" + String(i + 1).padStart(2, "0");
    const rs = (daily.get(date) ?? []).filter(
      (r) => !timeline && r[field] !== null,
    );
    const avg = (values: number[]) =>
      values.reduce((a, b) => a + b, 0) / values.length;
    const value =
      rs.length && field !== "timeline" ? avg(rs.map((r) => r[field]!)) : null;
    const target =
      field === "arrival"
        ? cutoff
        : field === "departure"
          ? departure
          : rs.length
            ? avg(rs.map((r) => r.minimum))
            : minimum;
    return { date, value, target };
  });
  const limitLines = (values: number[]) => ({
    silent: true,
    symbol: "none",
    label: { show: false },
    lineStyle: { color: "#69788b", type: "dashed" },
    data: values.map((xAxis) => ({ xAxis })),
  });
  const times = (n: number) => clock(n).slice(0, -3);
  const timelineOptions = {
    grid: { left: 76, right: 34, top: 48, bottom: 18 },
    xAxis: {
      position: "top",
      type: "value",
      min:
        Math.floor(
          punches.reduce((min, r) => Math.min(min, r.arrival!), cutoff) / 3600,
        ) * 3600,
      max:
        Math.ceil(
          punches.reduce((max, r) => Math.max(max, r.departure!), departure) /
            3600,
        ) * 3600,
      axisLabel: { formatter: times, hideOverlap: true, margin: 14 },
      splitLine: { lineStyle: { color: "#eff2f6" } },
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: punches.map((r) => r.date.slice(-2) + " " + r.weekday),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { interval: 0 },
    },
    tooltip: {
      trigger: "axis",
      renderMode: "richText",
      confine: true,
      formatter: (p: { dataIndex: number }[]) => {
        const r = punches[p[0].dataIndex];
        return (
          r.employee +
          " · " +
          r.date +
          "\n" +
          clock(r.arrival) +
          " – " +
          clock(r.departure) +
          "\nStay " +
          clock(r.stay)
        );
      },
    },
    series: [
      {
        type: "bar",
        stack: "duration",
        itemStyle: { color: "transparent" },
        silent: true,
        data: punches.map((r) => r.arrival),
        emphasis: { disabled: true },
      },
      {
        type: "bar",
        stack: "duration",
        barWidth: 10,
        itemStyle: { borderRadius: 6, color: "#93bcb6" },
        data: punches.map((r) => r.departure! - r.arrival!),
        markLine: limitLines([cutoff, departure]),
      },
      ...(["arrival", "departure"] as const).map((k, i) => ({
        type: "scatter",
        symbolSize: 9,
        data: punches.map((r, index) => ({
          value: [r[k], index],
          itemStyle: {
            color: (i ? r.earlyDeparture : r.tags.includes("Late arrival"))
              ? tones[i]
              : tones[3],
            opacity: 1,
          },
        })),
      })),
    ],
  };
  const valueOptions = {
    grid: { left: 55, right: 18, top: 25, bottom: 30 },
    xAxis: { type: "category", data: points.map((p) => p.date.slice(-2)) },
    yAxis: {
      type: "value",
      scale: field !== "stay",
      axisLabel: { formatter: times },
    },
    series: [
      {
        type: field === "stay" ? "bar" : "line",
        name: "Daily average",
        barMaxWidth: 22,
        symbolSize: 8,
        lineStyle: { color: "#9abbb8" },
        data: points.map((p) => ({
          value: p.value,
          itemStyle: {
            borderRadius: [4, 4, 0, 0],
            color:
              p.value !== null &&
              (field === "arrival" ? p.value >= p.target : p.value < p.target)
                ? tones[field === "arrival" ? 0 : field === "departure" ? 1 : 2]
                : tones[3],
          },
        })),
        tooltip: { valueFormatter: clock },
      },
      {
        type: "line",
        name: "Target",
        symbol: "none",
        lineStyle: { type: "dashed", color: "#69788b" },
        data: points.map((p) => p.target),
        tooltip: { valueFormatter: clock },
      },
    ],
  };
  const available = timeline
    ? punches.length
    : points.some((p) => p.value !== null);
  return (
    <section className="panel">
      <div className="flex gap-3 flex-wrap justify-between items-center">
        <h2 className="flex items-center gap-2">
          <Activity size={18} />
          Daily timing · {month}
        </h2>
        <select
          aria-label="Daily timing measure"
          value={field}
          onChange={(e) => setField(e.target.value as typeof field)}
        >
          <option value="timeline">Office timeline</option>
          <option value="arrival">Arrival time</option>
          <option value="departure">Out time</option>
          <option value="stay">Reported stay</option>
        </select>
      </div>
      <p className="text-sm text-slate-600 my-3">
        {timeline &&
          "Cutoffs " + times(cutoff) + " and " + times(departure) + " · "}
        {timeline
          ? "Same-day punch pairs · Violet starts mark late arrivals. Amber ends mark early departures."
          : "Daily average · dashed line shows the applicable target"}
      </p>
      {available ? (
        <div className="max-h-96 overflow-auto">
          <div className="min-w-[520px]">
            <Plot
              label="Daily attendance timing"
              option={timeline ? timelineOptions : valueOptions}
              height={timeline ? Math.max(150, punches.length * 28 + 75) : 250}
              click={(i, series) => {
                if (!timeline && series !== 0) return;
                onDay(timeline ? punches[i].date : points[i].date);
              }}
            />
          </div>
        </div>
      ) : (
        <p>No matching times this month.</p>
      )}
    </section>
  );
}
