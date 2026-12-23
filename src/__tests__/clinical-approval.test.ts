import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import type { ReviewResult } from "@/lib/claude/reviewer";

/** Tablas en memoria con la parte de supabase-js que usan estas rutas. */
type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
const state = vi.hoisted(() => ({
  editor: true,
  review: { apto: false, motivo: "habla de la muerte" } as ReviewResult,
  failTable: "",
}));

function query(table: string) {
  const filters: ((row: Row) => boolean)[] = [];
  let action: "select" | "insert" | "update" | "delete" = "select";
  let values: Row = {};
  let one = false;
  const run = () => {
    if (action !== "select" && table === state.failTable) return { data: null, error: { code: "X" } };
    const rows = (db[table] ??= []);
    if (action === "insert") {
      const pk = table === "edit_unlock_attempts" ? "key" : "id";
      const row = { [pk]: crypto.randomUUID(), ...values };
      if (rows.some((r) => r[pk] === row[pk])) return { data: null, error: { code: "23505" } };
      rows.push(row);
      return { data: one ? row : [row], error: null };
    }
    const found = rows.filter((r) => filters.every((f) => f(r)));
    if (action === "delete") db[table] = rows.filter((r) => !found.includes(r));
    if (action === "update") found.forEach((r) => Object.assign(r, values));
    return { data: one ? (found[0] ?? null) : found, error: null };
  };
  const builder = {
    select: () => builder,
    insert: (row: Row) => ((action = "insert"), (values = row), builder),
    update: (row: Row) => ((action = "update"), (values = row), builder),
    delete: () => ((action = "delete"), builder),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), builder),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), builder),
    single: () => ((one = true), builder),
    maybeSingle: () => ((one = true), builder),
    then: (resolve: (v: unknown) => void) => setTimeout(() => resolve(run()), 0),
  };
  return builder;
}

const PROFILE = "11111111-1111-4111-8111-111111111111";
const STORY = "22222222-2222-4222-8222-222222222222";
const KEY = "clave-clinica-de-prueba";

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => {},
}));
vi.mock("@/lib/supabase/server", () => ({ createServerClient: () => ({ from: query }) }));
vi.mock("@/lib/auth/session", () => ({ requireSession: async () => ({ profileId: PROFILE }) }));
vi.mock("@/lib/auth/editor", () => ({ hasEditorAccess: async () => state.editor }));
vi.mock("@/lib/claude/reviewer", () => ({
  reviewStory: async () => state.review,
  summarizeStory: async () => "resumen",
}));
vi.mock("@/lib/claude/client", () => ({
  STORY_MODEL: "m",
  STORY_MAX_TOKENS: 1,
  getAnthropicClient: () => ({
    messages: {
      stream: async function* () {
        yield { type: "content_block_delta", delta: { type: "text_delta", text: "La estrella\nLa abuela ya no está." } };
      },
    },
  }),
}));

const { POST: generate } = await import("@/app/api/generate-story/route");
const { PUT: edit } = await import("@/app/api/stories/[id]/edit/route");
const { POST: approve } = await import("@/app/api/profesionales/aprobacion-clinica/route");
const { readClinicalPermit, clinicalPermit } = await import("@/lib/auth/clinical");
const { decryptLabel } = await import("@/lib/auth/hash");

const request = (body: unknown, ip = "1.1.1.1") =>
  new Request("http://x", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
    body: JSON.stringify(body),
  }) as NextRequest;

/** Genera un cuento que el revisor rechaza y devuelve el aviso final. */
async function rejectedGeneration() {
  const res = await generate(
    request({
      characters: [{ name: "Nil", description: "Un niño" }],
      genre: "Fábula",
      language: "español",
      readingLevel: "infantil",
    })
  );
  const line = (await res.text()).split("\n\n").find((l) => l.includes('"error"'))!;
  return JSON.parse(line.replace("data: ", ""));
}
const rejectedEdit = async (content = "Texto sobre el duelo") =>
  (
    await edit(request({ title: "Nuevo título", content }), { params: Promise.resolve({ id: STORY }) })
  ).json();

const send = (permit: string, extra: object = {}, ip?: string) =>
  approve(
    request({ permit, key: KEY, justification: "Revisado por psicología", confirmed: true, ...extra }, ip)
  );

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  process.env.CLINICAL_APPROVAL_KEY = KEY;
  process.env.PROFESSIONAL_EDIT_PASSWORD = "otra";
  state.editor = true;
  state.review = { apto: false, motivo: "habla de la muerte" };
  state.failTable = "";
  for (const table of Object.keys(db)) delete db[table];
  db.stories = [
    { id: STORY, profile_id: PROFILE, title: "Original", content: "Texto original", language: "español", reading_level: "infantil", summary: null },
  ];
  db.clinical_approvals = [];
});

describe("quién puede aprobar un cuento rechazado", () => {
  it("una familia recibe solo el aviso, sin el texto ni el permiso", async () => {
    state.editor = false;
    const event = await rejectedGeneration();
    expect(event.error).toBeTruthy();
    expect(event).not.toHaveProperty("rejection");
  });

  it("no se ofrece si el revisor no responde", async () => {
    state.review = { apto: false, motivo: "no disponible", unavailable: true };
    expect(await rejectedGeneration()).not.toHaveProperty("rejection");
    expect((await rejectedEdit()).permit).toBeNull();
  });

  it.each([undefined, "otra"])("no se ofrece sin una clave propia (%s)", async (key) => {
    if (key) process.env.CLINICAL_APPROVAL_KEY = key;
    else delete process.env.CLINICAL_APPROVAL_KEY;
    expect((await rejectedEdit()).permit).toBeNull();
    expect((await send("x", { key: key ?? "x" })).status).toBe(503);
  });

  it("sin el modo profesional no se guarda aunque se tenga permiso y clave", async () => {
    const { permit } = await rejectedEdit();
    state.editor = false;
    expect((await send(permit)).status).toBe(403);
    expect(db.stories[0].content).toBe("Texto original");
  });

  it("el permiso no vale para otro perfil ni si se altera", async () => {
    const { permit } = await rejectedEdit();
    expect(await readClinicalPermit(permit, PROFILE)).not.toBeNull();
    expect(await readClinicalPermit(permit, STORY)).toBeNull();
    expect((await send(permit.slice(0, -4) + "AAAA")).status).toBe(410);
  });

  it("un texto apto nunca recibe permiso", async () => {
    const draft = { kind: "edit" as const, id: STORY, story: { title: "a", content: "b" } };
    expect(await clinicalPermit(PROFILE, { apto: true }, draft)).toBeNull();
  });
});

describe("aprobar con la clave clínica", () => {
  it("guarda el cuento generado y lo anota cifrado", async () => {
    const { rejection } = await rejectedGeneration();
    expect(rejection).toMatchObject({ title: "La estrella", motivo: "habla de la muerte" });
    expect(db.stories).toHaveLength(1);

    const res = await send(rejection.permit);
    expect(res.status).toBe(200);
    const { story } = await res.json();
    expect(db.stories[1]).toMatchObject({
      id: story.id,
      profile_id: PROFILE,
      content: "La abuela ya no está.",
      genre: "Fábula",
      reading_time: 1,
      summary: "resumen",
    });

    const [record] = db.clinical_approvals;
    expect(record).toMatchObject({ story_id: story.id, source: "generate" });
    expect(JSON.stringify(record)).not.toContain("psicología");
    expect(decryptLabel(record.title_enc as string)).toBe("La estrella");
    expect(decryptLabel(record.reason_enc as string)).toBe("habla de la muerte");
    expect(decryptLabel(record.justification_enc as string)).toBe("Revisado por psicología");
  });

  it("guarda la edición: solo el texto que vio el revisor", async () => {
    const { permit } = await rejectedEdit();
    expect(db.stories[0].content).toBe("Texto original");
    expect((await send(permit, { content: "otro texto" })).status).toBe(200);
    expect(db.stories[0]).toMatchObject({ title: "Nuevo título", content: "Texto sobre el duelo" });
    expect(db.clinical_approvals[0]).toMatchObject({ story_id: STORY, source: "edit" });
  });

  it("enviarlo dos veces no duplica ni el cuento ni el registro", async () => {
    const { rejection } = await rejectedGeneration();
    const first = await (await send(rejection.permit)).json();
    const second = await (await send(rejection.permit)).json();
    expect(second.story.id).toBe(first.story.id);
    expect(db.stories).toHaveLength(2);
    expect(db.clinical_approvals).toHaveLength(1);
  });

  it.each([{ confirmed: false }, { justification: "  " }])("exige confirmar y justificar (%o)", async (extra) => {
    const { permit } = await rejectedEdit();
    expect((await send(permit, extra)).status).toBe(400);
  });

  it("se bloquea tras 5 claves incorrectas, también con la buena y desde otra conexión", async () => {
    const { permit } = await rejectedEdit();
    for (let i = 0; i < 5; i++) expect((await send(permit, { key: "mala" })).status).toBe(401);
    const res = await send(permit, {}, "2.2.2.2");
    expect(res.status).toBe(429);
    expect((await res.json()).minutes).toBeGreaterThan(0);
    expect(db.stories[0].content).toBe("Texto original");
  });

  it("si no se puede anotar, no se guarda; y si no se guarda, no queda anotado", async () => {
    const { permit } = await rejectedEdit();
    state.failTable = "clinical_approvals";
    expect((await send(permit)).status).toBe(500);
    expect(db.stories[0].content).toBe("Texto original");
    state.failTable = "stories";
    expect((await send(permit)).status).toBe(500);
    expect(db.clinical_approvals).toHaveLength(0);
  });
});
