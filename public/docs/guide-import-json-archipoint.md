# Guide pratique — Import JSON avec l’IA de ton choix et ArchiPoint

**ArchiPoint · by Archimed**

Ce guide explique comment transformer une idée en chantiers, projets et tâches structurés, puis préparer un import JSON.

## Le principe

Tu n'as pas besoin de connaître le JSON. Décris ton besoin en langage naturel à l’IA de ton choix. L’assistant t’aide à organiser les informations, pose les questions indispensables et affiche une prévisualisation avant de produire le JSON.

## Les 5 étapes

1. **Copie le prompt maître.** Dans le Centre d'aide ArchiPoint, clique sur « Copier le prompt maître ».
2. **Ouvre une nouvelle conversation avec l’IA.** Colle et envoie le prompt une seule fois.
3. **Décris tes idées librement.** Par exemple : « Je veux un chantier à Oran, dirigé par Samir, et trois tâches pour préparer les plans, les achats et le démarrage. »
4. **Relis la prévisualisation.** Vérifie les noms, responsables, dates, priorités et liens entre projets et tâches. Demande des corrections si nécessaire.
5. **Valide et copie le JSON.** Colle le bloc JSON complet dans ArchiPoint. Vérifie chaque élément affiché, puis clique sur « Ajouter ». L'importateur actuel traite les éléments un par un.

## Exemple de demande

> Prépare un chantier à Oran, dirigé par Samir. Je veux organiser les travaux en plusieurs tâches : vérifier les plans, préparer les achats et planifier le démarrage. Aide-moi à structurer tout ça et montre-moi ce que tu proposes avant de créer le JSON.

L’IA doit d'abord présenter ce qu'il a compris, proposer une organisation, signaler les informations manquantes et demander validation. Il ne doit pas inventer des dates, des budgets, des personnes ou des identifiants.

## Qu'est-ce qu'une prévisualisation ?

Avant de générer le JSON, l’IA doit présenter :
- un résumé de la demande ;
- un tableau des éléments à ajouter ;
- l'organisation hiérarchique des chantiers, projets et tâches ;
- les champs inconnus ou à confirmer ;
- les propositions qu'il suggère et qui ne sont pas encore des décisions confirmées.

Tu peux ensuite demander : « Change cette priorité », « Supprime cette tâche », « Ajoute une étape » ou « Sépare ce projet en deux phases ». L’IA doit mettre à jour l'aperçu avant de finaliser.

## Informations obligatoires

### Chantier
Le nom du chantier est obligatoire. La ville, le pays, le responsable, l'équipe, la progression et les dates peuvent être ajoutés s'ils sont connus.

### Projet
Les champs suivants doivent être renseignés : nom, localisation, maître d'ouvrage et chef de projet.

### Tâche
Le titre de la tâche est obligatoire. Le statut, la priorité, le responsable, le projet associé et l'échéance peuvent être ajoutés si les informations sont connues.

Ne donne pas à l’IA de faux identifiants techniques. S'il manque un identifiant nécessaire pour lier une tâche à un projet ou à un collaborateur, demande de l'aide ou laisse le lien non renseigné.

## Types reconnus et disponibilité

Le format JSON reconnaît les types suivants :
- `chantier`
- `projet`
- `tache`
- `employe`
- `presence`
- `conge`
- `evenement`

**L'import effectif par le flux JSON actuel est disponible pour les chantiers, projets et tâches uniquement.** Les employés, présences, congés et événements peuvent être préparés, mais ne sont pas encore activés dans cet importateur.

## Exemple de format pour plusieurs éléments

```json
{
  "type": "archipoint_import",
  "version": "1.0",
  "items": [
    {
      "type": "chantier",
      "data": {
        "name": "Résidence El Bahia",
        "city": "Oran",
        "country": "Algérie",
        "manager": "Samir",
        "progress": 0,
        "status": "study",
        "priority": "normale"
      }
    },
    {
      "type": "tache",
      "data": {
        "title": "Vérifier les plans",
        "column": "todo",
        "priority": "normale",
        "progress": 0,
        "tags": []
      }
    }
  ]
}
```

Cet exemple illustre la structure générale. Adapte les éléments aux informations réellement confirmées. N'inclus pas de relations techniques entre éléments si tu ne connais pas les identifiants correspondants.

## Valeurs autorisées utiles

- Statut chantier : `study`, `active`, `paused`, `delivered`.
- Statut projet : `cadrage`, `conception`, `exécution`, `livré`.
- Statut de tâche : `todo`, `doing`, `review`, `done`.
- Priorité : `basse`, `normale`, `haute`, `critique`.
- Dates : `YYYY-MM-DD`.
- Progression : nombre de 0 à 100.

## Conseils avant de coller le JSON

- Vérifie que le nom de chaque élément est correct.
- Vérifie les responsables et les dates.
- Vérifie que chaque tâche est associée au bon projet si cette relation est connue.
- N'importe que les éléments que tu souhaites réellement créer.
- Si un message d'erreur apparaît, lis-le et corrige les données avant de recommencer.
- Un JSON généré par l’IA n'est pas encore enregistré : l'enregistrement n'a lieu qu'après l'action d'ajout dans ArchiPoint.

## Imprimer ou enregistrer en PDF

Ouvre le Centre d'aide ArchiPoint et utilise le bouton **« Imprimer / Enregistrer en PDF »**. Dans la fenêtre d'impression du navigateur, choisis « Enregistrer au format PDF ».

---

*Documentation interne ArchiPoint — by Archimed.*
