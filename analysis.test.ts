import test from "node:test";
import assert from "node:assert/strict";
import {
  analyse,
  adjustmentKey,
  arrivalDay,
  columns,
  consolidate,
  defaults,
  exportTable,
  groups,
  parseFile,
  serialize,
} from "./analysis.ts";
const raw = [
  "1",
  "01-12-2026",
  "-",
  "Office, East",
  "-",
  "-",
  "-",
  "-",
  "01-12-2026 10:00:00",
  "01-12-2026 17:30:00",
  "-",
  "-",
  "-",
  "-",
  "08:30:00",
  "Closed",
];
const file = (rows: string[][], id = "a") =>
  parseFile(serialize(rows), id, id + ".csv");
const result = (rows: string[][]) =>
  analyse(consolidate([file(rows)]), defaults);
test("headed and headerless imports preserve first row and quoted commas", () => {
  for (const rows of [[raw], [columns, raw]])
    assert.deepEqual(file(rows).rows[0].raw, raw);
});
test("threshold boundaries and overlapping independent conditions", () => {
  const before = [...raw];
  before[8] = "01-12-2026 09:59:59";
  before[9] = "01-12-2026 17:30:01";
  before[14] = "08:29:59";
  const [a, b] = result([raw, before]);
  assert.deepEqual(a.tags, ["Late arrival"]);
  assert.deepEqual(b.tags, ["Short stay"]);
  assert.equal(b.laterDeparture, true);
  assert.equal(a.earlyDeparture, false);
  assert.equal(a.laterDeparture, false);
  assert.equal(b.shortfall, 1);
  before[9] = "01-12-2026 17:29:59";
  assert.ok(
    analyse(consolidate([file([before])]), {
      ...defaults,
      earlier: true,
    })[0].tags.includes("Departure"),
  );
});
test("missing data, absences, holidays and partial attendance", () => {
  for (const status of ["Absent", "Sat-Sun/Holiday", "Open"]) {
    const row = [...raw];
    row[8] = row[9] = row[14] = "-";
    row[15] = status;
    const [r] = result([row]);
    assert.equal(r.valid, false);
    assert.equal(r.incomplete, status === "Open");
    assert.deepEqual(r.tags, []);
    row[8] = raw[8];
    assert.equal(result([row])[0].incomplete, true);
    assert.deepEqual(result([row])[0].tags, ["Late arrival"]);
  }
});
test("overlap merges matching data within employee even if serial changes, retains conflicts and sources", () => {
  const other = [...raw];
  other[0] = "2";
  const changed = [...raw];
  changed[14] = "07:00:00";
  const jan = [...raw];
  jan[1] = "01-01-2027";
  const a = file([raw]),
    b = file([other, changed, jan], "b"),
    c = file([raw], "c");
  a.label = "Alex";
  b.label = "alex";
  assert.equal(consolidate([a, b, c]).length, 4);
  const rows = analyse(consolidate([a, b, c]), defaults);
  assert.deepEqual(rows[0].sources, ["a", "b"]);
  assert.equal(rows[0].copies, 2);
  assert.equal(rows.filter((r) => r.conflict).length, 2);
  const summary = groups(rows);
  assert.equal(summary.length, 3);
  assert.equal(summary[0][3], 1);
  const csv = serialize(
    exportTable(
      rows.filter((r) => r.tags.includes("Short stay")),
      new Map(),
    ),
  );
  assert.equal(csv.split("\r\n").length, 2);
  assert.ok(csv.includes("07:00:00"));
});
test("malformed dates, shape, quoting and stay discrepancies", () => {
  const bad = [...raw];
  bad[1] = "31-02-2026";
  bad[8] = "oops";
  assert.equal(file([bad]).errors.length, 1);
  assert.equal(file([["short"]]).rows.length, 0);
  assert.ok(parseFile('"unfinished', "x", "x").errors.length);
  assert.ok(result([raw])[0].issues.includes("Stay discrepancy"));
});
test("CSV and clipboard escape formulas and retain quoted text", () => {
  for (const sep of [",", "\t"])
    assert.ok(
      serialize([["  =test", 'name, "surname"']], sep).includes("'  =test"),
    );
});
test("several thousand records remain independent across files", () => {
  const files = Array.from({ length: 6000 }, (_, i) => ({
    ...file([raw]),
    id: String(i),
  }));
  assert.equal(analyse(consolidate(files), defaults).length, 6000);
});

test("calendar highlights only arrivals reaching the configured cutoff", () => {
  const early = [...raw],
    missing = [...raw];
  early[8] = "01-12-2026 09:59:59";
  early[9] = "01-12-2026 18:00:00";
  early[14] = "07:00:00";
  missing[8] = "-";
  assert.deepEqual(arrivalDay(result([early, missing])), {
    late: 0,
    recorded: 1,
  });
  assert.deepEqual(arrivalDay(result([early, raw])), { late: 1, recorded: 2 });
  assert.deepEqual(arrivalDay(result([missing])), { late: 0, recorded: 0 });
  assert.deepEqual(
    arrivalDay(
      analyse(consolidate([file([raw])]), { ...defaults, arrival: 36001 }),
    ),
    { late: 0, recorded: 1 },
  );
});

import { compareAttendance } from "./comparison.ts";
test("automatic comparisons use weeks, calendar months, quarters and years", () => {
  const names = new Map([
    ["a", "A"],
    ["b", "B"],
  ]);
  const sample = (date: string) => {
    const row = [...raw];
    row[1] = date;
    return row;
  };
  const rows = result([sample("31-12-2025"), sample("01-01-2026")]);
  const single = compareAttendance(
    rows,
    new Map([["a", "A"]]),
    "all",
    "auto",
    "period",
  )!;
  assert.equal(single.unit, "week");
  assert.equal(single.groups.length, 1);
  assert.equal(single.groups[0].key, "2025-12-29");
  assert.equal(
    compareAttendance(rows, names, "all", "auto", "period")!.unit,
    "month",
  );
  const longer = result([sample("01-03-2025"), sample("03-05-2026")]);
  assert.equal(
    compareAttendance(longer, names, "all", "auto", "period")!.unit,
    "quarter",
  );
  assert.equal(
    compareAttendance(
      result([sample("01-01-2023"), sample("03-05-2026")]),
      names,
      "all",
      "auto",
      "period",
    )!.unit,
    "year",
  );
  assert.equal(
    compareAttendance(longer, names, "3", "auto", "period")!.groups.length,
    1,
  );
});
test("comparison windows cross years and rates exclude missing measurements and repeated employee-days", () => {
  const make = (id: string, date: string, arrival: string) => {
    const row = [...raw];
    row[0] = id;
    row[1] = date;
    row[8] = arrival;
    return row;
  };
  const a = file([
    make("1", "30-09-2025", raw[8]),
    make("2", "01-11-2025", "01-11-2025 08:30:00"),
    make("3", "01-01-2026", raw[8]),
    make("4", "01-01-2026", "01-01-2026 07:00:00"),
    make("5", "02-01-2026", "-"),
  ]);
  const b = file([make("1", "01-01-2026", raw[8])], "b");
  a.label = b.label = "Team";
  const rows = analyse(consolidate([a, b]), defaults),
    names = new Map([
      ["a", "A"],
      ["b", "B"],
    ]);
  const report = compareAttendance(rows, names, "3", "quarter", "period")!;
  assert.equal(report.from, "2025-11-01");
  assert.deepEqual(
    report.groups.map((g) => g.label),
    ["Q4 2025", "Q1 2026"],
  );
  assert.deepEqual(report.groups[1].metrics[0], {
    eligible: 1,
    matched: 1,
    percent: 100,
  });
  assert.equal(
    compareAttendance(rows, names, "3", "auto", "file")!.groups.length,
    2,
  );
  assert.deepEqual(
    compareAttendance(rows, names, "3", "auto", "employee")!.groups[0]
      .metrics[0],
    { eligible: 2, matched: 1, percent: 50 },
  );
  const missing = result([make("1", "01-01-2026", "-")]);
  assert.equal(
    compareAttendance(missing, names, "all", "auto", "period")!.groups[0]
      .metrics[0].percent,
    null,
  );
});

test("departure charts distinguish strict early and positive later values independently of the filter", () => {
  const values = ["17:29:59", "17:30:00", "17:30:01", "-"];
  const source = file(
    values.map((v, i) => {
      const row = [...raw];
      row[1] = "0" + (i + 1) + "-12-2026";
      row[9] = v === "-" ? v : row[1] + " " + v;
      return row;
    }),
  );
  for (const earlier of [true, false]) {
    const rows = analyse(consolidate([source]), { ...defaults, earlier });
    assert.deepEqual(
      rows.map((r) => r.tags.includes("Departure")),
      earlier ? [true, false, false, false] : [false, false, true, false],
    );
    const report = compareAttendance(
      rows,
      new Map([["a", "A"]]),
      "all",
      "month",
      "period",
    )!;
    for (const i of [1, 3]) {
      assert.equal(report.groups[0].metrics[i].matched, 1);
      assert.equal(report.groups[0].metrics[i].eligible, 3);
    }
  }
});

test("leave, duty and corrections are scoped, reversible and preserve source values", () => {
  const original = consolidate([file([raw]), file([raw], "b")]);
  const key = adjustmentKey(original[0]);
  for (const reason of ["Official duty", "Full-day leave"]) {
    const [r, other] = analyse(
      original,
      defaults,
      new Map([[key, { reason }]]),
    );
    assert.equal(r.valid, false);
    assert.equal(r.incomplete, false);
    assert.deepEqual(r.tags, []);
    assert.equal(other.valid, true);
  }
  const [half] = analyse(
    original,
    defaults,
    new Map([[key, { reason: "Morning leave", waiveIn: true, stay: 15300 }]]),
  );
  assert.equal(half.minimum, 15300);
  assert.equal(half.incomplete, false);
  assert.deepEqual(half.tags, []);
  const [fixed] = analyse(
    original,
    defaults,
    new Map([
      [key, { reason: "Time correction", departure: 60000, arrival: 30000 }],
    ]),
  );
  assert.equal(fixed.earlyDeparture, true);
  assert.equal(fixed.raw[9], raw[9]);
  assert.equal(analyse(original, defaults)[0].earlyDeparture, false);
});
