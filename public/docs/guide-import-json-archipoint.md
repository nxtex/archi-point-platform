# Guide pratique — Import JSON et pilotage d’émission Excel dans ArchiPoint

**ArchiPoint · by Archimed**

Ce guide explique comment préparer un import JSON et intégrer un tableau Excel de pilotage d’émission directement dans ArchiPoint.

## Le principe

Tu n'as pas besoin de connaître le JSON. Décris ton besoin en langage naturel à l’IA de ton choix. L’assistant t’aide à organiser les informations, pose les questions indispensables et affiche une prévisualisation avant de produire le JSON.

## Les 5 étapes

1. **Copie le prompt maître.** Dans le Centre d'aide ArchiPoint, clique sur « Copier le prompt maître ».
2. **Ouvre une nouvelle conversation avec l’IA.** Colle et envoie le prompt une seule fois.
3. **Décris tes idées librement.** Par exemple : « Je veux un chantier à Oran, dirigé par Samir, et trois tâches pour préparer les plans, les achats et le démarrage. »
4. **Relis la prévisualisation.** Vérifie les noms, responsables, dates, priorités et liens entre projets et tâches. Demande des corrections si nécessaire.
5. **Valide et copie le JSON.** Colle le bloc JSON complet dans ArchiPoint. Vérifie chaque élément affiché, puis clique sur « Ajouter ». L'importateur actuel traite les éléments un par un.

## Importer un pilotage d’émission depuis Excel

Tu peux copier les cellules d’un tableau Excel et les coller directement dans **Imports → Pilotage d’émission**.

1. Ouvre le fichier Excel et sélectionne le tableau avec sa ligne d’en-tête.
2. Copie les cellules, puis ouvre ArchiPoint → Imports.
3. Colle le tableau dans la zone **Pilotage d’émission — coller depuis Excel**.
4. Clique sur **Analyser le tableau collé**.
5. Vérifie la prévisualisation, notamment les codes projet, missions, lots, taux d’avancement et prochaines émissions.
6. Clique sur **Confirmer l’intégration** uniquement après vérification.

Le système reconnaît les colonnes à partir de leurs en-têtes courants. Les colonnes séparées par tabulations (format habituel lors d’un copier-coller depuis Excel) sont prises en charge. Le code projet ou le nom du projet sert à retrouver une fiche existante ; si aucune correspondance n’est trouvée, une nouvelle fiche projet est préparée.

### Colonnes reconnues

- Code projet, mission, lot et nom/intitulé du projet
- Localisation, client/maître d’ouvrage et chef de projet
- ODS (ordre de service), mission en cours, taux mission et taux global
- Prochaine émission ou prochain dépôt
- Réalisé du mois, objectif du mois suivant et observations
- Date objectif, objectif de mission, taux objectifs et progression requise
- Statut, priorité, échéance, budget et dépenses lorsque ces colonnes sont présentes

Les intitulés peuvent varier. Vérifie toujours l’aperçu : une colonne non reconnue ou une donnée ambiguë ne doit pas être interprétée au hasard. Les taux peuvent être exprimés en pourcentage (45 %) ou sous forme décimale (0,45). Les dates doivent être contrôlées avant confirmation.

**Important :** la prévisualisation ne modifie rien. Les données sont enregistrées uniquement après avoir confirmé l’intégration. Les lignes importées deviennent des fiches projet visibles dans le pilotage des missions.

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
