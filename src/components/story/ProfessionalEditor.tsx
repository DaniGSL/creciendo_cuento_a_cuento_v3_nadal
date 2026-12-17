"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Story } from "@/types/database";

/* ─── Botón + modal de contraseña ─────────────────────────────────────── */

interface UnlockProps {
  unlocked: boolean;
  onUnlocked: () => void;
  onStartEdit: () => void;
  onLocked: () => void;
}

/**
 * Acceso discreto a la edición para profesionales. La contraseña se valida
 * en el servidor; aquí solo se envía y se interpreta la respuesta.
 */
export function ProfessionalEditAccess({
  unlocked,
  onUnlocked,
  onStartEdit,
  onLocked,
}: UnlockProps) {
  const t = useTranslations("story");
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setOpen(false);
    setPassword("");
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || checking) return;
    setChecking(true);
    setError(null);
    try {
      const res = await fetch("/api/editor/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        close();
        onUnlocked();
        onStartEdit();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) {
        setError(t("edit_locked_out", { minutes: data.minutes ?? 15 }));
      } else if (res.status === 401 && data.error === "wrong_password") {
        setError(t("edit_wrong_password"));
      } else if (res.status === 503) {
        setError(t("edit_not_configured"));
      } else {
        setError(t("edit_error"));
      }
      setPassword("");
    } catch {
      setError(t("edit_error"));
    } finally {
      setChecking(false);
    }
  };

  const lock = async () => {
    await fetch("/api/editor/unlock", { method: "DELETE" }).catch(() => {});
    onLocked();
  };

  return (
    <>
      <div className="flex items-center justify-center gap-4 mt-6 text-xs text-text-secondary">
        <button
          type="button"
          onClick={unlocked ? onStartEdit : () => setOpen(true)}
          className="inline-flex items-center gap-1.5 hover:text-text-primary transition-colors"
        >
          <span aria-hidden>{unlocked ? "✏️" : "🔒"}</span>
          {t("edit_pro_button")}
        </button>
        {unlocked && (
          <button
            type="button"
            onClick={lock}
            className="underline hover:text-text-primary transition-colors"
          >
            {t("edit_lock")}
          </button>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.45)" }}
          onClick={close}
        >
          <form
            onSubmit={submit}
            className="bg-surface-card rounded-2xl p-6 max-w-sm w-full space-y-4"
            style={{ boxShadow: "var(--shadow-ambient)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center">
              <div className="text-3xl mb-2" aria-hidden>🔒</div>
              <h2 className="text-lg font-semibold text-text-primary">
                {t("edit_unlock_title")}
              </h2>
              <p className="text-xs text-text-secondary mt-1">
                {t("edit_unlock_subtitle")}
              </p>
            </div>

            <input
              type="password"
              autoComplete="off"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("edit_password_placeholder")}
              aria-label={t("edit_password_placeholder")}
              maxLength={200}
              className="w-full px-4 py-2.5 rounded-xl border-2 border-transparent text-sm bg-surface-low text-text-primary placeholder:text-text-secondary outline-none focus:border-[var(--color-primary)]"
            />

            {error && (
              <p role="alert" className="text-xs text-center" style={{ color: "#C0392B" }}>
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={close}
                disabled={checking}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium text-text-secondary bg-surface-low transition-colors disabled:opacity-50"
              >
                {t("edit_cancel")}
              </button>
              <button
                type="submit"
                disabled={checking || !password}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity disabled:opacity-40"
                style={{ background: "var(--color-primary-dark)" }}
              >
                {checking ? t("edit_unlock_checking") : t("edit_unlock_submit")}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

/* ─── Formulario de edición ───────────────────────────────────────────── */

interface EditFormProps {
  story: Story;
  isRtl: boolean;
  onCancel: () => void;
  onSaved: (story: Story) => void;
  onEditorExpired: () => void;
}

export function StoryEditForm({
  story,
  isRtl,
  onCancel,
  onSaved,
  onEditorExpired,
}: EditFormProps) {
  const t = useTranslations("story");
  const [title, setTitle] = useState(story.title);
  const [content, setContent] = useState(story.content);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);

  const dir = isRtl ? "rtl" : "ltr";

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    setReason(null);
    try {
      const res = await fetch(`/api/stories/${story.id}/edit`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.story) {
        onSaved(data.story as Story);
        return;
      }
      if (res.status === 422) {
        setError(t("edit_rejected"));
        if (data.motivo) setReason(data.motivo);
      } else if (res.status === 403) {
        setError(t("edit_session_expired"));
        onEditorExpired();
      } else {
        setError(t("edit_error"));
      }
    } catch {
      setError(t("edit_error"));
    } finally {
      setSaving(false);
    }
  };

  const fieldClass =
    "w-full px-4 py-2.5 rounded-xl border-2 border-transparent bg-surface-low text-text-primary outline-none focus:border-[var(--color-primary)]";

  return (
    <div className="px-6 py-6 space-y-4">
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
          {t("edit_title_label")}
        </span>
        <input
          type="text"
          dir={dir}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          className={`${fieldClass} mt-1 font-display font-bold text-lg`}
        />
      </label>

      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
          {t("edit_content_label")}
        </span>
        <textarea
          dir={dir}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={30000}
          rows={18}
          className={`${fieldClass} mt-1 font-reading text-base leading-relaxed resize-y`}
          style={{ lineHeight: "1.85" }}
        />
      </label>

      <p className="text-xs text-text-secondary">{t("edit_review_note")}</p>

      {error && (
        <div
          role="alert"
          className="rounded-xl px-4 py-3 text-sm"
          style={{ background: "rgba(192,57,43,0.08)", color: "#C0392B" }}
        >
          <p>{error}</p>
          {reason && (
            <p className="mt-1 text-xs">
              {/* FSI…PDI aísla el motivo (en español) dentro de textos RTL */}
              {t("edit_rejected_reason", { reason: `\u2068${reason}\u2069` })}
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2 justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="px-5 py-2.5 rounded-xl text-sm font-medium text-text-secondary bg-surface-low transition-colors disabled:opacity-50"
        >
          {t("edit_cancel")}
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving || !title.trim() || !content.trim()}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity disabled:opacity-40"
          style={{ background: "var(--color-primary-dark)" }}
        >
          {saving ? t("edit_reviewing") : t("edit_save")}
        </button>
      </div>
    </div>
  );
}
