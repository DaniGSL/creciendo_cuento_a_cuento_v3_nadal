import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { coverStats } from "@/lib/admin/cover-stats";
import {
  campaignStats,
  dayOf,
  failureStats,
  inSlice,
  professionalStats,
  storyStats,
  type DashboardStats,
  type FailureRow,
  type PatientRow,
  type StoryRow,
} from "@/lib/admin/stats";
import { createServerClient } from "@/lib/supabase/server";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = 1000; // Supabase no devuelve más filas por consulta

type Page = PromiseLike<{ data: unknown; error: unknown }>;

/** Lee todas las filas, por páginas. `query` debe ordenar por una columna única. */
async function fetchAll<T>(query: (from: number, to: number) => Page): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await query(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/** Un bloque que falla se muestra como no disponible, sin tumbar el panel. */
async function optional<T>(name: string, load: Promise<T>): Promise<T | null> {
  try {
    return await load;
  } catch (e) {
    const err = e as { code?: string; message?: string } | null;
    console.error(`GET /api/admin/stats ${name} error:`, err?.code ?? "", err?.message ?? "");
    return null;
  }
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();

    const { searchParams } = request.nextUrl;
    const date = (name: string) => {
      const value = searchParams.get(name);
      return value && ISO_DATE_RE.test(value) ? value : null;
    };
    let from = date("dateFrom");
    let to = date("dateTo");
    if (from && to && from > to) [from, to] = [to, from];
    const slice = { from, to, lang: searchParams.get("lang") || null };

    const supabase = createServerClient();
    const [codes, profiles, allStories, patients, ratings, failures] = await Promise.all([
      fetchAll<{ is_active: boolean }>((a, b) =>
        supabase.from("access_codes").select("is_active").order("code").range(a, b)
      ),
      // "*": la columna exclude_from_stats no existe hasta aplicar la migración 013
      fetchAll<{ id: string; exclude_from_stats?: boolean }>((a, b) =>
        supabase.from("profiles").select("*").order("id").range(a, b)
      ),
      fetchAll<StoryRow>((a, b) =>
        supabase
          .from("stories")
          .select(
            "id, profile_id, genre, language, reading_level, reading_time, rating, is_favorite, created_at, cover_status, cover_prompt"
          )
          .order("id")
          .range(a, b)
      ),
      optional("patients", fetchAll<PatientRow>((a, b) =>
        supabase
          .from("patients")
          .select("story_generated, archived_at, patient_reviewers(reviewed_at), patient_stories(story_id)")
          .order("id")
          .range(a, b)
      )),
      optional("ratings", fetchAll<{ story_id: string; rating: number }>((a, b) =>
        supabase.from("professional_story_ratings").select("story_id, rating").order("id").range(a, b)
      )),
      optional("failures", fetchAll<FailureRow>((a, b) =>
        supabase
          .from("story_failures")
          .select("reason, language, genre, approved_at, created_at")
          .order("id")
          .range(a, b)
      )),
    ]);

    const excluded = new Set(profiles.filter((p) => p.exclude_from_stats).map((p) => p.id));
    const stories = allStories.filter((s) => !excluded.has(s.profile_id) && inSlice(s, slice));

    const stats: DashboardStats = {
      codes: { total: codes.length, active: codes.filter((c) => c.is_active).length },
      excludedProfiles: excluded.size,
      ...storyStats(stories, to, dayOf(new Date())),
      covers: coverStats(stories),
      campaign: patients && campaignStats(patients),
      professionals: ratings && professionalStats(ratings, stories),
      failures: failures && failureStats(failures.filter((f) => inSlice(f, slice))),
    };
    return NextResponse.json(stats, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof Response) return e;
    console.error("GET /api/admin/stats error:", e);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
