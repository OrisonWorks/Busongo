import { describe, expect, it } from "vitest";
import { changeOver, movers, tenorTrend } from "@/lib/dashboard";

const q = (symbol: string, date: string | null, changePct: number | null) => ({ symbol, name: symbol, date, close: 1, changePct, value: 1 });

describe("dashboard summaries", () => {
  it("ranks movers from the latest session only", () => {
    const m = movers([q("A", "2026-12-22", 3), q("B", "2026-12-22", -2), q("C", "2026-12-21", 9), q("D", "2026-12-22", 1), q("E", "2026-12-22", -5), q("F", "2026-12-22", 0)], 2);
    expect(m.date).toBe("2026-12-22");
    expect(m.up.map((x) => x.symbol)).toEqual(["A", "D"]);
    expect(m.down.map((x) => x.symbol)).toEqual(["E", "B"]);
    expect(m.traded).toBe(5);
  });
  it("gives the latest yield per tenor and its change", () => {
    const rows = [{ auctionDate: "2026-12-04", tenorDays: 364, yield: 15.4 }, { auctionDate: "2026-12-18", tenorDays: 364, yield: 15.12 }, { auctionDate: "2026-12-18", tenorDays: 91, yield: 11 }];
    expect(tenorTrend(rows, 364)).toEqual({ date: "2026-12-18", yield: 15.12, change: -0.28 });
    expect(tenorTrend(rows, 91)?.change).toBeNull();
    expect(tenorTrend(rows, 182)).toBeNull();
  });
  it("measures change over a window", () => {
    const r = changeOver([{ date: "2026-11-20", value: 27.6 }, { date: "2026-12-01", value: 27.8 }, { date: "2026-12-22", value: 27.31 }], 30);
    expect(r?.value).toBe(27.31);
    expect(r?.changePct).toBeCloseTo(-1.05, 2);
    expect(changeOver([{ date: "2026-12-22", value: 1 }], 30)?.changePct).toBeNull();
  });
});
