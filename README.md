# Creciendo Cuento a Cuento · Versión Nadal

Plataforma para que las familias de un hospital infantil creen cuentos personalizados con IA: eligen personajes, género, lugar, idioma, nivel de lectura y extensión, y reciben un cuento revisado que pueden leer en pantalla, descargar en PDF o enviar a imprimir. Esta es la edición de la campaña de Navidad.

## Tecnologías

- **Next.js 16** (App Router). El control de acceso está en `src/proxy.ts`.
- **Supabase** (PostgreSQL + Storage), usado solo desde el servidor.
- **Anthropic Claude**: Sonnet escribe el cuento y Haiku lo revisa, lo resume y describe la portada.
- **Google Gemini** (Nano Banana) para la imagen de portada del PDF.
- **Resend** para enviar el PDF a imprimir.
- **next-intl** con 9 idiomas de interfaz (es, ca, gl, en, fr, pt, ru, ar, ur).
- **Vercel** para el despliegue.

## Arrancar en local

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # pruebas unitarias (vitest)
npm run test:e2e   # pruebas de extremo a extremo (playwright)
```

## Variables de entorno

Todas son solo de servidor (en Vercel o en `.env.local`):

| Variable | Para qué |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Base de datos |
| `ANTHROPIC_API_KEY` | Generación y revisión de cuentos |
| `ANTHROPIC_API_KEY_REVIEWER` | Opcional: clave aparte para el revisor, para separar gastos |
| `JWT_SECRET` | Firma de las sesiones |
| `CODE_HASH_SALT` | Enlaza códigos de acceso y perfiles sin guardar el vínculo |
| `LABEL_ENCRYPTION_KEY` | Cifrado de etiquetas de admin y datos de pacientes (64 caracteres hex) |
| `ADMIN_SECRET_CODE` | Código del panel `/admin` |
| `PROFESSIONAL_EDIT_PASSWORD` | Contraseña del modo profesional |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `PRINT_EMAIL` | Envío del PDF a imprimir |
| `GEMINI_API_KEY` | Portada del PDF (sin ella, el PDF sale sin imagen) |
| `GEMINI_IMAGE_MODEL` | Opcional: modelo de imagen (por defecto `gemini-3.1-flash-image`) |
| `TEST_ACCESS_CODE` | Solo para las pruebas e2e en local |

## Base de datos

Las migraciones están en `src/supabase/migrations` (001–011) y se aplican en orden. Todas las tablas tienen RLS activada y sin acceso público: solo el servidor, con la clave de servicio, puede leerlas.

## Cómo funciona

- **Acceso.** Cada familia entra con un código `PALABRA-PALABRA-PALABRA-NNNN` que crea el admin o que la propia familia consigue en la página de acceso (autorregistro). Para poder recuperar un código perdido, el autorregistro guarda la cama y una palabra de recuperación que elige la familia, cifradas en la etiqueta del código, y la fecha de registro. En `/admin/codigos` se busca por cama ("cama 12B") y se comprueba la palabra antes de devolver el código. La familia también puede recuperarlo sola en `/acceso` con la cama y la palabra: 10 intentos fallidos por hora y conexión, y 5 al día por cama. Si dos registros coinciden no se muestra ninguno y lo tiene que ver el equipo. Hay un máximo de 30 altas por hora y por conexión. El perfil se enlaza al código por un hash, de forma anónima. El acceso de familias, el de admin y la contraseña de profesionales tienen límite de intentos fallidos.
- **Generación** (`POST /api/generate-story`). Claude escribe el cuento completo y el revisor lo comprueba (hasta 2 intentos). Si el revisor no lo aprueba o no responde, no se guarda nada. El navegador solo recibe avisos de progreso: el texto llega cuando ya está aprobado. Las sagas permiten hasta 5 capítulos.
- **Portada.** Tras guardar el cuento se genera en segundo plano (`after()`). Haiku convierte el cuento en una escena sin nombres (el cuento no se envía a Google) y Gemini la dibuja. Se guarda en el bucket privado `story-covers`, con un máximo de 2 intentos.
- **PDF.** Se genera en el navegador: con pdfmake para los idiomas que se leen de izquierda a derecha, y con html2canvas + jsPDF para árabe y urdu.
- **Profesionales** (`/profesionales`, enlace al final de Perfil). Con la contraseña de profesionales (cookie de 1 hora) se pueden editar cuentos, que vuelven a pasar por el revisor, y llevar la lista de pacientes por cama. Solo se guardan la cama y el nombre de pila, cifrados.
- **Admin** (`/admin`). Códigos de acceso, perfiles, biblioteca y estadísticas.
