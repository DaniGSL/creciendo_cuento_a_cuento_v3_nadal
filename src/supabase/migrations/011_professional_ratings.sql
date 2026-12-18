-- ─── Área de profesionales: valoración de los cuentos ────────────────────
-- Cada responsable/revisor de un paciente puede valorar cada cuento
-- vinculado a ese paciente de 1 a 5 estrellas. Si la nota es menor que 5,
-- se pide un breve comentario con el motivo.
--
-- Pensado para recoger el feedback de profesionales al final de la campaña:
--   · La valoración va unida al CUENTO (story_id), no al paciente, para que
--     sobreviva al botón "borrar todos" de fin de campaña. Al borrar el
--     paciente se borran sus responsables y la valoración queda anónima
--     (reviewer_id pasa a NULL), pero la nota y el comentario se conservan.
--   · Si se borra el cuento, se borra su valoración.
--   · El comentario se guarda cifrado (LABEL_ENCRYPTION_KEY) por si alguien
--     escribe algún dato del paciente. Solo se lee desde el servidor.
--   · Acceso solo desde el servidor (service_role), igual que la 010.

CREATE TABLE IF NOT EXISTS professional_story_ratings (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id     UUID NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  reviewer_id  UUID REFERENCES patient_reviewers(id) ON DELETE SET NULL,
  rating       SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment_enc  TEXT,                                -- motivo (si < 5), cifrado
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Menos de 5 estrellas exige comentario
  CONSTRAINT professional_story_ratings_comment_chk
    CHECK (rating = 5 OR comment_enc IS NOT NULL)
);

-- Un responsable valora cada cuento una sola vez (puede cambiarla).
-- Las valoraciones anónimas (reviewer_id NULL) no chocan entre sí.
CREATE UNIQUE INDEX IF NOT EXISTS professional_story_ratings_story_reviewer_key
  ON professional_story_ratings(story_id, reviewer_id);

CREATE INDEX IF NOT EXISTS professional_story_ratings_reviewer_id_idx
  ON professional_story_ratings(reviewer_id);

-- RLS cerrada: sin políticas = nadie salvo service_role
ALTER TABLE professional_story_ratings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON professional_story_ratings FROM anon, authenticated;
