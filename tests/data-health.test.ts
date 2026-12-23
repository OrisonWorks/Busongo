import { describe, expect, it } from "vitest";
import { dataHealth, lastRuns } from "@/lib/data-health";

describe("data health", () => {
  it("flags stale and missing sources", () => {
    const rows = dataHealth({ luse: "2026-12-21", usdzmw: "2026-12-22", tbills: "2026-11-20", p2p: null, crypto: "2026-12-23T05:00:00Z", brief: "2026-12-23" }, "2026-12-23", "2026-12-22");
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(by.luse.status).toBe("stale");
    expect(by.usdzmw).toMatchObject({ status: "ok", ageDays: 1 });
    expect(by.tbills).toMatchObject({ status: "stale", ageDays: 33 });
    expect(by.p2p.status).toBe("missing");
    expect(by.crypto).toMatchObject({ status: "ok", last: "2026-12-23", ageDays: 0 });
    expect(by.bonds.status).toBe("missing");
  });

  it("LuSE is ok once the expected session is in", () => {
    expect(dataHealth({ luse: "2026-12-22" }, "2026-12-27", "2026-12-22")[0].status).toBe("ok");
  });

  it("keeps the newest run per source", () => {
    const m = lastRuns([
      { source: "boz", status: "ok", startedAt: new Date("2026-12-20") },
      { source: "boz", status: "error", startedAt: new Date("2026-12-22") },
      { source: "p2p", status: "ok", startedAt: new Date("2026-12-21") },
    ]);
    expect(m.get("boz")?.status).toBe("error");
    expect(m.get("p2p")?.status).toBe("ok");
  });
});
