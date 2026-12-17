import { describe, it, expect } from "vitest";
import { buildSystemPrompt, buildUserPrompt } from "@/lib/claude/prompts";
import type { BuildUserPromptParams } from "@/lib/claude/prompts";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const BASE_PARAMS: BuildUserPromptParams = {
  characters: [
    { id: "1", name: "Luna", description: "Una niña curiosa y valiente" },
    { id: "2", name: "Max", description: "El perrito de Luna, muy leal" },
  ],
  genre: "Aventura",
  language: "español",
  readingLevel: "infantil",
};

// ─── buildSystemPrompt ────────────────────────────────────────────────────────

describe("buildSystemPrompt", () => {
  it("returns a non-empty string", () => {
    const prompt = buildSystemPrompt();
    expect(typeof prompt).toBe("string");
    expect(prompt.length).toBeGreaterThan(100);
  });

  it("contains the content-safety guardrails", () => {
    const prompt = buildSystemPrompt();
    expect(prompt).toContain("NUNCA");
    expect(prompt).toContain("violencia");
    expect(prompt).toContain("final feliz");
  });

  it("instructs the model on output format (title first)", () => {
    const prompt = buildSystemPrompt();
    expect(prompt).toContain("título");
  });

  it("is idempotent — two calls return the same string", () => {
    expect(buildSystemPrompt()).toBe(buildSystemPrompt());
  });
});

// ─── buildUserPrompt ─────────────────────────────────────────────────────────

describe("buildUserPrompt", () => {
  it("includes all character names", () => {
    const prompt = buildUserPrompt(BASE_PARAMS);
    expect(prompt).toContain("Luna");
    expect(prompt).toContain("Max");
  });

  it("includes character descriptions", () => {
    const prompt = buildUserPrompt(BASE_PARAMS);
    expect(prompt).toContain("curiosa y valiente");
    expect(prompt).toContain("muy leal");
  });

  it("includes the genre", () => {
    expect(buildUserPrompt(BASE_PARAMS)).toContain("Aventura");
  });

  it("includes the language", () => {
    expect(buildUserPrompt(BASE_PARAMS)).toContain("español");
  });

  it("includes the computed word count as a number", () => {
    // infantil 60 wpm × 5 min = 300 words
    const prompt = buildUserPrompt(BASE_PARAMS);
    expect(prompt).toContain("300");
  });

  it("includes reading time in minutes", () => {
    expect(buildUserPrompt(BASE_PARAMS)).toContain("5");
  });

  it("includes the level instructions", () => {
    const prompt = buildUserPrompt(BASE_PARAMS);
    // Level instructions are embedded — check for at least one marker
    expect(prompt).toContain("Infantil");
  });

  it("adds RTL note for Arabic", () => {
    const prompt = buildUserPrompt({ ...BASE_PARAMS, language: "árabe" });
    expect(prompt).toContain("derecha a izquierda");
    expect(prompt).toContain("árabe");
  });

  it("adds RTL note for Urdu", () => {
    const prompt = buildUserPrompt({ ...BASE_PARAMS, language: "urdu" });
    expect(prompt).toContain("derecha a izquierda");
  });

  it("does NOT add RTL note for LTR languages", () => {
    const ltrLanguages = ["español", "catalán", "inglés", "francés", "alemán"] as const;
    for (const language of ltrLanguages) {
      const prompt = buildUserPrompt({ ...BASE_PARAMS, language });
      expect(prompt, `${language} should not have RTL note`).not.toContain("derecha a izquierda");
    }
  });

  it("works with no characters (empty array)", () => {
    const prompt = buildUserPrompt({ ...BASE_PARAMS, characters: [] });
    expect(typeof prompt).toBe("string");
    expect(prompt.length).toBeGreaterThan(50);
  });

  it("la extensión es la misma para todos los niveles (unas 6 páginas)", () => {
    const infantil = buildUserPrompt({ ...BASE_PARAMS, readingLevel: "infantil" });
    const adulto = buildUserPrompt({ ...BASE_PARAMS, readingLevel: "adulto" });
    const words = (p: string) => p.match(/LONGITUD: Aproximadamente (\d+)/)?.[1];
    expect(words(infantil)).toBe("1250");
    expect(words(adulto)).toBe("1250");
    expect(infantil).toContain("6 páginas");
  });

  it("corto, normal y largo piden unas 4, 6 y 8 páginas", () => {
    const words = (p: string) => Number(p.match(/LONGITUD: Aproximadamente (\d+)/)?.[1]);
    const corto = buildUserPrompt({ ...BASE_PARAMS, length: "corto" });
    const normal = buildUserPrompt({ ...BASE_PARAMS, length: "normal" });
    const largo = buildUserPrompt({ ...BASE_PARAMS, length: "largo" });
    expect(corto).toContain("4 páginas");
    expect(normal).toBe(buildUserPrompt(BASE_PARAMS));
    expect(largo).toContain("8 páginas");
    expect(words(corto)).toBeLessThan(words(normal));
    expect(words(normal)).toBeLessThan(words(largo));
  });

  it("ignora los minutos que pueda enviar un cliente antiguo", () => {
    const old = buildUserPrompt({ ...BASE_PARAMS, readingTime: 20 });
    expect(old).toBe(buildUserPrompt(BASE_PARAMS));
  });

  it("ajusta las palabras al idioma (en ruso o árabe caben menos por página)", () => {
    const ru = buildUserPrompt({ ...BASE_PARAMS, language: "ruso" });
    const ar = buildUserPrompt({ ...BASE_PARAMS, language: "árabe" });
    expect(ru).toContain("Aproximadamente 1050 palabras");
    expect(ar).toContain("Aproximadamente 950 palabras");
  });
});
