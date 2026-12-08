import type { RiskLevel } from "./presets";

export interface RecommendedWindow {
  start: string;
  end: string;
  risk: number;
  predicted_risk: RiskLevel;
}

export interface HourlyDetail {
  hour: number;
  high_risk_probability: number;
  predicted_risk: RiskLevel;
}

export interface SimilarMatch {
  datetime: string;
  distance: number;
  PM10: number;
  SO2: number;
  NO2: number;
  CO: number;
  O3: number;
}

export interface Assessment {
  id: string;
  label: string | null;
  pm10: number;
  so2: number;
  no2: number;
  co: number;
  o3: number;
  hour: number;
  month: number;
  nWindows: number;
  nResults: number;
  riskLevel: RiskLevel;
  probLow: number;
  probModerate: number;
  probHigh: number;
  pollutionCluster: number;
  pollutionProfile: string;
  recommendedWindows: RecommendedWindow[];
  hourlyDetail: HourlyDetail[];
  similarMatches: SimilarMatch[];
  similarNote: string | null;
  createdAt: string;
}

export type AssessmentSummary = Omit<
  Assessment,
  "recommendedWindows" | "hourlyDetail" | "similarMatches" | "similarNote" | "nWindows" | "nResults"
>;

export interface AssessmentListResponse {
  items: AssessmentSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface AssessmentStats {
  total: number;
  byRisk: { low: number; moderate: number; high: number };
  averages: {
    pm10: number | null;
    so2: number | null;
    no2: number | null;
    co: number | null;
    o3: number | null;
  };
}

export interface HealthStatus {
  status: "ok" | "degraded";
  db: "ok" | "error";
  ai: "ok" | "error";
  nFeatures: number | null;
}

export interface LiveLocationMeta {
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  observedAt: string;
  locationAccuracy: "gps" | "ip";
  provider: string;
}

export interface LiveAssessmentResponse extends Assessment {
  liveMeta: LiveLocationMeta;
}

export interface CreateLiveAssessmentPayload {
  lat?: number;
  lon?: number;
  label?: string;
  n_windows?: number;
  n_results?: number;
}

export interface WeatherHourPoint {
  time: string;
  label: string;
  period: "past" | "now" | "forecast";
  temperature: number;
  humidity: number;
  precipProb: number;
  precipitation: number;
  windSpeed: number;
  weatherCode: number;
  condition: string;
}

export interface WeatherSnapshot {
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  observedAt: string;
  locationAccuracy: "gps" | "ip";
  provider: string;
  current: {
    temperature: number;
    apparentTemperature: number;
    humidity: number;
    windSpeed: number;
    precipitation: number;
    weatherCode: number;
    condition: string;
  };
  summary: {
    past12hMinTemp: number;
    past12hMaxTemp: number;
    next12hMinTemp: number;
    next12hMaxTemp: number;
    next12hMaxPrecipProb: number;
    next12hAvgWind: number;
    expectation: string;
  };
  hourly: WeatherHourPoint[];
}

export interface CreateAssessmentPayload {
  label?: string;
  PM10: number;
  SO2: number;
  NO2: number;
  CO: number;
  O3: number;
  hour: number;
  month: number;
  n_windows: number;
  n_results: number;
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as {
      error?: string;
      issues?: Array<{ path: string; message: string }>;
    };
    if (body.issues?.length) {
      return `${body.error ?? "Validation failed"}: ${body.issues
        .map((i) => `${i.path} (${i.message})`)
        .join(", ")}`;
    }
    if (body.error) return body.error;
  } catch {
    // Ignore non-JSON error body
  }
  return `Request failed with status ${res.status}`;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch("/api/health", { cache: "no-store" });
  return (await res.json()) as HealthStatus;
}

export async function fetchStats(): Promise<AssessmentStats> {
  const res = await fetch("/api/assessments/stats", { cache: "no-store" });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return (await res.json()) as AssessmentStats;
}

export async function fetchAssessments(params: {
  risk?: RiskLevel | "";
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<AssessmentListResponse> {
  const qs = new URLSearchParams();
  if (params.risk) qs.set("risk", params.risk);
  if (params.q?.trim()) qs.set("q", params.q.trim());
  qs.set("limit", String(params.limit ?? 15));
  qs.set("offset", String(params.offset ?? 0));

  const res = await fetch(`/api/assessments?${qs.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return (await res.json()) as AssessmentListResponse;
}

export async function fetchAssessmentById(id: string): Promise<Assessment> {
  const res = await fetch(`/api/assessments/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return (await res.json()) as Assessment;
}

export async function createAssessment(payload: CreateAssessmentPayload): Promise<Assessment> {
  const res = await fetch("/api/assessments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return (await res.json()) as Assessment;
}

export async function createLiveAssessment(
  payload: CreateLiveAssessmentPayload = {}
): Promise<LiveAssessmentResponse> {
  const res = await fetch("/api/assessments/live", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return (await res.json()) as LiveAssessmentResponse;
}

export async function deleteAssessment(id: string): Promise<void> {
  const res = await fetch(`/api/assessments/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await readErrorMessage(res));
}

export async function fetchWeather(params?: {
  lat?: number;
  lon?: number;
  locationName?: string;
}): Promise<WeatherSnapshot> {
  const qs = new URLSearchParams();
  if (params?.lat !== undefined && params?.lon !== undefined) {
    qs.set("lat", String(params.lat));
    qs.set("lon", String(params.lon));
  }
  if (params?.locationName?.trim()) {
    qs.set("locationName", params.locationName.trim());
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const res = await fetch(`/api/weather${suffix}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return (await res.json()) as WeatherSnapshot;
}
