# Horizon CRM — guide de mise en ligne, pas à pas

Le CRM de l'agence : planning, projets, clients, réalisations à faire valider, charge de l'équipe, compte rendu, et ton espace perso (Bourse, notes, projets privés comme le Doctorat).

Un seul site, **deux portes d'entrée** :

| Lien | Pour qui | Comment on se connecte |
| --- | --- | --- |
| `…/equipe` | Toi et l'équipe | email ou identifiant + mot de passe |
| `…/client` | Les clients | identifiant + mot de passe que tu leur donnes |

**Tu crées tous les comptes depuis le CRM** (Clients → fiche du client → « Créer un accès », ou Réglages → Équipe et accès). Le compte part tout seul dans Supabase : tu n'ouvres plus jamais Supabase pour ajouter quelqu'un.

Ce qu'il faut faire **une seule fois** : étapes 1 à 6 (environ 30 minutes). Le nom de domaine (étape 7) peut venir plus tard.

---

## Étape 1 — Créer le projet Supabase (5 min)

1. Va sur [supabase.com](https://supabase.com), connecte-toi, puis **New project**.
2. Nom : `horizon-crm`. Région : Europe (Paris ou Francfort). Choisis un mot de passe de base de données et garde-le de côté.
3. Attends 1 à 2 minutes que le projet soit prêt.

## Étape 2 — Créer les tables (2 min)

1. Menu de gauche : **SQL Editor** → **New query**.
2. Ouvre le fichier `schema.sql`, copie **tout** son contenu, colle-le, puis **Run**.
3. Résultat attendu : « Success. No rows returned ».

## Étape 3 — Fermer les inscriptions libres (1 min)

**Authentication → Sign In / Providers** (ou **Settings**) :
- Garde **Email** activé.
- Désactive **Allow new users to sign up**.

Personne ne peut donc se créer un compte tout seul. Seuls les comptes que tu crées depuis le CRM existent.
Tu peux aussi désactiver **Confirm email** : les comptes créés depuis le CRM sont déjà confirmés.

## Étape 4 — Installer la fonction « admin-users » (5 min)

C'est elle qui crée les comptes à ta place. Elle garde la clé secrète de Supabase côté serveur. Cette clé n'est jamais dans le site.

1. Menu de gauche : **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nomme la fonction exactement : `admin-users`.
3. Efface le code d'exemple. Colle tout le contenu du fichier `admin-users-index.ts` (dans le zip du code : `supabase/functions/admin-users/index.ts`).
4. Clique **Deploy function**.
5. Laisse **Verify JWT** activé. Seulement si le CRM affiche une erreur « JWT » : ouvre la fonction → **Details** → désactive **Verify JWT** → **Save** (la fonction vérifie de toute façon elle-même que c'est bien toi, l'administrateur).

Rien d'autre à régler. Les variables `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont fournies automatiquement par Supabase.

## Étape 5 — Créer TON compte administrateur (une seule fois, 2 min)

C'est le seul compte que tu crées dans Supabase. Tous les autres se créent depuis le CRM.

1. **SQL Editor**, lance cette ligne avec ton email :
   ```sql
   insert into public.access_list (email, role, full_name) values ('ton-email@exemple.com', 'admin', 'Adil Ben Souda');
   ```
2. **Authentication → Users → Add user → Create new user** : ton email et un mot de passe solide. Coche **Auto Confirm User**.
3. Ton compte arrive directement avec le rôle administrateur.

## Étape 6 — Mettre le site en ligne sur Netlify (10 min)

1. Dans Supabase : **Project Settings → API** (ou **API Keys**). Copie :
   - **Project URL** (ex. `https://abcd1234.supabase.co`) ;
   - la clé **anon public** (ou « publishable »). Celle-là peut être publique.
   - ⚠️ Ne copie **jamais** la clé `service_role` / `secret` dans le site.
2. Décompresse `crm-netlify.zip`. Ouvre `config.js` avec un éditeur de texte et colle les deux valeurs :
   ```js
   window.CRM_CONFIG = {
     supabaseUrl: 'https://abcd1234.supabase.co',
     supabaseAnonKey: 'eyJ…',
   };
   ```
3. Va sur [app.netlify.com](https://app.netlify.com) → **Add new site** → **Deploy manually**. Glisse le **dossier** décompressé (celui qui contient `index.html`, `config.js` et `_redirects`).
4. Netlify te donne une adresse du style `https://random-name-123.netlify.app`. Tu peux la renommer dans **Site configuration → Change site name** (ex. `horizon-crm.netlify.app`).
5. Retour dans Supabase : **Authentication → URL Configuration** :
   - **Site URL** : `https://horizon-crm.netlify.app/equipe`
   - **Redirect URLs** : ajoute `https://horizon-crm.netlify.app/**`

C'est en ligne :
- équipe : `https://horizon-crm.netlify.app/equipe`
- clients : `https://horizon-crm.netlify.app/client`

Pour mettre à jour le site plus tard : Netlify → **Deploys** → glisse le nouveau dossier (garde ton `config.js` rempli).

## Étape 6 bis — Variante GitHub (mises à jour automatiques)

Le code contient déjà `netlify.toml` (commande `npm run build`, dossier `dist`, redirections `/equipe` et `/client`) et `config.js` rempli.

1. Sur [github.com](https://github.com) → **New repository** → nom `horizon-crm`, **Private** → **Create repository**.
2. Sur la page du dépôt vide : **uploading an existing file**. Décompresse `horizon-crm-github.zip` et glisse **le contenu** du dossier `horizon-crm` (pas le dossier lui-même) → **Commit changes**.
3. Netlify → **Add new site → Import an existing project → GitHub** → autorise Netlify → choisis `horizon-crm`.
4. Netlify lit `netlify.toml` tout seul : ne change rien, clique **Deploy**. 1 à 2 minutes.
5. Fais ensuite le point 5 de l'étape 6 (URL dans Supabase).

Chaque modification envoyée sur GitHub remet le site à jour automatiquement.

## Étape 7 — Plus tard : ton nom de domaine (15 min + propagation)

Le plus simple : un **sous-domaine** dédié au CRM, par exemple `crm.horizon.ma`. Le site web de l'agence reste sur `horizon.ma`. Les liens deviennent alors :
- `https://crm.horizon.ma/equipe`
- `https://crm.horizon.ma/client`

1. Netlify → ton site CRM → **Domain management** → **Add a domain** → tape `crm.horizon.ma` → **Verify** → **Add domain**.
2. Chez ton registraire (là où tu as acheté le domaine), zone DNS, ajoute :
   - Type **CNAME**, nom `crm`, valeur `horizon-crm.netlify.app`.
   - (Si le domaine entier est géré par Netlify DNS, Netlify crée l'enregistrement tout seul.)
3. Attends quelques minutes à quelques heures. Netlify active le **HTTPS** automatiquement (certificat gratuit).
4. Dans Supabase → **Authentication → URL Configuration** :
   - Site URL : `https://crm.horizon.ma/equipe`
   - Redirect URLs : ajoute `https://crm.horizon.ma/**`.

Les liens copiés depuis le CRM utilisent automatiquement la bonne adresse.

> Avoir le CRM dans un dossier du site web (`horizon.ma/crm/equipe`) est possible, mais demande un réglage de redirection entre les deux sites Netlify. Le sous-domaine évite ça.

---

## Au quotidien : ajouter un client et lui donner accès

1. **Clients → Nouveau client** : nom (ex. Fidelis), contact, lien du dossier Drive.
2. Ouvre la fiche du client → **Créer un accès** :
   - Nom affiché : `Fidelis` ;
   - Identifiant : proposé tout seul (`fidelis`) ;
   - Mot de passe : généré, ou tape le tien (8 caractères minimum) ;
   - **Créer le compte**.
3. Clique **Copier le message** et envoie-le (WhatsApp, email…). Il contient le lien `/client`, l'identifiant et le mot de passe.
4. Le client va sur `…/client`, tape son identifiant et son mot de passe : il voit son portail.

Pour l'équipe, pareil dans **Réglages → Équipe et accès → Créer un compte**, avec le rôle « Équipe ». On peut aussi utiliser un vrai email comme identifiant.

Sur chaque compte :
- **Mot de passe** : en génère un nouveau (si quelqu'un l'oublie).
- **Interrupteur Actif** : coupe l'accès sans rien supprimer.
- **Corbeille** : supprime le compte. Les tâches et commentaires restent.

## Fichiers et aperçus (pas de stockage)

Les fichiers restent sur **Google Drive**. Le CRM garde seulement les liens. L'icône 👁 ouvre l'aperçu (PDF, images, Docs, Sheets, Slides, dossiers) directement dans le CRM.

Pour que le client voie un fichier, partage-le sur Drive en « Toute personne disposant du lien ». Ou partage-le avec son Gmail.

## Importer tes anciennes données

**Réglages → Données → Importer** : reprend l'ancien CRM DMC et ton app perso. Tu tapes toi-même le mot de passe de l'ancienne app ; il n'est pas enregistré.

## Options

- `google: true` dans `config.js` affiche « Continuer avec Google ». Il faut alors configurer le fournisseur Google dans Supabase. Ce n'est pas nécessaire.
- Sans `config.js` rempli, le site tourne en **mode démonstration** (données d'exemple dans le navigateur).

## Pour un développeur

```bash
npm install
npm run dev        # http://localhost:5173/equipe
npm run build      # dossier dist/ à déposer sur Netlify
```
