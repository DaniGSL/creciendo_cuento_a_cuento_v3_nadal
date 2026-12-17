/**
 * service.ts — Genera, guarda y lee la imagen de portada de un cuento.
 * Solo servidor (usa la service role de Supabase y la clave de Gemini).
 *
 * Flujo:
 *  1. Al crear el cuento se lanza en segundo plano (after()), sin hacer
 *     esperar a la familia.
 *  2. Al exportar el PDF, si aún no hay imagen, se intenta una vez más.
 *  3. Máximo 2 intentos por cuento. Si fallan, el PDF sale sin imagen.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { StoryCharacter } from "@/types/database";
import { createServerClient } from "@/lib/supabase/server";
import { composeImagePrompt, describeCoverScene } from "@/lib/cover/prompt";
import { generateImage, isCoverGenerationEnabled } from "@/lib/cover/gemini";

export const COVER_BUCKET = "story-covers";
export const MAX_COVER_ATTEMPTS = 2;
/** Una generación "pendiente" más antigua que esto se da por perdida. */
export const STALE_PENDING_MS = 3 * 60_000;

export type CoverStatus = "pending" | "ready" | "failed" | null;

export interface CoverRow {
  id: string;
  profile_id: string;
  title: string;
  content: string;
  characters: StoryCharacter[] | null;
  cover_path: string | null;
  cover_status: CoverStatus;
  cover_attempts: number | null;
  cover_updated_at: string | null;
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** ¿Se puede intentar generar ahora? (misma regla que claim_story_cover en SQL) */
export function canAttemptCover(row: Pick<CoverRow, "cover_status" | "cover_attempts" | "cover_updated_at">, now = Date.now()): boolean {
  if ((row.cover_attempts ?? 0) >= MAX_COVER_ATTEMPTS) return false;
  if (row.cover_status === null || row.cover_status === "failed") return true;
  if (row.cover_status === "pending") {
    const t = row.cover_updated_at ? Date.parse(row.cover_updated_at) : 0;
    return now - t > STALE_PENDING_MS;
  }
  return false;
}

/** ¿Hay una generación en curso (reciente)? */
export function isCoverPending(row: Pick<CoverRow, "cover_status" | "cover_updated_at">, now = Date.now()): boolean {
  if (row.cover_status !== "pending") return false;
  const t = row.cover_updated_at ? Date.parse(row.cover_updated_at) : 0;
  return now - t <= STALE_PENDING_MS;
}

async function setStatus(supabase: SupabaseClient, id: string, fields: Record<string, unknown>) {
  const { error } = await supabase
    .from("stories")
    .update({ ...fields, cover_updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) console.error("cover: no se pudo actualizar el estado", error);
}

async function upload(supabase: SupabaseClient, path: string, bytes: Uint8Array, mimeType: string) {
  const put = () => supabase.storage.from(COVER_BUCKET).upload(path, bytes, { contentType: mimeType, upsert: true });
  let { error } = await put();
  if (error && /bucket not found/i.test(error.message)) {
    // Por si la migración 009 no creó el bucket: se crea privado y se reintenta.
    await supabase.storage.createBucket(COVER_BUCKET, { public: false });
    ({ error } = await put());
  }
  if (error) throw error;
}

/**
 * Intenta generar la portada del cuento. Nunca lanza: devuelve true si la
 * imagen quedó lista. Reserva el intento de forma atómica en la base de
 * datos para no pagar dos imágenes si dos peticiones llegan a la vez.
 */
export async function generateStoryCover(storyId: string): Promise<boolean> {
  if (!isCoverGenerationEnabled()) return false;

  let supabase: SupabaseClient;
  try {
    supabase = createServerClient();
  } catch (e) {
    console.error("cover: sin Supabase", e);
    return false;
  }

  const { data: claimed, error: claimError } = await supabase.rpc("claim_story_cover", {
    p_story_id: storyId,
    p_max_attempts: MAX_COVER_ATTEMPTS,
  });
  if (claimError) {
    // Normalmente: falta aplicar la migración 009. No se genera nada.
    console.error("cover: claim_story_cover falló (¿migración 009 aplicada?)", claimError);
    return false;
  }
  if (!claimed) return false;

  try {
    const { data: story, error } = await supabase
      .from("stories")
      .select("id, profile_id, title, content, characters")
      .eq("id", storyId)
      .single();
    if (error || !story) throw error ?? new Error("cuento no encontrado");

    const scene = await describeCoverScene({
      title: story.title,
      content: story.content,
      characters: Array.isArray(story.characters) ? story.characters : [],
    });
    if (!scene) {
      // No se puede ilustrar de forma segura: no se reintenta.
      await setStatus(supabase, storyId, { cover_status: "failed", cover_attempts: MAX_COVER_ATTEMPTS });
      return false;
    }

    const prompt = composeImagePrompt(scene);
    const image = await generateImage(prompt);
    const path = `${story.profile_id}/${story.id}.${EXT[image.mimeType] ?? "png"}`;
    await upload(supabase, path, image.bytes, image.mimeType);
    await setStatus(supabase, storyId, { cover_status: "ready", cover_path: path, cover_prompt: scene });
    return true;
  } catch (e) {
    console.error(`cover: falló la generación del cuento ${storyId}:`, e);
    const retriable = !(e && typeof e === "object" && "retriable" in e && (e as { retriable: boolean }).retriable === false);
    await setStatus(
      supabase,
      storyId,
      retriable ? { cover_status: "failed" } : { cover_status: "failed", cover_attempts: MAX_COVER_ATTEMPTS }
    );
    return false;
  }
}

/** Descarga la imagen guardada. Devuelve null si no existe o falla. */
export async function downloadCover(path: string): Promise<{ bytes: ArrayBuffer; mimeType: string } | null> {
  try {
    const supabase = createServerClient();
    const { data, error } = await supabase.storage.from(COVER_BUCKET).download(path);
    if (error || !data) return null;
    return { bytes: await data.arrayBuffer(), mimeType: data.type || "image/png" };
  } catch {
    return null;
  }
}

/** Borra la imagen (al borrar el cuento). Nunca lanza. */
export async function deleteCover(path: string | null | undefined): Promise<void> {
  if (!path) return;
  try {
    await createServerClient().storage.from(COVER_BUCKET).remove([path]);
  } catch (e) {
    console.error("cover: no se pudo borrar la imagen", e);
  }
}
