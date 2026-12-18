import { describe, it, expect, vi, afterEach } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("SAGAS_ENABLED", () => {
  it("está desactivado por defecto en la campaña", async () => {
    vi.stubEnv("NEXT_PUBLIC_SAGAS_ENABLED", "");
    const { SAGAS_ENABLED } = await import("@/lib/features");
    expect(SAGAS_ENABLED).toBe(false);
  });

  it("se reactiva con NEXT_PUBLIC_SAGAS_ENABLED=true", async () => {
    vi.stubEnv("NEXT_PUBLIC_SAGAS_ENABLED", "true");
    const { SAGAS_ENABLED } = await import("@/lib/features");
    expect(SAGAS_ENABLED).toBe(true);
  });
});
