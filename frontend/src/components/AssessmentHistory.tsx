"use client";

import { useEffect, useRef, useState } from "react";
import type { AssessmentSummary } from "@/lib/api";
import type { RiskLevel } from "@/lib/presets";
import { RISK_META } from "@/lib/riskStyles";

interface AssessmentHistoryProps {
  items: AssessmentSummary[];
  total: number;
  selectedId: string | null;
  riskFilter: RiskLevel | "";
  searchQuery: string;
  loading: boolean;
  onRiskFilterChange: (risk: RiskLevel | "") => void;
  onSearchChange: (q: string) => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => Promise<void>;
}

export function AssessmentHistory({
  items,
  total,
  selectedId,
  riskFilter,
  searchQuery,
  loading,
  onRiskFilterChange,
  onSearchChange,
  onSelect,
  onDelete,
}: AssessmentHistoryProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pendingDelete, setPendingDelete] = useState<AssessmentSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      setPendingDelete(null);
      setDeleteError(null);
    };

    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, []);

  function openConfirm(item: AssessmentSummary) {
    setDeleteError(null);
    setPendingDelete(item);
    dialogRef.current?.showModal();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(pendingDelete.id);
      dialogRef.current?.close();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete assessment");
    } finally {
      setDeleting(false);
    }
  }

  const filters: Array<{ value: RiskLevel | ""; label: string }> = [
    { value: "", label: "All" },
    { value: "low", label: "Low" },
    { value: "moderate", label: "Moderate" },
    { value: "high", label: "High" },
  ];

  return (
    <section
      aria-labelledby="history-heading"
      className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="history-heading" className="text-lg font-semibold">
            Saved assessment log
          </h2>
          <p className="text-sm text-[var(--ink-muted)]">
            Persisted in PostgreSQL ({total} matching {total === 1 ? "record" : "records"}). Select
            a row to inspect its 24-hour scan and historical analogs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
            {filters.map((f) => {
              const active = riskFilter === f.value;
              return (
                <button
                  key={f.label}
                  type="button"
                  onClick={() => onRiskFilterChange(f.value)}
                  aria-pressed={active}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    active
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <label htmlFor="history-search" className="sr-only">
            Filter saved assessments by label
          </label>
          <input
            id="history-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter by station label..."
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--teal)] focus:outline-none"
          />
        </div>
      </div>

      {loading && items.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--ink-muted)]">Loading saved assessments...</p>
      ) : items.length === 0 ? (
        <p className="mt-4 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-muted)]">
          No assessments saved yet for this filter. Run an analysis to store one.
        </p>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="history-heading"
          className="table-wrapper mt-4 rounded-md border border-[var(--border)]"
        >
          <table className="analog-table text-left text-sm">
            <caption className="sr-only">Saved air quality risk assessments</caption>
            <thead className="bg-[var(--surface-muted)] text-xs font-semibold text-[var(--ink-muted)]">
              <tr>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5">
                  Station / Label
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5">
                  Risk
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right">
                  PM10
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right">
                  NO2
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right">
                  CO
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right">
                  O3
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5">
                  Cluster
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5">
                  Saved at
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const meta = RISK_META[item.riskLevel];
                const isSelected = item.id === selectedId;
                return (
                  <tr
                    key={item.id}
                    className={isSelected ? "bg-[var(--teal-soft)]/50" : "hover:bg-[var(--surface-muted)]"}
                  >
                    <th
                      scope="row"
                      className="border-b border-[var(--border)] px-3 py-2.5 font-medium"
                    >
                      <button
                        type="button"
                        onClick={() => onSelect(item.id)}
                        className="text-left underline-offset-2 hover:underline focus:outline-none focus-visible:underline"
                      >
                        {item.label || "Ad-hoc reading"}
                      </button>
                    </th>
                    <td
                      data-label="Risk"
                      className="border-b border-[var(--border)] px-3 py-2.5"
                    >
                      <span
                        className="inline-block rounded-full border px-2 py-0.5 text-xs font-medium"
                        style={{
                          color: meta.color,
                          backgroundColor: meta.bg,
                          borderColor: meta.border,
                        }}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td
                      data-label="PM10"
                      className="border-b border-[var(--border)] px-3 py-2.5 text-right tabular-nums"
                    >
                      {item.pm10}
                    </td>
                    <td
                      data-label="NO2"
                      className="border-b border-[var(--border)] px-3 py-2.5 text-right tabular-nums"
                    >
                      {item.no2}
                    </td>
                    <td
                      data-label="CO"
                      className="border-b border-[var(--border)] px-3 py-2.5 text-right tabular-nums"
                    >
                      {item.co}
                    </td>
                    <td
                      data-label="O3"
                      className="border-b border-[var(--border)] px-3 py-2.5 text-right tabular-nums"
                    >
                      {item.o3}
                    </td>
                    <td
                      data-label="Cluster"
                      className="border-b border-[var(--border)] px-3 py-2.5 text-[var(--ink-muted)]"
                    >
                      C{item.pollutionCluster}: {item.pollutionProfile}
                    </td>
                    <td
                      data-label="Saved at"
                      className="border-b border-[var(--border)] px-3 py-2.5 tabular-nums text-[var(--ink-muted)]"
                    >
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                    <td
                      data-label="Actions"
                      className="border-b border-[var(--border)] px-3 py-2.5 text-right"
                    >
                      <button
                        type="button"
                        onClick={() => openConfirm(item)}
                        className="rounded border border-[var(--border)] px-2 py-1 text-xs font-medium text-[var(--crimson)] hover:bg-[var(--crimson-soft)]"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="delete-dialog-title"
        className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-lg"
      >
        <h1 id="delete-dialog-title" className="text-lg font-semibold">
          Delete saved assessment?
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          This permanently removes{" "}
          <span className="font-medium text-[var(--ink)]">
            {pendingDelete?.label || "Ad-hoc reading"}
          </span>{" "}
          from PostgreSQL.
        </p>
        {deleteError && (
          <p
            role="alert"
            className="mt-3 rounded-md border border-[var(--crimson)] bg-[var(--crimson-soft)] px-3 py-2 text-xs text-[var(--crimson)]"
          >
            {deleteError}
          </p>
        )}
        <form method="dialog" className="mt-5 flex justify-end gap-2">
          <button
            type="submit"
            value="cancel"
            autoFocus
            disabled={deleting}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void confirmDelete()}
            className="rounded-md bg-[var(--crimson)] px-3.5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {deleting ? "Deleting..." : "Delete assessment"}
          </button>
        </form>
      </dialog>
    </section>
  );
}
