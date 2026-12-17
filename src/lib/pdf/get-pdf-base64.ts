/**
 * get-pdf-base64.ts — Generates a story PDF in the browser and returns it
 * as a raw base64 string (without the data URI prefix).
 * Used by SendEmailButton to upload the PDF to the server for emailing.
 * Called ONLY from client components (browser environment).
 */

import type { Story } from "@/types/database";
import { isRtlStory } from "@/lib/pdf/xmas-theme";
import { fetchCoverImage } from "@/lib/pdf/cover-image";

export async function getPdfBase64(story: Story): Promise<string> {
  const isRtl = isRtlStory(story.language);
  // Portada: si no está o falla, el PDF sale igual sin imagen
  const cover = await fetchCoverImage(story.id);

  if (isRtl) {
    const { getRtlPdfBase64 } = await import("@/lib/pdf/generate-rtl");
    return getRtlPdfBase64(story, cover);
  }

  const { getLtrPdfBase64 } = await import("@/lib/pdf/generate-ltr");
  return getLtrPdfBase64(story, cover);
}
