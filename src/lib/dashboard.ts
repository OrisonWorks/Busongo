// Small summaries for the signed-in dashboard. Pure, so they can be tested.

type Q = { symbol: string; name: string; date: string | null; close: number | null; changePct: number | null; value: number | null };

/** Biggest gainers and losers among shares that traded in the latest session. */
export function movers<T extends Q>(quotes: T[], n = 3): { date: string | null; up: T[]; down: T[]; traded: number } {
  const date = quotes.reduce<string | null>((d, q) => (q.date && (!d || q.date > d) ? q.date : d), null);
  const today = quotes.filter((q) => q.date === date && q.changePct != null);
  const up = today.filter((q) => q.changePct! > 0).sort((a, b) => b.changePct! - a.changePct!).slice(0, n);
  const down = today.filter((q) => q.changePct! < 0).sort((a, b) => a.changePct! - b.changePct!).slice(0, n);
  return { date, up, down, traded: quotes.filter((q) => q.date === date).length };
}

/** The latest auction yield for one tenor and its change from the auction before. */
export function tenorTrend(rows: { auctionDate: string; tenorDays: number; yield: number }[], tenorDays: number) {
  const r = rows.filter((x) => x.tenorDays === tenorDays).sort((a, b) => a.auctionDate.localeCompare(b.auctionDate));
  const last = r.at(-1);
  if (!last) return null;
  const prev = r.at(-2);
  return { date: last.auctionDate, yield: last.yield, change: prev ? Math.round((last.yield - prev.yield) * 100) / 100 : null };
}

/** Value now and its % change from the last value on or before `days` ago. */
export function changeOver(rows: { date: string; value: number }[], days: number) {
  const s = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const last = s.at(-1);
  if (!last) return null;
  const cutoff = new Date(Date.parse(last.date + "T00:00:00Z") - days * 864e5).toISOString().slice(0, 10);
  const base = [...s].reverse().find((r) => r.date <= cutoff);
  return { date: last.date, value: last.value, changePct: base ? ((last.value - base.value) / base.value) * 100 : null };
}
