import "server-only";
import http2 from "node:http2";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getWalletConfig } from "@/lib/wallet/pass";
import type { PassRegistration } from "@/lib/db.types";

const APNS_HOST = "https://api.push.apple.com";
/** Au-delà, la notification a de toute façon manqué son moment. */
const TIMEOUT_MS = 10_000;

export interface PushSummary {
  sent: number;
  failed: number;
  removed: number;
  configured: boolean;
}

/**
 * Prévient les iPhone d'un client que sa carte a changé.
 *
 * La notification ne transporte rien : elle dit seulement à l'appareil de
 * venir rechercher le pass. C'est le protocole d'Apple, et c'est pour cela que
 * la charge utile est un objet vide.
 *
 * L'authentification APNs se fait par le certificat du pass lui-même, présenté
 * comme certificat client TLS — pas par un jeton.
 */
export async function notifyWalletPass(customerId: string): Promise<PushSummary> {
  const config = getWalletConfig();
  if (!config) return { sent: 0, failed: 0, removed: 0, configured: false };

  const admin = createSupabaseAdminClient();
  const { data: registrations } = await admin
    .from("pass_registrations")
    .select("*")
    .eq("customer_id", customerId)
    .returns<PassRegistration[]>();

  if (!registrations || registrations.length === 0) {
    return { sent: 0, failed: 0, removed: 0, configured: true };
  }

  // Une seule connexion HTTP/2 pour tous les appareils du client : ouvrir une
  // session TLS par appareil coûterait plus que l'envoi lui-même.
  const client = http2.connect(APNS_HOST, {
    cert: config.signerCert,
    key: config.signerKey,
    ...(config.signerKeyPassphrase ? { passphrase: config.signerKeyPassphrase } : {}),
  });

  const expired: string[] = [];
  let sent = 0;
  let failed = 0;

  try {
    await Promise.all(
      registrations.map(
        (registration) =>
          new Promise<void>((resolve) => {
            const request = client.request({
              ":method": "POST",
              ":path": `/3/device/${registration.push_token}`,
              "apns-topic": config.passTypeIdentifier,
              "content-type": "application/json",
            });

            let status = 0;
            let body = "";

            request.setTimeout(TIMEOUT_MS, () => {
              failed += 1;
              request.close();
              resolve();
            });

            request.on("response", (headers) => {
              status = Number(headers[":status"] ?? 0);
            });
            request.on("data", (chunk) => {
              body += chunk;
            });
            request.on("error", () => {
              failed += 1;
              resolve();
            });
            request.on("end", () => {
              if (status === 200) {
                sent += 1;
              } else {
                failed += 1;
                // 410 : l'appareil a désinstallé la carte sans nous prévenir.
                // Garder le jeton ferait échouer tous les envois suivants.
                if (status === 410) expired.push(registration.id);
                console.warn(`[wallet] APNs ${status} pour ${registration.id} : ${body}`);
              }
              resolve();
            });

            request.end(JSON.stringify({}));
          }),
      ),
    );
  } finally {
    client.close();
  }

  if (expired.length > 0) {
    await admin.from("pass_registrations").delete().in("id", expired);
  }

  return { sent, failed, removed: expired.length, configured: true };
}
