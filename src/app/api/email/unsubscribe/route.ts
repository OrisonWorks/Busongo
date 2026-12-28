import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { brand } from "@/config/brand";
import { authSecretKey } from "@/lib/secret";
import { checkUnsubToken, type EmailKind } from "@/lib/email";

// One-click unsubscribe from email links (GET shows a page) and from mail apps (RFC 8058 POST).
const KINDS: Record<EmailKind, { field: "alertEmails" | "weeklyDigest"; label: string }> = {
  alerts: { field: "alertEmails", label: "alert emails" },
  digest: { field: "weeklyDigest", label: "the weekly summary" },
};

async function unsubscribe(req: Request) {
  const q = new URL(req.url).searchParams;
  const u = q.get("u") ?? "", k = q.get("k") as EmailKind, t = q.get("t") ?? "";
  const kind = KINDS[k];
  if (!kind || !u || !checkUnsubToken(authSecretKey(), u, k, t)) return null;
  const r = await prisma.user.updateMany({ where: { id: u }, data: { [kind.field]: false } });
  return r.count ? kind.label : null;
}

const page = (title: string, text: string, status = 200) =>
  new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | ${brand.name}</title></head><body style="font-family:Arial,sans-serif;background:#f4f6fa;color:#111827;margin:0"><main style="max-width:480px;margin:10vh auto;padding:24px;background:#fff;border:1px solid #d8dfe9;border-radius:12px"><h1 style="font-size:20px;margin:0 0 8px">${title}</h1><p style="line-height:1.5;color:#3d4757">${text}</p><p><a href="/profile#email" style="color:#047857">Email settings</a> · <a href="/" style="color:#047857">${brand.name}</a></p></main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

export async function GET(req: Request) {
  const label = await unsubscribe(req);
  return label ? page("You're unsubscribed", `You won't get ${label} any more. You can turn them back on in your email settings.`) : page("Link not valid", "This unsubscribe link is broken or out of date. You can change your emails in your settings instead.", 400);
}

export async function POST(req: Request) {
  const label = await unsubscribe(req);
  return label ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "invalid link" }, { status: 400 });
}
