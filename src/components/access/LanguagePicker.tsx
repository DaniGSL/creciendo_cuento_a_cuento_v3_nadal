"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import Flag from "@/components/layout/Flag";
import { UI_LANGUAGES, type UiLang } from "@/lib/languages";

/** Banderas e idiomas bajo el panel de acceso: cambian la página al momento. */
export default function LanguagePicker({ onChosen }: { onChosen: (lang: UiLang) => void }) {
  const t = useTranslations("access");
  const locale = useLocale();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();

  const choose = async (lang: UiLang) => {
    setSaving(true);
    try {
      const res = await fetch("/api/auth/language", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang }),
      });
      if (!res.ok) return;
      onChosen(lang);
      startTransition(() => router.refresh());
    } catch {
      // Sin conexión: la página se queda en el idioma actual
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="group" aria-label={t("language")} className="mt-5 grid grid-cols-3 gap-2">
      {UI_LANGUAGES.map(({ value, label }) => {
        const active = value === locale;
        return (
          <button
            key={value}
            type="button"
            lang={value}
            aria-pressed={active}
            disabled={saving || refreshing}
            onClick={() => choose(value)}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-1.5 py-2 text-sm font-semibold max-[359px]:gap-1 max-[359px]:px-0.5 max-[359px]:text-xs transition-colors ${
              active
                ? "bg-white text-primary-dark ring-2 ring-tertiary"
                : "bg-white/15 text-white hover:bg-white/25"
            }`}
          >
            <Flag lang={value} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
