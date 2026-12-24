import { NextResponse } from "next/server";
import { dayOf, publicSummary } from "@/lib/admin/stats";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Cuentos generados por día, para el widget de Android. Es PÚBLICO (el widget no
 * puede guardar la clave de administrador): no añadir nada que no sea un recuento.
 */
export async function GET() {
  try {
    const supabase = createServerClient();
    const [excluded, stories] = await Promise.all([
      fetchAll<{ id: string }>((a, b) =>
        supabase.from("profiles").select("id").eq("exclude_from_stats", true).order("id").range(a, b)
      ),
      fetchAll<{ profile_id: string; created_at: string }>((a, b) =>
        supabase.from("stories").select("profile_id, created_at").order("id").range(a, b)
      ),
    ]);
    const summary = publicSummary(stories, new Set(excluded.map((p) => p.id)), dayOf(new Date()));
    // Vercel guarda la respuesta 5 minutos: muchas visitas no cargan la base de datos
    return NextResponse.json(summary, { headers: { "Cache-Control": "public, max-age=0, s-maxage=300" } });
  } catch (e) {
    const err = e as { code?: string; message?: string } | null;
    console.error("GET /api/resumen error:", err?.code ?? "", err?.message ?? "");
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
