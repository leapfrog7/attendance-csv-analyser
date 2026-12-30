import {
  LineChart,
  Line,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  ReferenceLine,
  Tooltip,
} from "recharts";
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
      <Comparison rows={rows} rules={rules} sources={sources} select={select} />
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
                    (late || early
                      ? "bg-slate-50 border-slate-300 font-semibold"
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
        <DailyTrend
          daily={daily}
          month={month}
          days={length}
          cutoff={cutoff}
          minimum={minimum}
          departure={rules.departure}
          onDay={dateClick}
        />
      </div>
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
  const [field, setField] = useState<"arrival" | "departure" | "stay">(
    "arrival",
  );
  const limit =
    field === "arrival" ? cutoff : field === "departure" ? departure : minimum;
  const points = Array.from({ length: days }, (_, i) => {
    const date = month + "-" + String(i + 1).padStart(2, "0");
    const values = (daily.get(date) ?? []).flatMap((r) =>
      r[field] === null ? [] : [r[field]!],
    );
    return {
      date,
      value: values.length
        ? values.reduce((a, b) => a + b, 0) / values.length
        : null,
    };
  });
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  const lo =
    field === "stay"
      ? 0
      : Math.max(
          0,
          Math.floor((Math.min(limit, ...values) - 900) / 1800) * 1800,
        );
  const hi = Math.max(
    lo + 1800,
    Math.ceil((Math.max(limit, ...values) + 900) / 1800) * 1800,
  );
  return (
    <section className="panel min-w-0">
      <div className="flex items-start justify-between flex-wrap gap-2">
        <div>
          <h2 className="flex items-center gap-2">
            <Activity size={18} className="text-slate-500" aria-hidden />
            Daily timing
          </h2>
          <p className="text-sm text-slate-600">Daily average · {month}</p>
        </div>
        <select
          aria-label="Daily timing measure"
          value={field}
          onChange={(e) => setField(e.target.value as typeof field)}
        >
          <option value="arrival">Arrival time</option>
          <option value="departure">Out time</option>
          <option value="stay">Reported stay</option>
        </select>
      </div>
      {values.length ? (
        <div className="h-52 my-4 chart-enter" key={field + month}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={points}
              margin={{ top: 12, right: 12, bottom: 0, left: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="#e1e7e6"
                strokeDasharray="3 4"
              />
              <XAxis
                dataKey="date"
                interval="preserveStartEnd"
                minTickGap={22}
                tickFormatter={(s) => s.slice(-2)}
                tick={{ fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={48}
                domain={[lo, hi]}
                tickFormatter={(s) => clock(s).slice(0, -3)}
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                formatter={(v) => [
                  clock(Number(v)),
                  field === "departure"
                    ? "Out time"
                    : field === "stay"
                      ? "Stay"
                      : "Arrival",
                ]}
              />
              <ReferenceLine y={limit} stroke="#64748b" strokeDasharray="5 4" />
              <Line
                type="linear"
                dataKey="value"
                stroke="#8baaa5"
                strokeWidth={1.75}
                connectNulls={false}
                isAnimationActive={false}
                activeDot={false}
                dot={({ cx, cy, payload }) => {
                  const value = payload.value;
                  if (value === null || cx == null || cy == null)
                    return <g key={payload.date} />;
                  const flagged =
                    field === "arrival" ? value >= limit : value < limit;
                  const label =
                    payload.date + " · average " + field + " " + clock(value);
                  return (
                    <g
                      key={payload.date}
                      tabIndex={0}
                      role="button"
                      aria-label={label}
                      className="cursor-pointer"
                      onClick={() => onDay(payload.date)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onDay(payload.date);
                        }
                      }}
                    >
                      <title>{label}</title>
                      <circle cx={cx} cy={cy} r={9} fill="transparent" />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={4.2}
                        fill={
                          flagged
                            ? field === "arrival"
                              ? "#76699c"
                              : "#ba702a"
                            : field === "departure" && value === limit
                              ? "#64748b"
                              : "#267969"
                        }
                        stroke="white"
                        strokeWidth={1.2}
                      />
                    </g>
                  );
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="my-8 text-sm">No recorded {field} values this month.</p>
      )}
      <p className="text-xs text-slate-600">
        Dashed line ·{" "}
        {field === "arrival"
          ? "arrival cutoff"
          : field === "departure"
            ? "departure cutoff"
            : "minimum stay"}{" "}
        {clock(limit)}.{" "}
        {field === "arrival"
          ? "Violet dots show daily averages at or after the cutoff."
          : field === "departure"
            ? "Amber shows early departures. Teal shows later departures."
            : "Amber dots show daily averages below the minimum."}
      </p>
    </section>
  );
}
