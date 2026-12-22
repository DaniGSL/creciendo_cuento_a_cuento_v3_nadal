import { decryptLabel } from "@/lib/auth/hash";
import type { SlotPolicy } from "@/lib/auth/attempt-slots";
import { createServerClient } from "@/lib/supabase/server";
import { fold } from "@/lib/utils/fold";
import { registerLabel, type RegisterInput } from "./register";

const HOUR = 60 * 60 * 1000;

// Por conexión: con margen, porque muchas familias comparten la wifi.
export const RECOVER_IP_POLICY: SlotPolicy = { max: 10, windowMs: HOUR };
// Por cama: frena a quien pruebe palabras para una cama desde varias conexiones.
export const RECOVER_BED_POLICY: SlotPolicy = { max: 5, windowMs: 24 * HOUR };

const PAGE = 1000;

/**
 * Busca el código activo registrado con esa cama y esa palabra (sin importar
 * tildes ni mayúsculas). Si coincide más de un registro devuelve null: podrían
 * ser dos familias que pasaron por la misma cama, y lo tiene que ver el equipo.
 *
 * Las etiquetas van cifradas con un vector aleatorio, así que no se pueden
 * buscar en la base de datos: se descifran aquí, en memoria.
 */
export async function findRegisteredCode(input: RegisterInput): Promise<string | null> {
  const supabase = createServerClient();
  const target = fold(registerLabel(input));
  const matches: string[] = [];

  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("access_codes")
      .select("code, label")
      .eq("is_active", true)
      .order("code")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    const rows = (data ?? []) as { code: string; label: string | null }[];
    for (const { code, label } of rows) {
      const plain = label && decryptLabel(label);
      if (plain && fold(plain) === target) matches.push(code);
    }
    if (rows.length < PAGE) break;
  }
  return matches.length === 1 ? matches[0] : null;
}
