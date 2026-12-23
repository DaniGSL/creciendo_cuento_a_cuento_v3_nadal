import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { decryptLabel } from "@/lib/auth/hash";
import { errorResponse } from "@/lib/professionals/server";
import { createServerClient } from "@/lib/supabase/server";

/** Cuentos guardados con la clave clínica, del más reciente al más antiguo. */
export async function GET() {
  try {
    await requireAdmin();
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("clinical_approvals")
      .select("id, story_id, source, title_enc, reason_enc, justification_enc, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;

    const rows = data ?? [];
    const { data: stories, error: storiesError } = rows.length
      ? await supabase.from("stories").select("id, content").in("id", rows.map((r) => r.story_id))
      : { data: [], error: null };
    if (storiesError) throw storiesError;
    const contents = new Map((stories ?? []).map((s) => [s.id, s.content as string]));

    return NextResponse.json(
      rows.map((r) => ({
        id: r.id,
        source: r.source,
        title: decryptLabel(r.title_enc),
        reason: r.reason_enc ? decryptLabel(r.reason_enc) : null,
        justification: decryptLabel(r.justification_enc),
        createdAt: r.created_at,
        content: contents.get(r.story_id) ?? null, // null = cuento borrado
      })),
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return errorResponse("GET /api/admin/aprobaciones", e);
  }
}
