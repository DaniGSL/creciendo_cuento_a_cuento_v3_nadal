import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  checkEditPassword,
  attemptKeys,
  MAX_FAILED_ATTEMPTS,
  ATTEMPT_WINDOW_MS,
  LOCKOUT_MS,
  EDITOR_ATTEMPT_POLICY as P,
} from "@/lib/auth/editor";
import { nextFailedState, remainingLockMs, type AttemptRow } from "@/lib/auth/attempts";
import { signEditorToken, verifyEditorToken } from "@/lib/auth/jwt";

const PROFILE = "11111111-1111-1111-1111-111111111111";

describe("checkEditPassword", () => {
  const original = process.env.PROFESSIONAL_EDIT_PASSWORD;
  beforeEach(() => {
    process.env.PROFESSIONAL_EDIT_PASSWORD = "Árbol-de-Navidad 2026";
  });
  afterEach(() => {
    process.env.PROFESSIONAL_EDIT_PASSWORD = original;
  });

  it("accepts the exact password", () => {
    expect(checkEditPassword("Árbol-de-Navidad 2026")).toBe(true);
  });
  it("rejects wrong, partial or differently-cased passwords", () => {
    expect(checkEditPassword("árbol-de-navidad 2026")).toBe(false);
    expect(checkEditPassword("Árbol")).toBe(false);
    expect(checkEditPassword("")).toBe(false);
  });
  it("rejects everything when the env var is missing", () => {
    delete process.env.PROFESSIONAL_EDIT_PASSWORD;
    expect(checkEditPassword("")).toBe(false);
    expect(checkEditPassword("anything")).toBe(false);
  });
});

describe("attemptKeys", () => {
  it("never stores the raw IP", () => {
    const keys = attemptKeys(PROFILE, "203.0.113.7");
    expect(keys[0]).toBe(`profile:${PROFILE}`);
    expect(keys[1]).toMatch(/^ip:[0-9a-f]{64}$/);
    expect(keys.join()).not.toContain("203.0.113.7");
  });
  it("uses only the profile key without IP", () => {
    expect(attemptKeys(PROFILE, null)).toEqual([`profile:${PROFILE}`]);
  });
});

describe("nextFailedState / remainingLockMs", () => {
  const now = Date.parse("2026-12-17T12:00:00Z");

  it("locks after MAX_FAILED_ATTEMPTS failures within the window", () => {
    let row: AttemptRow | undefined;
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i++) {
      row = nextFailedState("k", row, now + i * 1000, P);
      expect(remainingLockMs(row, now + i * 1000)).toBe(0);
    }
    row = nextFailedState("k", row, now + 10_000, P);
    expect(remainingLockMs(row, now + 10_000)).toBe(LOCKOUT_MS);
    expect(remainingLockMs(row, now + 10_000 + LOCKOUT_MS)).toBe(0);
  });

  it("restarts the count when the window has expired", () => {
    let row: AttemptRow | undefined;
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i++) row = nextFailedState("k", row, now, P);
    row = nextFailedState("k", row, now + ATTEMPT_WINDOW_MS + 1, P);
    expect(row.failed_count).toBe(1);
    expect(remainingLockMs(row, now + ATTEMPT_WINDOW_MS + 1)).toBe(0);
  });
});

describe("editor token", () => {
  it("is only valid for the profile it was issued to", async () => {
    const token = await signEditorToken(PROFILE);
    expect(await verifyEditorToken(token, PROFILE)).toBe(true);
    expect(await verifyEditorToken(token, "22222222-2222-2222-2222-222222222222")).toBe(false);
  });
  it("rejects garbage tokens", async () => {
    expect(await verifyEditorToken("not-a-token", PROFILE)).toBe(false);
  });
});
