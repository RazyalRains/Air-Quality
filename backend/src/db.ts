import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";

export function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL_POOLED or DATABASE_URL environment variable is required");
  }
  const adapter = new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 10_000,
    max: 10,
  });
  return new PrismaClient({ adapter });
}
