import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { cardTokenSchema } from "@/lib/validation";
import { buildPass, isWalletConfigured } from "@/lib/wallet/pass";
import type { Customer } from "@/lib/db.types";

export const dynamic = "force-dynamic";

/**
 * Téléchargement de la carte Apple Wallet par le client.
 *
 * Le `card_token` fait office de secret, comme pour la page de la carte : qui
 * le détient détient déjà la carte, le pass ne donne donc rien de plus.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!isWalletConfigured()) {
    return NextResponse.json({ error: "Apple Wallet n'est pas configuré." }, { status: 404 });
  }

  const { token } = await params;
  const parsed = cardTokenSchema.safeParse(token);
  if (!parsed.success) {
    return NextResponse.json({ error: "Carte introuvable." }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  const { data: customer } = await admin
    .from("customers")
    .select("id, first_name")
    .eq("card_token", parsed.data)
    .maybeSingle<Pick<Customer, "id" | "first_name">>();

  if (!customer) {
    return NextResponse.json({ error: "Carte introuvable." }, { status: 404 });
  }

  const pass = await buildPass(customer.id);
  if (!pass) {
    return NextResponse.json({ error: "Carte indisponible." }, { status: 500 });
  }

  return new NextResponse(new Uint8Array(pass), {
    headers: {
      "Content-Type": "application/vnd.apple.pkpass",
      "Content-Disposition": `attachment; filename="fidelia.pkpass"`,
      // Le solde change à chaque passage : rien ne doit être mis en cache.
      "Cache-Control": "no-store",
    },
  });
}
