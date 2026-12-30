# Carte Apple Wallet — mise en service

Le certificat Apple **expire au bout d'un an**. Passé cette date, plus aucune
carte ne peut être émise ni mise à jour : cette procédure est donc à refaire
chaque année. Notez la date d'expiration dans un agenda le jour où vous la
suivez pour la première fois.

Toutes les commandes `openssl` ci-dessous ont été vérifiées. Elles
fonctionnent sur macOS et Linux ; sous Windows, utilisez Git Bash ou WSL.
**Aucun Mac n'est nécessaire**, contrairement à ce que laisse croire la
documentation d'Apple, qui part du Trousseau d'accès.

## 1. Créer le Pass Type ID

Portail développeur → **Certificates, Identifiers & Profiles** → **Identifiers**
→ bouton `+` → **Pass Type IDs**.

- Description : `Fidelia loyalty card`
- Identifier : `pass.re.fidelia.loyalty`

Cet identifiant doit correspondre exactement à la variable
`APPLE_PASS_TYPE_IDENTIFIER`.

## 2. Générer la clé privée et la demande de certificat

Dans un dossier vide, sur votre machine :

```bash
openssl genrsa -out pass.key 2048

openssl req -new -key pass.key -out pass.csr \
  -subj "/emailAddress=contact@fidelia.re/CN=Fidelia/C=FR"
```

`pass.key` est votre clé privée. **Elle ne quitte jamais votre machine et ne
se régénère pas** : la perdre oblige à refaire un certificat.

## 3. Récupérer le certificat

Dans le portail, ouvrez le Pass Type ID créé à l'étape 1 → **Create
Certificate** → téléversez `pass.csr` → téléchargez le fichier `pass.cer`.

Apple le livre au format DER ; la bibliothèque de signature attend du PEM :

```bash
openssl x509 -inform DER -in pass.cer -out pass.pem
```

## 4. Récupérer le certificat intermédiaire d'Apple

Sur **apple.com/certificateauthority**, téléchargez _Worldwide Developer
Relations Certification Authority (G4)_, puis :

```bash
openssl x509 -inform DER -in AppleWWDRCAG4.cer -out AppleWWDR.pem
```

Ce certificat est public : il ne constitue pas un secret.

## 5. Relever l'identifiant d'équipe

Portail développeur → **Membership**. Une suite de dix caractères, par exemple
`ABCDE12345`. C'est `APPLE_TEAM_IDENTIFIER`.

## 6. Encoder et reporter dans Vercel

Un fichier PEM contient des retours à la ligne, que les interfaces de
variables d'environnement abîment. Les trois certificats voyagent donc en
base64 :

```bash
base64 -w0 pass.pem      # -> APPLE_PASS_CERT_PEM   (sensible)
base64 -w0 pass.key      # -> APPLE_PASS_KEY_PEM    (sensible)
base64 -w0 AppleWWDR.pem # -> APPLE_WWDR_PEM        (public)
```

Sur macOS, `base64 -w0` n'existe pas : utilisez `base64 -i pass.pem`.

Dans **Vercel → Settings → Environment Variables**, pour Production :

| Variable                     | Type         |
| ---------------------------- | ------------ |
| `APPLE_PASS_TYPE_IDENTIFIER` | en clair     |
| `APPLE_TEAM_IDENTIFIER`      | en clair     |
| `APPLE_WWDR_PEM`             | en clair     |
| `APPLE_PASS_CERT_PEM`        | **sensible** |
| `APPLE_PASS_KEY_PEM`         | **sensible** |

Puis **un déploiement neuf** — un « Redeploy » d'un build existant ne reprend
pas les nouvelles variables.

## 7. Vérifier

1. Appliquez la migration `20260110000000_wallet_passes.sql`.
2. Ouvrez la carte d'un client **sur un iPhone** : le bouton « Ajouter à Apple
   Wallet » doit apparaître sous le QR code.
3. Ajoutez la carte, puis faites-vous scanner.
4. **Le solde affiché sur la carte doit changer tout seul**, sans la rouvrir.
   C'est le seul test qui prouve que la chaîne complète fonctionne :
   signature, enregistrement de l'appareil et notification APNs.

Si la carte s'ajoute mais ne se met jamais à jour, le problème est dans la
notification APNs, pas dans le pass. Les journaux de la fonction
`/api/wallet` sur Vercel indiquent le code de réponse d'Apple.

## Reste à faire

Le bouton « Ajouter à Apple Wallet » est pour l'instant fait maison. Les
règles d'Apple imposent l'usage de leur visuel officiel, à récupérer sur leurs
ressources marketing et à substituer avant toute diffusion large.
