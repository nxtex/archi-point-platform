# ArchiPoint. by Archimed

ArchiPoint. est une application SaaS de gestion des présences, employés, chantiers, projets et opérations RH pour un bureau d'études.

## Firebase

Le backend client utilise Firebase Authentication (e-mail/mot de passe) et Cloud Firestore. La configuration Web Firebase est fournie uniquement par des variables `VITE_FIREBASE_*`.

### 1. Créer le projet Firebase

1. Ouvrez la console Firebase et créez un projet.
2. Ajoutez une application Web.
3. Activez **Authentication → Sign-in method → Email/Password**.
4. Créez une base **Cloud Firestore**.
5. Copiez la configuration de l'application Web dans votre environnement local.

### 2. Variables d'environnement

Copiez `.env.example` vers `.env.local` et renseignez :

```text
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Ces valeurs sont des paramètres de configuration du SDK Web et ne remplacent jamais les credentials Firebase Admin. **Ne commitez jamais une clé privée, un fichier de service account ou une variable `FIREBASE_ADMIN_*` dans le client.**

### 3. Modèle Firestore

Les collections prévues sont :

- `users`
- `organizations`
- `employees`
- `projects`
- `tasks`
- `attendances`
- `leaveRequests`
- `documents`
- `invitations`
- `auditLogs`

Les documents métier doivent porter `organizationId`. Les profils `users/{uid}` portent le rôle (`admin`, `manager`, `employee`) et l'organisation de l'utilisateur. Les timestamps sont écrits avec `serverTimestamp()` lorsque le backend les crée.

### 4. Règles Firestore

Le fichier `firestore.rules` applique le cloisonnement par `organizationId`, utilise l'UID Firebase comme identité principale et limite les écritures sensibles aux rôles autorisés.

Avec Firebase CLI :

```sh
firebase login
firebase use <firebase-project-id>
firebase deploy --only firestore:rules
```

Le client ne doit pas contourner ces règles : les contrôles UI sont uniquement une couche UX ; Firestore reste l'autorité de sécurité.

### 5. Authentification et invitations

`src/lib/auth.tsx` expose `useAuth()` avec la session Firebase, son état de chargement, la connexion et la déconnexion. La session est restaurée par Firebase au rechargement via `onAuthStateChanged`.

Les invitations créent un utilisateur Firebase avec `createUserWithEmailAndPassword`, puis créent son profil Firestore. **Aucun mot de passe n'est enregistré dans Firestore.** Le statut local de l'invitation empêche de réutiliser un lien consommé ou expiré.

Pour une création d'utilisateur par un administrateur sans interaction du nouvel utilisateur, le SDK client n'est pas adapté : utilisez une API serveur ou une Cloud Function avec **Firebase Admin SDK**. Les credentials Admin doivent rester exclusivement côté serveur.

### 6. Développement

```sh
bun install
bun run dev
bun run build
```

Les données de démonstration restent disponibles afin que les écrans puissent être développés sans configuration Firebase. Les services Firebase sont centralisés dans `src/lib/firebase-services.ts` et `src/lib/firebase.ts` ; les composants React ne doivent pas initialiser Firebase directement.
