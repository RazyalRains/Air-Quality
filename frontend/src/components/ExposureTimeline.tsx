"use client";

import { useState } from "react";
import type { HourlyDetail, RecommendedWindow } from "@/lib/api";
import { RISK_META } from "@/lib/riskStyles";

interface ExposureTimelineProps {
  hourlyDetail: HourlyDetail[];
  recommendedWindows: RecommendedWindow[];
  analyzedHour: number;
}

export function ExposureTimeline({
  hourlyDetail,
  recommendedWindows,
  analyzedHour,
}: ExposureTimelineProps) {
  const [selectedHour, setSelectedHour] = useState<number>(analyzedHour);

  const hours = [...hourlyDetail].sort((a, b) => a.hour - b.hour);
  const recommendedSet = new Set(
    recommendedWindows.map((w) => Number.parseInt(w.start.slice(0, 2), 10))
  );

  const activePoint = hours.find((h) => h.hour === selectedHour) ?? hours[0];

  const width = 680;
  const height = 180;
  const padLeft = 38;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xForHour = (h: number) => padLeft + (h / 23) * plotW;
  const yForProb = (p: number) => padTop + (1 - Math.min(1, Math.max(0, p))) * plotH;

  const linePoints = hours
    .map((h) => `${xForHour(h.hour).toFixed(1)},${yForProb(h.high_risk_probability).toFixed(1)}`)
    .join(" ");

  return (
    <section
      aria-labelledby="timeline-heading"
      className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="timeline-heading" className="text-lg font-semibold">
            24-hour exposure scan
          </h2>
          <p className="text-sm text-[var(--ink-muted)]">
            High-risk probability across each hour of the day holding current pollutants constant.
          </p>
        </div>
        {activePoint && (
          <div className="text-sm tabular-nums text-[var(--ink)]">
            <span className="font-medium">
              {String(activePoint.hour).padStart(2, "0")}:00–
              {String((activePoint.hour + 1) % 24).padStart(2, "0")}:00
            </span>{" "}
            <span style={{ color: RISK_META[activePoint.predicted_risk].color }}>
              {RISK_META[activePoint.predicted_risk].label}
            </span>{" "}
            ({(activePoint.high_risk_probability * 100).toFixed(1)}% high-risk prob)
          </div>
        )}
      </div>

      <div className="mt-4 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px]"
          role="img"
          aria-label="24-hour high-risk probability curve"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = yForProb(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#DCE2DC"
                  strokeDasharray={tick === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 6}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#4E5E5A"
                  className="tabular-nums"
                >
                  {Math.round(tick * 100)}%
                </text>
              </g>
            );
          })}

          {hours.map((h) => {
            if (!recommendedSet.has(h.hour)) return null;
            const x = xForHour(h.hour);
            const bandW = plotW / 24;
            return (
              <rect
                key={`win-${h.hour}`}
                x={Math.max(padLeft, x - bandW / 2)}
                y={padTop}
                width={bandW}
                height={plotH}
                fill="#0E6F62"
                fillOpacity="0.12"
              />
            );
          })}

          {hours.length > 1 && (
            <polyline
              fill="none"
              stroke="#111C1A"
              strokeWidth="2"
              points={linePoints}
            />
          )}

          {hours.map((h) => {
            const x = xForHour(h.hour);
            const y = yForProb(h.high_risk_probability);
            const isAnalyzed = h.hour === analyzedHour;
            const isSelected = h.hour === selectedHour;
            const color = RISK_META[h.predicted_risk].color;
            return (
              <g key={h.hour}>
                {isAnalyzed && (
                  <line
                    x1={x}
                    y1={padTop}
                    x2={x}
                    y2={padTop + plotH}
                    stroke="#111C1A"
                    strokeDasharray="2 2"
                    strokeOpacity="0.45"
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 5.5 : 3.5}
                  fill={color}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                  className="cursor-pointer"
                  onClick={() => setSelectedHour(h.hour)}
                />
                {h.hour % 3 === 0 && (
                  <text
                    x={x}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#4E5E5A"
                    className="tabular-nums"
                  >
                    {String(h.hour).padStart(2, "0")}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1" aria-label="Select hour to inspect">
        {hours.map((h) => {
          const active = h.hour === selectedHour;
          const isBest = recommendedSet.has(h.hour);
          return (
            <button
              key={h.hour}
              type="button"
              onClick={() => setSelectedHour(h.hour)}
              aria-pressed={active}
              className={`rounded px-1.5 py-0.5 text-xs tabular-nums border ${
                active
                  ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                  : isBest
                    ? "border-[var(--teal)] bg-[var(--teal-soft)] text-[var(--teal)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--ink-muted)]"
              }`}
            >
              {String(h.hour).padStart(2, "0")}
            </button>
          );
        })}
      </div>

      <div className="mt-4 border-t border-[var(--border)] pt-3">
        <h3 className="text-sm font-medium">Recommended lowest-risk windows</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {recommendedWindows.map((w) => {
            const meta = RISK_META[w.predicted_risk];
            return (
              <div
                key={`${w.start}-${w.end}`}
                className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm tabular-nums"
                style={{ borderColor: meta.border, backgroundColor: meta.bg }}
              >
                <span className="font-semibold text-[var(--ink)]">
                  {w.start}–{w.end}
                </span>
                <span style={{ color: meta.color }}>
                  {meta.label} ({(w.risk * 100).toFixed(1)}% high-risk)
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
