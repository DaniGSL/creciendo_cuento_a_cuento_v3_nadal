import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getGenreStyle, GENRE_KEY_MAP } from "@/lib/utils/genre";
import type { Story, Character } from "@/types/database";

type HomeStory = Pick<Story, "id" | "title" | "genre" | "language" | "reading_time" | "created_at">;
type HomeCharacter = Pick<Character, "id" | "name">;

export default async function HomeContent({
  stories,
  characters,
}: {
  stories: HomeStory[];
  characters: HomeCharacter[];
}) {
  const t = await getTranslations("home");
  const tGen = await getTranslations("generate");

  return (
    <>
      {/* Content grid */}
    <div className="max-w-6xl mx-auto px-4 pt-6 md:pt-8 grid md:grid-cols-[1.15fr_1fr] gap-5 md:gap-6">
      {/* Recent stories */}
      <div className="bg-surface-card rounded-3xl p-5 md:p-7" style={{ boxShadow: "var(--shadow-ambient)" }}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} className="text-text-primary" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
            </svg>
            <h2 className="font-display font-extrabold text-text-primary text-xl md:text-2xl">
              {t("my_library")}
            </h2>
          </div>
          {stories.length > 0 && (
            <Link href="/biblioteca" className="text-sm font-bold text-text-primary hover:underline">
              {t("see_all")}
            </Link>
          )}
        </div>

        {stories.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-3xl mb-2">⭐</p>
            <p className="text-base font-bold text-text-primary mb-1">
              {t("no_stories_title")}
            </p>
            <p className="text-sm text-text-secondary mb-4">
              {t("no_stories_subtitle")}
            </p>
            <Link
              href="/generar"
              className="inline-block px-5 py-2.5 rounded-full text-sm font-bold text-white bg-primary hover:bg-primary-dark transition-colors"
            >
              {t("create_story_btn")}
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-[#D6E6FB]">
            {stories.map((story) => {
              const style = getGenreStyle(story.genre);
              return (
                <li key={story.id}>
                  <Link
                    href={`/cuento/${story.id}`}
                    className="flex items-center gap-4 py-3 rounded-xl transition-colors hover:bg-surface-low"
                  >
                    <div className="xmas-sky w-20 h-14 md:w-28 md:h-16 rounded-xl flex-shrink-0 flex items-center justify-center text-2xl md:text-3xl shadow-sm">
                      {style.emoji}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-base md:text-lg font-extrabold text-text-primary truncate">
                        {story.title}
                      </p>
                      <p className="text-sm text-text-secondary">
                        {story.reading_time} min · {story.language} · {tGen(GENRE_KEY_MAP[story.genre])}
                      </p>
                    </div>
                    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} className="text-text-primary flex-shrink-0 rtl:rotate-180" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                    </svg>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Characters */}
      <div className="bg-surface-card rounded-3xl p-5 md:p-7" style={{ boxShadow: "var(--shadow-ambient)" }}>
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} className="text-text-primary" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.182 15.182a4.5 4.5 0 0 1-6.364 0M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75Zm5.625 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75Z" />
            </svg>
            <h2 className="font-display font-extrabold text-text-primary text-xl md:text-2xl">
              {t("characters_section")}
            </h2>
          </div>
          {characters.length > 0 && (
            <Link href="/personajes" className="text-sm font-bold text-text-primary hover:underline">
              {t("see_all")}
            </Link>
          )}
        </div>

        {characters.length === 0 ? (
          <div className="text-center py-4">
            <p className="text-3xl mb-2">⛄</p>
            <p className="text-sm text-text-secondary">
              {t("characters_empty")}
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            {characters.map((char) => (
              <span
                key={char.id}
                className="px-5 py-2.5 rounded-full text-base font-bold bg-chip text-text-primary"
              >
                {char.name}
              </span>
            ))}
            <Link
              href="/personajes"
              aria-label={t("characters_section")}
              className="w-11 h-11 rounded-full bg-primary text-white flex items-center justify-center text-2xl font-bold hover:bg-primary-dark transition-colors"
            >
              +
            </Link>
          </div>
        )}

        <Link
          href="/generar"
          className="mt-6 w-full flex items-center justify-center gap-2 py-3.5 rounded-full text-base font-bold border-2 border-dashed border-primary text-primary-dark hover:bg-surface-low transition-colors"
        >
          {t("create_new")}
        </Link>
      </div>
    </div>
    </>
  );
}
