-- ─── Edición de cuentos por profesionales ────────────────────────────
-- La edición de un cuento se desbloquea con una contraseña única de
-- profesionales (variable de entorno PROFESSIONAL_EDIT_PASSWORD, nunca en BD).
-- Esta tabla solo guarda los intentos fallidos para limitar la fuerza bruta.
--   key: "profile:<uuid>" o "ip:<sha256 de la IP>" (no se guarda la IP en claro)
--   failed_count: fallos dentro de la ventana actual
--   window_start: inicio de la ventana de conteo
--   locked_until: si está en el futuro, la clave está bloqueada

CREATE TABLE IF NOT EXISTS edit_unlock_attempts (
  key           TEXT PRIMARY KEY,
  failed_count  INTEGER NOT NULL DEFAULT 0,
  window_start  TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until  TIMESTAMPTZ
);

ALTER TABLE edit_unlock_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_anon_edit_unlock_attempts" ON edit_unlock_attempts FOR ALL TO anon USING (false);
