import { describe, it, expect, afterEach, vi } from "vitest";
import {
  aggregateAnthropic,
  aggregateVercel,
  anthropicLabel,
  fetchAnthropicCosts,
  fetchVercelCosts,
  fetchResendUsage,
} from "@/lib/costs/providers";
import { combineDays, daysBetween, estimateGoogle } from "@/lib/costs/summary";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Anthropic cost_report", () => {
  const buckets = [
    {
      starting_at: "2026-12-16T00:00:00Z",
      results: [
        { amount: "150.5", model: "claude-sonnet-4-6" },
        { amount: "20", model: "claude-haiku-4-5" },
      ],
    },
    { starting_at: "2026-12-17T00:00:00Z", results: [{ amount: "100", model: "claude-sonnet-4-6" }] },
  ];

  it("pasa de céntimos a dólares y agrupa por día y por uso", () => {
    const r = aggregateAnthropic(buckets);
    expect(r.total).toBeCloseTo(2.705, 4);
    expect(r.byDay).toEqual({ "2026-12-16": 1.705, "2026-12-17": 1 });
    expect(r.breakdown[0]).toEqual({ label: "Generación de cuentos (Sonnet)", amount: 2.505 });
    expect(r.breakdown[1].label).toMatch(/Haiku/);
  });

  it("filtra por espacio de trabajo si se indica", () => {
    const r = aggregateAnthropic(
      [{ starting_at: "2026-12-16T00:00:00Z", results: [
        { amount: "100", model: "claude-sonnet-4-6", workspace_id: "wrkspc_a" },
        { amount: "300", model: "claude-sonnet-4-6", workspace_id: null },
      ] }],
      "wrkspc_a"
    );
    expect(r.total).toBe(1);
    expect(anthropicLabel(null)).toMatch(/Otros/);
  });

  it("sin clave de administración no llama a la API", async () => {
    vi.stubEnv("ANTHROPIC_ADMIN_API_KEY", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const r = await fetchAnthropicCosts("2026-12-16", "2026-12-17");
    expect(r.total).toBeNull();
    expect(r.note).toMatch(/ANTHROPIC_ADMIN_API_KEY/);
    expect(f).not.toHaveBeenCalled();
  });

  it("pagina y manda la clave solo en la cabecera", async () => {
    vi.stubEnv("ANTHROPIC_ADMIN_API_KEY", "sk-ant-admin01-test");
    const f = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [buckets[0]], has_more: true, next_page: "p2" })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [buckets[1]], has_more: false, next_page: null })));
    vi.stubGlobal("fetch", f);
    const r = await fetchAnthropicCosts("2026-12-16", "2026-12-17");
    expect(r.total).toBeCloseTo(2.705, 4);
    expect(f).toHaveBeenCalledTimes(2);
    const url1 = String(f.mock.calls[0][0]);
    expect(url1).toContain("/v1/organizations/cost_report");
    expect(url1).toContain("ending_at=2026-12-18T00%3A00%3A00Z");
    expect(url1).not.toContain("sk-ant");
    expect(String(f.mock.calls[1][0])).toContain("page=p2");
    expect(f.mock.calls[0][1].headers["x-api-key"]).toBe("sk-ant-admin01-test");
  });

  it("explica el error si la clave no vale", async () => {
    vi.stubEnv("ANTHROPIC_ADMIN_API_KEY", "sk-ant-api03-normal");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    const r = await fetchAnthropicCosts("2026-12-16", "2026-12-17");
    expect(r.total).toBeNull();
    expect(r.note).toMatch(/sk-ant-admin01/);
  });
});

describe("Vercel billing charges", () => {
  const jsonl = [
    JSON.stringify({ BilledCost: "0.5", ChargePeriodStart: "2026-12-16T08:00:00.000Z", ServiceName: "Function Duration", Tags: { ProjectId: "prj_v3" } }),
    JSON.stringify({ BilledCost: 2, ChargePeriodStart: "2026-12-16T08:00:00.000Z", ServiceName: "Function Duration", Tags: { ProjectId: "prj_otro" } }),
    JSON.stringify({ BilledCost: 0.25, ChargePeriodStart: "2026-12-17T08:00:00.000Z", ServiceName: "Edge Requests" }),
    "",
    "no es json",
  ].join("\n");

  it("suma solo los cargos del proyecto y los de equipo sin proyecto", () => {
    const r = aggregateVercel(jsonl, "prj_v3");
    expect(r.total).toBe(0.75);
    expect(r.byDay).toEqual({ "2026-12-16": 0.5, "2026-12-17": 0.25 });
  });

  it("sin token no llama a la API", async () => {
    vi.stubEnv("BILLING_VERCEL_TOKEN", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const r = await fetchVercelCosts("2026-12-16", "2026-12-17");
    expect(r.total).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("respuesta vacía = 0 $ (plan gratuito)", async () => {
    vi.stubEnv("BILLING_VERCEL_TOKEN", "tok");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("")));
    const r = await fetchVercelCosts("2026-12-16", "2026-12-17");
    expect(r.total).toBe(0);
    expect(r.note).toMatch(/sin cargos/);
  });
});

describe("Resend usage", () => {
  it("lee emails usados y límite mensual", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      object: "usage",
      emails: { monthly: { used: 12, limit: 3000, resets_at: "2027-01-01T00:00:00Z" } },
    }))));
    const r = await fetchResendUsage();
    expect(r).toMatchObject({ monthlyUsed: 12, monthlyLimit: 3000 });
  });

  it("clave de solo envío: lo explica", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    const r = await fetchResendUsage();
    expect(r.monthlyUsed).toBeNull();
    expect(r.note).toMatch(/acceso completo/);
  });
});

describe("estimación de Google y totales por día", () => {
  it("cuenta una imagen por portada lista", () => {
    const g = estimateGoogle(["2026-12-16T10:00:00Z", "2026-12-16T11:00:00Z", "2026-12-17T09:00:00Z"], 0.0672);
    expect(g.images).toBe(3);
    expect(g.total).toBeCloseTo(0.2016, 4);
    expect(g.byDay["2026-12-16"]).toBeCloseTo(0.1344, 4);
    expect(g.note).toMatch(/Estimación/);
  });

  it("rellena los días sin gasto y suma proveedores", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    const days = combineDays("2026-12-16", "2026-12-18", {
      anthropic: { "2026-12-16": 1 },
      google: { "2026-12-16": 0.2, "2026-12-18": 0.1 },
      vercel: {},
    });
    expect(days).toHaveLength(3);
    expect(days[0].total).toBeCloseTo(1.2, 4);
    expect(days[1].total).toBe(0);
    expect(days[2]).toMatchObject({ google: 0.1, total: 0.1 });
  });
});
