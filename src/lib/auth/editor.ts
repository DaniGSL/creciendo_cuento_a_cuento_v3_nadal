import { cookies } from "next/headers";
import { EDITOR_COOKIE_NAME, verifyEditorToken } from "./jwt";
import { ipKey, type AttemptPolicy } from "./attempts";
import { safeEqual } from "./hash";

/**
 * Edición de cuentos para profesionales.
 *
 * - La contraseña es única y compartida, vive SOLO en la variable de entorno
 *   PROFESSIONAL_EDIT_PASSWORD (servidor). Nunca llega al navegador.
 * - Los intentos fallidos se limitan por perfil y por IP (hash) en la tabla
 *   edit_unlock_attempts (ver ./attempts.ts).
 */

export function isEditPasswordConfigured(): boolean {
  return Boolean(process.env.PROFESSIONAL_EDIT_PASSWORD);
}

/** Comparación en tiempo constante. */
export function checkEditPassword(input: string): boolean {
  const expected = process.env.PROFESSIONAL_EDIT_PASSWORD;
  if (!expected) return false;
  return safeEqual(input, expected);
}

/** True si la petición lleva una cookie de edición válida para este perfil. */
export async function hasEditorAccess(profileId: string): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(EDITOR_COOKIE_NAME)?.value;
  if (!token) return false;
  return verifyEditorToken(token, profileId);
}

// ─── Límite de intentos ────────────────────────────────────────────────

export const MAX_FAILED_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 min
export const LOCKOUT_MS = 15 * 60 * 1000; // 15 min

export const EDITOR_ATTEMPT_POLICY: AttemptPolicy = {
  maxFailures: MAX_FAILED_ATTEMPTS,
  windowMs: ATTEMPT_WINDOW_MS,
  lockoutMs: LOCKOUT_MS,
};

/** Claves de limitación: perfil e IP (la IP se guarda hasheada). */
export function attemptKeys(profileId: string, ip: string | null): string[] {
  const keys = [`profile:${profileId}`];
  const ipK = ipKey("ip", ip);
  if (ipK) keys.push(ipK);
  return keys;
}
