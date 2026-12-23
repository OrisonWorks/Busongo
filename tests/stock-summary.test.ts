import { describe, expect, it } from "vitest";
import { stockSummary, type StockFacts } from "@/lib/stock-summary";

const base: StockFacts = { symbol: "ZSUG", close: 39.11, date: "2026-12-18", latestSession: "2026-12-22", ret1m: 6.42, ret3m: 7.65, lasi3m: 2.25, sma50: 36.89, rsi: 72.4, lo: 34.67, hi: 39.11, avgValue: 401_920, sessions: 77 };

describe("stock summary", () => {
  it("describes price, trend, range, RSI, index and liquidity", () => {
    expect(stockSummary(base)).toEqual([
      "ZSUG last traded at K39.11 on 18 Dec 2026, up 6.4% over the past month.",
      "It is 6.0% above its 50-session average price, which means prices have been rising recently.",
      "It is near the top of its recent trading range (K34.67–K39.11).",
      'Its RSI is 72. Many traders read anything above 70 as "stretched" after a strong run.',
      "Over three months it did better than the LuSE All Share Index (+7.7% against +2.3%).",
      "About K402 thousand worth of shares changes hands on an average day.",
    ]);
  });
  it("warns about stale prices and thin trading", () => {
    const s = stockSummary({ ...base, date: "2026-11-30", rsi: 50, avgValue: 12_000, ret3m: -4, lasi3m: 2 });
    expect(s[1]).toBe("It hasn't traded for about 22 days, so this price may not reflect what buyers would pay today.");
    expect(s).toContain("Over three months it did worse than the LuSE All Share Index (−4.0% against +2.0%).");
    expect(s.at(-1)).toMatch(/^Trading is thin: about K12 thousand/);
    expect(s.some((x) => x.includes("RSI"))).toBe(false);
  });
  it("handles a share with no data or short history", () => {
    expect(stockSummary({ ...base, close: null })).toEqual(["ZSUG has no stored trades yet."]);
    const s = stockSummary({ ...base, sessions: 10, sma50: null, ret1m: 0.2, ret3m: null, rsi: null, avgValue: null });
    expect(s).toEqual(["ZSUG last traded at K39.11 on 18 Dec 2026, about where it was a month ago."]);
  });
});
