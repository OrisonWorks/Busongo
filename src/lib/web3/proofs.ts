import "server-only";
import type { BacktestRun, Prisma, Strategy } from "@prisma/client";
import { prisma } from "../db";
import { getIndex, getMacro, latestMacro } from "../market";
import { yieldCurve } from "../fixed-income";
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

/** Current vote totals for every roadmap item, in a stable order so identical totals hash identically. */
export async function roadmapTallyPayload() {
  const items = await prisma.roadmapItem.findMany({ orderBy: { slug: "asc" }, select: { slug: true, title: true, status: true, _count: { select: { votes: true } } } });
  return { v: 1, app: "busongo", kind: "roadmap-tally", date: new Date().toISOString().slice(0, 10), items: items.map((i) => ({ slug: i.slug, title: i.title, status: i.status, votes: i._count.votes })) };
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
  const [pb, ps, po] = await Promise.all([getMacro("P2P_USDT_ZMW_BUY"), getMacro("P2P_USDT_ZMW_SELL"), getMacro("USDZMW")]);
  const b = pb.at(-1), s2 = ps.at(-1), o = po.at(-1);
  if (b && s2 && o && b.date === s2.date) {
    const mid = (b.value + s2.value) / 2;
    items.push({ series: "usdt-premium", date: b.date, data: { buy: b.value, sell: s2.value, official: o.value, premiumPct: ((mid - o.value) / o.value) * 100 } });
  }
  let series = 0;
  const hashes: string[] = [];
  for (const it of items) {
    const payload = { v: 1, app: "busongo", kind: "series", series: it.series, date: it.date, data: it.data };
    const p = await createProof({ kind: "series", refId: `${it.series}:${it.date}`, payload });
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
