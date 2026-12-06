"use client";

import { useEffect, useState } from "react";
import type { WeatherHourPoint, WeatherSnapshot } from "@/lib/api";

type WeatherMetric = "temperature" | "precipProb" | "windSpeed" | "humidity";

interface MetricConfig {
  key: WeatherMetric;
  label: string;
  unit: string;
  fixedRange?: [number, number];
}

const METRICS: MetricConfig[] = [
  { key: "temperature", label: "Temperature (°C)", unit: "°C" },
  { key: "precipProb", label: "Rain chance (%)", unit: "%", fixedRange: [0, 100] },
  { key: "windSpeed", label: "Wind (km/h)", unit: "km/h" },
  { key: "humidity", label: "Humidity (%)", unit: "%", fixedRange: [0, 100] },
];

interface WeatherTimelineProps {
  weather: WeatherSnapshot | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function getMetricValue(point: WeatherHourPoint, metric: WeatherMetric): number {
  return point[metric];
}

export function WeatherTimeline({ weather, loading, error, onRetry }: WeatherTimelineProps) {
  const [metric, setMetric] = useState<WeatherMetric>("temperature");
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  useEffect(() => {
    if (!weather?.hourly.length) return;
    const nowIdx = weather.hourly.findIndex((p) => p.period === "now");
    setSelectedIndex(nowIdx >= 0 ? nowIdx : Math.floor(weather.hourly.length / 2));
  }, [weather]);

  if (loading && !weather) {
    return (
      <section
        id="weather"
        aria-label="Weather outlook loading"
        className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8"
      >
        <div className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
          <div className="h-6 w-56 rounded bg-[var(--surface-muted)]" />
          <div className="mt-2 h-4 w-80 max-w-full rounded bg-[var(--surface-muted)]" />
          <div className="mt-6 grid gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 rounded-xl bg-[var(--surface-muted)]" />
            ))}
          </div>
          <div className="mt-6 h-52 rounded-xl bg-[var(--surface-muted)]" />
        </div>
      </section>
    );
  }

  if (error && !weather) {
    return (
      <section
        id="weather"
        aria-labelledby="weather-error-heading"
        className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8"
      >
        <div className="min-w-0 rounded-2xl border border-[var(--crimson-border)] bg-[var(--crimson-soft)] p-6 text-sm text-[var(--crimson)]">
          <h2 id="weather-error-heading" className="text-base font-semibold">
            Weather outlook unavailable
          </h2>
          <p className="mt-1">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-lg border border-[var(--crimson-border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--ink-muted)]"
          >
            Retry weather
          </button>
        </div>
      </section>
    );
  }

  if (!weather || weather.hourly.length === 0) return null;

  const points = weather.hourly;
  const nowIdx = points.findIndex((p) => p.period === "now");
  const safeNowIdx = nowIdx >= 0 ? nowIdx : Math.floor(points.length / 2);
  const activeIdx = Math.min(points.length - 1, Math.max(0, selectedIndex));
  const selected = points[activeIdx];
  const metricCfg = METRICS.find((m) => m.key === metric) ?? METRICS[0];

  const values = points.map((p) => getMetricValue(p, metric));
  let minVal = metricCfg.fixedRange ? metricCfg.fixedRange[0] : Math.min(...values);
  let maxVal = metricCfg.fixedRange ? metricCfg.fixedRange[1] : Math.max(...values);
  if (!metricCfg.fixedRange) {
    const span = maxVal - minVal;
    const pad = span < 2 ? 2 : span * 0.18;
    minVal = Math.floor((minVal - pad) * 10) / 10;
    maxVal = Math.ceil((maxVal + pad) * 10) / 10;
    if (metric === "windSpeed" && minVal < 0) minVal = 0;
  }
  const valueSpan = Math.max(1, maxVal - minVal);

  const width = 760;
  const height = 220;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 26;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xForIdx = (i: number) =>
    points.length > 1 ? padLeft + (i / (points.length - 1)) * plotW : padLeft + plotW / 2;
  const yForVal = (v: number) => padTop + (1 - (v - minVal) / valueSpan) * plotH;

  const pastPoints = points.slice(0, safeNowIdx + 1);
  const forecastPoints = points.slice(safeNowIdx);

  const pastLine = pastPoints
    .map((p, idx) => `${xForIdx(idx).toFixed(1)},${yForVal(getMetricValue(p, metric)).toFixed(1)}`)
    .join(" ");

  const forecastLine = forecastPoints
    .map(
      (p, offset) =>
        `${xForIdx(safeNowIdx + offset).toFixed(1)},${yForVal(getMetricValue(p, metric)).toFixed(1)}`
    )
    .join(" ");

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    value: Math.round((minVal + ratio * valueSpan) * 10) / 10,
    y: padTop + (1 - ratio) * plotH,
  }));

  const nowX = xForIdx(safeNowIdx);

  return (
    <section
      id="weather"
      aria-labelledby="weather-heading"
      className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
          <div className="min-w-0 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--ink-muted)]">
              <span>{weather.locationName}</span>
              <span aria-hidden="true">·</span>
              <span>{weather.current.condition}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{weather.observedAt.replace("T", " ")}</span>
            </div>
            <h2 id="weather-heading" className="mt-1.5 text-2xl font-semibold tracking-tight">
              Weather &amp; 12-hour outlook
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
              {weather.summary.expectation}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-2.5 text-xs">
              <div className="font-medium text-[var(--ink-muted)]">Past 12h range</div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--ink)]">
                {weather.summary.past12hMinTemp}° to {weather.summary.past12hMaxTemp}°C
              </div>
            </div>
            <div className="rounded-xl border border-[var(--teal-border)] bg-[var(--teal-soft)] px-3.5 py-2.5 text-xs">
              <div className="font-medium text-[var(--teal)]">Next 12h expected</div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--ink)]">
                {weather.summary.next12hMinTemp}° to {weather.summary.next12hMaxTemp}°C ·{" "}
                {weather.summary.next12hMaxPrecipProb}% rain
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3.5">
            <div className="text-xs font-medium text-[var(--ink-muted)]">Now</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink)]">
              {weather.current.temperature}°C
            </div>
            <div className="text-xs text-[var(--ink-muted)]">
              Feels like {weather.current.apparentTemperature}°C
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3.5">
            <div className="text-xs font-medium text-[var(--ink-muted)]">Humidity</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink)]">
              {weather.current.humidity}%
            </div>
            <div className="text-xs text-[var(--ink-muted)]">{weather.current.condition}</div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3.5">
            <div className="text-xs font-medium text-[var(--ink-muted)]">Wind speed</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink)]">
              {weather.current.windSpeed} km/h
            </div>
            <div className="text-xs text-[var(--ink-muted)]">
              Next 12h avg {weather.summary.next12hAvgWind} km/h
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3.5">
            <div className="text-xs font-medium text-[var(--ink-muted)]">Precipitation</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink)]">
              {weather.current.precipitation} mm
            </div>
            <div className="text-xs text-[var(--ink-muted)]">
              Peak {weather.summary.next12hMaxPrecipProb}% next 12h
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Select weather chart metric"
            className="flex flex-wrap gap-1.5"
          >
            {METRICS.map((m) => {
              const active = m.key === metric;
              return (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMetric(m.key)}
                  className={`smooth-interactive rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    active
                      ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                      : "border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:border-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-[var(--ink)]">
              <span
                className="rounded-full border px-2 py-0.5 font-medium"
                style={{
                  color: selected.period === "past" ? "#4E5E5A" : "#0E6F62",
                  backgroundColor: selected.period === "past" ? "#EEF1EE" : "#E8F4F1",
                  borderColor: selected.period === "past" ? "#DCE2DC" : "#B8DDD5",
                }}
              >
                {selected.period === "now"
                  ? "Now"
                  : selected.period === "past"
                    ? "Past 12h"
                    : "Expected"}
              </span>
              <span className="font-mono font-semibold">{selected.label}</span>
              <span>{selected.condition}</span>
              <span className="text-[var(--ink-muted)]">
                {selected.temperature}°C · {selected.precipProb}% rain · {selected.windSpeed} km/h ·{" "}
                {selected.humidity}% RH
              </span>
            </div>
          )}
        </div>

        <div className="mt-4 max-w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[520px]"
            role="img"
            aria-label={`Past 12 hours and next 12 hours ${metricCfg.label} chart`}
          >
            <rect
              x={nowX}
              y={padTop}
              width={Math.max(0, width - padRight - nowX)}
              height={plotH}
              fill="#0E6F62"
              fillOpacity="0.06"
            />

            <text
              x={padLeft + Math.max(8, (nowX - padLeft) / 2)}
              y={14}
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              fill="#4E5E5A"
            >
              Past 12h
            </text>
            <text
              x={nowX + Math.max(8, (width - padRight - nowX) / 2)}
              y={14}
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              fill="#0E6F62"
            >
              Next 12h forecast
            </text>

            {yTicks.map((tick) => (
              <g key={tick.ratio}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={width - padRight}
                  y2={tick.y}
                  stroke="#DCE2DC"
                  strokeDasharray={tick.ratio === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 6}
                  y={tick.y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#4E5E5A"
                  className="tabular-nums"
                >
                  {tick.value}
                </text>
              </g>
            ))}

            <line
              x1={nowX}
              y1={padTop}
              x2={nowX}
              y2={padTop + plotH}
              stroke="#111C1A"
              strokeDasharray="3 3"
              strokeOpacity="0.55"
            />

            {metric === "precipProb" &&
              points.map((p, idx) => {
                const barW = Math.max(6, plotW / points.length - 6);
                const x = xForIdx(idx) - barW / 2;
                const y = yForVal(p.precipProb);
                const barH = Math.max(0, padTop + plotH - y);
                return (
                  <rect
                    key={`bar-${p.time}`}
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx="2"
                    fill={p.period === "past" ? "#4E5E5A" : "#0E6F62"}
                    fillOpacity="0.2"
                  />
                );
              })}

            {pastPoints.length > 1 && (
              <polyline
                fill="none"
                stroke="#4E5E5A"
                strokeWidth="2.2"
                points={pastLine}
              />
            )}

            {forecastPoints.length > 1 && (
              <polyline
                fill="none"
                stroke="#0E6F62"
                strokeWidth="2.4"
                strokeDasharray="5 3"
                points={forecastLine}
              />
            )}

            {points.map((p, idx) => {
              const x = xForIdx(idx);
              const y = yForVal(getMetricValue(p, metric));
              const isSelected = idx === activeIdx;
              const isPast = p.period === "past";
              const isNow = p.period === "now";
              const fill = isNow ? "#111C1A" : isPast ? "#4E5E5A" : "#0E6F62";

              return (
                <g key={p.time}>
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 5.5 : isNow ? 4.5 : 3.2}
                    fill={fill}
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                    className="cursor-pointer"
                    onClick={() => setSelectedIndex(idx)}
                  />
                  {(idx % 3 === 0 || isNow) && (
                    <text
                      x={x}
                      y={height - 8}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight={isNow ? "600" : "400"}
                      fill={isNow ? "#111C1A" : "#4E5E5A"}
                      className="tabular-nums"
                    >
                      {isNow ? "Now" : p.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div
          className="mt-3 flex flex-wrap items-center gap-1"
          aria-label="Inspect weather by hour"
        >
          {points.map((p, idx) => {
            const isSelected = idx === activeIdx;
            const isNow = p.period === "now";
            return (
              <button
                key={p.time}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedIndex(idx)}
                className={`rounded border px-1.5 py-0.5 font-mono text-xs tabular-nums ${
                  isSelected
                    ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                    : isNow
                      ? "border-[var(--teal)] bg-[var(--teal-soft)] text-[var(--teal)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--ink-muted)]"
                }`}
              >
                {isNow ? "Now" : p.label.slice(0, 2)}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
