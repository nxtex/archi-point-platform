# ArchiPoint. by Archimed — plateforme SaaS premium

Front complet, 15 pages, données de démo réalistes, structure prête à brancher un backend.

## Identité visuelle

Palette stricte, en tokens sémantiques (mode clair + sombre) :

- Rouge vin principal `#6B1E2D` (primary), secondaire `#8A2C3B` (accent / hover)
- Blanc cassé `#F8F5F0` (fond clair), blanc `#FFFFFF` (cartes)
- Noir profond `#171717` (fond sombre / texte), gris clair `#E9E6E2` (bordures, surfaces)

Direction : minimalisme architectural — grandes typographies, beaucoup d'air, coins légèrement arrondis, ombres très discrètes, filets fins. Typographie : titres display élégants + corps de texte neutre très lisible (chargés via `<link>` dans la route racine). Micro-interactions sobres, transitions courtes, aucune animation gratuite.

## Structure et navigation

Shell d'application : sidebar premium repliable (groupes : Pilotage, Ressources humaines, Terrain, Production, Système), top bar avec recherche globale (⌘K), sélecteur de rôle, bascule clair/sombre, cloche de notifications, menu profil. Breadcrumbs, responsive desktop / tablette / mobile (sidebar en drawer).

Routes :

```text
/login              Connexion + reset mot de passe, hero architectural
/                   Dashboard (KPIs, graphiques, dernières présences, alertes RH, top employés)
/employes           Liste, filtres, recherche, photos, statut, ajout/édition
/employes/$id       Fiche complète, graphiques individuels, calendrier, comparaison entreprise
/imports            Drag & drop CSV/XLS/XLSX, détection auto des colonnes, prévisualisation, rapport
/presences          Tableau global, statuts par jour, commentaires, filtres avancés
/chantiers          Cartes visuelles, statut, responsable, équipe, avancement, priorité
/pointeuse          Géo-pointeuse mobile : carte Leaflet, rayon autorisé, arrivée/départ, historique
/projets            Budget, statut, priorité, responsable, tâches liées, progression
/taches             Kanban 4 colonnes avec glisser-déposer
/calendrier         Vues mois / semaine / jour, pointages, congés, échéances
/rapports           RH, individuels, équipe, mensuels, annuels + exports PDF/Excel/CSV
/notifications      Centre de notifications groupé par type et sévérité
/parametres         Horaires, pauses, jours fériés, branding, rôles/permissions, backend
/audit              Journal d'actions : utilisateur, date/heure, ancienne → nouvelle valeur
```

## Bibliothèque de composants partagés

KPI cards, cartes premium, tableaux élégants (tri, pagination, filtres), badges de statut, graphiques Recharts thématisés, skeletons de chargement sur chaque page, états vides soignés, toasts succès/erreur, modales de confirmation, palette de commandes, avatars, tags de priorité, barres de progression.

## Données de démo

Un module de données centralisé (employés, chantiers, projets, tâches, pointages, alertes, notifications, audit) exposé via des hooks avec latence simulée + états de chargement — chaque hook est remplaçable un à un par un vrai appel backend, sans toucher aux composants.

## Détails techniques

- TanStack Start, une route par page sous `src/routes/`, chaque page avec son propre `head()` (titre, description, og).
- Tokens dans `src/styles.css` (`@theme inline` + `:root` / `.dark`), thème persisté en localStorage lu après hydratation.
- Leaflet + react-leaflet chargés uniquement côté client (import dynamique derrière `ClientOnly`) pour la géo-pointeuse.
- Parsing des imports : `papaparse` (CSV) et `xlsx` (Excel), entièrement navigateur.
- Kanban : glisser-déposer avec `@dnd-kit`.
- Exports : PDF via `jspdf`, Excel/CSV générés côté client.
- Visuels architecturaux issus d'Unsplash, plus un monogramme ArchiPoint généré.

## Points à confirmer plus tard

- Le logo `archimed.png` sera intégré dès que vous l'uploadez ; d'ici là un emplacement de marque neutre est prévu (aucun logo générique imposé).
- Firebase n'est pas supporté nativement sur cette stack. La page Paramètres inclura une section "Connexion backend" et les hooks de données sont isolés pour permettre le branchement ultérieur.
