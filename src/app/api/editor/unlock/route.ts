import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import {
  EDITOR_COOKIE_NAME,
  EDITOR_SESSION_SECONDS,
  signEditorToken,
} from "@/lib/auth/jwt";
import {
  attemptKeys,
  checkEditPassword,
  clearFailures,
  clientIp,
  getLockout,
  isEditPasswordConfigured,
  registerFailure,
} from "@/lib/auth/editor";

const UnlockSchema = z.object({
  password: z.string().min(1).max(200),
});

function lockedResponse(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  return NextResponse.json(
    { error: "locked", minutes },
    { status: 429, headers: { "Retry-After": String(Math.ceil(ms / 1000)) } }
  );
}

/** Desbloquea la edición de cuentos con la contraseña de profesionales. */
export async function POST(request: NextRequest) {
  try {
    const session = await requireSession();

    if (!isEditPasswordConfigured()) {
      console.error("PROFESSIONAL_EDIT_PASSWORD is not set");
      return NextResponse.json({ error: "not_configured" }, { status: 503 });
    }

    const body = await request.json().catch(() => null);
    const parsed = UnlockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }

    const keys = attemptKeys(session.profileId, clientIp(request.headers));

    const lockedMs = await getLockout(keys);
    if (lockedMs > 0) return lockedResponse(lockedMs);

    if (!checkEditPassword(parsed.data.password)) {
      // Pequeña espera para frenar aún más la fuerza bruta
      await new Promise((r) => setTimeout(r, 500));
      const nowLockedMs = await registerFailure(keys);
      if (nowLockedMs > 0) return lockedResponse(nowLockedMs);
      return NextResponse.json({ error: "wrong_password" }, { status: 401 });
    }

    await clearFailures(keys);

    const token = await signEditorToken(session.profileId);
    const response = NextResponse.json({ success: true });
    response.cookies.set(EDITOR_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: EDITOR_SESSION_SECONDS,
      path: "/",
    });
    return response;
  } catch (e) {
    if (e instanceof Response) return e;
    console.error("POST /api/editor/unlock error:", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

/** Cierra el modo edición (borra la cookie). */
export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete(EDITOR_COOKIE_NAME);
  return response;
}
