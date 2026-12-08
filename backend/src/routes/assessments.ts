import { Router } from "express";
import type { AiClient } from "../aiClient.js";
import type { LiveAirClient } from "../liveAirClient.js";
import {
  CLUSTER_PROFILES,
  createAssessmentSchema,
  idParamSchema,
  listAssessmentsQuerySchema,
  liveAssessmentSchema,
  type CreateAssessmentInput,
} from "../validation.js";

export interface AssessmentDb {
  ping(): Promise<void>;
  createAssessment(data: {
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
    riskLevel: "low" | "moderate" | "high";
    probLow: number;
    probModerate: number;
    probHigh: number;
    pollutionCluster: number;
    pollutionProfile: string;
    recommendedWindows: unknown;
    hourlyDetail: unknown;
    similarMatches: unknown;
    similarNote: string | null;
  }): Promise<unknown>;
  listAssessments(params: {
    limit: number;
    offset: number;
    risk?: "low" | "moderate" | "high";
    q?: string;
  }): Promise<{ items: unknown[]; total: number }>;
  getStats(): Promise<{
    total: number;
    byRisk: { low: number; moderate: number; high: number };
    averages: {
      pm10: number | null;
      so2: number | null;
      no2: number | null;
      co: number | null;
      o3: number | null;
    };
  }>;
  findAssessmentById(id: string): Promise<unknown | null>;
  deleteAssessmentById(id: string): Promise<boolean>;
}

async function runAndPersistAssessment(
  deps: { db: AssessmentDb; ai: AiClient },
  input: CreateAssessmentInput
) {
  const [riskRes, windowsRes, similarRes] = await Promise.all([
    deps.ai.predictRisk(input),
    deps.ai.recommendWindows(input),
    deps.ai.findSimilar(input),
  ]);

  const profile =
    CLUSTER_PROFILES[riskRes.pollution_cluster]?.name ?? riskRes.pollution_profile;

  return deps.db.createAssessment({
    label: input.label ?? null,
    pm10: input.PM10,
    so2: input.SO2,
    no2: input.NO2,
    co: input.CO,
    o3: input.O3,
    hour: input.hour,
    month: input.month,
    nWindows: input.n_windows,
    nResults: input.n_results,
    riskLevel: riskRes.risk,
    probLow: riskRes.probabilities.low,
    probModerate: riskRes.probabilities.moderate,
    probHigh: riskRes.probabilities.high,
    pollutionCluster: riskRes.pollution_cluster,
    pollutionProfile: profile,
    recommendedWindows: windowsRes.recommended_windows,
    hourlyDetail: windowsRes.hourly_detail,
    similarMatches: similarRes.matches,
    similarNote: similarRes.note ?? null,
  });
}

export function createAssessmentsRouter(deps: {
  db: AssessmentDb;
  ai: AiClient;
  liveAir: LiveAirClient;
}): Router {
  const router = Router();

  router.post("/", async (req, res) => {
    const input = createAssessmentSchema.parse(req.body);
    const saved = await runAndPersistAssessment(deps, input);
    res.status(201).json(saved);
  });

  // Register /live and /stats before /:id so neither is matched as an assessment id
  router.post("/live", async (req, res) => {
    const input = liveAssessmentSchema.parse(req.body ?? {});
    const reading = await deps.liveAir.fetchReading({
      lat: input.lat,
      lon: input.lon,
      clientIp: req.ip,
    });

    const assessmentInput = createAssessmentSchema.parse({
      label: input.label ?? `${reading.locationName} (Live)`.slice(0, 120),
      PM10: reading.PM10,
      SO2: reading.SO2,
      NO2: reading.NO2,
      CO: reading.CO,
      O3: reading.O3,
      hour: reading.hour,
      month: reading.month,
      n_windows: input.n_windows,
      n_results: input.n_results,
    });

    const saved = await runAndPersistAssessment(deps, assessmentInput);
    res.status(201).json({
      ...(saved as Record<string, unknown>),
      liveMeta: {
        locationName: reading.locationName,
        latitude: reading.latitude,
        longitude: reading.longitude,
        timezone: reading.timezone,
        observedAt: reading.observedAt,
        locationAccuracy: reading.locationAccuracy,
        provider: reading.provider,
      },
    });
  });

  router.get("/stats", async (_req, res) => {
    const stats = await deps.db.getStats();
    res.json(stats);
  });

  router.get("/", async (req, res) => {
    const query = listAssessmentsQuerySchema.parse(req.query);
    const { items, total } = await deps.db.listAssessments(query);
    res.json({ items, total, limit: query.limit, offset: query.offset });
  });

  router.get("/:id", async (req, res) => {
    const id = idParamSchema.parse(req.params.id);
    const item = await deps.db.findAssessmentById(id);
    if (!item) {
      res.status(404).json({ error: "Assessment not found" });
      return;
    }
    res.json(item);
  });

  router.delete("/:id", async (req, res) => {
    const id = idParamSchema.parse(req.params.id);
    const deleted = await deps.db.deleteAssessmentById(id);
    if (!deleted) {
      res.status(404).json({ error: "Assessment not found" });
      return;
    }
    res.status(204).end();
  });

  return router;
}
