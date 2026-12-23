import { jwtVerify, SignJWT } from "jose";
import type { ReviewResult } from "@/lib/claude/reviewer";
import type { NewStory } from "@/lib/story/save";
import type { SlotPolicy } from "./attempt-slots";
import { safeEqual } from "./hash";
import { getSecret } from "./jwt";

/**
 * Aprobación con clave clínica (solo servidor).
 *
 * El revisor actúa siempre. Cuando rechaza un texto y se está en modo
 * profesional, el servidor firma un "permiso" que contiene ese texto exacto.
 * Para guardarlo hace falta el permiso y la clave clínica, distinta de la
 * contraseña de profesionales. Como lo que se guarda sale del permiso y no de
 * lo que envíe el navegador, no se puede aprobar un texto que el revisor no
 * haya visto, y cualquier cambio posterior vuelve a pasar por él.
 */

export type RejectedDraft =
  | {
      kind: "generate";
      /** Id que tendrá el cuento: usar dos veces el permiso no lo duplica. */
      id: string;
      story: NewStory;
      firstChapterId: string | null;
    }
  | { kind: "edit"; id: string; story: { title: string; content: string } };

export interface ClinicalPermit {
  draft: RejectedDraft;
  motivo: string | null;
}

const PERMIT_ROLE = "clinical-permit";
const PERMIT_LIFETIME = "1h";

/** 5 fallos por perfil y por conexión cada 15 minutos. */
export const CLINICAL_KEY_POLICY: SlotPolicy = { max: 5, windowMs: 15 * 60 * 1000 };

/** Sin clave, o si es igual que la contraseña de profesionales, no se ofrece. */
export function isClinicalKeyConfigured(): boolean {
  const key = process.env.CLINICAL_APPROVAL_KEY;
  if (!key) return false;
  if (key === process.env.PROFESSIONAL_EDIT_PASSWORD) {
    console.error("CLINICAL_APPROVAL_KEY must differ from PROFESSIONAL_EDIT_PASSWORD");
    return false;
  }
  return true;
}

/** Comparación en tiempo constante. */
export function checkClinicalKey(input: string): boolean {
  return isClinicalKeyConfigured() && safeEqual(input, process.env.CLINICAL_APPROVAL_KEY!);
}

/**
 * Permiso para aprobar un texto rechazado, o null si no procede. Que el
 * revisor no responda no es un rechazo: en ese caso hay que reintentar.
 * Quien llama debe haber comprobado antes el modo profesional.
 */
export async function clinicalPermit(
  profileId: string,
  review: ReviewResult,
  draft: RejectedDraft
): Promise<string | null> {
  if (review.apto || review.unavailable || !isClinicalKeyConfigured()) return null;
  return new SignJWT({ role: PERMIT_ROLE, profileId, draft, motivo: review.motivo ?? null })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(PERMIT_LIFETIME)
    .sign(getSecret());
}

/** Contenido del permiso, o null si no es válido, ha caducado o es de otro perfil. */
export async function readClinicalPermit(
  token: string,
  profileId: string
): Promise<ClinicalPermit | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.role !== PERMIT_ROLE || payload.profileId !== profileId) return null;
    return payload as unknown as ClinicalPermit;
  } catch {
    return null;
  }
}
