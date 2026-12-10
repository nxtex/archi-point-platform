# Guide pratique — Import JSON avec l’IA de ton choix et ArchiPoint

**ArchiPoint · by Archimed**



ArchiPoint détecte un bloc JSON collé n'importe où dans l'application lorsque sa racine contient un type ArchiPoint reconnu. Le collage ouvre une file de validation : chaque fiche est vérifiée puis enregistrée avec les fonctions métier existantes. Rien n'est enregistré avant le clic sur **Ajouter**.

## Format d'un élément

```json
{
  "type": "chantier",
  "version": "1.0",
  "data": {
    "name": "Construction siège Alger",
    "city": "Alger",
    "country": "Algérie",
    "status": "active",
    "priority": "haute",
    "progress": 25
  }
}
```

## Format d'un lot

La file conserve l'ordre des entrées. Un lot peut mélanger les types.

```json
{
  "type": "archipoint_import",
  "version": "1.0",
  "items": [
    { "type": "chantier", "data": { "name": "Construction siège Alger", "city": "Alger", "country": "Algérie" } },
    { "type": "projet", "data": { "name": "Études techniques", "location": "Alger", "owner": "Archimed", "manager": "Chef de projet" } },
    { "type": "mission", "data": { "name": "Études d'exécution", "mission": "A", "currentMission": "Études d'exécution", "missionRate": 0 } },
    { "type": "tache", "data": { "title": "Valider les plans", "column": "todo", "priority": "haute", "progress": 0 } }
  ]
}
```

## Types pris en charge

| Type JSON | Enregistrement ArchiPoint | Champs obligatoires |
|---|---|---|
| `chantier` | Chantier | `name` |
| `projet` | Projet | `name`, `location`, `owner`, `manager` |
| `mission` | Projet avec champs de mission/phase | `name`, `location`, `owner`, `manager` |
| `tache` | Tâche | `title` |
| `employe` | Employé | `firstName`, `lastName`, `email` |
| `presence` | Pointage / présence | `employeeId` ou `employeeName`, `date` |
| `conge` | Demande de congé | `employeeId` ou `employeeName`, `startDate`, `endDate` |
| `evenement` | Événement calendrier | `title`, `date` |
| `document` | Fiche documentaire et métadonnées | `name` |

### Mission

Il n'existe pas de collection métier séparée pour les missions : le type `mission` est un raccourci de saisie qui crée un enregistrement Projet et utilise ses champs `mission`, `currentMission`, `missionRate`, `objectiveMission`, `objectiveDate`, etc.

### Document

Le JSON peut créer la fiche et ses métadonnées (`name`, `category`, `linkedTo`, `mime`, `size`, `addedBy`, `addedAt`, `note`). Il ne transporte pas le contenu binaire du fichier ni ne téléverse une pièce jointe. Le fichier doit être ajouté séparément.

## Valeurs autorisées

- Chantier : statut `study`, `active`, `paused`, `delivered`.
- Projet : statut `cadrage`, `conception`, `exécution`, `livré`.
- Tâche : colonne `todo`, `doing`, `review`, `done`.
- Priorité : `basse`, `normale`, `haute`, `critique`.
- Employé : département `Technique`, `Administration`, `Conception`, `Chantier`, `BIM`, `Urbanisme` ; contrat `CDI`, `CDD`, `Freelance` ; statut `active`, `leave`, `inactive`.
- Présence : statut `present`, `absent`, `late`, `justified`.
- Congé : type `Congé annuel`, `Maladie`, `Sans solde`, `Récupération`, `Événement familial` ; statut `en attente`, `approuvé`, `refusé`, `annulé`.
- Événement : type `pointage`, `congé`, `échéance`, `réunion` ; visibilité `public`, `private`, `selected`.
- Document : catégorie `Contrat`, `Justificatif`, `Plan`, `Rapport`, `Administratif`.
- Dates au format `YYYY-MM-DD`. `progress` est un pourcentage de 0 à 100. Les taux `missionRate` et `globalRate` acceptent un ratio ou un pourcentage.

## Règles de sécurité et de qualité

1. La version doit être exactement la chaîne `"1.0"`.
2. Un élément contient `type` et `data`. Un lot contient `type: "archipoint_import"`, `version: "1.0"` et un tableau `items` non vide.
3. Pour un pointage ou un congé, l'employé peut être résolu par son identifiant exact ou par son nom complet exact déjà présent dans ArchiPoint. Les champs non reconnus sont ignorés par la normalisation ; ils ne sont pas écrits directement dans Firestore.
4. Ne demande pas à l'IA d'inventer des identifiants techniques : `id`, `employeeId`, `projectId`, `assigneeId`, `createdByUid`, `updatedBy`. Laisse-les absents sauf si tu connais les identifiants exacts.
5. N'invente jamais des budgets, coordonnées GPS, dates, heures de pointage, personnes ou pièces jointes.
6. L'import utilise les hooks d'enregistrement de l'application et conserve les validations métier, l'historique et l'invalidation des données.
7. Les éléments sont ajoutés un par un dans l'ordre du JSON. En cas d'erreur, l'import s'arrête sur l'élément concerné ; corrige-le ou annule le lot.
8. Le JSON est destiné à créer des éléments. N'inclus pas de champ `id` : un identifiant explicitement fourni peut cibler un document existant selon le comportement d'enregistrement du module.
9. Paie, calculs de paie, paramètres système, rôles et permissions ne sont pas des types d'import v1.0.

## Parcours

Copier un bloc JSON depuis une IA → coller n'importe où dans ArchiPoint → détection → aperçu de l'élément → validation **Ajouter** → élément suivant → progression du lot → confirmation de fin.

## Prompt à donner à une IA

« Convertis les informations que je vais te donner en JSON compatible avec ArchiPoint v1.0. Tu peux produire chantier, projet, mission, tâche, employé, présence, congé, événement ou document. Pose les questions nécessaires, ne fabrique aucune donnée, présente d'abord un aperçu et attends ma validation. Ensuite, génère un seul bloc `archipoint_import` avec `version: "1.0"`, des entrées `type` et `data`, et uniquement les champs connus. N'invente aucun identifiant technique. »
