"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AdminHeader from "@/components/admin/AdminHeader";
import { CampaignCard, CoversCard, FailuresCard, ProfessionalsCard } from "@/components/admin/dashboard/cards";
import ProfilePicker from "@/components/admin/dashboard/ProfilePicker";
import { BreakdownCard, nf, plural, StoriesHero, Tile } from "@/components/admin/dashboard/ui";
import type { DashboardStats } from "@/lib/admin/stats";
import type { StoryLanguage } from "@/types/database";

const LANGUAGES: StoryLanguage[] = [
  "español", "catalán", "gallego", "inglés", "francés", "portugués",
  "holandés", "alemán", "árabe", "urdu", "ruso",
];

const LEVEL_LABELS: Record<string, string> = {
  infantil: "Infantil", primaria_baja: "Primaria baja", primaria_media: "Primaria media",
  primaria_alta: "Primaria alta", secundaria: "Secundaria", adulto: "Adulto",
};

const PRESETS = [
  { label: "Todo", days: null },
  { label: "Hoy", days: 1 },
  { label: "7 días", days: 7 },
  { label: "30 días", days: 30 },
  { label: "3 meses", days: 90 },
] as const;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Fecha de hace `days - 1` días, en hora de España (AAAA-MM-DD). */
function startOf(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days + 1);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(date);
}

const control =
  "h-9 px-3 rounded-full text-sm bg-white text-text-primary border border-chip outline-none focus:border-primary";

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [lang, setLang] = useState("");
  const lastRequest = useRef(0);

  const fetchStats = useCallback(async () => {
    const request = ++lastRequest.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (range.from) params.set("dateFrom", range.from);
      if (range.to) params.set("dateTo", range.to);
      if (lang) params.set("lang", lang);
      const res = await fetch(`/api/admin/stats?${params}`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as DashboardStats;
      if (request === lastRequest.current) setStats(data);
    } catch {
      if (request === lastRequest.current) setError("No se pudieron cargar las estadísticas.");
    } finally {
      if (request === lastRequest.current) setLoading(false);
    }
  }, [range, lang]);

  useEffect(() => { void fetchStats(); }, [fetchStats]);

  return (
    <>
      <AdminHeader />
      <main className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <h1 className="text-3xl font-extrabold text-text-primary">Dashboard</h1>

        <div className="flex flex-wrap gap-2 items-center">
          <div className="flex p-1 rounded-full bg-white border border-chip" role="group" aria-label="Período">
            {PRESETS.map((p) => {
              const from = p.days ? startOf(p.days) : "";
              const active = range.from === from && !range.to;
              return (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRange({ from, to: "" })}
                  className={`h-7 px-3 rounded-full text-sm font-semibold transition-colors ${
                    active ? "bg-text-primary text-white" : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-2 text-sm text-text-secondary">
            Desde
            <input type="date" className={control} value={range.from}
              onChange={(e) => setRange({ ...range, from: e.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-sm text-text-secondary">
            Hasta
            <input type="date" className={control} value={range.to}
              onChange={(e) => setRange({ ...range, to: e.target.value })} />
          </label>
          <select aria-label="Idioma" className={control} value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="">Todos los idiomas</option>
            {LANGUAGES.map((l) => <option key={l} value={l}>{capitalize(l)}</option>)}
          </select>
          <ProfilePicker excludedCount={stats?.excludedProfiles ?? 0} onChange={fetchStats} />
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-2xl p-4 text-sm text-red-700">{error}</div>
        )}

        {!stats && loading && (
          <div className="grid lg:grid-cols-4 gap-5" aria-label="Cargando">
            <div className="lg:col-span-2 h-72 rounded-3xl bg-chip animate-pulse" />
            <div className="lg:col-span-2 h-72 rounded-3xl bg-white animate-pulse" />
          </div>
        )}

        {stats && (
          <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <div className="grid lg:grid-cols-4 gap-5">
              <StoriesHero total={stats.stories} favorites={stats.favoritesCount} activity={stats.activity} />
              <div className="lg:col-span-2 grid grid-cols-2 gap-3 sm:gap-5">
                <Tile label="Perfiles con cuentos" value={nf.format(stats.profiles)}
                  sub={stats.excludedProfiles
                    ? `Sin contar ${plural(stats.excludedProfiles, "perfil excluido", "perfiles excluidos")}`
                    : "Han creado al menos un cuento"} />
                <Tile label="Códigos activos" value={nf.format(stats.codes.active)}
                  sub={`De ${nf.format(stats.codes.total)} en total, sin filtros`} />
                <Tile label="Valoración de las familias"
                  value={stats.avgRating !== null ? `${nf.format(stats.avgRating)} de 5` : "—"}
                  sub={stats.ratedCount ? `En ${plural(stats.ratedCount, "cuento valorado", "cuentos valorados")}` : "Sin valoraciones"} />
                <Tile label="Cuentos valorados"
                  value={stats.stories ? `${Math.round((stats.ratedCount / stats.stories) * 100)} %` : "—"}
                  sub="Del total de cuentos generados" />
              </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
              <CampaignCard stats={stats.campaign} />
              <ProfessionalsCard stats={stats.professionals} />
              <FailuresCard stats={stats.failures} />
              <CoversCard stats={stats.covers} />
              <BreakdownCard title="Idioma del cuento" rows={stats.languages} labelOf={capitalize} />
              <BreakdownCard title="Género" rows={stats.genres} labelOf={(k) => k} />
              <BreakdownCard title="Nivel de lectura" rows={stats.levels} labelOf={(k) => LEVEL_LABELS[k] ?? k} />
              <BreakdownCard title="Duración" rows={stats.durations} labelOf={(k) => `${k} min`} />
            </div>
          </div>
        )}
      </main>
    </>
  );
}
