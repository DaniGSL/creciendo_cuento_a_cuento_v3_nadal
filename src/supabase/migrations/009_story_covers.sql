-- ─── Imagen de portada de cada cuento (Nano Banana / Gemini) ─────────
-- Una ilustración por cuento, generada en el servidor y guardada en el
-- bucket privado "story-covers" de Supabase Storage. Si falla, el PDF sale
-- igual, sin imagen.
--   cover_path:       ruta del archivo dentro del bucket (<profile_id>/<story_id>.<ext>)
--   cover_status:     NULL (sin intentar), 'pending', 'ready' o 'failed'
--   cover_attempts:   intentos usados (máx. 2 por cuento, para limitar el coste)
--   cover_prompt:     descripción en inglés que se envió al modelo (para revisar qué se pidió)
--   cover_updated_at: último cambio de estado (detecta generaciones colgadas)

ALTER TABLE stories
  ADD COLUMN IF NOT EXISTS cover_path       TEXT,
  ADD COLUMN IF NOT EXISTS cover_status     TEXT CHECK (cover_status IN ('pending', 'ready', 'failed')),
  ADD COLUMN IF NOT EXISTS cover_attempts   INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cover_prompt     TEXT,
  ADD COLUMN IF NOT EXISTS cover_updated_at TIMESTAMPTZ;

-- Reserva atómica de un intento de generación: evita que dos peticiones a la
-- vez (la de fondo al crear el cuento y la del botón PDF) paguen dos imágenes.
-- Devuelve TRUE si este llamante puede generar la imagen ahora.
CREATE OR REPLACE FUNCTION claim_story_cover(p_story_id UUID, p_max_attempts INTEGER DEFAULT 2)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  claimed BOOLEAN;
BEGIN
  UPDATE stories
     SET cover_status = 'pending',
         cover_attempts = cover_attempts + 1,
         cover_updated_at = now()
   WHERE id = p_story_id
     AND cover_attempts < p_max_attempts
     AND (
       cover_status IS NULL
       OR cover_status = 'failed'
       -- una generación "pendiente" de hace más de 3 minutos se da por perdida
       OR (cover_status = 'pending' AND cover_updated_at < now() - INTERVAL '3 minutes')
     )
  RETURNING TRUE INTO claimed;
  RETURN COALESCE(claimed, FALSE);
END;
$$;

REVOKE ALL ON FUNCTION claim_story_cover(UUID, INTEGER) FROM PUBLIC, anon, authenticated;

-- Bucket privado para las imágenes (solo accesible con la service role key).
INSERT INTO storage.buckets (id, name, public)
VALUES ('story-covers', 'story-covers', false)
ON CONFLICT (id) DO NOTHING;
