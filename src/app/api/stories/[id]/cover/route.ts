import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import { isCoverGenerationEnabled } from "@/lib/cover/gemini";
import {
  canAttemptCover,
  downloadCover,
  generateStoryCover,
  isCoverPending,
  type CoverRow,
} from "@/lib/cover/service";

/**
 * POST /api/stories/[id]/cover — Devuelve la imagen de portada del cuento
 * para meterla en el PDF.
 *  - 200 + imagen: ya existe (o se acaba de generar).
 *  - 202: se está generando en segundo plano; el navegador vuelve a preguntar.
 *  - 204: no hay imagen (desactivado, sin intentos o falló). El PDF sale sin ella.
 * Es POST porque puede generar la imagen si aún no existe.
 */
export const maxDuration = 120;

type RouteContext = { params: Promise<{ id: string }> };

async function serve(path: string | null): Promise<Response> {
  if (!path) return new NextResponse(null, { status: 204 });
  const file = await downloadCover(path);
  if (!file) return new NextResponse(null, { status: 204 });
  return new Response(file.bytes, {
    status: 200,
    headers: { "Content-Type": file.mimeType, "Cache-Control": "private, no-store" },
  });
}

export async function POST(_request: NextRequest, { params }: RouteContext) {
  try {
    const session = await requireSession();
    const { id } = await params;
    const supabase = createServerClient();

    const { data, error } = await supabase
      .from("stories")
      .select("id, profile_id, cover_path, cover_status, cover_attempts, cover_updated_at")
      .eq("id", id)
      .eq("profile_id", session.profileId)
      .single();

    // Si falta la migración 009 las columnas no existen: PDF sin imagen.
    if (error || !data) {
      return error?.code === "PGRST116"
        ? NextResponse.json({ error: "No encontrado" }, { status: 404 })
        : new NextResponse(null, { status: 204 });
    }
    const row = data as CoverRow;

    if (row.cover_status === "ready") return serve(row.cover_path);
    if (!isCoverGenerationEnabled()) return new NextResponse(null, { status: 204 });
    if (isCoverPending(row)) return new NextResponse(null, { status: 202 });
    if (!canAttemptCover(row)) return new NextResponse(null, { status: 204 });

    const ok = await generateStoryCover(id);
    if (!ok) return new NextResponse(null, { status: 204 });

    const { data: fresh } = await supabase.from("stories").select("cover_path").eq("id", id).single();
    return serve(fresh?.cover_path ?? null);
  } catch (e) {
    if (e instanceof Response) return e;
    console.error("POST /api/stories/[id]/cover error:", e);
    return new NextResponse(null, { status: 204 });
  }
}
