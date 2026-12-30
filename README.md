# Attendance CSV Analyser

A desktop-first React and TypeScript application for reviewing attendance portal exports locally. Import one or more 16-column CSV files, with or without a header. Files, labels and settings live in tab memory. Reload the page or select **Clear data** to discard imported records.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Use `npm test` for analysis tests, `npm run build` for type checking and a production bundle, and `npm run preview` to inspect the bundle. The contents of `dist/` can be served by a static web host. The production bundle includes all runtime assets locally.

## Reading the analysis

- Give files the same employee label to consolidate overlapping months. Labels ignore case and surrounding spaces. Unlabelled files each form a separate identity.
- Identical attendance fields within one identity are counted once. The export serial number is excluded from that comparison. Repeated records show a copy count and source files. Differing records for the same employee and date stay visible with a conflict flag.
- The defaults flag arrival at or after 10:00:00, departure earlier than 17:30:00, and reported stay below 08:30:00. Threshold controls apply when you leave the field. The overview also shows later departures as a positive measure. Exactly at the threshold counts toward neither directional total.
- Day counts use distinct employee and date pairs. Each rate uses employee-days with an eligible value for that measure. Each condition uses its own available field. Conflicting records can contribute different conditions on the same day. Averages use available values across consolidated records.
- Reported stay takes precedence. A difference greater than 60 seconds from the timestamp interval raises a discrepancy. The analysis uses calendar and clock fields directly across midnight, independent of the browser timezone.
- Source notices identify rejected row widths and invalid fields. Expand a table record to inspect the source values. Select overview cards, charts or dates to narrow the table.
- Export the full dataset, filtered rows, a condition across all records, or the employee/month summary for the current filter selection. Print summary opens the browser print dialog, including Save as PDF. Spreadsheet-facing exports neutralise formula prefixes.

All automated test fixtures are synthetic. Keep real attendance CSV files outside the repository.

## Dashboard views

Overview shows the primary attendance measures, the attendance calendar, and a daily timing chart. The calendar marks late arrivals with a violet dot and early departures with an amber diamond. Dates can carry both markers. Departures and stay duration have independent measures. The office timeline shows same-day pairs of eligible punches. Switch Daily timing between arrival, out time and reported stay to compare daily averages with the active threshold. Choose a date, chart mark or metric to open its records. Additional statistics and settings expand on demand. Export tools are in Records.

### Comparing attendance

With one CSV, the comparison opens in Monday–Sunday weeks. With multiple files, Automatic uses months for up to 12 calendar months of coverage, quarters for 13 to 36, and years beyond that. Choose a different grouping or compare employees or files directly. Source-file comparisons include a shared record in each contributing file. Period and employee comparisons count each employee-day once per measure.

Range presets use the latest imported record date as their endpoint. Last three months includes that month and its two preceding calendar months. Each bar shows the percentage and count of employee-days meeting a condition among those with the relevant field. A dash indicates missing coverage. Select a nonzero bar to inspect its records and use Overview to return to the comparison.

The overview shows late arrivals and early departures together. Each comparison group has two bars on the same percentage scale, labelled with matching and eligible employee-days. The exact data table includes both measures, short stays and later departures. Apache ECharts, Inter and Lucide are bundled locally.

## Leave, duty and corrections

In Records, use the pencil to adjust one employee and date. Set employee labels before applying an adjustment to a shared date. All rows for that identity and date use the same adjustment. Restore original removes it.

- Full-day leave and official duty exclude the date from office attendance, absence, incomplete records, averages and time checks. They remain visible as adjusted records.
- Morning leave waives the arrival check. Afternoon leave waives departure. The minimum defaults to half the configured stay target, or 04:15:00 under the defaults. Edit the minimum to use a different policy.
- Partial duty allows individual waivers, a different minimum or explicit adjusted times. A corrected punch recalculates stay from two applicable times unless you supply a duration. Enter the duration for overnight corrections. Blank fields use source values or the applicable default.
- Waived times are omitted from the analysed fields. The original fields and validation notices are available for review. Record CSV exports include the original values, reason, adjusted fields, required stay and waivers. Adjustments live in memory and are cleared on reload or Clear data. Exported analysis files are reports, not restorable sessions.

The latest-month, three-month, six-month and year presets use the latest imported date. Previous counts use the preceding calendar period when data exists. Partial coverage can affect those counts. Select Custom dates for exact bounds.
