/**
 * generate-ltr.ts — PDF navideño para idiomas LTR con pdfmake (texto vectorial).
 * Se llama SOLO desde componentes cliente (navegador).
 *
 * Estructura del documento:
 *  1. Portada: cenefa, título, fecha e imagen de portada (si la hay; si no,
 *     el hueco queda en blanco).
 *  2. Páginas del cuento: cenefa arriba y abajo, título en azul en la primera,
 *     número de página centrado (la portada no se numera).
 *  3. Pie final en la última página, traducido al idioma del cuento.
 *
 * Tipografía: Roboto, la incluida en pdfmake (la misma que antes). Cubre
 * latín extendido y cirílico, así que vale para todos los idiomas LTR.
 */

import type { Story } from "@/types/database";
import type { CoverImage } from "@/lib/pdf/cover-image";
import { HOSPITAL_LOGO } from "@/lib/pdf/hospital-logo";
import {
  BAND_HEIGHT_PT,
  COVER_IMAGE_BOX,
  COVER_LOGO_BOX,
  PAGE,
  XMAS_COLORS,
  bandSvg,
  closingLines,
  coverTitleSize,
  fitInBox,
  formatStoryDate,
  pageTitleSize,
  pdfFilename,
  sparkleDividerSvg,
  splitParagraphs,
} from "@/lib/pdf/xmas-theme";

export const PDF_FONT_FAMILY = "Roboto";
const BODY_FONT_PT = 13.5;

// ─── Definición del documento ─────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any;

function buildClosing(language: string): Node {
  const all = closingLines(language);
  const lines = all.map((runs, i) => ({
    // la categoría del premio va en una línea propia y nunca se parte
    noWrap: runs.length === 1 && runs[0].kind === "category",
    text: runs.map((r) => ({
      text: r.text,
      bold: r.kind === "brand" || r.kind === "award" || r.kind === "hospital",
      italics: r.kind === "category",
      color: r.kind === "plain" ? XMAS_COLORS.muted : XMAS_COLORS.navy,
    })),
    fontSize: i === 0 ? 10.5 : 9,
    lineHeight: 1.3,
    alignment: "center",
    // la línea del hospital va un poco separada del bloque del premio
    margin: [10, i === 0 ? 0 : i === all.length - 1 ? 8 : 3, 10, 0],
  }));

  return {
    unbreakable: true,
    margin: [0, 28, 0, 0],
    stack: [{ svg: sparkleDividerSvg(), width: 60, alignment: "center", margin: [0, 0, 0, 10] }, ...lines],
  };
}

/** Imagen de portada centrada en su hueco; sin imagen, el hueco queda en blanco. */
function coverImageNode(contentWidth: number, cover?: CoverImage | null): Node {
  if (cover?.dataUrl) {
    const { width, height } = fitInBox(cover.width, cover.height, COVER_IMAGE_BOX.width, COVER_IMAGE_BOX.height);
    return { image: cover.dataUrl, width, height, alignment: "center" };
  }
  return {
    canvas: [{ type: "rect", x: 0, y: 0, w: COVER_IMAGE_BOX.width, h: COVER_IMAGE_BOX.height, lineWidth: 0, lineColor: "#FFFFFF" }],
    margin: [(contentWidth - COVER_IMAGE_BOX.width) / 2, 0, 0, 0],
  };
}

/** Exportada para poder generar el PDF en tests de Node. */
export function buildLtrDocDefinition(story: Story, coverImage?: CoverImage | null): Node {
  const contentWidth = PAGE.width - PAGE.marginX * 2;
  const band = bandSvg();
  const date = formatStoryDate(story.created_at, story.language);
  const paragraphs = splitParagraphs(story.content).map((para) => ({
    text: para,
    fontSize: BODY_FONT_PT,
    lineHeight: 1.3,
    // texto justificado (pdfmake deja la última línea de cada párrafo a la izquierda)
    alignment: "justify",
    color: XMAS_COLORS.text,
    margin: [0, 0, 0, 11],
  }));

  const cover: Node[] = [
    { svg: sparkleDividerSvg(), width: 80, alignment: "center", margin: [0, 50, 0, 20] },
    {
      text: story.title,
      fontSize: coverTitleSize(story.title),
      bold: true,
      color: XMAS_COLORS.navy,
      alignment: "center",
      lineHeight: 1.1,
      margin: [10, 0, 10, 14],
    },
    date ? { text: date, fontSize: 11, color: XMAS_COLORS.muted, alignment: "center", margin: [0, 0, 0, 28] } : null,
    coverImageNode(contentWidth, coverImage),
  ].filter(Boolean);

  return {
    pageSize: "A4",
    pageMargins: [PAGE.marginX, PAGE.marginTop, PAGE.marginX, PAGE.marginBottom],
    info: { title: story.title, creator: "Creciendo Cuento a Cuento" },

    // Cenefa arriba y abajo en todas las páginas; en la portada, además,
    // el logo del hospital a la derecha del pie, encima de la cenefa
    background: (currentPage: number) => [
      { svg: band, width: PAGE.width, absolutePosition: { x: 0, y: 0 } },
      { svg: band, width: PAGE.width, absolutePosition: { x: 0, y: PAGE.height - BAND_HEIGHT_PT } },
      ...(currentPage === 1
        ? [
            {
              image: HOSPITAL_LOGO.dataUrl,
              width: COVER_LOGO_BOX.width,
              height: COVER_LOGO_BOX.height,
              absolutePosition: { x: COVER_LOGO_BOX.x, y: COVER_LOGO_BOX.y },
            },
          ]
        : []),
    ],

    // Número de página (la portada no lleva)
    footer: (currentPage: number) =>
      currentPage === 1
        ? null
        : {
            text: String(currentPage - 1),
            alignment: "center",
            fontSize: 11,
            bold: true,
            color: XMAS_COLORS.navy,
            margin: [0, 12, 0, 0],
          },

    content: [
      ...cover,
      {
        text: story.title,
        fontSize: pageTitleSize(story.title),
        bold: true,
        color: XMAS_COLORS.navy,
        lineHeight: 1.1,
        margin: [0, 0, 0, 16],
        pageBreak: "before",
      },
      ...paragraphs,
      buildClosing(story.language),
    ],

    defaultStyle: { font: PDF_FONT_FAMILY },
  };
}

// ─── pdfmake en el navegador ──────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function _initPdfMake(): Promise<any> {
  const pdfMakeModule = await import("pdfmake/build/pdfmake");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfMake = (pdfMakeModule as any).default ?? pdfMakeModule;
  const pdfFonts = await import("pdfmake/build/vfs_fonts");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const vfsData = (pdfFonts as any).default ?? pdfFonts;
  pdfMake.addVirtualFileSystem(vfsData);
  return pdfMake;
}

// ─── Public exports ───────────────────────────────────────────────────────────

/** Downloads the PDF directly in the browser. */
export async function generateLtrPdf(story: Story, cover?: CoverImage | null): Promise<void> {
  const pdfMake = await _initPdfMake();
  const doc = pdfMake.createPdf(buildLtrDocDefinition(story, cover));
  await doc.download(pdfFilename(story.title));
}

/** Returns the PDF as a base64 string (no download). */
export async function getLtrPdfBase64(story: Story, cover?: CoverImage | null): Promise<string> {
  const pdfMake = await _initPdfMake();
  const doc = pdfMake.createPdf(buildLtrDocDefinition(story, cover));
  // pdfmake v0.3.x: getBase64() is async and returns a Promise directly
  return doc.getBase64();
}
