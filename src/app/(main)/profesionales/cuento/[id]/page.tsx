import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { hasEditorAccess } from "@/lib/auth/editor";
import { createServerClient } from "@/lib/supabase/server";
import { isRtlStory } from "@/lib/pdf/xmas-theme";
import DownloadPDFButton from "@/components/story/DownloadPDFButton";
import type { Story } from "@/types/database";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = {
  title: "Cuento · Área profesionales",
  robots: { index: false, follow: false },
};

/**
 * Lectura y descarga de un cuento vinculado a un paciente. Solo con el modo
 * profesional desbloqueado. Permite abrir cuentos creados desde otro código
 * de acceso, siempre que estén vinculados a un paciente del área.
 */
export default async function ProfessionalStoryPage({ params }: Props) {
  const session = await getSession();
  if (!session || !(await hasEditorAccess(session.profileId))) {
    redirect("/profesionales");
  }

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = createServerClient();
  const { data: link } = await supabase
    .from("patient_stories")
    .select("story_id")
    .eq("story_id", id)
    .maybeSingle();
  if (!link) notFound();

  const { data } = await supabase.from("stories").select("*").eq("id", id).single();
  if (!data) notFound();
  const story = data as Story;

  const t = await getTranslations("professionals");
  const dir = isRtlStory(story.language) ? "rtl" : "ltr";

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-4">
      <Link href="/profesionales" className="text-sm font-semibold" style={{ color: "var(--color-primary)" }}>
        <span className="rtl:hidden" aria-hidden>← </span>
        <span className="ltr:hidden" aria-hidden>→ </span>
        {t("back")}
      </Link>
      <article className="bg-surface-card rounded-2xl" style={{ boxShadow: "var(--shadow-ambient)" }}>
        <div className="px-6 pt-6 pb-4 flex flex-wrap items-start justify-between gap-3">
          <h1 dir={dir} className="font-display font-extrabold text-2xl text-text-primary">
            {story.title}
          </h1>
          <DownloadPDFButton story={story} />
        </div>
        <div className="px-6 pb-6">
          <div
            dir={dir}
            className="font-reading text-base md:text-lg leading-relaxed text-text-primary whitespace-pre-wrap"
            style={{ lineHeight: "1.85" }}
          >
            {story.content}
          </div>
        </div>
      </article>
    </div>
  );
}
