"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createAssessment,
  createLiveAssessment,
  deleteAssessment,
  fetchAssessmentById,
  fetchAssessments,
  fetchHealth,
  fetchStats,
  fetchWeather,
  type Assessment,
  type AssessmentStats,
  type AssessmentSummary,
  type HealthStatus,
  type LiveAssessmentResponse,
  type LiveLocationMeta,
  type WeatherSnapshot,
} from "@/lib/api";
import {
  MONTH_NAMES,
  POLLUTANT_SPECS,
  SCENARIO_PRESETS,
  type RiskLevel,
  type ScenarioPreset,
} from "@/lib/presets";
import { AssessmentHistory } from "./AssessmentHistory";
import { ExposureTimeline } from "./ExposureTimeline";
import { GuidanceSection } from "./GuidanceSection";
import { LandingHero } from "./LandingHero";
import { RiskVerdict } from "./RiskVerdict";
import { SimilarAnalogsTable } from "./SimilarAnalogsTable";
import { WeatherTimeline } from "./WeatherTimeline";

interface FormValues {
  label: string;
  PM10: string;
  SO2: string;
  NO2: string;
  CO: string;
  O3: string;
  hour: string;
  month: string;
  n_windows: string;
  n_results: string;
}

const DEFAULT_PRESET = SCENARIO_PRESETS[1];

function presetToForm(p: ScenarioPreset): FormValues {
  return {
    label: p.label,
    PM10: String(p.PM10),
    SO2: String(p.SO2),
    NO2: String(p.NO2),
    CO: String(p.CO),
    O3: String(p.O3),
    hour: String(p.hour),
    month: String(p.month),
    n_windows: "3",
    n_results: "5",
  };
}

function assessmentToForm(a: Assessment): FormValues {
  return {
    label: a.label ?? "",
    PM10: String(a.pm10),
    SO2: String(a.so2),
    NO2: String(a.no2),
    CO: String(a.co),
    O3: String(a.o3),
    hour: String(a.hour),
    month: String(a.month),
    n_windows: String(a.nWindows || 3),
    n_results: String(a.nResults || 5),
  };
}

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Locate and read",
    detail:
      "Detects your area automatically by IP or optional GPS and pulls real-time PM10, NO2, SO2, CO, and O3 readings from Open-Meteo.",
  },
  {
    step: "02",
    title: "Estimate PM2.5 risk",
    detail:
      "Runs a 22-feature Random Forest classifier, K-Means pollution regime clustering, and cosine KNN analog search over 335,059 historical observations.",
  },
  {
    step: "03",
    title: "Act on calm windows",
    detail:
      "Translates raw pollutant vectors into lowest-risk outdoor hours, a steady reflection quote, and practical indoor and breathing advice.",
  },
];

export function AirWiseApp() {
  const [form, setForm] = useState<FormValues>(() => presetToForm(DEFAULT_PRESET));
  const [active, setActive] = useState<Assessment | null>(null);
  const [liveMeta, setLiveMeta] = useState<LiveLocationMeta | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [history, setHistory] = useState<AssessmentSummary[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [stats, setStats] = useState<AssessmentStats | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [riskFilter, setRiskFilter] = useState<RiskLevel | "">("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const autoFetchedRef = useRef(false);

  const loadHistory = useCallback(async (risk: RiskLevel | "", q: string) => {
    setLoadingHistory(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        fetchAssessments({ risk, q, limit: 15, offset: 0 }),
        fetchStats(),
      ]);
      setHistory(listRes.items);
      setHistoryTotal(listRes.total);
      setStats(statsRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load saved assessments");
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const loadWeather = useCallback(
    async (params?: { lat?: number; lon?: number; locationName?: string }) => {
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const snapshot = await fetchWeather(params);
        setWeather(snapshot);
      } catch (err) {
        setWeatherError(
          err instanceof Error ? err.message : "Could not load weather expectations."
        );
      } finally {
        setWeatherLoading(false);
      }
    },
    []
  );

  const runLiveFetch = useCallback(
    async (overrideCoords?: { lat: number; lon: number }) => {
      setLiveLoading(true);
      setLiveError(null);
      try {
        const res: LiveAssessmentResponse = await createLiveAssessment(
          overrideCoords ? { lat: overrideCoords.lat, lon: overrideCoords.lon } : {}
        );
        const { liveMeta: nextMeta, ...assessment } = res;
        setActive(assessment);
        setLiveMeta(nextMeta);
        setForm(assessmentToForm(assessment));
        if (overrideCoords) {
          setCoords(overrideCoords);
        }
        await Promise.all([
          loadHistory(riskFilter, searchQuery),
          loadWeather({
            lat: nextMeta.latitude,
            lon: nextMeta.longitude,
            locationName: nextMeta.locationName,
          }),
        ]);
      } catch (err) {
        setLiveError(
          err instanceof Error
            ? err.message
            : "Could not fetch live local air readings right now."
        );
        void loadWeather(overrideCoords);
      } finally {
        setLiveLoading(false);
      }
    },
    [loadHistory, loadWeather, riskFilter, searchQuery]
  );

  useEffect(() => {
    void fetchHealth()
      .then(setHealth)
      .catch(() => setHealth({ status: "degraded", db: "error", ai: "error", nFeatures: null }));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadHistory(riskFilter, searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [loadHistory, riskFilter, searchQuery]);

  // Automatic location-based live fetch on initial mount (guarded for React StrictMode)
  useEffect(() => {
    if (autoFetchedRef.current) return;
    autoFetchedRef.current = true;

    async function bootstrapLive() {
      if (
        typeof navigator !== "undefined" &&
        "permissions" in navigator &&
        "geolocation" in navigator
      ) {
        try {
          const perm = await navigator.permissions.query({ name: "geolocation" });
          if (perm.state === "granted") {
            const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: false,
                timeout: 5000,
                maximumAge: 300_000,
              });
            });
            await runLiveFetch({
              lat: pos.coords.latitude,
              lon: pos.coords.longitude,
            });
            return;
          }
        } catch {
          // Fall back cleanly to IP geolocation below
        }
      }
      await runLiveFetch();
    }

    void bootstrapLive();
  }, [runLiveFetch]);

  function handleUseGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLiveError("Browser geolocation is unavailable here. Showing approximate IP detection.");
      return;
    }

    setGeoBusy(true);
    setLiveError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false);
        void runLiveFetch({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
      },
      (err) => {
        setGeoBusy(false);
        setLiveError(
          err.code === err.PERMISSION_DENIED
            ? "Location access was declined. Keeping approximate IP-based air detection."
            : "Could not read your GPS coordinates. Keeping approximate IP-based detection."
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 }
    );
  }

  function handleRefreshLive() {
    void runLiveFetch(coords ?? undefined);
  }

  async function handleSelectHistory(id: string) {
    setErrorMsg(null);
    try {
      const full = await fetchAssessmentById(id);
      setActive(full);
      setForm(assessmentToForm(full));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load assessment details");
    }
  }

  async function handleDeleteHistory(id: string) {
    await deleteAssessment(id);
    if (active?.id === id) setActive(null);
    await loadHistory(riskFilter, searchQuery);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = {
      label: form.label.trim() || undefined,
      PM10: Number(form.PM10),
      SO2: Number(form.SO2),
      NO2: Number(form.NO2),
      CO: Number(form.CO),
      O3: Number(form.O3),
      hour: Number(form.hour),
      month: Number(form.month),
      n_windows: Number(form.n_windows),
      n_results: Number(form.n_results),
    };

    for (const spec of POLLUTANT_SPECS) {
      const val = parsed[spec.key];
      if (!Number.isFinite(val) || val < spec.min || val > spec.max) {
        setErrorMsg(`${spec.key} must be a number between ${spec.min} and ${spec.max}.`);
        return;
      }
    }
    if (!Number.isInteger(parsed.hour) || parsed.hour < 0 || parsed.hour > 23) {
      setErrorMsg("Hour must be an integer between 0 and 23.");
      return;
    }
    if (!Number.isInteger(parsed.month) || parsed.month < 1 || parsed.month > 12) {
      setErrorMsg("Month must be an integer between 1 and 12.");
      return;
    }
    if (!Number.isInteger(parsed.n_windows) || parsed.n_windows < 1 || parsed.n_windows > 12) {
      setErrorMsg("Best windows must be an integer between 1 and 12.");
      return;
    }
    if (!Number.isInteger(parsed.n_results) || parsed.n_results < 1 || parsed.n_results > 20) {
      setErrorMsg("Analog matches must be an integer between 1 and 20.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createAssessment(parsed);
      setActive(created);
      await loadHistory(riskFilter, searchQuery);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Analysis request failed");
    } finally {
      setSubmitting(false);
    }
  }

  function applyPreset(preset: ScenarioPreset) {
    setForm(presetToForm(preset));
    setErrorMsg(null);
  }

  return (
    <div className="min-h-screen pb-14">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <LandingHero
        health={health}
        active={active}
        liveMeta={liveMeta}
        liveLoading={liveLoading}
        liveError={liveError}
        geoBusy={geoBusy}
        onUseGps={handleUseGps}
        onRefreshLive={handleRefreshLive}
      />

      <main id="main-content">
        <GuidanceSection assessment={active} loading={liveLoading} />

        <WeatherTimeline
          weather={weather}
          loading={weatherLoading}
          error={weatherError}
          onRetry={() =>
            void loadWeather(
              coords
                ? { ...coords, locationName: liveMeta?.locationName }
                : liveMeta
                  ? {
                      lat: liveMeta.latitude,
                      lon: liveMeta.longitude,
                      locationName: liveMeta.locationName,
                    }
                  : undefined
            )
          }
        />

        <section
          aria-labelledby="how-heading"
          className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 lg:px-8"
        >
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="how-heading" className="text-xl font-semibold tracking-tight">
                How AirWise works
              </h2>
              <span className="text-xs text-[var(--ink-muted)]">
                Zero manual setup required on arrival
              </span>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {HOW_IT_WORKS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-5"
                >
                  <span className="font-mono text-xs font-semibold text-[var(--teal)]">
                    {item.step}
                  </span>
                  <h3 className="mt-1.5 text-base font-semibold text-[var(--ink)]">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          id="telemetry"
          aria-labelledby="telemetry-heading"
          className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8"
        >
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="telemetry-heading" className="text-2xl font-semibold tracking-tight">
                Telemetry workbench
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                Inspect your live forecast in depth, test custom pollutant readings, or compare
                cluster scenarios.
              </p>
            </div>

            {stats && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs tabular-nums text-[var(--ink-muted)]">
                Saved: <strong className="text-[var(--ink)]">{stats.total}</strong> (
                {stats.byRisk.low} low / {stats.byRisk.moderate} mod / {stats.byRisk.high} high)
                {stats.averages.pm10 !== null ? ` · Avg PM10 ${stats.averages.pm10} ug/m3` : ""}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
            <section
              aria-labelledby="input-heading"
              className="h-fit min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <h3 id="input-heading" className="text-lg font-semibold">
                Pollutant snapshot
              </h3>
              <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
                Auto-populated from your location or tuned manually in ug/m3.
              </p>

              <div
                className="mt-3 grid grid-cols-3 gap-1.5"
                role="group"
                aria-label="Scenario presets"
              >
                {SCENARIO_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p)}
                    title={p.description}
                    className="smooth-interactive rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--teal)]"
                  >
                    {p.name.split(" ")[0]}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                <div>
                  <label htmlFor="field-label" className="block text-sm font-medium">
                    Station or note (optional)
                  </label>
                  <input
                    id="field-label"
                    type="text"
                    maxLength={120}
                    value={form.label}
                    onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder="e.g. Downtown Sensor 4"
                    className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm focus:border-[var(--teal)] focus:outline-none"
                  />
                </div>

                {POLLUTANT_SPECS.map((spec) => {
                  const id = `field-${spec.key}`;
                  const hintId = `${id}-hint`;
                  return (
                    <div key={spec.key}>
                      <div className="flex items-baseline justify-between gap-2">
                        <label htmlFor={id} className="text-sm font-medium">
                          {spec.label}
                        </label>
                        <span className="text-xs text-[var(--ink-muted)]">{spec.unit}</span>
                      </div>
                      <span id={hintId} className="block text-xs text-[var(--ink-muted)]">
                        {spec.medianHint}
                      </span>
                      <input
                        id={id}
                        type="number"
                        min={spec.min}
                        max={spec.max}
                        step={spec.step}
                        required
                        aria-describedby={hintId}
                        value={form[spec.key]}
                        onChange={(e) => setForm((f) => ({ ...f, [spec.key]: e.target.value }))}
                        className="field-input mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-sm tabular-nums focus:border-[var(--teal)] focus:outline-none"
                      />
                      <div className="field-error">
                        Enter a valid number between {spec.min} and {spec.max}.
                      </div>
                    </div>
                  );
                })}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="field-hour" className="block text-sm font-medium">
                      Hour (0 to 23)
                    </label>
                    <input
                      id="field-hour"
                      type="number"
                      min={0}
                      max={23}
                      step={1}
                      required
                      value={form.hour}
                      onChange={(e) => setForm((f) => ({ ...f, hour: e.target.value }))}
                      className="field-input mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-sm tabular-nums focus:border-[var(--teal)] focus:outline-none"
                    />
                    <div className="field-error">Hour must be 0 to 23.</div>
                  </div>

                  <div>
                    <label htmlFor="field-month" className="block text-sm font-medium">
                      Month
                    </label>
                    <select
                      id="field-month"
                      value={form.month}
                      onChange={(e) => setForm((f) => ({ ...f, month: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-sm focus:border-[var(--teal)] focus:outline-none"
                    >
                      {MONTH_NAMES.map((name, idx) => (
                        <option key={name} value={idx + 1}>
                          {idx + 1} · {name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="field-windows" className="block text-sm font-medium">
                      Best windows
                    </label>
                    <input
                      id="field-windows"
                      type="number"
                      min={1}
                      max={12}
                      step={1}
                      required
                      value={form.n_windows}
                      onChange={(e) => setForm((f) => ({ ...f, n_windows: e.target.value }))}
                      className="field-input mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-sm tabular-nums focus:border-[var(--teal)] focus:outline-none"
                    />
                    <div className="field-error">Choose 1 to 12 windows.</div>
                  </div>

                  <div>
                    <label htmlFor="field-results" className="block text-sm font-medium">
                      Analog matches
                    </label>
                    <input
                      id="field-results"
                      type="number"
                      min={1}
                      max={20}
                      step={1}
                      required
                      value={form.n_results}
                      onChange={(e) => setForm((f) => ({ ...f, n_results: e.target.value }))}
                      className="field-input mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-sm tabular-nums focus:border-[var(--teal)] focus:outline-none"
                    />
                    <div className="field-error">Choose 1 to 20 matches.</div>
                  </div>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[var(--crimson-border)] bg-[var(--crimson-soft)] px-3 py-2 text-xs text-[var(--crimson)]"
                  >
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="smooth-interactive w-full rounded-lg bg-[var(--teal)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
                >
                  {submitting ? "Running AI analysis..." : "Run custom analysis"}
                </button>
              </form>
            </section>

            <div className="min-w-0 space-y-6">
              {active ? (
                <>
                  <RiskVerdict assessment={active} />
                  <div id="scan">
                    <ExposureTimeline
                      key={active.id}
                      hourlyDetail={active.hourlyDetail}
                      recommendedWindows={active.recommendedWindows}
                      analyzedHour={active.hour}
                    />
                  </div>
                  <SimilarAnalogsTable
                    matches={active.similarMatches}
                    note={active.similarNote}
                  />
                </>
              ) : (
                <section className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8">
                  <h3 className="text-xl font-semibold">Ready for pollutant telemetry</h3>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-muted)]">
                    AirWise estimates PM2.5 health risk without needing a PM2.5 sensor. Submit the
                    five companion readings on the left, or click any saved assessment below, to
                    inspect Random Forest probabilities, K-Means pollution regime, 24-hour lowest
                    risk outdoor windows, and cosine-nearest historical matches.
                  </p>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    {SCENARIO_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p)}
                        className="smooth-interactive rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-left hover:border-[var(--teal)]"
                      >
                        <div className="text-sm font-semibold">{p.name}</div>
                        <div className="mt-1 text-xs text-[var(--ink-muted)]">{p.description}</div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        </section>

        <div id="history" className="mx-auto mt-6 max-w-[1240px] px-4 sm:px-6 lg:px-8">
          <AssessmentHistory
            items={history}
            total={historyTotal}
            selectedId={active?.id ?? null}
            riskFilter={riskFilter}
            searchQuery={searchQuery}
            loading={loadingHistory}
            onRiskFilterChange={setRiskFilter}
            onSearchChange={setSearchQuery}
            onSelect={(id) => void handleSelectHistory(id)}
            onDelete={handleDeleteHistory}
          />
        </div>
      </main>

      <footer className="mx-auto mt-12 max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-6 text-xs text-[var(--ink-muted)]">
          <span>AirWise Telemetry · Live air &amp; weather via Open-Meteo</span>
          <span>
            ML service:{" "}
            {health === null
              ? "checking"
              : health.ai === "ok"
                ? `ready (${health.nFeatures ?? 22} features)`
                : "offline"}{" "}
            · Postgres:{" "}
            {health === null ? "checking" : health.db === "ok" ? "connected" : "error"}
          </span>
        </div>
      </footer>
    </div>
  );
}
