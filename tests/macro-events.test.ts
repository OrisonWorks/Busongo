import { describe, expect, it } from "vitest";
import { eventMarkers, eventWindow, MACRO_EVENTS, macroEvents } from "@/lib/macro-events";

describe("macro events", () => {
  it("are well formed and sourced", () => {
    for (const e of MACRO_EVENTS) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.source).toMatch(/^https:\/\//);
    }
    expect(macroEvents()[0].date >= macroEvents().at(-1)!.date).toBe(true);
    expect(macroEvents(["imf-disbursement"]).every((e) => e.kind === "imf-disbursement")).toBe(true);
  });

  it("snaps markers to the next chart date and merges same-day events", () => {
    const m = eventMarkers(["2026-12-12", "2026-12-15", "2026-12-16"], MACRO_EVENTS);
    expect(m).toEqual([{ x: "2026-12-15", label: "IMF board + IMF $" }]);
    expect(eventMarkers([], MACRO_EVENTS)).toEqual([]);
  });

  it("measures a before/after window only once both sides exist", () => {
    const rows = [
      { date: "2026-12-08", value: 25 },
      { date: "2026-12-10", value: 26 },
      { date: "2026-12-18", value: 24.7 },
      { date: "2026-12-20", value: 24 },
    ];
    const w = eventWindow(rows, "2026-12-14", 5)!;
    expect(w.before).toBe(25);
    expect(w.after).toBe(24.7);
    expect(w.changePct).toBeCloseTo(-1.2, 5);
    expect(eventWindow(rows.slice(0, 2), "2026-12-14", 5)).toBeNull();
  });
});
