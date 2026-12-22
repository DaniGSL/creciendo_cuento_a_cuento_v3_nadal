import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServerClient } from "@/lib/supabase/server";
import { signToken, SESSION_COOKIE_NAME } from "@/lib/auth/jwt";
import { hashCode } from "@/lib/auth/hash";
import { isUiLang, LANG_COOKIE_NAME, langCookieOptions } from "@/lib/languages";
import {
  clientIp,
  FAMILY_LOGIN_POLICY,
  getLockout,
  ipKey,
  lockedBody,
  registerFailure,
  tooManyAttemptsMessage,
} from "@/lib/auth/attempts";

function lockedResponse(ms: number) {
  const { body, init } = lockedBody(ms, tooManyAttemptsMessage);
  return NextResponse.json(body, init);
}

const LoginSchema = z.object({
  code: z
    .string()
    .min(1)
    .transform((v) => v.toUpperCase().trim())
    .refine(
      (v) => /^[A-ZÁÉÍÓÚÑ]+-[A-ZÁÉÍÓÚÑ]+-[A-ZÁÉÍÓÚÑ]+-\d{4}$/.test(v),
      { message: "Formato de código inválido" }
    ),
  // Idioma elegido con las banderas de la página de acceso, si se tocó alguna
  lang: z.string().refine(isUiLang).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = LoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Código no válido. Formato: PALABRA-PALABRA-PALABRA-NNNN" },
        { status: 400 }
      );
    }

    const { code, lang } = parsed.data;

    // Límite de intentos por IP (solo cuentan los códigos bien escritos
    // que no existen; una errata de formato no suma).
    const key = ipKey("login-ip", clientIp(request.headers));
    const keys = key ? [key] : [];
    const lockedMs = await getLockout(keys);
    if (lockedMs > 0) return lockedResponse(lockedMs);

    const supabase = createServerClient();

    // 1. Check the code exists and is active in access_codes
    const { data: accessCode, error: codeError } = await supabase
      .from("access_codes")
      .select("code, is_active")
      .eq("code", code)
      .single();

    if (codeError || !accessCode || !accessCode.is_active) {
      const nowLockedMs = await registerFailure(keys, FAMILY_LOGIN_POLICY);
      if (nowLockedMs > 0) return lockedResponse(nowLockedMs);
      return NextResponse.json(
        { error: "Código no válido o desactivado" },
        { status: 401 }
      );
    }

    // Un acierto NO borra los fallos: si no, quien tenga un código válido
    // podría reiniciar el contador entre intento e intento.

    // 2. Compute the code hash — this is the only link to profiles
    const codeHash = hashCode(code);

    // 3. Find or create the profile (upsert by code_hash)
    let profileId: string;
    // Idioma en el que se abrirá la aplicación
    const cookieLang = request.cookies.get(LANG_COOKIE_NAME)?.value;
    let uiLang: string = lang ?? (isUiLang(cookieLang) ? cookieLang : "es");

    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id, lang_ui, lang_ui_chosen")
      .eq("code_hash", codeHash)
      .single();

    if (existingProfile) {
      profileId = existingProfile.id;
      if (!lang && existingProfile.lang_ui_chosen) uiLang = existingProfile.lang_ui;
      // Update last_access
      await supabase
        .from("profiles")
        .update({
          last_access: new Date().toISOString(),
          ...(lang && { lang_ui: lang, lang_ui_chosen: true }),
        })
        .eq("id", profileId);
    } else {
      // First time this code is used — create a new anonymous profile
      const { data: newProfile, error: insertError } = await supabase
        .from("profiles")
        .insert({ code_hash: codeHash, lang_ui: uiLang, lang_ui_chosen: Boolean(lang) })
        .select("id")
        .single();

      if (insertError || !newProfile) {
        console.error("Error creating profile:", insertError);
        return NextResponse.json(
          { error: "Error al crear el perfil" },
          { status: 500 }
        );
      }
      profileId = newProfile.id;
    }

    // 4. Sign JWT and set HttpOnly cookie
    const token = await signToken({ profileId });

    const response = NextResponse.json({ success: true });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: "/",
    });
    response.cookies.set(LANG_COOKIE_NAME, uiLang, langCookieOptions());

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}
