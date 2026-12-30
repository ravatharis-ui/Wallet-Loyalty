import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Journal d'erreurs envoyé par les appareils Apple.
 *
 * La spécification l'exige, mais nous ne conservons rien : les messages sont
 * opaques, volumineux, et cette route est ouverte sans authentification — en
 * stocker le contenu reviendrait à offrir un espace d'écriture à Internet.
 * Ils restent visibles dans les journaux de la plateforme en cas de besoin.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { logs?: unknown[] } | null;
  const count = Array.isArray(body?.logs) ? body.logs.length : 0;
  console.warn(`[wallet] ${count} message(s) de diagnostic reçus d'Apple`);
  return NextResponse.json({});
}
