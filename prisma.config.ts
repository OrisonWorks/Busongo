import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env on its own. Vercel and CI set DATABASE_URL directly; locally it comes from .env.
try { process.loadEnvFile(); } catch { /* no .env file */ }

// Migrations need a direct (unpooled) connection. `prisma migrate deploy` holds a
// session-level Postgres advisory lock, and through a transaction-mode pooler
// (Neon's "-pooler" host, PgBouncer) the unlock can land on a different server
// connection, leaving the lock held so the next deploy times out (P1002).
// Uses DIRECT_URL or DATABASE_URL_UNPOOLED (set by Vercel's Neon integration)
// when present; otherwise a Neon pooled URL is turned into its direct one.
export function migrationUrl(env: Record<string, string | undefined> = process.env): string {
  const explicit = env.DIRECT_URL || env.DATABASE_URL_UNPOOLED;
  if (explicit) return explicit;
  const url = env.DATABASE_URL ?? "";
  try {
    const u = new URL(url);
    if (u.hostname.endsWith(".neon.tech") && u.hostname.includes("-pooler.")) {
      u.hostname = u.hostname.replace("-pooler.", ".");
      return u.toString();
    }
  } catch { /* not a URL: leave it to Prisma to report */ }
  return url;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `prisma generate` (run on npm install) doesn't connect, so a missing URL only matters for migrate commands.
  datasource: { url: migrationUrl() },
});
