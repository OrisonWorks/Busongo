import { describe, expect, it } from "vitest";
import { dateTick } from "@/components/charts/LineChartBox";

describe("chart date labels", () => {
  it("shortens ISO dates and leaves other labels alone", () => {
    expect(dateTick("2026-07-17")).toBe("17 Jul");
    expect(dateTick("2026-12-01", true)).toBe("Dec '26");
    expect(dateTick("364d")).toBe("364d");
    expect(dateTick(5)).toBe("5");
  });
});
