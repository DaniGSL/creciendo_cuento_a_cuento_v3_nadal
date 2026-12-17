import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { DEFAULT_COSTS_START, getCostsSummary } from "@/lib/costs/summary";

// Solo administradores (el proxy también lo comprueba). Nunca se cachea en el
// navegador ni en la CDN: son datos internos.
export const dynamic = "force-dynamic";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const sp = request.nextUrl.searchParams;
    const today = new Date().toISOString().slice(0, 10);
    let from = sp.get("from") ?? "";
    let to = sp.get("to") ?? "";
    if (!ISO_DATE_RE.test(from)) from = process.env.COSTS_START_DATE?.trim() || DEFAULT_COSTS_START;
    if (!ISO_DATE_RE.test(to) || to > today) to = today;
    if (from > to) [from, to] = [to, from];

    const summary = await getCostsSummary(from, to, { refresh: sp.get("refresh") === "1" });
    return NextResponse.json(summary, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof Response) return e;
    console.error("GET /api/admin/costs error:", e);
    return NextResponse.json({ error: "No se pudo calcular el gasto" }, { status: 500 });
  }
}
