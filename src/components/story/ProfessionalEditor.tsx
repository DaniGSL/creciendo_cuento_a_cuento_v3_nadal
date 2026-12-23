"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Story } from "@/types/database";
import ClinicalApproval, { type Rejection } from "@/components/story/ClinicalApproval";
import StoryCover from "@/components/story/StoryCover";
import {
  MAX_COVER_REQUEST_LENGTH,
  MAX_COVER_TOTAL,
  coverRegenerationsLeft,
} from "@/lib/cover/limits";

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

/* ─── Rehacer la ilustración ──────────────────────────────────────────── */

interface CoverRedoProps {
  storyId: string;
  attempts: number;
  onCoverChanged: (attempts: number) => void;
  onEditorExpired: () => void;
}

type RedoNotice = { kind: "ok" | "error"; text: string } | null;

/**
 * Muestra la ilustración actual y permite rehacerla con una petición breve
 * (p. ej. "que solo salga el gato"). La petición se suma al cuento cuando el
 * servidor describe la escena; nunca se envía tal cual al modelo de imágenes.
 */
function CoverRedo({ storyId, attempts, onCoverChanged, onEditorExpired }: CoverRedoProps) {
  const t = useTranslations("story");
  const [wish, setWish] = useState("");
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<RedoNotice>(null);
  const [version, setVersion] = useState(0);
  const remaining = coverRegenerationsLeft({ cover_attempts: attempts });

  const redo = async () => {
    if (working || remaining <= 0) return;
    setWorking(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/stories/${storyId}/cover/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: wish.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (typeof data.remaining === "number") onCoverChanged(MAX_COVER_TOTAL - data.remaining);
      if (res.ok) {
        setVersion((v) => v + 1);
        setWish("");
        setNotice({ kind: "ok", text: t("cover_redo_done") });
        return;
      }
      if (res.status === 403) {
        setNotice({ kind: "error", text: t("edit_session_expired") });
        onEditorExpired();
        return;
      }
      const key =
        data.error === "busy" ? "cover_redo_busy"
        : data.error === "limit" ? "cover_redo_none_left"
        : data.error === "unsafe" ? "cover_redo_unsafe"
        : data.error === "disabled" ? "cover_redo_disabled"
        : "cover_redo_failed";
      setNotice({ kind: "error", text: t(key) });
    } catch {
      setNotice({ kind: "error", text: t("cover_redo_failed") });
    } finally {
      setWorking(false);
    }
  };

  const fieldClass =
    "w-full px-4 py-2.5 rounded-xl border-2 border-transparent bg-surface-low text-text-primary outline-none focus:border-[var(--color-primary)]";

  return (
    <section className="space-y-3">
      <span className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
        {t("cover_redo_title")}
      </span>

      <div className="-mx-6">
        {working ? (
          <div className="px-6 pb-4">
            <div
              role="status"
              className="w-full rounded-2xl flex flex-col items-center justify-center gap-2 text-sm text-text-secondary animate-pulse text-center px-4"
              style={{ aspectRatio: "4 / 3", background: "rgba(30,111,224,0.08)" }}
            >
              <span aria-hidden="true" className="text-3xl">🎨</span>
              {t("cover_redo_working")}
            </div>
          </div>
        ) : (
          <StoryCover key={version} storyId={storyId} />
        )}
      </div>

      {remaining > 0 ? (
        <>
          <p className="text-xs text-text-secondary">{t("cover_redo_hint")}</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              dir="auto"
              value={wish}
              onChange={(e) => setWish(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  redo();
                }
              }}
              maxLength={MAX_COVER_REQUEST_LENGTH}
              disabled={working}
              placeholder={t("cover_redo_placeholder")}
              aria-label={t("cover_redo_placeholder")}
              className={`${fieldClass} text-sm flex-1 disabled:opacity-50`}
            />
            <button
              type="button"
              onClick={redo}
              disabled={working}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-40 whitespace-nowrap"
              style={{ background: "rgba(30,111,224,0.12)", color: "var(--color-primary-dark)" }}
            >
              🎨 {t("cover_redo_button")}
            </button>
          </div>
          <p className="text-xs text-text-secondary">{t("cover_redo_left", { count: remaining })}</p>
        </>
      ) : (
        <p className="text-xs text-text-secondary">{t("cover_redo_none_left")}</p>
      )}

      {notice && (
        <p
          role={notice.kind === "error" ? "alert" : "status"}
          className="rounded-xl px-4 py-2.5 text-sm"
          style={
            notice.kind === "ok"
              ? { background: "rgba(95,167,119,0.12)", color: "#2F6B43" }
              : { background: "rgba(192,57,43,0.08)", color: "#C0392B" }
          }
        >
          {notice.text}
        </p>
      )}

      <hr className="border-black/5" />
    </section>
  );
}

/* ─── Formulario de edición ───────────────────────────────────────────── */

interface EditFormProps {
  story: Story;
  isRtl: boolean;
  onCancel: () => void;
  /** `clinical`: guardado con la clave clínica, no por el revisor. */
  onSaved: (story: Story, clinical: boolean) => void;
  onEditorExpired: () => void;
  /** La ilustración se ha rehecho: nuevo número de intentos usados. */
  onCoverChanged: (attempts: number) => void;
}

export function StoryEditForm({
  story,
  isRtl,
  onCancel,
  onSaved,
  onEditorExpired,
  onCoverChanged,
}: EditFormProps) {
  const t = useTranslations("story");
  const [title, setTitle] = useState(story.title);
  const [content, setContent] = useState(story.content);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [rejection, setRejection] = useState<Rejection | null>(null);

  const dir = isRtl ? "rtl" : "ltr";

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    setReason(null);
    setRejection(null);
    try {
      const res = await fetch(`/api/stories/${story.id}/edit`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.story) {
        onSaved(data.story as Story, false);
        return;
      }
      if (res.status === 422) {
        setError(t("edit_rejected"));
        if (data.motivo) setReason(data.motivo);
        if (data.permit) {
          setRejection({ title, content, motivo: data.motivo ?? null, permit: data.permit });
        }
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
      <CoverRedo
        storyId={story.id}
        attempts={story.cover_attempts ?? 0}
        onCoverChanged={onCoverChanged}
        onEditorExpired={onEditorExpired}
      />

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

      {/* Si se cambia el texto, tiene que volver a pasar por el revisor */}
      {rejection && rejection.title === title && rejection.content === content && (
        <ClinicalApproval
          key={rejection.permit}
          rejection={rejection}
          onApproved={(saved) => onSaved(saved, true)}
        />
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
