import { z } from "zod";
import { BED_MAX, cleanText } from "@/lib/professionals/patients";

/**
 * Autorregistro de familias: validación y etiqueta del código.
 *
 * Minimización de datos (RGPD): solo la cama y una palabra de recuperación,
 * sin nombres ni iniciales. Se guardan cifradas en la etiqueta del código
 * (access_codes.label); la fecha de registro es su created_at. Solo se ven en
 * el panel de admin, para poder devolver un código perdido.
 */

export const WORD_MAX = 20;

/** "12 b" → "12B", para que la misma cama se escriba siempre igual. */
const bed = z
  .string()
  .max(BED_MAX * 2)
  .transform((v) => cleanText(v).replace(/ /g, "").toUpperCase())
  .pipe(
    z
      .string()
      .max(BED_MAX)
      .regex(/^[\p{L}\p{N}][\p{L}\p{N}\-/.]*$/u)
  );

/** Una sola palabra, en cualquier alfabeto: sin espacios no caben frases. */
const word = z
  .string()
  .transform(cleanText)
  .pipe(
    z
      .string()
      .min(3)
      .max(WORD_MAX)
      .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N}\u200c'’\-]*$/u)
  );

export const RegisterSchema = z.object({ bed, word });

export type RegisterInput = z.infer<typeof RegisterSchema>;

/** Etiqueta que verá el admin: "Cama 12B · Palabra: estrella · Autorregistro". */
export function registerLabel({ bed, word }: RegisterInput): string {
  return `Cama ${bed} · Palabra: ${word} · Autorregistro`;
}
