import "server-only";
import { PKPass } from "passkit-generator";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { optionalEnv, appUrl } from "@/lib/env";
import { hexToRgbString, readableTextColor, safeCardColor } from "@/lib/colors";
import { affordableTiers, nextTier } from "@/lib/loyalty";
import { PASS_ICONS } from "@/lib/wallet/icons";
import type { Business, Customer, LoyaltyProgram, RewardTier } from "@/lib/db.types";

export interface WalletConfig {
  passTypeIdentifier: string;
  teamIdentifier: string;
  wwdr: Buffer;
  signerCert: Buffer;
  signerKey: Buffer;
  signerKeyPassphrase?: string;
}

/**
 * Configuration Apple, ou `null` si elle est absente.
 *
 * Tout le module est silencieux sans certificat : le bouton d'ajout
 * n'apparaît pas et les routes répondent 404, plutôt que de faire tomber une
 * application qui fonctionne par ailleurs très bien sans Wallet.
 */
export function getWalletConfig(): WalletConfig | null {
  const passTypeIdentifier = optionalEnv("APPLE_PASS_TYPE_IDENTIFIER");
  const teamIdentifier = optionalEnv("APPLE_TEAM_IDENTIFIER");
  const wwdr = optionalEnv("APPLE_WWDR_PEM");
  const signerCert = optionalEnv("APPLE_PASS_CERT_PEM");
  const signerKey = optionalEnv("APPLE_PASS_KEY_PEM");

  if (!passTypeIdentifier || !teamIdentifier || !wwdr || !signerCert || !signerKey) {
    return null;
  }

  // Les certificats voyagent en base64 : un PEM contient des retours à la
  // ligne, que les interfaces de variables d'environnement mutilent.
  return {
    passTypeIdentifier,
    teamIdentifier,
    wwdr: Buffer.from(wwdr, "base64"),
    signerCert: Buffer.from(signerCert, "base64"),
    signerKey: Buffer.from(signerKey, "base64"),
    signerKeyPassphrase: optionalEnv("APPLE_PASS_KEY_PASSPHRASE"),
  };
}

export function isWalletConfigured(): boolean {
  return getWalletConfig() !== null;
}

interface PassData {
  customer: Customer;
  business: Business;
  program: LoyaltyProgram | null;
  tiers: RewardTier[];
}

/** Tout ce qu'il faut pour dessiner la carte, en une fois. */
async function loadPassData(customerId: string): Promise<PassData | null> {
  const admin = createSupabaseAdminClient();

  const { data: customer } = await admin
    .from("customers")
    .select("*")
    .eq("id", customerId)
    .maybeSingle<Customer>();

  if (!customer) return null;

  const [{ data: business }, { data: program }, { data: tiers }] = await Promise.all([
    admin.from("businesses").select("*").eq("id", customer.business_id).maybeSingle<Business>(),
    admin
      .from("loyalty_programs")
      .select("*")
      .eq("business_id", customer.business_id)
      .eq("active", true)
      .maybeSingle<LoyaltyProgram>(),
    admin
      .from("reward_tiers")
      .select("*")
      .eq("business_id", customer.business_id)
      .eq("active", true)
      .order("points_cost", { ascending: true })
      .returns<RewardTier[]>(),
  ]);

  if (!business) return null;
  return { customer, business, program: program ?? null, tiers: tiers ?? [] };
}

/**
 * Construit le fichier `.pkpass` d'un client.
 *
 * Le code-barres porte le `card_token`, qui ne change jamais : une carte
 * installée reste scannable même si l'appareil n'a pas reçu la dernière mise à
 * jour. Seul le solde affiché dépend du rafraîchissement.
 */
export async function buildPass(customerId: string): Promise<Buffer | null> {
  const config = getWalletConfig();
  if (!config) return null;

  const data = await loadPassData(customerId);
  if (!data) return null;

  const { customer, business, tiers } = data;
  const background = safeCardColor(business.card_color);
  const ink = readableTextColor(background);

  const reachable = affordableTiers(customer.current_points, tiers);
  const upcoming = nextTier(customer.current_points, tiers);

  const pass = new PKPass(
    { ...PASS_ICONS },
    {
      wwdr: config.wwdr,
      signerCert: config.signerCert,
      signerKey: config.signerKey,
      ...(config.signerKeyPassphrase ? { signerKeyPassphrase: config.signerKeyPassphrase } : {}),
    },
    {
      formatVersion: 1,
      passTypeIdentifier: config.passTypeIdentifier,
      teamIdentifier: config.teamIdentifier,
      // Le numéro de série identifie la carte pour Apple ; le secret reste le
      // jeton d'authentification, qui n'apparaît pas dans les URL.
      serialNumber: customer.id,
      organizationName: business.name,
      description: `Carte de fidélité ${business.name}`,
      logoText: business.name,
      backgroundColor: hexToRgbString(background),
      foregroundColor: hexToRgbString(ink),
      labelColor: hexToRgbString(ink),
      authenticationToken: customer.card_token,
      webServiceURL: `${appUrl()}/api/wallet`,
      sharingProhibited: true,
    },
  );

  pass.type = "storeCard";

  pass.headerFields.push({
    key: "points",
    label: "POINTS",
    value: customer.current_points,
  });

  pass.secondaryFields.push({
    key: "name",
    label: "CLIENT",
    value: customer.first_name,
  });

  // Ce qui donne envie de revenir : soit une récompense acquise, soit ce qui
  // manque pour la suivante.
  if (reachable.length > 0) {
    pass.secondaryFields.push({
      key: "reward",
      label: "À ÉCHANGER",
      value: reachable[reachable.length - 1].name,
    });
  } else if (upcoming) {
    pass.secondaryFields.push({
      key: "reward",
      label: `ENCORE ${upcoming.points_cost - customer.current_points} POINTS`,
      value: upcoming.name,
    });
  }

  pass.backFields.push(
    {
      key: "how",
      label: "Comment ça marche",
      value:
        "Présentez cette carte à chaque passage. Vos points se mettent à jour automatiquement, et vous choisissez quand les échanger.",
    },
    {
      key: "catalogue",
      label: "Vos récompenses",
      value:
        tiers.length > 0
          ? tiers.map((tier) => `${tier.name} — ${tier.points_cost} points`).join("\n")
          : "Votre commerçant n'a pas encore publié de récompenses.",
    },
    {
      key: "link",
      label: "Votre carte en ligne",
      value: `${appUrl()}/card/${customer.card_token}`,
    },
  );

  pass.setBarcodes({
    format: "PKBarcodeFormatQR",
    message: customer.card_token,
    messageEncoding: "iso-8859-1",
    altText: business.name,
  });

  return pass.getAsBuffer();
}
