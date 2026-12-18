/**
 * limits.ts — Límites de coste de las portadas. Sin dependencias de servidor,
 * para poder usarlos también en el navegador (panel de edición).
 */

/** Intentos automáticos por cuento (al crearlo y al exportar el PDF). */
export const MAX_COVER_ATTEMPTS = 2;
/** Veces que un profesional puede rehacer la imagen, además de los intentos automáticos. */
export const MAX_COVER_REGENERATIONS = 3;
/** Tope total de imágenes pagadas por cuento (automáticas + rehechas). */
export const MAX_COVER_TOTAL = MAX_COVER_ATTEMPTS + MAX_COVER_REGENERATIONS;
/** Longitud máxima de la petición del profesional al rehacer la imagen. */
export const MAX_COVER_REQUEST_LENGTH = 200;

/** Intentos de "rehacer" que le quedan al cuento. */
export function coverRegenerationsLeft(row: { cover_attempts?: number | null }): number {
  return Math.max(0, MAX_COVER_TOTAL - (row.cover_attempts ?? 0));
}
