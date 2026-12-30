import { conditions, dayCount } from "./analysis.ts";
import type { Row } from "./analysis.ts";

export type Unit = "week" | "month" | "quarter" | "year";
export type Split = "period" | "employee" | "file";
export type Window = "all" | "1" | "3" | "6" | "12";
const iso = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (s: string) => new Date(s + "T00:00:00Z");
const format = (d: Date, options: Intl.DateTimeFormatOptions) =>
  d.toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
function bucket(date: string, unit: Unit) {
  const d = asDate(date);
  if (unit === "week") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  else {
    d.setUTCDate(1);
    if (unit === "quarter") d.setUTCMonth(3 * Math.floor(d.getUTCMonth() / 3));
    if (unit === "year") d.setUTCMonth(0);
  }
  return iso(d);
}
function periodLabel(start: string, unit: Unit) {
  const date = asDate(start);
  if (unit === "year") return start.slice(0, 4);
  if (unit === "quarter")
    return (
      "Q" +
      (1 + Math.floor(date.getUTCMonth() / 3)) +
      " " +
      date.getUTCFullYear()
    );
  if (unit === "month")
    return format(date, { month: "short", year: "numeric" });
  const end = asDate(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return (
    format(date, { day: "numeric", month: "short" }) +
    " – " +
    format(end, { day: "numeric", month: "short", year: "numeric" })
  );
}
export function compareAttendance(
  rows: Row[],
  sources: Map<string, string>,
  range: Window,
  requested: Unit | "auto",
  split: Split,
) {
  const dated = rows.filter((r) => r.date);
  const latest = dated.reduce((s, r) => (r.date > s ? r.date : s), "");
  if (!latest) return null;
  const first = asDate(latest);
  first.setUTCDate(1);
  if (range !== "all")
    first.setUTCMonth(first.getUTCMonth() - Number(range) + 1);
  const start = range === "all" ? "" : iso(first),
    visible = dated.filter((r) => r.date >= start);
  const earliest = visible.reduce((s, r) => (r.date < s ? r.date : s), latest);
  const monthIndex = (date: string) =>
    Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  const span = monthIndex(latest) - monthIndex(earliest) + 1;
  const unit =
    requested !== "auto"
      ? requested
      : sources.size === 1
        ? "week"
        : span <= 12
          ? "month"
          : span <= 36
            ? "quarter"
            : "year";
  const buckets = new Map<string, Row[]>();
  for (const row of visible) {
    const keys =
      split === "file"
        ? row.sources.filter((id) => sources.has(id))
        : [split === "employee" ? row.identity : bucket(row.date, unit)];
    for (const key of keys) {
      const list = buckets.get(key);
      if (list) list.push(row);
      else buckets.set(key, [row]);
    }
  }
  const groups = [...buckets]
    .map(([key, rs]) => {
      const label =
        split === "file"
          ? sources.get(key)!
          : split === "employee"
            ? rs[0].employee
            : periodLabel(key, unit);
      let from = latest,
        to = earliest;
      for (const r of rs) {
        if (r.date < from) from = r.date;
        if (r.date > to) to = r.date;
      }
      const metrics = (
        ["arrival", "departure", "stay", "departure"] as const
      ).map((field, i) => {
        const eligible = dayCount(rs.filter((r) => r[field] !== null));
        const matched = dayCount(
          rs.filter((r) =>
            i === 1
              ? r.earlyDeparture
              : i === 3
                ? r.laterDeparture
                : r.tags.includes(conditions[i]),
          ),
        );
        return {
          eligible,
          matched,
          percent: eligible ? (100 * matched) / eligible : null,
        };
      });
      return { key, label, from, to, metrics };
    })
    .sort((a, b) =>
      split === "period"
        ? a.key.localeCompare(b.key)
        : a.label.localeCompare(b.label),
    );
  return { unit, from: earliest, to: latest, groups };
}
