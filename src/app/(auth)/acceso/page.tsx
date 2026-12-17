"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import GoldSeal from "@/components/xmas/GoldSeal";
import { requestPageTurn } from "@/components/xmas/PageTurnReveal";

export default function AccesoPage() {
  const router = useRouter();
  const t = useTranslations("access");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Limpia la entrada: solo letras (con tildes), dígitos y guiones; mayúsculas
  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
      .toUpperCase()
      .replace(/[^A-ZÁÉÍÓÚÑ0-9-]/g, "")
      .slice(0, 50);
    setCode(value);
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Error al acceder");
        return;
      }

      // El inicio se descubre pasando la página como en un libro
      requestPageTurn();
      router.push("/");
      router.refresh();
    } catch {
      setError("Error de conexión. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="xmas-sky relative min-h-screen flex items-center justify-center p-4 pt-24 md:pt-4 overflow-hidden">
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
          className="bg-surface-card rounded-3xl p-8"
          style={{ boxShadow: "0 20px 50px rgba(5, 20, 90, 0.35)" }}
        >
          <div className="mb-6 text-center">
            <div className="text-4xl mb-3">⭐</div>
            <h2 className="text-xl font-semibold text-text-primary mb-1">
              {t("title")}
            </h2>
            <p className="text-text-secondary text-sm">
              {t("subtitle")}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <input
                type="text"
                value={code}
                onChange={handleInput}
                placeholder={t("placeholder")}
                className="w-full text-center text-lg font-mono tracking-widest px-4 py-3 rounded-xl bg-surface-low border border-transparent focus:outline-none focus:border-primary transition-colors placeholder:text-text-secondary/50 text-text-primary"
                style={{ borderColor: error ? "var(--color-danger)" : undefined }}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={50}
                disabled={loading}
              />
              {error && (
                <p className="mt-2 text-sm text-danger text-center">{error}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || code.length < 10}
              className="w-full py-3 px-6 rounded-pill font-semibold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                background:
                  "linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)",
                borderRadius: "var(--radius-pill)",
              }}
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg
                    className="animate-spin h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v8H4z"
                    />
                  </svg>
                  {t("loading")}
                </span>
              ) : (
                t("btn")
              )}
            </button>
          </form>

          <p className="mt-6 text-xs text-text-secondary text-center leading-relaxed">
            {t("no_code")}
            <br />
            {t("code_personal")}
          </p>
        </div>

        {/* Privacy note */}
        <p className="mt-4 text-xs text-white/85 text-center">
          {t("privacy")}
        </p>
      </div>
    </div>
  );
}
