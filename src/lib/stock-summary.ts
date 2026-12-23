// "In plain words" for a single share: past prices described without jargon.
// Pure, so tested in tests/stock-summary.test.ts. Describes; never advises.

export type StockFacts = {
  symbol: string;
  close: number | null;
  date: string | null; // last session the share traded
  latestSession: string | null; // latest session for the market as a whole
  ret1m: number | null;
  ret3m: number | null;
  lasi3m: number | null;
  sma50: number | null;
  rsi: number | null;
  lo: number | null;
  hi: number | null;
  avgValue: number | null; // average kwacha value traded per session
  sessions: number; // sessions stored
  currency?: string;
};

const money = (v: number, ccy = "ZMW") => `${ccy === "ZMW" ? "K" : ccy === "USD" ? "US$" : ccy + " "}${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const big = (v: number) => (v >= 1e6 ? `K${(v / 1e6).toFixed(1)} million` : v >= 1e3 ? `K${Math.round(v / 1e3)} thousand` : `K${Math.round(v)}`);
const p = (v: number) => `${Math.abs(v).toFixed(1)}%`;
const DAY = 864e5;
const fmtD = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function stockSummary(f: StockFacts): string[] {
  const out: string[] = [];
  if (f.close == null || !f.date) return [`${f.symbol} has no stored trades yet.`];

  const move = f.ret1m == null ? "" : Math.abs(f.ret1m) < 0.5 ? ", about where it was a month ago" : `, ${f.ret1m > 0 ? "up" : "down"} ${p(f.ret1m)} over the past month`;
  out.push(`${f.symbol} last traded at ${money(f.close, f.currency)} on ${fmtD(f.date)}${move}.`);

  if (f.latestSession && f.latestSession > f.date) {
    const gap = Math.round((Date.parse(f.latestSession) - Date.parse(f.date)) / DAY);
    if (gap >= 7) out.push(`It hasn't traded for about ${gap} days, so this price may not reflect what buyers would pay today.`);
  }

  if (f.sma50 != null && f.sessions >= 50) {
    const gap = ((f.close - f.sma50) / f.sma50) * 100;
    if (Math.abs(gap) < 1) out.push("It is close to its 50-session average price, so there is no clear trend either way.");
    else if (gap > 0) out.push(`It is ${p(gap)} above its 50-session average price, which means prices have been rising recently.`);
    else out.push(`It is ${p(gap)} below its 50-session average price, which means prices have been falling recently.`);
  }

  if (f.lo != null && f.hi != null && f.hi > f.lo && f.sessions >= 20) {
    const pos = (f.close - f.lo) / (f.hi - f.lo);
    const range = `${money(f.lo, f.currency)}–${money(f.hi, f.currency)}`;
    if (pos >= 0.9) out.push(`It is near the top of its recent trading range (${range}).`);
    else if (pos <= 0.1) out.push(`It is near the bottom of its recent trading range (${range}).`);
    else out.push(`It sits ${pos < 0.5 ? "in the lower half" : "in the upper half"} of its recent trading range (${range}).`);
  }

  if (f.rsi != null) {
    if (f.rsi >= 70) out.push(`Its RSI is ${Math.round(f.rsi)}. Many traders read anything above 70 as "stretched" after a strong run.`);
    else if (f.rsi <= 30) out.push(`Its RSI is ${Math.round(f.rsi)}. Many traders read anything below 30 as "oversold" after a sharp fall.`);
  }

  if (f.ret3m != null && f.lasi3m != null) {
    const d = f.ret3m - f.lasi3m;
    if (Math.abs(d) >= 1) out.push(`Over three months it did ${d > 0 ? "better" : "worse"} than the LuSE All Share Index (${f.ret3m >= 0 ? "+" : "−"}${p(f.ret3m)} against ${f.lasi3m >= 0 ? "+" : "−"}${p(f.lasi3m)}).`);
    else out.push("Over three months it moved in line with the LuSE All Share Index.");
  }

  if (f.avgValue != null) {
    if (f.avgValue < 50_000) out.push(`Trading is thin: about ${big(f.avgValue)} changes hands on an average day, so a single order can move the price.`);
    else out.push(`About ${big(f.avgValue)} worth of shares changes hands on an average day.`);
  }
  return out;
}
