import { NextRequest, NextResponse } from "next/server";
import { encryptLabel } from "@/lib/auth/hash";
import { createServerClient } from "@/lib/supabase/server";
import { CreatePatientSchema } from "@/lib/professionals/patients";
import {
  errorResponse,
  loadLinkableStories,
  loadPatients,
  requireProfessional,
} from "@/lib/professionals/server";

const ROUTE = "/api/profesionales/pacientes";

/** Lista de pacientes (descifrada) + cuentos del perfil que se pueden vincular. */
export async function GET() {
  try {
    const profileId = await requireProfessional();
    const [patients, linkableStories] = await Promise.all([
      loadPatients(),
      loadLinkableStories(profileId),
    ]);
    return NextResponse.json(
      { patients, linkableStories },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return errorResponse(`GET ${ROUTE}`, e);
  }
}

/** Alta de paciente: cama + nombre de pila/iniciales + responsables. */
export async function POST(request: NextRequest) {
  try {
    await requireProfessional();
    const body = await request.json().catch(() => null);
    const parsed = CreatePatientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const { bed, name, reviewers } = parsed.data;
    const supabase = createServerClient();

    const { data: patient, error } = await supabase
      .from("patients")
      .insert({ bed_enc: encryptLabel(bed), name_enc: encryptLabel(name) })
      .select("id")
      .single();
    if (error) throw error;

    if (reviewers.length) {
      const { error: rErr } = await supabase.from("patient_reviewers").insert(
        reviewers.map((r) => ({ patient_id: patient.id, name_enc: encryptLabel(r) }))
      );
      if (rErr) throw rErr;
    }

    return NextResponse.json({ id: patient.id }, { status: 201 });
  } catch (e) {
    return errorResponse(`POST ${ROUTE}`, e);
  }
}

/**
 * Fin de campaña: borra TODOS los pacientes (y en cascada sus responsables
 * y vínculos). Los cuentos no se borran. Exige { confirm: "ALL" }.
 */
export async function DELETE(request: NextRequest) {
  try {
    await requireProfessional();
    const body = await request.json().catch(() => null);
    if (body?.confirm !== "ALL") {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const supabase = createServerClient();
    const { error } = await supabase
      .from("patients")
      .delete()
      .not("id", "is", null);
    if (error) throw error;
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    return errorResponse(`DELETE ${ROUTE}`, e);
  }
}
