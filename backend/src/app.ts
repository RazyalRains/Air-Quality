import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { ZodError } from "zod";
import { UpstreamError, type AiClient } from "./aiClient.js";
import { createLiveAirClient, type LiveAirClient } from "./liveAirClient.js";
import { createWeatherClient, type WeatherClient } from "./weatherClient.js";
import { createAssessmentsRouter, type AssessmentDb } from "./routes/assessments.js";
import { createWeatherRouter } from "./routes/weather.js";

export interface AppDependencies {
  db: AssessmentDb;
  ai: AiClient;
  liveAir?: LiveAirClient;
  weather?: WeatherClient;
  corsOrigin: string;
  enableRateLimit?: boolean;
}

export function createApp(deps: AppDependencies) {
  const app = express();
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(cors({ origin: deps.corsOrigin }));
  app.use(express.json({ limit: "32kb" }));

  if (deps.enableRateLimit !== false) {
    const analyzeLimiter = rateLimit({
      windowMs: 60_000,
      limit: 60,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "Too many assessment requests; try again shortly." },
    });
    app.post("/api/assessments", analyzeLimiter);
    app.post("/api/assessments/live", analyzeLimiter);
    app.get("/api/weather", analyzeLimiter);
  }

  app.get("/api/health", async (_req, res) => {
    const [dbCheck, aiCheck] = await Promise.allSettled([
      deps.db.ping(),
      deps.ai.health(),
    ]);

    const dbOk = dbCheck.status === "fulfilled";
    const aiOk = aiCheck.status === "fulfilled";

    res.status(dbOk && aiOk ? 200 : 503).json({
      status: dbOk && aiOk ? "ok" : "degraded",
      db: dbOk ? "ok" : "error",
      ai: aiOk ? "ok" : "error",
      nFeatures: aiOk ? aiCheck.value.n_features : null,
    });
  });

  app.use(
    "/api/assessments",
    createAssessmentsRouter({
      db: deps.db,
      ai: deps.ai,
      liveAir: deps.liveAir ?? createLiveAirClient(),
    })
  );

  app.use(
    "/api/weather",
    createWeatherRouter({
      weather: deps.weather ?? createWeatherClient(),
    })
  );

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && "status" in err && err.status === 400) {
      res.status(400).json({ error: "Invalid JSON request body" });
      return;
    }
    if (err instanceof ZodError) {
      res.status(400).json({
        error: "Validation failed",
        issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      });
      return;
    }
    if (err instanceof UpstreamError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }

    console.error("Unhandled backend error:", err);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
