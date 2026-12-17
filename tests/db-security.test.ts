// Runs against a real Postgres (CI provides one via DATABASE_URL); skipped when no database is configured.
import { afterAll, describe, expect, test } from "vitest";
import { prisma } from "@/lib/db";
import { hit, windowKey } from "@/lib/rate-limit";
import { isDuplicateRef, settle } from "@/lib/pay";

const run = `t${Date.now().toString(36)}`;
const db = describe.skipIf(!process.env.DATABASE_URL);

async function userWithPayments(n: number) {
  const user = await prisma.user.create({ data: { email: `${run}-${Math.random()}@test.invalid`, passwordHash: "x" } });
  const pays = [];
  for (let i = 0; i < n; i++) pays.push(await prisma.payment.create({ data: { userId: user.id, plan: "PRO", months: 1, amount: 1, provider: "near", reference: `${run}-${Math.random()}` } }));
  return { user, pays };
}
const monthsAhead = (d: Date | null) => Math.round(((d?.getTime() ?? 0) - Date.now()) / (30.4 * 864e5));

afterAll(async () => {
  if (!process.env.DATABASE_URL) return;
  await prisma.user.deleteMany({ where: { email: { startsWith: run } } });
  await prisma.rateLimit.deleteMany({ where: { key: { contains: run } } });
  await prisma.$disconnect();
});

test("windowKey buckets attempts into fixed windows", () => {
  const a = windowKey("login", "x", 60_000, 120_000), b = windowKey("login", "x", 60_000, 179_999), c = windowKey("login", "x", 60_000, 180_000);
  expect(a.key).toBe(b.key);
  expect(c.key).not.toBe(a.key);
  expect(a.resetAt.getTime()).toBe(180_000);
});

db("database", () => {
  test("hit allows `limit` attempts per window, also under concurrency", async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => hit("test", run, { limit: 5, windowMs: 60_000 })));
    expect(results.filter(Boolean)).toHaveLength(5);
  });

  test("concurrent success settlements of one payment extend the plan once", async () => {
    const { user, pays: [pay] } = await userWithPayments(1);
    await Promise.all(Array.from({ length: 6 }, () => settle(pay.reference, "success", `${run}-tx-${pay.id}`)));
    const u = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(u.plan).toBe("PRO");
    expect(monthsAhead(u.planExpiresAt)).toBe(1);
    expect(await prisma.notification.count({ where: { userId: user.id } })).toBe(1);
  });

  test("two different payments settling together both count", async () => {
    const { user, pays } = await userWithPayments(2);
    await Promise.all(pays.map((p) => settle(p.reference, "success", `${run}-tx-${p.id}`)));
    expect(monthsAhead((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).planExpiresAt)).toBe(2);
  });

  test("one transaction cannot pay for two invoices, even concurrently", async () => {
    const { user, pays } = await userWithPayments(2);
    const tx = `${run}-shared-tx`;
    const out = await Promise.allSettled(pays.map((p) => settle(p.reference, "success", tx)));
    const rejected = out.filter((o) => o.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(isDuplicateRef((rejected[0] as PromiseRejectedResult).reason)).toBe(true);
    expect(await prisma.payment.count({ where: { userId: user.id, status: "success" } })).toBe(1);
    expect(monthsAhead((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).planExpiresAt)).toBe(1);
  });

  test("a late failure webhook does not undo a successful payment", async () => {
    const { pays: [pay] } = await userWithPayments(1);
    await settle(pay.reference, "success", `${run}-tx-${pay.id}`);
    await settle(pay.reference, "failed");
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: pay.id } })).status).toBe("success");
  });
});
