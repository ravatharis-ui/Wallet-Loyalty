import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { getWalletConfig, isWalletConfigured } from "@/lib/wallet/pass";

/**
 * Apple Wallet est facultatif : sans certificat, l'application doit se taire
 * plutôt que de tomber. C'est ce comportement que ces tests protègent — une
 * régression ici afficherait un bouton qui mène à une erreur.
 */
const KEYS = [
  "APPLE_PASS_TYPE_IDENTIFIER",
  "APPLE_TEAM_IDENTIFIER",
  "APPLE_WWDR_PEM",
  "APPLE_PASS_CERT_PEM",
  "APPLE_PASS_KEY_PEM",
  "APPLE_PASS_KEY_PASSPHRASE",
] as const;

const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

function configure(overrides: Partial<Record<(typeof KEYS)[number], string>> = {}) {
  process.env.APPLE_PASS_TYPE_IDENTIFIER = "pass.re.fidelia.loyalty";
  process.env.APPLE_TEAM_IDENTIFIER = "ABCDE12345";
  process.env.APPLE_WWDR_PEM = Buffer.from("wwdr").toString("base64");
  process.env.APPLE_PASS_CERT_PEM = Buffer.from("cert").toString("base64");
  process.env.APPLE_PASS_KEY_PEM = Buffer.from("key").toString("base64");
  Object.assign(process.env, overrides);
}

describe("configuration Apple Wallet", () => {
  it("reste silencieuse quand aucun certificat n'est fourni", () => {
    expect(getWalletConfig()).toBeNull();
    expect(isWalletConfigured()).toBe(false);
  });

  it("refuse une configuration incomplète plutôt que d'émettre un pass bancal", () => {
    configure();
    delete process.env.APPLE_PASS_KEY_PEM;
    expect(getWalletConfig()).toBeNull();
  });

  it("décode les certificats transmis en base64", () => {
    configure();
    const config = getWalletConfig();
    expect(config).not.toBeNull();
    // Un PEM contient des retours à la ligne, que les interfaces de variables
    // d'environnement abîment : le base64 est la seule forme sûre.
    expect(config!.signerCert.toString()).toBe("cert");
    expect(config!.signerKey.toString()).toBe("key");
    expect(config!.wwdr.toString()).toBe("wwdr");
  });

  it("transmet la phrase de passe seulement si elle existe", () => {
    configure();
    expect(getWalletConfig()!.signerKeyPassphrase).toBeUndefined();
    configure({ APPLE_PASS_KEY_PASSPHRASE: "secret" });
    expect(getWalletConfig()!.signerKeyPassphrase).toBe("secret");
  });
});
