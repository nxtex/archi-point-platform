# ArchiPoint JSON — contrat d'import v1.0

ArchiPoint accepte deux formes de contenu pour le futur système de collage global.

## 1. Un seul élément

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
    "progress": 25,
    "startedAt": "2026-10-15",
    "deliveryAt": "2027-06-30"
  }
}
```

## 2. Plusieurs éléments

L'ordre du tableau `items` est conservé. Le futur parcours d'import traitera les éléments dans cet ordre.

```json
{
  "type": "archipoint_import",
  "version": "1.0",
  "items": [
    { "type": "chantier", "data": { "name": "Construction siège Alger", "city": "Alger", "country": "Algérie", "status": "active", "priority": "haute" } },
    { "type": "projet", "data": { "name": "Études techniques", "client": "Archimed", "status": "conception", "priority": "normale" } },
    { "type": "tache", "data": { "title": "Valider les plans", "column": "todo", "priority": "haute", "progress": 0 } }
  ]
}
```

## Types autorisés v1.0

- `chantier`
- `projet`
- `tache`
- `employe`
- `presence`
- `conge`
- `evenement`

Les données sont ensuite converties vers les modèles métier existants d'ArchiPoint.

## Règles du contrat

1. `type` est obligatoire.
2. `data` est obligatoire pour un élément simple.
3. Un lot doit avoir `type: "archipoint_import"`, `version: "1.0"` et `items`.
4. Chaque entrée de `items` doit avoir son propre `type` et `data`.
5. Les champs inconnus ne doivent pas être écrits directement dans Firestore.
6. Les identifiants et relations seront résolus par le futur importeur.
7. Le JSON est une donnée d'import, pas une commande Firestore.
8. Le futur importeur devra valider chaque entrée avant création.
9. L'ordre des entrées doit être conservé pour permettre le parcours étape par étape.
10. Paie et Documents ne font pas partie du contrat v1.0.

## Parcours prévu

Ctrl+V n'importe où → détection → parsing → validation → file d'import → écran métier adapté → bouton Ajouter → entrée suivante → progression globale.

Exemple avec 5 chantiers : `1 / 5 importés` → `2 / 5` → `3 / 5` → `4 / 5` → `5 / 5`.

Exemple mixte : `1 / 3` Chantier → `2 / 3` Projet → `3 / 3` Tâche.

Le contrat ne déclenche encore aucune création automatique : cette étape sera réalisée lors de l'implémentation de l'import global.