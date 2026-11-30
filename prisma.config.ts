import { config as loadEnv } from "dotenv";
loadEnv({ path: "../.env" });
loadEnv({ path: ".env", override: true });
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
