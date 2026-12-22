import { NextRequest, NextResponse } from "next/server";
import { clientIp, ipKey } from "@/lib/auth/attempts";
import { releaseSlots, takeSlot } from "@/lib/auth/attempt-slots";
import {
  findRegisteredCode,
  RECOVER_BED_POLICY,
  RECOVER_IP_POLICY,
} from "@/lib/families/recover";
import { RegisterSchema } from "@/lib/families/register";

/**
 * La familia recupera su código con la cama y la palabra del registro.
 * La respuesta es la misma si falla la cama, la palabra o si hay varios
 * registros iguales, para no dar pistas a quien esté probando.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid", field: parsed.error.issues[0]?.path[0] ?? null },
        { status: 400 }
      );
    }

    const slots: string[] = [];
    const limits = [
      [ipKey("recover-ip", clientIp(request.headers)), RECOVER_IP_POLICY],
      [ipKey("recover-bed", parsed.data.bed), RECOVER_BED_POLICY],
    ] as const;
    for (const [key, policy] of limits) {
      if (!key) continue;
      const slot = await takeSlot(key, policy);
      if (!slot) return NextResponse.json({ error: "locked" }, { status: 429 });
      slots.push(slot);
    }

    const code = await findRegisteredCode(parsed.data);
    if (!code) return NextResponse.json({ error: "not_found" }, { status: 404 });

    await releaseSlots(slots);
    return NextResponse.json({ code }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    // Sin datos de la familia en los logs: solo código y mensaje del error.
    const err = e as { code?: string; message?: string } | null;
    console.error("POST /api/auth/recover error", err?.code ?? "", err?.message ?? "");
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
