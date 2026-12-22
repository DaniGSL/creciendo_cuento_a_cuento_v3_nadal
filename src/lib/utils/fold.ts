/** Texto sin tildes ni mayúsculas, para comparar o buscar. */
export const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
