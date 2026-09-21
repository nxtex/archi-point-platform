# ArchiPoint — schéma Firestore canonique

> Phase 1 — contrat de données. Ce document est la référence avant toute migration de module.
>
> Règle: Firestore est la source de vérité métier. Les données d'interface, caches React Query et stockage local ne sont pas des sources métier canoniques.

## 1. Conventions globales

- Chaque document métier multi-tenant porte `organizationId: string`.
- Les références entre entités utilisent des IDs stables, jamais des noms affichés.
- Les dates métier sont des chaînes ISO `YYYY-MM-DD` quand il s'agit d'un jour.
- Les instants sont des timestamps Firestore dans les nouvelles écritures; pendant migration, les lecteurs peuvent temporairement accepter les chaînes historiques.
- `createdAt`, `updatedAt`, `createdByUid`, `updatedBy` sont utilisés lorsque l'audit temporel/auteur est nécessaire.
- L'ID Firestore est l'identifiant primaire du document et ne doit pas être dupliqué dans un champ sauf contrat existant explicite (ex. `events.eventId`).
- Aucun module ne doit créer une seconde source de vérité dans localStorage pour une donnée métier.

## 2. Collections canoniques

| Collection | Clé | Scope | Usage |
|---|---|---|---|
| `organizations` | `orgId` | organisation | Métadonnées organisation |
| `users` | Firebase UID | organisation | Profil applicatif, rôle, rattachement collaborateur |
| `invitations` | invitation ID | organisation | Invitations de comptes |
| `employees` | employee ID | organisation | Référentiel collaborateurs |
| `sites` | site ID | organisation | Référentiel chantiers/sites |
| `projects` | project ID | organisation | Référentiel projets |
| `tasks` | task ID | organisation | Tâches |
| `events` | event ID | organisation | Événements calendrier |
| `presencePolicies` | policy ID | organisation + employee | Politique de présence |
| `attendances` | attendance ID | organisation + user/employee | Pointage / présence |
| `leaveRequests` | leave ID | organisation + user/employee | Congés/absences justifiées |
| `documents` | document ID | organisation | Métadonnées de fichiers |
| `auditLogs` | log ID | organisation | Journal immuable |
| `settings` | organisation ID | organisation | Paramètres globaux |
| `notifications` | notification ID | organisation + recipient | Notifications utilisateur |

## 3. users

Document ID = Firebase UID.

Champs canoniques:

- `organizationId: string`
- `employeeId: string`
- `displayName: string`
- `email: string`
- `role: Direction | RH | Chef de projet | Conducteur de travaux | Employé | Consultation`
- `invitationId: string`
- `createdAt`
- `updatedAt`

Le rôle est serveur/Firestore-authoritative. L'interface ne doit jamais être considérée comme source d'autorisation.

## 4. employees

Document ID = employee ID.

Champs canoniques:

- `organizationId: string`
- `employeeNumber: string`
- `firstName: string`
- `lastName: string`
- `role: string`
- `department: Technique | Administration | Conception | Chantier | BIM | Urbanisme`
- `email: string`
- `phone: string`
- `photo: string`
- `hiredAt: string`
- `status: active | leave | inactive`
- `siteId: string | null`
- `contract: CDI | CDD | Freelance`

Les indicateurs calculés (`monthHours`, `yearHours`, `attendanceRate`, `lateCount`, `absenceCount`, `justifiedCount`) ne sont pas des données RH primaires: ils doivent être calculés ou matérialisés explicitement et ne doivent pas devenir une seconde vérité indépendante des présences/congés.

## 5. sites

Document ID = site ID.

Champs canoniques:

- `organizationId`
- `name`
- `city`
- `country`
- `image`
- `managerId: string | null`
- `teamEmployeeIds: string[]`
- `progress: number`
- `status: study | active | paused | delivered`
- `priority: basse | normale | haute | critique`
- `lat: number`
- `lng: number`
- `radius: number`
- `startedAt: string`
- `deliveryAt: string`
- `createdAt`
- `updatedAt`

Les noms `manager` et `team` ne sont plus des références canoniques; les IDs sont la référence.

## 6. projects

Document ID = project ID.

Champs canoniques:

- `organizationId`
- `code: number`
- `mission: A | B`
- `lot: string`
- `location: string`
- `ownerId: string | null`
- `odsDate: string`
- `currentMission: string`
- `missionRate: number`
- `globalRate: number`
- `nextDeposit: string`
- `monthDone: number`
- `nextMonth: number`
- `observations: string`
- `name: string`
- `client: string`
- `budget: number`
- `spent: number`
- `status: cadrage | conception | exécution | livré`
- `priority: basse | normale | haute | critique`
- `managerId: string | null`
- `progress: number`
- `taskIds: string[]`
- `dueAt: string`
- `image: string`
- `createdAt`
- `updatedAt`

## 7. tasks

Document ID = task ID.

Champs canoniques:

- `organizationId`
- `title`
- `column: todo | doing | review | done`
- `priority: basse | normale | haute | critique`
- `assigneeId: string | null`
- `dueAt: string`
- `tags: string[]`
- `projectId: string | null`
- `createdAt`
- `updatedAt`
- `createdByUid`
- `updatedBy`

Les champs actuels `assignee`, `assigneePhoto` et `project` basés sur des libellés ne sont pas canoniques.

## 8. events

Document ID = event ID.

Contrat actuel à conserver:

- `eventId: string`
- `organizationId: string`
- `createdByUid: string`
- `visibility: public | private | selected`
- `participantIds: string[]`
- `title: string`
- `date: YYYY-MM-DD`
- `kind: pointage | congé | échéance | réunion`
- `detail: string`
- `createdAt`
- `updatedAt`

## 9. presencePolicies

Document ID = policy ID.

Contrat canonique actuel:

- `organizationId`
- `employeeId`
- `workMode: fixed_site | mobile`
- `fixedSiteId: string | null`
- `fixedSiteName: string | null`
- `allowNoGeolocation: boolean`
- `allowTelework: boolean`
- `allowMobileSiteSelection: boolean`
- `validFrom: YYYY-MM-DD | null`
- `validUntil: YYYY-MM-DD | null`
- `note: string`
- `updatedAt`
- `updatedBy`

## 10. attendances

Document ID = attendance ID.

Contrat canonique actuel:

- `organizationId`
- `employeeId`
- `userId`
- `createdByUid`
- `date: YYYY-MM-DD`
- `checkIn: string | null`
- `checkOut: string | null`
- `mode: site | mobile | no_geolocation | telework`
- `state: present | absent | leave | refused`
- `siteId: string | null`
- `siteName: string`
- `latitude: number | null`
- `longitude: number | null`
- `accuracy: number | null`
- `distanceMeters: number | null`
- `geolocationUsed: boolean`
- `authorization: standard | individual | telework | none`
- `refusalReason: string | null`
- `comment: string`
- `createdAt`
- `updatedAt`
- `updatedBy`

C'est la source de vérité des présences; l'ancien `AttendanceRecord` simplifié n'est pas un second modèle persistant.

## 11. leaveRequests

Document ID = leave ID.

Champs canoniques:

- `organizationId`
- `employeeId`
- `userId`
- `employeeName` (compatibilité d'affichage; référence primaire = employeeId)
- `department`
- `type`
- `startDate: YYYY-MM-DD`
- `endDate: YYYY-MM-DD`
- `days: number`
- `reason: string`
- `status: en attente | approuvé | refusé | annulé`
- `createdAt`
- `decidedBy: string | null`
- `decidedAt: string | null`
- `decisionNote: string | null`

Le calcul des soldes vient des demandes approuvées/en attente et du quota configuré, pas d'une liste locale indépendante.

## 12. documents

Document ID = document ID.

Métadonnées Firestore:

- `organizationId`
- `name`
- `category: Contrat | Justificatif | Plan | Rapport | Administratif`
- `employeeId: string | null`
- `projectId: string | null`
- `storagePath: string`
- `downloadUrl: string | null`
- `size: number`
- `mime: string`
- `addedByUid: string`
- `addedAt`
- `note: string`

Le fichier binaire vit dans Firebase Storage; Firestore ne contient que ses métadonnées/références.

## 13. auditLogs

Document ID = log ID.

Champs:

- `organizationId`
- `actorUid`
- `action`
- `entityType`
- `entityId`
- `before: map | null`
- `after: map | null`
- `createdAt`
- `ip: string | null` si une source serveur fiable est disponible

Les logs sont append-only.

## 14. settings

Document ID = organization ID.

Champs issus des paramètres actuels:

- `organizationId`
- `startAt`
- `endAt`
- `toleranceMinutes`
- `pauseMinutes`
- `geofenceRequired`
- `defaultRadius`
- `hourlyRate`
- `overtimeMultiplier`
- `currency`
- `emailAlerts`
- `weeklyReport`
- `annualLeaveDays`
- `updatedAt`
- `updatedBy`

Une politique individuelle de présence prime sur le paramètre global lorsqu'elle définit explicitement une exception métier; cette priorité devra être codifiée dans les règles métier, pas implicitement dans l'UI.

## 15. notifications

Document ID = notification ID.

Contrat cible:

- `organizationId`
- `recipientUid`
- `type: retard | absence | anomalie | import | erreur`
- `severity: info | warning | critical | success`
- `title`
- `detail`
- `createdAt`
- `readAt: timestamp | null`
- `entityType: string | null`
- `entityId: string | null`

Une notification est adressée à un utilisateur déterminé; le simple booléen local `read` n'est pas canonique.

## 16. Relations obligatoires

- employee → site: `employee.siteId`
- site → manager: `managerId`
- site → équipe: `teamEmployeeIds[]`
- project → owner/manager: IDs utilisateur/collaborateur
- task → assignee: `assigneeId`
- task → project: `projectId`
- attendance → employee/user/site: IDs
- leaveRequest → employee/user: IDs
- document → employee/project: IDs
- notification → recipient: UID

Aucun nouveau code ne doit persister un nom comme clé relationnelle.

## 17. Collections à sécuriser avant migration

Le dépôt actuel contient déjà des accès Firestore à `sites`, alors que la version actuelle de `firestore.rules` ne contient pas de bloc `match /sites/{id}`. Il faut donc ajouter et tester cette règle avant de considérer le chantier/site comme réellement persistant.

De même, `settings` et `notifications` sont des contrats cibles de Phase 1: ils ne doivent pas être consommés comme Firestore-ready tant que leurs règles et écritures n'existent pas.

## 18. Source de vérité et migration

Ordre obligatoire:

1. valider ce contrat;
2. aligner les types de persistance;
3. aligner les règles Firestore;
4. aligner les indexes nécessaires;
5. migrer les lecteurs/écritures module par module;
6. seulement ensuite supprimer les fallbacks localStorage/demo.

Pendant la migration, les anciens champs peuvent être lus pour compatibilité, mais aucune nouvelle écriture ne doit introduire de nouveau format concurrent.


## 19. État d'implémentation de la Phase 1

Le contrat est maintenant matérialisé dans le dépôt:

- `src/data/firestoreTypes.ts`: types de persistance canoniques;
- `src/data/types.ts`: union des rôles alignée avec les règles Firestore, y compris `Consultation`;
- `firestore.rules`: validations canoniques pour les principales collections, règles dédiées pour `sites`, `settings` et `notifications`;
- `firestore.indexes.json`: indexes nécessaires aux requêtes présence/congés/notifications;
- ce document: contrat fonctionnel de référence.

### Gel de migration

À partir de ce point, aucune nouvelle fonctionnalité ne doit écrire les anciens champs relationnels (`site`, `manager`, `owner`, `assignee`, `project`, `linkedTo`) comme références métier.

Les modules existants qui utilisent encore ces champs seront migrés via des adaptateurs/lecteurs compatibles lors de la phase suivante. La Phase 1 ne prétend pas avoir migré ces modules.

Les données historiques peuvent temporairement contenir l'ancien format; elles doivent être migrées avant qu'un module soit déclaré entièrement Firestore-canonique.
