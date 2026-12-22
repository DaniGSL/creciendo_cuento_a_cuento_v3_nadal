import { describe, it, expect } from "vitest";
import { RegisterSchema, registerLabel } from "@/lib/families/register";
import { matchesSearch } from "@/lib/admin/search";
import { UI_LANGUAGES, isUiLang } from "@/lib/languages";
import es from "../../messages/es.json";

describe("RegisterSchema", () => {
  it("normalizes initials and accepts a missing or empty bed", () => {
    expect(RegisterSchema.parse({ name: "  Lucía ", initials: "g. l." })).toEqual({
      name: "Lucía", initials: "GL", bed: "",
    });
    expect(RegisterSchema.safeParse({ name: "Ana", initials: "P", bed: " " }).success).toBe(true);
  });
  it("accepts other alphabets", () => {
    for (const [name, initials] of [["عائشہ", "ع۔ م۔".replace(/۔/g, ".")], ["ليلى", "ل. م."], ["Лиза", "Л. М."]]) {
      expect(RegisterSchema.safeParse({ name, initials, bed: "12B" }).success).toBe(true);
    }
    // El urdu escribe el punto como "۔"
    expect(RegisterSchema.parse({ name: "عائشہ", initials: "ع۔ م۔" }).initials).toBe("عم");
  });
  it("rejects full surnames, symbols and missing data, naming the field", () => {
    const field = (v: unknown) => RegisterSchema.safeParse(v).error?.issues[0].path[0];
    expect(field({ name: "Ana", initials: "García" })).toBe("initials");
    expect(field({ name: "Ana", initials: "" })).toBe("initials");
    expect(field({ name: "", initials: "G" })).toBe("name");
    expect(field({ name: '=1+1"', initials: "G" })).toBe("name");
    expect(field({ name: "Ana", initials: "G", bed: '"12' })).toBe("bed");
  });
});

describe("recovering a lost code", () => {
  const label = registerLabel({ name: "Lucía", initials: "GL", bed: "12B" });
  it("builds a readable label", () => {
    expect(label).toBe("Lucía G. L. · Cama 12B · Autorregistro");
    expect(registerLabel({ name: "Ana", initials: "P", bed: "" })).toBe("Ana P. · Autorregistro");
  });
  it("finds it by words in any order, ignoring accents and dots", () => {
    const code = "LUNA-GATO-MAR-1234";
    for (const q of ["", "lucia 12b", "12B Lucía", "lucia gl", "G. L.", "luna-gato"]) {
      expect(matchesSearch(q, code, label), q).toBe(true);
    }
    expect(matchesSearch("lucia 14", code, label)).toBe(false);
    expect(matchesSearch("luna", code, null)).toBe(true);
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
