/**
 * providers.ts — Lee el gasto real de cada proveedor desde sus APIs oficiales.
 * Solo servidor: usa claves que nunca se envían al navegador.
 *
 *  · Anthropic: Admin API, GET /v1/organizations/cost_report (coste real en
 *    USD por día). Necesita una clave de administración (sk-ant-admin01-…),
 *    distinta de la que genera los cuentos: ANTHROPIC_ADMIN_API_KEY.
 *    https://platform.claude.com/docs/en/manage-claude/usage-cost-api
 *  · Vercel: GET /v1/billing/charges (FOCUS, coste real por día).
 *    Necesita un token de Vercel: BILLING_VERCEL_TOKEN.
 *    https://vercel.com/docs/rest-api/billing/list-focus-billing-charges
 *  · Resend: GET /usage (emails enviados y límite del plan; no da euros).
 *    https://resend.com/docs/api-reference/usage/retrieve-usage
 *  · Google (Nano Banana): la API de Gemini NO ofrece el gasto por API (solo
 *    el panel de AI Studio), así que se estima: portadas generadas × precio
 *    publicado por imagen. Ver estimateGoogle() en summary.ts.
 *  · Supabase: no tiene API pública de facturación; está en el plan Free.
 *
 * Nada de esto se ejecuta al generar cuentos: solo cuando un administrador
 * abre la página de gastos, así que no afecta a la velocidad de generación.
 */

export type DayMap = Record<string, number>; // "YYYY-MM-DD" → USD

export interface ProviderResult {
  /** Gasto total del período en USD, o null si no hay datos. */
  total: number | null;
  /** Gasto por día (USD). */
  byDay: DayMap;
  /** Desglose (p. ej. por modelo). */
  breakdown: { label: string; amount: number }[];
  /** Mensaje para el administrador si no está configurado o falla. */
  note?: string;
}

const TIMEOUT_MS = 20_000;

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

/** Suma de un día al formato YYYY-MM-DD (UTC). */
export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const round = (n: number) => Math.round(n * 10000) / 10000;

// ─── Anthropic ───────────────────────────────────────────────────────────────

/** Nombre legible para cada modelo de la app. */
export function anthropicLabel(model: string | null | undefined): string {
  if (!model) return "Otros (Anthropic)";
  if (/sonnet/i.test(model)) return "Generación de cuentos (Sonnet)";
  if (/haiku/i.test(model)) return "Revisor, resúmenes y escena de portada (Haiku)";
  return model;
}

interface CostBucket {
  starting_at: string;
  results: { amount: string; model?: string | null; workspace_id?: string | null }[];
}

/** Agrega las páginas del cost_report. amount viene en céntimos de USD. */
export function aggregateAnthropic(buckets: CostBucket[], workspaceId?: string): ProviderResult {
  const byDay: DayMap = {};
  const byLabel = new Map<string, number>();
  let total = 0;
  for (const b of buckets) {
    const day = b.starting_at.slice(0, 10);
    for (const r of b.results ?? []) {
      if (workspaceId && (r.workspace_id ?? "default") !== workspaceId) continue;
      const usd = Number(r.amount) / 100;
      if (!Number.isFinite(usd)) continue;
      total += usd;
      byDay[day] = (byDay[day] ?? 0) + usd;
      const label = anthropicLabel(r.model);
      byLabel.set(label, (byLabel.get(label) ?? 0) + usd);
    }
  }
  for (const k of Object.keys(byDay)) byDay[k] = round(byDay[k]);
  return {
    total: round(total),
    byDay,
    breakdown: [...byLabel.entries()]
      .map(([label, amount]) => ({ label, amount: round(amount) }))
      .sort((a, b) => b.amount - a.amount),
  };
}

export async function fetchAnthropicCosts(from: string, to: string): Promise<ProviderResult> {
  const key = process.env.ANTHROPIC_ADMIN_API_KEY?.trim();
  if (!key) {
    return {
      total: null, byDay: {}, breakdown: [],
      note: "Falta la clave de administración de Anthropic (ANTHROPIC_ADMIN_API_KEY).",
    };
  }
  const workspaceId = process.env.ANTHROPIC_COST_WORKSPACE_ID?.trim() || undefined;

  const buckets: CostBucket[] = [];
  let page: string | null = null;
  try {
    for (let i = 0; i < 24; i++) {
      const params = new URLSearchParams({
        starting_at: `${from}T00:00:00Z`,
        ending_at: `${addDays(to, 1)}T00:00:00Z`,
        bucket_width: "1d",
        limit: "31",
      });
      params.append("group_by[]", "description");
      if (workspaceId) params.append("group_by[]", "workspace_id");
      if (page) params.set("page", page);

      const res = await fetchWithTimeout(
        `https://api.anthropic.com/v1/organizations/cost_report?${params}`,
        { headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } }
      );
      if (!res.ok) {
        const detail = (await res.text().catch(() => "")).slice(0, 200);
        console.error("costs: Anthropic cost_report", res.status, detail);
        return {
          total: null, byDay: {}, breakdown: [],
          note:
            res.status === 401 || res.status === 403
              ? "Anthropic ha rechazado la clave de administración. Revisa que sea una clave sk-ant-admin01-…"
              : `Anthropic no ha respondido bien (error ${res.status}). Prueba más tarde.`,
        };
      }
      const json = (await res.json()) as { data?: CostBucket[]; has_more?: boolean; next_page?: string | null };
      buckets.push(...(json.data ?? []));
      if (!json.has_more || !json.next_page) break;
      page = json.next_page;
    }
  } catch (e) {
    console.error("costs: Anthropic", e);
    return { total: null, byDay: {}, breakdown: [], note: "No se ha podido contactar con Anthropic." };
  }

  return {
    ...aggregateAnthropic(buckets, workspaceId),
    note: "Dato real de Anthropic. Se actualiza por días: el día de hoy aún no aparece.",
  };
}

// ─── Vercel ──────────────────────────────────────────────────────────────────

/** Ids de la cuenta de Dani (no son secretos). Se pueden cambiar por env. */
const DEFAULT_VERCEL_TEAM_ID = "team_8ocMMTlhz0IRJKcMOhvATn2n";
const DEFAULT_VERCEL_PROJECT_ID = "prj_A57Wmwb549wBOSuZHOA44JT3i2mu";

interface FocusCharge {
  BilledCost?: number | string;
  ChargePeriodStart?: string;
  ServiceName?: string;
  Tags?: Record<string, string> | string | null;
}

function projectOf(tags: FocusCharge["Tags"]): string | null {
  if (!tags) return null;
  let obj: Record<string, string> | null = null;
  if (typeof tags === "string") {
    try { obj = JSON.parse(tags); } catch { return null; }
  } else obj = tags;
  return obj?.ProjectId ?? obj?.projectId ?? null;
}

/** Agrega las líneas JSONL de /v1/billing/charges. */
export function aggregateVercel(jsonl: string, projectId?: string): ProviderResult {
  const byDay: DayMap = {};
  const byService = new Map<string, number>();
  let total = 0;
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    let c: FocusCharge;
    try { c = JSON.parse(line); } catch { continue; }
    // Si el cargo es de otro proyecto del mismo equipo, no cuenta.
    const p = projectOf(c.Tags);
    if (projectId && p && p !== projectId) continue;
    const usd = Number(c.BilledCost ?? 0);
    if (!Number.isFinite(usd) || usd === 0) continue;
    // Cada cargo es un día que empieza a medianoche de Los Ángeles (08:00 UTC
    // en invierno): la fecha UTC del inicio es ese mismo día.
    const day = (c.ChargePeriodStart ?? "").slice(0, 10);
    total += usd;
    if (day) byDay[day] = (byDay[day] ?? 0) + usd;
    const label = c.ServiceName || "Otros";
    byService.set(label, (byService.get(label) ?? 0) + usd);
  }
  for (const k of Object.keys(byDay)) byDay[k] = round(byDay[k]);
  return {
    total: round(total),
    byDay,
    breakdown: [...byService.entries()]
      .map(([label, amount]) => ({ label, amount: round(amount) }))
      .sort((a, b) => b.amount - a.amount),
  };
}

export async function fetchVercelCosts(from: string, to: string): Promise<ProviderResult> {
  const token = process.env.BILLING_VERCEL_TOKEN?.trim();
  if (!token) {
    return {
      total: null, byDay: {}, breakdown: [],
      note: "Falta el token de Vercel (BILLING_VERCEL_TOKEN).",
    };
  }
  const teamId = process.env.BILLING_VERCEL_TEAM_ID?.trim() || DEFAULT_VERCEL_TEAM_ID;
  const projectId = process.env.BILLING_VERCEL_PROJECT_ID?.trim() || DEFAULT_VERCEL_PROJECT_ID;
  const params = new URLSearchParams({
    teamId,
    from: `${from}T00:00:00.000Z`,
    to: `${addDays(to, 1)}T00:00:00.000Z`,
  });
  try {
    const res = await fetchWithTimeout(`https://api.vercel.com/v1/billing/charges?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 200);
      console.error("costs: Vercel billing", res.status, detail);
      return {
        total: null, byDay: {}, breakdown: [],
        note:
          res.status === 401 || res.status === 403
            ? "Vercel ha rechazado el token. Revisa que tenga acceso al equipo del proyecto."
            : `Vercel no ha respondido bien (error ${res.status}). Prueba más tarde.`,
      };
    }
    const agg = aggregateVercel(await res.text(), projectId);
    return {
      ...agg,
      note:
        agg.total === 0
          ? "Dato real de Vercel: sin cargos en el período (normal en el plan gratuito)."
          : "Dato real de Vercel (días contados en horario de EE. UU., Pacífico).",
    };
  } catch (e) {
    console.error("costs: Vercel", e);
    return { total: null, byDay: {}, breakdown: [], note: "No se ha podido contactar con Vercel." };
  }
}

// ─── Resend ──────────────────────────────────────────────────────────────────

export interface ResendUsage {
  monthlyUsed: number | null;
  monthlyLimit: number | null;
  resetsAt: string | null;
  note?: string;
}

export async function fetchResendUsage(): Promise<ResendUsage> {
  const key = (process.env.RESEND_USAGE_API_KEY || process.env.RESEND_API_KEY)?.trim();
  if (!key) return { monthlyUsed: null, monthlyLimit: null, resetsAt: null, note: "Falta RESEND_API_KEY." };
  try {
    const res = await fetchWithTimeout("https://api.resend.com/usage", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) {
      return {
        monthlyUsed: null, monthlyLimit: null, resetsAt: null,
        note:
          res.status === 401 || res.status === 403
            ? "La clave de Resend solo permite enviar. Para ver el uso hace falta una clave con acceso completo (RESEND_USAGE_API_KEY)."
            : `Resend no ha respondido bien (error ${res.status}).`,
      };
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const json: any = await res.json();
    const m = json?.emails?.monthly ?? {};
    return {
      monthlyUsed: typeof m.used === "number" ? m.used : null,
      monthlyLimit: typeof m.limit === "number" ? m.limit : null,
      resetsAt: typeof m.resets_at === "string" ? m.resets_at : null,
    };
  } catch (e) {
    console.error("costs: Resend", e);
    return { monthlyUsed: null, monthlyLimit: null, resetsAt: null, note: "No se ha podido contactar con Resend." };
  }
}
