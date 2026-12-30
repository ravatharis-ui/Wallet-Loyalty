import { NextResponse } from "next/server";
import { authenticatePass } from "@/lib/wallet/auth";
import { buildPass } from "@/lib/wallet/pass";

export const dynamic = "force-dynamic";

/**
 * Dernière version d'une carte, demandée par l'appareil après notification.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ passTypeId: string; serial: string }> },
) {
  const { serial } = await params;
  const customer = await authenticatePass(request, serial);
  if (!customer) return new NextResponse(null, { status: 401 });

  // Apple renvoie la date du pass qu'il détient : inutile de resigner un
  // fichier identique, la signature coûte plus cher que la comparaison.
  const since = request.headers.get("if-modified-since");
  if (since) {
    const held = new Date(since).getTime();
    const current = new Date(customer.pass_updated_at).getTime();
    if (Number.isFinite(held) && Math.floor(current / 1000) <= Math.floor(held / 1000)) {
      return new NextResponse(null, { status: 304 });
    }
  }

  const pass = await buildPass(customer.id);
  if (!pass) return new NextResponse(null, { status: 500 });

  return new NextResponse(new Uint8Array(pass), {
    headers: {
      "Content-Type": "application/vnd.apple.pkpass",
      "Last-Modified": new Date(customer.pass_updated_at).toUTCString(),
      "Cache-Control": "no-store",
    },
  });
}
