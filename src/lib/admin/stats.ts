import type { CoverStats } from "./cover-stats";

/** Cálculos del Dashboard de administración. Funciones puras: sin base de datos. */

export interface StoryRow {
  id: string;
  profile_id: string;
  genre: string;
  language: string;
  reading_level: string;
  reading_time: number;
  rating: number | null;
  is_favorite: boolean;
  created_at: string;
  cover_status?: string | null;
  cover_prompt?: string | null;
}

export interface FailureRow {
  reason: "rejected" | "error";
  language: string;
  genre: string;
  approved_at: string | null;
  created_at: string;
}

export interface PatientRow {
  story_generated: boolean;
  archived_at: string | null;
  patient_reviewers: { reviewed_at: string | null }[];
  patient_stories: { story_id: string }[];
}

export interface Slice {
  from: string | null;
  to: string | null;
  lang: string | null;
}

export interface Breakdown {
  key: string;
  count: number;
  avgRating: number | null;
}

export interface CampaignStats {
  total: number;
  archived: number;
  /** Cada paciente está en un solo grupo. */
  reviewed: number;
  pendingReview: number;
  noReviewer: number;
  noStory: number;
}

export interface ProfessionalStats {
  avg: number | null;
  count: number;
  stories: number;
  /** Cuántas valoraciones de 5, 4, 3, 2 y 1 estrellas, en ese orden. */
  distribution: number[];
}

export interface FailureGroup {
  key: string;
  rejected: number;
  errors: number;
}

export interface FailureStats {
  rejected: number;
  /** De los rechazados, los que se guardaron después con la clave clínica. */
  approved: number;
  errors: number;
  byLanguage: FailureGroup[];
  byGenre: FailureGroup[];
}

export interface Activity {
  unit: "day" | "week";
  points: { date: string; count: number }[];
}

export interface DashboardStats {
  codes: { total: number; active: number };
  profiles: number;
  excludedProfiles: number;
  stories: number;
  avgRating: number | null;
  ratedCount: number;
  favoritesCount: number;
  genres: Breakdown[];
  levels: Breakdown[];
  languages: Breakdown[];
  durations: Breakdown[];
  activity: Activity;
  covers: CoverStats;
  /** null = no se han podido leer (el resto del panel se muestra igual). */
  campaign: CampaignStats | null;
  professionals: ProfessionalStats | null;
  failures: FailureStats | null;
}

const LEVEL_ORDER = [
  "infantil", "primaria_baja", "primaria_media", "primaria_alta", "secundaria", "adulto",
];
const MAX_DAILY_POINTS = 31;
const DAY_MS = 86_400_000;

const madridDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" });

/** Día (AAAA-MM-DD) en hora de España. */
export function dayOf(date: string | Date): string {
  return madridDay.format(new Date(date));
}

export function inSlice(row: { created_at: string; language: string }, { from, to, lang }: Slice) {
  const day = dayOf(row.created_at);
  return (!from || day >= from) && (!to || day <= to) && (!lang || row.language === lang);
}

function average(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

export function breakdown(
  stories: StoryRow[],
  keyOf: (s: StoryRow) => string,
  order: (a: Breakdown, b: Breakdown) => number = (a, b) => b.count - a.count
): Breakdown[] {
  const groups = new Map<string, StoryRow[]>();
  for (const s of stories) {
    const key = keyOf(s);
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups]
    .map(([key, list]) => ({
      key,
      count: list.length,
      avgRating: average(list.flatMap((s) => (s.rating ? [s.rating] : []))),
    }))
    .sort(order);
}

const addDays = (day: string, n: number) =>
  new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);

function mondayOf(day: string): string {
  return addDays(day, -((new Date(day).getUTCDay() + 6) % 7));
}

/**
 * Cuentos por día o, si el período es largo, por semana. Empieza en el primer
 * cuento y llega hasta hoy (o hasta el fin del filtro), con los días sin cuentos a 0.
 */
export function activity(stories: StoryRow[], to: string | null, today: string): Activity {
  if (!stories.length) return { unit: "day", points: [] };
  const days = stories.map((s) => dayOf(s.created_at));
  const first = days.reduce((a, b) => (a < b ? a : b));
  const last = to && to < today ? to : today;
  const span = (Date.parse(last) - Date.parse(first)) / DAY_MS + 1;
  const unit = span <= MAX_DAILY_POINTS ? "day" : "week";
  const bucket = unit === "day" ? (d: string) => d : mondayOf;

  const counts = new Map<string, number>();
  for (let d = bucket(first); d <= last; d = addDays(d, unit === "day" ? 1 : 7)) counts.set(d, 0);
  for (const d of days) counts.set(bucket(d), (counts.get(bucket(d)) ?? 0) + 1);
  return { unit, points: [...counts].map(([date, count]) => ({ date, count })) };
}

export function campaignStats(patients: PatientRow[]): CampaignStats {
  const stats: CampaignStats = {
    total: patients.length, archived: 0, reviewed: 0, pendingReview: 0, noReviewer: 0, noStory: 0,
  };
  for (const p of patients) {
    if (p.archived_at) stats.archived++;
    if (!p.story_generated && !p.patient_stories.length) stats.noStory++;
    else if (!p.patient_reviewers.length) stats.noReviewer++;
    else if (p.patient_reviewers.some((r) => !r.reviewed_at)) stats.pendingReview++;
    else stats.reviewed++;
  }
  return stats;
}

export function professionalStats(
  ratings: { story_id: string; rating: number }[],
  stories: StoryRow[]
): ProfessionalStats {
  const ids = new Set(stories.map((s) => s.id));
  const own = ratings.filter((r) => ids.has(r.story_id));
  return {
    avg: average(own.map((r) => r.rating)),
    count: own.length,
    stories: new Set(own.map((r) => r.story_id)).size,
    distribution: [5, 4, 3, 2, 1].map((n) => own.filter((r) => r.rating === n).length),
  };
}

export function failureStats(failures: FailureRow[]): FailureStats {
  const group = (keyOf: (f: FailureRow) => string): FailureGroup[] => {
    const groups = new Map<string, FailureGroup>();
    for (const f of failures) {
      const g = groups.get(keyOf(f)) ?? { key: keyOf(f), rejected: 0, errors: 0 };
      if (f.reason === "rejected") g.rejected++;
      else g.errors++;
      groups.set(g.key, g);
    }
    return [...groups.values()].sort((a, b) => b.rejected + b.errors - (a.rejected + a.errors));
  };
  const rejected = failures.filter((f) => f.reason === "rejected");
  return {
    rejected: rejected.length,
    approved: rejected.filter((f) => f.approved_at).length,
    errors: failures.length - rejected.length,
    byLanguage: group((f) => f.language),
    byGenre: group((f) => f.genre),
  };
}

export function storyStats(stories: StoryRow[], to: string | null, today: string) {
  const ratings = stories.flatMap((s) => (s.rating ? [s.rating] : []));
  return {
    profiles: new Set(stories.map((s) => s.profile_id)).size,
    stories: stories.length,
    avgRating: average(ratings),
    ratedCount: ratings.length,
    favoritesCount: stories.filter((s) => s.is_favorite).length,
    genres: breakdown(stories, (s) => s.genre),
    languages: breakdown(stories, (s) => s.language),
    levels: breakdown(
      stories,
      (s) => s.reading_level,
      (a, b) => LEVEL_ORDER.indexOf(a.key) - LEVEL_ORDER.indexOf(b.key)
    ),
    durations: breakdown(stories, (s) => String(s.reading_time), (a, b) => Number(a.key) - Number(b.key)),
    activity: activity(stories, to, today),
  };
}

export interface PublicSummary {
  total: number;
  /** Los últimos 14 días, de más antiguo a hoy, con los días sin cuentos a 0. */
  days: { date: string; count: number }[];
}

const SUMMARY_DAYS = 14;

/** Resumen sin clave para el widget: solo recuentos, sin nada de las familias. */
export function publicSummary(
  stories: { profile_id: string; created_at: string }[],
  excluded: Set<string>,
  today: string
): PublicSummary {
  const own = stories.filter((s) => !excluded.has(s.profile_id));
  const counts = new Map<string, number>();
  for (let i = SUMMARY_DAYS - 1; i >= 0; i--) counts.set(addDays(today, -i), 0);
  for (const s of own) {
    const day = dayOf(s.created_at);
    const count = counts.get(day);
    if (count !== undefined) counts.set(day, count + 1);
  }
  return { total: own.length, days: [...counts].map(([date, count]) => ({ date, count })) };
}
