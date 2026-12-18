"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Story } from "@/types/database";

type State = "idle" | "generating" | "sending" | "done" | "error";

interface Props {
  story: Story;
  /** Campaña de Navidad: solo profesionales (modo profesional desbloqueado). */
  locked: boolean;
  /** La cookie de profesional caducó mientras la página estaba abierta. */
  onLocked?: () => void;
}

export default function SendEmailButton({ story, locked, onLocked }: Props) {
  const t = useTranslations("story");
  const [state, setState] = useState<State>("idle");
  const [showNotice, setShowNotice] = useState(false);

  const handleSend = async () => {
    if (locked) {
      setShowNotice((v) => !v);
      return;
    }
    setShowNotice(false);
    setState("generating");
    try {
      const { getPdfBase64 } = await import("@/lib/pdf/get-pdf-base64");
      const pdfBase64 = await getPdfBase64(story);

      setState("sending");
      const res = await fetch(`/api/stories/${story.id}/send-pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdfBase64 }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 && data.error === "locked") {
          setState("idle");
          setShowNotice(true);
          onLocked?.();
          return;
        }
        throw new Error(data.error ?? "Error al enviar");
      }

      setState("done");
      setTimeout(() => setState("idle"), 3500);
    } catch (e) {
      console.error("SendEmailButton:", e);
      setState("error");
      setTimeout(() => setState("idle"), 4000);
    }
  };

  const isBusy = state === "generating" || state === "sending";

  return (
    <div>
      <button
        type="button"
        onClick={handleSend}
        disabled={isBusy || state === "done"}
        aria-label={t("send_email_aria")}
        aria-expanded={locked ? showNotice : undefined}
        className="flex items-center gap-1.5 text-sm transition-colors disabled:opacity-50"
        style={{
          color:
            state === "done"
              ? "var(--color-success, #16A34A)"
              : state === "error"
              ? "var(--color-danger, #EF4444)"
              : "var(--color-text-secondary)",
        }}
      >
        {/* Icon */}
        {isBusy ? (
          <svg
            className="animate-spin h-4 w-4 flex-shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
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
        ) : state === "done" ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
        ) : locked ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
            />
          </svg>
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75"
            />
          </svg>
        )}

        {/* Label */}
        <span>
          {state === "generating"
            ? t("generating_pdf")
            : state === "sending"
            ? t("sending")
            : state === "done"
            ? t("sent")
            : state === "error"
            ? t("send_error")
            : t("send_email")}
        </span>
      </button>
      {showNotice && (
        <p
          role="status"
          className="mt-2 max-w-xs rounded-xl px-3 py-2 text-xs"
          style={{ background: "rgba(217,119,6,0.10)", color: "#92400E" }}
        >
          {t("send_unavailable")}
        </p>
      )}
    </div>
  );
}
