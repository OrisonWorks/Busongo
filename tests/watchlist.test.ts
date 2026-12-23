import { describe, expect, it } from "vitest";
import { alertLevel, changePct, distanceToAlert, gettingStarted, nearestAlert, rangePosition, sparkPath } from "@/lib/watchlist";

describe("watchlist helpers", () => {
  it("draws a sparkline across the box", () => {
    expect(sparkPath([1, 2, 3], 100, 20, 0)).toBe("M0.0,20.0 L50.0,10.0 L100.0,0.0");
    expect(sparkPath([5])).toBe("");
    expect(sparkPath([2, 2], 10, 10, 0)).toBe("M0.0,10.0 L10.0,10.0");
  });
  it("places a price in its range", () => {
    expect(rangePosition(15, 10, 20)).toBe(50);
    expect(rangePosition(25, 10, 20)).toBe(100);
    expect(rangePosition(5, 5, 5)).toBe(50);
    expect(rangePosition(null, 1, 2)).toBeNull();
  });
  it("measures change and alert distance", () => {
    expect(changePct([10, 12, 11])).toBeCloseTo(10);
    expect(distanceToAlert(40, { metric: "close", operator: "gt", threshold: 42 })).toBeCloseTo(5);
    expect(distanceToAlert(40, { metric: "close", operator: "lt", threshold: 38 })).toBeCloseTo(5);
    expect(distanceToAlert(40, { metric: "close", operator: "lt", threshold: 41 })).toBeCloseTo(-2.5);
    expect(distanceToAlert(40, { metric: "volume", operator: "gt", threshold: 1 })).toBeNull();
    const n = nearestAlert(40, [{ id: "a", metric: "close", operator: "gt", threshold: 44 }, { id: "b", metric: "close", operator: "lt", threshold: 39 }]);
    expect(n?.alert.id).toBe("b");
    expect(n?.distance).toBeCloseTo(2.5);
  });
  it("rounds alert levels to sensible ticks", () => {
    expect(alertLevel(39.11, 5)).toBe(41.1);
    expect(alertLevel(69.76, -5)).toBe(66.3);
    expect(alertLevel(250, 5)).toBe(262.5);
    expect(alertLevel(2.21, 5)).toBe(2.32);
  });
  it("tracks the getting-started steps", () => {
    const s = gettingStarted({ watched: 3, alerts: 0, backtests: 2, aiMessages: 0 });
    expect(s.filter((x) => x.done).map((x) => x.id)).toEqual(["watch", "backtest"]);
  });
});

import { alertMessage } from "@/lib/alerts";
describe("alert notifications", () => {
  it("reads in plain words", () => {
    expect(alertMessage("ZSUG", "close", "gt", 41.1, 41.2, "2026-12-22")).toBe("ZSUG closed at K41.2 on 2026-12-22, above your level of K41.1.");
    expect(alertMessage("CEC", "changePct", "lt", -5, -6.123, "2026-12-22")).toBe("CEC moved -6.12% on 2026-12-22, below your level of -5.00%.");
  });
});
