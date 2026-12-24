import { describe, expect, it, vi } from "vitest";
import { coverStats } from "@/lib/admin/cover-stats";
import {
  activity, campaignStats, dayOf, failureStats, inSlice, professionalStats, publicSummary, storyStats, type StoryRow,
} from "@/lib/admin/stats";
import { failureGenre, recordStoryFailure } from "@/lib/story/failures";

const story = (over: Partial<StoryRow> = {}): StoryRow => ({
  id: "s1", profile_id: "p1", genre: "Humor", language: "español", reading_level: "infantil",
  reading_time: 5, rating: null, is_favorite: false, created_at: "2026-12-20T10:00:00Z", ...over,
});

describe("estadísticas del panel", () => {
  it("usa el día de España, no el UTC", () => {
    expect(dayOf("2026-12-22T23:30:00Z")).toBe("2026-12-23");
    const late = story({ created_at: "2026-12-22T23:30:00Z" });
    expect(inSlice(late, { from: "2026-12-23", to: null, lang: null })).toBe(true);
    expect(inSlice(late, { from: null, to: "2026-12-22", lang: null })).toBe(false);
    expect(inSlice(late, { from: null, to: null, lang: "ruso" })).toBe(false);
  });

  it("rellena los días sin cuentos y pasa a semanas en períodos largos", () => {
    const rows = [story(), story({ created_at: "2026-12-22T10:00:00Z" })];
    expect(activity(rows, null, "2026-12-23").points.map((p) => p.count)).toEqual([1, 0, 1, 0]);
    const long = activity(rows, null, "2027-02-01");
    expect(long.unit).toBe("week");
    expect(long.points[0]).toEqual({ date: "2026-12-14", count: 1 });
    expect(long.points.reduce((a, p) => a + p.count, 0)).toBe(2);
    expect(activity([], null, "2026-12-23").points).toEqual([]);
  });

  it("resume cuentos, perfiles y valoraciones", () => {
    const s = storyStats([story({ rating: 4 }), story({ id: "s2", rating: 5, is_favorite: true })], null, "2026-12-23");
    expect(s).toMatchObject({ stories: 2, profiles: 1, avgRating: 4.5, ratedCount: 2, favoritesCount: 1 });
    expect(s.languages).toEqual([{ key: "español", count: 2, avgRating: 4.5 }]);
  });

  it("el resumen público solo lleva recuentos, sin los perfiles excluidos", () => {
    const rows = [
      story(), story({ created_at: "2026-12-22T23:30:00Z" }), story({ created_at: "2026-11-01T10:00:00Z" }),
      story({ profile_id: "pruebas" }),
    ];
    const s = publicSummary(rows, new Set(["pruebas"]), "2026-12-23");
    expect(Object.keys(s)).toEqual(["total", "days"]);
    expect(s.total).toBe(3);
    expect(s.days).toHaveLength(14);
    expect(s.days[0]).toEqual({ date: "2026-12-10", count: 0 });
    expect(s.days.filter((d) => d.count)).toEqual([
      { date: "2026-12-20", count: 1 }, { date: "2026-12-23", count: 1 },
    ]);
  });

  it("pone a cada paciente en un solo grupo", () => {
    const p = (generated: boolean, reviews: (string | null)[], archived: string | null = null) => ({
      story_generated: generated, archived_at: archived, patient_stories: [],
      patient_reviewers: reviews.map((reviewed_at) => ({ reviewed_at })),
    });
    expect(campaignStats([p(true, ["x", "x"], "x"), p(true, ["x", null]), p(true, []), p(false, ["x"])])).toEqual({
      total: 4, archived: 1, reviewed: 1, pendingReview: 1, noReviewer: 1, noStory: 1,
    });
  });

  it("solo cuenta valoraciones profesionales de los cuentos incluidos", () => {
    const ratings = [{ story_id: "s1", rating: 5 }, { story_id: "s1", rating: 4 }, { story_id: "pruebas", rating: 1 }];
    expect(professionalStats(ratings, [story()])).toEqual({
      avg: 4.5, count: 2, stories: 1, distribution: [1, 1, 0, 0, 0],
    });
  });

  it("separa rechazos, aprobados después y errores", () => {
    const f = (reason: "rejected" | "error", language: string, approved_at: string | null = null) => ({
      reason, language, genre: "Humor", approved_at, created_at: "2026-12-23T10:00:00Z",
    });
    const s = failureStats([f("rejected", "urdu", "x"), f("rejected", "urdu"), f("error", "ruso")]);
    expect(s).toMatchObject({ rejected: 2, approved: 1, errors: 1 });
    expect(s.byLanguage[0]).toEqual({ key: "urdu", rejected: 2, errors: 0 });
  });

  it("clasifica las portadas", () => {
    expect(coverStats([
      { cover_status: "ready", cover_prompt: "CALM: A beach." },
      { cover_status: "ready", cover_prompt: "A dragon." },
      { cover_status: "failed", cover_prompt: "NONE" },
      { cover_status: "failed", cover_prompt: null },
      {},
    ])).toEqual({ calm: 1, noScene: 1, otherFailed: 1 });
  });
});

describe("registro de cuentos fallidos", () => {
  const fakeDb = (excluded: boolean, insert = vi.fn(async () => ({ error: null as unknown }))) => ({
    insert,
    client: {
      from: (table: string) =>
        table === "profiles"
          ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { exclude_from_stats: excluded } }) }) }) }
          : { insert },
    } as never,
  });
  const failure = { reason: "rejected" as const, language: "urdu", genre: "La abuela Carmen", profileId: "p1" };

  it("no guarda el perfil ni el género escrito a mano", async () => {
    const db = fakeDb(false);
    await recordStoryFailure(db.client, failure);
    expect(db.insert).toHaveBeenCalledWith({ reason: "rejected", language: "urdu", genre: "Otro" });
    expect(failureGenre("Humor")).toBe("Humor");
  });

  it("no anota los perfiles excluidos", async () => {
    const db = fakeDb(true);
    await recordStoryFailure(db.client, failure);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("nunca lanza si la tabla no existe", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const db = fakeDb(false, vi.fn(async () => ({ error: { code: "42P01" } })));
    await expect(recordStoryFailure(db.client, failure)).resolves.toBeUndefined();
  });
});
