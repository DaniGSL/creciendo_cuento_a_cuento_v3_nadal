/**
 * xmas-theme.ts — Estética navideña compartida por los dos generadores de PDF
 * (LTR con pdfmake y RTL con html2canvas + jsPDF).
 *
 * Contiene:
 *  - Paleta y medidas de página (en puntos PDF, A4).
 *  - La cenefa de copos de nieve, definida como primitivas geométricas que se
 *    pueden pintar como SVG (pdfmake, vectorial) o sobre un <canvas> (RTL).
 *  - El pie final traducido a cada idioma de cuento.
 *
 * No depende del navegador: se puede importar desde tests en Node.
 */

import type { StoryLanguage } from "@/types/database";

// ─── Paleta y medidas ─────────────────────────────────────────────────────────

export const XMAS_COLORS = {
  navy: "#0B1F73", // titulares y estrella grande
  blue: "#1E6FE0",
  blueDark: "#0A3FB8",
  blueLight: "#9DB9EC", // copos pequeños
  gold: "#FCC900",
  goldDeep: "#E5AE00", // borde del dorado para que se lea sobre blanco
  text: "#1F2A44",
  muted: "#5B6B93",
} as const;

/** A4 en puntos PDF. */
export const PAGE = {
  width: 595.28,
  height: 841.89,
  marginX: 56,
  marginTop: 84,
  marginBottom: 92,
} as const;

/** Alto de la cenefa en puntos (ancho = página completa). */
export const BAND_HEIGHT_PT = 48;

/**
 * Hueco de la portada para la ilustración del cuento (debajo del título).
 * Si no hay imagen, queda en blanco.
 */
export const COVER_IMAGE_BOX = { width: 470, height: 353 } as const;

/**
 * Logo del hospital en la portada: a la derecha del pie, alineado con el
 * margen del texto y justo encima de la cenefa inferior (puntos PDF).
 */
export const COVER_LOGO_BOX = (() => {
  const width = 118;
  const height = (width * 156) / 588;
  return {
    width,
    height,
    x: PAGE.width - PAGE.marginX - width,
    y: PAGE.height - BAND_HEIGHT_PT - 14 - height,
  };
})();

/** Encaja (w,h) dentro de la caja manteniendo la proporción. */
export function fitInBox(w: number, h: number, boxW: number, boxH: number): { width: number; height: number } {
  if (!(w > 0 && h > 0)) return { width: boxW, height: boxH };
  const scale = Math.min(boxW / w, boxH / h);
  return { width: w * scale, height: h * scale };
}

/** Tamaño del título de portada según su longitud, para que los largos quepan. */
export function coverTitleSize(title: string): number {
  const n = [...title].length;
  if (n <= 30) return 34;
  if (n <= 60) return 28;
  if (n <= 100) return 24;
  return 20;
}

/** Tamaño del título en la primera página del cuento. */
export function pageTitleSize(title: string): number {
  const n = [...title].length;
  if (n <= 40) return 26;
  if (n <= 80) return 22;
  return 19;
}

// ─── Cenefa (primitivas) ──────────────────────────────────────────────────────

type Pt = [number, number];
export type BandShape =
  | { kind: "poly"; points: Pt[]; fill: string }
  | { kind: "line"; points: Pt[]; stroke: string; width: number }
  | { kind: "dot"; cx: number; cy: number; r: number; fill: string };

/** Unidades internas de la cenefa: 600 × 48 (se escala al ancho real). */
export const BAND_VIEW = { width: 600, height: 48 } as const;

/** Rombo con centro (cx,cy), apuntando en ángulo `a` hasta radio `r`. */
function petal(cx: number, cy: number, a: number, r: number, halfW: number, r0 = 0): Pt[] {
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const px = -uy;
  const py = ux;
  const mid = r0 + (r - r0) / 2;
  return [
    [cx + ux * r0, cy + uy * r0],
    [cx + ux * mid + px * halfW, cy + uy * mid + py * halfW],
    [cx + ux * r, cy + uy * r],
    [cx + ux * mid - px * halfW, cy + uy * mid - py * halfW],
  ];
}

function star8(cx: number, cy: number, out: BandShape[]) {
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const long = i % 2 === 0;
    out.push({
      kind: "poly",
      points: petal(cx, cy, a, long ? 17 : 14, long ? 4.2 : 3.6),
      fill: XMAS_COLORS.navy,
    });
  }
  // centro blanco y punto azul
  out.push({ kind: "poly", points: petal(cx, cy, 0, 3.4, 3.4, -3.4), fill: "#FFFFFF" });
  out.push({ kind: "dot", cx, cy, r: 1.2, fill: XMAS_COLORS.blue });
}

function goldSpark(cx: number, cy: number, out: BandShape[]) {
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    out.push({ kind: "poly", points: petal(cx, cy, a, 7, 1.9, 1.5), fill: XMAS_COLORS.gold });
  }
  out.push({ kind: "dot", cx, cy, r: 1.3, fill: XMAS_COLORS.goldDeep });
}

function blueFlake(cx: number, cy: number, out: BandShape[]) {
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    out.push({ kind: "poly", points: petal(cx, cy, a, 10, 2.6, 1), fill: XMAS_COLORS.blueLight });
    const d = a + Math.PI / 4;
    out.push({ kind: "dot", cx: cx + Math.cos(d) * 7, cy: cy + Math.sin(d) * 7, r: 1.4, fill: XMAS_COLORS.blueLight });
  }
}

function zigzag(y: number, amp: number, out: BandShape[]) {
  const pts: Pt[] = [];
  for (let x = -3, up = true; x <= BAND_VIEW.width + 3; x += 3, up = !up) {
    pts.push([x, up ? y - amp : y + amp]);
  }
  out.push({ kind: "line", points: pts, stroke: XMAS_COLORS.navy, width: 1.1 });
}

function dotRow(y: number, offset: number, out: BandShape[]) {
  for (let x = offset; x <= BAND_VIEW.width; x += 6) {
    out.push({ kind: "dot", cx: x, cy: y, r: 0.9, fill: XMAS_COLORS.blueLight });
  }
}

/** Primitivas de la cenefa (simétrica: vale arriba y abajo). */
export function bandShapes(): BandShape[] {
  const out: BandShape[] = [];
  const cy = BAND_VIEW.height / 2;
  zigzag(3.5, 2, out);
  zigzag(BAND_VIEW.height - 3.5, 2, out);
  dotRow(9, 3, out);
  dotRow(BAND_VIEW.height - 9, 3, out);
  for (let x = 0; x <= BAND_VIEW.width; x += 100) blueFlake(x, cy, out);
  for (let x = 25; x <= BAND_VIEW.width; x += 50) goldSpark(x, cy, out);
  for (let x = 50; x <= BAND_VIEW.width; x += 100) star8(x, cy, out);
  return out;
}

const f = (n: number) => Math.round(n * 100) / 100;

/** Cenefa como SVG (para pdfmake). */
export function bandSvg(): string {
  return shapesToSvg(bandShapes(), BAND_VIEW.width, BAND_VIEW.height);
}

/** Pinta primitivas en un contexto 2D (coordenadas en unidades de las primitivas). */
export function drawShapes(ctx: CanvasRenderingContext2D, shapes: BandShape[]): void {
  for (const s of shapes) {
    ctx.beginPath();
    if (s.kind === "dot") {
      ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2);
      ctx.fillStyle = s.fill;
      ctx.fill();
      continue;
    }
    s.points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    if (s.kind === "poly") {
      ctx.closePath();
      ctx.fillStyle = s.fill;
      ctx.fill();
    } else {
      ctx.strokeStyle = s.stroke;
      ctx.lineWidth = s.width;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
  }
}

/** Pinta la cenefa en un contexto 2D ya escalado a unidades BAND_VIEW. */
export function drawBand(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, BAND_VIEW.width, BAND_VIEW.height);
  drawShapes(ctx, bandShapes());
}

/** Unidades del adorno dorado: 80 × 20. */
export const SPARKLE_VIEW = { width: 80, height: 20 } as const;

export function sparkleShapes(): BandShape[] {
  const out: BandShape[] = [];
  goldSpark(12, 10, out);
  goldSpark(40, 10, out);
  goldSpark(68, 10, out);
  return out;
}

function shapesToSvg(shapes: BandShape[], w: number, h: number): string {
  const body = shapes
    .map((s) => {
      if (s.kind === "poly") {
        return `<polygon points="${s.points.map(([x, y]) => `${f(x)},${f(y)}`).join(" ")}" fill="${s.fill}"/>`;
      }
      if (s.kind === "line") {
        return `<polyline points="${s.points.map(([x, y]) => `${f(x)},${f(y)}`).join(" ")}" fill="none" stroke="${s.stroke}" stroke-width="${s.width}" stroke-linejoin="round"/>`;
      }
      return `<circle cx="${f(s.cx)}" cy="${f(s.cy)}" r="${s.r}" fill="${s.fill}"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}

/** Pequeño adorno dorado (tres destellos) para separar bloques, como SVG. */
export function sparkleDividerSvg(): string {
  return shapesToSvg(sparkleShapes(), SPARKLE_VIEW.width, SPARKLE_VIEW.height);
}

// ─── Idioma del cuento ────────────────────────────────────────────────────────

export const STORY_LOCALES: Record<StoryLanguage, string> = {
  español: "es",
  catalán: "ca",
  gallego: "gl",
  inglés: "en",
  francés: "fr",
  portugués: "pt",
  holandés: "nl",
  alemán: "de",
  árabe: "ar",
  urdu: "ur",
  ruso: "ru",
};

export const RTL_STORY_LANGUAGES: StoryLanguage[] = ["árabe", "urdu"];

export function isRtlStory(language: string): boolean {
  return (RTL_STORY_LANGUAGES as string[]).includes(language);
}

/** Fecha en el idioma del cuento (con respaldo a español si algo falla). */
export function formatStoryDate(dateStr: string, language: string): string {
  const locale = STORY_LOCALES[language as StoryLanguage] ?? "es";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(date);
  } catch {
    return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" }).format(date);
  }
}

// ─── Pie final (última página) ────────────────────────────────────────────────

export const BRAND = "Creciendo Cuento a Cuento";
/** Nombre oficial del premio y la categoría: en catalán en todos los idiomas. */
export const AWARD = "Premi Jo Innovo 2026";
export const AWARD_CATEGORY = "Atenció centrada en la persona i orientada a valor";

/**
 * Plantillas del pie final. {brand}, {award} y {category} se sustituyen por
 * los nombres propios, que no se traducen.
 */
export const CLOSING_TEMPLATES: Record<StoryLanguage, [string, string]> = {
  español: ["Cuento generado con {brand}", "Plataforma de IA generativa ganadora del {award} en la categoría {category}"],
  catalán: ["Conte generat amb {brand}", "Plataforma d'IA generativa guanyadora del {award} en la categoria {category}"],
  gallego: ["Conto xerado con {brand}", "Plataforma de IA xenerativa gañadora do {award} na categoría {category}"],
  inglés: ["Story generated with {brand}", "Generative AI platform, winner of the {award} in the category {category}"],
  francés: ["Conte généré avec {brand}", "Plateforme d'IA générative lauréate du {award} dans la catégorie {category}"],
  portugués: ["Conto gerado com {brand}", "Plataforma de IA generativa vencedora do {award} na categoria {category}"],
  holandés: ["Verhaal gemaakt met {brand}", "Generatief AI-platform, winnaar van de {award} in de categorie {category}"],
  alemán: ["Geschichte erstellt mit {brand}", "Generative KI-Plattform, ausgezeichnet mit dem {award} in der Kategorie {category}"],
  árabe: ["قصة أُنشئت باستخدام {brand}", "منصة ذكاء اصطناعي توليدي فائزة بجائزة {award} في فئة {category}"],
  urdu: ["یہ کہانی {brand} کے ذریعے بنائی گئی", "جنریٹو اے آئی پلیٹ فارم، {award} کی فاتح، زمرہ {category}"],
  ruso: ["Сказка создана с помощью {brand}", "Платформа генеративного ИИ, лауреат премии {award} в категории {category}"],
};

/** Nombre propio del hospital: no se traduce. */
export const HOSPITAL = "Hospital Vall d'Hebron";

/**
 * Línea final bajo la referencia al premio: "Una iniciativa del Hospital
 * Vall d'Hebron. Barcelona", traducida. {hospital} se sustituye por HOSPITAL.
 */
export const INITIATIVE_TEMPLATES: Record<StoryLanguage, string> = {
  español: "Una iniciativa del {hospital}. Barcelona",
  catalán: "Una iniciativa de l'{hospital}. Barcelona",
  gallego: "Unha iniciativa do {hospital}. Barcelona",
  inglés: "An initiative of {hospital}. Barcelona",
  francés: "Une initiative de l'{hospital}. Barcelone",
  portugués: "Uma iniciativa do {hospital}. Barcelona",
  holandés: "Een initiatief van het {hospital}. Barcelona",
  alemán: "Eine Initiative des {hospital}. Barcelona",
  árabe: "مبادرة من {hospital}، برشلونة",
  urdu: "{hospital}، بارسلونا کا ایک اقدام",
  ruso: "Инициатива {hospital}. Барселона",
};

export type ClosingRun = { text: string; kind: "plain" | "brand" | "award" | "category" | "hospital" };

/**
 * Devuelve las líneas del pie final, troceadas en fragmentos con estilo.
 * La categoría del premio va siempre sola en su propia línea para que no se
 * parta: [marca], [texto + premio], [categoría].
 */
export function closingLines(language: string): ClosingRun[][] {
  const tpl = CLOSING_TEMPLATES[language as StoryLanguage] ?? CLOSING_TEMPLATES["español"];
  const values = { brand: BRAND, award: AWARD, category: AWARD_CATEGORY } as const;
  const lines: ClosingRun[][] = [];
  for (const line of tpl) {
    let current: ClosingRun[] = [];
    for (const part of line.split(/(\{brand\}|\{award\}|\{category\})/)) {
      if (!part) continue;
      const m = part.match(/^\{(brand|award|category)\}$/);
      if (m?.[1] === "category") {
        if (current.length) lines.push(current);
        lines.push([{ text: AWARD_CATEGORY, kind: "category" }]);
        current = [];
        continue;
      }
      const run: ClosingRun = m
        ? { text: values[m[1] as keyof typeof values], kind: m[1] as ClosingRun["kind"] }
        : { text: part, kind: "plain" };
      current.push(run);
    }
    // quitar espacios o comas sueltos al final de la línea
    while (current.length && current[current.length - 1].kind === "plain" && !current[current.length - 1].text.trim()) current.pop();
    if (current.length) {
      const last = current[current.length - 1];
      if (last.kind === "plain") last.text = last.text.replace(/[\s,،]+$/, "");
      lines.push(current);
    }
  }
  lines.push(initiativeLine(language));
  return lines;
}

/** Última línea del pie: la iniciativa del hospital, en su propia línea. */
export function initiativeLine(language: string): ClosingRun[] {
  const tpl = INITIATIVE_TEMPLATES[language as StoryLanguage] ?? INITIATIVE_TEMPLATES["español"];
  return tpl
    .split(/(\{hospital\})/)
    .filter(Boolean)
    .map((part): ClosingRun => (part === "{hospital}" ? { text: HOSPITAL, kind: "hospital" } : { text: part, kind: "plain" }));
}

/** Divide el contenido en párrafos (dos saltos de línea o más). */
export function splitParagraphs(content: string): string[] {
  return content
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Nombre de archivo seguro y de longitud razonable. */
export function pdfFilename(title: string): string {
  const clean = title.replace(/[/\\?%*:|"<>\u0000-\u001F]/g, "-").replace(/\s+/g, " ").trim();
  const cut = [...clean].slice(0, 100).join("").trim();
  return `${cut || "cuento"}.pdf`;
}
