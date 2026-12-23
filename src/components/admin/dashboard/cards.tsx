import type { CoverStats } from "@/lib/admin/cover-stats";
import type { CampaignStats, FailureGroup, FailureStats, ProfessionalStats } from "@/lib/admin/stats";
import { Bars, Card, Empty, nf, plural } from "./ui";

const UNAVAILABLE = "No se han podido leer estos datos. Vuelve a intentarlo en unos minutos.";

export function CampaignCard({ stats }: { stats: CampaignStats | null }) {
  const parts = stats && [
    { label: "Cuento revisado", count: stats.reviewed, color: "#1E6FE0" },
    { label: "Falta alguna revisión", count: stats.pendingReview, color: "#E0A100" },
    { label: "Sin responsable asignado", count: stats.noReviewer, color: "#D9480F" },
    { label: "Sin cuento", count: stats.noStory, color: "#8A94A8" },
  ];
  return (
    <Card title="Estado de la campaña" note="Situación actual de todos los pacientes. No cambia con los filtros ni al excluir perfiles.">
      {!stats || !parts ? <Empty>{UNAVAILABLE}</Empty> : !stats.total ? <Empty>Aún no hay pacientes</Empty> : (
        <>
          <p className="text-text-primary">
            <span className="text-4xl font-extrabold">{nf.format(stats.reviewed)}</span>
            <span className="text-sm text-text-secondary"> de {plural(stats.total, "paciente", "pacientes")} con el cuento listo y revisado</span>
          </p>
          <div className="flex gap-0.5 h-2 mt-4 rounded-full overflow-hidden" aria-hidden>
            {parts.filter((p) => p.count).map((p) => (
              <span key={p.label} title={`${p.label}: ${p.count}`} style={{ flexGrow: p.count, background: p.color }} />
            ))}
          </div>
          <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-2 mt-4">
            {parts.map((p) => (
              <li key={p.label} className="flex items-center gap-2 text-sm text-text-primary">
                <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: p.color }} aria-hidden />
                <span className="flex-1">{p.label}</span>
                <span className="font-bold tabular-nums">{nf.format(p.count)}</span>
              </li>
            ))}
          </ul>
          {stats.archived > 0 && (
            <p className="text-xs text-text-secondary mt-4">Incluye {plural(stats.archived, "paciente archivado", "pacientes archivados")}.</p>
          )}
        </>
      )}
    </Card>
  );
}

export function ProfessionalsCard({ stats }: { stats: ProfessionalStats | null }) {
  return (
    <Card title="Valoración de los profesionales" note="Los motivos de cada nota se leen en Biblioteca.">
      {!stats ? <Empty>{UNAVAILABLE}</Empty> : !stats.count ? <Empty>Aún no hay valoraciones en este período</Empty> : (
        <div className="grid sm:grid-cols-[auto_1fr] gap-x-8 gap-y-4 items-center">
          <div>
            <p className="text-4xl font-extrabold text-text-primary">
              {nf.format(stats.avg ?? 0)}<span className="text-base font-semibold text-text-secondary"> de 5</span>
            </p>
            <p className="text-xs text-text-secondary mt-1">
              {plural(stats.count, "valoración", "valoraciones")}<br />en {plural(stats.stories, "cuento", "cuentos")}
            </p>
          </div>
          <Bars
            rows={stats.distribution.map((count, i) => ({
              key: String(5 - i),
              label: 5 - i === 1 ? "1 estrella" : `${5 - i} estrellas`,
              count,
            }))}
          />
        </div>
      )}
    </Card>
  );
}

function FailureTable({ title, groups }: { title: string; groups: FailureGroup[] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-text-secondary border-b border-chip">
          <th scope="col" className="text-left font-semibold pb-2">{title}</th>
          <th scope="col" className="text-right font-semibold pb-2 px-2">Rechazados</th>
          <th scope="col" className="text-right font-semibold pb-2">Errores</th>
        </tr>
      </thead>
      <tbody>
        {groups.map((g) => (
          <tr key={g.key} className="border-b border-surface-low last:border-0 text-text-primary">
            <td className="py-2 first-letter:uppercase">{g.key}</td>
            <td className="py-2 px-2 text-right tabular-nums">{g.rejected}</td>
            <td className="py-2 text-right tabular-nums">{g.errors}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Figure({ value, label, sub }: { value: number; label: string; sub?: string }) {
  return (
    <div>
      <p className="text-3xl font-extrabold text-text-primary leading-none">{nf.format(value)}</p>
      <p className="text-sm font-semibold text-text-primary mt-2">{label}</p>
      {sub && <p className="text-xs text-text-secondary mt-0.5">{sub}</p>}
    </div>
  );
}

export function FailuresCard({ stats }: { stats: FailureStats | null }) {
  return (
    <Card
      title="Cuentos que no llegaron a crearse"
      note="Cuenta desde que se activó este registro. No guarda el texto ni quién lo pidió."
    >
      {!stats ? <Empty>El registro todavía no está activado o no se ha podido leer.</Empty> : (
        <>
          <div className="grid grid-cols-2 gap-6">
            <Figure
              value={stats.rejected}
              label="Rechazados por el revisor"
              sub={stats.approved ? `${plural(stats.approved, "aprobado", "aprobados")} después con la clave clínica` : undefined}
            />
            <Figure value={stats.errors} label="Errores" sub="Falló la escritura, la revisión o el guardado" />
          </div>
          {stats.rejected + stats.errors > 0 && (
            <div className="grid sm:grid-cols-2 gap-6 mt-6 items-start">
              <FailureTable title="Idioma" groups={stats.byLanguage} />
              <FailureTable title="Género" groups={stats.byGenre} />
            </div>
          )}
        </>
      )}
    </Card>
  );
}

export function CoversCard({ stats }: { stats: CoverStats }) {
  return (
    <Card title="Portadas" note="Según la portada actual de cada cuento. Los cuentos borrados no cuentan.">
      <div className="grid sm:grid-cols-3 gap-6">
        <Figure value={stats.calm} label="Paisaje tranquilo" sub="Claude evitó un tema delicado o dudó" />
        <Figure value={stats.noScene} label="Sin portada: sin escena" sub="Claude no describió ninguna imagen" />
        <Figure value={stats.otherFailed} label="Sin portada: otro motivo" sub="Por ejemplo, falló el servicio de imágenes" />
      </div>
    </Card>
  );
}
