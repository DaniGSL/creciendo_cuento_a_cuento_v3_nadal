import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { hasEditorAccess } from "@/lib/auth/editor";
import { decryptLabel } from "@/lib/auth/hash";
import { createServerClient } from "@/lib/supabase/server";
import type { LinkableStory, Patient } from "@/types/patients";
import { sortPatients } from "./patients";

/**
 * Área de profesionales (solo servidor).
 *
 * Acceso: sesión normal + la misma cookie de modo profesional que la edición
 * de cuentos (contraseña PROFESSIONAL_EDIT_PASSWORD, caduca en 1 hora).
 *
 * Privacidad: los nombres y camas se cifran antes de guardarse y solo se
 * descifran aquí, en memoria. NUNCA se escriben en logs: los console.error
 * de estas rutas solo registran el nombre de la ruta y el código de error.
 */

/** Devuelve el profileId o lanza una Response 401/403. */
export async function requireProfessional(): Promise<string> {
  const session = await requireSession();
  if (!(await hasEditorAccess(session.profileId))) {
    throw NextResponse.json({ error: "locked" }, { status: 403 });
  }
  return session.profileId;
}

/** Log sin datos personales: solo ruta y código. */
export function logError(route: string, error: unknown) {
  const e = error as { code?: string; message?: string } | null;
  // Los mensajes de Postgres no incluyen los valores enviados (y además
  // van cifrados); aun así nunca se registra el cuerpo de la petición.
  console.error(`${route} error`, e?.code ?? "", e?.message ?? "");
}

export function errorResponse(route: string, error: unknown) {
  if (error instanceof Response) return error;
  logError(route, error);
  return NextResponse.json({ error: "server_error" }, { status: 500 });
}

interface PatientRow {
  id: string;
  bed_enc: string;
  name_enc: string;
  story_generated: boolean;
  archived_at: string | null;
  patient_reviewers: {
    id: string;
    name_enc: string;
    reviewed_at: string | null;
    created_at: string;
    professional_story_ratings: { story_id: string; rating: number; comment_enc: string | null }[];
  }[];
  patient_stories: { story_id: string; stories: { id: string; title: string; language: string } | null }[];
}

const UNREADABLE = "—";

export async function loadPatients(): Promise<Patient[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("patients")
    .select(
      "id, bed_enc, name_enc, story_generated, archived_at, " +
        "patient_reviewers(id, name_enc, reviewed_at, created_at, " +
        "professional_story_ratings(story_id, rating, comment_enc)), " +
        "patient_stories(story_id, stories(id, title, language))"
    );
  if (error) throw error;

  const patients = ((data ?? []) as unknown as PatientRow[]).map((row) => ({
    id: row.id,
    bed: decryptLabel(row.bed_enc) ?? UNREADABLE,
    name: decryptLabel(row.name_enc) ?? UNREADABLE,
    storyGenerated: row.story_generated,
    archived: row.archived_at !== null,
    reviewers: [...(row.patient_reviewers ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((r) => ({
        id: r.id,
        name: decryptLabel(r.name_enc) ?? UNREADABLE,
        reviewed: r.reviewed_at !== null,
        ratings: (r.professional_story_ratings ?? []).map((pr) => ({
          storyId: pr.story_id,
          rating: pr.rating,
          comment: pr.comment_enc ? (decryptLabel(pr.comment_enc) ?? UNREADABLE) : null,
        })),
      })),
    stories: (row.patient_stories ?? [])
      .map((ps) => ps.stories)
      .filter((s): s is { id: string; title: string; language: string } => Boolean(s)),
  }));

  return sortPatients(patients);
}

/** Cuentos del perfil actual que todavía no están vinculados a ningún paciente. */
export async function loadLinkableStories(profileId: string): Promise<LinkableStory[]> {
  const supabase = createServerClient();
  const [{ data: stories, error: e1 }, { data: links, error: e2 }] = await Promise.all([
    supabase
      .from("stories")
      .select("id, title, created_at")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("patient_stories").select("story_id"),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const linked = new Set((links ?? []).map((l: { story_id: string }) => l.story_id));
  return ((stories ?? []) as LinkableStory[]).filter((s) => !linked.has(s.id));
}
