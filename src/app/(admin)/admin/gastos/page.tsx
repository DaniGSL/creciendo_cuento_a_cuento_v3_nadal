"use client";

import { useCallback, useEffect, useState } from "react";
import AdminHeader from "@/components/admin/AdminHeader";
import type { CostsSummary } from "@/lib/costs/summary";

type Preset = "7" | "30" | "month" | "all";

const COLORS = { anthropic: "#1E6FE0", google: "#16A34A", vercel: "#6B7280" };

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

function presetRange(p: Preset): { from: string; to: string } {
  const today = new Date();
  const to = ymd(today);
  if (p === "7")  { const d = new Date(today); d.setUTCDate(d.getUTCDate() - 6);  return { from: ymd(d), to }; }
  if (p === "30") { const d = new Date(today); d.setUTCDate(d.getUTCDate() - 29); return { from: ymd(d), to }; }
  if (p === "month") return { from: `${to.slice(0, 7)}-01`, to };
  return { from: "", to: "" }; // toda la campaña (lo decide el servidor)
}

const usdFmt = new Intl.NumberFormat("es-ES", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdFine = new Intl.NumberFormat("es-ES", { style: "currency", currency: "USD", minimumFractionDigits: 3, maximumFractionDigits: 3 });
function usd(n: number | null | undefined, fine = false) {
  if (n === null || n === undefined) return "—";
  return (fine ? usdFine : usdFmt).format(n);
}
function dayLabel(day: string) {
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

function Badge({ kind }: { kind: "real" | "estimate" | "none" }) {
  const map = {
    real:     { text: "Dato real",   bg: "#DCFCE7", fg: "#166534" },
    estimate: { text: "Estimación",  bg: "#FEF3C7", fg: "#92400E" },
    none:     { text: "Sin datos",   bg: "#F3F4F6", fg: "#6B7280" },
  }[kind];
  return (
    <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full" style={{ background: map.bg, color: map.fg }}>
      {map.text}
    </span>
  );
}

function ProviderCard({ title, color, amount, kind, note, breakdown, extra }: {
  title: string; color: string; amount: string; kind: "real" | "estimate" | "none";
  note?: string; breakdown?: { label: string; amount: number }[]; extra?: string;
}) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-700 flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: color }} />
          {title}
        </p>
        <Badge kind={kind} />
      </div>
      <p className="text-2xl font-bold" style={{ color: "#0B1F73" }}>{amount}</p>
      {extra && <p className="text-xs text-gray-600">{extra}</p>}
      {breakdown && breakdown.length > 0 && (
        <ul className="text-xs text-gray-600 space-y-0.5">
          {breakdown.map((b) => (
            <li key={b.label} className="flex justify-between gap-2">
              <span className="truncate">{b.label}</span>
              <span className="font-medium">{usd(b.amount, true)}</span>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="text-xs text-gray-400 leading-snug">{note}</p>}
    </div>
  );
}

export default function AdminCostsPage() {
  const [data, setData] = useState<CostsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [preset, setPreset] = useState<Preset>("all");

  // Solo actualiza el estado cuando llega la respuesta (no dentro del efecto).
  const load = useCallback((p: Preset, refresh = false) => {
    const { from, to } = presetRange(p);
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (refresh) params.set("refresh", "1");
    fetch(`/api/admin/costs?${params}`)
      .then((r) => r.json())
      .then((json) => {
        if (json?.error) setError(json.error);
        else { setError(""); setData(json as CostsSummary); }
      })
      .catch(() => setError("No se pudo cargar el gasto."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load("all"); }, [load]);

  function choose(p: Preset, refresh = false) {
    setPreset(p);
    setLoading(true);
    load(p, refresh);
  }

  const PRESETS: { key: Preset; label: string }[] = [
    { key: "7", label: "7 días" },
    { key: "30", label: "30 días" },
    { key: "month", label: "Este mes" },
    { key: "all", label: "Toda la campaña" },
  ];

  const maxDay = Math.max(0.0001, ...(data?.days.map((d) => d.total) ?? [0]));
  const kindOf = (total: number | null | undefined, estimate = false) =>
    total === null || total === undefined ? "none" : estimate ? "estimate" : "real";

  return (
    <>
      <AdminHeader />
      <main className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Gastos</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Gasto de los servicios externos, en dólares (USD), con los datos que da cada proveedor.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                onClick={() => choose(p.key)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors"
                style={{
                  background: preset === p.key ? "#0B1F73" : "transparent",
                  color: preset === p.key ? "#fff" : "#374151",
                  borderColor: preset === p.key ? "#0B1F73" : "#D1D5DB",
                }}
              >
                {p.label}
              </button>
            ))}
            <button
              onClick={() => choose(preset, true)}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-300 text-gray-700 disabled:opacity-50"
            >
              {loading ? "Cargando…" : "Actualizar"}
            </button>
          </div>
        </div>

        {error && <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-600">{error}</div>}

        {loading && !data ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl h-28 animate-pulse border border-gray-100" />
            ))}
          </div>
        ) : data && (
          <div className={`space-y-6 ${loading ? "opacity-60" : ""}`}>
            {/* Resumen */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Gasto total</p>
                <p className="text-3xl font-bold" style={{ color: "#0B1F73" }}>{usd(data.totalUsd)}</p>
                <p className="text-xs text-gray-400 mt-1">
                  Del {dayLabel(data.from)} al {dayLabel(data.to)}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Coste medio por cuento</p>
                <p className="text-3xl font-bold" style={{ color: "#0B1F73" }}>{usd(data.avgPerStoryUsd, true)}</p>
                <p className="text-xs text-gray-400 mt-1">{data.stories} cuentos creados en el período</p>
              </div>
              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Última consulta</p>
                <p className="text-lg font-semibold text-gray-700">
                  {new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(data.generatedAt))}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Se guarda 15 minutos. Anthropic publica el gasto por días: el de hoy aparece mañana.
                </p>
              </div>
            </div>

            {/* Por proveedor */}
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              <ProviderCard
                title="Anthropic (Claude)" color={COLORS.anthropic}
                amount={usd(data.anthropic.total)} kind={kindOf(data.anthropic.total)}
                breakdown={data.anthropic.breakdown} note={data.anthropic.note}
              />
              <ProviderCard
                title="Google (Nano Banana)" color={COLORS.google}
                amount={usd(data.google.total)} kind="estimate"
                extra={`${data.google.images} imágenes × ${usd(data.google.pricePerImage, true)}`}
                note={data.google.note}
              />
              <ProviderCard
                title="Vercel" color={COLORS.vercel}
                amount={usd(data.vercel.total)} kind={kindOf(data.vercel.total)}
                breakdown={data.vercel.breakdown} note={data.vercel.note}
              />
              <ProviderCard
                title="Resend (emails)" color="#9333EA"
                amount={data.resend.monthlyUsed !== null ? `${data.resend.monthlyUsed} emails` : "—"}
                kind={data.resend.monthlyUsed !== null ? "real" : "none"}
                extra={data.resend.monthlyLimit !== null ? `Este mes, de ${data.resend.monthlyLimit} incluidos en el plan` : undefined}
                note={data.resend.note ?? "Resend no da el gasto en dinero por API, solo los emails usados del plan."}
              />
              <ProviderCard
                title="Supabase (base de datos)" color="#10B981"
                amount={`Plan ${data.supabase.plan}`} kind="none"
                note={data.supabase.note}
              />
            </div>

            {/* Por día */}
            <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-sm font-semibold text-gray-700">Gasto por día</h2>
                <div className="flex gap-3 text-xs text-gray-600">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: COLORS.anthropic }} />Anthropic</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: COLORS.google }} />Google (estimado)</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: COLORS.vercel }} />Vercel</span>
                </div>
              </div>
              {data.days.length === 0 ? (
                <p className="text-sm text-gray-400">Sin datos</p>
              ) : (
                <>
                  <div className="flex items-end gap-1 h-36 overflow-x-auto">
                    {data.days.map((d) => (
                      <div key={d.day} className="flex-1 min-w-[18px] max-w-[48px] flex flex-col items-center gap-1"
                        title={`${dayLabel(d.day)}: ${usd(d.total, true)}`}>
                        <div className="w-full flex flex-col-reverse" style={{ height: "112px" }}>
                          {(["anthropic", "google", "vercel"] as const).map((k) => (
                            <div key={k} style={{ height: `${(d[k] / maxDay) * 100}%`, background: COLORS[k] }}
                              className="w-full first:rounded-b-sm last:rounded-t-sm" />
                          ))}
                        </div>
                        <span className="text-[9px] text-gray-400 leading-tight whitespace-nowrap">{dayLabel(d.day)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-gray-500 text-left border-b border-gray-100">
                          <th className="py-2 pr-3 font-medium">Día</th>
                          <th className="py-2 pr-3 font-medium text-right">Anthropic</th>
                          <th className="py-2 pr-3 font-medium text-right">Google (est.)</th>
                          <th className="py-2 pr-3 font-medium text-right">Vercel</th>
                          <th className="py-2 font-medium text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...data.days].reverse().map((d) => (
                          <tr key={d.day} className="border-b border-gray-50 text-gray-700">
                            <td className="py-1.5 pr-3">{dayLabel(d.day)}</td>
                            <td className="py-1.5 pr-3 text-right">{usd(d.anthropic, true)}</td>
                            <td className="py-1.5 pr-3 text-right">{usd(d.google, true)}</td>
                            <td className="py-1.5 pr-3 text-right">{usd(d.vercel, true)}</td>
                            <td className="py-1.5 text-right font-semibold">{usd(d.total, true)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </>
  );
}
