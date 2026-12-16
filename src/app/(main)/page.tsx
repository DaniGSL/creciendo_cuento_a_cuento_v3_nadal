import ChristmasHero from "@/components/xmas/ChristmasHero";
import { getSession } from "@/lib/auth/session";
import { createServerClient } from "@/lib/supabase/server";
import HomeContent from "@/components/home/HomeContent";
import type { Story, Character } from "@/types/database";

export default async function HomePage() {
  const session = await getSession();
  const supabase = createServerClient();

  const [storiesResult, charactersResult] = await Promise.all([
    supabase
      .from("stories")
      .select("id, title, genre, language, reading_time, created_at")
      .eq("profile_id", session!.profileId)
      .order("created_at", { ascending: false })
      .limit(3),
    supabase
      .from("characters")
      .select("id, name")
      .eq("profile_id", session!.profileId)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const stories = (storiesResult.data ?? []) as Pick<
    Story,
    "id" | "title" | "genre" | "language" | "reading_time" | "created_at"
  >[];
  const characters = (charactersResult.data ?? []) as Pick<
    Character,
    "id" | "name"
  >[];

  return (
    <div className="pb-6 md:pb-10">
      <ChristmasHero />
      <HomeContent stories={stories} characters={characters} />
    </div>
  );
}
