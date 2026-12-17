import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env on its own. Vercel and CI set DATABASE_URL directly; locally it comes from .env.
try { process.loadEnvFile(); } catch { /* no .env file */ }

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `prisma generate` (run on npm install) doesn't connect, so a missing URL only matters for migrate commands.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
