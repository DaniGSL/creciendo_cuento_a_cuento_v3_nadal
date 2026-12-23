/**
 * service.ts — Genera, guarda y lee la imagen de portada de un cuento.
 * Solo servidor (usa la service role de Supabase y la clave de Gemini).
 *
 * Flujo:
 *  1. Al crear el cuento se lanza en segundo plano (after()), sin hacer
 *     esperar a la familia.
 *  2. Al exportar el PDF, si aún no hay imagen, se intenta una vez más.
 *  3. Máximo 2 intentos por cuento. Si fallan, el PDF sale sin imagen.
 *  4. Desde el panel de edición (profesionales) se puede rehacer la imagen
 *     con una petición breve, hasta MAX_COVER_REGENERATIONS veces más.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { StoryCharacter } from "@/types/database";
import { createServerClient } from "@/lib/supabase/server";
import { CALM_PREFIX, CALM_REQUEST, composeImagePrompt, describeCoverScene } from "@/lib/cover/prompt";
import { generateImage, isCoverGenerationEnabled } from "@/lib/cover/gemini";
import {
  MAX_COVER_ATTEMPTS,
  MAX_COVER_REGENERATIONS,
  MAX_COVER_REQUEST_LENGTH,
  MAX_COVER_TOTAL,
  coverRegenerationsLeft,
} from "@/lib/cover/limits";

export const COVER_BUCKET = "story-covers";
export { MAX_COVER_ATTEMPTS, MAX_COVER_REGENERATIONS, MAX_COVER_TOTAL, MAX_COVER_REQUEST_LENGTH, coverRegenerationsLeft };
/** Valor de cover_prompt cuando Claude no ha dado ninguna escena (recuento de /admin). */
export const NO_SCENE = "NONE";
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
  const { error } = await supabase.storage
    .from(COVER_BUCKET)
    .upload(path, bytes, { contentType: mimeType, upsert: true });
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
    console.error("cover: claim_story_cover falló", claimError);
    return false;
  }
  if (!claimed) return false;

  try {
    const outcome = await produceCover(supabase, storyId, { retryCalm: true });
    if (outcome === "unsafe") {
      // Ni siquiera el paisaje: sin portada y sin más intentos. Se cuenta en /admin.
      await setStatus(supabase, storyId, {
        cover_status: "failed",
        cover_attempts: MAX_COVER_ATTEMPTS,
        cover_prompt: NO_SCENE,
      });
      return false;
    }
    await setStatus(supabase, storyId, { cover_status: "ready", cover_path: outcome.path, cover_prompt: outcome.scene });
    return true;
  } catch (e) {
    console.error(`cover: falló la generación del cuento ${storyId}:`, e);
    await setStatus(
      supabase,
      storyId,
      isRetriable(e) ? { cover_status: "failed" } : { cover_status: "failed", cover_attempts: MAX_COVER_ATTEMPTS }
    );
    return false;
  }
}

function isRetriable(e: unknown): boolean {
  return !(e && typeof e === "object" && "retriable" in e && (e as { retriable: boolean }).retriable === false);
}

/**
 * Escena (Haiku) → imagen (Gemini) → bucket. Devuelve la ruta guardada, o
 * "unsafe" si Claude no da una escena. Con retryCalm se le pide una segunda
 * vez, solo el paisaje del cuento. La escena devuelta (cover_prompt) lleva
 * delante CALM_PREFIX si es un paisaje tranquilo; a Google va sin esa marca.
 * Lanza si falla la generación o la subida. Cada imagen va a una ruta nueva
 * para que el navegador nunca muestre la anterior desde caché.
 */
async function produceCover(
  supabase: SupabaseClient,
  storyId: string,
  { request, retryCalm }: { request?: string; retryCalm?: boolean }
): Promise<{ path: string; scene: string } | "unsafe"> {
  const { data: story, error } = await supabase
    .from("stories")
    .select("id, profile_id, title, content, characters")
    .eq("id", storyId)
    .single();
  if (error || !story) throw error ?? new Error("cuento no encontrado");

  const input = {
    title: story.title,
    content: story.content,
    characters: Array.isArray(story.characters) ? story.characters : [],
  };
  let described = await describeCoverScene({ ...input, request });
  if (!described && retryCalm) {
    const calm = await describeCoverScene({ ...input, request: CALM_REQUEST });
    described = calm && { ...calm, calm: true };
  }
  if (!described) return "unsafe";

  const image = await generateImage(composeImagePrompt(described.scene));
  const path = `${story.profile_id}/${story.id}-${Date.now()}.${EXT[image.mimeType] ?? "png"}`;
  await upload(supabase, path, image.bytes, image.mimeType);
  return { path, scene: described.calm ? `${CALM_PREFIX} ${described.scene}` : described.scene };
}

/** Limpia la petición del profesional: una línea, sin caracteres de control, acotada. */
export function normalizeCoverRequest(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const clean = [...raw.replace(/\p{Cc}+/gu, " ").replace(/\s+/g, " ").trim()]
    .slice(0, MAX_COVER_REQUEST_LENGTH)
    .join("")
    .trim();
  return clean || undefined;
}

export type RegenerateResult =
  | { ok: true; remaining: number }
  | { ok: false; reason: "disabled" | "not_found" | "busy" | "limit" | "unsafe" | "failed"; remaining: number };

/**
 * Rehace la portada a petición de un profesional (panel de edición), con una
 * petición breve opcional que se suma al cuento al describir la escena.
 * La imagen anterior se conserva hasta que la nueva está guardada: si algo
 * falla, el cuento sigue con la que tenía. Nunca lanza.
 */
export async function regenerateStoryCover(
  storyId: string,
  profileId: string,
  request?: string
): Promise<RegenerateResult> {
  if (!isCoverGenerationEnabled()) return { ok: false, reason: "disabled", remaining: 0 };

  let supabase: SupabaseClient;
  try {
    supabase = createServerClient();
  } catch (e) {
    console.error("cover: sin Supabase", e);
    return { ok: false, reason: "failed", remaining: 0 };
  }

  const { data, error } = await supabase
    .from("stories")
    .select("id, cover_path, cover_status, cover_attempts, cover_updated_at")
    .eq("id", storyId)
    .eq("profile_id", profileId)
    .single();
  if (error || !data) return { ok: false, reason: "not_found", remaining: 0 };
  const row = data as Pick<CoverRow, "cover_path" | "cover_status" | "cover_attempts" | "cover_updated_at">;

  const attempts = row.cover_attempts ?? 0;
  if (attempts >= MAX_COVER_TOTAL) return { ok: false, reason: "limit", remaining: 0 };
  if (isCoverPending(row)) return { ok: false, reason: "busy", remaining: coverRegenerationsLeft(row) };

  // Reserva optimista: solo gana quien vea aún el mismo número de intentos,
  // así dos clics (o dos pestañas) a la vez no pagan dos imágenes.
  const { data: claimed, error: claimError } = await supabase
    .from("stories")
    .update({ cover_status: "pending", cover_attempts: attempts + 1, cover_updated_at: new Date().toISOString() })
    .eq("id", storyId)
    .eq("profile_id", profileId)
    .eq("cover_attempts", attempts)
    .select("id");
  if (claimError) {
    console.error("cover: no se pudo reservar el intento de rehacer", claimError);
    return { ok: false, reason: "failed", remaining: coverRegenerationsLeft(row) };
  }
  if (!claimed || claimed.length === 0) {
    return { ok: false, reason: "busy", remaining: coverRegenerationsLeft(row) };
  }
  const remaining = coverRegenerationsLeft({ cover_attempts: attempts + 1 });

  // Si falla, se vuelve a la imagen anterior (si había una).
  const previous = row.cover_status === "ready" && row.cover_path ? row.cover_path : null;
  const restore = previous ? { cover_status: "ready" } : { cover_status: "failed" };

  try {
    const outcome = await produceCover(supabase, storyId, { request });
    if (outcome === "unsafe") {
      await setStatus(supabase, storyId, restore);
      return { ok: false, reason: "unsafe", remaining };
    }
    await setStatus(supabase, storyId, { cover_status: "ready", cover_path: outcome.path, cover_prompt: outcome.scene });
    if (previous && previous !== outcome.path) await deleteCover(previous);
    return { ok: true, remaining };
  } catch (e) {
    console.error(`cover: falló rehacer la imagen del cuento ${storyId}:`, e);
    await setStatus(supabase, storyId, restore);
    return { ok: false, reason: "failed", remaining };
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
