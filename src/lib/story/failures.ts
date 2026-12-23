import type { SupabaseClient } from "@supabase/supabase-js";
import type { StoryGenre } from "@/types/database";

/** "rejected": lo rechazó el revisor. "error": falló algo por el camino. */
export type FailureReason = "rejected" | "error";

const GENRES: readonly StoryGenre[] = [
  "Aventura", "Fantasía", "Cuento de hadas", "Fábula", "Misterio",
  "Leyenda", "Ciencia ficción", "Humor", "Cuento de Cuna",
];

/** El género "Otro" lo escribe la familia: su texto no se guarda aquí. */
export function failureGenre(genre: string): StoryGenre {
  return GENRES.find((g) => g === genre) ?? "Otro";
}

/**
 * Anota un intento que no acabó en cuento, solo para contarlo en el panel.
 * No guarda ni el texto ni quién lo pidió. Nunca lanza: si falla, la familia
 * no debe notarlo.
 */
export async function recordStoryFailure(
  supabase: SupabaseClient,
  failure: {
    /** Id del permiso clínico, para poder marcarlo si luego se aprueba. */
    id?: string;
    reason: FailureReason;
    language: string;
    genre: string;
    profileId: string;
  }
): Promise<void> {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("exclude_from_stats")
      .eq("id", failure.profileId)
      .maybeSingle();
    if (profile?.exclude_from_stats) return;

    const { error } = await supabase.from("story_failures").insert({
      ...(failure.id ? { id: failure.id } : {}),
      reason: failure.reason,
      language: failure.language,
      genre: failureGenre(failure.genre),
    });
    if (error) throw error;
  } catch (e) {
    console.error("story_failures: no se pudo anotar", (e as { code?: string })?.code ?? "");
  }
}

/** El cuento rechazado se guardó después con la clave clínica. Nunca lanza. */
export async function markFailureApproved(supabase: SupabaseClient, id: string): Promise<void> {
  try {
    const { error } = await supabase
      .from("story_failures")
      .update({ approved_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw error;
  } catch (e) {
    console.error("story_failures: no se pudo marcar", (e as { code?: string })?.code ?? "");
  }
}
