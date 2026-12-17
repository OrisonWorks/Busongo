"use server";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession, hashPassword, isAdminEmail, verifyPassword } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { brand } from "@/config/brand";
import { safeNext as safePath } from "@/lib/web3/session";
import { HOUR, MINUTE, TOO_MANY, clientIp, hashId, hit } from "@/lib/rate-limit";

export type FormState = { error?: string; ok?: string } | undefined;
const safeNext = (n: FormDataEntryValue | null) => safePath(typeof n === "string" ? n : null);
const sha256 = (t: string) => createHash("sha256").update(t).digest("hex");

/**
 * Admin rights come from ADMIN_EMAILS, but only once the person has shown they control that inbox: anyone can type an
 * address into the registration form. Sends a one-time link (stored hashed, valid 24h) that grants the role on confirmation.
 */
async function sendAdminVerification(user: { id: string; email: string }) {
  if (!(await hit("verify-mail", hashId(user.email), { limit: 3, windowMs: HOUR }))) return;
  const token = randomBytes(24).toString("hex");
  await prisma.user.update({ where: { id: user.id }, data: { verifyToken: sha256(token), verifyExpires: new Date(Date.now() + 24 * HOUR) } });
  const link = `${brand.siteUrl}/verify-email?token=${token}`;
  await sendMail(user.email, `Confirm your ${brand.name} admin access`, `<p>This address is listed as a ${brand.name} administrator. Confirm it to turn on admin access (valid for 24 hours):</p><p><a href="${link}">${link}</a></p><p>If you didn't create an account, ignore this email.</p>`);
}

const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: z.string().trim().regex(/^(\+?260|0)?[79]\d{8}$/, "Enter a Zambian mobile number, e.g. 0971234567").optional().or(z.literal("")),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function register(_: FormState, fd: FormData): Promise<FormState> {
  const p = registerSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const { name, email, phone, password } = p.data;
  if (!(await hit("register", await clientIp(), { limit: 10, windowMs: HOUR }))) return { error: TOO_MANY };
  if (await prisma.user.findUnique({ where: { email } })) return { error: "An account with this email already exists. Sign in instead." };
  const user = await prisma.user.create({
    data: { name, email, phone: phone || null, passwordHash: await hashPassword(password) },
  });
  if (isAdminEmail(email)) await sendAdminVerification(user);
  await createSession(user);
  redirect(safeNext(fd.get("next")));
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  // Per account (slows password guessing on one user) and per IP (slows spraying many accounts).
  const [okAccount, okIp] = [await hit("login", hashId(email), { limit: 10, windowMs: 15 * MINUTE }), await hit("login-ip", await clientIp(), { limit: 50, windowMs: 15 * MINUTE })];
  if (!okAccount || !okIp) return { error: TOO_MANY };
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(String(fd.get("password") || ""), user.passwordHash))) return { error: "Incorrect email or password." };
  if (isAdminEmail(email) && user.role !== "ADMIN") {
    if (user.emailVerified) await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    else await sendAdminVerification(user);
  }
  await createSession(user);
  redirect(safeNext(fd.get("next")));
}

export async function forgotPassword(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const sent = { ok: "If that email has an account, a reset link is on its way." };
  if (!(await hit("forgot-ip", await clientIp(), { limit: 20, windowMs: HOUR }))) return { error: TOO_MANY };
  // Same reply when the per-address limit is hit, so the form can't be used to flood an inbox or to probe for accounts.
  if (!(await hit("forgot", hashId(email), { limit: 3, windowMs: HOUR }))) return sent;
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const token = randomBytes(24).toString("hex");
    await prisma.user.update({ where: { id: user.id }, data: { resetToken: token, resetExpires: new Date(Date.now() + 3600_000) } });
    const link = `${brand.siteUrl}/reset-password?token=${token}`;
    await sendMail(email, `Reset your ${brand.name} password`, `<p>Click to reset your password (valid for 1 hour):</p><p><a href="${link}">${link}</a></p>`);
  }
  return sent;
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") || "");
  const pw = String(fd.get("password") || "");
  if (pw.length < 8) return { error: "Password must be at least 8 characters" };
  if (!(await hit("reset-ip", await clientIp(), { limit: 20, windowMs: HOUR }))) return { error: TOO_MANY };
  const user = await prisma.user.findFirst({ where: { resetToken: token, resetExpires: { gt: new Date() } } });
  if (!user) return { error: "This reset link is invalid or has expired." };
  // The reset link proves control of the inbox, so it also verifies the email. Bumping sessionVersion signs out every
  // other device, including anyone who was using the old password.
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(pw), resetToken: null, resetExpires: null,
      emailVerified: user.emailVerified ?? new Date(), sessionVersion: { increment: 1 },
      ...(isAdminEmail(user.email) ? { role: "ADMIN" as const } : {}),
    },
  });
  await createSession(updated);
  redirect("/dashboard");
}

export async function verifyEmail(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") || "");
  if (!(await hit("verify-ip", await clientIp(), { limit: 20, windowMs: HOUR }))) return { error: TOO_MANY };
  const user = token ? await prisma.user.findFirst({ where: { verifyToken: sha256(token), verifyExpires: { gt: new Date() } } }) : null;
  if (!user) return { error: "This confirmation link is invalid or has expired. Sign in again to get a new one." };
  const admin = isAdminEmail(user.email);
  await prisma.user.update({ where: { id: user.id }, data: { emailVerified: new Date(), verifyToken: null, verifyExpires: null, ...(admin ? { role: "ADMIN" as const } : {}) } });
  redirect(admin ? "/admin" : "/dashboard");
}
