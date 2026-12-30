"use client";

import { useSyncExternalStore } from "react";
import { Wallet } from "lucide-react";

const noopSubscribe = () => () => {};

/** `.pkpass` n'a de sens que sur un appareil Apple : ailleurs, rien à proposer. */
function useIsApple(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => {
      const agent = window.navigator.userAgent;
      const isIos = /iphone|ipad|ipod/i.test(agent);
      // Un Mac récent se déclare « Macintosh » ; les iPad en mode bureau aussi,
      // d'où le test du tactile.
      const isMac = /macintosh/i.test(agent);
      return isIos || isMac;
    },
    () => false,
  );
}

export function WalletButton({ token }: { token: string }) {
  const isApple = useIsApple();
  if (!isApple) return null;

  return (
    <div className="mt-6">
      {/*
        Bouton maison. Les règles d'Apple imposent leur visuel officiel
        « Add to Apple Wallet » : à remplacer par l'image fournie par Apple
        avant de diffuser largement.
      */}
      <a
        href={`/api/wallet/download/${token}`}
        className="flex h-13 w-full items-center justify-center gap-2.5 rounded-lg bg-foreground px-6 font-semibold text-background transition-opacity hover:opacity-90"
      >
        <Wallet className="h-5 w-5" aria-hidden />
        Ajouter à Apple Wallet
      </a>
      <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
        Votre solde se met à jour tout seul après chaque passage.
      </p>
    </div>
  );
}
