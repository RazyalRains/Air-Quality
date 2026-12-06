import type { Assessment, HealthStatus, LiveLocationMeta } from "@/lib/api";
import { getGuidanceForAssessment } from "@/lib/guidance";
import { RISK_META } from "@/lib/riskStyles";

interface LandingHeroProps {
  health: HealthStatus | null;
  active: Assessment | null;
  liveMeta: LiveLocationMeta | null;
  liveLoading: boolean;
  liveError: string | null;
  geoBusy: boolean;
  onUseGps: () => void;
  onRefreshLive: () => void;
}

export function LandingHero({
  health,
  active,
  liveMeta,
  liveLoading,
  liveError,
  geoBusy,
  onUseGps,
  onRefreshLive,
}: LandingHeroProps) {
  const verdictMeta = active ? RISK_META[active.riskLevel] : null;
  const bestWindow = active?.recommendedWindows[0] ?? null;
  const guidance = active ? getGuidanceForAssessment(active) : null;

  const servicesReady = health !== null && health.ai === "ok" && health.db === "ok";
  const servicesLabel =
    health === null
      ? "Checking services"
      : servicesReady
        ? "Services ready"
        : "Service degraded";

  const metrics = active
    ? [
        { key: "PM10", value: active.pm10 },
        { key: "NO2", value: active.no2 },
        { key: "O3", value: active.o3 },
        { key: "SO2", value: active.so2 },
        { key: "CO", value: active.co },
      ]
    : [];

  return (
    <>
      <header className="sticky top-3 z-40 mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/85 px-4 py-2.5 backdrop-blur-md">
          <a href="#live" className="flex items-center gap-2.5 text-base font-semibold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--teal-soft)] text-[var(--teal)]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M3 8h11a3 3 0 1 0-3-3" />
                <path d="M3 12h15a3 3 0 1 1-3 3" />
                <path d="M3 16h7a2.5 2.5 0 1 1-2.5 2.5" />
              </svg>
            </span>
            <span>AirWise</span>
          </a>

          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1 sm:gap-2 text-sm">
            {[
              { href: "#live", label: "Live air" },
              { href: "#guidance", label: "Guidance" },
              { href: "#weather", label: "Weather" },
              { href: "#scan", label: "24h scan" },
              { href: "#telemetry", label: "Telemetry" },
              { href: "#history", label: "History" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="smooth-interactive rounded-lg px-2.5 py-1.5 font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-1 text-xs font-medium text-[var(--ink-muted)]">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{
                backgroundColor:
                  health === null
                    ? "#94a3b8"
                    : servicesReady
                      ? "var(--teal)"
                      : "var(--crimson)",
              }}
              aria-hidden="true"
            />
            <span>{servicesLabel}</span>
          </div>
        </div>
      </header>

      <section
        id="live"
        aria-labelledby="hero-heading"
        className="mx-auto max-w-[1240px] px-4 pt-10 pb-12 sm:px-6 lg:px-8 lg:pt-16 lg:pb-16"
      >
        <div className="grid items-start gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
          <div className="min-w-0 max-w-[680px]">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-muted)]">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{
                  backgroundColor: liveLoading
                    ? "#94a3b8"
                    : liveError
                      ? "var(--crimson)"
                      : "var(--teal)",
                }}
                aria-hidden="true"
              />
              {liveLoading ? (
                <span>Detecting your location and fetching live air readings...</span>
              ) : liveMeta ? (
                <span>
                  {liveMeta.locationName} ·{" "}
                  {liveMeta.locationAccuracy === "gps" ? "GPS location" : "Approximate IP location"}
                </span>
              ) : (
                <span>Ready for live or custom pollutant telemetry</span>
              )}
            </div>

            <h1
              id="hero-heading"
              className="hero-headline mt-5 text-4xl font-semibold tracking-tight leading-[1.08] sm:text-5xl lg:text-6xl"
            >
              Know the air
              <br />
              before you step out.
            </h1>

            <p className="mt-5 max-w-[54ch] text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg">
              AirWise reads live pollutant levels for your location, estimates PM2.5 health risk
              without requiring a local PM2.5 sensor, and pairs the forecast with calm daily advice.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={liveMeta?.locationAccuracy === "gps" ? onRefreshLive : onUseGps}
                disabled={liveLoading || geoBusy}
                className="smooth-interactive rounded-lg bg-[var(--teal)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
              >
                {geoBusy
                  ? "Locating via GPS..."
                  : liveLoading
                    ? "Fetching live air..."
                    : liveMeta?.locationAccuracy === "gps"
                      ? "Refresh local air"
                      : "Use precise GPS"}
              </button>

              {liveMeta && liveMeta.locationAccuracy !== "gps" && (
                <button
                  type="button"
                  onClick={onRefreshLive}
                  disabled={liveLoading}
                  className="smooth-interactive rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] hover:border-[var(--ink-muted)] active:scale-[0.98] disabled:opacity-60"
                >
                  Refresh reading
                </button>
              )}

              <a
                href="#scan"
                className="smooth-interactive rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Inspect 24h scan
              </a>
            </div>

            {liveError && (
              <div
                role="alert"
                className="mt-4 max-w-xl rounded-xl border border-[var(--crimson-border)] bg-[var(--crimson-soft)] px-4 py-3 text-sm text-[var(--crimson)]"
              >
                <p>{liveError}</p>
                <button
                  type="button"
                  onClick={onRefreshLive}
                  className="mt-2 font-semibold underline underline-offset-2"
                >
                  Try live fetch again
                </button>
              </div>
            )}

            <p className="mt-8 border-t border-[var(--border)] pt-5 text-xs text-[var(--ink-muted)]">
              Powered by Open-Meteo Air Quality · Random Forest &amp; K-Means · 335,059 historical
              observations
            </p>
          </div>

          <aside
            aria-label="Live local air summary"
            className="card-enter min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6"
          >
            {liveLoading && !active ? (
              <div className="space-y-5" aria-busy="true" aria-label="Loading live local air">
                <div className="flex items-center justify-between gap-3">
                  <div className="h-4 w-36 rounded bg-[var(--surface-muted)]" />
                  <div className="h-6 w-20 rounded-full bg-[var(--surface-muted)]" />
                </div>
                <div className="space-y-2">
                  <div className="h-9 w-48 rounded bg-[var(--surface-muted)]" />
                  <div className="h-4 w-64 rounded bg-[var(--surface-muted)]" />
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-16 rounded-xl bg-[var(--surface-muted)]" />
                  ))}
                </div>
                <div className="h-16 rounded-xl bg-[var(--surface-muted)]" />
              </div>
            ) : active && verdictMeta ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--ink-muted)]">
                    {liveMeta
                      ? `${liveMeta.locationName} · ${liveMeta.observedAt.replace("T", " ")}`
                      : active.label || "Current assessment"}
                  </span>
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums"
                    style={{
                      color: verdictMeta.color,
                      backgroundColor: verdictMeta.bg,
                      borderColor: verdictMeta.border,
                    }}
                  >
                    {verdictMeta.label}
                  </span>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-3xl font-semibold tracking-tight text-[var(--ink)]">
                      {verdictMeta.label}
                    </h2>
                    <span className="font-mono text-sm tabular-nums text-[var(--ink-muted)]">
                      {Math.round(
                        (active.riskLevel === "high"
                          ? active.probHigh
                          : active.riskLevel === "moderate"
                            ? active.probModerate
                            : active.probLow) * 100
                      )}
                      % confidence
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-muted)]">{active.pollutionProfile}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {metrics.map((m) => (
                    <div
                      key={m.key}
                      className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2.5"
                    >
                      <div className="text-xs font-medium text-[var(--ink-muted)]">{m.key}</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--ink)]">
                        {m.value}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)]">ug/m3</div>
                    </div>
                  ))}
                </div>

                {bestWindow && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--teal-border)] bg-[var(--teal-soft)] px-4 py-3">
                    <div>
                      <div className="text-xs font-medium text-[var(--teal)]">
                        Calmest outdoor window today
                      </div>
                      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--ink)]">
                        {bestWindow.start} to {bestWindow.end}
                      </div>
                    </div>
                    <div className="text-xs font-medium tabular-nums text-[var(--teal)]">
                      {Math.round(bestWindow.risk * 100)}% high-risk prob
                    </div>
                  </div>
                )}

                {guidance && (
                  <div className="border-t border-[var(--border)] pt-4">
                    <p className="text-sm leading-relaxed text-[var(--ink)]">
                      &ldquo;{guidance.quote.text}&rdquo;
                    </p>
                    <div className="mt-1 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                      <span>{guidance.quote.author}</span>
                      <a
                        href="#guidance"
                        className="font-medium text-[var(--teal)] hover:underline underline-offset-2"
                      >
                        Read tailored advice
                      </a>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 py-4">
                <h2 className="text-lg font-semibold text-[var(--ink)]">
                  Waiting for your first reading
                </h2>
                <p className="text-sm text-[var(--ink-muted)]">
                  Use live detection above or enter pollutant values in the telemetry panel below to
                  generate a local risk forecast and tailored advice.
                </p>
                <button
                  type="button"
                  onClick={onRefreshLive}
                  className="smooth-interactive rounded-lg bg-[var(--teal)] px-3.5 py-2 text-sm font-semibold text-white hover:opacity-95"
                >
                  Fetch live local air
                </button>
              </div>
            )}
          </aside>
        </div>
      </section>
    </>
  );
}
