/**
 * cover-image.ts — Obtiene la imagen de portada del cuento (PDF y lector).
 * Solo navegador. Nunca lanza: si algo falla devuelve null y el PDF se
 * genera igual, sin imagen.
 */

export interface CoverImage {
  /** JPEG comprimido como data URL (para pdfmake y para <img>). */
  dataUrl: string;
  width: number;
  height: number;
}

/** Ancho máximo al que se reduce la imagen antes de meterla en el PDF. */
const MAX_WIDTH_PX = 1000;
const JPEG_QUALITY = 0.85;
/** Parte de cada lado que se funde con el blanco del papel. */
const FEATHER = 0.12;
const POLL_DELAY_MS = 4000;
const DEFAULT_BUDGET_MS = 60_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Funde los bordes de la imagen con el blanco (degradado en los 4 lados), así
 * la ilustración no queda como un recuadro brusco sobre la página.
 */
export function featherEdges(ctx: CanvasRenderingContext2D, w: number, h: number, fraction: number): void {
  const band = Math.round(Math.min(w, h) * fraction);
  const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.75)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  edge(0, 0, band, 0, 0, 0, band, h); // izquierda
  edge(w, 0, w - band, 0, w - band, 0, band, h); // derecha
  edge(0, 0, 0, band, 0, 0, w, band); // arriba
  edge(0, h, 0, h - band, 0, h - band, w, band); // abajo
}

async function toJpeg(blob: Blob): Promise<CoverImage> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("imagen ilegible"));
      i.src = url;
    });
    const scale = Math.min(1, MAX_WIDTH_PX / img.naturalWidth);
    const width = Math.round(img.naturalWidth * scale);
    const height = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    featherEdges(ctx, width, height, FEATHER);
    // JPEG reducido: el PDF pesa poco y cabe en el envío por correo
    return { dataUrl: canvas.toDataURL("image/jpeg", JPEG_QUALITY), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Pide la portada al servidor. Si se está generando (202), espera y vuelve
 * a preguntar hasta agotar el tiempo. Devuelve la imagen tal cual o null.
 * `onPending` se llama la primera vez que el servidor responde 202.
 */
export async function fetchCoverBlob(
  storyId: string,
  budgetMs = DEFAULT_BUDGET_MS,
  onPending?: () => void,
  signal?: AbortSignal
): Promise<Blob | null> {
  const deadline = Date.now() + budgetMs;
  let notified = false;
  try {
    while (Date.now() < deadline && !signal?.aborted) {
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener("abort", abort);
      const timer = setTimeout(abort, Math.max(1000, deadline - Date.now()));
      let res: Response;
      try {
        res = await fetch(`/api/stories/${storyId}/cover`, { method: "POST", signal: controller.signal });
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
      }
      if (res.status === 200) {
        const blob = await res.blob();
        return blob.type.startsWith("image/") ? blob : null;
      }
      if (res.status !== 202) return null;
      if (!notified) {
        notified = true;
        onPending?.();
      }
      await sleep(POLL_DELAY_MS);
    }
  } catch (e) {
    if (!signal?.aborted) console.warn("Portada no disponible:", e);
  }
  return null;
}

/** Portada lista para el PDF (JPEG reducido), o null: el PDF sale sin imagen. */
export async function fetchCoverImage(storyId: string, budgetMs = DEFAULT_BUDGET_MS): Promise<CoverImage | null> {
  const blob = await fetchCoverBlob(storyId, budgetMs);
  if (!blob) return null;
  try {
    return await toJpeg(blob);
  } catch (e) {
    console.warn("Portada ilegible, el PDF sale sin imagen:", e);
    return null;
  }
}
