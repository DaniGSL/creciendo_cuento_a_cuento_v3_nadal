import crypto from "crypto";
import { cookies } from "next/headers";
import { createServerClient } from "@/lib/supabase/server";
import { EDITOR_COOKIE_NAME, verifyEditorToken } from "./jwt";

/**
 * Edición de cuentos para profesionales.
 *
 * - La contraseña es única y compartida, vive SOLO en la variable de entorno
 *   PROFESSIONAL_EDIT_PASSWORD (servidor). Nunca llega al navegador.
 * - Los intentos fallidos se limitan por perfil y por IP (hash) en la tabla
 *   edit_unlock_attempts. Si la tabla no existe aún (migración 008 sin
 *   aplicar), se usa un contador en memoria como respaldo.
 */

export const MAX_FAILED_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 min
export const LOCKOUT_MS = 15 * 60 * 1000; // 15 min

export function isEditPasswordConfigured(): boolean {
  return Boolean(process.env.PROFESSIONAL_EDIT_PASSWORD);
}

/** Comparación en tiempo constante (sobre hashes para igualar longitudes). */
export function checkEditPassword(input: string): boolean {
  const expected = process.env.PROFESSIONAL_EDIT_PASSWORD;
  if (!expected) return false;
  const a = crypto.createHash("sha256").update(input, "utf8").digest();
  const b = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

/** True si la petición lleva una cookie de edición válida para este perfil. */
export async function hasEditorAccess(profileId: string): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(EDITOR_COOKIE_NAME)?.value;
  if (!token) return false;
  return verifyEditorToken(token, profileId);
}

// ─── Límite de intentos ────────────────────────────────────────────────

export interface AttemptRow {
  key: string;
  failed_count: number;
  window_start: string;
  locked_until: string | null;
}

/** Claves de limitación: perfil e IP (la IP se guarda hasheada). */
export function attemptKeys(profileId: string, ip: string | null): string[] {
  const keys = [`profile:${profileId}`];
  if (ip) {
    const ipHash = crypto.createHash("sha256").update(ip).digest("hex");
    keys.push(`ip:${ipHash}`);
  }
  return keys;
}

export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || null;
  return headers.get("x-real-ip");
}

/** Milisegundos de bloqueo restantes (0 si no está bloqueada). */
export function remainingLockMs(row: AttemptRow | undefined, now: number): number {
  if (!row?.locked_until) return 0;
  return Math.max(0, new Date(row.locked_until).getTime() - now);
}

/** Calcula el nuevo estado de una clave tras un intento fallido. */
export function nextFailedState(
  key: string,
  row: AttemptRow | undefined,
  now: number
): AttemptRow {
  const windowExpired =
    !row || now - new Date(row.window_start).getTime() > ATTEMPT_WINDOW_MS;
  const failed = windowExpired ? 1 : row.failed_count + 1;
  const windowStart = windowExpired ? new Date(now).toISOString() : row.window_start;
  const lock = failed >= MAX_FAILED_ATTEMPTS;
  return {
    key,
    // Al bloquear se reinicia el contador: tras el bloqueo hay 5 intentos nuevos.
    failed_count: lock ? 0 : failed,
    window_start: windowStart,
    locked_until: lock
      ? new Date(now + LOCKOUT_MS).toISOString()
      : row?.locked_until ?? null,
  };
}

// Respaldo en memoria (por instancia) si la tabla no está disponible.
const memoryStore = new Map<string, AttemptRow>();
let warnedFallback = false;

function warnFallback(error: unknown) {
  if (!warnedFallback) {
    console.error(
      "edit_unlock_attempts no disponible; usando límite en memoria. ¿Falta la migración 008?",
      error
    );
    warnedFallback = true;
  }
}

async function loadRows(keys: string[]): Promise<Map<string, AttemptRow>> {
  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("edit_unlock_attempts")
      .select("key, failed_count, window_start, locked_until")
      .in("key", keys);
    if (error) throw error;
    return new Map((data as AttemptRow[]).map((r) => [r.key, r]));
  } catch (e) {
    warnFallback(e);
    return new Map(
      keys
        .map((k) => memoryStore.get(k))
        .filter((r): r is AttemptRow => Boolean(r))
        .map((r) => [r.key, r])
    );
  }
}

/** Devuelve los ms de bloqueo restantes para estas claves (0 = permitido). */
export async function getLockout(keys: string[]): Promise<number> {
  const rows = await loadRows(keys);
  const now = Date.now();
  return Math.max(0, ...keys.map((k) => remainingLockMs(rows.get(k), now)));
}

/** Registra un fallo y devuelve los ms de bloqueo resultantes (0 si aún no). */
export async function registerFailure(keys: string[]): Promise<number> {
  const rows = await loadRows(keys);
  const now = Date.now();
  const next = keys.map((k) => nextFailedState(k, rows.get(k), now));
  next.forEach((r) => memoryStore.set(r.key, r));
  try {
    const supabase = createServerClient();
    const { error } = await supabase.from("edit_unlock_attempts").upsert(next);
    if (error) throw error;
  } catch (e) {
    warnFallback(e);
  }
  return Math.max(0, ...next.map((r) => remainingLockMs(r, now)));
}

/** Borra los fallos acumulados tras un acierto. */
export async function clearFailures(keys: string[]): Promise<void> {
  keys.forEach((k) => memoryStore.delete(k));
  try {
    const supabase = createServerClient();
    const { error } = await supabase
      .from("edit_unlock_attempts")
      .delete()
      .in("key", keys);
    if (error) throw error;
  } catch (e) {
    warnFallback(e);
  }
}
