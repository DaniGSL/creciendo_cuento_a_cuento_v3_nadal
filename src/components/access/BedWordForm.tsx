"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import PrimaryButton from "./PrimaryButton";

type Field = "bed" | "word";
type Mode = "register" | "recover";
type FormError = Field | "locked" | "not_found" | "server";

const EMPTY: Record<Field, string> = { bed: "", word: "" };
const MAX_LENGTH: Record<Field, number> = { bed: 12, word: 20 };

const isField = (value: unknown): value is Field =>
  value === "bed" || value === "word";

/**
 * Formulario de cama y palabra de recuperación, sin nombres. Sirve para crear
 * un código (register) y para volver a conseguirlo si se olvida (recover).
 */
export default function BedWordForm({
  mode,
  onCode,
  onBack,
}: {
  mode: Mode;
  onCode: (code: string) => void;
  onBack: () => void;
}) {
  const t = useTranslations("access");
  const prefix = mode === "register" ? "reg" : "rec";
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState<FormError | null>(null);
  const [minutes, setMinutes] = useState(0);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (res.ok) {
        onCode(data.code);
        return;
      }
      if (res.status === 429) {
        setMinutes(data.minutes);
        setError("locked");
      } else if (res.status === 404) {
        setError("not_found");
      } else {
        setError(isField(data.field) ? data.field : "server");
      }
    } catch {
      setError("server");
    } finally {
      setLoading(false);
    }
  };

  const renderField = (field: Field) => (
    <div>
      <label htmlFor={`reg-${field}`} className="block text-sm font-semibold text-text-primary mb-1">
        {t(`reg_${field}`)}
      </label>
      <input
        id={`reg-${field}`}
        type="text"
        value={values[field]}
        onChange={(e) => {
          setValues({ ...values, [field]: e.target.value });
          setError(null);
        }}
        placeholder={t(`reg_${field}_placeholder`)}
        maxLength={MAX_LENGTH[field]}
        required
        disabled={loading}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={error === field}
        aria-describedby={error === field ? `reg-${field}-error` : `reg-${field}-hint`}
        className="w-full text-base px-4 py-3 rounded-xl bg-surface-low border border-transparent focus:outline-none focus:border-primary transition-colors placeholder:text-text-secondary/50 text-text-primary"
        style={{ borderColor: error === field ? "var(--color-danger)" : undefined }}
      />
      {error === field ? (
        <p id={`reg-${field}-error`} role="alert" className="mt-1 text-sm text-danger">
          {t(`err_${field}`)}
        </p>
      ) : (
        <p id={`reg-${field}-hint`} className="mt-1 text-xs text-text-secondary">
          {t(`${prefix}_${field}_hint`)}
        </p>
      )}
    </div>
  );

  return (
    <>
      <div className="mb-6 text-center">
        <div className="text-4xl mb-3" aria-hidden="true">{mode === "register" ? "👶" : "🔑"}</div>
        <h2 className="text-xl font-semibold text-text-primary mb-1">{t(`${prefix}_title`)}</h2>
        <p className="text-text-secondary text-sm">{t(`${prefix}_subtitle`)}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {renderField("bed")}
        {renderField("word")}
        {(error === "locked" || error === "not_found" || error === "server") && (
          <p role="alert" className="text-sm text-danger text-center">
            {error === "server" && t("err_server")}
            {error === "not_found" && t("err_not_found")}
            {error === "locked" && t(`err_${prefix}_locked`, { minutes })}
          </p>
        )}
        <PrimaryButton
          type="submit"
          loading={loading}
          loadingText={t(`${prefix}_loading`)}
          disabled={!values.bed.trim() || !values.word.trim()}
        >
          {t(`${prefix}_submit`)}
        </PrimaryButton>
      </form>

      <p className="mt-4 text-xs text-text-secondary text-center leading-relaxed">
        {t(mode === "register" ? "reg_privacy" : "rec_note")}
      </p>
      <button
        type="button"
        onClick={onBack}
        className="mt-3 w-full py-2 text-sm font-semibold text-primary-dark hover:underline"
      >
        {t("reg_back")}
      </button>
    </>
  );
}
