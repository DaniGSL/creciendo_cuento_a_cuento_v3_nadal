"use client";

import { useEffect, useState } from "react";
import { plural } from "./ui";

interface ProfileOption {
  id: string;
  label: string | null;
  storyCount: number;
  excluded: boolean;
}

/** Elige qué perfiles cuentan en las estadísticas. Se guarda para la próxima vez. */
export default function ProfilePicker({ excludedCount, onChange }: {
  excludedCount: number; onChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [profiles, setProfiles] = useState<ProfileOption[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function toggleOpen() {
    setOpen(!open);
    if (open) return;
    setError("");
    try {
      const res = await fetch("/api/admin/perfiles");
      if (!res.ok) throw new Error();
      const list = (await res.json()) as ProfileOption[];
      setProfiles(list.sort((a, b) => b.storyCount - a.storyCount));
    } catch {
      setError("No se pudieron cargar los perfiles.");
    }
  }

  async function toggle(p: ProfileOption) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/admin/perfiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, excluded: !p.excluded }),
      });
      if (!res.ok) throw new Error();
      setProfiles((list) => list?.map((x) => (x.id === p.id ? { ...x, excluded: !p.excluded } : x)) ?? null);
      onChange();
    } catch {
      setError("No se pudo guardar el cambio.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        className="h-9 px-4 rounded-full text-sm font-semibold bg-white text-text-primary border border-chip hover:border-primary transition-colors"
      >
        {excludedCount ? plural(excludedCount, "perfil excluido", "perfiles excluidos") : "Todos los perfiles"}
        <span aria-hidden className="ml-2 text-text-secondary">▾</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} aria-hidden />
          <div className="fixed inset-x-4 z-20 mt-2 max-w-sm lg:absolute lg:inset-x-auto lg:left-0 lg:w-80 bg-white rounded-2xl p-4 border border-chip" style={{ boxShadow: "0 16px 40px rgba(11,31,115,.18)" }}>
            <p className="text-sm font-bold text-text-primary">Perfiles que cuentan</p>
            <p className="text-xs text-text-secondary mt-1">
              Desmarca los de pruebas. Sus cuentos dejan de contar, pero siguen funcionando con normalidad.
            </p>
            {error && <p role="alert" className="text-sm text-danger mt-3">{error}</p>}
            {!profiles && !error && <p className="text-sm text-text-secondary mt-3">Cargando…</p>}
            <ul className="mt-3 max-h-72 overflow-y-auto">
              {profiles?.map((p) => (
                <li key={p.id}>
                  <label className="flex items-center gap-3 py-2 px-2 -mx-1 rounded-lg hover:bg-surface-low cursor-pointer text-sm text-text-primary">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[var(--color-primary)]"
                      checked={!p.excluded}
                      onChange={() => toggle(p)}
                    />
                    <span className="flex-1 min-w-0 truncate">{p.label ?? "Sin etiqueta"}</span>
                    <span className="text-xs text-text-secondary">{plural(p.storyCount, "cuento", "cuentos")}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
