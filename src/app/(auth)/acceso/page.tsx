"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import BedWordForm from "@/components/access/BedWordForm";
import LanguagePicker from "@/components/access/LanguagePicker";
import NewCode from "@/components/access/NewCode";
import PrimaryButton from "@/components/access/PrimaryButton";
import GoldSeal from "@/components/xmas/GoldSeal";
import { requestPageTurn } from "@/components/xmas/PageTurnReveal";
import type { UiLang } from "@/lib/languages";

type View = "login" | "register" | "recover" | "new-code" | "recovered-code";
type LoginError = { key: "err_code" | "err_locked" | "err_server"; minutes: number };

export default function AccesoPage() {
  const router = useRouter();
  const t = useTranslations("access");
  const [view, setView] = useState<View>("login");
  const [code, setCode] = useState("");
  // Idioma elegido con las banderas: se guarda en el perfil al entrar
  const [chosenLang, setChosenLang] = useState<UiLang | null>(null);
  const [error, setError] = useState<LoginError | null>(null);
  const [loading, setLoading] = useState(false);
  const errorText = error ? t(error.key, { minutes: error.minutes }) : "";

  // Limpia la entrada: solo letras (con tildes), dígitos y guiones; mayúsculas
  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
      .toUpperCase()
      .replace(/[^A-ZÁÉÍÓÚÑ0-9-]/g, "")
      .slice(0, 50);
    setCode(value);
    setError(null);
  };

  const login = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, lang: chosenLang ?? undefined }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError({
          key:
            res.status === 429 ? "err_locked" : res.status < 500 ? "err_code" : "err_server",
          minutes: data?.minutes ?? 1,
        });
        return;
      }

      // El inicio se descubre pasando la página como en un libro
      requestPageTurn();
      router.push("/");
      router.refresh();
    } catch {
      setError({ key: "err_server", minutes: 0 });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="xmas-sky relative min-h-screen flex items-center justify-center p-4 pt-24 md:py-8 overflow-hidden">
      <div className="snowfall" aria-hidden="true" />
      {/* Sello dorado del premio: en un lateral en PC, arriba a la derecha en móvil */}
      <GoldSeal className="absolute z-10 -rotate-12 drop-shadow-lg w-20 top-2 right-2 sm:w-28 md:w-40 lg:w-44 md:top-10 md:right-auto md:left-10 lg:left-16" />
      <div className="relative w-full max-w-md">
        {/* Logo / Title */}
        <div className="text-center mb-8 text-white">
          <h1 className="font-display font-extrabold text-3xl md:text-4xl mb-2">
            Creciendo Cuento a Cuento
          </h1>
          <p className="text-white/90 text-sm md:text-base font-semibold">
            {t("tagline")}
          </p>
        </div>

        {/* Card */}
        <div
          className="bg-surface-card rounded-3xl p-6 sm:p-8"
          style={{ boxShadow: "0 20px 50px rgba(5, 20, 90, 0.35)" }}
        >
          {(view === "register" || view === "recover") && (
            <BedWordForm
              key={view}
              mode={view}
              onCode={(newCode) => {
                setCode(newCode);
                setView(view === "register" ? "new-code" : "recovered-code");
              }}
              onBack={() => setView("login")}
            />
          )}

          {(view === "new-code" || view === "recovered-code") && (
            <NewCode
              code={code}
              recovered={view === "recovered-code"}
              loading={loading}
              error={errorText}
              onEnter={login}
            />
          )}

          {view === "login" && (
            <>
              <div className="mb-6 text-center">
                <div className="text-4xl mb-3">⭐</div>
                <h2 className="text-xl font-semibold text-text-primary mb-1">
                  {t("title")}
                </h2>
                <p className="text-text-secondary text-sm">{t("subtitle")}</p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  login();
                }}
                className="space-y-4"
              >
                <div>
                  <input
                    type="text"
                    dir="ltr"
                    value={code}
                    onChange={handleInput}
                    placeholder={t("placeholder")}
                    aria-label={t("title")}
                    className="w-full text-center text-lg font-mono tracking-widest px-4 py-3 rounded-xl bg-surface-low border border-transparent focus:outline-none focus:border-primary transition-colors placeholder:text-text-secondary/50 text-text-primary"
                    style={{ borderColor: error ? "var(--color-danger)" : undefined }}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={50}
                    disabled={loading}
                  />
                  {errorText && (
                    <p role="alert" className="mt-2 text-sm text-danger text-center">
                      {errorText}
                    </p>
                  )}
                </div>

                <PrimaryButton
                  type="submit"
                  loading={loading}
                  loadingText={t("loading")}
                  disabled={code.length < 10}
                >
                  {t("btn")}
                </PrimaryButton>
              </form>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView("recover");
                }}
                className="mt-3 w-full py-2 text-sm font-semibold text-primary-dark hover:underline"
              >
                {t("rec_link")}
              </button>

              <div className="mt-3 border-t border-chip pt-5 text-center">
                <p className="mb-3 text-sm text-text-secondary">{t("no_code")}</p>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setView("register");
                  }}
                  className="w-full rounded-pill border-2 border-primary px-6 py-2.5 font-semibold text-primary-dark transition-colors hover:bg-surface-low"
                >
                  {t("register_btn")}
                </button>
              </div>
            </>
          )}
        </div>

        <LanguagePicker onChosen={setChosenLang} />
      </div>
    </div>
  );
}
