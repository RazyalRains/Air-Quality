import type { Assessment } from "@/lib/api";
import { getGuidanceForAssessment } from "@/lib/guidance";
import { RISK_META } from "@/lib/riskStyles";

interface GuidanceSectionProps {
  assessment: Assessment | null;
  loading: boolean;
}

export function GuidanceSection({ assessment, loading }: GuidanceSectionProps) {
  if (!assessment && !loading) {
    return null;
  }

  if (loading && !assessment) {
    return (
      <section
        id="guidance"
        aria-label="Daily guidance loading"
        className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 lg:px-8"
      >
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
          <div className="h-7 w-3/4 rounded bg-[var(--surface-muted)]" />
          <div className="mt-3 h-4 w-40 rounded bg-[var(--surface-muted)]" />
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-32 rounded-xl bg-[var(--surface-muted)]" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!assessment) return null;

  const guidance = getGuidanceForAssessment(assessment);
  const meta = RISK_META[assessment.riskLevel];

  return (
    <section
      id="guidance"
      aria-labelledby="guidance-heading"
      className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-6">
          <div className="max-w-3xl">
            <span
              className="inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium"
              style={{ color: meta.color, backgroundColor: meta.bg, borderColor: meta.border }}
            >
              Daily reflection · {meta.label}
            </span>
            <blockquote
              id="guidance-heading"
              className="mt-3 text-2xl font-medium tracking-tight leading-snug text-[var(--ink)] sm:text-3xl"
            >
              &ldquo;{guidance.quote.text}&rdquo;
            </blockquote>
            <p className="mt-2 text-sm font-medium text-[var(--ink-muted)]">
              {guidance.quote.author}
            </p>
          </div>

          <div className="text-xs text-[var(--ink-muted)]">
            Tailored from live {assessment.label || "pollutant"} telemetry
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {guidance.advices.map((item) => (
            <article
              key={item.category}
              className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-5"
            >
              <div className="text-xs font-semibold text-[var(--teal)]">{item.category}</div>
              <h3 className="mt-1.5 text-base font-semibold text-[var(--ink)]">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{item.detail}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
