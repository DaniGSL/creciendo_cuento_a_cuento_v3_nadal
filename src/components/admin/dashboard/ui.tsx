import type { ReactNode } from "react";
import type { Activity, Breakdown } from "@/lib/admin/stats";

/** Piezas visuales del Dashboard. */

export const nf = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

export const plural = (n: number, one: string, many: string) =>
  `${nf.format(n)} ${n === 1 ? one : many}`;

export function Card({ title, note, children }: {
  title: string; note?: string; children: ReactNode;
}) {
  return (
    <section className="bg-white rounded-3xl p-6 min-w-0" style={{ boxShadow: "0 1px 2px rgba(11,31,115,.05), 0 12px 32px rgba(11,31,115,.06)" }}>
      <h2 className="text-base font-bold text-text-primary">{title}</h2>
      {note && <p className="text-xs text-text-secondary mt-0.5">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function Empty({ children = "Sin datos en este período" }: { children?: ReactNode }) {
  return <p className="text-sm text-text-secondary">{children}</p>;
}

export function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="bg-white rounded-3xl p-5 min-w-0" style={{ boxShadow: "0 1px 2px rgba(11,31,115,.05), 0 12px 32px rgba(11,31,115,.06)" }}>
      <p className="text-sm font-semibold text-text-secondary">{label}</p>
      <p className="text-2xl sm:text-3xl font-extrabold text-text-primary mt-2 leading-none">{value}</p>
      <p className="text-xs text-text-secondary mt-2">{sub}</p>
    </div>
  );
}

/** Barras horizontales: una sola serie, con el valor al final de la fila. */
export function Bars({ rows }: { rows: { key: string; label: string; count: number; hint?: string }[] }) {
  if (!rows.length) return <Empty />;
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <ul className="space-y-1">
      {rows.map((r) => (
        <li
          key={r.key}
          title={r.hint}
          className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-3 rounded-lg px-2 -mx-2 py-1.5 hover:bg-surface-low transition-colors"
        >
          <span className="text-sm text-text-primary truncate">{r.label}</span>
          <span className="h-3 rounded-r bg-surface-low">
            <span className="block h-3 rounded-r bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />
          </span>
          <span className="text-sm font-bold text-text-primary text-right tabular-nums">{nf.format(r.count)}</span>
        </li>
      ))}
    </ul>
  );
}

export function BreakdownCard({ title, rows, labelOf }: {
  title: string; rows: Breakdown[]; labelOf: (key: string) => string;
}) {
  return (
    <Card title={title}>
      <Bars
        rows={rows.map((r) => ({
          key: r.key,
          label: labelOf(r.key),
          count: r.count,
          hint: `${labelOf(r.key)}: ${plural(r.count, "cuento", "cuentos")}${
            r.avgRating !== null ? `, valoración media ${nf.format(r.avgRating)} de 5` : ""
          }`,
        }))}
      />
    </Card>
  );
}

/** Tarjeta principal: total de cuentos y su evolución. */
export function StoriesHero({ total, favorites, activity }: {
  total: number; favorites: number; activity: Activity;
}) {
  const { points, unit } = activity;
  const max = Math.max(...points.map((p) => p.count), 1);
  const peak = points.findIndex((p) => p.count === max);
  const fmt = (day: string) =>
    new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day));
  const showAll = points.length <= 14;
  const step = Math.ceil(points.length / 7);

  return (
    <section
      className="lg:col-span-2 rounded-3xl p-6 text-white flex flex-col min-w-0"
      style={{ background: "linear-gradient(135deg, #0B1F73 0%, #0A3FB8 60%, #1E6FE0 100%)" }}
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 className="text-sm font-semibold text-white/85">Cuentos generados</h2>
          <p className="text-6xl font-extrabold leading-none mt-2">{nf.format(total)}</p>
        </div>
        <p className="text-sm text-white/85">{plural(favorites, "marcado como favorito", "marcados como favoritos")}</p>
      </div>

      {points.length > 0 && (
        <figure className="mt-6 flex-1 flex flex-col justify-end">
          <figcaption className="text-xs text-white/85 mb-3">
            {unit === "day" ? "Cuentos por día" : "Cuentos por semana (desde el lunes)"}
          </figcaption>
          <ul className="flex items-end gap-0.5">
            {points.map((p, i) => (
              <li
                key={p.date}
                title={`${fmt(p.date)}: ${plural(p.count, "cuento", "cuentos")}`}
                className="group flex-1 min-w-0 flex flex-col items-center"
              >
                <span className="w-full h-28 flex flex-col items-center justify-end border-b border-white/30">
                  <span className={`text-xs font-bold h-4 ${showAll || i === peak ? "" : "opacity-0 group-hover:opacity-100"}`}>
                    {p.count > 0 ? p.count : ""}
                  </span>
                  <span
                    className="block w-full max-w-6 rounded-t bg-secondary group-hover:bg-white transition-colors"
                    style={{ height: `${(p.count / max) * 6}rem` }}
                  />
                </span>
                <span className="text-[11px] text-white/85 h-4 mt-1 whitespace-nowrap">
                  {i % step === 0 ? fmt(p.date) : ""}
                </span>
              </li>
            ))}
          </ul>
        </figure>
      )}
    </section>
  );
}
