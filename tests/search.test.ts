import { describe, expect, it } from "vitest";
import { score, search, type SearchItem } from "@/lib/search";

const items: SearchItem[] = [
  { kind: "stock", label: "ZSUG", sub: "Zambia Sugar Plc · Consumer Staples", href: "/stocks/ZSUG" },
  { kind: "stock", label: "ZNCO", sub: "Zambia National Commercial Bank · Financials", href: "/stocks/ZNCO", keywords: "zanaco bank" },
  { kind: "stock", label: "CEC", sub: "Copperbelt Energy Corporation · Utilities", href: "/stocks/CEC" },
  { kind: "page", label: "Yield Curve", sub: "GRZ bond and T-bill yields by tenor", href: "/fixed-income/yield-curve" },
  { kind: "page", label: "Scanner", sub: "Scan LuSE with no-code technical rules", href: "/scanner" },
];

describe("search", () => {
  it("puts an exact ticker first", () => {
    expect(search("zsug", items)[0].href).toBe("/stocks/ZSUG");
    expect(search("CEC", items)[0].label).toBe("CEC");
  });
  it("matches company names, sectors and keywords by word start", () => {
    expect(search("sugar", items).map((i) => i.label)).toEqual(["ZSUG"]);
    expect(search("zambia", items).map((i) => i.label)).toEqual(["ZNCO", "ZSUG"]);
    expect(search("zanaco", items)[0].label).toBe("ZNCO");
    expect(search("energy", items)[0].label).toBe("CEC");
  });
  it("finds pages and needs every word to match", () => {
    expect(search("yield", items)[0].href).toBe("/fixed-income/yield-curve");
    expect(search("t-bill", items)[0].label).toBe("Yield Curve");
    expect(search("sugar bank", items)).toEqual([]);
  });
  it("ignores empty queries and odd characters", () => {
    expect(score("   ", items[0])).toBe(0);
    expect(search("(zsug)", items)[0].label).toBe("ZSUG");
  });
});
