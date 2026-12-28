import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import { Badge, Card, PageHeader, Stat } from "@/components/ui";
import { dataStatus } from "@/lib/market";
import { fmtDate } from "@/lib/format";
import { setMessageHandled, addCorporateAction, importFundamentalsAction, importLusePasteAction, importPricesAction, runIngest, setPlan } from "./actions";
import FundamentalsExtractor from "./FundamentalsExtractor";
import { aiConfigured } from "@/lib/ai";
import { CRYPTO_ENABLED, PAYMENTS_ENABLED, WEB3_ENABLED } from "@/config/features";
import { expectedLuseSession, MIN_SESSION_PRICE_BARS } from "@/lib/luse-due";
import Link from "next/link";
import { dataHealth, lastRuns } from "@/lib/data-health";

export const metadata = { title: "Admin" };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; runs?: string; msgs?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q || "").trim().slice(0, 80);
  const onlyFailed = sp.runs === "errors";
  const showHandled = sp.msgs === "handled";
  const userWhere = q ? { OR: [{ email: { contains: q, mode: "insensitive" as const } }, { name: { contains: q, mode: "insensitive" as const } }, { phone: { contains: q } }] } : {};
  const [runs, users, nUsers, pays, msgs, ds, syms] = await Promise.all([
    prisma.ingestRun.findMany({ where: onlyFailed ? { status: "error" } : {}, orderBy: { startedAt: "desc" }, take: 15 }),
    prisma.user.findMany({ where: userWhere, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.user.count(),
    prisma.payment.findMany({ orderBy: { createdAt: "desc" }, take: 20, include: { user: true } }),
    prisma.contactMessage.findMany({ where: { handledAt: showHandled ? { not: null } : null }, orderBy: { createdAt: showHandled ? "desc" : "asc" }, take: 30 }),
    dataStatus(),
    prisma.security.findMany({ where: { assetClass: "EQUITY" }, orderBy: { symbol: "asc" }, select: { symbol: true } }),
  ]);
  const now = new Date();
  const latestMacroDate = (key: string) => prisma.macroRate.findFirst({ where: { key }, orderBy: { date: "desc" }, select: { date: true } }).then((r) => r?.date ?? null);
  const [fxLast, infLast, p2pLast, tbLast, bdLast, briefLast, recentRuns, uncheckedBriefs, sensWaiting] = await Promise.all([
    latestMacroDate("USDZMW"), latestMacroDate("INFLATION"), latestMacroDate("P2P_USDT_ZMW_BUY"),
    prisma.tbillAuction.findFirst({ orderBy: { auctionDate: "desc" }, select: { auctionDate: true } }).then((r) => r?.auctionDate ?? null),
    prisma.bondAuction.findFirst({ orderBy: { auctionDate: "desc" }, select: { auctionDate: true } }).then((r) => r?.auctionDate ?? null),
    prisma.dailyBrief.findFirst({ orderBy: { date: "desc" }, select: { date: true } }).then((r) => r?.date ?? null),
    prisma.ingestRun.findMany({ where: { startedAt: { gte: new Date(now.getTime() - 14 * 864e5) } }, orderBy: { startedAt: "desc" }, take: 300, select: { source: true, status: true, startedAt: true, message: true } }),
    prisma.dailyBrief.count({ where: { source: "ai", date: { gte: new Date(now.getTime() - 7 * 864e5) } } }),
    prisma.announcement.count({ where: { summarizedAt: null, url: { not: null } } }),
  ]);
  const [new7, new30, verified, matched, openMsgs] = await Promise.all([
    prisma.user.count({ where: { createdAt: { gte: new Date(now.getTime() - 7 * 864e5) } } }),
    prisma.user.count({ where: { createdAt: { gte: new Date(now.getTime() - 30 * 864e5) } } }),
    prisma.user.count({ where: { emailVerified: { not: null } } }),
    q ? prisma.user.count({ where: userWhere }) : Promise.resolve(0),
    prisma.contactMessage.count({ where: { handledAt: null } }),
  ]);
  const since30 = new Date(now.getTime() - 30 * 864e5);
  const [watchers, alertsActive, alertsFired30, backtests30, topWatched] = await Promise.all([
    prisma.watchItem.groupBy({ by: ["userId"] }).then((r) => r.length),
    prisma.alert.count({ where: { active: true } }),
    prisma.alert.count({ where: { triggeredAt: { gte: since30 } } }),
    prisma.backtestRun.count({ where: { createdAt: { gte: since30 } } }),
    prisma.watchItem.groupBy({ by: ["symbol"], _count: { symbol: true }, orderBy: { _count: { symbol: "desc" } }, take: 8 }),
  ]);
  const expected = expectedLuseSession(new Date());
  const luseDue = !ds.equityLast || ds.equityLast < expected.toISOString().slice(0, 10);
  const latestBars = !luseDue && ds.equityLast ? await prisma.priceBar.count({ where: { date: new Date(`${ds.equityLast}T00:00:00Z`), security: { assetClass: "EQUITY" } } }) : 0;
  const lusePartial = !luseDue && latestBars < MIN_SESSION_PRICE_BARS;
  const iso = (d: Date | string | null) => (d ? (typeof d === "string" ? d : d.toISOString()).slice(0, 10) : null);
  const lusakaToday = new Date(now.getTime() + 2 * 3600e3).toISOString().slice(0, 10);
  const health = dataHealth({ luse: lusePartial ? null : ds.equityLast, usdzmw: iso(fxLast), tbills: iso(tbLast), bonds: iso(bdLast), inflation: iso(infLast), p2p: iso(p2pLast), crypto: ds.cryptoLast, brief: iso(briefLast) }, lusakaToday, expected.toISOString().slice(0, 10));
  const runsBy = lastRuns(recentRuns);
  const JOB_FOR: Record<string, string> = { usdzmw: "boz", tbills: "boz", bonds: "boz", inflation: "boz", p2p: "p2p", crypto: "crypto", brief: "brief", luse: "luse" };
  const problems = health.filter((h) => h.status !== "ok").length;
  const failing = [...runsBy.values()].filter((r) => r.status === "error");
  const template = ["date,symbol,open,high,low,close,volume,value,trades", ...syms.map((s) => `${expected.toISOString().slice(0, 10)},${s.symbol},,,,,,,`)].join("\n");
  const fTemplate = ["symbol,fiscalyear,period,revenue,grossprofit,operatingprofit,netincome,totalassets,totalliabilities,totalequity,totaldebt,cash,operatingcashflow,capex,eps,dps,sharesoutstanding", ...syms.map((s) => `${s.symbol},2025,FY,,,,,,,,,,,,,`)].join("\n");
  const ok = pays.filter((p) => p.status === "success");
  const paid = ok.filter((p) => p.currency === "ZMW").reduce((a, p) => a + p.amount, 0);
  const paidStable = ok.filter((p) => p.currency !== "ZMW").reduce((a, p) => a + p.amount, 0);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <PageHeader title="Admin" subtitle={PAYMENTS_ENABLED ? "Data ingestion, imports, users and payments." : "LuSE uploads, data ingestion, imports and users."} />
      <nav aria-label="Admin sections" className="mb-4 flex flex-wrap gap-2 text-sm">
        {[["#health", `Data health${problems ? ` (${problems})` : ""}`], ["#luse", "LuSE paste"], ["#ingestion", "Ingestion"], ["#imports", "Imports"], ["#actions", "Corporate actions"], ["#users", "Users"], ["#messages", `Messages${openMsgs ? ` (${openMsgs})` : ""}`]].map(([h, l]) => <a key={h} href={h} className="rounded-full border border-line px-3 py-1 hover:border-brand">{l}</a>)}
        <Link href="/admin/email" className="rounded-full border border-line px-3 py-1">Emails</Link>
        <Link href="/admin/review" className="rounded-full border border-brand px-3 py-1 text-brand">Review AI writing{uncheckedBriefs + sensWaiting ? ` (${[uncheckedBriefs && `${uncheckedBriefs} brief${uncheckedBriefs === 1 ? "" : "s"} to check`, sensWaiting && `${sensWaiting} SENS waiting`].filter(Boolean).join(" · ")})` : ""}</Link>
      </nav>
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Users" value={nUsers} sub={`+${new7} this week · +${new30} in 30 days · ${nUsers ? Math.round((verified / nUsers) * 100) : 0}% confirmed`} />
        <Stat label="LuSE sessions stored" value={ds.equitySessions} sub={`${fmtDate(ds.equityFirst)} → ${fmtDate(ds.equityLast)}`} />
        {CRYPTO_ENABLED ? <Stat label="Latest crypto bar" value={fmtDate(ds.cryptoLast)} /> : <Stat label="Using a watchlist" value={watchers} sub={`${nUsers ? Math.round((watchers / nUsers) * 100) : 0}% of users · ${alertsActive} alerts active`} />}
        {PAYMENTS_ENABLED ? <Stat label="Recent revenue" value={`K${paid.toFixed(2)}`} sub={`last 20 payments${paidStable ? ` · plus $${paidStable.toFixed(2)} in stablecoins` : ""}`} /> : <Stat label="Latest LuSE prices" value={fmtDate(ds.equityLast)} sub={luseDue ? `${fmtDate(expected)} still to upload` : lusePartial ? "incomplete — paste the full page again" : "up to date"} />}
      </div>
      <Card title="How people use Busongo" className="mt-4">
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <ul className="space-y-1">
            <li className="flex justify-between"><span className="text-muted">Users with a watchlist</span><span className="num">{watchers} of {nUsers}</span></li>
            <li className="flex justify-between"><span className="text-muted">Price alerts active</span><span className="num">{alertsActive}</span></li>
            <li className="flex justify-between"><span className="text-muted">Alerts that fired, last 30 days</span><span className="num">{alertsFired30}</span></li>
            <li className="flex justify-between"><span className="text-muted">Backtests run, last 30 days</span><span className="num">{backtests30}</span></li>
          </ul>
          <div>
            <div className="mb-1 text-xs text-muted">Most-watched shares</div>
            {topWatched.length ? (
              <div className="flex flex-wrap gap-1.5">{topWatched.map((t) => <Link key={t.symbol} href={`/stocks/${t.symbol}`} className="rounded-full bg-panel2 px-2 py-0.5 text-xs hover:text-brand">{t.symbol} · {t._count.symbol}</Link>)}</div>
            ) : <p className="text-xs text-muted">Nobody is watching a share yet.</p>}
          </div>
        </div>
      </Card>
      <Card title={<span id="health">Data health</span>} className="mt-4 scroll-mt-20">
        <div className="overflow-x-auto"><table className="data">
          <thead><tr><th>Source</th><th>Latest stored</th><th>Status</th><th>Last run</th><th>What to do</th></tr></thead>
          <tbody>{health.map((h) => {
            const run = runsBy.get(JOB_FOR[h.key]);
            return (
              <tr key={h.key}>
                <td>{h.label}</td>
                <td>{h.last ? `${fmtDate(h.last)}${h.ageDays ? ` · ${h.ageDays}d ago` : " · today"}` : "—"}</td>
                <td><Badge color={h.status === "ok" ? "green" : h.status === "stale" ? "amber" : "red"}>{h.status === "ok" ? "Up to date" : h.status === "stale" ? "Behind" : "No data"}</Badge></td>
                <td>{run ? <span title={run.message ?? ""}><Badge color={run.status === "ok" ? "green" : run.status === "error" ? "red" : "amber"}>{run.status}</Badge> <span className="text-xs text-muted">{run.startedAt.toISOString().slice(5, 16).replace("T", " ")}</span></span> : <span className="text-xs text-muted">none in 14 days</span>}</td>
                <td className="text-xs text-muted">{h.status === "ok" ? "" : h.fix}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
        {failing.length > 0 && <p className="mt-2 text-xs text-down">Latest run failed for: {failing.map((r) => r.source).join(", ")}. Hover a red badge for the error, or see Ingestion below.</p>}
        <p className="mt-2 text-xs text-muted">Thresholds follow each source&apos;s schedule: LuSE must have the latest session, BoZ USD/ZMW within 4 days, P2P and crypto within 2, T-bills within 21, inflation within 45.</p>
      </Card>
      <Card title={<span id="luse">Paste from the LuSE website</span>} className="mt-4">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <Badge color={luseDue || lusePartial ? "amber" : "green"}>{luseDue ? "Upload needed" : lusePartial ? "Incomplete upload" : "Up to date"}</Badge>
          <span className="text-muted">Latest stored: {fmtDate(ds.equityLast)} · latest session expected: {fmtDate(expected)}{lusePartial ? ` · only ${latestBars} share prices stored` : ""}</span>
        </div>
        <ol className="mb-2 list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>Open <a href="https://www.luse.co.zm/trading/market-data/" target="_blank" rel="noopener noreferrer" className="text-brand underline">LuSE Market Data</a> and check the &quot;Market Data as of&quot; date.</li>
          <li>Select the whole page (Ctrl+A, or ⌘A on a Mac) and copy it (Ctrl+C).</li>
          <li>Paste it below and save. Busongo reads the date, LASI and every share price from it. Saving the same day again overwrites it.</li>
          <li>Optional: copy the <a href="https://www.luse.co.zm/" target="_blank" rel="noopener noreferrer" className="text-brand underline">LuSE homepage</a> into the SENS box to add the latest company announcements. A text copy has no PDF links, so those filings are stored without them.</li>
        </ol>
        <ActionForm action={importLusePasteAction} submit="Save LuSE prices" className="space-y-2">
          <textarea name="page" rows={6} required className="input font-mono text-xs" placeholder={"Market Data as of\n06/11/2026\nLASI\nCurrent Value\n24646.88\n…\nSecurity\tISIN code\tClosing Price (ZMW)\t…"} />
          <div>
            <label htmlFor="sens-paste" className="mb-1 block text-xs text-muted">SENS announcements (optional) — paste a copy of the LuSE homepage</label>
            <textarea id="sens-paste" name="sens" rows={4} className="input font-mono text-xs" placeholder={"SENS DOCUMENTS\n…\nDOWNLOAD\n…\nVIEW ALL DOCUMENTS"} />
          </div>
        </ActionForm>
        <p className="mt-2 text-xs text-muted">Reminders: when prices are missing, GitHub opens a &quot;luse-upload&quot; issue and mentions you at 17:05 and 08:30 Lusaka time, and closes it once they&apos;re in. For older days, use the CSV import below.</p>
      </Card>
      <Card title={<span id="ingestion">Ingestion</span>} className="mt-4">
        <div className="mb-3 flex flex-wrap gap-2">{(["boz", "crypto", "p2p", "defi", "brief", "sens-ai", "proofs", "roadmap"] as const).filter((j) => WEB3_ENABLED || (j !== "proofs" && j !== "roadmap")).map((j) => <form key={j} action={runIngest.bind(null, j)}><button className="btn btn-ghost">{j === "brief" ? "Generate daily brief" : j === "sens-ai" ? "Summarise SENS (AI)" : j === "proofs" ? "Record market data on ledger" : j === "roadmap" ? "Record roadmap tally on ledger" : `Run ${j.toUpperCase()} now`}</button></form>)}</div>
        <p className="mb-2 text-xs">{onlyFailed ? <>Showing failed runs only · <a href="/admin#ingestion" className="text-brand underline">show all</a></> : <a href="/admin?runs=errors#ingestion" className="text-brand underline">Show failed runs only</a>}</p>
        <div className="overflow-x-auto"><table className="data"><thead><tr><th>Started</th><th>Source</th><th>Status</th><th>Message</th></tr></thead><tbody>{runs.map((r) => <tr key={r.id}><td>{r.startedAt.toISOString().slice(0, 16).replace("T", " ")}</td><td>{r.source}</td><td><Badge color={r.status === "ok" ? "green" : r.status === "error" ? "red" : "amber"}>{r.status}</Badge></td><td className="max-w-[480px] truncate text-xs text-muted" title={r.message ?? ""}>{r.message}</td></tr>)}</tbody></table></div>
        {!runs.length && <p className="text-sm text-muted">{onlyFailed ? "No failed runs. " : "No runs yet."}</p>}
      </Card>
      <div id="imports" className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Import price history (CSV)">
          <p className="mb-2 text-xs text-muted">Columns: <code>date,symbol,close</code> plus optional <code>open,high,low,volume,value,trades</code>. Dates YYYY-MM-DD or DD/MM/YYYY. Existing days are overwritten; rows with a blank close are skipped. <a download="busongo-prices-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(template)}`} className="text-brand underline">Download a template</a> with every LuSE symbol.</p>
          <ActionForm action={importPricesAction} submit="Import prices" className="space-y-2"><input type="file" name="file" accept=".csv,text/csv" className="input" /><textarea name="csv" rows={4} className="input font-mono text-xs" placeholder="date,symbol,close,volume&#10;2024-01-02,ZSUG,35.5,1200" /></ActionForm>
        </Card>
        <Card title="Import fundamentals (CSV)">
          <p className="mb-2 text-xs text-muted">Columns: <code>symbol,fiscalyear</code> plus optional <code>period</code> (FY, H1, H2, Q1–Q4) and any of revenue, grossprofit, operatingprofit, netincome, totalassets, totalliabilities, totalequity, totaldebt, cash, operatingcashflow, capex, eps, dps, sharesoutstanding, sourceurl. Figures go in full kwacha (e.g. 1500000 for K1.5m). <a download="busongo-fundamentals-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(fTemplate)}`} className="text-brand underline">Download a template</a> with every LuSE symbol — fill in the figures from each company’s published annual results and re-import.</p>
          <ActionForm action={importFundamentalsAction} submit="Import fundamentals" className="space-y-2"><input type="file" name="file" accept=".csv,text/csv" className="input" /><textarea name="csv" rows={4} className="input font-mono text-xs" placeholder="symbol,fiscalyear,revenue,netincome,eps,dps" /></ActionForm>
        </Card>
      </div>
      <Card title="Extract fundamentals from a report (AI)" className="mt-4">
        <FundamentalsExtractor symbols={syms.map((s) => s.symbol)} configured={aiConfigured()} />
      </Card>
      <Card title={<span id="actions">Add corporate action</span>} className="mt-4">
        <ActionForm action={addCorporateAction} submit="Add" className="grid gap-2 sm:grid-cols-7">
          <select name="symbol" className="input">{syms.map((s) => <option key={s.symbol}>{s.symbol}</option>)}</select>
          <select name="type" className="input"><option>Dividend</option><option>Special dividend</option><option>Rights issue</option><option>Share split</option><option>AGM</option><option>Results</option></select>
          <input name="amount" type="number" step="any" placeholder="Amount (K)" className="input" />
          <input name="exDate" type="date" className="input" title="Ex-date" />
          <input name="payDate" type="date" className="input" title="Pay date" />
          <input name="notes" placeholder="Notes" className="input" />
        </ActionForm>
      </Card>
      <Card title={<span id="users">Users</span>} className="mt-4">
        <form action="/admin#users" className="mb-3 flex flex-wrap items-center gap-2">
          <input name="q" defaultValue={q} placeholder="Search email, name or phone" aria-label="Search users" className="input w-72 max-w-full" />
          <button className="btn btn-ghost">Search</button>
          {q && <span className="text-xs text-muted">{matched} match{matched === 1 ? "" : "es"}{matched > 50 ? ", showing the newest 50" : ""} · <a href="/admin#users" className="text-brand underline">clear</a></span>}
          {!q && nUsers > 50 && <span className="text-xs text-muted">Showing the newest 50 of {nUsers}.</span>}
        </form>
        <div className="overflow-x-auto"><table className="data"><thead><tr><th>Email</th><th>Name</th><th>Phone</th><th>Plan</th><th>Expires</th><th>Joined</th><th>Set plan</th></tr></thead><tbody>
        {users.map((u) => <tr key={u.id}><td>{u.email} {u.role === "ADMIN" && <Badge color="blue">admin</Badge>}</td><td>{u.name}</td><td>{u.phone}</td><td>{u.plan}</td><td>{fmtDate(u.planExpiresAt)}</td><td>{fmtDate(u.createdAt)}</td><td><form action={setPlan.bind(null, u.id)} className="flex gap-1"><select name="plan" defaultValue={u.plan} className="input w-auto py-1 text-xs"><option>FREE</option><option>ADVANCED</option><option>PRO</option></select><input name="months" type="number" defaultValue={1} className="input w-14 py-1 text-xs" /><button className="text-xs text-brand">Save</button></form></td></tr>)}
      </tbody></table></div></Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {PAYMENTS_ENABLED && <Card title="Payments"><table className="data"><tbody>{pays.map((p) => <tr key={p.id}><td>{fmtDate(p.createdAt)}</td><td>{p.user.email}</td><td>{p.plan}×{p.months}</td><td className="r">K{p.amount}</td><td>{p.status}</td></tr>)}</tbody></table></Card>}
        <Card title={<span id="messages">Contact messages</span>} action={<span className="text-xs">{showHandled ? <a href="/admin#messages" className="text-brand underline">Show open ({openMsgs})</a> : <a href="/admin?msgs=handled#messages" className="text-brand underline">Show handled</a>}</span>}>
          <p className="mb-1 text-xs text-muted">{showHandled ? "Handled messages, newest first." : `${openMsgs} waiting for a reply, oldest first.`}</p>
          {msgs.length ? msgs.map((m) => (
            <div key={m.id} className="border-b border-line/50 py-2 text-sm">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <b>{m.firstName} {m.lastName}</b><span className="text-muted">&lt;{m.email}&gt; · {fmtDate(m.createdAt)}</span>
                <a href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message to Busongo")}`} className="text-brand underline">Reply</a>
                <form action={setMessageHandled.bind(null, m.id, !m.handledAt)} className="inline"><button className="text-xs text-muted underline hover:text-fg">{m.handledAt ? "Reopen" : "Mark handled"}</button></form>
                {m.handledAt && <span className="text-xs text-muted">handled {fmtDate(m.handledAt)}</span>}
              </div>
              <div className="whitespace-pre-line text-muted">{m.message}</div>
            </div>
          )) : <p className="text-sm text-muted">{showHandled ? "Nothing handled yet." : "No messages waiting."}</p>}
        </Card>
      </div>
    </div>
  );
}
