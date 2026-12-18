/** Tipos del área de profesionales (datos ya descifrados, solo en memoria). */

/** Valoración de un cuento por un responsable (1–5; motivo si < 5). */
export interface StoryRating {
  storyId: string;
  rating: number;
  comment: string | null;
}

export interface PatientReviewer {
  id: string;
  name: string;
  reviewed: boolean;
  ratings: StoryRating[];
}

export interface PatientStoryLink {
  id: string;
  title: string;
  language: string;
}

export interface Patient {
  id: string;
  bed: string;
  name: string;
  storyGenerated: boolean;
  archived: boolean;
  reviewers: PatientReviewer[];
  stories: PatientStoryLink[];
}

/** Cuento de la biblioteca del profesional que aún no está vinculado. */
export interface LinkableStory {
  id: string;
  title: string;
  created_at: string;
}
