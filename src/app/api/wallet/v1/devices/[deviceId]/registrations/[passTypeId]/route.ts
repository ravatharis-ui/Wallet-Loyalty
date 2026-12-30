import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Cartes modifiées depuis la dernière visite d'un appareil.
 *
 * Apple nous redonne le repère que nous lui avions rendu (`passesUpdatedSince`)
 * et attend la liste des numéros de série à rafraîchir. Cette route n'est pas
 * authentifiée par la spécification : elle ne révèle que des identifiants de
 * cartes déjà installées sur cet appareil précis.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ deviceId: string; passTypeId: string }> },
) {
  const { deviceId } = await params;
  const since = new URL(request.url).searchParams.get("passesUpdatedSince");

  const admin = createSupabaseAdminClient();
  const { data: registrations } = await admin
    .from("pass_registrations")
    .select("customer_id")
    .eq("device_library_identifier", deviceId)
    .returns<{ customer_id: string }[]>();

  if (!registrations || registrations.length === 0) {
    return new NextResponse(null, { status: 204 });
  }

  const query = admin
    .from("customers")
    .select("id, pass_updated_at")
    .in(
      "id",
      registrations.map((row) => row.customer_id),
    );

  const { data: customers } = await (since ? query.gt("pass_updated_at", since) : query).returns<
    { id: string; pass_updated_at: string }[]
  >();

  if (!customers || customers.length === 0) {
    return new NextResponse(null, { status: 204 });
  }

  // Le repère rendu est la date la plus récente du lot : Apple nous la
  // renverra telle quelle au prochain passage.
  const lastUpdated = customers.reduce(
    (latest, row) => (row.pass_updated_at > latest ? row.pass_updated_at : latest),
    customers[0].pass_updated_at,
  );

  return NextResponse.json(
    { serialNumbers: customers.map((row) => row.id), lastUpdated },
    { headers: { "Cache-Control": "no-store" } },
  );
}
