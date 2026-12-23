import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashCode } from "@/lib/auth/hash";

/** Tablas en memoria con la parte de supabase-js que usa el interruptor. */
type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
let failingTable: string | null = null;

vi.mock("@/lib/auth/admin", () => ({ requireAdmin: async () => {} }));
vi.mock("@/lib/supabase/server", () => ({
  createServerClient: () => ({
    from: (table: string) => ({
      update: (values: Row) => ({
        eq: async (key: string, value: unknown) => {
          if (table === failingTable) return { error: { message: "fallo" } };
          db[table].filter((r) => r[key] === value).forEach((r) => Object.assign(r, values));
          return { error: null };
        },
      }),
    }),
  }),
}));

const { PATCH } = await import("@/app/api/admin/codes/[code]/route");

const CODE = "LUNA-MAR-SOL-1111";
const OTHER = "GATO-MAR-SOL-2222";

const toggle = (code: string, is_active: boolean) =>
  PATCH(
    new Request("http://localhost/api/admin/codes/x", {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    }) as Parameters<typeof PATCH>[0],
    { params: Promise.resolve({ code }) }
  );

beforeEach(() => {
  failingTable = null;
  // El otro código está desactivado: nada de lo que se haga con CODE debe tocarlo
  db.access_codes = [
    { code: CODE, is_active: true },
    { code: OTHER, is_active: false },
  ];
  db.profiles = [
    { code_hash: hashCode(CODE), is_active: true },
    { code_hash: hashCode(OTHER), is_active: false },
  ];
});

const state = () => [db.access_codes, db.profiles].map((rows) => rows.map((r) => r.is_active));

describe("PATCH /api/admin/codes/[code]", () => {
  it("deactivates and reactivates the code together with its profile only", async () => {
    expect((await toggle(CODE, false)).status).toBe(200);
    expect(state()).toEqual([[false, false], [false, false]]);

    expect((await toggle(CODE, true)).status).toBe(200);
    expect(state()).toEqual([[true, false], [true, false]]);
  });

  it("works for a code that has never been used", async () => {
    db.profiles = [];
    expect((await toggle(CODE, true)).status).toBe(200);
  });

  it("reports an error if the profile could not be updated", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    failingTable = "profiles";
    expect((await toggle(CODE, true)).status).toBe(500);
  });
});
