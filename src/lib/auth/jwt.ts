import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "ccc_session";
export const ADMIN_COOKIE_NAME = "ccc_admin";

export interface SessionPayload {
  profileId: string;
}

export interface AdminPayload {
  role: "admin";
}

export const getSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return new TextEncoder().encode(secret);
};

export async function signToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ profileId: payload.profileId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecret());
}

export async function verifyToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export const ADMIN_SESSION_SECONDS = 60 * 60 * 8; // 8 horas
/** Con "Mantener la sesión en este dispositivo" (solo para un dispositivo personal). */
export const ADMIN_REMEMBER_SECONDS = 60 * 60 * 24 * 30; // 30 días

export async function signAdminToken(seconds = ADMIN_SESSION_SECONDS): Promise<string> {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(getSecret());
}

export async function verifyAdminToken(
  token: string
): Promise<AdminPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.role !== "admin") return null;
    return payload as unknown as AdminPayload;
  } catch {
    return null;
  }
}

// ─── Modo edición para profesionales ───────────────────────────────────
// Tras introducir la contraseña de profesionales se emite una cookie corta,
// ligada al perfil en el que se desbloqueó, para no dejar la edición abierta
// en el dispositivo de una familia.
export const EDITOR_COOKIE_NAME = "ccc_editor";
export const EDITOR_SESSION_SECONDS = 60 * 60; // 1 hora

export interface EditorPayload {
  role: "editor";
  profileId: string;
}

export async function signEditorToken(profileId: string): Promise<string> {
  return new SignJWT({ role: "editor", profileId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${EDITOR_SESSION_SECONDS}s`)
    .sign(getSecret());
}

export async function verifyEditorToken(
  token: string,
  profileId: string
): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload.role === "editor" && payload.profileId === profileId;
  } catch {
    return false;
  }
}
