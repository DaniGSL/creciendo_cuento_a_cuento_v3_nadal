import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeJwt } from "jose";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth/attempts", async (original) => ({
  ...(await original<typeof import("@/lib/auth/attempts")>()),
  getLockout: async () => 0,
  registerFailure: async () => 0,
  clearFailures: async () => {},
}));

import { POST } from "@/app/api/admin/login/route";

const login = (body: object) =>
  POST(new NextRequest("http://localhost/api/admin/login", { method: "POST", body: JSON.stringify(body) }));

describe("sesión de administrador", () => {
  beforeEach(() => vi.stubEnv("ADMIN_SECRET_CODE", "CLAVE-DE-PRUEBA"));

  it.each([
    ["8 horas si no se marca la casilla", {}, 8 * 3600],
    ["30 días si se marca", { remember: true }, 30 * 86400],
  ])("dura %s", async (_, extra, seconds) => {
    const cookie = (await login({ code: "clave-de-prueba", ...extra })).cookies.get("ccc_admin")!;
    const { iat, exp } = decodeJwt(cookie.value);
    expect(cookie).toMatchObject({ maxAge: seconds, httpOnly: true });
    expect(exp! - iat!).toBe(seconds);
  });

  it("no abre sesión con una clave incorrecta, aunque se marque", async () => {
    const res = await login({ code: "OTRA-CLAVE", remember: true });
    expect(res.status).toBe(401);
    expect(res.cookies.get("ccc_admin")).toBeUndefined();
  });
});
