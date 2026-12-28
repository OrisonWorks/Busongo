// Emails people asked for: alert notices and the weekly digest. Pure builders are tested in tests/email.test.ts.
import { createHmac, timingSafeEqual } from "node:crypto";

export type EmailKind = "alerts" | "digest";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Signed token for one-click unsubscribe links: no login needed, and it can't be forged for someone else. */
export function unsubToken(secret: Uint8Array | string, userId: string, kind: EmailKind) {
  return createHmac("sha256", secret).update(`unsub:${kind}:${userId}`).digest("base64url").slice(0, 32);
}
export function checkUnsubToken(secret: Uint8Array | string, userId: string, kind: EmailKind, token: string) {
  const want = Buffer.from(unsubToken(secret, userId, kind));
  const got = Buffer.from(token);
  return want.length === got.length && timingSafeEqual(want, got);
}
export const unsubUrl = (site: string, secret: Uint8Array | string, userId: string, kind: EmailKind) =>
  `${site}/api/email/unsubscribe?u=${encodeURIComponent(userId)}&k=${kind}&t=${unsubToken(secret, userId, kind)}`;

/** Only confirmed, real addresses get email; wallet sign-ups have a placeholder address. */
export const canEmail = (u: { email: string; emailVerified: Date | null }, walletDomain: string) => !!u.emailVerified && !u.email.endsWith(`@${walletDomain}`);

/** Send at most one digest per week, on Fridays (UTC). */
export function digestDue(now: Date, lastSent: Date | null) {
  if (now.getUTCDay() !== 5) return false;
  return !lastSent || now.getTime() - lastSent.getTime() > 5 * 864e5;
}

const shell = (brand: string, site: string, body: string, unsub: string, why: string) => `<!doctype html><html><body style="margin:0;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif;color:#111827">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="font-weight:bold;font-size:18px;margin-bottom:16px"><a href="${site}" style="color:#047857;text-decoration:none">${esc(brand)}</a></div>
<div style="background:#ffffff;border:1px solid #d8dfe9;border-radius:12px;padding:20px">${body}</div>
<p style="font-size:12px;color:#5b6577;margin-top:16px;line-height:1.5">${esc(why)} For research and education only; not investment advice.<br><a href="${unsub}" style="color:#5b6577">Stop these emails</a></p>
</div></body></html>`;

const k = (v: number | null | undefined, d = 2) => (v == null ? "—" : `K${v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`);
const chg = (v: number | null | undefined) => (v == null ? "" : `<span style="color:${v > 0 ? "#166534" : v < 0 ? "#c81e1e" : "#5b6577"}">${v > 0 ? "▲ +" : v < 0 ? "▼ " : ""}${v.toFixed(2)}%</span>`);

export function alertEmail(o: { brand: string; site: string; symbol: string; message: string; unsub: string }) {
  const body = `<h1 style="font-size:18px;margin:0 0 8px">${esc(o.symbol)}: your alert was reached</h1>
<p style="margin:0 0 16px;line-height:1.5">${esc(o.message)}</p>
<a href="${o.site}/stocks/${encodeURIComponent(o.symbol)}" style="display:inline-block;background:#047857;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">See ${esc(o.symbol)}</a>
<p style="font-size:13px;color:#5b6577;margin:16px 0 0">The alert is now switched off. Set a new one from your <a href="${o.site}/watchlist" style="color:#047857">watchlist</a>.</p>`;
  return { subject: `${o.symbol} alert: ${o.message.split(",")[0]}`, html: shell(o.brand, o.site, body, o.unsub, "You get this because you set a price alert on " + o.brand + ".") };
}

export type DigestData = {
  name: string | null;
  weekOf: string; // e.g. "26 Dec 2026"
  watch: { symbol: string; name: string; close: number | null; weekPct: number | null }[];
  fired: { title: string; body: string }[];
  lasi: { value: number | null; weekPct: number | null };
  usdzmw: { value: number | null; weekPct: number | null };
  tbill364: number | null;
};

export function digestEmail(d: DigestData, o: { brand: string; site: string; unsub: string }) {
  const rows = d.watch.length
    ? d.watch.map((w) => `<tr><td style="padding:6px 0;border-bottom:1px solid #eef1f7"><a href="${o.site}/stocks/${encodeURIComponent(w.symbol)}" style="color:#111827;font-weight:bold;text-decoration:none">${esc(w.symbol)}</a><div style="font-size:12px;color:#5b6577">${esc(w.name)}</div></td><td style="padding:6px 0;border-bottom:1px solid #eef1f7;text-align:right">${k(w.close)}<div style="font-size:12px">${chg(w.weekPct) || '<span style="color:#5b6577">no trades</span>'}</div></td></tr>`).join("")
    : `<tr><td style="color:#5b6577">Your watchlist is empty. <a href="${o.site}/watchlist" style="color:#047857">Add a few shares</a> and they'll show here.</td></tr>`;
  const best = [...d.watch].filter((w) => w.weekPct != null).sort((a, b) => b.weekPct! - a.weekPct!);
  const lead = best.length ? `Your best mover this week was <b>${esc(best[0].symbol)}</b> (${chg(best[0].weekPct)}).` : "None of your shares traded this week.";
  const fired = d.fired.length ? `<h2 style="font-size:15px;margin:20px 0 6px">Alerts reached</h2><ul style="margin:0;padding-left:18px;line-height:1.5">${d.fired.map((f) => `<li>${esc(f.body)}</li>`).join("")}</ul>` : "";
  const body = `<h1 style="font-size:18px;margin:0 0 4px">Your week, ${esc(d.weekOf)}</h1>
<p style="margin:0 0 12px;color:#5b6577">Hi${d.name ? ` ${esc(d.name.split(" ")[0])}` : ""}. ${lead}</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}</table>
${fired}
<h2 style="font-size:15px;margin:20px 0 6px">The market</h2>
<table style="width:100%;font-size:14px;line-height:1.7">
<tr><td>LuSE All Share Index</td><td style="text-align:right">${d.lasi.value == null ? "—" : d.lasi.value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${chg(d.lasi.weekPct)}</td></tr>
<tr><td>US$1 in kwacha (BoZ)</td><td style="text-align:right">${k(d.usdzmw.value)} ${chg(d.usdzmw.weekPct)}</td></tr>
<tr><td>364-day T-bill yield</td><td style="text-align:right">${d.tbill364 == null ? "—" : d.tbill364.toFixed(2) + "%"}</td></tr>
</table>
<p style="margin:20px 0 0"><a href="${o.site}/dashboard" style="display:inline-block;background:#047857;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Open your dashboard</a></p>`;
  return { subject: `Your ${o.brand} week: ${best.length ? `${best[0].symbol} ${best[0].weekPct! > 0 ? "+" : ""}${best[0].weekPct!.toFixed(1)}%` : d.weekOf}`, html: shell(o.brand, o.site, body, o.unsub, "You get this because you turned on the weekly summary.") };
}
