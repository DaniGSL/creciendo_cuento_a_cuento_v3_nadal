const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Búsqueda de códigos: todas las palabras deben aparecer en el código o la
 * etiqueta, en cualquier orden y sin importar tildes ni puntos
 * ("lucia gl 12b" encuentra "Lucía G. L. · Cama 12B").
 */
export function matchesSearch(query: string, code: string, label: string | null) {
  const text = fold(`${code} ${label ?? ""}`);
  const compact = text.replace(/[.\s]/g, "");
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => {
      const bare = word.replace(/\./g, "");
      return text.includes(word) || (bare !== "" && compact.includes(bare));
    });
}
