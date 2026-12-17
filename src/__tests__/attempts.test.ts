import { describe, it, expect } from "vitest";
import {
  ADMIN_LOGIN_POLICY,
  FAMILY_LOGIN_POLICY,
  ipKey,
  lockedBody,
  nextFailedState,
  remainingLockMs,
  tooManyAttemptsMessage,
  type AttemptPolicy,
  type AttemptRow,
} from "@/lib/auth/attempts";

const now = Date.parse("2026-12-17T12:00:00Z");

function failuresUntilLock(policy: AttemptPolicy): number {
  let row: AttemptRow | undefined;
  for (let i = 1; i <= 100; i++) {
    row = nextFailedState("k", row, now + i, policy);
    if (remainingLockMs(row, now + i) > 0) return i;
  }
  return Infinity;
}

describe("login policies", () => {
  it("locks family login after 20 failures and admin login after 5", () => {
    expect(failuresUntilLock(FAMILY_LOGIN_POLICY)).toBe(20);
    expect(failuresUntilLock(ADMIN_LOGIN_POLICY)).toBe(5);
  });
});

describe("ipKey", () => {
  it("hashes the IP and keeps the prefix apart per access type", () => {
    const a = ipKey("login-ip", "203.0.113.7");
    const b = ipKey("admin-ip", "203.0.113.7");
    expect(a).toMatch(/^login-ip:[0-9a-f]{64}$/);
    expect(b).toMatch(/^admin-ip:[0-9a-f]{64}$/);
    expect(a).not.toContain("203.0.113.7");
  });
  it("returns null without IP", () => {
    expect(ipKey("login-ip", null)).toBeNull();
  });
});

describe("lockedBody", () => {
  it("returns 429 with the minutes left and a readable message", () => {
    const { body, init } = lockedBody(90_000, tooManyAttemptsMessage);
    expect(init.status).toBe(429);
    expect(body.minutes).toBe(2);
    expect(body.error).toContain("2 minutos");
    expect(lockedBody(30_000).body.error).toBe("locked");
  });
});
