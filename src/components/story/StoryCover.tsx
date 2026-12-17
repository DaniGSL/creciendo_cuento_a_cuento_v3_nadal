"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { fetchCoverBlob } from "@/lib/pdf/cover-image";

interface Props {
  storyId: string;
}

type State = { kind: "loading" } | { kind: "painting" } | { kind: "ready"; url: string } | { kind: "none" };

/** Bordes difuminados: la ilustración se funde con el fondo de la tarjeta. */
const EDGE_MASK =
  "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent), " +
  "linear-gradient(to bottom, transparent, #000 12%, #000 88%, transparent)";
const SOFT_EDGES = {
  maskImage: EDGE_MASK,
  maskComposite: "intersect",
  WebkitMaskImage: EDGE_MASK,
  WebkitMaskComposite: "source-in",
} as const;

/** Hasta 2 minutos esperando si la ilustración se está pintando. */
const BUDGET_MS = 120_000;

/**
 * Ilustración del cuento bajo el título. Si aún se está generando muestra un
 * aviso suave; si no hay imagen (o falla) no ocupa sitio.
 */
export default function StoryCover({ storyId }: Props) {
  const t = useTranslations("story");
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    let url: string | null = null;
    fetchCoverBlob(storyId, BUDGET_MS, () => setState({ kind: "painting" }), controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      if (!blob) return setState({ kind: "none" });
      url = URL.createObjectURL(blob);
      setState({ kind: "ready", url });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [storyId]);

  if (state.kind === "none" || state.kind === "loading") return null;

  return (
    <div className="px-6 pb-4">
      {state.kind === "ready" ? (
        // eslint-disable-next-line @next/next/no-img-element -- blob local, no pasa por next/image
        <img
          src={state.url}
          alt={t("cover_alt")}
          className="w-full"
          style={{ aspectRatio: "4 / 3", objectFit: "cover", ...SOFT_EDGES }}
        />
      ) : (
        <div
          role="status"
          className="w-full rounded-2xl flex flex-col items-center justify-center gap-2 text-sm text-text-secondary animate-pulse"
          style={{ aspectRatio: "4 / 3", background: "rgba(30,111,224,0.08)" }}
        >
          <span aria-hidden="true" className="text-3xl">🎨</span>
          {t("cover_painting")}
        </div>
      )}
    </div>
  );
}
