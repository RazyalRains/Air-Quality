-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('low', 'moderate', 'high');

-- CreateTable
CREATE TABLE "Assessment" (
    "id" TEXT NOT NULL,
    "label" VARCHAR(120),
    "pm10" DOUBLE PRECISION NOT NULL,
    "so2" DOUBLE PRECISION NOT NULL,
    "no2" DOUBLE PRECISION NOT NULL,
    "co" DOUBLE PRECISION NOT NULL,
    "o3" DOUBLE PRECISION NOT NULL,
    "hour" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "nWindows" INTEGER NOT NULL DEFAULT 3,
    "nResults" INTEGER NOT NULL DEFAULT 5,
    "riskLevel" "RiskLevel" NOT NULL,
    "probLow" DOUBLE PRECISION NOT NULL,
    "probModerate" DOUBLE PRECISION NOT NULL,
    "probHigh" DOUBLE PRECISION NOT NULL,
    "pollutionCluster" INTEGER NOT NULL,
    "pollutionProfile" VARCHAR(80) NOT NULL,
    "recommendedWindows" JSONB NOT NULL,
    "hourlyDetail" JSONB NOT NULL,
    "similarMatches" JSONB NOT NULL,
    "similarNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Assessment_createdAt_idx" ON "Assessment"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "Assessment_riskLevel_createdAt_idx" ON "Assessment"("riskLevel", "createdAt" DESC);
