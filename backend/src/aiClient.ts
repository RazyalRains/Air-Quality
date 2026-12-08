import { z } from "zod";
import type { CreateAssessmentInput } from "./validation.js";

export class UpstreamError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

const riskLevelSchema = z.enum(["low", "moderate", "high"]);

const aiRiskResponseSchema = z.object({
  risk: riskLevelSchema,
  probabilities: z.object({
    low: z.number().min(0).max(1),
    moderate: z.number().min(0).max(1),
    high: z.number().min(0).max(1),
  }),
  pollution_cluster: z.number().int().min(0),
  pollution_profile: z.string(),
});

const aiWindowsResponseSchema = z.object({
  recommended_windows: z.array(
    z.object({
      start: z.string(),
      end: z.string(),
      risk: z.number().min(0).max(1),
      predicted_risk: riskLevelSchema,
    })
  ),
  hourly_detail: z.array(
    z.object({
      hour: z.number().int().min(0).max(23),
      high_risk_probability: z.number().min(0).max(1),
      predicted_risk: riskLevelSchema,
    })
  ),
});

const aiSimilarResponseSchema = z.object({
  matches: z.array(
    z.object({
      datetime: z.string(),
      distance: z.number().min(0),
      PM10: z.number(),
      SO2: z.number(),
      NO2: z.number(),
      CO: z.number(),
      O3: z.number(),
    })
  ),
  note: z.string().optional(),
});

const aiHealthResponseSchema = z.object({
  status: z.string(),
  n_features: z.number().int().positive(),
});

export type AiRiskResult = z.infer<typeof aiRiskResponseSchema>;
export type AiWindowsResult = z.infer<typeof aiWindowsResponseSchema>;
export type AiSimilarResult = z.infer<typeof aiSimilarResponseSchema>;
export type AiHealthResult = z.infer<typeof aiHealthResponseSchema>;

export interface AiClient {
  health(): Promise<AiHealthResult>;
  predictRisk(input: CreateAssessmentInput): Promise<AiRiskResult>;
  recommendWindows(input: CreateAssessmentInput): Promise<AiWindowsResult>;
  findSimilar(input: CreateAssessmentInput): Promise<AiSimilarResult>;
}

async function requestAi<T>(
  baseUrl: string,
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit,
  timeoutMs: number
): Promise<T> {
  const url = `${baseUrl.replace(/\/$/, "")}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new UpstreamError(504, `AI service request timed out (${path})`);
    }
    throw new UpstreamError(502, `AI service unreachable (${path})`);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new UpstreamError(502, `AI service returned invalid JSON (${path})`);
  }

  if (!response.ok) {
    const errMsg =
      typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
        ? body.error
        : `AI service error (${response.status})`;
    throw new UpstreamError(502, errMsg);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new UpstreamError(502, `AI service response schema mismatch (${path})`);
  }

  return parsed.data;
}

export function createAiClient(baseUrl: string): AiClient {
  const jsonPost = (payload: unknown): RequestInit => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  return {
    health() {
      return requestAi(baseUrl, "/health", aiHealthResponseSchema, { method: "GET" }, 3000);
    },
    predictRisk(input) {
      return requestAi(
        baseUrl,
        "/risk",
        aiRiskResponseSchema,
        jsonPost({
          PM10: input.PM10,
          SO2: input.SO2,
          NO2: input.NO2,
          CO: input.CO,
          O3: input.O3,
          hour: input.hour,
          month: input.month,
        }),
        15000
      );
    },
    recommendWindows(input) {
      return requestAi(
        baseUrl,
        "/recommend-window",
        aiWindowsResponseSchema,
        jsonPost({
          PM10: input.PM10,
          SO2: input.SO2,
          NO2: input.NO2,
          CO: input.CO,
          O3: input.O3,
          month: input.month,
          n_windows: input.n_windows,
        }),
        15000
      );
    },
    findSimilar(input) {
      return requestAi(
        baseUrl,
        "/similar",
        aiSimilarResponseSchema,
        jsonPost({
          PM10: input.PM10,
          SO2: input.SO2,
          NO2: input.NO2,
          CO: input.CO,
          O3: input.O3,
          n_results: input.n_results,
        }),
        15000
      );
    },
  };
}
