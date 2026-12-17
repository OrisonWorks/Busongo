import "server-only";
import crypto from "node:crypto";
import type { BacktestRun, Prisma, Strategy } from "@prisma/client";
import { prisma } from "../db";
import { getIndex, getMacro, latestMacro } from "../market";
import { yieldCurve } from "../fixed-income";
import { loadPremium } from "../feed";
import { NEAR, anchorHash, anchoringEnabled } from "./near";
import { proofHash } from "./proof";
import { WEB3_ENABLED } from "@/config/features";

export const backtestPayload = (r: BacktestRun) => ({ v: 1, app: "busongo", kind: "backtest", id: r.id, strategyId: r.strategyId, engine: r.kind, config: r.config, summary: r.summary, ranAt: r.createdAt.toISOString() });
export const strategyPayload = (s: Strategy) => ({ v: 1, app: "busongo", kind: "strategy", id: s.id, name: s.name, engine: s.kind, config: s.config, savedAt: s.updatedAt.toISOString() });

/** Daily signed snapshot of Zambian reference data (LASI close, latest T-bill auction yields, BoZ USD/ZMW). */
export async function marketDataPayload() {
  const [lasi, curve, m] = await Promise.all([getIndex("LASI"), yieldCurve(), latestMacro()]);
  const last = lasi.at(-1);
  if (!last) return null;
  return { v: 1, app: "busongo", kind: "market-data", date: last.date, lasi: last.value, tbills: Object.fromEntries(curve.filter((c) => c.kind === "T-bill").map((c) => [c.tenor, { yield: c.yield, auction: c.date }])), usdZmw: m.USDZMW?.value ?? null, usdZmwDate: m.USDZMW?.date ?? null };
}

/** Store a proof of `payload` and, when a Busongo NEAR account is configured, write its hash to NEAR Social. Idempotent by hash. */
export async function createProof(o: { userId?: string | null; kind: string; refId?: string | null; payload: object }) {
  const hash = proofHash(o.payload);
  let p = await prisma.proof.findUnique({ where: { hash } });
  if (!p) p = await prisma.proof.create({ data: { userId: o.userId ?? null, kind: o.kind, refId: o.refId ?? null, hash, payload: o.payload as Prisma.InputJsonValue } });
  if (!p.txHash && anchoringEnabled()) {
    try {
      const txHash = await anchorHash(hash, o.kind);
      p = await prisma.proof.update({ where: { id: p.id }, data: { txHash, network: NEAR.network, signer: NEAR.signer, anchoredAt: new Date() } });
    } catch (e) {
      console.error("NEAR anchoring failed", e);
    }
  }
  return p;
}

/** Current vote totals plus every individual vote, in a stable order so identical content hashes identically.
 *  Including the votes makes the tally independently replayable: anyone can recount the anchored payload and check the arithmetic.
 *  Every voter appears as the same one-way hash of their user id, so recounting works without exposing identity. */
export async function roadmapTallyPayload() {
  const items = await prisma.roadmapItem.findMany({
    orderBy: { slug: "asc" },
    select: { slug: true, title: true, status: true, votes: { orderBy: { createdAt: "asc" }, select: { createdAt: true, user: { select: { id: true } } } } },
  });
  return {
    v: 2, app: "busongo", kind: "roadmap-tally", date: new Date().toISOString().slice(0, 10),
    items: items.map((i) => {
      // Totals come from the ballot itself so a vote landing mid-read can't make them disagree, and every voter is the same
      // one-way pseudonym regardless of profile visibility — otherwise flipping visibility across two anchored tallies would
      // permanently link the pseudonym to a public handle.
      const ballot = i.votes.map((v) => ({
        voter: `anon-${crypto.createHash("sha256").update(v.user.id).digest("hex").slice(0, 12)}`,
        at: v.createdAt.toISOString(),
      }));
      return { slug: i.slug, title: i.title, status: i.status, votes: ballot.length, ballot };
    }),
  };
}

export async function anchorRoadmapTally() {
  if (!WEB3_ENABLED) return { skipped: "web3 disabled" };
  const payload = await roadmapTallyPayload();
  if (!payload.items.length) return { skipped: "no roadmap items" };
  const p = await createProof({ kind: "roadmap-tally", refId: payload.date, payload });
  return { date: payload.date, hash: p.hash, txHash: p.txHash };
}

/** Per-series proofs: each reference figure gets its own small verifiable record, keyed series:date. */
export async function anchorSeriesProofs() {
  if (!WEB3_ENABLED) return { skipped: "web3 disabled", series: 0 };
  const [lasi, curve, m] = await Promise.all([getIndex("LASI"), yieldCurve(), latestMacro()]);
  const items: { series: string; date: string; data: Record<string, number | string | null> }[] = [];
  const last = lasi.at(-1);
  if (last) items.push({ series: "lasi", date: last.date, data: { value: last.value, pctChange: last.pctChange } });
  for (const c of curve) items.push({ series: c.kind === "T-bill" ? "tbills" : "bonds", date: c.date, data: { tenor: c.tenor, yield: c.yield } });
  for (const [series, key] of [["usdzmw", "USDZMW"], ["policy-rate", "MPR"], ["inflation", "INFLATION"]] as const) {
    const r = m[key];
    if (r) items.push({ series, date: r.date, data: { value: r.value } });
  }
  // Use the feed's own join so a proof only ever certifies a row the feed would actually publish.
  const prem = (await loadPremium()).at(-1);
  if (prem) items.push({ series: "usdt-premium", date: String(prem.date), data: { buy: prem.buy as number, sell: prem.sell as number, official: prem.official as number, premiumPct: prem.premiumPct as number } });
  let series = 0;
  const hashes: string[] = [];
  for (const it of items) {
    const payload = { v: 1, app: "busongo", kind: "series", series: it.series, date: it.date, data: it.data };
    const tenor = typeof it.data.tenor === "string" ? `${it.data.tenor}:` : "";
    const p = await createProof({ kind: "series", refId: `${it.series}:${tenor}${it.date}`, payload });
    series++;
    hashes.push(p.hash);
  }
  return { series, hashes };
}

export async function anchorMarketData() {
  if (!WEB3_ENABLED) return { skipped: "web3 disabled" };
  const payload = await marketDataPayload();
  const per = await anchorSeriesProofs();
  if (!payload) return { skipped: "no LASI data", seriesProofs: per.series };
  const p = await createProof({ kind: "market-data", refId: payload.date, payload });
  return { date: payload.date, hash: p.hash, txHash: p.txHash, seriesProofs: per.series };
}
