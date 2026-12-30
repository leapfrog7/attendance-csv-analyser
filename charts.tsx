import { useState } from "react";
import { clock, conditions, dayCount } from "./analysis";
import type { Row } from "./analysis";
type Drill = {
  month?: string;
  from?: string;
  to?: string;
  employee?: string;
  selected?: string[];
  card?: string;
};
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
  minimum,
  select,
}: {
  rows: Row[];
  minimum: number;
  select: (d: Drill) => void;
}) {
  const months = partition(rows, (r) => r.date.slice(0, 7)),
    employees = partition(rows, (r) => r.identity);
  const [selected, setSelected] = useState(""),
    month = months.some(([m]) => m === selected) ? selected : months[0]?.[0];
  if (!month) return null;
  const daily = new Map(
    partition(months.find(([m]) => m === month)![1], (r) => r.date),
  );
  const dateClick = (d: string) => select({ from: d, to: d, card: "" });
  const first = new Date(month + "-01T00:00:00Z"),
    length = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
    ).getUTCDate();
  return (
    <section className="panel">
      <h2>Attendance patterns</h2>
      <div className="grid gap-6 mt-4 lg:grid-cols-2">
        <div>
          <h3>Monthly condition counts</h3>
          <div className="max-h-56 overflow-auto">
            {months.map(([m, rs]) => (
              <div key={m} className="my-2 text-xs">
                <b>{m}</b>
                {[conditions[0], conditions[2]].map((c, i) => {
                  const n = dayCount(rs.filter((r) => r.tags.includes(c)));
                  return (
                    <button
                      className="flex items-center gap-2 w-full py-1"
                      key={c}
                      onClick={() =>
                        select({ month: m, selected: [c], card: "" })
                      }
                    >
                      <span className="w-20 text-left">{c}</span>
                      <span
                        style={{ width: (65 * n) / dayCount(rs) + "%" }}
                        className={
                          "h-2 " + (i ? "bg-rose-400" : "bg-amber-400")
                        }
                      />
                      {n}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          {employees.length > 1 && (
            <>
              <h3>Recorded days by employee</h3>
              {employees.map(([k, rs]) => (
                <button
                  key={k}
                  className="block text-sm py-1"
                  onClick={() =>
                    select({ employee: k, card: "Recorded attendance" })
                  }
                >
                  {rs[0].employee} · {dayCount(rs.filter((r) => r.valid))} days
                </button>
              ))}
            </>
          )}
        </div>
        <div>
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
                n = rs.filter((r) => r.tags.length).length;
              return (
                <button
                  key={d}
                  disabled={!rs.length}
                  title={d + " · " + n + " matching records"}
                  className={
                    "p-1 rounded " +
                    (n
                      ? "bg-amber-200"
                      : rs.some((r) => r.valid)
                        ? "bg-teal-100"
                        : "bg-slate-100")
                  }
                  onClick={() => dateClick(d)}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <p className="text-xs mt-2">
            Amber · matching condition &nbsp; Teal · recorded attendance &nbsp;
            Grey · no recorded attendance
          </p>
        </div>
        <div className="lg:col-span-2">
          <h3>Daily average reported stay · minimum {clock(minimum)}</h3>
          <div className="flex gap-1 items-end overflow-auto mt-2">
            {[...daily].map(([d, rs]) => {
              const valid = rs.filter((r) => r.stay !== null),
                avg = valid.length
                  ? valid.reduce((n, r) => n + r.stay!, 0) / valid.length
                  : null;
              return (
                <button
                  className="flex-1 min-w-6 text-xs"
                  key={d}
                  title={d + " · " + clock(avg)}
                  onClick={() => dateClick(d)}
                >
                  <span className="h-16 relative flex items-end border-b border-slate-400">
                    <span className="absolute w-full border-t border-dashed border-slate-500 bottom-1/2" />
                    <span
                      className={
                        "w-full " +
                        (avg !== null && avg < minimum
                          ? "bg-rose-300"
                          : "bg-teal-400")
                      }
                      style={{
                        height:
                          Math.min(
                            100,
                            (100 * (avg ?? 0)) / (2 * Math.max(1, minimum)),
                          ) + "%",
                      }}
                    />
                  </span>
                  {d.slice(-2)}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
