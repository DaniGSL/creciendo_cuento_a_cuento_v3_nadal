/** Tipos del área de profesionales (datos ya descifrados, solo en memoria). */

export interface PatientReviewer {
  id: string;
  name: string;
  reviewed: boolean;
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
