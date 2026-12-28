import "server-only";
import { prisma } from "./db";
import { sendMail } from "./mail";
import { brand } from "@/config/brand";
import { authSecretKey } from "./secret";
import { WALLET_EMAIL_DOMAIN } from "./web3/session";
import { alertEmail, canEmail, digestDue, digestEmail, unsubUrl, type DigestData, type EmailKind } from "./email";
import { daysBefore, valueOnOrBefore } from "./plain";

type Recipient = { id: string; email: string; emailVerified: Date | null };
const site = () => brand.siteUrl.replace(/\/$/, "");
const unsub = (userId: string, kind: EmailKind) => unsubUrl(site(), authSecretKey(), userId, kind);
// RFC 8058 one-click unsubscribe, so mail apps can show their own "Unsubscribe" button.
const listHeaders = (url: string) => ({ "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });

export const mayEmail = (u: Recipient) => canEmail(u, WALLET_EMAIL_DOMAIN);

/** Email one fired alert. Never throws: a mail problem must not stop alert evaluation. */
export async function sendAlertEmail(u: Recipient & { alertEmails: boolean }, symbol: string, message: string) {
  if (!u.alertEmails || !mayEmail(u)) return false;
  try {
    const url = unsub(u.id, "alerts");
    const e = alertEmail({ brand: brand.name, site: site(), symbol, message, unsub: url });
    return (await sendMail(u.email, e.subject, e.html, listHeaders(url))).ok;
  } catch (err) {
    console.error("[mail] alert email failed", err);
    return false;
  }
}

const weekPct = (rows: { date: string; value: number }[], asOf: string) => {
  const end = valueOnOrBefore(rows, asOf);
  const start = end ? valueOnOrBefore(rows, daysBefore(end.date, 7)) : undefined;
  return { value: end?.value ?? null, weekPct: end && start && start.value ? ((end.value - start.value) / start.value) * 100 : null };
};
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Everything in one user's weekly digest, as of `now`. */
export async function buildDigest(userId: string, now = new Date()): Promise<DigestData> {
  const asOf = iso(now);
  const since = new Date(now.getTime() - 15 * 864e5);
  const [user, watch, fired, lasi, fx, tb] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } }),
    prisma.watchItem.findMany({ where: { userId }, orderBy: { symbol: "asc" } }),
    prisma.notification.findMany({ where: { userId, createdAt: { gte: new Date(now.getTime() - 7 * 864e5) }, title: { contains: "alert" } }, orderBy: { createdAt: "asc" } }),
    prisma.indexBar.findMany({ where: { index: "LASI", date: { gte: since } }, orderBy: { date: "asc" } }),
    prisma.macroRate.findMany({ where: { key: "USDZMW", date: { gte: since } }, orderBy: { date: "asc" } }),
    prisma.tbillAuction.findFirst({ where: { tenorDays: 364 }, orderBy: { auctionDate: "desc" } }),
  ]);
  const secs = watch.length
    ? await prisma.security.findMany({ where: { symbol: { in: watch.map((w) => w.symbol) } }, include: { bars: { where: { date: { gte: since } }, orderBy: { date: "asc" }, select: { date: true, close: true } } }, orderBy: { symbol: "asc" } })
    : [];
  return {
    name: user.name,
    weekOf: now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
    watch: secs.map((s) => {
      const rows = s.bars.map((b) => ({ date: iso(b.date), value: b.close }));
      const w = weekPct(rows, asOf);
      // A share with no trade in the last 7 days shows "no trades" rather than an old move.
      const tradedThisWeek = rows.some((r) => r.date > daysBefore(asOf, 7));
      return { symbol: s.symbol, name: s.name, close: w.value, weekPct: tradedThisWeek ? w.weekPct : null };
    }),
    fired: fired.map((f) => ({ title: f.title, body: f.body })),
    lasi: weekPct(lasi.map((r) => ({ date: iso(r.date), value: r.value })), asOf),
    usdzmw: weekPct(fx.map((r) => ({ date: iso(r.date), value: r.value })), asOf),
    tbill364: tb?.yield ?? null,
  };
}

export async function renderDigest(userId: string, now = new Date()) {
  return digestEmail(await buildDigest(userId, now), { brand: brand.name, site: site(), unsub: unsub(userId, "digest") });
}

/** Called by the daily cron; sends only on Fridays, once per user per week. */
export async function sendDigests(now = new Date()) {
  if (!digestDue(now, null)) return { sent: 0, skipped: "not Friday" };
  const users = await prisma.user.findMany({ where: { weeklyDigest: true, emailVerified: { not: null } }, select: { id: true, email: true, emailVerified: true, digestSentAt: true } });
  let sent = 0, failed = 0;
  for (const u of users) {
    if (!mayEmail(u) || !digestDue(now, u.digestSentAt)) continue;
    try {
      const e = await renderDigest(u.id, now);
      const r = await sendMail(u.email, e.subject, e.html, listHeaders(unsub(u.id, "digest")));
      if (r.ok) { sent++; await prisma.user.update({ where: { id: u.id }, data: { digestSentAt: now } }); } else failed++;
    } catch (err) {
      failed++;
      console.error("[mail] digest failed", u.id, err);
    }
  }
  return { sent, failed, optedIn: users.length };
}
