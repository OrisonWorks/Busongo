// Freshness check for every data source Busongo shows, for the admin
// "Data health" panel. Pure: callers pass the latest stored date per source.

export type HealthStatus = "ok" | "stale" | "missing";
export type HealthRow = { key: string; label: string; last: string | null; ageDays: number | null; maxAgeDays: number; status: HealthStatus; fix: string };

/** How old each source may get before it is flagged, in calendar days, and how to fix it. */
export const SOURCES: { key: string; label: string; maxAgeDays: number; fix: string }[] = [
  { key: "luse", label: "LuSE share prices", maxAgeDays: 0, fix: "Paste the LuSE Market Data page above." },
  { key: "usdzmw", label: "BoZ USD/ZMW", maxAgeDays: 4, fix: "Run the boz job." },
  { key: "tbills", label: "T-bill auctions", maxAgeDays: 21, fix: "Run the boz job; auctions are fortnightly." },
  { key: "bonds", label: "Bond auctions", maxAgeDays: 75, fix: "Run the boz job; bond auctions are roughly every 1–2 months." },
  { key: "inflation", label: "Inflation", maxAgeDays: 45, fix: "Run the boz job after ZamStats publishes (end of month)." },
  { key: "p2p", label: "P2P USDT/ZMW (premium)", maxAgeDays: 2, fix: "Run the p2p job." },
  { key: "crypto", label: "Crypto prices", maxAgeDays: 2, fix: "Run the crypto job." },
  { key: "brief", label: "Daily brief", maxAgeDays: 3, fix: "Generate the daily brief." },
];

const DAY = 864e5;
const toDay = (s: string) => Date.parse(s.slice(0, 10) + "T00:00:00Z");

/**
 * @param latest latest stored date (YYYY-MM-DD) per source key
 * @param today  today's date (YYYY-MM-DD, Lusaka)
 * @param luseExpected the LuSE session whose prices should be in by now; LuSE is judged against it instead of an age
 */
export function dataHealth(latest: Record<string, string | null | undefined>, today: string, luseExpected: string): HealthRow[] {
  return SOURCES.map((s) => {
    const last = latest[s.key] ? String(latest[s.key]).slice(0, 10) : null;
    const ageDays = last ? Math.max(0, Math.round((toDay(today) - toDay(last)) / DAY)) : null;
    let status: HealthStatus = "missing";
    if (last) status = s.key === "luse" ? (last >= luseExpected ? "ok" : "stale") : ageDays! > s.maxAgeDays ? "stale" : "ok";
    return { ...s, last, ageDays, status };
  });
}

/** The most recent run per source, and whether its latest run failed. */
export function lastRuns<T extends { source: string; status: string; startedAt: Date }>(runs: T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of [...runs].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())) if (!out.has(r.source)) out.set(r.source, r);
  return out;
}
