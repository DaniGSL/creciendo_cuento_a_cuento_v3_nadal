import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { encryptLabel } from "@/lib/auth/hash";
import { generateCode } from "@/lib/admin/wordlist";
import { RegisterSchema, registerLabel } from "@/lib/families/register";
import {
  clientIp,
  FAMILY_REGISTER_POLICY,
  getLockout,
  ipKey,
  lockedBody,
  registerFailure,
} from "@/lib/auth/attempts";

const UNIQUE_VIOLATION = "23505";

/**
 * Autorregistro de una familia: crea un código de acceso y lo devuelve una
 * única vez. Nunca busca ni devuelve códigos existentes: recuperar uno
 * perdido solo se puede desde el panel de admin.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid", field: parsed.error.issues[0]?.path[0] ?? null },
        { status: 400 }
      );
    }

    // Límite de altas por IP: cada registro cuenta como un "intento".
    const key = ipKey("register-ip", clientIp(request.headers));
    const keys = key ? [key] : [];
    const lockedMs = await getLockout(keys);
    if (lockedMs > 0) {
      const { body: locked, init } = lockedBody(lockedMs);
      return NextResponse.json(locked, init);
    }
    await registerFailure(keys, FAMILY_REGISTER_POLICY);

    const supabase = createServerClient();
    const label = encryptLabel(registerLabel(parsed.data));

    // El código es la clave primaria: si ya existe, se prueba con otro.
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateCode();
      const { error } = await supabase
        .from("access_codes")
        .insert({ code, label, is_active: true });
      if (!error) {
        return NextResponse.json(
          { code },
          { status: 201, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (error.code !== UNIQUE_VIOLATION) throw error;
    }
    throw new Error("no unique code after 5 attempts");
  } catch (e) {
    // Sin datos de la familia en los logs: solo código y mensaje del error.
    const err = e as { code?: string; message?: string } | null;
    console.error("POST /api/auth/register error", err?.code ?? "", err?.message ?? "");
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
