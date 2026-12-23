import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getAnnouncements, getIndex, getMacro, getQuotes, latestMacro } from "@/lib/market";
import { tbillHistory } from "@/lib/fixed-income";
import { loadPremium } from "@/lib/feed";
import { changeOver, movers, tenorTrend } from "@/lib/dashboard";
import { yieldCurve } from "@/lib/fixed-income";
import { getUsage } from "@/lib/usage";
import { PLANS } from "@/config/plans";
import BriefCard from "@/components/BriefCard";
import { Card, Chg, PageHeader, Stat } from "@/components/ui";
import { fmt, fmtDate, kwacha, pct } from "@/lib/format";
import { PAYMENTS_ENABLED } from "@/config/features";

export const metadata = { title: "Dashboard" };
export default async function Page() {
  const u = await requireUser("/dashboard");
  const [q, lasi, m, curve, watch, alerts, notes, runs, ai, bt, fxRows, prem, tb, sens] = await Promise.all([
    getQuotes(), getIndex(), latestMacro(), yieldCurve(),
    prisma.watchItem.findMany({ where: { userId: u.id } }),
    prisma.alert.count({ where: { userId: u.id, active: true } }),
    prisma.notification.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.backtestRun.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, take: 5 }),
    getUsage(u, "aiMessages"), getUsage(u, "advancedBacktests"),
    getMacro("USDZMW"), loadPremium().catch(() => []), tbillHistory(), getAnnouncements(4),
  ]);
  const mv = movers(q, 3);
  const fx = changeOver(fxRows.map((r) => ({ date: r.date, value: r.value })), 30);
  const lastPrem = prem.at(-1) as { date: string; premiumPct: number } | undefined;
  const t364 = tenorTrend(tb, 364);
  const t91 = tenorTrend(tb, 91);
  const plan = PLANS[u.effectivePlan];
  const l = lasi.at(-1);
  const w = q.filter((x) => watch.some((y) => y.symbol === x.symbol));
  return (
    <div>
      <PageHeader title={`Welcome${u.name ? `, ${u.name.split(" ")[0]}` : ""}`} subtitle={PAYMENTS_ENABLED ? <>{plan.label} plan{u.planExpiresAt && u.effectivePlan !== "FREE" ? ` · renews by ${fmtDate(u.planExpiresAt)}` : ""} · <Link href="/pricing" className="text-brand">Upgrade</Link></> : "Your markets, strategies and alerts."} />
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="LASI" value={fmt(l?.value)} change={l?.pctChange} />
        <Stat label="MPR" value={`${fmt(m.MPR?.value)}%`} />
        <Stat label="Inflation" value={`${fmt(m.INFLATION?.value)}%`} />
        <Stat label="364d T-bill" value={`${fmt(curve.find((c) => c.tenor === "364d")?.yield)}%`} />
        <Stat label="AI messages" value={`${ai.used}/${ai.limit}`} sub="this month" />
        <Stat label="Advanced backtests" value={`${bt.used}/${bt.limit}`} sub={`${alerts}/${plan.alerts} alerts active`} />
      </div>
      <BriefCard className="mt-4" />
      <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-muted">Today in Zambian markets</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={<>LuSE movers{mv.date ? <span className="ml-1 font-normal text-muted">· {fmtDate(mv.date)}</span> : null}</>} action={<Link href="/market/movers" className="text-xs text-brand">All →</Link>}>
          {mv.up.length || mv.down.length ? (
            <div className="grid grid-cols-2 gap-3 text-sm">
              {([["Up", mv.up], ["Down", mv.down]] as const).map(([label, rows]) => (
                <div key={label}>
                  <div className="mb-1 text-xs text-muted">{label}</div>
                  {rows.length ? rows.map((x) => <Link key={x.symbol} href={`/stocks/${x.symbol}`} className="flex justify-between gap-2 py-1 hover:text-brand"><span className="font-medium">{x.symbol}</span><Chg v={x.changePct} /></Link>) : <p className="py-1 text-xs text-muted">None</p>}
                </div>
              ))}
            </div>
          ) : <p className="text-sm text-muted">No price changes in the latest session.</p>}
          <p className="mt-2 text-xs text-muted">{mv.traded} share{mv.traded === 1 ? "" : "s"} traded · LASI {fmt(l?.value)} <Chg v={l?.pctChange} /></p>
        </Card>
        <Card title="The kwacha" action={<Link href="/macro" className="text-xs text-brand">Macro →</Link>}>
          {fx ? (
            <>
              <div className="flex items-baseline justify-between"><span className="text-sm text-muted">US$1 (BoZ mid)</span><span className="num text-xl font-semibold">K{fmt(fx.value, 2)}</span></div>
              <p className="text-xs text-muted">{fx.changePct == null ? `on ${fmtDate(fx.date)}` : <>{fx.changePct < 0 ? "Kwacha stronger" : fx.changePct > 0 ? "Kwacha weaker" : "Unchanged"} over 30 days: dollar <Chg v={fx.changePct} /></>}</p>
              {lastPrem && <div className="mt-3 flex items-baseline justify-between border-t border-line/50 pt-2"><span className="text-sm text-muted">Street dollar premium</span><span className="num font-semibold">{pct(lastPrem.premiumPct)}</span></div>}
              {lastPrem && <p className="text-xs text-muted">How far the P2P USDT rate sits above BoZ, {fmtDate(lastPrem.date)}</p>}
            </>
          ) : <p className="text-sm text-muted">No exchange-rate data yet.</p>}
        </Card>
        <Card title="Government borrowing" action={<Link href="/fixed-income" className="text-xs text-brand">Fixed income →</Link>}>
          {t364 ? (
            <>
              {[["364-day T-bill", t364], ["91-day T-bill", t91]].map(([label, t]) => t && typeof t === "object" ? (
                <div key={label as string} className="flex items-baseline justify-between border-b border-line/50 py-1.5 last:border-0">
                  <span className="text-sm text-muted">{label as string}</span>
                  <span className="num font-semibold">{fmt(t.yield)}%{t.change != null && <span className="ml-2 text-xs font-normal text-muted">{t.change > 0 ? "+" : ""}{fmt(t.change)} pts</span>}</span>
                </div>
              ) : null)}
              <p className="mt-2 text-xs text-muted">Last auction {fmtDate(t364.date)} · MPR {fmt(m.MPR?.value)}%</p>
            </>
          ) : <p className="text-sm text-muted">No auction results yet.</p>}
        </Card>
      </div>
      {sens.length > 0 && (
        <Card title="Latest company announcements" className="mt-4" action={<Link href="/sens" className="text-xs text-brand">All SENS →</Link>}>
          <ul className="divide-y divide-line/50">
            {sens.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 py-1.5 text-sm">
                <span className="w-12 shrink-0 font-medium">{a.security?.symbol ?? "LuSE"}</span>
                <span className="min-w-0 flex-1">{a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand">{a.title}</a> : a.title}</span>
                <span className="text-xs text-muted">{fmtDate(a.date)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-muted">Your work</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Watchlist" action={<Link href="/watchlist" className="text-xs text-brand">Manage →</Link>}>
          {w.length ? w.map((x) => <Link key={x.symbol} href={`/stocks/${x.symbol}`} className="flex justify-between border-b border-line/50 py-1.5 text-sm last:border-0"><span>{x.symbol}</span><span>{kwacha(x.close)} <Chg v={x.changePct} /></span></Link>) : <p className="text-sm text-muted">Add stocks with ☆ Watch on any stock page.</p>}
        </Card>
        <Card title="Recent backtests" action={<Link href="/strategies" className="text-xs text-brand">All →</Link>}>
          {runs.length ? runs.map((r) => { const mm = (r.summary as { metrics: Record<string, number | null> }).metrics; return <Link key={r.id} href={`/backtester/runs/${r.shareId}`} className="flex justify-between border-b border-line/50 py-1.5 text-sm last:border-0"><span>{(r.config as { symbols: string[] }).symbols.join(", ")}</span><span>{pct(mm.totalReturn)}</span></Link>; }) : <p className="text-sm text-muted">No runs yet. <Link href="/backtester" className="text-brand">Run one</Link>.</p>}
        </Card>
        <Card title="Notifications" action={<Link href="/notifications" className="text-xs text-brand">All →</Link>}>
          {notes.length ? notes.map((n) => <div key={n.id} className="border-b border-line/50 py-1.5 text-sm last:border-0">{n.title}<div className="text-xs text-muted">{fmtDate(n.createdAt)}</div></div>) : <p className="text-sm text-muted">Nothing yet.</p>}
        </Card>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[["/scanner", "Run a scan"], ["/backtester/advanced", "Build a strategy"], ["/fixed-income/calculator", "T-bill calculator"], ["/aichat", "Ask the AI"]].map(([h, t]) => <Link key={h} href={h} className="card p-4 text-sm font-medium hover:border-brand/40">{t} →</Link>)}
      </div>
    </div>
  );
}
