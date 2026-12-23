import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServerClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import { hasEditorAccess } from "@/lib/auth/editor";
import { clinicalPermit } from "@/lib/auth/clinical";
import { reviewStory } from "@/lib/claude/reviewer";
import { updateStoryText } from "@/lib/story/save";
import type { Story } from "@/types/database";

export const maxDuration = 60;

const EditStorySchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(30000),
});

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Guarda la edición de un cuento hecha por un profesional.
 * Requiere la cookie de edición (contraseña de profesionales) y vuelve a
 * pasar el cuento por el revisor de seguridad. Si el revisor no lo aprueba
 * (o no está disponible), NO se guarda nada y se devuelve el motivo, para
 * que la familia nunca vea un texto que no haya superado la revisión. Con el
 * motivo va el permiso para aprobar ese texto con la clave clínica.
 */
export async function PUT(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await requireSession();

    if (!(await hasEditorAccess(session.profileId))) {
      return NextResponse.json({ error: "editor_locked" }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = EditStorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }

    const supabase = createServerClient();
    const { data: existing } = await supabase
      .from("stories")
      .select("*")
      .eq("id", id)
      .eq("profile_id", session.profileId)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const story = existing as Story;
    const { title, content } = parsed.data;

    if (title === story.title && content === story.content) {
      return NextResponse.json({ story, unchanged: true });
    }

    const review = await reviewStory({ title, content });
    if (!review.apto) {
      console.warn(`Edited story ${id} rejected by reviewer:`, review.motivo);
      const permit = await clinicalPermit(session.profileId, review, {
        kind: "edit",
        id: story.id,
        story: { title, content },
      });
      return NextResponse.json(
        { error: "review_failed", motivo: review.motivo ?? null, permit },
        { status: 422 }
      );
    }

    const updated = await updateStoryText(supabase, story, { title, content });
    return NextResponse.json({ story: updated });
  } catch (e) {
    if (e instanceof Response) return e;
    console.error("PUT /api/stories/[id]/edit error:", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
