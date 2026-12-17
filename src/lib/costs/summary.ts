/**
 * summary.ts — Junta el gasto de todos los servicios para la página de admin.
 * Solo servidor. Los resultados se guardan 15 minutos en memoria para no
 * llamar a las APIs de los proveedores cada vez que se recarga la página.
 */

import { createServerClient } from "@/lib/supabase/server";
import {
  type DayMap,
  type ProviderResult,
  type ResendUsage,
  addDays,
  fetchAnthropicCosts,
  fetchResendUsage,
  fetchVercelCosts,
} from "@/lib/costs/providers";

/** Día en que arrancó la v3 Nadal: "Todo" empieza aquí. */
export const DEFAULT_COSTS_START = "2026-12-16";

/**
 * Precio publicado de una imagen 1K de gemini-3.1-flash-image (Nano Banana 2):
 * 1.120 tokens de imagen × 60 $/millón ≈ 0,067 $, más el texto de entrada
 * (unos 300 tokens × 0,50 $/millón, despreciable).
 * https://ai.google.dev/gemini-api/docs/pricing
 */
export const GEMINI_IMAGE_USD = 0.0672;

export interface CostsSummary {
  from: string;
  to: string;
  generatedAt: string;
  totalUsd: number;
  stories: number;
  avgPerStoryUsd: number | null;
  anthropic: ProviderResult;
  google: ProviderResult & { images: number; pricePerImage: number };
  vercel: ProviderResult;
  resend: ResendUsage;
  supabase: { plan: string; note: string };
  days: { day: string; anthropic: number; google: number; vercel: number; total: number }[];
}

function imagePrice(): number {
  const v = Number(process.env.GEMINI_IMAGE_COST_USD);
  return Number.isFinite(v) && v > 0 ? v : GEMINI_IMAGE_USD;
}

/** Estimación de Google a partir de las portadas generadas (una imagen cada una). */
export function estimateGoogle(readyDates: string[], price: number): ProviderResult & { images: number; pricePerImage: number } {
  const byDay: DayMap = {};
  for (const d of readyDates) {
    const day = d.slice(0, 10);
    byDay[day] = Math.round(((byDay[day] ?? 0) + price) * 10000) / 10000;
  }
  const total = Math.round(readyDates.length * price * 10000) / 10000;
  return {
    total,
    byDay,
    breakdown: [{ label: "Imágenes de portada (Nano Banana)", amount: total }],
    images: readyDates.length,
    pricePerImage: price,
    note:
      "Estimación: Google no ofrece el gasto por API. Portadas generadas × precio publicado por imagen. El dato exacto está en AI Studio > Spend.",
  };
}

/** Lista de días entre from y to (incluidos). */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 800; d = addDays(d, 1)) out.push(d);
  return out;
}

export function combineDays(
  from: string,
  to: string,
  parts: { anthropic: DayMap; google: DayMap; vercel: DayMap }
): CostsSummary["days"] {
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return daysBetween(from, to).map((day) => {
    const a = parts.anthropic[day] ?? 0;
    const g = parts.google[day] ?? 0;
    const v = parts.vercel[day] ?? 0;
    return { day, anthropic: r(a), google: r(g), vercel: r(v), total: r(a + g + v) };
  });
}

async function readDatabase(from: string, to: string) {
  const supabase = createServerClient();
  const start = `${from}T00:00:00.000Z`;
  const end = `${addDays(to, 1)}T00:00:00.000Z`;
  const [storiesRes, coversRes] = await Promise.all([
    supabase.from("stories").select("id", { count: "exact", head: true }).gte("created_at", start).lt("created_at", end),
    supabase
      .from("stories")
      .select("cover_updated_at")
      .eq("cover_status", "ready")
      .gte("cover_updated_at", start)
      .lt("cover_updated_at", end),
  ]);
  if (storiesRes.error) console.error("costs: contar cuentos", storiesRes.error);
  if (coversRes.error) console.error("costs: contar portadas", coversRes.error);
  return {
    stories: storiesRes.count ?? 0,
    coverDates: (coversRes.data ?? [])
      .map((r: { cover_updated_at: string | null }) => r.cover_updated_at)
      .filter((d): d is string => !!d),
  };
}

const CACHE_MS = 15 * 60_000;
const cache = new Map<string, { at: number; value: CostsSummary }>();

export async function getCostsSummary(from: string, to: string, opts: { refresh?: boolean } = {}): Promise<CostsSummary> {
  const key = `${from}|${to}`;
  const hit = cache.get(key);
  if (!opts.refresh && hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  const [anthropic, vercel, resend, db] = await Promise.all([
    fetchAnthropicCosts(from, to),
    fetchVercelCosts(from, to),
    fetchResendUsage(),
    readDatabase(from, to),
  ]);
  const google = estimateGoogle(db.coverDates, imagePrice());

  const totalUsd =
    Math.round(((anthropic.total ?? 0) + (google.total ?? 0) + (vercel.total ?? 0)) * 10000) / 10000;

  const value: CostsSummary = {
    from,
    to,
    generatedAt: new Date().toISOString(),
    totalUsd,
    stories: db.stories,
    avgPerStoryUsd: db.stories > 0 ? Math.round((totalUsd / db.stories) * 10000) / 10000 : null,
    anthropic,
    google,
    vercel,
    resend,
    supabase: {
      plan: "Free",
      note: "Supabase no ofrece una API pública de facturación. El proyecto está en el plan gratuito (0 $).",
    },
    days: combineDays(from, to, { anthropic: anthropic.byDay, google: google.byDay, vercel: vercel.byDay }),
  };
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 50) cache.delete(cache.keys().next().value as string);
  return value;
}
