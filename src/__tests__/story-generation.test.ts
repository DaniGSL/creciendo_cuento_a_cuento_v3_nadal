import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ConnectionLostError,
  POLL_MS,
  SERVER_DEADLINE_MS,
  SILENCE_MS,
  clearPending,
  loadPending,
  requestStory,
  savePending,
  type GenStatus,
} from "@/lib/story/generation";

const ID = "11111111-1111-4111-8111-111111111111";
const encoder = new TextEncoder();
const sse = (data: object) => encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

/** Respuesta en streaming que envía unos trozos y luego acaba, falla o calla. */
function streamed(chunks: Uint8Array[], end: "close" | "error" | "silence", signal?: AbortSignal | null) {
  return new Response(
    new ReadableStream({
      start(c) {
        chunks.forEach((x) => c.enqueue(x));
        signal?.addEventListener("abort", () => c.error(new Error("abort")));
      },
      pull(c) {
        if (end === "close") c.close();
        if (end === "error") c.error(new TypeError("Load failed"));
      },
    })
  );
}

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("requestStory", () => {
  it("devuelve el cuento cuando la conexión aguanta, sin consultas extra", async () => {
    fetchMock.mockResolvedValue(streamed([sse({ status: "reviewing" }), sse({ done: true, id: ID })], "close"));
    const seen: GenStatus[] = [];
    await expect(requestStory({ genre: "x" }, { id: ID, startedAt: Date.now() }, (s) => seen.push(s))).resolves.toBe(ID);
    expect(seen).toEqual(["reviewing"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(posts()[0][1]?.body))).toEqual({ genre: "x", storyId: ID });
  });

  it.each(["close", "error"] as const)(
    "si la conexión se corta (%s), espera al cuento guardado sin volver a pedirlo",
    async (end) => {
      let polls = 0;
      fetchMock.mockImplementation(async (_url, init) => {
        if (init?.method === "POST") return streamed([sse({ status: "reviewing" })], end);
        polls += 1;
        return new Response("{}", { status: polls < 3 ? 404 : 200 });
      });
      const seen: GenStatus[] = [];
      const result = requestStory({}, { id: ID, startedAt: Date.now() }, (s) => seen.push(s));
      await vi.advanceTimersByTimeAsync(POLL_MS * 3);
      await expect(result).resolves.toBe(ID);
      expect(posts()).toHaveLength(1);
      expect(seen).toEqual(["reviewing", "reconnecting"]);
    }
  );

  it("detecta una conexión muerta que no avisa", async () => {
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? streamed([], "silence", init.signal) : new Response("{}")
    );
    const result = requestStory({}, { id: ID, startedAt: Date.now() }, () => {});
    await vi.advanceTimersByTimeAsync(SILENCE_MS);
    await expect(result).resolves.toBe(ID);
  });

  it("al despertar pasado el plazo, comprueba una vez antes de rendirse", async () => {
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? streamed([], "error") : new Response("{}")
    );
    const startedAt = Date.now() - SERVER_DEADLINE_MS * 2;
    await expect(requestStory({}, { id: ID, startedAt }, () => {})).resolves.toBe(ID);
  });

  it("si el cuento no aparece en el plazo del servidor, avisa del corte", async () => {
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? streamed([], "error") : new Response("{}", { status: 404 })
    );
    const result = requestStory({}, { id: ID, startedAt: Date.now() }, () => {});
    const check = expect(result).rejects.toBeInstanceOf(ConnectionLostError);
    await vi.advanceTimersByTimeAsync(SERVER_DEADLINE_MS + POLL_MS);
    await check;
  });

  it("un error del servidor se muestra tal cual, sin esperar", async () => {
    fetchMock.mockResolvedValue(streamed([sse({ error: "No apto" })], "close"));
    await expect(requestStory({}, { id: ID, startedAt: Date.now() }, () => {})).rejects.toThrow("No apto");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("cuento pendiente", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  it("se recuerda al recargar y caduca", () => {
    savePending({ id: ID, startedAt: 1000 });
    expect(loadPending(2000)).toEqual({ id: ID, startedAt: 1000 });
    expect(loadPending(1000 + 31 * 60_000)).toBeNull();
  });

  it("un intento anterior no borra el pendiente de otro", () => {
    const now = Date.now();
    savePending({ id: ID, startedAt: now });
    clearPending("otro");
    expect(loadPending()).not.toBeNull();
    clearPending(ID);
    expect(loadPending()).toBeNull();
  });
});
