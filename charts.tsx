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
          <h2>Arrival calendar</h2>
          <p className="text-sm text-slate-600 mb-3">
            Late at or after {clock(cutoff)} ·{" "}
            {
              Array.from(daily.values()).filter((rs) => arrivalDay(rs).late > 0)
                .length
            }{" "}
            highlighted dates
          </p>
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
                description = !rs.length
                  ? "No record"
                  : late
                    ? late + " late of " + recorded + " recorded arrivals"
                    : recorded
                      ? "On time"
                      : "No arrival time";
              return (
                <button
                  key={d}
                  disabled={!rs.length}
                  title={d + " · " + description}
                  aria-label={d + " · " + description}
                  className={
                    "p-1 rounded " +
                    (late
                      ? "bg-amber-100 text-amber-950 font-bold border-b-2 border-amber-600"
                      : recorded
                        ? "bg-slate-100"
                        : "bg-white text-slate-500")
                  }
                  onClick={() => dateClick(d)}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <p className="text-xs mt-2">
            Underlined amber · late arrival &nbsp; Shaded · on time &nbsp;
            Unshaded · no arrival time
          </p>
        </section>
        <DailyTrend
          daily={daily}
          month={month}
          days={length}
          cutoff={cutoff}
          minimum={minimum}
          departure={rules.departure}
          earlier={rules.earlier}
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
  earlier,
}: {
  daily: Map<string, Row[]>;
  month: string;
  days: number;
  cutoff: number;
  minimum: number;
  onDay: (date: string) => void;
  departure: number;
  earlier: boolean;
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
  const y = (n: number) => 126 - (104 * (n - lo)) / (hi - lo);
  const x = (i: number) => 54 + (i * 450) / (days - 1);
  return (
    <section className="panel min-w-0">
      <div className="flex items-start justify-between flex-wrap gap-2">
        <div>
          <h2>Daily timing</h2>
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
        <svg
          key={field + month}
          className="chart-enter w-full my-4"
          viewBox="0 0 524 155"
          role="group"
          aria-label={
            field === "arrival"
              ? "Daily average arrival times"
              : field === "departure"
                ? "Daily average out times"
                : "Daily average stay durations"
          }
        >
          {[lo, hi].map((n) => (
            <g key={n}>
              <line x1="45" x2="514" y1={y(n)} y2={y(n)} stroke="#dce4e3" />
              <text x="0" y={y(n) + 3} fontSize="11" fill="#52635e">
                {clock(n).slice(0, -3)}
              </text>
            </g>
          ))}
          {points.map(({ date, value }, i) => {
            if (value === null) return null;
            const exception =
              field === "arrival"
                ? value >= limit
                : field === "departure" && !earlier
                  ? value > limit
                  : value < limit;
            const label = date + " · average " + field + " " + clock(value);
            return (
              <g
                key={date}
                role="button"
                tabIndex={0}
                aria-label={label}
                className="cursor-pointer focus-visible:outline-teal-800"
                onClick={() => onDay(date)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onDay(date);
                  }
                }}
              >
                <title>{label}</title>
                <rect
                  x={x(i) - 7}
                  y="12"
                  width="14"
                  height="119"
                  fill="transparent"
                />
                {field === "stay" ? (
                  <rect
                    x={x(i) - 4}
                    y={y(value)}
                    width="8"
                    height={Math.max(1, 126 - y(value))}
                    rx="2"
                    fill={exception ? "#af7426" : "#558780"}
                  />
                ) : (
                  <>
                    <line
                      x1={x(i)}
                      x2={x(i)}
                      y1={y(limit)}
                      y2={y(value)}
                      stroke={exception ? "#e9cda3" : "#bdcfca"}
                    />
                    <circle
                      cx={x(i)}
                      cy={y(value)}
                      r="4"
                      fill={exception ? "#ac6617" : "#47776d"}
                    />
                  </>
                )}
              </g>
            );
          })}
          <line
            x1="45"
            x2="514"
            y1={y(limit)}
            y2={y(limit)}
            stroke="#6b7774"
            strokeDasharray="4 4"
            pointerEvents="none"
          />
          {[1, 8, 15, 22, days].map((d) => (
            <text
              key={d}
              x={x(d - 1)}
              y="147"
              textAnchor="middle"
              fontSize="11"
              fill="#52635e"
            >
              {d}
            </text>
          ))}
        </svg>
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
          ? "Amber dots show daily averages at or after the cutoff."
          : field === "departure"
            ? "Amber dots show daily averages " +
              (earlier ? "before" : "after") +
              " the cutoff."
            : "Amber bars show daily averages below the minimum."}
      </p>
    </section>
  );
}
