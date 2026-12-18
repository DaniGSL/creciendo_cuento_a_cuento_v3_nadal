"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LinkableStory, Patient, PatientStoryLink, StoryRating } from "@/types/patients";
import {
  BED_MAX,
  MAX_REVIEWERS,
  NAME_MAX,
  RATING_COMMENT_MAX,
  REVIEWER_MAX,
  summarizePatient,
} from "@/lib/professionals/patients";

type Status = "locked" | "loading" | "ready" | "error";

const fieldClass =
  "w-full px-3 py-2 rounded-xl border-2 border-transparent text-sm bg-surface-low text-text-primary placeholder:text-text-secondary outline-none focus:border-[var(--color-primary)]";
const primaryBtn =
  "px-4 py-2 rounded-xl text-sm font-semibold text-white transition-opacity disabled:opacity-40";
const ghostBtn =
  "px-3 py-1.5 rounded-xl text-xs font-medium text-text-secondary bg-surface-low hover:text-text-primary transition-colors disabled:opacity-50";

/* ─── Preferencia de vista (fichas / tabla), recordada en este navegador ── */

type ViewMode = "cards" | "table";
const VIEW_KEY = "professionals-view";
const viewListeners = new Set<() => void>();

function readView(): ViewMode {
  try {
    return window.localStorage.getItem(VIEW_KEY) === "table" ? "table" : "cards";
  } catch {
    return "cards";
  }
}
function writeView(mode: ViewMode) {
  try {
    window.localStorage.setItem(VIEW_KEY, mode);
  } catch {
    /* modo privado: solo dura esta visita */
  }
  viewListeners.forEach((l) => l());
}
function subscribeView(listener: () => void) {
  viewListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    viewListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Separa una lista de nombres escrita a mano (comas latinas o árabes, punto y coma). */
function splitNames(input: string): string[] {
  return input
    .split(/[,،;؛\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_REVIEWERS);
}

/* ─── Desbloqueo ──────────────────────────────────────────────────────── */

function UnlockForm({ onUnlocked }: { onUnlocked: () => void }) {
  const t = useTranslations("professionals");
  const tStory = useTranslations("story");
  const [password, setPassword] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        setPassword("");
        onUnlocked();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) setError(tStory("edit_locked_out", { minutes: data.minutes ?? 15 }));
      else if (res.status === 401 && data.error === "wrong_password") setError(tStory("edit_wrong_password"));
      else if (res.status === 503) setError(tStory("edit_not_configured"));
      else setError(tStory("edit_error"));
      setPassword("");
    } catch {
      setError(tStory("edit_error"));
    } finally {
      setChecking(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="bg-surface-card rounded-2xl p-6 max-w-sm mx-auto space-y-4"
      style={{ boxShadow: "var(--shadow-ambient)" }}
    >
      <div className="text-center">
        <div className="text-3xl mb-2" aria-hidden>🔒</div>
        <h2 className="text-lg font-semibold text-text-primary">{t("unlock_title")}</h2>
        <p className="text-xs text-text-secondary mt-1">{t("unlock_subtitle")}</p>
      </div>
      <input
        type="password"
        autoComplete="off"
        autoFocus
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder={tStory("edit_password_placeholder")}
        aria-label={tStory("edit_password_placeholder")}
        maxLength={200}
        className={fieldClass}
      />
      {error && (
        <p role="alert" className="text-xs text-center" style={{ color: "#C0392B" }}>
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={checking || !password}
        className={`${primaryBtn} w-full`}
        style={{ background: "var(--color-primary-dark)" }}
      >
        {checking ? tStory("edit_unlock_checking") : tStory("edit_unlock_submit")}
      </button>
    </form>
  );
}

/* ─── Alta de paciente ────────────────────────────────────────────────── */

function AddPatientForm({ onCreate }: { onCreate: (bed: string, name: string, reviewers: string[]) => Promise<boolean> }) {
  const t = useTranslations("professionals");
  const [bed, setBed] = useState("");
  const [name, setName] = useState("");
  const [reviewers, setReviewers] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bed.trim() || !name.trim() || saving) return;
    setSaving(true);
    const ok = await onCreate(bed, name, splitNames(reviewers));
    setSaving(false);
    if (ok) {
      setBed("");
      setName("");
      setReviewers("");
    }
  };

  return (
    <form
      onSubmit={submit}
      className="bg-surface-card rounded-2xl p-5 space-y-3"
      style={{ boxShadow: "var(--shadow-ambient)" }}
    >
      <h2 className="font-display font-bold text-text-primary">{t("add_title")}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-[8rem_1fr] gap-3">
        <label className="block">
          <span className="text-xs font-semibold text-text-secondary">{t("bed_label")}</span>
          <input value={bed} onChange={(e) => setBed(e.target.value)} maxLength={BED_MAX} placeholder={t("bed_placeholder")} className={`${fieldClass} mt-1`} />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-text-secondary">{t("name_label")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} placeholder={t("name_placeholder")} className={`${fieldClass} mt-1`} />
        </label>
      </div>
      <label className="block">
        <span className="text-xs font-semibold text-text-secondary">{t("reviewers_label")}</span>
        <input
          value={reviewers}
          onChange={(e) => setReviewers(e.target.value)}
          maxLength={(REVIEWER_MAX + 2) * MAX_REVIEWERS}
          placeholder={t("reviewers_placeholder")}
          className={`${fieldClass} mt-1`}
        />
      </label>
      <p className="text-xs text-text-secondary">🔐 {t("privacy_hint")}</p>
      <div className="flex justify-end">
        <button type="submit" disabled={saving || !bed.trim() || !name.trim()} className={primaryBtn} style={{ background: "var(--color-primary-dark)" }}>
          {saving ? t("saving") : t("add_submit")}
        </button>
      </div>
    </form>
  );
}

/* ─── Valoración de un cuento (1–5 estrellas) ─────────────────────────── */

interface RatingProps {
  reviewerName: string;
  story: PatientStoryLink;
  showTitle: boolean;
  current: StoryRating | undefined;
  busy: boolean;
  onSave: (rating: number, comment: string) => Promise<boolean>;
}

function StoryRatingEditor({ reviewerName, story, showTitle, current, busy, onSave }: RatingProps) {
  const t = useTranslations("professionals");
  const [rating, setRating] = useState(current?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(current?.comment ?? "");
  const [saved, setSaved] = useState(false);

  const needsComment = rating > 0 && rating < 5;
  const commentOk = !needsComment || comment.trim().length > 0;
  const changed =
    rating !== (current?.rating ?? 0) ||
    (needsComment && comment.trim() !== (current?.comment ?? "").trim());
  const canSave = rating > 0 && commentOk && changed && !busy;
  const shown = hover || rating;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    if (await onSave(rating, needsComment ? comment : "")) setSaved(true);
  };

  return (
    <form onSubmit={submit} className="ms-6 rounded-xl bg-surface-low px-3 py-2 space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-semibold text-text-secondary">
          {t("rating_label", { name: `\u2068${reviewerName}\u2069` })}
          {showTitle && (
            <>
              {" · "}
              <bdi className="font-normal">{story.title}</bdi>
            </>
          )}
        </span>
        <div className="flex" role="radiogroup" aria-label={t("rating_label", { name: reviewerName })} onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={t("rating_star", { count: n })}
              title={t("rating_star", { count: n })}
              disabled={busy}
              onMouseEnter={() => setHover(n)}
              onClick={() => { setRating(n); setSaved(false); }}
              className="text-xl leading-none px-0.5 transition-transform hover:scale-110 disabled:opacity-50"
              style={{ color: n <= shown ? "#E8A317" : "var(--color-text-secondary, #9CA3AF)", opacity: n <= shown ? 1 : 0.45 }}
            >
              {n <= shown ? "★" : "☆"}
            </button>
          ))}
        </div>
      </div>
      {needsComment && (
        <div className="space-y-1">
          <textarea
            value={comment}
            onChange={(e) => { setComment(e.target.value); setSaved(false); }}
            maxLength={RATING_COMMENT_MAX}
            rows={2}
            required
            placeholder={t("rating_comment_placeholder")}
            aria-label={t("rating_comment_placeholder")}
            className={`${fieldClass} resize-y bg-surface-card`}
          />
          <p className="text-[11px] text-text-secondary flex justify-between gap-2">
            <span>🔐 {commentOk ? t("rating_comment_hint") : t("rating_comment_required")}</span>
            <span aria-hidden>{comment.length}/{RATING_COMMENT_MAX}</span>
          </p>
        </div>
      )}
      {(changed || saved) && (
        <div className="flex items-center justify-end gap-2">
          {saved && !changed && <span className="text-xs text-text-secondary">{t("rating_saved")}</span>}
          {changed && (
            <button type="submit" disabled={!canSave} className={`${primaryBtn} !py-1.5 !text-xs`} style={{ background: "var(--color-primary-dark)" }}>
              {t("rating_save")}
            </button>
          )}
        </div>
      )}
    </form>
  );
}

/* ─── Tarjeta de paciente ─────────────────────────────────────────────── */

interface CardProps {
  patient: Patient;
  linkable: LinkableStory[];
  busy: boolean;
  patch: (id: string, body: object) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
}

function PatientCard({ patient, linkable, busy, patch, remove }: CardProps) {
  const t = useTranslations("professionals");
  const [editing, setEditing] = useState(false);
  const [bed, setBed] = useState(patient.bed);
  const [name, setName] = useState(patient.name);
  const [newReviewer, setNewReviewer] = useState("");
  const [storyId, setStoryId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const p = (body: object) => patch(patient.id, body);

  const allReviewed = patient.reviewers.length > 0 && patient.reviewers.every((r) => r.reviewed);
  const done = patient.storyGenerated && allReviewed;

  return (
    <article
      id={`patient-${patient.id}`}
      tabIndex={-1}
      className="bg-surface-card rounded-2xl p-5 space-y-4 outline-none scroll-mt-24"
      style={{ boxShadow: "var(--shadow-ambient)", opacity: patient.archived ? 0.8 : 1 }}
    >
      {/* Cabecera */}
      {editing ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await p({ action: "update", bed, name })) setEditing(false);
          }}
        >
          <input value={bed} onChange={(e) => setBed(e.target.value)} maxLength={BED_MAX} aria-label={t("bed_label")} className={`${fieldClass} w-24`} />
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} aria-label={t("name_label")} className={`${fieldClass} flex-1 min-w-[8rem]`} />
          <button type="submit" disabled={busy || !bed.trim() || !name.trim()} className={primaryBtn} style={{ background: "var(--color-primary-dark)" }}>
            {t("save")}
          </button>
          <button type="button" className={ghostBtn} onClick={() => { setEditing(false); setBed(patient.bed); setName(patient.name); }}>
            {t("cancel")}
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              {t("bed_short", { bed: `\u2068${patient.bed}\u2069` })}
            </p>
            <h3 className="font-display font-bold text-lg text-text-primary">
              <bdi>{patient.name}</bdi>
              {done && <span className="ms-2 text-sm" title={t("all_done")} aria-label={t("all_done")}>✅</span>}
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={ghostBtn} onClick={() => setEditing(true)} disabled={busy}>
              {t("edit")}
            </button>
            <button type="button" className={ghostBtn} disabled={busy} onClick={() => p({ action: "set_archived", value: !patient.archived })}>
              {patient.archived ? t("restore") : t("archive")}
            </button>
            {confirmDelete ? (
              <>
                <button type="button" className={`${ghostBtn} !text-white`} style={{ background: "var(--color-danger)" }} disabled={busy} onClick={() => remove(patient.id)}>
                  {t("delete_confirm")}
                </button>
                <button type="button" className={ghostBtn} onClick={() => setConfirmDelete(false)}>
                  {t("cancel")}
                </button>
              </>
            ) : (
              <button type="button" className={ghostBtn} disabled={busy} onClick={() => setConfirmDelete(true)}>
                {t("delete")}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Checklist */}
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-wide text-text-secondary mb-1">{t("checklist")}</legend>
        <label className="flex items-center gap-2 text-sm text-text-primary">
          <input type="checkbox" className="w-4 h-4 accent-[var(--color-primary)]" checked={patient.storyGenerated} disabled={busy} onChange={(e) => p({ action: "set_generated", value: e.target.checked })} />
          {t("check_generated")}
        </label>
        {patient.reviewers.map((r) => (
          <div key={r.id} className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm text-text-primary">
              <label className="flex items-center gap-2 flex-1">
                <input type="checkbox" className="w-4 h-4 accent-[var(--color-primary)]" checked={r.reviewed} disabled={busy} onChange={(e) => p({ action: "set_reviewed", reviewerId: r.id, value: e.target.checked })} />
                {t("check_reviewed_by", { name: `\u2068${r.name}\u2069` })}
              </label>
              <button type="button" className="text-xs text-text-secondary hover:text-[var(--color-danger)]" disabled={busy} onClick={() => p({ action: "remove_reviewer", reviewerId: r.id })} aria-label={t("remove_reviewer", { name: r.name })} title={t("remove_reviewer", { name: r.name })}>
                ✕
              </button>
            </div>
            {/* Valoración: aparece al marcar "revisado" (o si ya hay alguna) */}
            {(r.reviewed || r.ratings.length > 0) &&
              (patient.stories.length === 0 ? (
                <p className="ms-6 text-xs text-text-secondary">{t("rating_no_story")}</p>
              ) : (
                patient.stories.map((s) => {
                  const current = r.ratings.find((x) => x.storyId === s.id);
                  return (
                    <StoryRatingEditor
                      key={s.id}
                      reviewerName={r.name}
                      story={s}
                      showTitle={patient.stories.length > 1}
                      current={current}
                      busy={busy}
                      onSave={(rating, comment) =>
                        p({ action: "rate_story", reviewerId: r.id, storyId: s.id, rating, comment })
                      }
                    />
                  );
                })
              ))}
          </div>
        ))}
        {patient.reviewers.length === 0 && <p className="text-xs text-text-secondary">{t("no_reviewers")}</p>}
        {patient.reviewers.length < MAX_REVIEWERS && (
          <form
            className="flex gap-2 pt-1"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newReviewer.trim()) return;
              if (await p({ action: "add_reviewer", name: newReviewer })) setNewReviewer("");
            }}
          >
            <input value={newReviewer} onChange={(e) => setNewReviewer(e.target.value)} maxLength={REVIEWER_MAX} placeholder={t("add_reviewer_placeholder")} aria-label={t("add_reviewer_placeholder")} className={`${fieldClass} flex-1`} />
            <button type="submit" className={ghostBtn} disabled={busy || !newReviewer.trim()}>
              {t("add_reviewer")}
            </button>
          </form>
        )}
      </fieldset>

      {/* Cuentos */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">{t("stories")}</p>
        {patient.stories.length === 0 && <p className="text-xs text-text-secondary">{t("no_stories")}</p>}
        <ul className="space-y-1.5">
          {patient.stories.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span aria-hidden>📖</span>
              <bdi className="flex-1 min-w-0 truncate text-text-primary">{s.title}</bdi>
              <Link href={`/profesionales/cuento/${s.id}`} className="text-xs font-semibold underline" style={{ color: "var(--color-primary)" }}>
                {t("open_download")}
              </Link>
              <button type="button" className="text-xs text-text-secondary hover:text-[var(--color-danger)]" disabled={busy} onClick={() => p({ action: "unlink_story", storyId: s.id })}>
                {t("unlink")}
              </button>
            </li>
          ))}
        </ul>
        {!patient.archived && (
          <form
            className="flex gap-2 pt-1"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!storyId) return;
              if (await p({ action: "link_story", storyId })) setStoryId("");
            }}
          >
            <select value={storyId} onChange={(e) => setStoryId(e.target.value)} aria-label={t("link_select")} className={`${fieldClass} flex-1 min-w-0`}>
              <option value="">{linkable.length ? t("link_select") : t("link_none")}</option>
              {linkable.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <button type="submit" className={ghostBtn} disabled={busy || !storyId}>
              {t("link")}
            </button>
          </form>
        )}
      </div>
    </article>
  );
}

/* ─── Vista de tabla (todos los pacientes, sin decir quién lo ha hecho) ── */

function PatientTable({ patients, onOpen }: { patients: Patient[]; onOpen: (id: string) => void }) {
  const t = useTranslations("professionals");
  const rows = [...patients.filter((p) => !p.archived), ...patients.filter((p) => p.archived)].map((p) => ({
    patient: p,
    summary: summarizePatient(p),
  }));
  const generated = rows.filter((r) => r.patient.storyGenerated).length;
  const reviewed = rows.filter((r) => r.summary.reviewed).length;

  const th = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-text-secondary whitespace-nowrap";
  const td = "px-3 py-2 align-top text-sm text-text-primary";
  const yes = <span className="font-semibold" style={{ color: "var(--color-primary-dark)" }}>✓</span>;
  const no = <span className="text-text-secondary">○</span>;

  return (
    <section className="space-y-3" aria-label={t("table_view")}>
      <h2 className="font-display font-bold text-text-primary">
        {t("active_patients")} <span className="text-text-secondary font-normal">({patients.length})</span>
      </h2>
      <p className="text-xs text-text-secondary">
        {t("table_summary", { generated, reviewed, total: patients.length })}
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-text-secondary">{t("empty")}</p>
      ) : (
        <div className="bg-surface-card rounded-2xl overflow-x-auto" style={{ boxShadow: "var(--shadow-ambient)" }}>
          <table className="w-full min-w-[36rem] border-collapse">
            <thead className="bg-surface-low">
              <tr>
                <th scope="col" className={th}>{t("bed_label")}</th>
                <th scope="col" className={th}>{t("col_patient")}</th>
                <th scope="col" className={`${th} text-center`}>{t("check_generated")}</th>
                <th scope="col" className={`${th} text-center`}>{t("col_reviewed")}</th>
                <th scope="col" className={`${th} text-center`}>{t("col_rating")}</th>
                <th scope="col" className={th}>{t("stories")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ patient: p, summary: s }) => (
                <tr key={p.id} className="border-t border-[var(--color-surface-low,#eee)]" style={{ opacity: p.archived ? 0.6 : 1 }}>
                  <td className={`${td} whitespace-nowrap font-semibold`}><bdi>{p.bed}</bdi></td>
                  <td className={td}>
                    <button
                      type="button"
                      onClick={() => onOpen(p.id)}
                      className="text-start underline decoration-dotted underline-offset-2 hover:text-[var(--color-primary)]"
                      title={t("table_open_card")}
                    >
                      <bdi>{p.name}</bdi>
                    </button>
                    {s.done && <span className="ms-1.5" title={t("all_done")} aria-label={t("all_done")}>✅</span>}
                    {p.archived && <span className="ms-1.5 text-xs text-text-secondary">({t("archived_badge")})</span>}
                  </td>
                  <td className={`${td} text-center`} aria-label={p.storyGenerated ? t("yes") : t("no")}>
                    {p.storyGenerated ? yes : no}
                  </td>
                  <td className={`${td} text-center whitespace-nowrap`}>
                    {s.reviewersTotal === 0 ? (
                      <span className="text-text-secondary" title={t("no_reviewers")}>—</span>
                    ) : s.reviewed ? (
                      <span title={t("reviewed_count", { done: s.reviewersDone, total: s.reviewersTotal })}>{yes}</span>
                    ) : (
                      <span className="text-text-secondary" title={t("reviewed_count", { done: s.reviewersDone, total: s.reviewersTotal })}>
                        {s.reviewersDone}/{s.reviewersTotal}
                      </span>
                    )}
                  </td>
                  <td className={`${td} text-center whitespace-nowrap`}>
                    {s.ratingAvg === null ? (
                      <span className="text-text-secondary">—</span>
                    ) : (
                      <span title={t("rating_avg", { avg: s.ratingAvg, count: s.ratingCount })}>
                        <span style={{ color: "#E8A317" }} aria-hidden>★</span> {s.ratingAvg.toLocaleString()}
                      </span>
                    )}
                  </td>
                  <td className={td}>
                    {p.stories.length === 0 ? (
                      <span className="text-text-secondary">—</span>
                    ) : (
                      <ul className="space-y-0.5">
                        {p.stories.map((st) => (
                          <li key={st.id}>
                            <Link href={`/profesionales/cuento/${st.id}`} className="underline" style={{ color: "var(--color-primary)" }}>
                              <bdi>{st.title}</bdi>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ─── Área completa ───────────────────────────────────────────────────── */

export default function ProfessionalArea({ initialUnlocked }: { initialUnlocked: boolean }) {
  const t = useTranslations("professionals");
  const [status, setStatus] = useState<Status>(initialUnlocked ? "loading" : "locked");
  const [patients, setPatients] = useState<Patient[]>([]);
  const [linkable, setLinkable] = useState<LinkableStory[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const view = useSyncExternalStore(subscribeView, readView, () => "cards" as ViewMode);
  const [openArchived, setOpenArchived] = useState(false);

  /** Desde la tabla: pasa a fichas y lleva a la del paciente. */
  const openCard = (id: string) => {
    if (patients.find((x) => x.id === id)?.archived) setOpenArchived(true);
    writeView("cards");
    requestAnimationFrame(() => {
      const el = document.getElementById(`patient-${id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      el?.focus({ preventScroll: true });
    });
  };

  /** Interpreta errores comunes; devuelve true si la respuesta fue OK. */
  const handle = useCallback(
    async (res: Response): Promise<boolean> => {
      if (res.ok) return true;
      const data = await res.json().catch(() => ({}));
      if (res.status === 403 || res.status === 401) {
        setStatus("locked");
        setMessage(t("session_expired"));
      } else if (data.error === "too_many_reviewers") {
        setMessage(t("too_many_reviewers", { max: MAX_REVIEWERS }));
      } else if (data.error === "already_linked") {
        setMessage(t("already_linked"));
      } else {
        setMessage(t("error"));
      }
      return false;
    },
    [t]
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/profesionales/pacientes", { cache: "no-store" });
      if (!(await handle(res))) {
        setStatus((s) => (s === "loading" ? "error" : s));
        return;
      }
      const data = await res.json();
      setPatients(data.patients ?? []);
      setLinkable(data.linkableStories ?? []);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [handle]);

  useEffect(() => {
    // Carga de datos externos (API); el setState ocurre tras el fetch.
    if (status === "loading") load();
  }, [status, load]);

  const run = async (fn: () => Promise<Response>): Promise<boolean> => {
    setBusy(true);
    setMessage(null);
    try {
      const ok = await handle(await fn());
      if (ok) await load();
      return ok;
    } catch {
      setMessage(t("error"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const json = (method: string, body: object) => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const create = (bed: string, name: string, reviewers: string[]) =>
    run(() => fetch("/api/profesionales/pacientes", json("POST", { bed, name, reviewers })));
  const patch = (id: string, body: object) =>
    run(() => fetch(`/api/profesionales/pacientes/${id}`, json("PATCH", body)));
  const remove = async (id: string) => {
    await run(() => fetch(`/api/profesionales/pacientes/${id}`, { method: "DELETE" }));
  };
  const purgeAll = async () => {
    if (await run(() => fetch("/api/profesionales/pacientes", json("DELETE", { confirm: "ALL" })))) {
      setConfirmPurge(false);
    }
  };

  const lock = async () => {
    await fetch("/api/editor/unlock", { method: "DELETE" }).catch(() => {});
    setPatients([]);
    setLinkable([]);
    setStatus("locked");
  };

  const active = patients.filter((p) => !p.archived);
  const archived = patients.filter((p) => p.archived);
  const cardProps = { linkable, busy, patch, remove };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl md:text-3xl text-text-primary">{t("title")}</h1>
          <p className="text-sm text-text-secondary mt-1">{t("subtitle")}</p>
        </div>
        {status !== "locked" && (
          <button type="button" onClick={lock} className={ghostBtn}>
            🔒 {t("lock")}
          </button>
        )}
      </header>

      {message && (
        <div role="alert" className="rounded-xl px-4 py-3 text-sm" style={{ background: "rgba(192,57,43,0.08)", color: "#C0392B" }}>
          {message}
        </div>
      )}

      {status === "locked" && <UnlockForm onUnlocked={() => { setMessage(null); setStatus("loading"); }} />}
      {status === "loading" && <p className="text-center text-sm text-text-secondary">{t("loading")}</p>}
      {status === "error" && <p className="text-center text-sm text-text-secondary">{t("error")}</p>}

      {status === "ready" && (
        <>
          <AddPatientForm onCreate={create} />

          <div role="group" aria-label={t("view_label")} className="inline-flex rounded-xl bg-surface-low p-1 text-sm">
            {(["cards", "table"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                onClick={() => writeView(mode)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${view === mode ? "bg-surface-card text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"}`}
              >
                {mode === "cards" ? `🗂️ ${t("cards_view")}` : `📋 ${t("table_view")}`}
              </button>
            ))}
          </div>

          {view === "table" && <PatientTable patients={patients} onOpen={openCard} />}

          {view === "cards" && (
          <>
          <section className="space-y-4" aria-label={t("active_patients")}>
            <h2 className="font-display font-bold text-text-primary">
              {t("active_patients")} <span className="text-text-secondary font-normal">({active.length})</span>
            </h2>
            {active.length === 0 && <p className="text-sm text-text-secondary">{t("empty")}</p>}
            {active.map((p) => (
              <PatientCard key={`${p.id}-${p.bed}-${p.name}`} patient={p} {...cardProps} />
            ))}
          </section>

          {archived.length > 0 && (
            <details className="space-y-4" open={openArchived} onToggle={(e) => setOpenArchived(e.currentTarget.open)}>
              <summary className="cursor-pointer font-display font-bold text-text-primary">
                {t("archived_patients")} <span className="text-text-secondary font-normal">({archived.length})</span>
              </summary>
              <div className="space-y-4 pt-3">
                {archived.map((p) => (
                  <PatientCard key={`${p.id}-${p.bed}-${p.name}`} patient={p} {...cardProps} />
                ))}
              </div>
            </details>
          )}
          </>
          )}

          {patients.length > 0 && (
            <section className="rounded-2xl p-5 space-y-2 border border-dashed" style={{ borderColor: "var(--color-danger)" }}>
              <h2 className="font-display font-bold text-text-primary">{t("purge_title")}</h2>
              <p className="text-xs text-text-secondary">{t("purge_text")}</p>
              {confirmPurge ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={purgeAll} className={primaryBtn} style={{ background: "var(--color-danger)" }}>
                    {t("purge_confirm", { count: patients.length })}
                  </button>
                  <button type="button" className={ghostBtn} onClick={() => setConfirmPurge(false)}>
                    {t("cancel")}
                  </button>
                </div>
              ) : (
                <button type="button" disabled={busy} onClick={() => setConfirmPurge(true)} className={ghostBtn}>
                  {t("purge_button")}
                </button>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
