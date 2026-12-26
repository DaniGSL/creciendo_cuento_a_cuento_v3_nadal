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
import { signAdminToken } from "@/lib/auth/jwt";
import { proxy } from "@/proxy";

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

describe("entrada al panel", () => {
  const visit = (path: string, token?: string) =>
    proxy(new NextRequest(`http://localhost${path}`, token ? { headers: { cookie: `ccc_admin=${token}` } } : {}));
  const target = async (path: string, token?: string) => (await visit(path, token)).headers.get("location");

  it("con la sesión abierta no vuelve a pedir la clave", async () => {
    const token = await signAdminToken();
    expect(await target("/admin/login", token)).toBe("http://localhost/admin");
    expect(await target("/admin", token)).toBeNull();
  });

  it("sin sesión, o si ha caducado, pide la clave", async () => {
    const expired = await signAdminToken(-60);
    for (const token of [undefined, expired]) {
      expect(await target("/admin", token)).toBe("http://localhost/admin/login");
      expect(await target("/admin/login", token)).toBeNull();
    }
  });
});
