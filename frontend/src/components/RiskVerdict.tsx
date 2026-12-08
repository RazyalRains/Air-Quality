import type { Assessment } from "@/lib/api";
import { CLUSTER_DESCRIPTIONS, MONTH_NAMES } from "@/lib/presets";
import { RISK_META } from "@/lib/riskStyles";

export function RiskVerdict({ assessment }: { assessment: Assessment }) {
  const meta = RISK_META[assessment.riskLevel];
  const clusterSummary =
    CLUSTER_DESCRIPTIONS[assessment.pollutionCluster] ??
    "Pollution profile classified by the K-Means cluster model.";

  const probabilities = [
    { key: "low" as const, label: "Low", value: assessment.probLow, color: RISK_META.low.color },
    {
      key: "moderate" as const,
      label: "Moderate",
      value: assessment.probModerate,
      color: RISK_META.moderate.color,
    },
    { key: "high" as const, label: "High", value: assessment.probHigh, color: RISK_META.high.color },
  ];

  const monthName = MONTH_NAMES[assessment.month - 1] ?? `Month ${assessment.month}`;

  return (
    <section
      aria-labelledby="verdict-heading"
      className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="text-sm text-[var(--ink-muted)]">
            {assessment.label || "Ad-hoc reading"} — {String(assessment.hour).padStart(2, "0")}:00,{" "}
            {monthName}
          </p>
          <div className="mt-1.5 flex items-center gap-3">
            <h2 id="verdict-heading" className="text-3xl font-semibold tracking-tight">
              {meta.label}
            </h2>
            <span
              className="rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums"
              style={{ color: meta.color, backgroundColor: meta.bg, borderColor: meta.border }}
            >
              {Math.round(
                (assessment.riskLevel === "high"
                  ? assessment.probHigh
                  : assessment.riskLevel === "moderate"
                    ? assessment.probModerate
                    : assessment.probLow) * 100
              )}
              % confidence
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">{meta.summary}</p>
        </div>

        <div className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm max-w-sm">
          <div className="font-medium text-[var(--ink)]">
            Cluster {assessment.pollutionCluster}: {assessment.pollutionProfile}
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink-muted)]">{clusterSummary}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {probabilities.map((p) => {
          const pct = Math.round(p.value * 1000) / 10;
          return (
            <div key={p.key} className="space-y-1.5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium">{p.label}</span>
                <span className="tabular-nums text-[var(--ink-muted)]">{pct.toFixed(1)}%</span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
                role="progressbar"
                aria-label={`${p.label} probability`}
                aria-valuenow={Math.round(pct)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: p.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
