import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addStarterWatchlist, addToWatchlist } from "../actions";
import ActionForm from "@/components/ActionForm";
import { QuickAlerts, RemoveAlert, Unwatch } from "@/components/WatchRowActions";
import { Card, Chg, PageHeader } from "@/components/ui";
import { fmtDate, kwacha } from "@/lib/format";
import { symbolOptions } from "@/lib/symbols";
import { CRYPTO_ENABLED } from "@/config/features";
import DigestToggle from "@/components/DigestToggle";
import { mayEmail } from "@/lib/email-send";
import { changePct, distanceToAlert, rangePosition, sparkPath } from "@/lib/watchlist";

export const metadata = { title: "Watchlist" };
const ML: Record<string, string> = { close: "closes", changePct: "moves", volume: "volume", value: "value traded" };

export default async function Page() {
  const u = await requireUser("/watchlist");
  const [w, syms] = await Promise.all([prisma.watchItem.findMany({ where: { userId: u.id }, orderBy: { symbol: "asc" } }), symbolOptions()]);
  const secs = w.length
    ? await prisma.security.findMany({
        where: { symbol: { in: w.map((x) => x.symbol) } },
        include: {
          bars: { orderBy: { date: "desc" }, take: 260, select: { date: true, close: true } },
          alerts: { where: { userId: u.id, active: true }, orderBy: { threshold: "asc" } },
        },
        orderBy: { symbol: "asc" },
      })
    : [];
  const watched = new Set(w.map((x) => x.symbol));
  const options = syms.filter((s) => !watched.has(s.symbol) && (CRYPTO_ENABLED || s.group === "LuSE equities"));
  return (
    <div>
      <PageHeader title="Watchlist" subtitle="Shares you keep an eye on, with a month of prices and alerts you can set in one tap. Alerts are checked after each market close.">
        <Link href="/scanner" className="btn btn-ghost">Scan my watchlist</Link>
      </PageHeader>
      <Card title="Add a share">
        <ActionForm action={addToWatchlist} submit="Add" className="flex flex-wrap gap-2">
          <select name="symbol" aria-label="Share to add" className="input min-w-0 flex-1 sm:max-w-md" defaultValue="" required>
            <option value="" disabled>Choose a LuSE share…</option>
            {options.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol} · {s.name}</option>)}
          </select>
        </ActionForm>
      </Card>
      {secs.length > 0 && (
        <Card className="mt-4">
          {mayEmail(u) ? <DigestToggle on={u.weeklyDigest} /> : <p className="text-sm text-muted">Want a weekly summary of these shares by email? <Link href="/profile#email" className="text-brand underline">Confirm your email address</Link> first.</p>}
        </Card>
      )}
      {secs.length === 0 ? (
        <Card className="mt-4">
          <div className="py-6 text-center">
            <p className="font-medium">Your watchlist is empty.</p>
            <p className="mt-1 text-sm text-muted">Add shares above, use ☆ Watch on any stock page, or start with the five most-traded LuSE shares.</p>
            <form action={addStarterWatchlist} className="mt-4"><button className="btn btn-primary">Add the 5 most-traded shares</button></form>
          </div>
        </Card>
      ) : (
        <ul className="mt-4 grid gap-3 lg:grid-cols-2">
          {secs.map((s) => {
            const bars = [...s.bars].reverse();
            const last = bars.at(-1);
            const prev = bars.at(-2);
            const month = bars.slice(-22).map((b) => b.close);
            const year = bars.map((b) => b.close);
            const lo = year.length ? Math.min(...year) : null;
            const hi = year.length ? Math.max(...year) : null;
            const pos = rangePosition(last?.close ?? null, lo, hi);
            const m = changePct(month);
            const day = last && prev ? ((last.close - prev.close) / prev.close) * 100 : null;
            return (
              <li key={s.id} className="card min-w-0 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/stocks/${s.symbol}`} className="font-semibold hover:text-brand">{s.symbol}</Link>
                    <div className="truncate text-xs text-muted">{s.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="num font-semibold">{kwacha(last?.close)}</div>
                    <div className="text-xs"><Chg v={day} /> <span className="text-muted">{last ? fmtDate(last.date) : "no price"}</span></div>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-4">
                  <svg viewBox="0 0 120 32" className="h-8 w-28 shrink-0" role="img" aria-label={`${s.symbol} over the last month: ${m == null ? "not enough data" : `${m > 0 ? "up" : "down"} ${Math.abs(m).toFixed(1)}%`}`}>
                    <path d={sparkPath(month)} fill="none" stroke={m != null && m < 0 ? "var(--down)" : "var(--up)"} strokeWidth="1.5" />
                  </svg>
                  <div className="min-w-0 flex-1 text-xs text-muted">
                    <div>1 month <Chg v={m} /></div>
                    {pos != null && (
                      <div className="mt-1">
                        <div className="relative h-1.5 rounded bg-panel2" title="Where today's price sits in its range over the last year of stored sessions">
                          <span className="absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded bg-fg" style={{ left: `calc(${pos}% - 2px)` }} />
                        </div>
                        <div className="mt-0.5 flex justify-between"><span>{kwacha(lo)}</span><span>range</span><span>{kwacha(hi)}</span></div>
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-3 border-t border-line/50 pt-2">
                  {s.alerts.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {s.alerts.map((a) => {
                        const d = distanceToAlert(last?.close ?? null, a);
                        const label = `${s.symbol} ${ML[a.metric] ?? a.metric} ${a.operator === "gt" ? "above" : "below"} ${a.metric === "close" ? `K${a.threshold}` : a.threshold}`;
                        return (
                          <span key={a.id} className="inline-flex items-center rounded-full bg-panel2 px-2 py-0.5 text-xs">
                            {a.operator === "gt" ? "▲" : "▼"} {a.metric === "close" ? `K${a.threshold}` : `${ML[a.metric]} ${a.threshold}`}
                            {d != null && <span className="ml-1 text-muted">({d <= 0 ? "met" : `${d.toFixed(1)}% away`})</span>}
                            <RemoveAlert id={a.id} label={label} />
                          </span>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    {last ? <QuickAlerts symbol={s.symbol} /> : <span />}
                    <Unwatch symbol={s.symbol} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
