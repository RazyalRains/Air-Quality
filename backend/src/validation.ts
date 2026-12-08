import { z } from "zod";

const pollutantNumber = z.number().finite().min(0).max(50000);

export const createAssessmentSchema = z.object({
  label: z.preprocess(
    (val) => (typeof val === "string" ? (val.trim() === "" ? undefined : val.trim()) : val),
    z.string().max(120).optional()
  ),
  PM10: pollutantNumber,
  SO2: pollutantNumber,
  NO2: pollutantNumber,
  CO: pollutantNumber,
  O3: pollutantNumber,
  hour: z.number().int().min(0).max(23),
  month: z.number().int().min(1).max(12),
  n_windows: z.number().int().min(1).max(24).default(3),
  n_results: z.number().int().min(1).max(20).default(5),
});

export type CreateAssessmentInput = z.infer<typeof createAssessmentSchema>;

export const liveAssessmentSchema = z
  .object({
    lat: z.number().finite().min(-90).max(90).optional(),
    lon: z.number().finite().min(-180).max(180).optional(),
    label: z.preprocess(
      (val) => (typeof val === "string" ? (val.trim() === "" ? undefined : val.trim()) : val),
      z.string().max(120).optional()
    ),
    n_windows: z.number().int().min(1).max(24).default(3),
    n_results: z.number().int().min(1).max(20).default(5),
  })
  .refine((v) => (v.lat === undefined) === (v.lon === undefined), {
    message: "lat and lon must either both be provided or both omitted",
  });

export const weatherQuerySchema = z
  .object({
    lat: z.coerce.number().finite().min(-90).max(90).optional(),
    lon: z.coerce.number().finite().min(-180).max(180).optional(),
    locationName: z.preprocess(
      (val) => (typeof val === "string" ? (val.trim() === "" ? undefined : val.trim()) : val),
      z.string().max(120).optional()
    ),
  })
  .refine((v) => (v.lat === undefined) === (v.lon === undefined), {
    message: "lat and lon must either both be provided or both omitted",
  });

export const listAssessmentsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
  risk: z.enum(["low", "moderate", "high"]).optional(),
  q: z.preprocess(
    (val) => (typeof val === "string" ? (val.trim() === "" ? undefined : val.trim()) : val),
    z.string().max(120).optional()
  ),
});

export const idParamSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid assessment id");

// Derived from inverse-transforming kmeans_model.joblib centroids through scaler.joblib
export const CLUSTER_PROFILES: Record<number, { name: string; summary: string }> = {
  0: {
    name: "Elevated Traffic & Particulate Haze",
    summary:
      "Moderate-high PM10 (~152 ug/m3), elevated NO2 (~74) and CO (~1638), with suppressed O3 (~30) typical of urban traffic and stagnant air.",
  },
  1: {
    name: "Cleaner Air / Photochemical Ozone Regime",
    summary:
      "Lower PM10 (~61 ug/m3), SO2 (~7), NO2 (~30), and CO (~629) paired with higher ambient O3 (~78).",
  },
  2: {
    name: "Severe Industrial & Combustion Episode",
    summary:
      "Heavy PM10 (~244 ug/m3), SO2 (~70), NO2 (~106), and CO (~3580) with strongly titrated O3 (~22).",
  },
};
