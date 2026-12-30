import test from "node:test";
import assert from "node:assert/strict";
import {
  analyse,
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
  assert.deepEqual(b.tags, ["Departure", "Short stay"]);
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
