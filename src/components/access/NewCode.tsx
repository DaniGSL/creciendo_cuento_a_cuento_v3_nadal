"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import PrimaryButton from "./PrimaryButton";

/** Código recién creado o recuperado, para guardarlo antes de entrar. */
export default function NewCode({
  code,
  recovered,
  loading,
  error,
  onEnter,
}: {
  code: string;
  recovered: boolean;
  loading: boolean;
  error: string;
  onEnter: () => void;
}) {
  const t = useTranslations("access");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Sin permiso para copiar: el código se puede seleccionar a mano
    }
  };

  return (
    <div className="text-center">
      <div className="text-4xl mb-3" aria-hidden="true">🌟</div>
      <h2 className="text-xl font-semibold text-text-primary mb-1">{t(recovered ? "rec_found" : "new_title")}</h2>
      <p className="text-text-secondary text-sm mb-5">{t("new_subtitle")}</p>

      <p
        dir="ltr"
        data-testid="new-code"
        className="select-all rounded-xl border-2 border-dashed border-primary bg-surface-low px-2 py-4 font-mono text-base sm:text-lg font-bold text-text-primary"
      >
        {code}
      </p>
      <button
        type="button"
        onClick={copy}
        className="my-3 px-4 py-2 text-sm font-semibold text-primary-dark hover:underline"
      >
        <span aria-live="polite">{copied ? `✓ ${t("copied")}` : t("copy")}</span>
      </button>

      <PrimaryButton type="button" onClick={onEnter} loading={loading} loadingText={t("loading")}>
        {t("new_enter")}
      </PrimaryButton>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">{error}</p>
      )}
      {!recovered && (
        <p className="mt-4 text-xs text-text-secondary leading-relaxed">{t("new_lost")}</p>
      )}
    </div>
  );
}
