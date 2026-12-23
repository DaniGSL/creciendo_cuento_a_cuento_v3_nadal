import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { createServerClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import {
  getAnthropicClient,
  STORY_MODEL,
  STORY_MAX_TOKENS,
} from "@/lib/claude/client";
import {
  buildSystemPrompt,
  buildUserPrompt,
  type SagaContext,
} from "@/lib/claude/prompts";
import { reviewStory, type ReviewResult } from "@/lib/claude/reviewer";
import { generateStoryCover } from "@/lib/cover/service";
import { isCoverGenerationEnabled } from "@/lib/cover/gemini";
import { hasEditorAccess } from "@/lib/auth/editor";
import { clinicalPermit } from "@/lib/auth/clinical";
import { recordStoryFailure, type FailureReason } from "@/lib/story/failures";
import { insertStory, type NewStory } from "@/lib/story/save";
import type { StoryCharacter, StoryGenre, StoryLanguage } from "@/types/database";
import { SAGAS_ENABLED } from "@/lib/features";

export const maxDuration = 300;

const MAX_SAGA_CHAPTERS = 5;

const StoryCharacterSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(100).trim(),
  description: z.string().min(1).max(500).trim(),
});

const GenerateStorySchema = z.object({
  characters: z.array(StoryCharacterSchema).min(1).max(10),
  genre: z.string().min(1).max(100).trim(),
  location: z.string().min(1).max(200).trim().optional(),
  language: z.enum([
    "español",
    "catalán",
    "gallego",
    "inglés",
    "francés",
    "portugués",
    "holandés",
    "alemán",
    "árabe",
    "urdu",
    "ruso",
  ]),
  readingLevel: z.enum([
    "infantil",
    "primaria_baja",
    "primaria_media",
    "primaria_alta",
    "secundaria",
    "adulto",
  ]),
  length: z.enum(["corto", "normal", "largo"]).default("normal"),
  instructions: z.string().max(600).trim().optional(),
  continueFromStoryId: z.string().uuid().optional(),
  // Id que tendrá el cuento, elegido por el navegador en cada intento: si se
  // repite la petición tras un corte, no se crea un segundo cuento.
  storyId: z.string().uuid().optional(),
});

const KEEP_ALIVE = new TextEncoder().encode(": ping\n\n");
const KEEP_ALIVE_MS = 15_000;

function sseEvent(data: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`);
}

type SagaChapterRow = {
  id: string;
  title: string;
  content: string;
  summary: string | null;
  chapter_number: number | null;
  language: string;
  characters: StoryCharacter[];
};

const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache",
  Connection: "keep-alive",
};

export async function POST(request: NextRequest) {
  let session: Awaited<ReturnType<typeof requireSession>>;
  try {
    session = await requireSession();
  } catch (e) {
    if (e instanceof Response) return e;
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = GenerateStorySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { genre, location, readingLevel, length, instructions, storyId } =
    parsed.data;
  let { characters, language } = parsed.data;

  const supabase = createServerClient();

  const findOwnStory = async (id: string) => {
    const { data } = await supabase
      .from("stories")
      .select("id")
      .eq("id", id)
      .eq("profile_id", session.profileId)
      .maybeSingle();
    return data as { id: string } | null;
  };

  // Reintento de una petición que sí llegó a guardar el cuento: se devuelve ese.
  if (storyId && (await findOwnStory(storyId))) {
    return new Response(sseEvent({ done: true, id: storyId }) as BodyInit, {
      headers: SSE_HEADERS,
    });
  }

  // ── Contexto de saga (si se continúa un cuento existente) ─────────────
  let sagaContext: SagaContext | undefined;
  let sagaId: string | null = null;
  let chapterNumber: number | null = null;
  let firstChapterNeedsBackfill: string | null = null;

  if (parsed.data.continueFromStoryId && !SAGAS_ENABLED) {
    return NextResponse.json(
      { error: "Las sagas no están disponibles en esta campaña" },
      { status: 403 }
    );
  }

  if (parsed.data.continueFromStoryId) {
    const { data: origin } = await supabase
      .from("stories")
      .select("id, saga_id, profile_id")
      .eq("id", parsed.data.continueFromStoryId)
      .eq("profile_id", session.profileId)
      .single();

    if (!origin) {
      return NextResponse.json(
        { error: "Cuento de origen no encontrado" },
        { status: 404 }
      );
    }

    sagaId = origin.saga_id ?? origin.id;
    // Si el cuento de origen aún no pertenece a ninguna saga, tras generar
    // el capítulo 2 se marcará como capítulo 1 de la saga nueva.
    if (!origin.saga_id) firstChapterNeedsBackfill = origin.id;

    const { data: chapterRows, error: chaptersError } = await supabase
      .from("stories")
      .select("id, title, content, summary, chapter_number, language, characters")
      .eq("profile_id", session.profileId)
      .or(`saga_id.eq.${sagaId},id.eq.${sagaId}`)
      .order("chapter_number", { ascending: true, nullsFirst: true })
      .order("created_at", { ascending: true });

    if (chaptersError || !chapterRows?.length) {
      return NextResponse.json(
        { error: "No se pudo cargar la saga" },
        { status: 500 }
      );
    }

    const chapters = chapterRows as SagaChapterRow[];

    if (chapters.length >= MAX_SAGA_CHAPTERS) {
      return NextResponse.json(
        { error: "Esta saga ya tiene 5 capítulos (el máximo)" },
        { status: 400 }
      );
    }

    const last = chapters[chapters.length - 1];
    chapterNumber = chapters.length + 1;

    // Coherencia: idioma y personajes se heredan siempre de la saga.
    language = last.language as StoryLanguage;
    characters = Array.isArray(last.characters) ? last.characters : characters;

    sagaContext = {
      previousSummaries: chapters.slice(0, -1).map((c, i) => ({
        chapterNumber: c.chapter_number ?? i + 1,
        title: c.title,
        summary: c.summary ?? c.content.slice(0, 400),
      })),
      lastChapter: {
        chapterNumber: last.chapter_number ?? chapters.length,
        title: last.title,
        content: last.content,
      },
      nextChapterNumber: chapterNumber,
    };
  }

  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt({
    characters: characters as StoryCharacter[],
    genre,
    location,
    language,
    readingLevel,
    length,
    instructions,
    sagaContext,
  });

  const anthropic = getAnthropicClient();
  const isProfessional = await hasEditorAccess(session.profileId);
  const recordFailure = (reason: FailureReason, id?: string) =>
    recordStoryFailure(supabase, { id, reason, language, genre, profileId: session.profileId });

  // Imagen de portada: se genera en segundo plano cuando el cuento ya está
  // guardado y la respuesta ha terminado, así la familia no espera. Si falla,
  // se reintentará al exportar el PDF (y si no, el PDF sale sin imagen).
  let resolveCoverJob: (storyId: string | null) => void = () => {};
  const coverJob = new Promise<string | null>((r) => (resolveCoverJob = r));
  after(async () => {
    const storyId = await coverJob;
    if (storyId && isCoverGenerationEnabled()) await generateStoryCover(storyId);
  });

  const stream = new ReadableStream({
    async start(controller) {
      // El texto NO se envía al navegador mientras se escribe: solo llega a
      // la familia cuando el revisor lo ha aprobado (y ahorra datos en el
      // móvil). Para que la conexión no se corte por inactividad se manda un
      // comentario SSE vacío cada pocos segundos, que el navegador ignora.
      // Si el navegador se ha desconectado, el envío falla sin más: el cuento
      // se termina y se guarda igualmente para que la familia lo recupere.
      const send = (chunk: Uint8Array) => {
        try {
          controller.enqueue(chunk);
        } catch {
          /* navegador desconectado */
        }
      };
      const close = () => {
        try {
          controller.close();
        } catch {
          /* navegador desconectado */
        }
      };
      send(KEEP_ALIVE); // la respuesta empieza ya, no a los 15 s
      const keepAlive = setInterval(() => send(KEEP_ALIVE), KEEP_ALIVE_MS);

      try {
        // Genera un cuento completo por streaming y devuelve el texto.
        const generateOnce = async (): Promise<string> => {
          let fullText = "";
          const claudeStream = anthropic.messages.stream({
            model: STORY_MODEL,
            max_tokens: STORY_MAX_TOKENS,
            system: systemPrompt,
            messages: [{ role: "user", content: userPrompt }],
          });
          for await (const event of claudeStream) {
            if (
              event.type === "content_block_delta" &&
              event.delta.type === "text_delta"
            ) {
              fullText += event.delta.text;
            }
          }
          return fullText;
        };

        const parseStory = (fullText: string) => {
          const lines = fullText.split("\n");
          const title = lines[0]?.trim() ?? "";
          const content = lines.slice(1).join("\n").trim();
          return { title, content };
        };

        // ── Generación + revisión de seguridad (máx. 2 intentos) ────────
        let title = "";
        let content = "";
        let review: ReviewResult = { apto: false };

        for (let attempt = 1; attempt <= 2; attempt++) {
          const fullText = await generateOnce();

          if (!fullText.trim()) {
            await recordFailure("error");
            send(
              sseEvent({ error: "El modelo no devolvió contenido" })
            );
            close();
            return;
          }

          ({ title, content } = parseStory(fullText));

          if (!title || !content) {
            await recordFailure("error");
            send(
              sseEvent({ error: "Formato de respuesta inválido" })
            );
            close();
            return;
          }

          send(sseEvent({ status: "reviewing" }));
          review = await reviewStory({ title, content });

          if (review.apto) break;

          console.warn(
            `Story rejected by reviewer (attempt ${attempt}):`,
            review.motivo
          );
          if (attempt === 1) {
            send(sseEvent({ status: "retrying" }));
          }
        }

        const newStory: NewStory = {
          profile_id: session.profileId,
          title,
          content,
          genre: genre as StoryGenre,
          language,
          reading_level: readingLevel,
          characters: characters as StoryCharacter[],
          saga_id: sagaId,
          chapter_number: chapterNumber,
        };

        if (!review.apto) {
          // Solo en modo profesional se envía el texto rechazado, con el
          // permiso para aprobarlo con la clave clínica. Las familias reciben
          // únicamente el aviso.
          const rejectedId = crypto.randomUUID();
          // Si el revisor no ha respondido no es un rechazo, es un fallo.
          await recordFailure(review.unavailable ? "error" : "rejected", rejectedId);
          const permit = isProfessional
            ? await clinicalPermit(session.profileId, review, {
                kind: "generate",
                id: rejectedId,
                story: newStory,
                firstChapterId: firstChapterNeedsBackfill,
              })
            : null;
          send(
            sseEvent({
              error:
                "No hemos podido generar un cuento que cumpla nuestras normas de contenido infantil. Prueba a cambiar las indicaciones.",
              ...(permit
                ? { rejection: { title, content, motivo: review.motivo ?? null, permit } }
                : {}),
            })
          );
          close();
          return;
        }

        send(sseEvent({ status: "finalizing" }));

        const { data: story, error: dbError } = await insertStory(supabase, newStory, {
          id: storyId,
          firstChapterId: firstChapterNeedsBackfill,
        });

        // Dos peticiones del mismo intento a la vez: gana la primera guardada.
        if (dbError?.code === "23505" && storyId && (await findOwnStory(storyId))) {
          send(sseEvent({ done: true, id: storyId }));
          close();
          return;
        }

        if (dbError || !story) {
          console.error("Error saving story:", dbError);
          await recordFailure("error");
          send(sseEvent({ error: "Error al guardar el cuento" }));
          close();
          return;
        }

        resolveCoverJob(story.id);
        send(sseEvent({ done: true, id: story.id }));
        close();
      } catch (e) {
        console.error("POST /api/generate-story stream error:", e);
        await recordFailure("error");
        send(sseEvent({ error: "Error interno del servidor" }));
        close();
      } finally {
        clearInterval(keepAlive);
        resolveCoverJob(null); // sin efecto si ya se resolvió con el id
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
