/**
 * gemini.ts — Llamada a la API de imágenes de Google (Nano Banana) por REST.
 *
 * Modelo por defecto: gemini-3.1-flash-image ("Nano Banana 2"), estable.
 * Se puede cambiar sin tocar código con la variable GEMINI_IMAGE_MODEL.
 * Documentación: https://ai.google.dev/gemini-api/docs/generate-content/image-generation
 *
 * La clave GEMINI_API_KEY solo existe en el servidor (Vercel). Nunca se
 * envía al navegador.
 */

export const DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-image";
const API_BASE = "https://generativelanguage.googleapis.com/v1/models";

/**
 * 4:3 horizontal: encaja en el hueco de portada (340 × 300 pt). La API v1
 * espera el valor del enum (no "4:3"); el tamaño se deja en su valor por
 * defecto, 1K.
 */
export const COVER_ASPECT_RATIO = "ASPECT_RATIO_FOUR_BY_THREE";
const REQUEST_TIMEOUT_MS = 90_000;

export interface GeneratedImage {
  mimeType: string;
  bytes: Uint8Array;
}

export class CoverGenerationError extends Error {
  constructor(message: string, readonly retriable = true) {
    super(message);
    this.name = "CoverGenerationError";
  }
}

export function isCoverGenerationEnabled(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** Saca la primera imagen de la respuesta de generateContent. */
export function extractImage(json: Json): GeneratedImage {
  const blocked = json?.promptFeedback?.blockReason;
  if (blocked) throw new CoverGenerationError(`Prompt bloqueado por Google: ${blocked}`, false);

  const candidate = json?.candidates?.[0];
  const parts: Json[] = candidate?.content?.parts ?? [];
  for (const part of parts) {
    const inline = part?.inlineData ?? part?.inline_data;
    const data: string | undefined = inline?.data;
    if (data) {
      const mimeType: string = inline.mimeType ?? inline.mime_type ?? "image/png";
      return { mimeType, bytes: Uint8Array.from(Buffer.from(data, "base64")) };
    }
  }
  const reason = candidate?.finishReason ?? "sin imagen";
  throw new CoverGenerationError(`El modelo no devolvió imagen (${reason})`, reason !== "SAFETY");
}

async function callGemini(model: string, body: Json, apiKey: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${API_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Genera una imagen a partir del prompt. Lanza CoverGenerationError si falla. */
export async function generateImage(prompt: string): Promise<GeneratedImage> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new CoverGenerationError("Falta GEMINI_API_KEY", false);
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL;

  const base = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
  };
  const withFormat = {
    ...base,
    generationConfig: {
      responseModalities: ["IMAGE"],
      responseFormat: { image: { aspectRatio: COVER_ASPECT_RATIO } },
    },
  };

  let res = await callGemini(model, withFormat, apiKey);
  // Si el modelo elegido no admite el formato pedido, se reintenta con la
  // configuración por defecto (cuadrada, 1K): mejor una imagen que ninguna.
  if (res.status === 400) {
    const detail = await res.text().catch(() => "");
    console.warn("Gemini 400 con formato de imagen; reintento sin formato:", detail.slice(0, 300));
    res = await callGemini(model, { ...base, generationConfig: { responseModalities: ["IMAGE"] } }, apiKey);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    // 401/403: clave mala o sin facturación; 404: modelo inexistente; 429: cuota.
    // Se deja reintentar (máx. 2 intentos por cuento): puede ser algo temporal
    // o que Dani arregle la configuración entre medias.
    throw new CoverGenerationError(`Gemini HTTP ${res.status}: ${detail.slice(0, 300)}`);
  }

  return extractImage(await res.json());
}
