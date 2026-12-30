import { useState, useRef, useEffect } from "react";
import { clock, reasons, seconds } from "./analysis";
import type { Row, Rules, Adjustment } from "./analysis";
export function Adjust({
  row,
  rules,
  save,
  close,
}: {
  row: Row;
  rules: Rules;
  save: (a?: Adjustment) => void;
  close: () => void;
}) {
  const [reason, setReason] = useState<Adjustment["reason"]>(
    row.edit?.reason ?? "Full-day leave",
  );
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const full = reason === "Full-day leave" || reason === "Official duty";
  const half = reason === "Morning leave" || reason === "Afternoon leave";
  const current = row.edit?.reason === reason ? row.edit : undefined;
  const [error, setError] = useState("");
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="m-auto w-[min(94vw,470px)] rounded-xl backdrop:bg-slate-950/30 p-6 text-slate-800"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const edit: Adjustment = {
            reason,
            waiveIn: full || form.has("waiveIn"),
            waiveOut: full || form.has("waiveOut"),
          };
          for (const k of [
            "arrival",
            "departure",
            "stay",
            "minimum",
          ] as const) {
            const input = String(form.get(k) ?? "").trim();
            if (!input) continue;
            const n = seconds(input, k === "stay" || k === "minimum");
            if (n === null) {
              setError("Use HH:mm or HH:mm:ss for " + k);
              return;
            }
            edit[k] = n;
          }
          if (
            !full &&
            !edit.waiveIn &&
            !edit.waiveOut &&
            (edit.arrival !== undefined || edit.departure !== undefined)
          ) {
            const start = edit.arrival ?? row.original.arrival,
              end = edit.departure ?? row.original.departure;
            if (start !== null && end !== null && edit.stay === undefined) {
              if (end < start) {
                setError("Enter the stay duration for an overnight shift.");
                return;
              }
              edit.stay = end - start;
            }
          }
          save(edit);
        }}
      >
        <h2>Adjust attendance</h2>
        <p className="mb-4 text-sm">
          {row.employee} · {row.raw[1]}
        </p>
        <p className="bg-slate-50 rounded p-3 text-sm mb-4">
          Original · {row.raw[15]}
          <br />
          {clock(row.original.arrival)} – {clock(row.original.departure)} · Stay{" "}
          {clock(row.original.stay)}
        </p>
        <label className="field">
          Reason
          <select
            value={reason}
            onChange={(e) => {
              setReason(e.target.value as typeof reason);
              setError("");
            }}
          >
            {reasons.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <div key={reason} className="my-4 text-sm space-y-3">
          {full ? (
            <p>
              Exclude this date from office attendance, absence and timing
              checks.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-4">
                <label>
                  <input
                    name="waiveIn"
                    type="checkbox"
                    defaultChecked={
                      current?.waiveIn ?? reason === "Morning leave"
                    }
                  />{" "}
                  Waive arrival
                </label>
                <label>
                  <input
                    name="waiveOut"
                    type="checkbox"
                    defaultChecked={
                      current?.waiveOut ?? reason === "Afternoon leave"
                    }
                  />{" "}
                  Waive departure
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(["arrival", "departure", "stay", "minimum"] as const).map(
                  (k, i) => (
                    <label key={k} className="field">
                      {
                        [
                          "Adjusted in",
                          "Adjusted out",
                          "Adjusted stay",
                          "Minimum stay",
                        ][i]
                      }
                      <input
                        className="min-w-0"
                        name={k}
                        defaultValue={
                          current?.[k] !== undefined ? clock(current[k]!) : ""
                        }
                        placeholder={clock(
                          k === "minimum"
                            ? half
                              ? rules.stay / 2
                              : rules.stay
                            : row.original[k],
                        )}
                      />
                    </label>
                  ),
                )}
              </div>
              <p className="text-xs text-slate-600">
                Use HH:mm:ss. Editing a punch recalculates stay if both times
                apply. Enter a stay to override it. Waived times are excluded
                from averages and checks.
              </p>
            </>
          )}
          <p className="text-xs text-slate-600">
            Applies to all records for this employee and date in this tab.
            Reloading clears adjustments.
          </p>
        </div>
        {error && (
          <p role="alert" className="text-rose-800">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {row.edit && (
            <button
              type="button"
              className="mr-auto text-sm underline"
              onClick={() => save()}
            >
              Restore original
            </button>
          )}
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="primary">Apply adjustment</button>
        </div>
      </form>
    </dialog>
  );
}
