import { createServerClient } from "@/lib/supabase/server";

/**
 * Límite de intentos por "huecos": cada intento ocupa una fila propia
 * (clave:ventana:número) ANTES de comprobar nada. Como la clave es primaria,
 * dos peticiones simultáneas nunca ocupan el mismo hueco, y lanzar muchas a
 * la vez no salta el límite (con un contador que se lee y se reescribe, sí).
 * Usa la tabla edit_unlock_attempts (migración 008).
 */
export interface SlotPolicy {
  max: number;
  windowMs: number;
}

const TABLE = "edit_unlock_attempts";
const UNIQUE_VIOLATION = "23505";

/** Ocupa un hueco y devuelve su clave, o null si no queda ninguno. */
export async function takeSlot(
  key: string,
  { max, windowMs }: SlotPolicy,
  now = Date.now()
): Promise<string | null> {
  const supabase = createServerClient();
  const bucket = Math.floor(now / windowMs);
  const slots = Array.from({ length: max }, (_, i) => `${key}:${bucket}:${i}`);
  const { data, error } = await supabase.from(TABLE).select("key").in("key", slots);
  if (error) throw error;
  const taken = new Set((data ?? []).map((row: { key: string }) => row.key));

  for (const slot of slots) {
    if (taken.has(slot)) continue;
    const { error: insertError } = await supabase
      .from(TABLE)
      .insert({ key: slot, failed_count: 1, window_start: new Date(now).toISOString() });
    if (!insertError) return slot;
    if (insertError.code !== UNIQUE_VIOLATION) throw insertError;
  }
  return null;
}

/** Libera huecos: un acierto no gasta intentos. */
export async function releaseSlots(slots: string[]): Promise<void> {
  const { error } = await createServerClient().from(TABLE).delete().in("key", slots);
  if (error) throw error;
}
