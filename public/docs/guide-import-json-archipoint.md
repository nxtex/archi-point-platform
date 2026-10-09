# Guide pratique — Import JSON et pilotage d’émission Excel dans ArchiPoint

**ArchiPoint · by Archimed**

Ce guide explique comment préparer un import JSON avec une IA et comment transférer un tableau Excel de pilotage d’émission vers ArchiPoint via ChatGPT.

## Le principe

Tu n'as pas besoin de connaître le JSON. Pour les chantiers, projets et tâches, décris ton besoin en langage naturel à l’IA. Pour le pilotage d’émission, colle d’abord le tableau Excel dans ChatGPT : l’IA analyse les colonnes et produit un JSON dédié, que tu colles ensuite dans ArchiPoint. Le tableau Excel ne se colle pas directement dans la zone JSON d’ArchiPoint.

## Les 5 étapes

1. **Copie le prompt maître.** Dans le Centre d'aide ArchiPoint, clique sur « Copier le prompt maître ».
2. **Ouvre une nouvelle conversation avec l’IA.** Colle et envoie le prompt une seule fois.
3. **Décris tes idées librement.** Par exemple : « Je veux un chantier à Oran, dirigé par Samir, et trois tâches pour préparer les plans, les achats et le démarrage. »
4. **Relis la prévisualisation.** Vérifie les noms, responsables, dates, priorités et liens entre projets et tâches. Demande des corrections si nécessaire.
5. **Valide et copie le JSON.** Colle le bloc JSON complet dans ArchiPoint. Vérifie chaque élément affiché, puis clique sur « Ajouter ». L'importateur actuel traite les éléments un par un.

## Importer un pilotage d’émission via ChatGPT

Le parcours attendu est : **Excel → ChatGPT → JSON → ArchiPoint**. Tu colles le tableau Excel dans ChatGPT, pas dans ArchiPoint. ChatGPT analyse le tableau et génère le JSON au format reconnu par l’importateur.

1. Ouvre ton fichier Excel et sélectionne le tableau complet, avec la ligne d’en-tête.
2. Copie les cellules et colle-les dans une conversation ChatGPT. Tu peux commencer par écrire : « Analyse ce tableau Excel pour le pilotage d’émission ArchiPoint. Identifie les colonnes et prépare le JSON attendu. »
3. Vérifie avec ChatGPT la correspondance des colonnes, les taux, les dates, les doublons et les valeurs manquantes. Corrige les éventuelles ambiguïtés avant de lui demander le JSON final.
4. Copie le JSON final généré par ChatGPT.
5. Dans ArchiPoint, clique dans l’application puis fais **Ctrl+V** (Windows/Linux) ou **Cmd+V** (Mac), peu importe la page ouverte. Le panneau d’import global s’ouvre automatiquement à partir du JSON copié.
6. Le panneau global affiche une fiche à la fois. Vérifie les données puis clique sur **Ajouter pilotage d’émission** pour chaque élément. Le système te fait avancer dans le lot, comme pour les imports de chantiers, projets et tâches.
7. Vérifie la prévisualisation : code, nom du projet, mission, lot, taux global, prochaine émission et responsable.
8. Clique sur **Confirmer l’intégration** uniquement lorsque les données sont correctes.

ArchiPoint recherche une fiche existante par code projet ou nom normalisé. Si aucune correspondance n’est trouvée, une nouvelle fiche projet est préparée. Rien n’est enregistré avant la confirmation.

### Format JSON attendu

Le JSON doit respecter ce format et contenir un élément par projet/mission à intégrer. Copie ensuite le bloc complet et fais Ctrl+V / Cmd+V n’importe où dans ArchiPoint : tu n’as pas besoin d’aller sur la page Imports ni de sélectionner un champ.

```json
{
  "type": "pilotage_emission_import",
  "version": "1.0",
  "items": [
    {
      "type": "pilotage_emission",
      "data": {
        "code": "PRJ-001",
        "name": "Résidence El Bahia",
        "mission": "A",
        "lot": "Structure",
        "location": "Oran",
        "owner": "Client",
        "manager": "Samir",
        "odsDate": "2026-01-15",
        "currentMission": "Études",
        "missionRate": 0.45,
        "globalRate": 0.32,
        "nextDeposit": "2026-11-15",
        "monthDone": 12,
        "nextMonth": 18,
        "observations": "Plans en cours de validation",
        "objectiveDate": "2026-12-01",
        "objectiveMission": "Dossier d'exécution",
        "status": "exécution",
        "priority": "haute"
      }
    }
  ]
}
```

### Colonnes et conversion des valeurs

- Code projet, mission, lot et nom/intitulé du projet
- Localisation, client/maître d’ouvrage et chef de projet
- ODS (ordre de service), mission en cours, taux mission et taux global
- Prochaine émission ou prochain dépôt
- Réalisé du mois, objectif du mois suivant et observations
- Date objectif, objectif de mission, taux objectifs et progression requise
- Statut, priorité, échéance, budget et dépenses lorsque ces colonnes sont présentes

Les en-têtes peuvent varier : demande à ChatGPT d’afficher la correspondance entre chaque colonne source et chaque champ JSON. Les taux `missionRate` et `globalRate` doivent être des nombres décimaux de 0 à 1 (45 % devient `0.45`). La progression `progress` est un nombre de 0 à 100. Les dates sont au format `YYYY-MM-DD`. Les champs absents ne doivent pas être inventés. Si une valeur est ambiguë, corrige-la ou confirme son interprétation dans ChatGPT avant de générer le JSON final.

**Important :** l’analyse dans ChatGPT ne modifie pas ArchiPoint. L’import n’est enregistré qu’après vérification de chaque fiche dans le panneau global et clic sur le bouton **Ajouter**. Tu peux coller les JSON de chantiers, projets, tâches ou pilotage d’émission depuis n’importe quelle page.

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
