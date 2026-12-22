import { describe, it, expect } from "vitest";
import { RegisterSchema, registerLabel } from "@/lib/families/register";
import { matchesSearch } from "@/lib/admin/search";
import { UI_LANGUAGES, isUiLang } from "@/lib/languages";
import es from "../../messages/es.json";

describe("RegisterSchema", () => {
  it("normalizes the bed and accepts words in any alphabet", () => {
    expect(RegisterSchema.parse({ bed: " 12 b ", word: " estrella " })).toEqual({
      bed: "12B", word: "estrella",
    });
    for (const word of ["نجمة", "ستارہ", "звезда", "étoile"]) {
      expect(RegisterSchema.safeParse({ bed: "3", word }).success, word).toBe(true);
    }
  });
  it("requires both fields, rejects phrases and symbols, and names the field", () => {
    const field = (v: unknown) => RegisterSchema.safeParse(v).error?.issues[0].path[0];
    expect(field({ bed: "", word: "estrella" })).toBe("bed");
    expect(field({ bed: '"12', word: "estrella" })).toBe("bed");
    expect(field({ bed: "12", word: "" })).toBe("word");
    expect(field({ bed: "12", word: "Lucía García" })).toBe("word");
    expect(field({ bed: "12", word: "=SUMA" })).toBe("word");
    expect(field({ bed: "12", word: "x".repeat(21) })).toBe("word");
  });
  it("ignores names sent by mistake", () => {
    expect(RegisterSchema.parse({ bed: "1", word: "luna", name: "Ana" })).not.toHaveProperty("name");
  });
});

describe("recovering a lost code", () => {
  const label = registerLabel({ bed: "12B", word: "estrella" });
  const code = "LUNA-GATO-MAR-4125";
  it("builds a readable label", () => {
    expect(label).toBe("Cama 12B · Palabra: estrella · Autorregistro");
  });
  it("finds a specific bed, not other numbers", () => {
    for (const q of ["cama 12b", "Cama 12", "estrella cama 12B", ""]) {
      expect(matchesSearch(q, code, label), q).toBe(true);
    }
    expect(matchesSearch("cama 1", code, label)).toBe(false);
    expect(matchesSearch("cama 41", code, label)).toBe(false);
    expect(matchesSearch("cama 12", code, registerLabel({ bed: "112", word: "sol" }))).toBe(false);
    expect(matchesSearch("cama 12", code, null)).toBe(false);
  });
  it("still finds codes and other labels, ignoring accents", () => {
    expect(matchesSearch("luna-gato", code, null)).toBe(true);
    expect(matchesSearch("garcia familia", code, "Familia García")).toBe(true);
    expect(matchesSearch("lote", code, "Familia García")).toBe(false);
  });
});

describe("languages", () => {
  it("only accepts supported languages", () => {
    expect(isUiLang("ur")).toBe(true);
    expect(isUiLang("de")).toBe(false);
  });
  it("every language has all the access texts", async () => {
    for (const { value } of UI_LANGUAGES) {
      const messages = (await import(`../../messages/${value}.json`)).default;
      expect(Object.keys(messages.access).sort(), value).toEqual(Object.keys(es.access).sort());
    }
  });
});
