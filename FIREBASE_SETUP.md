# Configuration Firebase - Archi Point Platform

Ce document explique comment configurer Firebase pour faire fonctionner l'application avec un vrai backend (Firestore pour les données, Firebase Authentication pour l'auth).

## Prérequis

- Un compte Google
- Node.js 18+ et Bun install és globalement
- Firebase CLI (optionnel, pour déployer règles et index)

## Étape 1 : Créer un projet Firebase

1. Rends-toi sur la [console Firebase](https://console.firebase.google.com)
2. Clique sur **"Ajouter un projet"** (ou "Create a project")
3. Donne-lui un nom (ex: `archi-point-platform`)
4. Active ou désactive Google Analytics (optionnel)
5. Clique sur **"Cré·§er le projet"**

## Étape 2 : Activer Firestore

1. Dans le menu de gauche, clique sur **"Build"** → **"Firestore Database"**
2. Clique sur **"Cré·§er une base de données"**
3. Choisis **"Commencer en mode test"** (pour le développement) ou **"Mode production"** (si tu veux déployer les règles de sécurité immédiatement)
4. Sélectionne un emplacement proche de tes utilisateurs (ex: `europe-west` pour l'Europe)
5. Clique sur **"Activer"**

## Étape 3 : Activer Authentication

1. Dans le menu de gauche, clique sur **"Build"** → **"Authentication"**
2. Clique sur **"Commencer"** (ou "Get started")
3. Dans l'onglet **"Sign-in method"**, clique sur **"Email/Password"**
4. Active **"Email/Password"** (premier toggle)
5. Optionnel : active **"Email link (passwordless sign-in)"** si tu veux permettre la connexion sans mot de passe
6. Clique sur **"Enregistrer"**

## Étape 4 : R écuper les clés de configuration

1. Dans le menu de gauche, clique sur l'engrenage ⚙️ à côté de **"Apercu du projet"** (en haut)
2. Sélectionne **"Paramè·¶tres du projet"** (ou "Project settings")
3. Descends jusqu'à·¶ la section **"Vos applications"**
4. Clique sur l'icô·¶·ne **Web** (</>)
5. Donne un nom à ton app (ex: `archi-point-web`)
6. Coche **"Configurer Firebase Hosting"** (optionnel)
7. Clique sur **"Enregistrer"**
8. Tu verras un objet `const firebaseConfig = { ... }` avec 6 clés :
   - `apiKey`
   - `authDomain`
   - `projectId`
   - `storageBucket`
   - `messagingSenderId`
   - `appId`

## Étape 5 : Configurer les variables d'environnement

1. Copie le fichier `.env.example` à la racine du projet en `.env` :
   ```bash
   cp .env.example .env
   ```

2. Ouvre `.env` et remplis avec les valeurs de ta config Firebase :
   ```env
   VITE_FIREBASE_API_KEY=AIzaSy... (ta apiKey)
   VITE_FIREBASE_AUTH_DOMAIN=ton-projet.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=ton-projet-id
   VITE_FIREBASE_STORAGE_BUCKET=ton-projet.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
   VITE_FIREBASE_APP_ID=1:123456789:web:abc123def456
   ```

3. **Important** : ne commite jamais `.env` dans Git (il est déjà dans `.gitignore`). Partage les valeurs via un gestionnaire de mots de passe ou un outil sécurisé.

## Étape 6 : Installer les dépendances

```bash
bun install
```

Cela installera le SDK Firebase (`firebase` npm package) qui est déjà listé·¶ dans `package.json`.

## Étape 7 : Déployer les règles de sécurité Firestore

Les règles de sécurité (fichier `firestore.rules`) définissent qui peut lire/é·¶crire dans chaque collection selon son rôle (admin, manager, employee).

### Option A : Via Firebase CLI (recommandé·¶)

1. Installe Firebase CLI globalement :
   ```bash
   npm install -g firebase-tools
   # ou avec bun
   bun add -g firebase-tools
   ```

2. Connecte-toi à ton compte Google :
   ```bash
   firebase login
   ```

3. Initialise le projet dans ton dossier (si ce n'est pas déjà fait) :
   ```bash
   firebase init
   ```
   - Sélectionne **"Firestore"**
   - Choisis **"Use existing project"** et sélectionne ton projet
   - Le fichier `firestore.rules` est déjà présent, donc choisis **"No"** à "Overwrite firestore.rules"

4. Déploie les règles :
   ```bash
   firebase deploy --only firestore:rules
   ```

### Option B : Via la console Firebase

1. Ouvre la console Firebase → **"Firestore Database"**
2. Clique sur l'onglet **"Rè·¶gles"** (Rules)
3. Copie-colle le contenu de `firestore.rules`
4. Clique sur **"Publier"**

## Étape 8 : Déployer les index Firestore

Les index composites (fichier `firestore.indexes.json`) sont nécessaires pour certaines requê·¶tes (ex: trier les employés par nom, les présences par utilisateur+date).

### Via Firebase CLI

```bash
firebase deploy --only firestore:indexes
```

### Via la console

1. Console Firebase → **"Firestore Database"** → onglet **"Index"**
2. Clique sur **"Ajouter un index"** et recré·§e chaque index défini dans `firestore.indexes.json`

## Étape 9 : Vérifier que tout fonctionne

1. Lance le serveur de développement :
   ```bash
   bun run dev
   ```

2. Ouvre l'app dans ton navigateur (g éné·¶ralement `http://localhost:5173`)

3. Si les variables Firebase sont correctes, tu ne devrais pas voir d'erreur dans la console du navigateur. Si elles sont manquantes, tu verras un warning `[Firebase] Variables manquantes dans .env` mais l'app ne crashera pas.

4. Pour tester l'authentification, rends-toi sur la page `/login` et essaie de te connecter avec un compte que tu auras créé dans la console Firebase → Authentication → Users.

## Commandes utiles

```bash
# Développer en local
bun run dev

# Construire pour la production
bun run build

# Déployer les règles Firestore
firebase deploy --only firestore:rules

# Déployer les index Firestore
firebase deploy --only firestore:indexes

# Déployer tout (rè·¶gles + index + hosting si configuré·¶)
firebase deploy
```

## Structure des collections Firestore

Voici les collections cré ées automatiquement par l'application :

| Collection | Description | Champs principaux |
|------------|-------------|-------------------|
| `users` | Profils utilisateurs (li és à Firebase Auth) | `email`, `role`, `displayName`, `createdAt` |
| `employees` | Fiches employés | `firstName`, `lastName`, `email`, `role`, `position`, `active` |
| `projects` | Projets/chantiers | `name`, `status`, `location`, `managerId`, `teamIds` |
| `tasks` | Tâ·¶ches associ ées aux projets | `projectId`, `title`, `status`, `assignedTo`, `priority` |
| `presences` | Pointages géolocalis és | `userId`, `projectId`, `timestamp`, `type`, `location` |
| `conges` | Demandes de cong és | `userId`, `type`, `startDate`, `endDate`, `status` |
| `paie` | Bulletins de salaire | `userId`, `month`, `year`, `baseSalary`, `netSalary`, `status` |
| `documents` | Documents upload és | `title`, `type`, `url`, `uploadedBy`, `relatedTo` |
| `notifications` | Notifications utilisateurs | `userId`, `title`, `message`, `type`, `read` |
| `audit` | Logs d'activité·¶s (immuables) | `userId`, `action`, `resource`, `timestamp` |

## Règles de sécurité (rô·¶·les)

Les règles de sécurité Firestore (`firestore.rules`) appliquent les permissions suivantes :

- **admin** : accès complet à toutes les collections
- **manager** : peut créer/modifier employés, projets, tâches, cong és (validation), paie, documents
- **employee** : peut lire la plupart des données, créer ses propres pointages et demandes de cong és, voir sa propre paie

Ces rôles sont stock és dans le document `/users/{userId}` avec le champ `role`.

## Prochaines étapes

Une fois Firebase configuré·¶ et l'authentification fonctionnelle, tu pourras :

1. Créer ton premier utilisateur admin manuellement dans la console Firebase → Authentication
2. Lui assigner le rôle `admin` dans Firestore (collection `users`)
3. Utiliser l'application normalement pour créer employés, projets, etc.

## Support

Si tu rencontres des erreurs :

- Vérifie que les 6 variables d'environnement sont bien renseign ées dans `.env`
- Vérifie que Firestore et Authentication sont activ és dans la console Firebase
- Consulte les logs dans la console du navigateur (F12) et dans la console Firebase → Functions/Hosting logs
- Les règles de sécurité peuvent bloquer des écritures : teste en mode test d'abord, puis déploie les règles de production une fois que tout fonctionne
