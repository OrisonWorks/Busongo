import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ingestBoz } from "@/lib/ingest/boz";
import { ingestCrypto } from "@/lib/ingest/crypto";
import { evaluateAlerts } from "@/lib/alerts";
import { sendDigests } from "@/lib/email-send";
import { generateBrief } from "@/lib/brief";
import { ingestP2P } from "@/lib/ingest/p2p";
import { ingestStableYields } from "@/lib/ingest/defi";
import { anchorMarketData, anchorRoadmapTally } from "@/lib/web3/proofs";

export const maxDuration = 300;
// LuSE needs a headless browser, so it runs from the GitHub Actions workflow (scripts/ingest.ts) instead.
const JOBS = { boz: ingestBoz, crypto: () => ingestCrypto(10), p2p: ingestP2P, defi: () => ingestStableYields(), brief: generateBrief, proofs: anchorMarketData, roadmap: anchorRoadmapTally } as const;

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const out: Record<string, unknown> = {};
  for (const [k, fn] of Object.entries(JOBS)) {
    const run = await prisma.ingestRun.create({ data: { source: k, status: "running" } });
    try { out[k] = await fn(); await prisma.ingestRun.update({ where: { id: run.id }, data: { status: "ok", message: JSON.stringify(out[k]), endedAt: new Date() } }); }
    catch (e) { out[k] = String(e); await prisma.ingestRun.update({ where: { id: run.id }, data: { status: "error", message: String(e).slice(0, 1000), endedAt: new Date() } }); }
  }
  out.alerts = await evaluateAlerts();
  // Fridays only; once per user per week (see digestDue).
  out.digest = await sendDigests().catch((e) => String(e));
  return NextResponse.json(out);
}
