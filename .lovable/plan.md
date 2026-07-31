# ArchiPoint — Mise à niveau complète selon le dossier commercial

Objectif : que l'application couvre réellement chaque fonctionnalité annoncée dans le dossier commercial, plus les trois modules optionnels retenus (paie simplifiée, gestion documentaire, PWA installable). Aucune page marketing n'est ajoutée.

## Ce qui existe déjà (vérifié)
- 15 routes en place : dashboard, employés (liste + fiche), présences, imports, tâches, projets, chantiers, calendrier, géo-pointeuse, rapports, notifications, audit, paramètres, login.
- Session locale avec rôles et permissions, thème clair/sombre, journal des modifications unifié, exports Excel/PDF sur les rapports, import CSV/XLSX avec détection automatique des colonnes.

## Écarts à combler

### 1. Authentification et rôles
- Écran de réinitialisation de mot de passe (`/mot-de-passe`) : demande par e-mail, confirmation, retour au login.
- Ajout d'un rôle « Consultation » (lecture seule) aux côtés des rôles métier existants.
- Application réelle des permissions : masquage ou désactivation des boutons de création, d'édition et d'export selon le rôle actif, sur toutes les pages.

### 2. Import réellement opérationnel
- Bouton « Confirmer l'import » qui écrit les pointages dans la couche de persistance locale (aujourd'hui l'import ne fait qu'une prévisualisation).
- Création automatique des collaborateurs absents du référentiel, avec récapitulatif « X créés / Y fusionnés / Z doublons ignorés ».
- Fusion sans doublons (clé collaborateur + date) et trace dans le journal des modifications.

### 3. Règles métier de calcul des heures
- Les paramètres (heure d'arrivée, heure de départ, tolérance de retard, durée de pause, contrôle GPS) deviennent persistants et partagés par toute l'application.
- Moteur de calcul appliqué aux pointages : entrée avant l'heure et sortie après l'heure ramenées aux bornes officielles, déduction automatique de la pause, retard au-delà de la tolérance, anomalies (oubli d'entrée ou de sortie).
- Recalcul immédiat des heures, statuts et indicateurs dès qu'un pointage ou un paramètre change.

### 4. Présences justifiées et gestion RH
- Édition d'une ligne de pointage : statut, heures d'entrée et de sortie, justification, commentaire administratif.
- Justification par journée entière pour un collaborateur.
- Historique des modifications visible sur la page présences et sur la fiche employé.

### 5. Recherche et filtres avancés
- Passage de la page présences à la barre de filtres partagée : recherche multi-mots tolérante aux accents, filtres jour / mois / année, statut, chantier, pôle, seuil de volume horaire, retards uniquement, justifiés uniquement.
- Ajout des mêmes filtres de période sur les rapports.

### 6. Tableaux de bord
- Ajout des vues d'évolution mensuelle et annuelle en complément du journalier et de l'hebdomadaire (sélecteur de granularité).
- Bloc « Top collaborateurs » (assiduité, heures) et bloc activité récente relié au journal.

### 7. Géo-pointeuse
- Ajout des actions « Pause » et « Reprise » en plus d'arrivée et départ.
- Historique enrichi : type d'action, position, précision, chantier, validité de la zone.

### 8. Rapports et exports
- Ajout de l'export CSV partout où Excel et PDF existent, plus export direct depuis les présences et la fiche employé.
- Rapports individuels, par pôle, par chantier et annuels sélectionnables avant export.

### 9. Module paie simplifié (nouvelle page `/paie`)
- Calcul par collaborateur : heures normales, heures supplémentaires, retards, absences, congés, primes saisissables, net indicatif.
- Paramètres de taux dans les réglages ; export Excel et CSV de la préparation de paie.

### 10. Gestion documentaire (nouvelle page `/documents`)
- Bibliothèque de justificatifs et pièces liées à un collaborateur, un projet ou un chantier (fichiers conservés dans le navigateur pour la démo).
- Filtres par type, entité et période, aperçu, téléchargement, suppression, traçabilité dans le journal.

### 11. PWA installable
- Manifest, icônes et balises d'en-tête pour installation sur mobile et tablette (usage terrain de la géo-pointeuse). Pas de mode hors ligne.

## Détails techniques
- Extension de `src/data/types.ts` : `PayrollLine`, `DocumentEntry`, statuts de pointage enrichis, types d'actions de pointage.
- Extension de `src/data/store.ts` : overrides et suppressions pour pointages et documents, paramètres globaux, nouveaux scopes de journal (`presence`, `document`, `paie`, `import`).
- Nouveau `src/data/rules.ts` : moteur horaires / pause / retard, utilisé par les hooks présences, dashboard, rapports et paie.
- Nouveau `src/lib/settings.tsx` : contexte des paramètres persistés, consommé par les règles et la géo-pointeuse.
- Nouveaux hooks dans `src/data/hooks.ts` : `useSaveAttendance`, `useImportAttendance`, `usePayroll`, `useDocuments`, `useSaveDocument`, `useDeleteDocument`.
- Nouveaux formulaires : `AttendanceDialog`, `DocumentDialog`, dans le style des dialogues existants.
- Nouvelles routes : `mot-de-passe.tsx`, `paie.tsx`, `documents.tsx`, chacune avec son propre `head()` (titre, description, og, canonical) ; navigation mise à jour dans `AppShell` et dans la palette de commandes.
- PWA : `public/manifest.webmanifest`, icônes et balises dans `__root.tsx`, sans service worker.
- Design : tokens et composants existants uniquement (bordeaux et blanc cassé, `Panel`, `PageHeader`, `KpiCard`, `FilterBar`, `ChangeTimeline`), aucune couleur codée en dur.
- Vérification finale par captures Playwright de chaque page nouvelle ou modifiée, en clair et en sombre.