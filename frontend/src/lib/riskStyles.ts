import type { RiskLevel } from "./presets";

export const RISK_META: Record<
  RiskLevel,
  { label: string; color: string; bg: string; border: string; summary: string }
> = {
  low: {
    label: "Low risk",
    color: "#0E6F62",
    bg: "#E8F4F1",
    border: "#B8DDD5",
    summary: "Estimated PM2.5 risk is low under these pollutant and time conditions.",
  },
  moderate: {
    label: "Moderate risk",
    color: "#A85B10",
    bg: "#FBF2E6",
    border: "#E6C89F",
    summary: "Sensitive groups should limit prolonged outdoor exertion.",
  },
  high: {
    label: "High risk",
    color: "#B03028",
    bg: "#FAECEB",
    border: "#E5B5B2",
    summary: "Elevated PM2.5-equivalent hazard predicted; avoid strenuous outdoor activity.",
  },
};
