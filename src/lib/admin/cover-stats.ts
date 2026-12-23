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

export interface CoverRow {
  cover_status?: string | null;
  cover_prompt?: string | null;
}

/** Recuento según la portada actual de cada cuento guardado. */
export function coverStats(stories: CoverRow[]): CoverStats {
  const failed = stories.filter((s) => s.cover_status === "failed");
  const noScene = failed.filter((s) => s.cover_prompt === NO_SCENE).length;
  return {
    calm: stories.filter(
      (s) => s.cover_status === "ready" && s.cover_prompt?.startsWith(CALM_PREFIX)
    ).length,
    noScene,
    otherFailed: failed.length - noScene,
  };
}
