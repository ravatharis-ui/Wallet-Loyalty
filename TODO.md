# TODO — MVP Fidelia

Statut : `[ ]` à faire · `[x]` terminé

## PHASE 1 — Initialisation

- [x] Next.js + TypeScript strict + Tailwind + composants shadcn-like
- [x] ESLint + Prettier
- [x] Vitest + Playwright
- [x] README.md, ARCHITECTURE.md, TODO.md, .env.example

## PHASE 2 — Base de données

- [x] Migration SQL : tables, index, contraintes
- [x] RLS sur toutes les tables + helper `current_business_id()`
- [x] RPC `add_visit` (atomique, anti-doublon)
- [x] Types TypeScript générés à la main (`lib/db.types.ts`)

## PHASE 3 — Authentification commerçant

- [x] Signup (crée business + profile + programme par défaut)
- [x] Login / logout
- [x] Middleware de session + garde `requireMerchant()`

## PHASE 4 — Programme de fidélité

- [x] Page `/dashboard/loyalty` (création / modification / activation)

## PHASE 5 — Inscription client

- [x] `/join/[slug]` + consentement RGPD
- [x] Création client + `card_token`
- [x] `/card/[token]` avec QR personnel + PWA

## PHASE 6 — Scanner commerçant

- [x] `/dashboard/scan` (caméra, lookup serveur, +1 visite)

## PHASE 7 — Récompenses

- [x] Génération automatique au franchissement du seuil
- [x] `/dashboard/rewards` + utilisation avec confirmation

## PHASE 8 — Dashboard

- [x] Statistiques (clients, visites du mois, récompenses, à relancer)
- [x] `/dashboard/customers` + filtres + recherche
- [x] Fiche client + historique + suppression RGPD

## PHASE 9 — Relances automatiques

- [x] Resend + templates
- [x] Cron protégé `/api/cron/reminders`
- [x] Relances 30 j, 60 j, récompense disponible (sans doublon)

## PHASE 10 — Campagnes

- [x] `/dashboard/campaigns` (audience, compte destinataires, envoi)

## PHASE 11 — Stripe

- [x] Checkout 49 €/mois + essai 14 jours
- [x] Customer portal
- [x] Webhooks + table `subscriptions`
- [x] Accès conditionné à l'abonnement

## PHASE 12 — Sécurité + tests

- [x] Audit RLS / permissions / validation / secrets
- [x] Tests Vitest (logique métier, permissions, abonnement)
- [x] E2E Playwright du parcours complet

## PHASE 13 — Déploiement

- [x] Documentation de déploiement (Vercel, Supabase, Stripe, Resend)
- [x] Vérification build production

---

## État — MVP complet et en production

Déployé sur **https://fidelia.re** (Vercel), base Supabase migrée avec RLS active
sur les 9 tables. L'ancienne adresse `wallet-loyalty-phi.vercel.app` reste active
en parallèle : les QR codes déjà imprimés continuent de fonctionner.

**Vérifié manuellement en production :**

- Personnalisation de la carte (couleur, logo), mot de passe oublié de bout en
  bout, et limite de 3 cartes du mode découverte

- Parcours complet : inscription commerçant → programme → QR d'inscription →
  inscription client → carte digitale → scan → ajout de visite
- Stripe en mode test : Checkout, abonnement, portail client, webhook (200 sur
  tous les événements), statut d'abonnement remonté dans l'application
- Resend sur le domaine `fidelia.re` : email de bienvenue reçu en boîte de
  réception, au nom du commerce ; cron protégé par `CRON_SECRET`
- Notifications push : activation depuis la carte et réception vérifiées
- Paliers de récompenses : catalogue, échange au comptoir et débit des points

### 🔴 Bloquant — avant d'encaisser le premier euro

- [x] ~~Clés VAPID dans Vercel~~ : en place, notifications push vérifiées de
      bout en bout. Rappel pour une future rotation : la clé publique est
      préfixée `NEXT_PUBLIC_`, donc inscrite à la compilation — il faut un
      build neuf, un « Redeploy » ne suffit pas.

- [ ] **Plan Vercel Pro** (~20 $/mois) — décision : reporté au premier client
      payant. Le plan Hobby interdit l'usage commercial : à basculer le jour où
      vous facturez, pas avant.
- [x] ~~Structure juridique~~ : HERA 1, EURL immatriculée au RCS de Saint-Denis.
- [x] ~~Mentions légales~~ : renseignées dans `src/lib/legal.ts`.
- [x] ~~Stripe en mode live~~ : compte activé, produit et les deux tarifs
      récurrents (49,90 €/mois, 480 €/an), webhook et 5 variables en place.
      Paiement réel validé.
      À confirmer si ce n'est pas déjà fait : portail client activé **en live**
      (réglage distinct du mode test) et nom public « FIDELIA » sur le relevé
      bancaire.
- [x] ~~Nom de domaine + vérification Resend~~ : `fidelia.re` acheté chez
      Infomaniak, rattaché à Vercel, et vérifié dans Resend (région Irlande,
      DKIM aligné avec le DMARC `p=reject` du domaine). **Vérifié de bout en
      bout** : un email de bienvenue envoyé depuis `contact@fidelia.re` arrive
      en boîte de réception, au nom du commerce.
      Resend n'envoie que — la réception reste sur la messagerie Infomaniak.

### 🟠 Avant de confier de vraies données

- [ ] **Sauvegardes — plan Supabase Pro au premier client payant** (décision :
      plus simple qu'un secret à gérer). Sauvegardes quotidiennes automatiques.
      Un workflow GitHub Actions de secours existe, non planifié, lançable à la
      main après création du secret `SUPABASE_DB_URL` (voir README).
- [x] ~~Vérifier l'isolation entre commerces~~ — fait **manuellement** : deux
      commerces créés, cinq tentatives d'accès croisé (liste clients, fiche par
      URL directe, recherche par téléphone, scan du QR d'un client d'un autre
      commerce, récompenses et campagnes) toutes refusées comme attendu.
- [ ] **Suites d'intégration et E2E automatisées** — écrites, jamais exécutées
      faute d'un projet Supabase de test. Non bloquant avec un seul commerce.
      À lancer avant d'en installer plusieurs, ou après toute modification
      touchant les permissions. Commandes dans le README.
- [x] ~~Nettoyer les données de test~~ : base vidée (commerces, clients,
      visites, campagnes, abonnements push), fichiers de stockage supprimés et
      comptes de connexion retirés. L'application est vierge et fonctionnelle.

### ⚙️ Migrations Supabase — toutes appliquées

Les six migrations du dossier `supabase/migrations/` sont en place sur le projet
de production. Toute nouvelle migration s'ajoute ici tant qu'elle n'est pas
exécutée dans le SQL Editor.

- [ ] **Migration `20260110000000_wallet_passes.sql`** : cartes Apple Wallet.
      Table des appareils enregistrés, colonne `pass_updated_at` et déclencheur
      qui la met à jour dès que les points changent. Sans elle, le
      téléchargement d'une carte échoue ; le reste continue de fonctionner.

- [x] ~~Migration `20260109000000_campaigns.sql`~~ : canal, objet, image, envoi
      programmé et nouvelles audiences. Appliquée et vérifiée.

- [x] ~~Migration `20260108000000_push_notifications.sql`~~ : abonnements push
      et canal `push`. Appliquée et vérifiée.

- [x] ~~Migration `20260107000000_reward_tiers.sql`~~ : catalogue de paliers,
      `redeem_reward`, et `add_visit` qui ne consomme plus les points. Appliquée.

- [x] ~~Migration `20260106000000_referral_guards.sql`~~ : garde-fous du
      parrainage (achat minimum, plafond mensuel), appliquée.

- [x] ~~Migration `20260105000000_referral.sql`~~ : parrainage, appliquée.

- [x] ~~Migration `20260104000000_loyalty_modes.sql`~~ : modes de fidélité,
      appliquée et vérifiée (scan et points fonctionnent).

- [x] ~~Migration `20260103000000_card_delivery.sql`~~ : types de message
      `welcome` et `card_recovery`, appliquée et vérifiée sur la contrainte
      `messages_type_check`.

- [x] ~~Migration `20260102000000_card_customisation.sql`~~ : appliquée et
      vérifiée (colonne `card_color`, bucket `logos` public).
- [x] ~~Redirect URL `/auth/callback`~~ : ajoutée et vérifiée.

### 💶 Tarification — décidée

Un seul tarif public, **49,90 €/mois** (480 €/an), inchangé. Décision prise
après comparaison du marché : les solutions en libre-service se situent entre
17 et 35 €, les acteurs installés vers 65 € HT avec frais de mise en service.
Fidelia se vend en face à face, pas par comparateur : le prix n'est donc pas
l'argument décisif, la présence sur l'île l'est.

Pas de second palier à bas prix pour l'instant : retirer les relances et les
campagnes reviendrait à vendre une carte à tampons face à des offres gratuites,
et à fabriquer des clients déçus alors que ce qui manque, ce sont des
références. À reconsidérer après trois installations, avec de vrais retours.

- [ ] **Tarif fondateur** : coupon Stripe de 14,90 € de remise (soit 35 €/mois),
      limité au tarif mensuel, à 24 mois et à 10 utilisations, exposé via un
      code promotionnel. Le Checkout accepte déjà les codes (`allow_promotion_codes`).

### 🟡 À clarifier

- [ ] **TVA** : les CGU annoncent « TTC ». À confirmer avec le comptable
      (8,5 % à La Réunion, régime du preneur pour les clients métropole), puis
      ajuster le libellé dans `src/lib/pricing.ts`.
- [ ] **Contrat de sous-traitance (DPA)** à faire signer par chaque commerçant
      (RGPD art. 28).
- [ ] Médiateur de la consommation : adhésion puis renseigner `legal.ts`.
- [ ] Remplacer l'email Gmail des mentions légales par une adresse du domaine.

### 🛠 Suivi des commerces

- [x] ~~Variable `ADMIN_EMAILS` dans Vercel~~ : en place, page `/admin`
      accessible et vérifiée. Elle n'est liée nulle part : elle s'ouvre à
      l'adresse directe. Pour ajouter un accès, complétez la liste séparée par
      des virgules et redéployez.

- [ ] **Surveillance externe** : un service qui interroge `fidelia.re` toutes
      les cinq minutes et alerte s'il ne répond plus. Une page interne ne peut
      pas signaler que l'application est tombée.

- [ ] Sentry, quand il y aura des clients payants : aujourd'hui une erreur
      serveur ne remonte à personne.

### 🍎 Apple Wallet

- [ ] **Compte Apple Developer** (99 €/an) : s'inscrire en « Individual », pas
      en « Organization » — cette dernière exige un numéro D-U-N-S, dont
      l'obtention prend des semaines. Le nom affiché sur la carte vient du
      pass, pas du compte Apple.
- [ ] **Pass Type ID, certificat et variables Vercel** : procédure complète et
      vérifiée dans `APPLE-WALLET.md`. Aucun Mac nécessaire.
- [ ] **Visuel officiel « Add to Apple Wallet »** : le bouton actuel est fait
      maison. Les règles d'Apple imposent leur image ; à substituer avant toute
      diffusion large.
- [ ] ⚠️ **Le certificat expire au bout d'un an.** Passé cette date, plus
      aucune carte ne peut être émise ni mise à jour. À noter dans un agenda le
      jour de sa création.
- [ ] **Rien n'a pu être testé contre Apple** : l'assemblage du `.pkpass` est
      vérifié (pass.json, manifeste, signature, icônes, code QR), mais la
      signature réelle, l'enregistrement des appareils et les notifications
      APNs ne le seront qu'avec un vrai certificat.

### 🟢 Après le premier client payant

- [ ] **Canal SMS, en crédits** : décision prise de ne pas l'inclure dans
      l'abonnement — à ~0,05-0,08 € le message, une campagne vers 250 clients
      coûterait 15 €, ce qui effacerait la marge d'un abonnement à 39 €. À
      vendre sous forme de packs de crédits, quand un commerçant le demandera.
      L'architecture est prête (`messages.channel` accepte `'sms'`). Prévoir
      aussi la mention STOP et les plages horaires légales.
- [ ] Sentry / PostHog : volontairement hors MVP (voir ARCHITECTURE.md).
- [ ] WhatsApp : seulement si un commerçant le réclame. Vérification Meta,
      templates pré-approuvés, facturation à la conversation.

### 💰 Économie

Vercel Pro (~20 $) + Supabase Pro (~25 $) + domaine (~1 €/mois) ≈ **45 €/mois de
coûts fixes**. Le premier client à 49,90 € met à l'équilibre, le deuxième
commence à dégager de la marge.
