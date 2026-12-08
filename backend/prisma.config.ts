import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Fallback lets `prisma generate` run in Docker build without baking DB credentials
    url: process.env.DATABASE_URL ?? "postgresql://build:build@localhost:5432/build",
  },
});
