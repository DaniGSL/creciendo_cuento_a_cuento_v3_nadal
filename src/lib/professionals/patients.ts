import { z } from "zod";
import type { Patient } from "@/types/patients";

/**
 * Área de profesionales: utilidades puras (validación y orden).
 * Las partes que tocan la base de datos están en ./server.ts.
 *
 * Minimización de datos (RGPD): solo cama + nombre de pila o iniciales.
 * Los límites de longitud son cortos a propósito para que no quepan
 * apellidos completos ni anotaciones clínicas.
 */

export const BED_MAX = 12;
export const NAME_MAX = 24;
export const REVIEWER_MAX = 40;
export const MAX_REVIEWERS = 6;
/** Comentario de la valoración: breve a propósito (motivo, no informe). */
export const RATING_COMMENT_MAX = 300;

/** Quita espacios sobrantes y caracteres de control. */
export function cleanText(input: string): string {
  return input
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const bed = z
  .string()
  .transform(cleanText)
  .pipe(z.string().min(1).max(BED_MAX));

const patientName = z
  .string()
  .transform(cleanText)
  .pipe(z.string().min(1).max(NAME_MAX));

const reviewerName = z
  .string()
  .transform(cleanText)
  .pipe(z.string().min(1).max(REVIEWER_MAX));

export const CreatePatientSchema = z.object({
  bed,
  name: patientName,
  reviewers: z.array(reviewerName).max(MAX_REVIEWERS).default([]),
});

export const PatchPatientSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update"), bed, name: patientName }),
  z.object({ action: z.literal("set_generated"), value: z.boolean() }),
  z.object({ action: z.literal("set_archived"), value: z.boolean() }),
  z.object({ action: z.literal("add_reviewer"), name: reviewerName }),
  z.object({ action: z.literal("remove_reviewer"), reviewerId: z.uuid() }),
  z.object({
    action: z.literal("set_reviewed"),
    reviewerId: z.uuid(),
    value: z.boolean(),
  }),
  z.object({ action: z.literal("link_story"), storyId: z.uuid() }),
  z.object({ action: z.literal("unlink_story"), storyId: z.uuid() }),
  z
    .object({
      action: z.literal("rate_story"),
      reviewerId: z.uuid(),
      storyId: z.uuid(),
      rating: z.number().int().min(1).max(5),
      comment: z
        .string()
        .transform(cleanText)
        .pipe(z.string().max(RATING_COMMENT_MAX))
        .optional(),
    })
    // Menos de 5 estrellas: el motivo es obligatorio (con 5 se ignora).
    .refine((v) => v.rating === 5 || (v.comment ?? "").length > 0, {
      path: ["comment"],
      message: "comment_required",
    }),
]);

export type PatchPatientInput = z.infer<typeof PatchPatientSchema>;

const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/** Orden natural por cama ("2" antes que "10"), luego por nombre. */
export function sortPatients<T extends Pick<Patient, "bed" | "name">>(list: T[]): T[] {
  return [...list].sort(
    (a, b) => collator.compare(a.bed, b.bed) || collator.compare(a.name, b.name)
  );
}

/**
 * Fila de la vista de tabla: resume el seguimiento de un paciente SIN decir
 * quién lo ha hecho (ni responsables ni autor del cuento), para que todos
 * los pacientes se vean igual.
 */
export interface PatientSummary {
  reviewersTotal: number;
  reviewersDone: number;
  /** Todos los responsables han marcado "revisado" (y hay al menos uno). */
  reviewed: boolean;
  /** Media de todas las valoraciones (1 decimal) o null si no hay ninguna. */
  ratingAvg: number | null;
  ratingCount: number;
  /** Cuento generado y revisado por todos. */
  done: boolean;
}

export function summarizePatient(
  patient: Pick<Patient, "storyGenerated" | "reviewers">
): PatientSummary {
  const reviewersTotal = patient.reviewers.length;
  const reviewersDone = patient.reviewers.filter((r) => r.reviewed).length;
  const ratings = patient.reviewers.flatMap((r) => r.ratings.map((x) => x.rating));
  const ratingAvg = ratings.length
    ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
    : null;
  const reviewed = reviewersTotal > 0 && reviewersDone === reviewersTotal;
  return {
    reviewersTotal,
    reviewersDone,
    reviewed,
    ratingAvg,
    ratingCount: ratings.length,
    done: patient.storyGenerated && reviewed,
  };
}
