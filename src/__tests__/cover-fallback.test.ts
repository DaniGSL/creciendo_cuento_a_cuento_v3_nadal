import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  reply: "NONE",
  generateImage: vi.fn(async () => ({ mimeType: "image/png", bytes: new Uint8Array([1]) })),
  updates: [] as Record<string, unknown>[],
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: async () => ({ content: [{ type: "text", text: mocks.reply }] }) };
  },
}));

vi.mock("@/lib/cover/gemini", () => ({
  isCoverGenerationEnabled: () => true,
  generateImage: mocks.generateImage,
}));

vi.mock("@/lib/supabase/server", () => {
  const story = {
    id: "s1", profile_id: "p1", title: "T", content: "C", characters: [],
    cover_path: "p1/old.png", cover_status: "ready", cover_attempts: 1, cover_updated_at: null,
  };
  // Cadena mínima de Supabase: cada filtro devuelve la misma cadena.
  const chain = {
    select: () => chain,
    eq: () => chain,
    single: async () => ({ data: story, error: null }),
    update: (fields: Record<string, unknown>) => {
      mocks.updates.push(fields);
      return chain;
    },
    then: (resolve: (v: unknown) => void) => resolve({ data: [{ id: "s1" }], error: null }),
  };
  return {
    createServerClient: () => ({
      rpc: async () => ({ data: true, error: null }),
      from: () => chain,
      storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({}) }) },
    }),
  };
});

import { FALLBACK_SCENE } from "@/lib/cover/prompt";
import { generateStoryCover, regenerateStoryCover } from "@/lib/cover/service";

describe("cuando Claude responde NONE", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    mocks.reply = "NONE";
    mocks.generateImage.mockClear();
    mocks.updates.length = 0;
  });

  it.each(["NONE", "I can't describe this story.", "Sorry, this is not suitable."])("un cuento nuevo usa la escena de reserva: %s", async (reply) => {
    mocks.reply = reply;
    expect(await generateStoryCover("s1")).toBe(true);
    expect(mocks.generateImage).toHaveBeenCalledWith(expect.stringContaining(FALLBACK_SCENE));
    expect(mocks.updates.at(-1)).toMatchObject({ cover_status: "ready", cover_prompt: FALLBACK_SCENE });
  });

  it("si hay escena, no usa la de reserva", async () => {
    mocks.reply = "A friendly green dragon rests on a sunny beach.";
    expect(await generateStoryCover("s1")).toBe(true);
    expect(mocks.generateImage).toHaveBeenCalledWith(expect.stringContaining(mocks.reply));
    expect(mocks.generateImage).not.toHaveBeenCalledWith(expect.stringContaining(FALLBACK_SCENE));
  });

  it("al rehacer, conserva la portada anterior y avisa", async () => {
    expect(await regenerateStoryCover("s1", "p1", "algo inadecuado")).toMatchObject({ ok: false, reason: "unsafe" });
    expect(mocks.generateImage).not.toHaveBeenCalled();
    expect(mocks.updates.at(-1)).toMatchObject({ cover_status: "ready" });
  });
});
