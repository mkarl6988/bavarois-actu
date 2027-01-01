# Bavarois Actu (`@bavarois.actu`) — Automatisation Média Bayern Munich (0 €/mois, 24/7)

Système complet de veille, vérification éditoriale, création de visuels **1080 × 1350 px** (PNG Instagram + PDF vectoriel éditable dans Canva Gratuit), validation humaine par **Gmail** en 1 clic et publication sur **Instagram** via **Zapier Gratuit** — fonctionnant **24h/24 même lorsque ton ordinateur et Antigravity sont éteints**.

---

## Architecture & Quotas Gratuits Vérifiés (0 €/mois)

| Composant | Rôle | Coût | Quota gratuit & consommation estimée |
| :--- | :--- | :--- | :--- |
| **GitHub Actions** | Exécute la veille toutes les 2h (`17 */2 * * *`) + génère les PNG/PDF + héberge les visuels via GitHub Pages | **0 €/mois** | Repo privé : **2 000 min/mois** (~360 runs × 1 min ≈ 360 min/mois = 18 % du quota). Repo public : **illimité**. |
| **Flux RSS + Google News RSS** | Collecte horodatée (FC Bayern, UEFA, Kicker, Sky Sport DE, Bild, Transfermarkt, Plettenberg/Hau/Romano) | **0 €/mois** | Illimité (requêtes séquentielles espacées de 1,6 s pour éviter les 429). |
| **Gemini API (`gemini-2.5-flash`)** | Fact-checking strict anti-invention, recoupement, choix catégorie (9), légende FR + hashtags | **0 €/mois** | **10–15 req/min**, **250–500 req/jour** (consommation réelle : ≤ 12 req/jour = < 5 %). |
| **Playwright / Chromium + Modèles Canva** | Rendu automatique 1080 × 1350 (`PNG` + `PDF vectoriel éditable Canva`) + kit de 9 modèles natifs dans Canva | **0 €/mois** | Illimité, 100 % graphique sans photo protégée par le droit d'auteur. |
| **Google Sheets + Google Apps Script** | Historique anti-doublon, file de validation, emails Gmail HTML natifs avec boutons Accepter/Modifier/Refuser, alertes d'erreur | **0 €/mois** | **100 emails/jour** (`MailApp`), **20 000 appels/jour**, **10 M cellules**. |
| **Zapier (Plan Gratuit)** | **1 seul Zap à 2 étapes** : `Google Sheets (onglet A_Publier) → Instagram for Business (Publish Photo(s))` | **0 €/mois** | **100 tâches/mois** = jusqu'à **100 posts publiés/mois** (0 tâche utilisée pendant la veille ou les refus). |

---

## Activation finale en 4 étapes (≈ 5 minutes, 0 €)

### Étape 1 — Activer la Web App Google Apps Script (Validation Gmail & Sheets)
1. Ouvre ton Google Sheet : **Bavarois Actu - Redaction & Historique** (`1KliUuBX7XeasXBFGnsziouMCgAYhHkvYa8T5xDkcxM4`).
2. Va dans **Extensions → Apps Script**, remplace le contenu par `google-apps-script/Code.gs`, puis clique sur **Enregistrer**.
3. Va dans **Paramètres du projet (roue dentée) → Propriétés de script → Ajouter** :
   - `APPS_SCRIPT_SECRET` : invente une phrase secrète longue (ex. `bavarois-actu-2026-secret-xyz`).
   - `NOTIFY_EMAIL` : `<ton-email@gmail.com>`.
4. Clique sur **Déployer → Nouveau déploiement → Application Web** :
   - *Exécuter en tant que* : **Moi (`<ton-email@gmail.com>`)**
   - *Qui a accès* : **Tout le monde** *(protégé par ton `APPS_SCRIPT_SECRET` et les jetons HMAC par post)*
5. Copie l'**URL de l'application Web** (`https://script.google.com/macros/s/.../exec`).

### Étape 2 — Obtenir une clé Gemini API gratuite (Google AI Studio)
1. Ouvre [aistudio.google.com/apikey](https://aistudio.google.com/apikey) avec ton compte Google (aucune carte bancaire requise pour le tier gratuit).
2. Clique sur **Create API key** et copie la clé (`AIza...`).

### Étape 3 — Pousser ce projet sur GitHub & configurer les Secrets
1. Crée un dépôt GitHub (ex. `bavarois-actu`) et pousse ce dossier dessus.
2. Active **GitHub Pages** dans **Settings → Pages → Source : GitHub Actions** (cela sert les PNG 1080×1350 sur `https://<ton-pseudo>.github.io/bavarois-actu/posts/...` en HTTPS public direct pour Instagram).
3. Dans **Settings → Secrets and variables → Actions** :
   - **Secrets** :
     - `GEMINI_API_KEY` : ta clé Google AI Studio
     - `APPS_SCRIPT_URL` : l'URL `/exec` de l'Étape 1
     - `APPS_SCRIPT_SECRET` : la même phrase secrète qu'à l'Étape 1
   - **Variables** :
     - `MEDIA_BASE_URL` : `https://<ton-pseudo>.github.io/bavarois-actu`
     - `AUTO_PUBLISH_ENABLED` : `false` *(Phase 1 : validation humaine obligatoire sur 100 % des posts)*

### Étape 4 — Créer le Zap Zapier GRATUIT (2 étapes)
1. Dans Zapier, connecte **Google Sheets** (`<ton-email@gmail.com>`) — **Instagram for Business (`@bavarois.actu`) est déjà connecté**.
2. Crée **1 seul Zap à 2 étapes** :
   - **Trigger** : `Google Sheets → New Spreadsheet Row` → Fichier `Bavarois Actu - Redaction & Historique` → Onglet **`A_Publier`**
   - **Action** : `Instagram for Business → Publish Photo(s)` → Compte `@bavarois.actu` → `Media = Image_URL`, `Caption = Caption`
3. Active le Zap : il ne se déclenchera **QUE** lorsqu'une ligne arrive dans `A_Publier` (c'est-à-dire uniquement quand tu cliques **ACCEPTER & PUBLIER** dans Gmail !).

---

## Passage en Phase 2 (Automatisation progressive après 1 semaine de test)
Lorsque tu décideras d'activer la publication automatique partielle :
- Passe simplement la variable GitHub `AUTO_PUBLISH_ENABLED` de `false` à `true`.
- **Garde-fou codé en dur :** seules les infos **confirmées par une source officielle (`fcbayern.com` / `uefa.com`)** dans les catégories `TRANSFERT OFFICIEL`, `MATCHDAY`, `RÉSULTAT` et `COMPOSITION` seront auto-publiées.
- Les catégories **`RUMEUR DE TRANSFERT`**, **`BLESSURE`**, **`BREAKING NEWS`** et toute information non confirmée par le club resteront **toujours en validation humaine Gmail obligatoire**.
