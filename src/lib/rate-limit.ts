import "server-only";
import crypto from "node:crypto";
import { headers } from "next/headers";
import { prisma } from "./db";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export type Window = { limit: number; windowMs: number };

/** Key for one fixed window: `name:id:bucket`. Stored in Postgres so limits hold across serverless instances. */
export function windowKey(name: string, id: string, windowMs: number, now = Date.now()) {
  const bucket = Math.floor(now / windowMs);
  return { key: `${name}:${id}:${bucket}`, resetAt: new Date((bucket + 1) * windowMs) };
}

/** Records one attempt and returns true while the caller is still within `limit` attempts for the current window. */
export async function hit(name: string, id: string, { limit, windowMs }: Window): Promise<boolean> {
  const { key, resetAt } = windowKey(name, id, windowMs);
  const row = await prisma.rateLimit.upsert({ where: { key }, create: { key, count: 1, resetAt }, update: { count: { increment: 1 } } });
  // Occasionally clear out expired windows so the table stays small.
  if (row.count === 1 && Math.random() < 0.02) await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } }).catch(() => {});
  return row.count <= limit;
}

/** Hashes identifiers such as email addresses so the RateLimit table holds no personal data. */
export const hashId = (s: string) => crypto.createHash("sha256").update(s.trim().toLowerCase()).digest("hex").slice(0, 32);

/** Client IP as reported by the hosting proxy (Vercel overwrites X-Forwarded-For, so its first entry is the real client). */
export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";
