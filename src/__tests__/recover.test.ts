import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptLabel } from "@/lib/auth/hash";
import { registerLabel } from "@/lib/families/register";

/** Tablas en memoria con la parte de supabase-js que usa la recuperación. */
type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
const PRIMARY_KEY: Record<string, string> = { access_codes: "code", edit_unlock_attempts: "key" };

function query(table: string) {
  const filters: ((row: Row) => boolean)[] = [];
  let action: "select" | "insert" | "delete" = "select";
  let inserted: Row = {};
  let range: [number, number] | null = null;
  const run = () => {
    const rows = db[table];
    if (action === "insert") {
      const pk = PRIMARY_KEY[table];
      if (rows.some((r) => r[pk] === inserted[pk])) return { data: null, error: { code: "23505" } };
      rows.push(inserted);
      return { data: null, error: null };
    }
    const found = rows.filter((r) => filters.every((f) => f(r)));
    if (action === "delete") db[table] = rows.filter((r) => !found.includes(r));
    return { data: range ? found.slice(range[0], range[1] + 1) : found, error: null };
  };
  const builder = {
    select: () => builder,
    order: () => builder,
    insert: (row: Row) => ((action = "insert"), (inserted = row), builder),
    delete: () => ((action = "delete"), builder),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), builder),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), builder),
    range: (a: number, b: number) => ((range = [a, b]), builder),
    then: (resolve: (v: unknown) => void) => setTimeout(() => resolve(run()), 0),
  };
  return builder;
}

vi.mock("@/lib/supabase/server", () => ({ createServerClient: () => ({ from: query }) }));

const { POST } = await import("@/app/api/auth/recover/route");

const recover = (bed: string, word: string, ip = "1.1.1.1") =>
  POST(
    new Request("http://localhost/api/auth/recover", {
      method: "POST",
      headers: { "x-forwarded-for": ip },
      body: JSON.stringify({ bed, word }),
    }) as Parameters<typeof POST>[0]
  );

const addCode = (code: string, bed: string, word: string, is_active = true) =>
  db.access_codes.push({ code, label: encryptLabel(registerLabel({ bed, word })), is_active });

beforeEach(() => {
  process.env.LABEL_ENCRYPTION_KEY = "ab".repeat(32);
  db.access_codes = [];
  db.edit_unlock_attempts = [];
  addCode("LUNA-MAR-SOL-1111", "12B", "Camión");
});

describe("POST /api/auth/recover", () => {
  it("returns the code for the same bed and word, ignoring case and accents", async () => {
    const res = await recover("12 b", "camion");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: "LUNA-MAR-SOL-1111" });
    expect(db.edit_unlock_attempts).toHaveLength(0);
  });

  it("answers the same for a wrong bed, a wrong word, an inactive code or a repeated pair", async () => {
    addCode("GATO-MAR-SOL-2222", "7", "tambor", false);
    addCode("GATO-MAR-SOL-3333", "8", "tambor");
    addCode("GATO-MAR-SOL-4444", "8", "tambor");
    db.access_codes.push({ code: "ADMIN", label: null, is_active: true });
    for (const [bed, word] of [["13", "camion"], ["12B", "tambor"], ["7", "tambor"], ["8", "tambor"]]) {
      const res = await recover(bed, word);
      expect(res.status, bed).toBe(404);
      expect(await res.json()).toEqual({ error: "not_found" });
    }
  });

  it("locks the bed after 5 failures even from different connections", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await recover("12B", "fallo", `2.2.2.${i}`)).status).toBe(404);
    }
    expect((await recover("12B", "camion", "3.3.3.3")).status).toBe(429);
  });

  it("does not let simultaneous requests exceed the limits", async () => {
    const sameBed = await Promise.all(
      Array.from({ length: 30 }, (_, i) => recover("12B", "fallo", `4.4.4.${i}`))
    );
    expect(sameBed.filter((r) => r.status === 404)).toHaveLength(5);
    const sameIp = await Promise.all(
      Array.from({ length: 30 }, (_, i) => recover(String(100 + i), "fallo", "5.5.5.5"))
    );
    expect(sameIp.filter((r) => r.status === 404)).toHaveLength(10);
  });
});
