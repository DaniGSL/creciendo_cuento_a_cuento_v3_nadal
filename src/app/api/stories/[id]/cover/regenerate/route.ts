import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { hasEditorAccess } from "@/lib/auth/editor";
import { normalizeCoverRequest, regenerateStoryCover } from "@/lib/cover/service";

/**
 * POST /api/stories/[id]/cover/regenerate — Rehace la ilustración del cuento
 * desde el panel de edición de profesionales.
 * Cuerpo: { request?: string } — petición breve (p. ej. "que solo salga el gato").
 * Espera a que la imagen nueva esté guardada y responde:
 *  - 200 { remaining }: imagen nueva lista.
 *  - 403: sin acceso de edición.  404: cuento no encontrado.
 *  - 409 busy: ya se está pintando.  429 limit: sin intentos.
 *  - 422 unsafe: la petición o el cuento no se pueden ilustrar con seguridad.
 *  - 502 failed / 503 disabled.
 * Si algo falla, el cuento conserva la imagen que tenía.
 */
export const maxDuration = 120;

type RouteContext = { params: Promise<{ id: string }> };

const STATUS = { disabled: 503, not_found: 404, busy: 409, limit: 429, unsafe: 422, failed: 502 } as const;

export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await requireSession();
    if (!(await hasEditorAccess(session.profileId))) {
      return NextResponse.json({ error: "editor_locked" }, { status: 403 });
    }
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const wish = normalizeCoverRequest((body as { request?: unknown })?.request);

    const result = await regenerateStoryCover(id, session.profileId, wish);
    if (result.ok) return NextResponse.json({ remaining: result.remaining });
    return NextResponse.json({ error: result.reason, remaining: result.remaining }, { status: STATUS[result.reason] });
  } catch (e) {
    if (e instanceof Response) return e;
    console.error("POST /api/stories/[id]/cover/regenerate error:", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
