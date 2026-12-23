import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const ID = "22222222-2222-4222-8222-222222222222";

const db = vi.hoisted(() => ({ rows: new Map<string, { id: string; profile_id: string }>() }));
const failures = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));
const review = vi.hoisted(() => ({ result: { apto: true } as { apto: boolean; unavailable?: boolean } }));
const generated = vi.hoisted(() => ({ count: 0, gate: Promise.resolve() as Promise<void> }));

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => {},
}));
vi.mock("@/lib/auth/session", () => ({ requireSession: async () => ({ profileId: "familia" }) }));
vi.mock("@/lib/auth/editor", () => ({ hasEditorAccess: async () => false }));
vi.mock("@/lib/claude/reviewer", () => ({
  reviewStory: async () => review.result,
  summarizeStory: async () => "resumen",
}));
vi.mock("@/lib/claude/client", () => ({
  STORY_MODEL: "m",
  STORY_MAX_TOKENS: 1,
  getAnthropicClient: () => ({
    messages: {
      stream: async function* () {
        generated.count += 1;
        await generated.gate;
        yield { type: "content_block_delta", delta: { type: "text_delta", text: "Título\nTexto del cuento" } };
      },
    },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerClient: () => ({
    from: (table: string) => ({
      select: () => {
        const filters: Record<string, string> = {};
        const query = {
          eq: (column: string, value: string) => {
            filters[column] = value;
            return query;
          },
          maybeSingle: async () => {
            const row = db.rows.get(filters.id);
            return { data: row?.profile_id === filters.profile_id ? row : null };
          },
        };
        return query;
      },
      insert: (row: { id?: string; profile_id: string }) => {
        if (table === "story_failures") failures.rows.push(row);
        return {
        select: () => ({
          single: async () => {
            const id = row.id ?? crypto.randomUUID();
            if (db.rows.has(id)) return { data: null, error: { code: "23505" } };
            db.rows.set(id, { ...row, id });
            return { data: { id }, error: null };
          },
        }),
        };
      },
    }),
  }),
}));

import { POST } from "@/app/api/generate-story/route";

const generate = (storyId?: string) =>
  POST(
    new Request("http://x/api/generate-story", {
      method: "POST",
      body: JSON.stringify({
        characters: [{ name: "Nil", description: "Un niño" }],
        genre: "Humor",
        language: "español",
        readingLevel: "infantil",
        storyId,
      }),
    }) as NextRequest
  );

beforeEach(() => {
  db.rows.clear();
  failures.rows.length = 0;
  review.result = { apto: true };
  generated.count = 0;
  generated.gate = Promise.resolve();
});

describe("POST /api/generate-story", () => {
  it("guarda el cuento con el id del intento", async () => {
    expect(await (await generate(ID)).text()).toContain(`"done":true,"id":"${ID}"`);
    expect([...db.rows.keys()]).toEqual([ID]);
  });

  it("repetir un intento ya guardado devuelve el mismo cuento sin generar otro", async () => {
    await (await generate(ID)).text();
    expect(await (await generate(ID)).text()).toContain(`"done":true,"id":"${ID}"`);
    expect(generated.count).toBe(1);
    expect(db.rows.size).toBe(1);
  });

  it("dos peticiones simultáneas del mismo intento guardan un solo cuento", async () => {
    const texts = await Promise.all([generate(ID), generate(ID)].map(async (r) => (await r).text()));
    for (const text of texts) expect(text).toContain(`"done":true,"id":"${ID}"`);
    expect(db.rows.size).toBe(1);
  });

  it("no entrega el cuento de otra familia con el mismo id", async () => {
    db.rows.set(ID, { id: ID, profile_id: "otra" });
    const text = await (await generate(ID)).text();
    expect(text).toContain("error");
    expect(text).not.toContain("done");
  });

  it("termina y guarda el cuento aunque el navegador se desconecte", async () => {
    let release = () => {};
    generated.gate = new Promise((r) => (release = r));
    const res = await generate(ID);
    await res.body!.cancel();
    release();
    await vi.waitFor(() => expect(db.rows.has(ID)).toBe(true));
  });

  it("sigue aceptando peticiones sin id (páginas abiertas antes de actualizar)", async () => {
    expect(await (await generate()).text()).toContain('"done":true');
    expect(db.rows.size).toBe(1);
  });

  it("anota una vez el cuento rechazado, sin texto ni perfil", async () => {
    review.result = { apto: false };
    expect(await (await generate(ID)).text()).toContain("error");
    expect(failures.rows).toEqual([
      { id: expect.any(String), reason: "rejected", language: "español", genre: "Humor" },
    ]);
  });

  it("si el revisor no responde, lo anota como error", async () => {
    review.result = { apto: false, unavailable: true };
    await (await generate(ID)).text();
    expect(failures.rows).toMatchObject([{ reason: "error" }]);
  });

  it("no anota nada si el cuento se crea", async () => {
    await (await generate(ID)).text();
    expect(failures.rows).toEqual([]);
  });
});
