"use client";

import { useEffect, useState } from "react";
import AdminHeader from "@/components/admin/AdminHeader";

interface Approval {
  id: string;
  source: "generate" | "edit";
  title: string | null;
  reason: string | null;
  justification: string | null;
  createdAt: string;
  content: string | null;
}

const fmt = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" });

export default function AdminAprobaciones() {
  const [approvals, setApprovals] = useState<Approval[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/admin/aprobaciones")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setApprovals)
      .catch(() => setFailed(true));
  }, []);

  return (
    <>
      <AdminHeader />
      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Aprobaciones con clave clínica</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Cuentos que el revisor rechazó y que un profesional guardó con la clave clínica
          </p>
        </div>

        {failed && (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-600">
            No se pudieron cargar las aprobaciones.
          </div>
        )}
        {!failed && !approvals && <p className="text-sm text-gray-400">Cargando…</p>}
        {approvals?.length === 0 && (
          <p className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-sm text-gray-400">
            Todavía no se ha aprobado ningún cuento con la clave clínica.
          </p>
        )}

        <ul className="space-y-4">
          {approvals?.map((a) => (
            <li key={a.id} className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm space-y-3">
              <div>
                <h2 dir="auto" className="font-semibold text-gray-900">{a.title ?? "—"}</h2>
                <p className="text-xs text-gray-400">
                  {fmt.format(new Date(a.createdAt))} ·{" "}
                  {a.source === "edit" ? "Al editar un cuento" : "Al generar un cuento"}
                </p>
              </div>
              <dl className="text-sm space-y-2">
                <div>
                  <dt className="text-xs font-semibold text-gray-500">Por qué lo rechazó el revisor</dt>
                  <dd className="text-gray-700">{a.reason ?? "Sin motivo indicado"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-gray-500">Por qué se aprobó</dt>
                  <dd className="text-gray-700 whitespace-pre-wrap">{a.justification ?? "—"}</dd>
                </div>
              </dl>
              {a.content === null ? (
                <p className="text-xs text-gray-400 italic">El cuento se ha borrado después.</p>
              ) : (
                <details className="text-sm">
                  <summary className="cursor-pointer text-blue-700">Ver el texto actual del cuento</summary>
                  <div
                    dir="auto"
                    className="mt-2 max-h-96 overflow-y-auto rounded-xl bg-gray-50 p-4 text-gray-700 leading-relaxed whitespace-pre-wrap"
                  >
                    {a.content}
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
