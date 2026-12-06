import "dotenv/config";
import type { Prisma, PrismaClient } from "./generated/prisma/client.js";
import { createPrismaClient } from "./db.js";
import { createAiClient } from "./aiClient.js";
import { createApp } from "./app.js";
import type { AssessmentDb } from "./routes/assessments.js";

function round2(n: number | null): number | null {
  return n === null ? null : Math.round(n * 100) / 100;
}

function isPrismaNotFound(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2025"
  );
}

function makePrismaAssessmentDb(prisma: PrismaClient): AssessmentDb {
  return {
    async ping() {
      await prisma.$queryRaw`SELECT 1`;
    },
    async createAssessment(data) {
      return prisma.assessment.create({
        data: {
          ...data,
          recommendedWindows: data.recommendedWindows as Prisma.InputJsonValue,
          hourlyDetail: data.hourlyDetail as Prisma.InputJsonValue,
          similarMatches: data.similarMatches as Prisma.InputJsonValue,
        },
      });
    },
    async listAssessments({ limit, offset, risk, q }) {
      const where: Prisma.AssessmentWhereInput = {
        ...(risk ? { riskLevel: risk } : {}),
        ...(q ? { label: { contains: q, mode: "insensitive" } } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.assessment.findMany({
          where,
          orderBy: { createdAt: "desc" },
          take: limit,
          skip: offset,
          select: {
            id: true,
            label: true,
            pm10: true,
            so2: true,
            no2: true,
            co: true,
            o3: true,
            hour: true,
            month: true,
            riskLevel: true,
            probLow: true,
            probModerate: true,
            probHigh: true,
            pollutionCluster: true,
            pollutionProfile: true,
            createdAt: true,
          },
        }),
        prisma.assessment.count({ where }),
      ]);
      return { items, total };
    },
    async getStats() {
      const [grouped, agg] = await Promise.all([
        prisma.assessment.groupBy({
          by: ["riskLevel"],
          _count: { _all: true },
        }),
        prisma.assessment.aggregate({
          _count: { _all: true },
          _avg: { pm10: true, so2: true, no2: true, co: true, o3: true },
        }),
      ]);

      const byRisk = { low: 0, moderate: 0, high: 0 };
      for (const row of grouped) {
        byRisk[row.riskLevel] = row._count._all;
      }

      return {
        total: agg._count._all,
        byRisk,
        averages: {
          pm10: round2(agg._avg.pm10),
          so2: round2(agg._avg.so2),
          no2: round2(agg._avg.no2),
          co: round2(agg._avg.co),
          o3: round2(agg._avg.o3),
        },
      };
    },
    async findAssessmentById(id) {
      return prisma.assessment.findUnique({ where: { id } });
    },
    async deleteAssessmentById(id) {
      try {
        await prisma.assessment.delete({ where: { id } });
        return true;
      } catch (err) {
        if (isPrismaNotFound(err)) return false;
        throw err;
      }
    },
  };
}

const port = Number(process.env.PORT || 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PORT: ${process.env.PORT}`);
}

const aiUrl = process.env.AI_SERVICE_URL || "http://localhost:7860";
const parsedAiUrl = new URL(aiUrl);
if (parsedAiUrl.protocol !== "http:" && parsedAiUrl.protocol !== "https:") {
  throw new Error(`AI_SERVICE_URL must use http or https: ${aiUrl}`);
}

const corsOrigin = process.env.CORS_ORIGIN || "http://localhost:3000";

const prisma = createPrismaClient();
const app = createApp({
  db: makePrismaAssessmentDb(prisma),
  ai: createAiClient(aiUrl),
  corsOrigin,
});

const server = app.listen(port, () => {
  console.log(`AirWise backend listening on port ${port}`);
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; shutting down cleanly`);

  // Force exit if keep-alive connections fail to drain before Docker's SIGKILL grace window
  const timer = setTimeout(() => process.exit(1), 10_000);
  timer.unref();

  server.closeIdleConnections?.();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
