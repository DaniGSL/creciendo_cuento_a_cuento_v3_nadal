import { after, NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { releaseSlots, takeSlot } from "@/lib/auth/attempt-slots";
import { clientIp, ipKey, lockedBody } from "@/lib/auth/attempts";
import {
  checkClinicalKey,
  CLINICAL_KEY_POLICY,
  isClinicalKeyConfigured,
  readClinicalPermit,
  type ClinicalPermit,
} from "@/lib/auth/clinical";
import { encryptLabel } from "@/lib/auth/hash";
import { isCoverGenerationEnabled } from "@/lib/cover/gemini";
import { generateStoryCover } from "@/lib/cover/service";
import { errorResponse, requireProfessional } from "@/lib/professionals/server";
import { markFailureApproved } from "@/lib/story/failures";
import { insertStory, updateStoryText } from "@/lib/story/save";
import { createServerClient } from "@/lib/supabase/server";
import type { Story } from "@/types/database";

export const maxDuration = 300;

const ApprovalSchema = z.object({
  permit: z.string().min(1).max(300_000),
  key: z.string().min(1).max(200),
  justification: z.string().trim().min(5).max(500),
  confirmed: z.literal(true),
});

const ROUTE = "POST /api/profesionales/aprobacion-clinica";

/**
 * Guarda un texto que el revisor ha rechazado, con la clave clínica. Solo en
 * modo profesional. El texto sale del permiso firmado al rechazarlo.
 */
export async function POST(request: NextRequest) {
  try {
    const profileId = await requireProfessional();
    if (!isClinicalKeyConfigured()) {
      return NextResponse.json({ error: "not_configured" }, { status: 503 });
    }

    const parsed = ApprovalSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const permit = await readClinicalPermit(parsed.data.permit, profileId);
    if (!permit) {
      return NextResponse.json({ error: "permit_expired" }, { status: 410 });
    }

    const slots: string[] = [];
    for (const key of [`clinical:${profileId}`, ipKey("clinical-ip", clientIp(request.headers))]) {
      if (!key) continue;
      const slot = await takeSlot(key, CLINICAL_KEY_POLICY);
      if (!slot) {
        const { windowMs } = CLINICAL_KEY_POLICY;
        const { body, init } = lockedBody(windowMs - (Date.now() % windowMs));
        return NextResponse.json(body, init);
      }
      slots.push(slot);
    }
    if (!checkClinicalKey(parsed.data.key)) {
      return NextResponse.json({ error: "wrong_key" }, { status: 401 });
    }
    await releaseSlots(slots);

    const story = await approve(profileId, permit, parsed.data.justification);
    if (!story) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ story });
  } catch (e) {
    return errorResponse(ROUTE, e);
  }
}

/** Anota la aprobación y guarda el cuento. null = el cuento a editar ya no existe. */
async function approve(
  profileId: string,
  { draft, motivo }: ClinicalPermit,
  justification: string
): Promise<Story | null> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("stories")
    .select("*")
    .eq("id", draft.id)
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw error;
  const existing = data as Story | null;

  if (draft.kind === "edit") {
    if (!existing) return null;
    const { title, content } = draft.story;
    // Doble envío: ya está guardado y anotado.
    if (existing.title === title && existing.content === content) return existing;
    return withRecord(supabase, { draft, motivo }, justification, () =>
      updateStoryText(supabase, existing, draft.story)
    );
  }

  if (existing) return existing;
  const story = await withRecord(supabase, { draft, motivo }, justification, async () => {
    const saved = await insertStory(supabase, draft.story, {
      id: draft.id,
      firstChapterId: draft.firstChapterId,
    });
    if (saved.error || !saved.data) throw saved.error ?? new Error("Insert returned no row");
    return saved.data;
  });
  after(async () => {
    await markFailureApproved(supabase, draft.id);
    if (isCoverGenerationEnabled()) await generateStoryCover(story.id);
  });
  return story;
}

/**
 * Primero el registro y después el cuento: si no se puede anotar, no se
 * guarda. Si falla el guardado, se retira el registro.
 */
async function withRecord(
  supabase: SupabaseClient,
  { draft, motivo }: ClinicalPermit,
  justification: string,
  save: () => Promise<Story>
): Promise<Story> {
  const { data: record, error } = await supabase
    .from("clinical_approvals")
    .insert({
      story_id: draft.id,
      source: draft.kind,
      title_enc: encryptLabel(draft.story.title),
      reason_enc: motivo ? encryptLabel(motivo) : null,
      justification_enc: encryptLabel(justification),
    })
    .select("id")
    .single();
  if (error || !record) throw error ?? new Error("Approval record returned no row");

  try {
    return await save();
  } catch (e) {
    await supabase.from("clinical_approvals").delete().eq("id", record.id);
    throw e;
  }
}
