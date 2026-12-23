import type { SupabaseClient } from "@supabase/supabase-js";
import type { Story } from "@/types/database";
import { summarizeStory } from "@/lib/claude/reviewer";
import { countWords, wordCountToReadingTime } from "@/lib/utils/reading-level";

/**
 * Guardado de cuentos ya aprobados, por el revisor o con la clave clínica.
 * Estas funciones NO revisan nada: quien las llama responde de ello.
 */

export type NewStory = Pick<
  Story,
  | "profile_id"
  | "title"
  | "content"
  | "genre"
  | "language"
  | "reading_level"
  | "characters"
  | "saga_id"
  | "chapter_number"
>;

const readingTime = (level: Story["reading_level"], content: string) =>
  Math.max(wordCountToReadingTime(level, countWords(content)), 1);

/**
 * Crea un cuento. `firstChapterId` es el cuento suelto que pasa a ser el
 * capítulo 1 cuando este inicia una saga.
 */
export async function insertStory(
  supabase: SupabaseClient,
  story: NewStory,
  { id, firstChapterId }: { id?: string; firstChapterId?: string | null } = {}
) {
  // Resumen para sagas/biblioteca (no bloqueante si falla)
  const summary = await summarizeStory(story);
  const { data, error } = await supabase
    .from("stories")
    .insert({
      ...(id ? { id } : {}),
      ...story,
      reading_time: readingTime(story.reading_level, story.content),
      summary,
    })
    .select()
    .single();

  if (!error && data && story.saga_id && firstChapterId) {
    await supabase
      .from("stories")
      .update({ saga_id: story.saga_id, chapter_number: 1 })
      .eq("id", firstChapterId)
      .eq("profile_id", story.profile_id);
  }
  return { data: data as Story | null, error };
}

/** Cambia el título y el texto de un cuento. Lanza si no se puede guardar. */
export async function updateStoryText(
  supabase: SupabaseClient,
  story: Story,
  { title, content }: { title: string; content: string }
): Promise<Story> {
  const summary =
    content !== story.content
      ? (await summarizeStory({ title, content, language: story.language })) ?? story.summary
      : story.summary;

  const { data, error } = await supabase
    .from("stories")
    .update({
      title,
      content,
      summary,
      reading_time: readingTime(story.reading_level, content),
    })
    .eq("id", story.id)
    .eq("profile_id", story.profile_id)
    .select()
    .single();
  if (error || !data) throw error ?? new Error("Update returned no row");
  return data as Story;
}
