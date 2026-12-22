const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");

/**
 * Búsqueda de códigos por código o etiqueta, sin importar tildes ni el orden
 * de las palabras. "cama 12" busca esa cama en concreto: encuentra la 12 y la
 * 12B, pero no la 112, la 120 ni un código que contenga un 12.
 */
export function matchesSearch(query: string, code: string, label: string | null) {
  const foldedLabel = fold(label ?? "");
  const text = `${fold(code)} ${foldedLabel}`;
  let rest = fold(query);

  const bed = rest.match(/(?:^|\s)cama\s+(\S+)/);
  if (bed) {
    const exact = new RegExp(`(?:^|\\s)cama ${escapeRegExp(bed[1])}(?!\\d)`);
    if (!exact.test(foldedLabel)) return false;
    rest = rest.replace(bed[0], " ");
  }
  return rest
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word));
}
