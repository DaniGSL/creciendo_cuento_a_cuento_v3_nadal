import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  replies: [] as string[],
  requests: [] as string[],
  generateImage: vi.fn(async () => ({ mimeType: "image/png", bytes: new Uint8Array([1]) })),
  updates: [] as Record<string, unknown>[],
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      create: async (body: { messages: { content: string }[] }) => {
        mocks.requests.push(body.messages[0].content);
        return { content: [{ type: "text", text: mocks.replies.shift() ?? "NONE" }] };
      },
    };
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

import { CALM_REQUEST } from "@/lib/cover/prompt";
import { generateStoryCover, regenerateStoryCover } from "@/lib/cover/service";

const CALM = "A calm beach at sunset with soft golden light.";

describe("cuando Claude duda o no da escena", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    mocks.replies = [];
    mocks.requests.length = 0;
    mocks.generateImage.mockClear();
    mocks.updates.length = 0;
  });

  it("con escena normal, no deja marca", async () => {
    mocks.replies = ["A friendly green dragon rests on a sunny beach."];
    expect(await generateStoryCover("s1")).toBe(true);
    expect(mocks.updates.at(-1)).toMatchObject({ cover_prompt: "A friendly green dragon rests on a sunny beach." });
  });

  it("si duda, dibuja el paisaje, lo marca y no envía la marca a Google", async () => {
    mocks.replies = [`CALM: ${CALM}`];
    expect(await generateStoryCover("s1")).toBe(true);
    expect(mocks.generateImage).toHaveBeenCalledWith(expect.stringContaining(`Scene: ${CALM}`));
    expect(mocks.updates.at(-1)).toMatchObject({ cover_status: "ready", cover_prompt: `CALM: ${CALM}` });
  });

  it.each(["NONE", "I can't describe this story.", "Sorry, this is not suitable."])(
    "si no da escena (%s), le pide solo el paisaje del cuento",
    async (refusal) => {
      mocks.replies = [refusal, CALM];
      expect(await generateStoryCover("s1")).toBe(true);
      expect(mocks.requests[1]).toContain(CALM_REQUEST);
      expect(mocks.updates.at(-1)).toMatchObject({ cover_status: "ready", cover_prompt: `CALM: ${CALM}` });
    }
  );

  it("si tampoco da el paisaje, queda sin portada y anotado", async () => {
    mocks.replies = ["NONE", "NONE"];
    expect(await generateStoryCover("s1")).toBe(false);
    expect(mocks.generateImage).not.toHaveBeenCalled();
    expect(mocks.updates.at(-1)).toMatchObject({ cover_status: "failed", cover_prompt: "NONE" });
  });

  it("al rehacer, conserva la portada anterior y avisa", async () => {
    mocks.replies = ["NONE"];
    expect(await regenerateStoryCover("s1", "p1", "algo inadecuado")).toMatchObject({ ok: false, reason: "unsafe" });
    expect(mocks.requests).toHaveLength(1);
    expect(mocks.generateImage).not.toHaveBeenCalled();
    expect(mocks.updates.at(-1)).toMatchObject({ cover_status: "ready" });
    expect(mocks.updates.at(-1)).not.toHaveProperty("cover_prompt");
  });
});
