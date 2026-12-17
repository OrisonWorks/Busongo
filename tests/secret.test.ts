import { expect, test } from "vitest";
import { authSecretKey, sessionIsCurrent } from "@/lib/secret";

test("authSecretKey refuses a missing or placeholder secret in production", () => {
  for (const AUTH_SECRET of [undefined, "", "dev-only-secret", "generate-with: openssl rand -hex 32"])
    expect(() => authSecretKey({ NODE_ENV: "production", AUTH_SECRET })).toThrow(/AUTH_SECRET/);
  expect(new TextDecoder().decode(authSecretKey({ NODE_ENV: "production", AUTH_SECRET: "a1b2c3" }))).toBe("a1b2c3");
});

test("authSecretKey keeps the development fallback outside production", () => {
  expect(new TextDecoder().decode(authSecretKey({ NODE_ENV: "development" }))).toBe("dev-only-secret");
  expect(new TextDecoder().decode(authSecretKey({ NODE_ENV: "test", AUTH_SECRET: "x" }))).toBe("x");
});

test("sessionIsCurrent rejects tokens from before a session reset", () => {
  expect(sessionIsCurrent(undefined, 0)).toBe(true); // tokens issued before this change stay valid
  expect(sessionIsCurrent(0, 0)).toBe(true);
  expect(sessionIsCurrent(0, 1)).toBe(false);
  expect(sessionIsCurrent(undefined, 1)).toBe(false);
  expect(sessionIsCurrent("1", 1)).toBe(false);
});
