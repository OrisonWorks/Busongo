import { describe, expect, it } from "vitest";
import { alertEmail, canEmail, checkUnsubToken, digestDue, digestEmail, unsubToken, unsubUrl } from "@/lib/email";

const S = "test-secret";
describe("email", () => {
  it("signs unsubscribe links per user and kind", () => {
    const t = unsubToken(S, "u1", "digest");
    expect(checkUnsubToken(S, "u1", "digest", t)).toBe(true);
    expect(checkUnsubToken(S, "u2", "digest", t)).toBe(false);
    expect(checkUnsubToken(S, "u1", "alerts", t)).toBe(false);
    expect(checkUnsubToken("other", "u1", "digest", t)).toBe(false);
    expect(checkUnsubToken(S, "u1", "digest", "short")).toBe(false);
    expect(unsubUrl("https://x.zm", S, "u1", "alerts")).toMatch(/^https:\/\/x\.zm\/api\/email\/unsubscribe\?u=u1&k=alerts&t=[\w-]{32}$/);
  });
  it("only emails confirmed, real addresses", () => {
    expect(canEmail({ email: "a@b.zm", emailVerified: new Date() }, "wallet.busongo")).toBe(true);
    expect(canEmail({ email: "a@b.zm", emailVerified: null }, "wallet.busongo")).toBe(false);
    expect(canEmail({ email: "x@wallet.busongo", emailVerified: new Date() }, "wallet.busongo")).toBe(false);
  });
  it("sends the digest once on Fridays", () => {
    const fri = new Date("2027-01-01T15:30:00Z");
    expect(digestDue(fri, null)).toBe(true);
    expect(digestDue(fri, new Date("2026-12-25T15:30:00Z"))).toBe(true);
    expect(digestDue(fri, new Date("2027-01-01T15:31:00Z"))).toBe(false);
    expect(digestDue(new Date("2026-12-31T15:30:00Z"), null)).toBe(false);
  });
  it("builds an alert email and escapes text", () => {
    const e = alertEmail({ brand: "Busongo", site: "https://x.zm", symbol: "ZSUG", message: "ZSUG closed at K41.2 on 2026-12-22, above your level of K41.1.", unsub: "https://x.zm/u" });
    expect(e.subject).toBe("ZSUG alert: ZSUG closed at K41.2 on 2026-12-22");
    expect(e.html).toContain("https://x.zm/stocks/ZSUG");
    expect(e.html).toContain("Stop these emails");
    expect(alertEmail({ brand: "B", site: "s", symbol: "A<b>", message: "<script>", unsub: "u" }).html).not.toContain("<script>");
  });
  it("builds a digest led by the best mover", () => {
    const e = digestEmail({ name: "Tumelo Banda", weekOf: "1 Jan 2027", watch: [{ symbol: "ZSUG", name: "Zambia Sugar", close: 39.11, weekPct: 1.2 }, { symbol: "ZNCO", name: "Zanaco", close: 5.3, weekPct: 3.4 }, { symbol: "AECI", name: "AECI", close: 2.2, weekPct: null }], fired: [{ title: "t", body: "ZSUG closed at K41.2" }], lasi: { value: 21488.49, weekPct: -0.4 }, usdzmw: { value: 27.37, weekPct: -0.5 }, tbill364: 15.12 }, { brand: "Busongo", site: "https://x.zm", unsub: "https://x.zm/u" });
    expect(e.subject).toBe("Your Busongo week: ZNCO +3.4%");
    expect(e.html).toContain("Hi Tumelo.");
    expect(e.html).toContain("Alerts reached");
    expect(e.html).toContain("no trades");
    expect(e.html).toContain("15.12%");
  });
});
