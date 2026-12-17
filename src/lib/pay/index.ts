import "server-only";
import crypto from "node:crypto";
import { prisma } from "../db";
import type { Plan } from "@prisma/client";

export type Network = "MTN" | "AIRTEL" | "ZAMTEL";
export type ChargeResult = { status: "pending" | "success" | "failed"; externalRef?: string; message?: string };
export interface PaymentProvider {
  id: string;
  label: string;
  charge(p: { reference: string; amount: number; phone: string; network: Network; email: string }): Promise<ChargeResult>;
  verifyWebhook(req: Request, body: string): Promise<{ reference: string; status: "success" | "failed"; externalRef?: string } | null>;
}

/** Sandbox provider for development: auto-approves after a short delay via the status endpoint. */
const sandbox: PaymentProvider = {
  id: "sandbox",
  label: "Sandbox (test payments)",
  async charge() { return { status: "pending", message: "Sandbox: approve the payment on the next screen." }; },
  async verifyWebhook() { return null; },
};

/** Generic HTTP Mobile Money aggregator, configured with env vars. Webhooks must be HMAC-SHA256 signed with PAYMENT_WEBHOOK_SECRET. */
const aggregator: PaymentProvider = {
  id: "aggregator",
  label: "Mobile Money",
  async charge(p) {
    if (!process.env.PAYMENT_WEBHOOK_SECRET) return { status: "failed", message: "Payments are not fully configured (missing webhook secret)" };
    const r = await fetch(process.env.PAYMENT_CHARGE_URL!, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.PAYMENT_API_KEY}` },
      body: JSON.stringify({ reference: p.reference, amount: p.amount, currency: "ZMW", phone: p.phone, network: p.network, email: p.email, callbackUrl: `${process.env.NEXT_PUBLIC_SITE_URL}/api/payments/aggregator` }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { status: "failed", message: j.message || `Payment provider error ${r.status}` };
    return { status: "pending", externalRef: j.id ?? j.transactionId, message: "Approve the prompt on your phone." };
  },
  async verifyWebhook(req, body) {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret) return null;
    const sig = req.headers.get("x-signature") || "";
    const want = crypto.createHmac("sha256", secret).update(body).digest("hex");
    if (!sig || sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
    const j = JSON.parse(body);
    return { reference: j.reference, status: j.status === "success" || j.status === "successful" ? "success" : "failed", externalRef: j.id };
  },
};

export function provider(): PaymentProvider {
  return process.env.PAYMENT_CHARGE_URL && process.env.PAYMENT_API_KEY ? aggregator : sandbox;
}
export function getProvider(id: string) { return [sandbox, aggregator].find((p) => p.id === id); }

export function normalizePhone(p: string) {
  const d = p.replace(/\D/g, "");
  if (/^0[79]\d{8}$/.test(d)) return "260" + d.slice(1);
  if (/^260[79]\d{8}$/.test(d)) return d;
  if (/^[79]\d{8}$/.test(d)) return "260" + d;
  return null;
}
export function detectNetwork(phone260: string): Network | null {
  const p = phone260.slice(3, 5);
  if (["96", "76"].includes(p)) return "MTN";
  if (["97", "77", "57"].includes(p)) return "AIRTEL";
  if (["95", "75"].includes(p)) return "ZAMTEL";
  return null;
}

/**
 * Marks a payment paid or failed and, on success, extends the user's plan, exactly once.
 * The status change is a conditional update ("only if not already paid"), so when a webhook, the sandbox button or two
 * NEAR confirmations race, Postgres lets just one of them through; the others see 0 rows and do nothing. The user row is
 * locked while the new expiry is computed, so two different payments settling together both count.
 * Reusing a provider transaction for a second invoice fails on the (provider, externalRef) unique index: see isDuplicateRef.
 */
export async function settle(reference: string, status: "success" | "failed", externalRef?: string) {
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({ where: { reference, status: { not: "success" } }, data: { status, externalRef } });
    const pay = await tx.payment.findUnique({ where: { reference } });
    if (!claimed.count || !pay || status === "failed") return pay;
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${pay.userId} FOR UPDATE`;
    const u = await tx.user.findUniqueOrThrow({ where: { id: pay.userId } });
    const base = u.plan === pay.plan && u.planExpiresAt && u.planExpiresAt > new Date() ? u.planExpiresAt : new Date();
    const exp = new Date(base); exp.setUTCMonth(exp.getUTCMonth() + pay.months);
    await tx.user.update({ where: { id: u.id }, data: { plan: pay.plan as Plan, planExpiresAt: exp } });
    await tx.notification.create({ data: { userId: u.id, title: "Payment received", body: `Your ${pay.plan} plan is active until ${exp.toISOString().slice(0, 10)}.` } });
    return pay;
  });
}

/** True when a write failed because that provider transaction is already recorded on another payment. */
export function isDuplicateRef(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}
