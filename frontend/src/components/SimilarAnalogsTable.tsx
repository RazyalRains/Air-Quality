import type { SimilarMatch } from "@/lib/api";

interface SimilarAnalogsTableProps {
  matches: SimilarMatch[];
  note: string | null;
}

export function SimilarAnalogsTable({ matches, note }: SimilarAnalogsTableProps) {
  return (
    <section
      aria-labelledby="analogs-heading"
      className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="analogs-heading" className="text-lg font-semibold">
            Historical low-risk analogs
          </h2>
          <p className="text-sm text-[var(--ink-muted)]">
            Nearest cosine-similarity observations from the 335,059-record reference archive that
            resulted in low PM2.5 risk.
          </p>
        </div>
        <span className="text-xs tabular-nums text-[var(--ink-muted)]">
          {matches.length} {matches.length === 1 ? "match" : "matches"}
        </span>
      </div>

      {matches.length === 0 ? (
        <p className="mt-4 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-muted)]">
          {note || "No similar low-risk historical conditions found within the nearest 200 neighbors."}
        </p>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="analogs-heading"
          className="table-wrapper mt-4 rounded-md border border-[var(--border)]"
        >
          <table className="analog-table text-left text-sm">
            <caption className="sr-only">
              Historical low-risk pollutant observations matching the submitted profile
            </caption>
            <thead className="bg-[var(--surface-muted)] text-xs font-semibold text-[var(--ink-muted)]">
              <tr>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5">
                  Observed timestamp
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right">
                  Cosine distance
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right">
                  PM10
                </th>
                <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right">
                  SO2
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
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr key={`${m.datetime}-${m.distance}`} className="hover:bg-[var(--surface-muted)]">
                  <th
                    scope="row"
                    className="border-b border-[var(--border)] px-3 py-2 font-medium tabular-nums"
                  >
                    {m.datetime}
                  </th>
                  <td
                    data-label="Cosine distance"
                    className="border-b border-[var(--border)] px-3 py-2 text-right tabular-nums text-[var(--ink-muted)]"
                  >
                    {m.distance.toFixed(4)}
                  </td>
                  <td
                    data-label="PM10 (ug/m3)"
                    className="border-b border-[var(--border)] px-3 py-2 text-right tabular-nums"
                  >
                    {m.PM10}
                  </td>
                  <td
                    data-label="SO2 (ug/m3)"
                    className="border-b border-[var(--border)] px-3 py-2 text-right tabular-nums"
                  >
                    {m.SO2}
                  </td>
                  <td
                    data-label="NO2 (ug/m3)"
                    className="border-b border-[var(--border)] px-3 py-2 text-right tabular-nums"
                  >
                    {m.NO2}
                  </td>
                  <td
                    data-label="CO (ug/m3)"
                    className="border-b border-[var(--border)] px-3 py-2 text-right tabular-nums"
                  >
                    {m.CO}
                  </td>
                  <td
                    data-label="O3 (ug/m3)"
                    className="border-b border-[var(--border)] px-3 py-2 text-right tabular-nums"
                  >
                    {m.O3}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
