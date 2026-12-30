import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authenticatePass } from "@/lib/wallet/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ deviceId: string; passTypeId: string; serial: string }> };

/**
 * Enregistrement d'un appareil pour une carte (spécification PassKit).
 *
 * Apple appelle cette route quand le client ajoute la carte à son Wallet. Sans
 * cet enregistrement, nous n'aurions aucun moyen de prévenir l'appareil qu'il
 * doit venir chercher un nouveau solde.
 */
export async function POST(request: Request, { params }: Params) {
  const { deviceId, serial } = await params;
  const customer = await authenticatePass(request, serial);
  if (!customer) return new NextResponse(null, { status: 401 });

  const body = (await request.json().catch(() => null)) as { pushToken?: string } | null;
  const pushToken = typeof body?.pushToken === "string" ? body.pushToken.trim() : "";
  if (!pushToken || pushToken.length > 500) return new NextResponse(null, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("pass_registrations")
    .select("id, push_token")
    .eq("device_library_identifier", deviceId)
    .eq("customer_id", customer.id)
    .maybeSingle<{ id: string; push_token: string }>();

  if (existing) {
    // Réinstallation : le jeton APNs change, la ligne non.
    if (existing.push_token !== pushToken) {
      await admin
        .from("pass_registrations")
        .update({ push_token: pushToken, updated_at: new Date().toISOString() })
        .eq("id", existing.id);
    }
    return new NextResponse(null, { status: 200 });
  }

  const { error } = await admin.from("pass_registrations").insert({
    business_id: customer.business_id,
    customer_id: customer.id,
    device_library_identifier: deviceId,
    push_token: pushToken,
  });

  if (error) return new NextResponse(null, { status: 500 });
  return new NextResponse(null, { status: 201 });
}

/** Le client a retiré la carte de son Wallet. */
export async function DELETE(request: Request, { params }: Params) {
  const { deviceId, serial } = await params;
  const customer = await authenticatePass(request, serial);
  if (!customer) return new NextResponse(null, { status: 401 });

  const admin = createSupabaseAdminClient();
  await admin
    .from("pass_registrations")
    .delete()
    .eq("device_library_identifier", deviceId)
    .eq("customer_id", customer.id);

  return new NextResponse(null, { status: 200 });
}
