/**
 * generate-rtl.ts — PDF navideño para idiomas RTL (árabe, urdu) con
 * html2canvas + jsPDF. El navegador se encarga de dar forma al texto RTL;
 * cada página se maqueta como un bloque HTML del tamaño de un A4 y se
 * captura por separado, así ninguna línea queda cortada entre dos páginas.
 *
 * Misma estructura que la versión LTR: portada con imagen (si la hay),
 * cenefa arriba y abajo, número de página y pie final traducido.
 *
 * Se llama SOLO desde componentes cliente (navegador).
 */

import type { Story } from "@/types/database";
import type { CoverImage } from "@/lib/pdf/cover-image";
import { HOSPITAL_LOGO } from "@/lib/pdf/hospital-logo";
import {
  BAND_HEIGHT_PT,
  COVER_LOGO_BOX,
  BAND_VIEW,
  COVER_IMAGE_BOX,
  PAGE,
  SPARKLE_VIEW,
  XMAS_COLORS,
  closingLines,
  coverTitleSize,
  fitInBox,
  drawBand,
  drawShapes,
  formatStoryDate,
  pageTitleSize,
  pdfFilename,
  sparkleShapes,
  splitParagraphs,
} from "@/lib/pdf/xmas-theme";

// ─── Medidas en píxeles CSS (A4 a 96 ppp) ─────────────────────────────────────

const PX = 96 / 72; // px por punto
const PAGE_W = Math.round(PAGE.width * PX); // 794
const PAGE_H = Math.round(PAGE.height * PX); // 1123
const TOP = Math.round(PAGE.marginTop * PX);
const BOTTOM = Math.round(PAGE.marginBottom * PX);
const SIDE = Math.round(PAGE.marginX * PX);
const CONTENT_H = PAGE_H - TOP - BOTTOM;
const MM_PER_PT = 25.4 / 72;

// Misma pila de fuentes que la exportación anterior (probada en producción)
const ARABIC_FONTS = "'Tahoma', 'Arial', 'Helvetica', sans-serif";
const LATIN_FONTS = ARABIC_FONTS;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Escapes HTML special chars to prevent injection from story content. */
function escHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function el(tag: string, css: Partial<CSSStyleDeclaration>, html = ""): HTMLElement {
  const node = document.createElement(tag);
  Object.assign(node.style, css);
  if (html) node.innerHTML = html;
  return node;
}

/** Dibuja primitivas en un canvas y lo devuelve como PNG (data URL). */
function shapesPng(width: number, height: number, scale: number, paint: (ctx: CanvasRenderingContext2D) => void): string {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  paint(ctx);
  return canvas.toDataURL("image/png");
}

const paragraphCss = (lang: string) =>
  `font-size:${lang === "urdu" ? 19 : 18}px;line-height:${lang === "urdu" ? 2.1 : 1.85};margin:0 0 14px 0;color:${XMAS_COLORS.text};`;

function paragraphEl(text: string, lang: string): HTMLElement {
  const p = document.createElement("p");
  p.setAttribute("style", paragraphCss(lang));
  p.innerHTML = escHtml(text).replace(/\n/g, "<br>");
  return p;
}

function sparkleImg(sparklePng: string, widthPx: number, marginCss: string): string {
  const h = (widthPx * SPARKLE_VIEW.height) / SPARKLE_VIEW.width;
  return `<div style="text-align:center;margin:${marginCss};"><img src="${sparklePng}" style="width:${widthPx}px;height:${h}px;display:inline-block;" alt=""></div>`;
}

function closingHtml(lang: string, sparklePng: string): string {
  const all = closingLines(lang);
  const lines = all
    .map((runs, i) => {
      const inner = runs
        .map((r) => {
          if (r.kind === "plain") return escHtml(r.text);
          const style =
            `font-family:${LATIN_FONTS};color:${XMAS_COLORS.navy};` +
            (r.kind === "category" ? "font-style:italic;" : "font-weight:bold;");
          return `<bdi dir="ltr" style="${style}">${escHtml(r.text)}</bdi>`;
        })
        .join("");
      const nowrap = runs.length === 1 && runs[0].kind === "category" ? "white-space:nowrap;" : "";
      const top = i === 0 ? 0 : i === all.length - 1 ? 10 : 4;
      return `<p style="${nowrap}margin:${top}px 0 0;font-size:${i === 0 ? 14 : 12}px;line-height:1.6;color:${XMAS_COLORS.muted};text-align:center;">${inner}</p>`;
    })
    .join("");
  return sparkleImg(sparklePng, 80, "0 0 12px 0") + lines;
}

/** Imagen de portada centrada en su hueco, con el mismo tamaño que en LTR. */
function coverImageHtml(cover?: CoverImage | null): string {
  const boxW = Math.round(COVER_IMAGE_BOX.width * PX);
  const boxH = Math.round(COVER_IMAGE_BOX.height * PX);
  if (!cover?.dataUrl) {
    return `<div data-cover-image style="width:${boxW}px;height:${boxH}px;margin:0 auto;"></div>`;
  }
  const { width, height } = fitInBox(cover.width, cover.height, boxW, boxH);
  return (
    `<div data-cover-image style="width:${boxW}px;height:${boxH}px;margin:0 auto;text-align:center;">` +
    `<img src="${cover.dataUrl}" alt="" style="width:${Math.round(width)}px;height:${Math.round(height)}px;display:inline-block;">` +
    `</div>`
  );
}

// ─── Maquetación por páginas ──────────────────────────────────────────────────

type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "fixed"; node: () => HTMLElement };

function newPage(host: HTMLElement): { page: HTMLElement; content: HTMLElement } {
  const page = el("div", {
    position: "relative",
    width: `${PAGE_W}px`,
    height: `${PAGE_H}px`,
    background: "#ffffff",
    overflow: "hidden",
    boxSizing: "border-box",
  });
  page.setAttribute("dir", "rtl");
  const content = el("div", {
    position: "absolute",
    top: `${TOP}px`,
    left: `${SIDE}px`,
    right: `${SIDE}px`,
    height: `${CONTENT_H}px`,
    direction: "rtl",
    textAlign: "right",
    fontFamily: ARABIC_FONTS,
    color: XMAS_COLORS.text,
  });
  page.appendChild(content);
  host.appendChild(page);
  return { page, content };
}

function fits(content: HTMLElement): boolean {
  const last = content.lastElementChild as HTMLElement | null;
  return !last || last.offsetTop + last.offsetHeight <= CONTENT_H;
}

/** Reparte los bloques en páginas; los párrafos largos se parten por palabras. */
function paginate(host: HTMLElement, blocks: Block[], lang: string): HTMLElement[] {
  const pages: HTMLElement[] = [];
  let cur = newPage(host);
  pages.push(cur.page);
  const breakPage = () => {
    cur = newPage(host);
    pages.push(cur.page);
  };

  for (const block of blocks) {
    if (block.kind === "fixed") {
      const node = block.node();
      cur.content.appendChild(node);
      if (!fits(cur.content) && cur.content.childElementCount > 1) {
        cur.content.removeChild(node);
        breakPage();
        cur.content.appendChild(node);
      }
      continue;
    }

    let rest = block.text;
    while (rest) {
      const p = paragraphEl(rest, lang);
      cur.content.appendChild(p);
      if (fits(cur.content)) break;

      // Buscar cuántas palabras caben en lo que queda de página
      const tokens = rest.split(/(\s+)/);
      let lo = 0;
      let hi = tokens.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        p.innerHTML = escHtml(tokens.slice(0, mid).join("").trimEnd()).replace(/\n/g, "<br>");
        if (fits(cur.content)) lo = mid;
        else hi = mid - 1;
      }
      // No partir dentro de un espacio
      while (lo > 0 && /^\s+$/.test(tokens[lo - 1])) lo--;

      if (lo === 0) {
        cur.content.removeChild(p);
        if (cur.content.childElementCount === 0) {
          // Ni una palabra cabe en una página vacía: se deja tal cual
          cur.content.appendChild(paragraphEl(rest, lang));
          break;
        }
        breakPage();
        continue;
      }
      p.innerHTML = escHtml(tokens.slice(0, lo).join("").trimEnd()).replace(/\n/g, "<br>");
      rest = tokens.slice(lo).join("").trim();
      breakPage();
    }
  }
  return pages;
}

function addPageNumber(page: HTMLElement, n: number) {
  const num = el(
    "div",
    {
      position: "absolute",
      left: "0",
      right: "0",
      top: `${Math.round((PAGE.height - PAGE.marginBottom + 12) * PX)}px`,
      textAlign: "center",
      fontFamily: LATIN_FONTS,
      fontWeight: "bold",
      fontSize: "15px",
      color: XMAS_COLORS.navy,
    },
    String(n)
  );
  page.appendChild(num);
}

// ─── Shared builder ───────────────────────────────────────────────────────────

/** Renders the story to a jsPDF instance (does not save or return base64). */
async function _buildRtlPdf(story: Story, coverImage?: CoverImage | null) {
  const lang = story.language;
  if (document.fonts?.ready) await document.fonts.ready;

  const bandPng = shapesPng(BAND_VIEW.width, BAND_VIEW.height, 4, drawBand);
  const sparklePng = shapesPng(SPARKLE_VIEW.width, SPARKLE_VIEW.height, 4, (ctx) => drawShapes(ctx, sparkleShapes()));
  const date = formatStoryDate(story.created_at, lang);

  const host = el("div", { position: "fixed", top: "0", left: "-20000px", width: `${PAGE_W}px` });
  document.body.appendChild(host);

  try {
    // 1. Portada
    const cover = newPage(host);
    cover.content.style.textAlign = "center";
    cover.content.innerHTML =
      sparkleImg(sparklePng, 107, "66px 0 26px 0") +
      `<h1 style="font-size:${Math.round(coverTitleSize(story.title) * PX)}px;font-weight:bold;color:${XMAS_COLORS.navy};line-height:1.4;margin:0 14px 18px;">${escHtml(story.title)}</h1>` +
      (date ? `<p style="font-size:15px;color:${XMAS_COLORS.muted};margin:0 0 36px;">${escHtml(date)}</p>` : "") +
      // Imagen de portada (si no hay, el hueco queda en blanco)
      coverImageHtml(coverImage);

    // 2. Páginas del cuento
    const blocks: Block[] = [
      {
        kind: "fixed",
        node: () =>
          el(
            "h1",
            {
              fontSize: `${Math.round(pageTitleSize(story.title) * PX)}px`,
              fontWeight: "bold",
              color: XMAS_COLORS.navy,
              lineHeight: "1.4",
              margin: "0 0 20px 0",
            },
            escHtml(story.title)
          ),
      },
      ...splitParagraphs(story.content).map((text): Block => ({ kind: "paragraph", text })),
      {
        kind: "fixed",
        node: () => el("div", { paddingTop: "36px" }, closingHtml(lang, sparklePng)),
      },
    ];
    const storyPages = paginate(host, blocks, lang);
    storyPages.forEach((p, i) => addPageNumber(p, i + 1));

    // 3. Captura y montaje del PDF
    const { default: html2canvas } = await import("html2canvas");
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWmm = PAGE.width * MM_PER_PT;
    const pageHmm = PAGE.height * MM_PER_PT;
    const bandHmm = BAND_HEIGHT_PT * MM_PER_PT;

    const allPages = [cover.page, ...storyPages];
    for (let i = 0; i < allPages.length; i++) {
      const canvas = await html2canvas(allPages[i], {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
        width: PAGE_W,
        height: PAGE_H,
      });
      if (i > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, pageWmm, pageHmm);
      pdf.addImage(bandPng, "PNG", 0, 0, pageWmm, bandHmm, "xmas-band");
      pdf.addImage(bandPng, "PNG", 0, pageHmm - bandHmm, pageWmm, bandHmm, "xmas-band");
      if (i === 0) {
        // Logo del hospital en la portada: abajo a la derecha, encima de la
        // cenefa (misma posición que en LTR; no se refleja en RTL)
        pdf.addImage(
          HOSPITAL_LOGO.dataUrl,
          "PNG",
          COVER_LOGO_BOX.x * MM_PER_PT,
          COVER_LOGO_BOX.y * MM_PER_PT,
          COVER_LOGO_BOX.width * MM_PER_PT,
          COVER_LOGO_BOX.height * MM_PER_PT,
          "hospital-logo"
        );
      }
    }

    pdf.setProperties({ title: story.title, creator: "Creciendo Cuento a Cuento" });
    return pdf;
  } finally {
    if (host.parentNode) document.body.removeChild(host);
  }
}

// ─── Public exports ───────────────────────────────────────────────────────────

/** Downloads the PDF directly in the browser. */
export async function generateRtlPdf(story: Story, cover?: CoverImage | null): Promise<void> {
  const pdf = await _buildRtlPdf(story, cover);
  pdf.save(pdfFilename(story.title));
}

/** Returns the PDF as a base64 string (no download). */
export async function getRtlPdfBase64(story: Story, cover?: CoverImage | null): Promise<string> {
  const pdf = await _buildRtlPdf(story, cover);
  // output('datauristring') returns "data:application/pdf;base64,<data>"
  return (pdf.output("datauristring") as string).split(",")[1];
}
