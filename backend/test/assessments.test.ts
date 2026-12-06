import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app.js";
import { UpstreamError, type AiClient } from "../src/aiClient.js";
import type { LiveAirClient } from "../src/liveAirClient.js";
import type { WeatherClient } from "../src/weatherClient.js";
import type { AssessmentDb } from "../src/routes/assessments.js";

function makeFakeDeps(overrides?: {
  dbHealthy?: boolean;
  aiHealthy?: boolean;
  aiFail?: boolean;
  liveAirFail?: boolean;
  weatherFail?: boolean;
}) {
  const store = new Map<string, Record<string, unknown>>();
  let seq = 1;

  const db: AssessmentDb = {
    async ping() {
      if (overrides?.dbHealthy === false) throw new Error("DB down");
    },
    async createAssessment(data) {
      const id = `test_${seq++}`;
      const record = { id, ...data, createdAt: new Date("2026-12-06T12:00:00Z").toISOString() };
      store.set(id, record);
      return record;
    },
    async listAssessments({ limit, offset, risk, q }) {
      let items = Array.from(store.values());
      if (risk) items = items.filter((r) => r.riskLevel === risk);
      if (q) {
        const needle = q.toLowerCase();
        items = items.filter((r) => typeof r.label === "string" && r.label.toLowerCase().includes(needle));
      }
      return { items: items.slice(offset, offset + limit), total: items.length };
    },
    async getStats() {
      const items = Array.from(store.values());
      const byRisk = { low: 0, moderate: 0, high: 0 };
      for (const item of items) {
        const lvl = item.riskLevel as "low" | "moderate" | "high";
        byRisk[lvl]++;
      }
      return {
        total: items.length,
        byRisk,
        averages: { pm10: items.length ? 65 : null, so2: null, no2: null, co: null, o3: null },
      };
    },
    async findAssessmentById(id) {
      return store.get(id) ?? null;
    },
    async deleteAssessmentById(id) {
      return store.delete(id);
    },
  };

  const ai: AiClient = {
    async health() {
      if (overrides?.aiHealthy === false) throw new UpstreamError(502, "AI down");
      return { status: "ok", n_features: 22 };
    },
    async predictRisk() {
      if (overrides?.aiFail) throw new UpstreamError(504, "AI timed out");
      return {
        risk: "low",
        probabilities: { low: 0.85, moderate: 0.12, high: 0.03 },
        pollution_cluster: 1,
        pollution_profile: "cluster_1",
      };
    },
    async recommendWindows() {
      return {
        recommended_windows: [{ start: "06:00", end: "07:00", risk: 0.02, predicted_risk: "low" }],
        hourly_detail: Array.from({ length: 24 }, (_, hour) => ({
          hour,
          high_risk_probability: 0.05,
          predicted_risk: "low" as const,
        })),
      };
    },
    async findSimilar() {
      return {
        matches: [
          {
            datetime: "2015-05-01 14:00:00",
            distance: 0.012,
            PM10: 60,
            SO2: 7,
            NO2: 30,
            CO: 600,
            O3: 75,
          },
        ],
      };
    },
  };

  const liveAir: LiveAirClient = {
    async fetchReading({ lat, lon }) {
      if (overrides?.liveAirFail) {
        throw new UpstreamError(502, "Live air-quality provider is unreachable.");
      }
      const hasCoords = lat !== undefined && lon !== undefined;
      return {
        PM10: 59.4,
        SO2: 12.2,
        NO2: 31.1,
        CO: 292,
        O3: 49,
        hour: 18,
        month: 12,
        locationName: hasCoords ? "Cairo, Egypt" : "Port Said, Egypt",
        latitude: hasCoords ? lat : 31.2677,
        longitude: hasCoords ? lon : 32.3039,
        timezone: "Africa/Cairo",
        observedAt: "2026-12-06T18:00",
        locationAccuracy: hasCoords ? "gps" : "ip",
        provider: "Open-Meteo Air Quality",
      };
    },
  };

  const weather: WeatherClient = {
    async fetchWeather({ lat, lon, locationName }) {
      if (overrides?.weatherFail) {
        throw new UpstreamError(502, "Weather provider is unreachable.");
      }
      const hasCoords = lat !== undefined && lon !== undefined;
      const hourly = Array.from({ length: 25 }, (_, i) => {
        const period: "past" | "now" | "forecast" =
          i < 12 ? "past" : i === 12 ? "now" : "forecast";
        const hourNum = (6 + i) % 24;
        const day = 6 + Math.floor((6 + i) / 24);
        const label = `${String(hourNum).padStart(2, "0")}:00`;
        return {
          time: `2026-12-${String(day).padStart(2, "0")}T${label}`,
          label,
          period,
          temperature: Math.round((13 + Math.sin(i / 4) * 4) * 10) / 10,
          humidity: 70,
          precipProb: i > 14 ? 15 : 0,
          precipitation: 0,
          windSpeed: 16.5,
          weatherCode: 1,
          condition: "Mainly clear",
        };
      });

      return {
        locationName: locationName || (hasCoords ? "Cairo, Egypt" : "Port Said, Egypt"),
        latitude: hasCoords ? lat : 31.2677,
        longitude: hasCoords ? lon : 32.3039,
        timezone: "Africa/Cairo",
        observedAt: "2026-12-06T18:15",
        locationAccuracy: hasCoords ? "gps" : "ip",
        provider: "Open-Meteo Forecast",
        current: {
          temperature: 15.7,
          apparentTemperature: 13.0,
          humidity: 71,
          windSpeed: 19.4,
          precipitation: 0,
          weatherCode: 1,
          condition: "Mainly clear",
        },
        summary: {
          past12hMinTemp: 12.1,
          past12hMaxTemp: 18.2,
          next12hMinTemp: 12.0,
          next12hMaxTemp: 16.4,
          next12hMaxPrecipProb: 15,
          next12hAvgWind: 16.5,
          expectation: "Mainly clear expected over the next 12 hours, holding steady between 12°C and 16.4°C.",
        },
        hourly,
      };
    },
  };

  return { db, ai, liveAir, weather };
}

async function withServer(
  app: ReturnType<typeof createApp>,
  fn: (baseUrl: string) => Promise<void>
) {
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("AirWise backend API", () => {
  it("validates pollutant bounds and rejects negative PM10 or invalid hour", async () => {
    const deps = makeFakeDeps();
    const app = createApp({ ...deps, corsOrigin: "http://localhost:3000", enableRateLimit: false });

    await withServer(app, async (base) => {
      const res = await fetch(`${base}/api/assessments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ PM10: -1, SO2: 8, NO2: 30, CO: 600, O3: 70, hour: 24, month: 0 }),
      });
      assert.equal(res.status, 400);
      const body = (await res.json()) as { error: string; issues: unknown[] };
      assert.equal(body.error, "Validation failed");
      assert.ok(body.issues.length >= 3);
    });
  });

  it("creates, lists, inspects, aggregates, and deletes an assessment", async () => {
    const deps = makeFakeDeps();
    const app = createApp({ ...deps, corsOrigin: "http://localhost:3000", enableRateLimit: false });

    await withServer(app, async (base) => {
      const createRes = await fetch(`${base}/api/assessments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "  North Station  ",
          PM10: 65,
          SO2: 8,
          NO2: 32,
          CO: 650,
          O3: 75,
          hour: 14,
          month: 6,
        }),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as Record<string, unknown>;
      assert.equal(created.label, "North Station");
      assert.equal(created.riskLevel, "low");
      assert.equal(created.pollutionProfile, "Cleaner Air / Photochemical Ozone Regime");

      const id = created.id as string;

      const listRes = await fetch(`${base}/api/assessments?risk=low&q=North`);
      assert.equal(listRes.status, 200);
      const list = (await listRes.json()) as { total: number; items: unknown[] };
      assert.equal(list.total, 1);

      const statsRes = await fetch(`${base}/api/assessments/stats`);
      assert.equal(statsRes.status, 200);
      const stats = (await statsRes.json()) as { total: number; byRisk: { low: number } };
      assert.equal(stats.total, 1);
      assert.equal(stats.byRisk.low, 1);

      const getRes = await fetch(`${base}/api/assessments/${id}`);
      assert.equal(getRes.status, 200);

      const delRes = await fetch(`${base}/api/assessments/${id}`, { method: "DELETE" });
      assert.equal(delRes.status, 204);

      const missingRes = await fetch(`${base}/api/assessments/${id}`);
      assert.equal(missingRes.status, 404);

      const missingDelRes = await fetch(`${base}/api/assessments/${id}`, { method: "DELETE" });
      assert.equal(missingDelRes.status, 404);

      const badIdRes = await fetch(`${base}/api/assessments/bad$id`);
      assert.equal(badIdRes.status, 400);

      const badJsonRes = await fetch(`${base}/api/assessments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      });
      assert.equal(badJsonRes.status, 400);
    });
  });

  it("returns 504 on AI timeout and 503 on degraded health", async () => {
    const deps = makeFakeDeps({ aiFail: true, aiHealthy: false });
    const app = createApp({ ...deps, corsOrigin: "http://localhost:3000", enableRateLimit: false });

    await withServer(app, async (base) => {
      const healthRes = await fetch(`${base}/api/health`);
      assert.equal(healthRes.status, 503);
      const health = (await healthRes.json()) as { status: string; db: string; ai: string };
      assert.equal(health.status, "degraded");
      assert.equal(health.db, "ok");
      assert.equal(health.ai, "error");

      const postRes = await fetch(`${base}/api/assessments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ PM10: 65, SO2: 8, NO2: 32, CO: 650, O3: 75, hour: 14, month: 6 }),
      });
      assert.equal(postRes.status, 504);
    });
  });

  it("fetches live air by IP fallback and GPS coordinates, and validates partial coordinates", async () => {
    const deps = makeFakeDeps();
    const app = createApp({ ...deps, corsOrigin: "http://localhost:3000", enableRateLimit: false });

    await withServer(app, async (base) => {
      const ipRes = await fetch(`${base}/api/assessments/live`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(ipRes.status, 201);
      const ipBody = (await ipRes.json()) as {
        label: string;
        pm10: number;
        liveMeta: { locationName: string; locationAccuracy: string; provider: string };
      };
      assert.equal(ipBody.label, "Port Said, Egypt (Live)");
      assert.equal(ipBody.pm10, 59.4);
      assert.equal(ipBody.liveMeta.locationAccuracy, "ip");
      assert.equal(ipBody.liveMeta.provider, "Open-Meteo Air Quality");

      const gpsRes = await fetch(`${base}/api/assessments/live`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: 30.04, lon: 31.23 }),
      });
      assert.equal(gpsRes.status, 201);
      const gpsBody = (await gpsRes.json()) as {
        liveMeta: { locationName: string; locationAccuracy: string; latitude: number };
      };
      assert.equal(gpsBody.liveMeta.locationAccuracy, "gps");
      assert.equal(gpsBody.liveMeta.locationName, "Cairo, Egypt");
      assert.equal(gpsBody.liveMeta.latitude, 30.04);

      const partialRes = await fetch(`${base}/api/assessments/live`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: 30.04 }),
      });
      assert.equal(partialRes.status, 400);
    });
  });

  it("returns 502 when external live air provider fails", async () => {
    const deps = makeFakeDeps({ liveAirFail: true });
    const app = createApp({ ...deps, corsOrigin: "http://localhost:3000", enableRateLimit: false });

    await withServer(app, async (base) => {
      const res = await fetch(`${base}/api/assessments/live`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 502);
    });
  });

  it("returns past 12h and next 12h weather expectations for IP fallback and GPS query", async () => {
    const deps = makeFakeDeps();
    const app = createApp({ ...deps, corsOrigin: "http://localhost:3000", enableRateLimit: false });

    await withServer(app, async (base) => {
      const ipRes = await fetch(`${base}/api/weather`);
      assert.equal(ipRes.status, 200);
      const ipBody = (await ipRes.json()) as {
        locationAccuracy: string;
        summary: { expectation: string };
        hourly: Array<{ period: string }>;
      };
      assert.equal(ipBody.locationAccuracy, "ip");
      assert.ok(ipBody.summary.expectation.includes("next 12 hours"));
      assert.equal(ipBody.hourly.length, 25);
      assert.equal(ipBody.hourly.filter((h) => h.period === "past").length, 12);
      assert.equal(ipBody.hourly.filter((h) => h.period === "now").length, 1);
      assert.equal(ipBody.hourly.filter((h) => h.period === "forecast").length, 12);

      const gpsRes = await fetch(`${base}/api/weather?lat=31.26&lon=32.30&locationName=Port+Said`);
      assert.equal(gpsRes.status, 200);
      const gpsBody = (await gpsRes.json()) as {
        locationAccuracy: string;
        locationName: string;
      };
      assert.equal(gpsBody.locationAccuracy, "gps");
      assert.equal(gpsBody.locationName, "Port Said");

      const partialRes = await fetch(`${base}/api/weather?lat=31.26`);
      assert.equal(partialRes.status, 400);
    });
  });

  it("returns 502 when external weather provider fails", async () => {
    const deps = makeFakeDeps({ weatherFail: true });
    const app = createApp({ ...deps, corsOrigin: "http://localhost:3000", enableRateLimit: false });

    await withServer(app, async (base) => {
      const res = await fetch(`${base}/api/weather`);
      assert.equal(res.status, 502);
    });
  });
});
