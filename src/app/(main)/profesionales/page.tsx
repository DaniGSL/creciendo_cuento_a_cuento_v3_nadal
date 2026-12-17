import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { hasEditorAccess } from "@/lib/auth/editor";
import ProfessionalArea from "@/components/professionals/ProfessionalArea";

export const metadata: Metadata = {
  title: "Área profesionales · Creciendo Cuento a Cuento",
  robots: { index: false, follow: false },
};

export default async function ProfesionalesPage() {
  const session = await getSession();
  const unlocked = session ? await hasEditorAccess(session.profileId) : false;
  return <ProfessionalArea initialUnlocked={unlocked} />;
}
