-- ─── Área de profesionales: pacientes de la campaña ─────────────────────
-- Datos de pacientes de un hospital (RGPD). Principios:
--   · Minimización: solo cama + nombre de pila o iniciales. Sin apellidos,
--     fechas de nacimiento ni datos clínicos.
--   · Cifrado en la aplicación (AES-256-GCM con LABEL_ENCRYPTION_KEY): la
--     base de datos solo guarda texto cifrado (formato iv:authTag:cifrado).
--     También se cifran los nombres de los responsables/revisores.
--   · Acceso solo desde el servidor (service_role). RLS activada SIN
--     políticas y sin permisos para anon/authenticated: desde el navegador
--     no se puede leer ni escribir nada.
--   · Borrado: al borrar un paciente se borran en cascada sus revisores y
--     sus vínculos con cuentos (los cuentos en sí NO se borran).
--
-- Número 010 porque la 009 la usa la imagen de portada (PR 7).

CREATE TABLE IF NOT EXISTS patients (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bed_enc          TEXT NOT NULL,                 -- cama, cifrada
  name_enc         TEXT NOT NULL,                 -- nombre de pila o iniciales, cifrado
  story_generated  BOOLEAN NOT NULL DEFAULT false,
  archived_at      TIMESTAMPTZ,                   -- no nulo = archivado
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS patient_reviewers (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id   UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  name_enc     TEXT NOT NULL,                     -- nombre del responsable, cifrado
  reviewed_at  TIMESTAMPTZ,                       -- no nulo = "cuento revisado"
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS patient_reviewers_patient_id_idx
  ON patient_reviewers(patient_id);

CREATE TABLE IF NOT EXISTS patient_stories (
  patient_id  UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  story_id    UUID NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  linked_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (patient_id, story_id)
);

-- Un cuento pertenece como mucho a un paciente
CREATE UNIQUE INDEX IF NOT EXISTS patient_stories_story_id_key
  ON patient_stories(story_id);

-- RLS cerrada: sin políticas = nadie salvo service_role
ALTER TABLE patients          ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_reviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_stories   ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON patients          FROM anon, authenticated;
REVOKE ALL ON patient_reviewers FROM anon, authenticated;
REVOKE ALL ON patient_stories   FROM anon, authenticated;
