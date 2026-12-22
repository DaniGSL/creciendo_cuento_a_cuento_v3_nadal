import crypto from "crypto";
import { createServerClient } from "@/lib/supabase/server";

/**
 * Límite de intentos fallidos (contraseña de profesionales, acceso de
 * familias y acceso de admin). Los contadores viven en la tabla
 * edit_unlock_attempts (migración 008), así que valen para todas las
 * instancias del servidor. Las IP nunca se guardan en claro: solo su hash.
 */

export interface AttemptPolicy {
  /** Fallos permitidos dentro de la ventana antes de bloquear. */
  maxFailures: number;
  windowMs: number;
  lockoutMs: number;
}

export interface AttemptRow {
  key: string;
  failed_count: number;
  window_start: string;
  locked_until: string | null;
}

const TABLE = "edit_unlock_attempts";

/** IP del cliente según las cabeceras de Vercel. */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || null;
  return headers.get("x-real-ip");
}

/** Clave de limitación por IP (hasheada) con un prefijo por tipo de acceso. */
export function ipKey(prefix: string, ip: string | null): string | null {
  if (!ip) return null;
  return `${prefix}:${crypto.createHash("sha256").update(ip).digest("hex")}`;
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
  now: number,
  policy: AttemptPolicy
): AttemptRow {
  const windowExpired =
    !row || now - new Date(row.window_start).getTime() > policy.windowMs;
  const failed = windowExpired ? 1 : row.failed_count + 1;
  const windowStart = windowExpired ? new Date(now).toISOString() : row.window_start;
  const lock = failed >= policy.maxFailures;
  return {
    key,
    // Al bloquear se reinicia el contador: tras el bloqueo hay intentos nuevos.
    failed_count: lock ? 0 : failed,
    window_start: windowStart,
    locked_until: lock
      ? new Date(now + policy.lockoutMs).toISOString()
      : row?.locked_until ?? null,
  };
}

async function loadRows(keys: string[]): Promise<Map<string, AttemptRow>> {
  const { data, error } = await createServerClient()
    .from(TABLE)
    .select("key, failed_count, window_start, locked_until")
    .in("key", keys);
  if (error) throw error;
  return new Map((data as AttemptRow[]).map((r) => [r.key, r]));
}

/** Devuelve los ms de bloqueo restantes para estas claves (0 = permitido). */
export async function getLockout(keys: string[]): Promise<number> {
  if (!keys.length) return 0;
  const rows = await loadRows(keys);
  const now = Date.now();
  return Math.max(0, ...keys.map((k) => remainingLockMs(rows.get(k), now)));
}

/** Registra un fallo y devuelve los ms de bloqueo resultantes (0 si aún no). */
export async function registerFailure(
  keys: string[],
  policy: AttemptPolicy
): Promise<number> {
  if (!keys.length) return 0;
  const rows = await loadRows(keys);
  const now = Date.now();
  const next = keys.map((k) => nextFailedState(k, rows.get(k), now, policy));
  const { error } = await createServerClient().from(TABLE).upsert(next);
  if (error) throw error;
  return Math.max(0, ...next.map((r) => remainingLockMs(r, now)));
}

/** Borra los fallos acumulados tras un acierto. */
export async function clearFailures(keys: string[]): Promise<void> {
  if (!keys.length) return;
  const { error } = await createServerClient().from(TABLE).delete().in("key", keys);
  if (error) throw error;
}

/**
 * Respuesta 429 con los minutos que faltan. `message` sustituye al código
 * "locked" en las pantallas que muestran directamente el error del servidor.
 */
export function lockedBody(ms: number, message?: (minutes: number) => string) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  return {
    body: { error: message ? message(minutes) : "locked", minutes },
    init: { status: 429, headers: { "Retry-After": String(Math.ceil(ms / 1000)) } },
  };
}

/** Mensaje en español para los accesos de familias y admin. */
export const tooManyAttemptsMessage = (minutes: number) =>
  `Demasiados intentos fallidos. Vuelve a probar dentro de ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`;

// Acceso de familias: por IP. El umbral es alto porque muchas familias
// pueden compartir la wifi del hospital (misma IP); aun así hace inviable
// probar códigos al azar.
export const FAMILY_LOGIN_POLICY: AttemptPolicy = {
  maxFailures: 20,
  windowMs: 15 * 60 * 1000,
  lockoutMs: 15 * 60 * 1000,
};

// Acceso de admin: por IP, más estricto.
export const ADMIN_LOGIN_POLICY: AttemptPolicy = {
  maxFailures: 5,
  windowMs: 15 * 60 * 1000,
  lockoutMs: 15 * 60 * 1000,
};

// Autorregistro de familias: altas por IP. Margen amplio por la wifi
// compartida del hospital, pero frena la creación masiva de códigos.
export const FAMILY_REGISTER_POLICY: AttemptPolicy = {
  maxFailures: 30,
  windowMs: 60 * 60 * 1000,
  lockoutMs: 60 * 60 * 1000,
};
