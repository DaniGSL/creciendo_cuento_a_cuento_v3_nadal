import { NextRequest, NextResponse } from "next/server";
import { isUiLang, LANG_COOKIE_NAME, langCookieOptions } from "@/lib/languages";

/** Cambia el idioma de la interfaz antes de entrar (todavía no hay perfil). */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!isUiLang(body?.lang)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const response = NextResponse.json({ success: true });
  response.cookies.set(LANG_COOKIE_NAME, body.lang, langCookieOptions());
  return response;
}
