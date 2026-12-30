import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { uuidSchema } from "@/lib/validation";
import type { Customer } from "@/lib/db.types";

/**
 * Vérifie l'en-tête `Authorization: ApplePass <token>` d'une requête PassKit.
 *
 * Apple envoie le `authenticationToken` inscrit dans le pass. On le compare au
 * `card_token` du client désigné par le numéro de série : ni l'un ni l'autre ne
 * vient d'une session, c'est donc le seul contrôle d'accès de ces routes.
 */
export async function authenticatePass(
  request: Request,
  serialNumber: string,
): Promise<Customer | null> {
  const serial = uuidSchema.safeParse(serialNumber);
  if (!serial.success) return null;

  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("ApplePass ") ? header.slice("ApplePass ".length).trim() : null;
  if (!token) return null;

  const admin = createSupabaseAdminClient();
  const { data: customer } = await admin
    .from("customers")
    .select("*")
    .eq("id", serial.data)
    .maybeSingle<Customer>();

  if (!customer) return null;

  // Comparaison à longueur constante : le jeton est un secret, et ces routes
  // sont ouvertes sur Internet sans limite de tentatives.
  const expected = Buffer.from(customer.card_token);
  const given = Buffer.from(token);
  if (expected.length !== given.length) return null;

  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected[index] ^ given[index];
  }

  return difference === 0 ? customer : null;
}
