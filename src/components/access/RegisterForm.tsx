"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import PrimaryButton from "./PrimaryButton";

type Field = "name" | "initials" | "bed";
type RegisterError = Field | "locked" | "server";

const EMPTY: Record<Field, string> = { name: "", initials: "", bed: "" };
const MAX_LENGTH: Record<Field, number> = { name: 24, initials: 8, bed: 12 };

const isField = (value: unknown): value is Field =>
  value === "name" || value === "initials" || value === "bed";

/** Autorregistro: nombre del bebé, iniciales del apellido y cama (opcional). */
export default function RegisterForm({
  onRegistered,
  onBack,
}: {
  onRegistered: (code: string) => void;
  onBack: () => void;
}) {
  const t = useTranslations("access");
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState<RegisterError | null>(null);
  const [minutes, setMinutes] = useState(0);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (res.ok) {
        onRegistered(data.code);
        return;
      }
      if (res.status === 429) {
        setMinutes(data.minutes);
        setError("locked");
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
        {field === "bed" && (
          <span className="font-normal text-text-secondary"> ({t("reg_optional")})</span>
        )}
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
        required={field !== "bed"}
        disabled={loading}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={error === field}
        aria-describedby={error === field ? `reg-${field}-error` : undefined}
        className="w-full text-base px-4 py-3 rounded-xl bg-surface-low border border-transparent focus:outline-none focus:border-primary transition-colors placeholder:text-text-secondary/50 text-text-primary"
        style={{ borderColor: error === field ? "var(--color-danger)" : undefined }}
      />
      {error === field && (
        <p id={`reg-${field}-error`} role="alert" className="mt-1 text-sm text-danger">
          {t(`err_${field}`)}
        </p>
      )}
    </div>
  );

  return (
    <>
      <div className="mb-6 text-center">
        <div className="text-4xl mb-3" aria-hidden="true">👶</div>
        <h2 className="text-xl font-semibold text-text-primary mb-1">{t("reg_title")}</h2>
        <p className="text-text-secondary text-sm">{t("reg_subtitle")}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {renderField("name")}
        {renderField("initials")}
        {renderField("bed")}
        {(error === "locked" || error === "server") && (
          <p role="alert" className="text-sm text-danger text-center">
            {error === "locked" ? t("err_reg_locked", { minutes }) : t("err_server")}
          </p>
        )}
        <PrimaryButton
          type="submit"
          loading={loading}
          loadingText={t("reg_loading")}
          disabled={!values.name.trim() || !values.initials.trim()}
        >
          {t("reg_submit")}
        </PrimaryButton>
      </form>

      <p className="mt-4 text-xs text-text-secondary text-center leading-relaxed">
        {t("reg_purpose")}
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
