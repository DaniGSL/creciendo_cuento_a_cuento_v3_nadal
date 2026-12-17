import Link from "next/link";
import { getTranslations } from "next-intl/server";
import ChristmasScene from "./ChristmasScene";
import GoldRibbon from "./GoldRibbon";

export default async function ChristmasHero() {
  const t = await getTranslations("home");

  return (
    <section className="xmas-sky relative overflow-hidden text-white">
      <div className="snowfall" aria-hidden="true" />
      <div className="relative max-w-6xl mx-auto px-4 md:px-6 pt-5 md:pt-6 grid md:grid-cols-[1fr_1.15fr] md:items-end gap-2 md:gap-4">
        <div className="space-y-4 md:space-y-5 md:self-center md:pb-16">
          <GoldRibbon className="-ml-1" />
          <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl leading-[1.05] drop-shadow-sm">
            {t("xmas_title").split("\n").map((line, i) => (
              <span key={i} className="block">{line}</span>
            ))}
          </h1>
          <p className="text-base md:text-lg font-semibold text-white/95">
            {t("xmas_subtitle")}
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/generar"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-base font-bold bg-white text-text-primary shadow-md transition-transform active:scale-95 hover:bg-white/95"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
              </svg>
              {t("create_story")}
            </Link>
            <Link
              href="/biblioteca"
              className="inline-flex items-center justify-center px-6 py-3 rounded-full text-base font-bold border-2 border-white text-white transition-colors hover:bg-white/10"
            >
              {t("view_library")}
            </Link>
          </div>
        </div>
        <div className="h-[210px] sm:h-[260px] md:h-[380px] -mx-4 md:mx-0 mb-4 md:mb-7">
          <ChristmasScene label={t("xmas_image_alt")} />
        </div>
      </div>
      {/* Suelo nevado a todo el ancho, se funde con el fondo de la página */}
      <svg
        className="absolute bottom-0 left-0 w-full h-10 md:h-16 pointer-events-none"
        viewBox="0 0 1440 64"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 30 C240 4 480 40 720 22 C960 6 1200 34 1440 16 L1440 64 L0 64Z" fill="#DCE9FB" />
        <path d="M0 46 C300 26 600 52 900 40 C1150 30 1300 46 1440 38 L1440 64 L0 64Z" fill="#F4F8FF" />
      </svg>
    </section>
  );
}
