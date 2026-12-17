/** Placeholder values that must never sign real sessions (the .env.example hint and the old development fallback). */
const PLACEHOLDER = /generate-with|dev-only-secret/i;

/**
 * Key for signing session and NEAR sign-in tokens. In production a missing or placeholder AUTH_SECRET is a hard error:
 * falling back to a public string would let anyone forge a session for any user, admins included.
 */
export function authSecretKey(env: Record<string, string | undefined> = process.env): Uint8Array {
  const s = env.AUTH_SECRET;
  if (!s || PLACEHOLDER.test(s)) {
    if (env.NODE_ENV === "production") throw new Error("AUTH_SECRET is missing or still a placeholder. Set it to a random value, e.g. `openssl rand -hex 32`.");
    return new TextEncoder().encode(s || "dev-only-secret");
  }
  return new TextEncoder().encode(s);
}

/** Tokens issued before session versions existed carry no `v` and count as version 0. */
export function sessionIsCurrent(tokenVersion: unknown, userVersion: number) {
  return (typeof tokenVersion === "number" ? tokenVersion : 0) === userVersion;
}
