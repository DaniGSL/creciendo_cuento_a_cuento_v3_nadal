import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { encryptLabel } from "@/lib/auth/hash";
import { createServerClient } from "@/lib/supabase/server";
import { MAX_REVIEWERS, PatchPatientSchema } from "@/lib/professionals/patients";
import { errorResponse, requireProfessional } from "@/lib/professionals/server";

const ROUTE = "/api/profesionales/pacientes/[id]";

type RouteContext = { params: Promise<{ id: string }> };

const notFound = () => NextResponse.json({ error: "not_found" }, { status: 404 });

async function getPatientId(params: RouteContext["params"]): Promise<string | null> {
  const { id } = await params;
  return z.uuid().safeParse(id).success ? id : null;
}

/** Cambios sobre un paciente: datos, checklist, responsables y cuentos. */
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  try {
    const profileId = await requireProfessional();
    const id = await getPatientId(params);
    if (!id) return notFound();

    const body = await request.json().catch(() => null);
    const parsed = PatchPatientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const input = parsed.data;
    const supabase = createServerClient();

    const { data: patient, error: pErr } = await supabase
      .from("patients")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (pErr) throw pErr;
    if (!patient) return notFound();

    switch (input.action) {
      case "update": {
        const { error } = await supabase
          .from("patients")
          .update({ bed_enc: encryptLabel(input.bed), name_enc: encryptLabel(input.name) })
          .eq("id", id);
        if (error) throw error;
        break;
      }
      case "set_generated": {
        const { error } = await supabase
          .from("patients")
          .update({ story_generated: input.value })
          .eq("id", id);
        if (error) throw error;
        break;
      }
      case "set_archived": {
        const { error } = await supabase
          .from("patients")
          .update({ archived_at: input.value ? new Date().toISOString() : null })
          .eq("id", id);
        if (error) throw error;
        break;
      }
      case "add_reviewer": {
        const { count, error: cErr } = await supabase
          .from("patient_reviewers")
          .select("id", { count: "exact", head: true })
          .eq("patient_id", id);
        if (cErr) throw cErr;
        if ((count ?? 0) >= MAX_REVIEWERS) {
          return NextResponse.json({ error: "too_many_reviewers" }, { status: 400 });
        }
        const { error } = await supabase
          .from("patient_reviewers")
          .insert({ patient_id: id, name_enc: encryptLabel(input.name) });
        if (error) throw error;
        break;
      }
      case "remove_reviewer": {
        const { error } = await supabase
          .from("patient_reviewers")
          .delete()
          .eq("id", input.reviewerId)
          .eq("patient_id", id);
        if (error) throw error;
        break;
      }
      case "set_reviewed": {
        const { error } = await supabase
          .from("patient_reviewers")
          .update({ reviewed_at: input.value ? new Date().toISOString() : null })
          .eq("id", input.reviewerId)
          .eq("patient_id", id);
        if (error) throw error;
        break;
      }
      case "link_story": {
        // Solo se pueden vincular cuentos de la biblioteca propia
        const { data: story, error: sErr } = await supabase
          .from("stories")
          .select("id")
          .eq("id", input.storyId)
          .eq("profile_id", profileId)
          .maybeSingle();
        if (sErr) throw sErr;
        if (!story) return notFound();

        const { error } = await supabase
          .from("patient_stories")
          .insert({ patient_id: id, story_id: input.storyId });
        if (error) {
          if ((error as { code?: string }).code === "23505") {
            return NextResponse.json({ error: "already_linked" }, { status: 409 });
          }
          throw error;
        }
        // Tener un cuento vinculado marca automáticamente "cuento generado"
        const { error: gErr } = await supabase
          .from("patients")
          .update({ story_generated: true })
          .eq("id", id);
        if (gErr) throw gErr;
        break;
      }
      case "rate_story": {
        // El responsable y el cuento tienen que ser de ESTE paciente
        const [{ data: reviewer, error: rErr }, { data: link, error: lErr }] = await Promise.all([
          supabase
            .from("patient_reviewers")
            .select("id")
            .eq("id", input.reviewerId)
            .eq("patient_id", id)
            .maybeSingle(),
          supabase
            .from("patient_stories")
            .select("story_id")
            .eq("patient_id", id)
            .eq("story_id", input.storyId)
            .maybeSingle(),
        ]);
        if (rErr) throw rErr;
        if (lErr) throw lErr;
        if (!reviewer || !link) return notFound();

        const now = new Date().toISOString();
        const { error } = await supabase.from("professional_story_ratings").upsert(
          {
            story_id: input.storyId,
            reviewer_id: input.reviewerId,
            rating: input.rating,
            comment_enc:
              input.rating < 5 && input.comment ? encryptLabel(input.comment) : null,
            updated_at: now,
          },
          { onConflict: "story_id,reviewer_id" }
        );
        if (error) throw error;

        // Valorar implica haberlo revisado: se marca la casilla automáticamente
        const { error: vErr } = await supabase
          .from("patient_reviewers")
          .update({ reviewed_at: now })
          .eq("id", input.reviewerId)
          .is("reviewed_at", null);
        if (vErr) throw vErr;
        break;
      }
      case "unlink_story": {
        const { error } = await supabase
          .from("patient_stories")
          .delete()
          .eq("patient_id", id)
          .eq("story_id", input.storyId);
        if (error) throw error;
        break;
      }
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(`PATCH ${ROUTE}`, e);
  }
}

/** Borra el paciente, sus responsables y sus vínculos (no los cuentos). */
export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  try {
    await requireProfessional();
    const id = await getPatientId(params);
    if (!id) return notFound();
    const supabase = createServerClient();
    const { error } = await supabase.from("patients").delete().eq("id", id);
    if (error) throw error;
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    return errorResponse(`DELETE ${ROUTE}`, e);
  }
}
