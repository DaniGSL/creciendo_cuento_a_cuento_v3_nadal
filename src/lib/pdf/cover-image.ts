/**
 * cover-image.ts — Obtiene la imagen de portada del cuento para el PDF.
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
const POLL_DELAY_MS = 4000;
const DEFAULT_BUDGET_MS = 60_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
    // JPEG reducido: el PDF pesa poco y cabe en el envío por correo
    return { dataUrl: canvas.toDataURL("image/jpeg", JPEG_QUALITY), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Pide la portada al servidor. Si se está generando (202), espera y vuelve
 * a preguntar hasta agotar el tiempo. Cualquier otro caso: null.
 */
export async function fetchCoverImage(storyId: string, budgetMs = DEFAULT_BUDGET_MS): Promise<CoverImage | null> {
  const deadline = Date.now() + budgetMs;
  try {
    while (Date.now() < deadline) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.max(1000, deadline - Date.now()));
      let res: Response;
      try {
        res = await fetch(`/api/stories/${storyId}/cover`, { method: "POST", signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
      if (res.status === 200) {
        const blob = await res.blob();
        if (!blob.type.startsWith("image/")) return null;
        return await toJpeg(blob);
      }
      if (res.status !== 202) return null;
      await sleep(POLL_DELAY_MS);
    }
  } catch (e) {
    console.warn("Portada no disponible, el PDF sale sin imagen:", e);
  }
  return null;
}
