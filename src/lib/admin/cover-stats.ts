import type { SupabaseClient } from "@supabase/supabase-js";
import { CALM_PREFIX } from "@/lib/cover/prompt";
import { NO_SCENE } from "@/lib/cover/service";

export interface CoverStats {
  /** Portadas en las que Claude recurrió a un paisaje tranquilo. */
  calm: number;
  /** Cuentos sin portada porque Claude no dio ninguna escena. */
  noScene: number;
  /** Cuentos sin portada por otro motivo (p. ej. falló el servicio de imágenes). */
  otherFailed: number;
}

/** Recuento de portadas de los cuentos guardados, con los filtros del dashboard. */
export async function getCoverStats(
  supabase: SupabaseClient,
  { from, to, lang }: { from: string | null; to: string | null; lang: string | null }
): Promise<CoverStats> {
  const base = () => {
    let q = supabase.from("stories").select("id", { count: "exact", head: true });
    if (from) q = q.gte("created_at", from + "T00:00:00.000Z");
    if (to) q = q.lte("created_at", to + "T23:59:59.999Z");
    if (lang) q = q.eq("language", lang);
    return q;
  };
  const [calm, noScene, failed] = await Promise.all([
    base().eq("cover_status", "ready").like("cover_prompt", `${CALM_PREFIX}%`),
    base().eq("cover_status", "failed").eq("cover_prompt", NO_SCENE),
    base().eq("cover_status", "failed"),
  ]);
  const error = calm.error ?? noScene.error ?? failed.error;
  if (error) throw error;
  return {
    calm: calm.count ?? 0,
    noScene: noScene.count ?? 0,
    otherFailed: Math.max(0, (failed.count ?? 0) - (noScene.count ?? 0)),
  };
}
