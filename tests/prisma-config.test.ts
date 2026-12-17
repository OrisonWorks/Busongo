import { describe, expect, it } from "vitest";
import { migrationUrl } from "../prisma.config";

const pooled = "postgresql://u:p@ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require";

describe("migrationUrl", () => {
  it("prefers DIRECT_URL, then DATABASE_URL_UNPOOLED", () => {
    expect(migrationUrl({ DATABASE_URL: pooled, DIRECT_URL: "postgresql://d", DATABASE_URL_UNPOOLED: "postgresql://x" })).toBe("postgresql://d");
    expect(migrationUrl({ DATABASE_URL: pooled, DATABASE_URL_UNPOOLED: "postgresql://x" })).toBe("postgresql://x");
  });

  it("turns a Neon pooled URL into the direct one", () => {
    expect(migrationUrl({ DATABASE_URL: pooled })).toBe(
      "postgresql://u:p@ep-cool-name-123456.eu-central-1.aws.neon.tech/neondb?sslmode=require",
    );
  });

  it("leaves other URLs alone", () => {
    for (const url of ["postgresql://busongo:busongo@localhost:5432/busongo", "postgresql://u:p@db-pooler.example.com/x", ""]) {
      expect(migrationUrl({ DATABASE_URL: url })).toBe(url);
    }
    expect(migrationUrl({})).toBe("");
  });

  it("ignores empty overrides (unset GitHub secrets)", () => {
    expect(migrationUrl({ DATABASE_URL: pooled, DIRECT_URL: "", DATABASE_URL_UNPOOLED: "" })).not.toContain("-pooler.");
  });
});
