"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Story } from "@/types/database";

/** Texto rechazado por el revisor que un profesional puede aprobar. */
export interface Rejection {
  title: string;
  content: string;
  motivo: string | null;
  /** Permiso firmado por el servidor para este texto exacto. */
  permit: string;
}

interface Props {
  rejection: Rejection;
  onApproved: (story: Story) => void;
}

const FIELD =
  "w-full px-4 py-2.5 rounded-xl border-2 border-transparent text-sm bg-surface-card text-text-primary placeholder:text-text-secondary outline-none focus:border-[var(--color-primary)]";

/**
 * Guardar, con la clave clínica, un cuento que el revisor ha rechazado. El
 * servidor solo envía el permiso en modo profesional: las familias no lo ven.
 */
export default function ClinicalApproval({ rejection, onApproved }: Props) {
  const t = useTranslations("clinical");
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [justification, setJustification] = useState("");
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = confirmed && justification.trim().length >= 5 && key.length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/profesionales/aprobacion-clinica", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permit: rejection.permit, key, justification, confirmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.story) {
        onApproved(data.story as Story);
        return;
      }
      setKey("");
      setError(
        res.status === 429
          ? t("locked_out", { minutes: data.minutes ?? 15 })
          : data.error === "wrong_key"
            ? t("wrong_key")
            : res.status === 403 || res.status === 410
              ? t("expired")
              : t("error")
      );
    } catch {
      setError(t("error"));
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full py-2.5 rounded-xl text-sm font-semibold text-primary-dark bg-surface-low"
      >
        🔑 {t("open")}
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-2xl bg-surface-low p-4 space-y-4 text-start">
      <div>
        <h3 className="font-semibold text-text-primary">🔑 {t("open")}</h3>
        <p className="text-xs text-text-secondary mt-1">{t("intro")}</p>
      </div>

      <div
        dir="auto"
        tabIndex={0}
        role="region"
        aria-label={rejection.title}
        className="max-h-80 overflow-y-auto rounded-xl bg-surface-card p-4 font-reading text-sm leading-relaxed text-text-primary whitespace-pre-wrap"
      >
        <p className="font-bold mb-2">{rejection.title}</p>
        {rejection.content}
      </div>

      <label className="flex items-start gap-3 text-sm text-text-primary">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-1 h-4 w-4 shrink-0"
        />
        {t("confirm")}
      </label>

      <label className="block text-xs font-semibold text-text-secondary">
        {t("justification_label")}
        <textarea
          dir="auto"
          value={justification}
          onChange={(e) => setJustification(e.target.value)}
          placeholder={t("justification_placeholder")}
          maxLength={500}
          rows={2}
          className={`${FIELD} mt-1 font-normal resize-y`}
        />
      </label>

      <label className="block text-xs font-semibold text-text-secondary">
        {t("key_label")}
        <input
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          maxLength={200}
          className={`${FIELD} mt-1 font-normal`}
        />
      </label>

      {error && (
        <p role="alert" className="text-sm" style={{ color: "#C0392B" }}>
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={!ready || saving}
        className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity disabled:opacity-40"
        style={{ background: "var(--color-primary-dark)" }}
      >
        {saving ? t("saving") : t("submit")}
      </button>
    </form>
  );
}
