import Papa from "papaparse";

export const columns = [
  "Sl.no.",
  "Date",
  "In Device Id",
  "Location (In)",
  "In device entry name",
  "Out Device Id",
  "Location (Out)",
  "Out device entry name",
  "In Time",
  "Out Time",
  "In Geofencing Mode",
  "Out Geofencing Mode",
  "In Distance (In meter)",
  "Out Distance (In meter)",
  "Stay (in Hrs)",
  "Status",
];
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export function seconds(s: string, duration = false) {
  const m = /^(\d{2,}):(\d{2})(?::(\d{2}))?$/.exec(s.trim());
  if (!m || (!duration && +m[1] > 23) || +m[2] > 59 || +(m[3] || 0) > 59)
    return null;
  const value = +m[1] * 3600 + +m[2] * 60 + +(m[3] || 0);
  return Number.isSafeInteger(value) ? value : null;
}
export function clock(n: number | null) {
  if (n === null) return "—";
  n = Math.round(n);
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((i) => String(i).padStart(2, "0"))
    .join(":");
}
function date(s: string) {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s);
  if (!m) return null;
  const iso = [m[3], m[2], m[1]].join("-");
  const ms = Date.UTC(+m[3], +m[2] - 1, +m[1]);
  return new Date(ms).toISOString().slice(0, 10) === iso ? { iso, ms } : null;
}
function stamp(s: string) {
  const [d, t, ...rest] = s.trim().split(/\s+/);
  const day = date(d),
    time = seconds(t || "");
  return !rest.length && day && time !== null
    ? { time, absolute: day.ms / 1000 + time }
    : null;
}
export function parseFile(text: string, id: string, name: string) {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    delimiter: ",",
    skipEmptyLines: "greedy",
  });
  const headed =
    parsed.data[0]?.every((v, i) => norm(v) === norm(columns[i] || "")) &&
    parsed.data[0].length === 16;
  const errors = parsed.errors.map(
    (e) => "Record " + ((e.row ?? 0) + 1) + ": " + e.message,
  );
  const rows = parsed.data.slice(headed ? 1 : 0).flatMap((raw, index) => {
    const ordinal = index + (headed ? 2 : 1);
    if (raw.length !== 16) {
      errors.push(
        "Record " + ordinal + ": expected 16 fields, found " + raw.length,
      );
      return [];
    }
    const day = date(raw[1].trim()),
      start = stamp(raw[8]),
      end = stamp(raw[9]),
      stay = seconds(raw[14], true);
    const issues: string[] = [];
    if (!day) issues.push("Invalid date");
    for (const [col, value] of [
      [8, start],
      [9, end],
      [14, stay],
    ] as const)
      if (!value && value !== 0 && !["", "-"].includes(raw[col].trim()))
        issues.push("Invalid " + columns[col]);
    const elapsed = start && end ? end.absolute - start.absolute : null;
    if (elapsed !== null && elapsed < 0)
      issues.push("Departure precedes arrival");
    if (elapsed !== null && stay !== null && Math.abs(stay - elapsed) > 60)
      issues.push("Stay discrepancy");
    if (issues.length)
      errors.push("Record " + ordinal + ": " + issues.join(", "));
    return [
      {
        raw,
        ordinal,
        date: day?.iso ?? "",
        weekday: day
          ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
              new Date(day.ms).getUTCDay()
            ]
          : "",
        arrival: start?.time ?? null,
        departure: end?.time ?? null,
        stay,
        status: raw[15].trim(),
        issues,
      },
    ];
  });
  return { id, name, label: "", rows, errors };
}
export type Source = ReturnType<typeof parseFile>;
export const defaults = {
  arrival: 36000,
  departure: 63000,
  stay: 30600,
  earlier: true,
};
export type Rules = typeof defaults;
export function consolidate(files: Source[]) {
  function flatten(f: Source) {
    return f.rows.map((r) => ({
      ...r,
      employee: f.label.trim() || f.name,
      identity: f.label.trim()
        ? "label:" + f.label.trim().toLowerCase()
        : "file:" + f.id,
      sources: [f.id],
      copies: 1,
      conflict: false,
    }));
  }
  type Item = ReturnType<typeof flatten>[number];
  const exact = new Map<string, Item>(),
    days = new Map<string, Item[]>();
  for (const f of files)
    for (const r of flatten(f)) {
      const key = JSON.stringify([r.identity, ...r.raw.slice(1)]);
      const previous = exact.get(key);
      if (previous) {
        previous.copies++;
        if (!previous.sources.includes(f.id)) previous.sources.push(f.id);
        continue;
      }
      exact.set(key, r);
      if (!r.date) continue;
      const day = JSON.stringify([r.identity, r.date]),
        group = days.get(day);
      if (group) {
        r.conflict = true;
        group[0].conflict = true;
        group.push(r);
      } else days.set(day, [r]);
    }
  return [...exact.values()];
}
export const conditions = ["Late arrival", "Departure", "Short stay"];

export const reasons = [
  "Full-day leave",
  "Morning leave",
  "Afternoon leave",
  "Official duty",
  "Partial duty",
  "Time correction",
] as const;
export type Adjustment = {
  reason: (typeof reasons)[number];
  waiveIn: boolean;
  waiveOut: boolean;
  minimum?: number;
  arrival?: number;
  departure?: number;
  stay?: number;
};
export function adjustmentKey(row: { identity: string; date: string }) {
  return JSON.stringify([row.identity, row.date]);
}
export function analyse(
  rows: ReturnType<typeof consolidate>,
  rules: Rules,
  edits = new Map<string, Adjustment>(),
) {
  return rows.map((original) => {
    const edit = edits.get(adjustmentKey(original));
    const excluded =
      edit?.reason === "Full-day leave" || edit?.reason === "Official duty";
    const waiveIn = excluded || !!edit?.waiveIn,
      waiveOut = excluded || !!edit?.waiveOut;
    const half =
      edit?.reason === "Morning leave" || edit?.reason === "Afternoon leave";
    const minimum =
      edit?.minimum ?? (half ? Math.round(rules.stay / 2) : rules.stay);
    const r = {
      ...original,
      arrival: waiveIn ? null : (edit?.arrival ?? original.arrival),
      departure: waiveOut ? null : (edit?.departure ?? original.departure),
      stay: excluded ? null : (edit?.stay ?? original.stay),
      status: edit?.reason ?? original.status,
    };

    const tags: string[] = [];
    const absent = /^absent$/i.test(r.status),
      holiday = /holiday|sat-sun|weekend/i.test(r.status);
    const valid = r.arrival !== null || r.departure !== null || r.stay !== null;
    const incomplete =
      !excluded &&
      ((!absent && !holiday) || valid) &&
      ((!waiveIn && r.arrival === null) ||
        (!waiveOut && r.departure === null) ||
        r.stay === null);
    if (r.arrival !== null && r.arrival >= rules.arrival)
      tags.push(conditions[0]);
    if (
      r.departure !== null &&
      (rules.earlier
        ? r.departure < rules.departure
        : r.departure > rules.departure)
    )
      tags.push(conditions[1]);
    if (r.stay !== null && r.stay < minimum) tags.push(conditions[2]);
    return {
      ...r,
      edit,
      excluded,
      minimum,
      original,
      earlyDeparture: r.departure !== null && r.departure < rules.departure,
      laterDeparture: r.departure !== null && r.departure > rules.departure,
      tags,
      valid,
      absent,
      holiday,
      incomplete,
      lateBy:
        r.arrival === null ? null : Math.max(0, r.arrival - rules.arrival),
      shortfall: r.stay === null ? null : Math.max(0, minimum - r.stay),
    };
  });
}
export type Row = ReturnType<typeof analyse>[number];
export function dayCount(rows: Row[]) {
  return new Set(
    rows.filter((r) => r.date).map((r) => JSON.stringify([r.identity, r.date])),
  ).size;
}
export function groups(rows: Row[]) {
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const key = JSON.stringify([r.identity, r.date.slice(0, 7)]);
    const group = groups.get(key);
    if (group) group.push(r);
    else groups.set(key, [r]);
  }
  return [...groups.values()].map((rs) => [
    rs[0].employee,
    rs[0].date.slice(0, 7),
    rs.length,
    dayCount(rs.filter((r) => r.valid)),
    ...conditions.map((c) => dayCount(rs.filter((r) => r.tags.includes(c)))),
  ]);
}
export const summaryHeader = [
  "Employee/source",
  "Month",
  "Records",
  "Attendance days",
  ...conditions,
];
export function exportTable(rows: Row[], names: Map<string, string>) {
  return [
    [
      "Employee",
      "Source files",
      ...columns,
      "Conditions",
      "Validation",
      "Copies",
      "Adjustment",
      "Analysed in",
      "Analysed out",
      "Analysed stay",
      "Required stay",
      "Arrival waived",
      "Departure waived",
    ],
    ...rows.map((r) => [
      r.employee,
      r.sources.map((s) => names.get(s)).join(" | "),
      ...r.raw,
      r.tags.join(", "),
      [
        ...r.issues,
        ...(r.conflict ? ["Conflict"] : []),
        ...(r.incomplete ? ["Incomplete"] : []),
      ].join(", "),
      r.copies,
      r.edit?.reason ?? "",
      clock(r.arrival),
      clock(r.departure),
      clock(r.stay),
      clock(r.excluded ? null : r.minimum),
      r.excluded || r.edit?.waiveIn ? "Yes" : "No",
      r.excluded || r.edit?.waiveOut ? "Yes" : "No",
    ]),
  ];
}
export function serialize(table: (string | number)[][], delimiter = ",") {
  return Papa.unparse(
    table.map((row) =>
      row.map((v) => {
        const s = String(v);
        return /^(?:\s*[=+@-]|[\t\r\n])/.test(s) && s !== "-" ? "'" + s : s;
      }),
    ),
    { delimiter, newline: "\r\n" },
  );
}

export function arrivalDay(rows: Row[]) {
  const late = rows.filter((r) => r.tags.includes(conditions[0])).length;
  const recorded = rows.filter((r) => r.arrival !== null).length;
  return { late, recorded };
}
