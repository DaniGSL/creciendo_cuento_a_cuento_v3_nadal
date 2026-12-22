import type { ReactNode } from "react";
import type { UiLang } from "@/lib/languages";

/**
 * Banderas en SVG: Windows no dibuja las banderas emoji (muestra "ES", "FR"…)
 * y no hay emoji para la catalana ni la gallega.
 */
const star = (cx: number, cy: number, r: number, rotate = 0) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = ((i * 36 - 90 + rotate) * Math.PI) / 180;
    const d = i % 2 ? r * 0.382 : r;
    return `${(cx + d * Math.cos(a)).toFixed(2)},${(cy + d * Math.sin(a)).toFixed(2)}`;
  }).join(" ");

const FLAGS: Record<UiLang, ReactNode> = {
  es: (
    <>
      <path fill="#C60B1E" d="M0 0h30v20H0z" />
      <path fill="#FFC400" d="M0 5h30v10H0z" />
      <path fill="#C60B1E" d="M7 7.5h4v3.2a2 2 0 0 1-4 0z" />
    </>
  ),
  ca: (
    <>
      <path fill="#FCDD09" d="M0 0h30v20H0z" />
      <path stroke="#DA121A" strokeWidth="2.22" d="M0 3.33h30M0 7.78h30M0 12.22h30M0 16.67h30" />
    </>
  ),
  gl: (
    <>
      <path fill="#fff" d="M0 0h30v20H0z" />
      <path stroke="#0099CC" strokeWidth="5" d="M-3-2 33 22" />
    </>
  ),
  en: (
    <>
      <path fill="#012169" d="M0 0h30v20H0z" />
      <path stroke="#fff" strokeWidth="4" d="m0 0 30 20M30 0 0 20" />
      <path stroke="#C8102E" strokeWidth="1.6" d="m0 0 30 20M30 0 0 20" />
      <path stroke="#fff" strokeWidth="6.6" d="M15 0v20M0 10h30" />
      <path stroke="#C8102E" strokeWidth="4" d="M15 0v20M0 10h30" />
    </>
  ),
  fr: (
    <>
      <path fill="#fff" d="M0 0h30v20H0z" />
      <path fill="#0055A4" d="M0 0h10v20H0z" />
      <path fill="#EF4135" d="M20 0h10v20H20z" />
    </>
  ),
  pt: (
    <>
      <path fill="#FF0000" d="M0 0h30v20H0z" />
      <path fill="#006600" d="M0 0h12v20H0z" />
      <circle cx="12" cy="10" r="3.8" fill="#FFCC00" />
      <path fill="#fff" stroke="#D00" strokeWidth="1" d="M10 7.8h4v2.7a2 2 0 0 1-4 0z" />
    </>
  ),
  ar: (
    <>
      <path fill="#C1272D" d="M0 0h30v20H0z" />
      <path
        fill="none"
        stroke="#006233"
        strokeWidth="1"
        d="m15 5.2 2.82 8.68-7.38-5.36h9.12l-7.38 5.36z"
      />
    </>
  ),
  ur: (
    <>
      <path fill="#01411C" d="M0 0h30v20H0z" />
      <path fill="#fff" d="M0 0h7.5v20H0z" />
      <circle cx="18.5" cy="10.3" r="5.2" fill="#fff" />
      <circle cx="20" cy="9" r="4.7" fill="#01411C" />
      <polygon fill="#fff" points={star(21.6, 7, 1.9, 20)} />
    </>
  ),
  ru: (
    <>
      <path fill="#fff" d="M0 0h30v20H0z" />
      <path fill="#0039A6" d="M0 6.67h30V20H0z" />
      <path fill="#D52B1E" d="M0 13.33h30V20H0z" />
    </>
  ),
};

export default function Flag({ lang }: { lang: UiLang }) {
  return (
    <svg
      viewBox="0 0 30 20"
      aria-hidden="true"
      className="h-4 w-6 shrink-0 rounded-[3px] ring-1 ring-black/15"
    >
      {FLAGS[lang]}
    </svg>
  );
}
