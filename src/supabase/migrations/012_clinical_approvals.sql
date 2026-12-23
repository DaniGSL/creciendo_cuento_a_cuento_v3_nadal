-- ─── Aprobaciones con clave clínica ──────────────────────────────────────
-- Un profesional puede guardar un cuento concreto que el revisor automático
-- ha rechazado (p. ej. sobre el duelo) si medicina y psicología lo han
-- revisado. Hace falta una clave aparte (variable de entorno
-- CLINICAL_APPROVAL_KEY, nunca en BD). Aquí queda constancia de cada una.
--
--   · story_id va SIN clave foránea a propósito: se anota antes de guardar el
--     cuento (nunca hay un cuento aprobado sin registro) y el registro se
--     conserva aunque después se borre el cuento.
--   · Título, motivo del rechazo y justificación van cifrados
--     (LABEL_ENCRYPTION_KEY): pueden citar el cuento o algún nombre.
--   · Acceso solo desde el servidor (service_role), igual que la 010.

CREATE TABLE IF NOT EXISTS clinical_approvals (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id          UUID NOT NULL,
  source            TEXT NOT NULL CHECK (source IN ('generate', 'edit')),
  title_enc         TEXT NOT NULL,
  reason_enc        TEXT,                          -- motivo del revisor
  justification_enc TEXT NOT NULL,                 -- por qué se aprueba
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS clinical_approvals_created_at_idx
  ON clinical_approvals(created_at DESC);

-- RLS cerrada: sin políticas = nadie salvo service_role
ALTER TABLE clinical_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON clinical_approvals FROM anon, authenticated;
