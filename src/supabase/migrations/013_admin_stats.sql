-- Estadísticas del panel de administrador.
--
-- 1) Perfiles que no cuentan en las estadísticas (p. ej. los de pruebas).
-- 2) Registro de los cuentos que no llegan a crearse. Sin texto, sin perfil y
--    sin familia: solo motivo, idioma, género (de la lista fija) y fecha.
--    Los intentos de los perfiles excluidos no se registran.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS exclude_from_stats BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS story_failures (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reason       TEXT NOT NULL CHECK (reason IN ('rejected', 'error')),
  language     TEXT NOT NULL,
  genre        TEXT NOT NULL,
  approved_at  TIMESTAMPTZ,          -- no nulo = se guardó después con la clave clínica
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS story_failures_created_at_idx
  ON story_failures(created_at DESC);

-- Sin políticas a propósito: solo accede el servidor con la clave secreta.
ALTER TABLE story_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON story_failures FROM anon, authenticated;
