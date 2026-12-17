import { describe, it, expect } from "vitest";
import { createRequire } from "module";
import { resolve } from "path";
import type { Story, StoryLanguage } from "@/types/database";
import {
  AWARD,
  AWARD_CATEGORY,
  BRAND,
  CLOSING_TEMPLATES,
  STORY_LOCALES,
  bandSvg,
  closingLines,
  formatStoryDate,
  isRtlStory,
  pdfFilename,
  splitParagraphs,
} from "@/lib/pdf/xmas-theme";
import { buildLtrDocDefinition } from "@/lib/pdf/generate-ltr";

const LANGUAGES = Object.keys(STORY_LOCALES) as StoryLanguage[];

const SAMPLES: Record<StoryLanguage, string> = {
  español: "¿Qué guardas ahí? —preguntó Leo. Ñandú, pingüino, acción.",
  catalán: "L'Àlex i la Núria: col·legi, paral·lel. «Bon Nadal!»",
  gallego: "Había unha vez unha nena chamada Uxía.",
  inglés: "Once upon a time — a fox said “hello”…",
  francés: "« Joyeux Noël ! » dit Zoé. Œuvre, cœur, garçon.",
  portugués: "Era uma vez um coração, uma canção e um pão.",
  holandés: "Er was eens een ijsbeer. Één, ruïne, coöperatie.",
  alemán: "Größe, Übermut, Ärger, Öl, Straße.",
  árabe: "في ليلة عيد الميلاد، تركت الجدة صندوقًا صغيرًا.",
  urdu: "کرسمس کی شام دادی نے کھڑکی کے پاس ایک ڈبہ رکھ دیا۔",
  ruso: "Жил-был ёжик. Щедрый, яркий, «весёлый» — Новый год!",
};

function story(language: StoryLanguage, title = "La noche de los deseos"): Story {
  return {
    id: "s1",
    title,
    content: `${SAMPLES[language]}\n\n${SAMPLES[language]}`,
    language,
    created_at: "2026-12-17T10:00:00Z",
  } as unknown as Story;
}

describe("pie final del PDF", () => {
  it.each(LANGUAGES)("%s tiene pie traducido con marca, premio y categoría", (lang) => {
    expect(CLOSING_TEMPLATES[lang]).toHaveLength(2);
    const text = closingLines(lang)
      .map((runs) => runs.map((r) => r.text).join(""))
      .join(" ");
    expect(text).toContain(BRAND);
    expect(text).toContain(AWARD);
    expect(text).toContain(AWARD_CATEGORY);
    expect(text).not.toMatch(/\{(brand|award|category)\}/);
  });

  it("mantiene el premio en catalán en todos los idiomas", () => {
    expect(AWARD).toBe("Premi Jo Innovo 2026");
    expect(AWARD_CATEGORY).toBe("Atenció centrada en la persona i orientada a valor");
  });

  it("usa español si el idioma es desconocido", () => {
    expect(closingLines("klingon")[0][0].text).toBe("Cuento generado con ");
  });
});

describe("utilidades del PDF", () => {
  it("solo árabe y urdu van por el camino RTL", () => {
    expect(LANGUAGES.filter(isRtlStory)).toEqual(["árabe", "urdu"]);
  });

  it.each(LANGUAGES)("formatea la fecha en %s", (lang) => {
    expect(formatStoryDate("2026-12-17T10:00:00Z", lang)).toMatch(/2026|٢٠٢٦|۲۰۲۶/);
  });

  it("no rompe con fechas inválidas", () => {
    expect(formatStoryDate("no-es-fecha", "español")).toBe("");
  });

  it("limpia y acorta el nombre del archivo", () => {
    expect(pdfFilename('Un/cuento: "raro"?')).toBe("Un-cuento- -raro--.pdf");
    expect([...pdfFilename("á".repeat(300))].length).toBe(104);
    expect(pdfFilename("   ")).toBe("cuento.pdf");
  });

  it("separa párrafos con saltos Windows y Unix", () => {
    expect(splitParagraphs("a\r\n\r\nb\n\n\nc\n")).toEqual(["a", "b", "c"]);
  });

  it("genera una cenefa SVG válida", () => {
    const svg = bandSvg();
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).not.toContain("NaN");
  });
});

describe("PDF LTR con pdfmake (generación real en Node)", () => {
  const require = createRequire(import.meta.url);
  const pdfmake = require("pdfmake");
  const fonts = resolve(process.cwd(), "node_modules/pdfmake/build/fonts/Roboto");
  pdfmake.addFonts({
    Roboto: {
      normal: `${fonts}/Roboto-Regular.ttf`,
      bold: `${fonts}/Roboto-Medium.ttf`,
      italics: `${fonts}/Roboto-Italic.ttf`,
      bolditalics: `${fonts}/Roboto-MediumItalic.ttf`,
    },
  });
  pdfmake.setUrlAccessPolicy(() => false);

  const ltr = LANGUAGES.filter((l) => !isRtlStory(l));

  it.each(ltr)("genera el PDF en %s", async (lang) => {
    const def = buildLtrDocDefinition(story(lang));
    const buffer: Buffer = await pdfmake.createPdf(def).getBuffer();
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    // portada + al menos una página de cuento
    const pages = buffer.toString("latin1").match(/\/Type \/Page\b/g) ?? [];
    expect(pages.length).toBeGreaterThanOrEqual(2);
  });

  it("aguanta títulos muy largos y palabras sin espacios", async () => {
    const title = "Weihnachtsbaumschmuckherstellungsgeschichte ".repeat(6);
    const buffer: Buffer = await pdfmake.createPdf(buildLtrDocDefinition(story("alemán", title))).getBuffer();
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("la portada no lleva número y la primera página del cuento es la 1", () => {
    const def = buildLtrDocDefinition(story("español"));
    expect(def.footer(1)).toBeNull();
    expect(def.footer(2).text).toBe("1");
  });
});
