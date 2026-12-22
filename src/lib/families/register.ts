import { z } from "zod";
import { BED_MAX, cleanText, NAME_MAX } from "@/lib/professionals/patients";

/**
 * Autorregistro de familias: validación y etiqueta del código.
 *
 * Minimización de datos (RGPD): nombre del bebé, iniciales del apellido y,
 * si la familia quiere, la cama. Se guardan juntos y cifrados en la etiqueta
 * del código (access_codes.label) y solo se ven en el panel de admin, para
 * poder recuperar un código perdido.
 */

export const INITIALS_MAX = 3;

const name = z
  .string()
  .transform(cleanText)
  .pipe(
    z
      .string()
      .max(NAME_MAX)
      // Letras de cualquier alfabeto; empieza siempre por letra
      .regex(/^\p{L}[\p{L}\p{M}\u200c'’\-. ]*$/u)
  );

/** "g. l." → "GL". Si llega un apellido entero, no se acepta. */
const initials = z
  .string()
  .max(20)
  .regex(/^[\p{L}\p{M}\-.۔ ]*$/u)
  .transform((v) => v.replace(/[^\p{L}]/gu, "").toUpperCase())
  .pipe(z.string().min(1).max(INITIALS_MAX));

const bed = z
  .string()
  .transform(cleanText)
  .pipe(
    z
      .string()
      .max(BED_MAX)
      .regex(/^([\p{L}\p{N}][\p{L}\p{N}\-/. ]*)?$/u)
  )
  .default("");

export const RegisterSchema = z.object({ name, initials, bed });

export type RegisterInput = z.infer<typeof RegisterSchema>;

/** Etiqueta que verá el admin: "Nadal G. L. · Cama 12B · Autorregistro". */
export function registerLabel({ name, initials, bed }: RegisterInput): string {
  const dotted = [...initials].map((letter) => `${letter}.`).join(" ");
  return [`${name} ${dotted}`, bed && `Cama ${bed}`, "Autorregistro"]
    .filter(Boolean)
    .join(" · ");
}
