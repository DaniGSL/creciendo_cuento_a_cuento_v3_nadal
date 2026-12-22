/**
 * Idiomas de la interfaz. Cada opción se muestra en su propio idioma
 * (no se traduce) para que la familia la reconozca.
 */
export const UI_LANGUAGES = [
  { value: "es", label: "Español" },
  { value: "ca", label: "Català" },
  { value: "gl", label: "Galego" },
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
  { value: "pt", label: "Português" },
  { value: "ar", label: "العربية" },
  { value: "ur", label: "اردو" },
  { value: "ru", label: "Русский" },
] as const;

export type UiLang = (typeof UI_LANGUAGES)[number]["value"];

export function isUiLang(value: unknown): value is UiLang {
  return UI_LANGUAGES.some((l) => l.value === value);
}

export const LANG_COOKIE_NAME = "lang_ui";

export const langCookieOptions = () => ({
  httpOnly: true,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
});
