/**
 * Petición de un cuento desde el navegador, a prueba de cortes de conexión.
 *
 * Si la conexión se corta (móvil bloqueado, cambio de app, wifi), el servidor
 * termina el cuento y lo guarda igualmente. Por eso cada intento lleva un id
 * que será el del cuento: tras un corte se pregunta por ese id hasta que
 * aparece, y repetir la petición con el mismo id nunca crea un segundo cuento.
 */

import type { Rejection } from "@/components/story/ClinicalApproval";

export type GenStatus =
  | "writing"
  | "reviewing"
  | "retrying"
  | "finalizing"
  | "reconnecting";

export interface PendingStory {
  id: string;
  startedAt: number;
}

/** Se perdió la conexión y no se sabe si el cuento llegó a guardarse. */
export class ConnectionLostError extends Error {}

/** El revisor lo ha rechazado y, en modo profesional, se puede aprobar. */
export class StoryRejectedError extends Error {
  constructor(message: string, readonly rejection: Rejection) {
    super(message);
  }
}

/** Vida máxima de la petición en el servidor (maxDuration = 300 s) más margen. */
export const SERVER_DEADLINE_MS = 315_000;
/** El servidor da señales cada 15 s: sin nada en este tiempo, está cortada. */
export const SILENCE_MS = 45_000;
export const POLL_MS = 4_000;
/** Pasado este tiempo ya no se retoma un cuento pendiente al volver. */
export const RESUME_MAX_AGE_MS = 30 * 60_000;

const STORAGE_KEY = "cuento-pendiente";

export function savePending(pending: PendingStory) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
  } catch {
    /* sin almacenamiento: solo se pierde la recuperación tras recargar */
  }
}

/** Borra el pendiente, salvo que ya lo haya sustituido otro intento. */
export function clearPending(id: string) {
  try {
    if (loadPending()?.id === id) sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sin almacenamiento */
  }
}

export function loadPending(now = Date.now()): PendingStory | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof p?.id !== "string" || typeof p?.startedAt !== "number") return null;
    return now - p.startedAt < RESUME_MAX_AGE_MS ? { id: p.id, startedAt: p.startedAt } : null;
  } catch {
    return null;
  }
}

function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const { formErrors, fieldErrors } = err as {
      formErrors?: string[];
      fieldErrors?: Record<string, string[]>;
    };
    const messages = [
      ...(Array.isArray(formErrors) ? formErrors : []),
      ...Object.values(fieldErrors ?? {}).map((m) => m.join(", ")).filter(Boolean),
    ];
    return messages.length > 0 ? messages.join("; ") : "Error validando los datos del cuento";
  }
  return "Error generando el cuento";
}

/**
 * Espera a que el cuento aparezca guardado. Siempre pregunta al menos una vez,
 * aunque el plazo ya haya pasado (p. ej. al desbloquear el móvil más tarde).
 */
export async function waitForStory(
  pending: PendingStory,
  signal?: AbortSignal
): Promise<string> {
  while (true) {
    signal?.throwIfAborted();
    const res = await fetch(`/api/stories/${pending.id}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(SILENCE_MS),
    }).catch(() => null);
    signal?.throwIfAborted();
    if (res?.ok) return pending.id;
    if (res?.status === 401) throw new Error("No autorizado");
    if (Date.now() - pending.startedAt >= SERVER_DEADLINE_MS) {
      throw new ConnectionLostError();
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

/** Pide el cuento y devuelve su id cuando está guardado. */
export async function requestStory(
  payload: Record<string, unknown>,
  pending: PendingStory,
  onStatus: (status: GenStatus) => void
): Promise<string> {
  const abort = new AbortController();
  let silence: ReturnType<typeof setTimeout> | undefined;
  const heard = () => {
    clearTimeout(silence);
    silence = setTimeout(() => abort.abort(), SILENCE_MS);
  };

  try {
    heard();
    let res: Response;
    try {
      res = await fetch("/api/generate-story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, storyId: pending.id }),
        signal: abort.signal,
      });
    } catch {
      // El servidor responde al instante: si no hubo respuesta, lo normal es
      // que la petición no llegara. Se avisa ya; reintentar es seguro.
      throw new ConnectionLostError();
    }

    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      throw new Error(errorMessage(data.error));
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const chunk = await reader.read().catch(() => null);
      if (!chunk || chunk.done) break; // cortada antes de terminar
      heard();

      buffer += decoder.decode(chunk.value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";

      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith("data: ")) continue;
        const event = JSON.parse(line.slice(6)) as {
          status?: GenStatus;
          done?: boolean;
          id?: string;
          error?: string;
          rejection?: Rejection;
        };
        if (event.error && event.rejection) {
          throw new StoryRejectedError(event.error, event.rejection);
        }
        if (event.error) throw new Error(event.error);
        if (event.status) onStatus(event.status);
        if (event.done && event.id) return event.id;
      }
    }
  } finally {
    clearTimeout(silence);
  }

  onStatus("reconnecting");
  return waitForStory(pending);
}
