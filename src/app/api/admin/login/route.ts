import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_REMEMBER_SECONDS,
  ADMIN_SESSION_SECONDS,
  signAdminToken,
} from "@/lib/auth/jwt";
import { safeEqual } from "@/lib/auth/hash";
import {
  ADMIN_LOGIN_POLICY,
  clearFailures,
  clientIp,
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
  code: z.string().min(1).transform((v) => v.toUpperCase().trim()),
  remember: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = LoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Código requerido" }, { status: 400 });
    }

    const adminCode = process.env.ADMIN_SECRET_CODE;
    if (!adminCode) {
      console.error("ADMIN_SECRET_CODE is not set");
      return NextResponse.json(
        { error: "Error de configuración del servidor" },
        { status: 500 }
      );
    }

    const key = ipKey("admin-ip", clientIp(request.headers));
    const keys = key ? [key] : [];
    const lockedMs = await getLockout(keys);
    if (lockedMs > 0) return lockedResponse(lockedMs);

    // Sin distinguir mayúsculas (lo escrito ya llega en mayúsculas) y en
    // tiempo constante.
    if (!safeEqual(parsed.data.code, adminCode.toUpperCase().trim())) {
      await new Promise((r) => setTimeout(r, 500));
      const nowLockedMs = await registerFailure(keys, ADMIN_LOGIN_POLICY);
      if (nowLockedMs > 0) return lockedResponse(nowLockedMs);
      return NextResponse.json(
        { error: "Código de administrador incorrecto" },
        { status: 401 }
      );
    }

    await clearFailures(keys);

    const seconds = parsed.data.remember ? ADMIN_REMEMBER_SECONDS : ADMIN_SESSION_SECONDS;
    const adminToken = await signAdminToken(seconds);
    const response = NextResponse.json({ success: true });
    response.cookies.set(ADMIN_COOKIE_NAME, adminToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: seconds,
      path: "/",
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}
