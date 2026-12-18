import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import {
  CreatePatientSchema,
  PatchPatientSchema,
  sortPatients,
  summarizePatient,
  cleanText,
  BED_MAX,
  NAME_MAX,
  MAX_REVIEWERS,
  RATING_COMMENT_MAX,
} from "@/lib/professionals/patients";
import { encryptLabel, decryptLabel } from "@/lib/auth/hash";

describe("cleanText", () => {
  it("trims and collapses whitespace and strips control chars", () => {
    expect(cleanText("  Lu\u0000cía   M. \n")).toBe("Lucía M.");
  });
});

describe("CreatePatientSchema", () => {
  it("accepts bed + first name + reviewers (also RTL text)", () => {
    const r = CreatePatientSchema.parse({
      bed: " 12B ",
      name: "ليلى",
      reviewers: ["Marta", " Joan "],
    });
    expect(r).toEqual({ bed: "12B", name: "ليلى", reviewers: ["Marta", "Joan"] });
  });
  it("rejects empty or too long values (no room for full names or notes)", () => {
    expect(CreatePatientSchema.safeParse({ bed: "", name: "Ana" }).success).toBe(false);
    expect(CreatePatientSchema.safeParse({ bed: "1", name: "   " }).success).toBe(false);
    expect(CreatePatientSchema.safeParse({ bed: "x".repeat(BED_MAX + 1), name: "Ana" }).success).toBe(false);
    expect(CreatePatientSchema.safeParse({ bed: "1", name: "x".repeat(NAME_MAX + 1) }).success).toBe(false);
    expect(
      CreatePatientSchema.safeParse({
        bed: "1",
        name: "Ana",
        reviewers: Array(MAX_REVIEWERS + 1).fill("R"),
      }).success
    ).toBe(false);
  });
  it("defaults reviewers to an empty list", () => {
    expect(CreatePatientSchema.parse({ bed: "3", name: "Ana" }).reviewers).toEqual([]);
  });
});

describe("PatchPatientSchema", () => {
  const uuid = crypto.randomUUID();
  it("accepts each known action", () => {
    for (const body of [
      { action: "update", bed: "2", name: "Ana" },
      { action: "set_generated", value: true },
      { action: "set_archived", value: false },
      { action: "add_reviewer", name: "Marta" },
      { action: "remove_reviewer", reviewerId: uuid },
      { action: "set_reviewed", reviewerId: uuid, value: true },
      { action: "link_story", storyId: uuid },
      { action: "unlink_story", storyId: uuid },
    ]) {
      expect(PatchPatientSchema.safeParse(body).success, body.action).toBe(true);
    }
  });
  it("rejects unknown actions and bad ids", () => {
    expect(PatchPatientSchema.safeParse({ action: "drop_table" }).success).toBe(false);
    expect(PatchPatientSchema.safeParse({ action: "link_story", storyId: "1 OR 1=1" }).success).toBe(false);
  });
});

describe("PatchPatientSchema rate_story", () => {
  const ids = { reviewerId: crypto.randomUUID(), storyId: crypto.randomUUID() };
  const rate = (extra: object) =>
    PatchPatientSchema.safeParse({ action: "rate_story", ...ids, ...extra }).success;

  it("accepts 5 stars without a comment", () => {
    expect(rate({ rating: 5 })).toBe(true);
  });
  it("requires a reason below 5 stars", () => {
    expect(rate({ rating: 4 })).toBe(false);
    expect(rate({ rating: 3, comment: "   " })).toBe(false);
    expect(rate({ rating: 3, comment: "Final muy brusco" })).toBe(true);
    expect(rate({ rating: 1, comment: "النهاية سريعة" })).toBe(true);
  });
  it("rejects out-of-range or non-integer ratings and long comments", () => {
    expect(rate({ rating: 0, comment: "x" })).toBe(false);
    expect(rate({ rating: 6 })).toBe(false);
    expect(rate({ rating: 4.5, comment: "x" })).toBe(false);
    expect(rate({ rating: 2, comment: "a".repeat(RATING_COMMENT_MAX + 1) })).toBe(false);
  });
});

describe("sortPatients", () => {
  it("sorts beds naturally", () => {
    const list = [
      { bed: "10", name: "B" },
      { bed: "2", name: "A" },
      { bed: "2", name: "Ä0" },
      { bed: "1B", name: "C" },
    ];
    expect(sortPatients(list).map((p) => p.bed)).toEqual(["1B", "2", "2", "10"]);
  });
});

describe("patient name encryption", () => {
  const original = process.env.LABEL_ENCRYPTION_KEY;
  beforeEach(() => {
    process.env.LABEL_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
  });
  afterEach(() => {
    process.env.LABEL_ENCRYPTION_KEY = original;
  });
  it("never stores the name in clear and round-trips (incl. Urdu)", () => {
    const enc = encryptLabel("عائشہ");
    expect(enc).not.toContain("عائشہ");
    expect(decryptLabel(enc)).toBe("عائشہ");
  });
});


describe("summarizePatient (vista de tabla, sin nombres)", () => {
  const rev = (reviewed: boolean, ratings: number[] = []) => ({
    id: crypto.randomUUID(),
    name: "Ana",
    reviewed,
    ratings: ratings.map((rating) => ({ storyId: "s", rating, comment: null })),
  });

  it("counts reviewers and averages ratings", () => {
    const s = summarizePatient({ storyGenerated: true, reviewers: [rev(true, [5]), rev(false, [4])] });
    expect(s).toMatchObject({ reviewersTotal: 2, reviewersDone: 1, reviewed: false, ratingAvg: 4.5, ratingCount: 2, done: false });
  });

  it("is done only when generated and every reviewer reviewed", () => {
    expect(summarizePatient({ storyGenerated: true, reviewers: [rev(true), rev(true)] }).done).toBe(true);
    expect(summarizePatient({ storyGenerated: false, reviewers: [rev(true)] }).done).toBe(false);
    expect(summarizePatient({ storyGenerated: true, reviewers: [] }).done).toBe(false);
  });

  it("rounds the average to one decimal and returns null without ratings", () => {
    expect(summarizePatient({ storyGenerated: true, reviewers: [rev(true, [5, 4, 4])] }).ratingAvg).toBe(4.3);
    expect(summarizePatient({ storyGenerated: true, reviewers: [rev(true)] }).ratingAvg).toBeNull();
  });

  it("never exposes reviewer names", () => {
    const s = summarizePatient({ storyGenerated: true, reviewers: [rev(true, [3])] });
    expect(JSON.stringify(s)).not.toContain("Ana");
  });
});
