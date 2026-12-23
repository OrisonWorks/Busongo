// Pure helpers for the watchlist and dashboard. Tested in tests/watchlist.test.ts.

/** SVG path for a small sparkline of `values` inside a w×h box (oldest first). */
export function sparkPath(values: number[], w = 120, h = 32, pad = 2): string {
  const v = values.filter((x) => Number.isFinite(x));
  if (v.length < 2) return "";
  const lo = Math.min(...v), hi = Math.max(...v);
  const span = hi - lo || 1;
  const step = (w - pad * 2) / (v.length - 1);
  return v
    .map((x, i) => `${i ? "L" : "M"}${(pad + i * step).toFixed(1)},${(h - pad - ((x - lo) / span) * (h - pad * 2)).toFixed(1)}`)
    .join(" ");
}

/** Where `price` sits between `low` and `high`, from 0 (at the low) to 100 (at the high). */
export function rangePosition(price: number | null, low: number | null, high: number | null): number | null {
  if (price == null || low == null || high == null) return null;
  if (high <= low) return 50;
  return Math.max(0, Math.min(100, ((price - low) / (high - low)) * 100));
}

/** % change from first to last value, or null. */
export function changePct(values: number[]): number | null {
  if (values.length < 2 || !values[0]) return null;
  return ((values.at(-1)! - values[0]) / values[0]) * 100;
}

type PriceAlert = { metric: string; operator: string; threshold: number };

/** How far the price must move (in %) for a closing-price alert to fire; ≤ 0 means it is already met. */
export function distanceToAlert(close: number | null, a: PriceAlert): number | null {
  if (close == null || !close || a.metric !== "close") return null;
  const d = ((a.threshold - close) / close) * 100;
  return a.operator === "gt" ? d : -d;
}

/** The active closing-price alert nearest to firing. */
export function nearestAlert<T extends PriceAlert>(close: number | null, alerts: T[]): { alert: T; distance: number } | null {
  let best: { alert: T; distance: number } | null = null;
  for (const a of alerts) {
    const d = distanceToAlert(close, a);
    if (d == null) continue;
    if (!best || d < best.distance) best = { alert: a, distance: d };
  }
  return best;
}

/** A "nice" alert level about `pct`% away from the price, rounded to sensible ticks. */
export function alertLevel(close: number, pct: number): number {
  const raw = close * (1 + pct / 100);
  const tick = raw >= 100 ? 0.5 : raw >= 5 ? 0.1 : 0.01;
  return Math.round(Math.round(raw / tick) * tick * 100) / 100;
}

export type Step = { id: string; label: string; href: string; done: boolean };
/** The first-week checklist shown on the dashboard until every step is done. */
export function gettingStarted(s: { watched: number; alerts: number; backtests: number; aiMessages: number }): Step[] {
  return [
    { id: "watch", label: "Watch 3 shares", href: "/watchlist", done: s.watched >= 3 },
    { id: "alert", label: "Set a price alert", href: "/watchlist", done: s.alerts > 0 },
    { id: "backtest", label: "Run your first backtest", href: "/backtester", done: s.backtests > 0 },
    { id: "ai", label: "Ask the AI a question", href: "/aichat", done: s.aiMessages > 0 },
  ];
}
