import { encodePayload, type ArchiResponseInput } from "@/lib/archi/contract";

const sample: ArchiResponseInput = {
  version: 1,
  intent: "widget_gallery",
  spoken: "Voici le banc d'essai des composants visuels d'Archi IA. Toutes les données affichées sont fictives.",
  summary: "# Banc d'essai Archi IA\n\nMode démonstration activé avec le code **lemonate**. Les données ci-dessous sont fictives : aucune donnée métier n'est lue ou modifiée. Teste les filtres, tris, graphiques, formulaires et interactions.",
  grounded: false,
  actions: [],
  blocks: [
    { id: "demo-kpi", cue: 0, source: "static", type: "kpi", title: "Indicateurs clés", description: "Cartes KPI et jauges de progression.", items: [
      { label: "Chantiers actifs", value: 12, detail: "Exemple fictif", tone: "blue", progress: 72 },
      { label: "Tâches terminées", value: "84 %", detail: "Sur un jeu de démonstration", tone: "green", progress: 84 },
      { label: "Points de vigilance", value: 3, detail: "Données simulées", tone: "amber", progress: 30 },
      { label: "Budget consommé", value: "61 %", detail: "Exemple fictif", tone: "neutral", progress: 61 }
    ]},
    { id: "demo-chart", cue: 0.05, source: "static", type: "chart", title: "Galerie de graphiques", description: "Teste les modes barres, courbe, aire, camembert et anneau.", kind: "bar", xKey: "mois", series: [
      { key: "budget", label: "Budget" }, { key: "depense", label: "Dépenses" }, { key: "avancement", label: "Avancement" }
    ], data: [
      { mois: "Jan", budget: 90, depense: 42, avancement: 18 }, { mois: "Fév", budget: 110, depense: 65, avancement: 32 },
      { mois: "Mar", budget: 125, depense: 82, avancement: 48 }, { mois: "Avr", budget: 140, depense: 96, avancement: 63 },
      { mois: "Mai", budget: 155, depense: 112, avancement: 79 }
    ], unit: "k€" },
    { id: "demo-pie", cue: 0.075, source: "static", type: "chart", title: "Graphique circulaire", description: "Test du camembert.", kind: "pie", xKey: "lot", series: [{ key: "part", label: "Répartition" }], data: [
      { lot: "Gros œuvre", part: 42 }, { lot: "Second œuvre", part: 28 }, { lot: "Études", part: 18 }, { lot: "Finitions", part: 12 }
    ] },
    { id: "demo-donut", cue: 0.085, source: "static", type: "chart", title: "Graphique en anneau", description: "Test de l'anneau et du total central.", kind: "donut", xKey: "poste", series: [{ key: "montant", label: "Montant" }], data: [
      { poste: "Travaux", montant: 64 }, { poste: "Matériaux", montant: 24 }, { poste: "Études", montant: 12 }
    ] },
    { id: "demo-table", cue: 0.1, source: "static", type: "table", title: "Tableau interactif", description: "Teste recherche, filtres, tri et pagination.", columns: [
      { key: "name", label: "Projet", kind: "text" }, { key: "status", label: "Statut", kind: "status" },
      { key: "priority", label: "Priorité", kind: "priority" }, { key: "progress", label: "Avancement", kind: "progress" },
      { key: "budget", label: "Budget (k€)", kind: "number" }
    ], rows: [
      { name: "Résidence Atlas", status: "En cours", priority: "Haute", progress: 68, budget: 420 },
      { name: "Campus Horizon", status: "À surveiller", priority: "Critique", progress: 34, budget: 780 },
      { name: "Maison des Arts", status: "Planifié", priority: "Normale", progress: 0, budget: 190 },
      { name: "Bureaux Opale", status: "Terminé", priority: "Basse", progress: 100, budget: 315 },
      { name: "École des Pins", status: "En cours", priority: "Haute", progress: 51, budget: 560 }
    ], pageSize: 3, filters: ["status", "priority"] },
    { id: "demo-timeline", cue: 0.15, source: "static", type: "timeline", title: "Chronologie", description: "Étapes et états d'un projet fictif.", orientation: "vertical", items: [
      { id: "t1", title: "Études préliminaires", date: "2026-03-04", detail: "Étape terminée", status: "done" },
      { id: "t2", title: "Validation des plans", date: "2026-04-12", detail: "En cours", status: "active" },
      { id: "t3", title: "Consultation des entreprises", date: "2026-05-20", status: "upcoming" },
      { id: "t4", title: "Démarrage chantier", date: "2026-06-02", status: "late" }
    ]},
    { id: "demo-entities", cue: 0.2, source: "static", type: "entities", title: "Fiches projets et chantiers", description: "Aperçu des cartes d'entités.", entities: [
      { id: "e1", kind: "site", name: "Chantier Atlas", status: "En cours", tone: "blue", progress: 68, manager: "Nadia K.", location: "Alger", teamCount: 8, alerts: ["Livraison à surveiller"], href: "/chantiers" },
      { id: "e2", kind: "project", name: "Campus Horizon", code: "PRJ-026", status: "À risque", tone: "amber", progress: 34, manager: "Karim B.", location: "Oran", budget: 780000, spent: 510000, nextStep: "Valider les plans", href: "/projets" }
    ]},
    { id: "demo-map", cue: 0.25, source: "static", type: "map", title: "Carte de démonstration", description: "Coordonnées fictives, uniquement pour tester le rendu cartographique.", points: [
      { id: "p1", label: "Chantier Atlas", sublabel: "Exemple · Alger", lat: 36.7538, lng: 3.0588, status: "in_progress", progress: 68, teamCount: 8 },
      { id: "p2", label: "Campus Horizon", sublabel: "Exemple · Oran", lat: 35.6971, lng: -0.6308, status: "at_risk", progress: 34, teamCount: 5 }
    ]},
    { id: "demo-insights", cue: 0.3, source: "static", type: "insights", title: "Analyses et alertes", description: "Exemples de faits, risques et recommandations.", items: [
      { id: "i1", kind: "risk", title: "Risque de dépassement", detail: "Exemple de signal calculé sur des données fictives.", severity: "critical", origin: "computed" },
      { id: "i2", kind: "anomaly", title: "Avancement inhabituel", detail: "Exemple d'anomalie à examiner.", severity: "warn", origin: "computed" },
      { id: "i3", kind: "recommendation", title: "Planifier une revue", detail: "Suggestion de démonstration.", severity: "info", origin: "ai" }
    ]},
    { id: "demo-capabilities", cue: 0.35, source: "static", type: "capabilities", title: "Catalogue des capacités", description: "Exemples de demandes relançables dans Archi.", categories: [
      { id: "pilotage", title: "Pilotage", description: "Suivi opérationnel et synthèse.", examples: ["Fais une analyse proactive de mes données", "Quels sont les chantiers en retard ?"] },
      { id: "projets", title: "Projets et tâches", description: "Organisation et suivi du travail.", examples: ["Compare les budgets des projets", "Montre les tâches prioritaires"] },
      { id: "equipe", title: "Équipes et présences", description: "Lecture des effectifs et présences accessibles.", examples: ["Fais le bilan des présences", "Quelles tâches sont sans responsable ?"] }
    ]},
    { id: "demo-notice", cue: 0.4, source: "static", type: "notice", title: "Bannière d'information", tone: "info", message: "Ce message est un composant de démonstration. Il ne signale aucun problème réel dans votre organisation." },
    { id: "demo-form", cue: 0.45, source: "static", type: "form", title: "Formulaire interactif", description: "Tu peux saisir des valeurs pour tester les champs. L'envoi est volontairement neutralisé en mode démonstration.", fields: [
      { name: "project", type: "select", label: "Projet exemple", required: true, options: [{ value: "atlas", label: "Résidence Atlas" }, { value: "horizon", label: "Campus Horizon" }] },
      { name: "date", type: "date", label: "Date de revue" },
      { name: "priority", type: "segmented", label: "Priorité", options: [{ value: "low", label: "Basse" }, { value: "high", label: "Haute" }] },
      { name: "note", type: "textarea", label: "Note de test", placeholder: "Saisis un texte de démonstration…" }
    ], submitLabel: "Tester le formulaire", note: "Aucune donnée ne sera transmise ni enregistrée." }
  ]
};

export function isArchiWidgetDemoCode(prompt: string): boolean {
  return prompt.trim().toLocaleLowerCase("fr-FR") === "lemonate";
}

export function createArchiWidgetDemo(): string {
  return encodePayload(sample);
}
