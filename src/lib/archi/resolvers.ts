/**
 * Résolveurs déterministes : transforment une intention + les données réelles
 * en réponse visuelle complète. Aucun appel au modèle, aucune valeur inventée.
 */
import {
  parseResponse, type ActionInput, type ArchiResponse, type ArchiResponseInput, type BlockInput, type NavigationTarget,
} from "./contract.ts";
import {
  ATTENDANCE_STATUS_LABEL, EMPLOYEE_STATUS_LABEL, PRIORITY_LABEL, PROJECT_STATUS_LABEL, SITE_STATUS_LABEL, TASK_STATUS_LABEL,
  dayStart, daysBetween, formatDate, formatNumber, formatPercent, hasOwner, hasValidCoordinates, normalize, parseDate,
  personName, plural, projectOverdueDays, siteOverdueDays, taskOverdueDays, toIsoDay,
  type EngineContext, type Snapshot,
} from "./snapshot.ts";

export type IntentId =
  | "capabilities" | "proactive" | "briefing" | "tasks" | "sites" | "map" | "budget" | "team" | "presence" | "delays" | "timeline" | "projects";

const INTENT_MODULE: Record<IntentId, string[]> = {
  capabilities: [],
  proactive: [],
  briefing: [],
  tasks: ["taches"],
  sites: ["chantiers"],
  map: ["chantiers"],
  budget: ["projets"],
  team: ["employes"],
  presence: ["presences"],
  delays: ["chantiers", "taches", "projets"],
  timeline: ["calendrier"],
  projects: ["projets"],
};

/** Extrait la dernière demande de l'utilisateur d'un prompt enrichi par l'historique. */
export function extractQuestion(prompt: string): string {
  const match = /nouvelle demande(?: de l.utilisateur)?\s*:\s*([\s\S]*)$/i.exec(prompt);
  return (match?.[1] ?? prompt).trim();
}

const ACTION_VERBS = /\b(cree|creer|creez|ajoute|ajouter|planifie|planifier|modifie|modifier|mettre|assigne|assigner|affecte|affecter|supprime|supprimer|change|changer)\b/;

/** Détecte l'intention de lecture. Retourne null pour une question ouverte ou une demande d'action. */
export function detectIntent(prompt: string): IntentId | null {
  const full = normalize(prompt);
  if (/\bformulaire archi ia\b/.test(full)) return null;
  const q = normalize(extractQuestion(prompt));
  if (!q) return null;
  const has = (re: RegExp) => re.test(q);

  if (has(/\b(que|quoi)\b.*\b(peux|sais|sait|fais|pouvez)\b.*\b(faire|aider)\b/) || has(/\bqu est ce que tu (peux|sais)\b/) ||
    has(/\b(capacites?|fonctionnalites?)\b/) || has(/\ba quoi tu sers\b/) || has(/\bcomment (peux|puis) tu m aider\b/)) return "capabilities";
  if (has(ACTION_VERBS)) return null;
  if (has(/\b(briefing|point de situation du jour|resume du jour|synthese du jour|quoi de prevu aujourd hui|quoi m attend aujourd hui)\b/)) return "briefing";
  if (has(/\b(analyse|diagnostic|bilan|audit)\b.*\b(proactif|globale?|general|ensemble|donnees|activite|organisation|portefeuille)?\b/) ||
    has(/\b(points? de vigilance|signaux faibles|risques? transverses?|ce qui ne va pas|quoi surveiller)\b/)) return "proactive";
  if (has(/\b(budgets?|depenses?|solde|couts?|consomme|financier|financiere)\b/)) return "budget";
  if (has(/\b(retards?|en retard|depasses?|depassees?|depassement)\b/)) return "delays";
  if (has(/\b(presents?|presences?|pointages?|pointe|absents?|absences?)\b/)) return "presence";
  if (has(/\b(carte|cartographie|localisation|localises?|geographiques?|positions?|implantation)\b/) || has(/\bou (sont|se trouvent|se situent|est)\b/)) return "map";
  if (has(/\btaches?\b/) || has(/\b(reste|restant|restantes?|a faire|a terminer)\b/)) return "tasks";
  if (has(/\b(equipes?|collaborateurs?|effectifs?|employes?|affectations?|organisee?|personnel)\b/)) return "team";
  if (has(/\b(echeances?|planning|jalons?|agenda|prochaines? (etapes?|interventions?|livraisons?))\b/)) return "timeline";
  if (has(/\bprojets?\b/) && !has(/\bchantiers?\b/)) return "projects";
  if (has(/\bchantiers?\b/)) return "sites";
  return null;
}

/** Point d'entrée : réponse visuelle pour une question de lecture reconnue, sinon null. */
export function answerFromData(prompt: string, snapshot: Snapshot, ctx: EngineContext): ArchiResponse | null {
  const intent = detectIntent(prompt);
  if (!intent) return null;
  try {
    return resolveIntent(intent, snapshot, ctx, normalize(extractQuestion(prompt)));
  } catch (error) {
    console.warn("[archi] résolveur indisponible, repli sur le modèle :", error);
    return null;
  }
}

export function resolveIntent(intent: IntentId, snapshot: Snapshot, ctx: EngineContext, question = ""): ArchiResponse {
  const modules = INTENT_MODULE[intent];
  if (modules.length && !modules.some((module) => ctx.canSee(module))) return denied(intent);
  switch (intent) {
    case "capabilities": return capabilities(ctx);
    case "proactive": return proactiveResponse(snapshot, ctx);
    case "briefing": return briefingResponse(snapshot, ctx);
    case "tasks": return tasksResponse(snapshot, ctx, question);
    case "sites": return sitesResponse(snapshot, ctx);
    case "map": return mapResponse(snapshot, ctx, question);
    case "budget": return budgetResponse(snapshot, ctx);
    case "team": return teamResponse(snapshot, ctx);
    case "presence": return presenceResponse(snapshot, ctx);
    case "delays": return delaysResponse(snapshot, ctx);
    case "timeline": return timelineResponse(snapshot, ctx);
    case "projects": return projectsResponse(snapshot, ctx);
  }
}

/* ───────────────────────────── utilitaires ───────────────────────────── */

function finalize(input: ArchiResponseInput): ArchiResponse {
  // Les blocs apparaissent progressivement pendant la parole (mode Live).
  const blocks = input.blocks.map((block, index) => ({ ...block, cue: index === 0 ? 0.1 : Math.min(0.85, 0.1 + index * 0.3) }));
  const parsed = parseResponse({ ...input, blocks });
  if (!parsed.ok) throw new Error("Réponse « " + input.intent + " » invalide : " + parsed.error);
  return parsed.value;
}

function nav(ctx: EngineContext, to: NavigationTarget, label: string): ActionInput[] {
  const module = to === "/" ? "dashboard" : to.slice(1);
  return ctx.canSee(module) ? [{ id: "go-" + module, kind: "navigate", label, to }] : [];
}

function ask(id: string, label: string, prompt: string): ActionInput {
  return { id, kind: "ask", label, prompt };
}

function denied(intent: IntentId): ArchiResponse {
  const message = "Ton rôle ne permet pas de consulter ces données.";
  return finalize({ version: 1, intent, spoken: message, summary: message, blocks: [], actions: [], grounded: true });
}

function emptyResponse(intent: IntentId, message: string, actions: ActionInput[] = []): ArchiResponse {
  return finalize({ version: 1, intent, spoken: message, summary: message, blocks: [], actions, grounded: true });
}

function mean(values: number[]): number | null {
  const finite = values.filter((value) => Number.isFinite(value));
  return finite.length ? finite.reduce((sum, value) => sum + value, 0) / finite.length : null;
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
}

function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) map.set(key(item), (map.get(key(item)) ?? 0) + 1);
  return map;
}

/* ───────────────────────────── capacités ───────────────────────────── */

function capabilities(ctx: EngineContext): ArchiResponse {
  const categories = [
    { id: "sites", title: "Projets et chantiers", description: "État, avancement, alertes et localisation de ton portefeuille.",
      examples: ["Fais-moi un état de mes chantiers.", "Où sont mes chantiers ?", "Quels projets sont actifs ?"] },
    { id: "tasks", title: "Tâches et équipes", description: "Tâches restantes, responsables, charge de l'équipe.",
      examples: ["Quelles sont les tâches restantes ?", "Comment est organisée mon équipe ?"] },
    { id: "budget", title: "Budgets", description: "Budget total, dépenses, solde et écarts par projet.",
      examples: ["Où en est mon budget ?"] },
    { id: "presence", title: "Présences", description: "Pointages du jour, retards et absences.",
      examples: ["Qui est présent aujourd'hui ?"] },
    { id: "analysis", title: "Analyses et rapports", description: "Retards, anomalies et points de vigilance, calculés sur tes données.",
      examples: ["Quel chantier est en retard ?", "Quelles sont les prochaines échéances ?"] },
    { id: "planning", title: "Organisation et planification", description: ctx.canWrite
      ? "Préparer la création de tâches, projets, chantiers ou événements. Rien n'est modifié sans ta confirmation."
      : "Consulter le calendrier et les échéances. Ton rôle ne permet pas de modifier les données.",
    examples: ctx.canWrite ? ["Crée une tâche pour un projet existant.", "Quelles sont les prochaines échéances ?"] : ["Quelles sont les prochaines échéances ?"] },
  ].filter((category) => category.id !== "presence" || ctx.canSee("presences"));
  const spoken = "Je peux consulter tes projets, chantiers, tâches, budgets et présences, repérer les retards et préparer des actions que tu confirmes. Choisis une catégorie à l'écran.";
  return finalize({
    version: 1, intent: "capabilities", spoken,
    summary: "Voici ce que je peux faire pour toi. Choisis une catégorie pour lancer une demande.",
    blocks: [{ id: "capabilities", type: "capabilities", source: "static", categories }],
    actions: [], grounded: true,
  });
}

/* ───────────────────────── analyse proactive ───────────────────────── */

function proactiveResponse(snapshot: Snapshot, ctx: EngineContext): ArchiResponse {
  const canSites = ctx.canSee("chantiers");
  const canProjects = ctx.canSee("projets");
  const canTasks = ctx.canSee("taches");
  const canEmployees = ctx.canSee("employes");
  const canPresence = ctx.canSee("presences");
  const insights: Array<{ id: string; kind: "fact" | "risk" | "anomaly" | "vigilance" | "recommendation"; title: string; detail: string; severity: "info" | "warn" | "critical"; origin: "recorded" | "computed" }> = [];
  const kpis: Array<{ label: string; value: string | number; detail?: string; tone?: "neutral" | "red" | "blue" | "green" | "amber"; progress?: number }> = [];
  const actions: ActionInput[] = [];
  let analyzed = 0;

  if (canSites) {
    analyzed += snapshot.sites.length;
    const late = snapshot.sites.filter((site) => siteOverdueDays(site, ctx.today) > 0);
    const withoutTeam = snapshot.sites.filter((site) => site.status !== "delivered" && !(site.team?.length));
    const critical = snapshot.sites.filter((site) => site.status !== "delivered" && site.priority === "critique");
    kpis.push({ label: "Chantiers", value: snapshot.sites.length, tone: "blue" });
    kpis.push({ label: "Livraisons dépassées", value: late.length, tone: late.length ? "red" : "green" });
    for (const site of late.slice(0, 4)) insights.push({ id: "site-late-" + site.id, kind: "risk", title: "Livraison dépassée : " + site.name, detail: "La date de livraison enregistrée est dépassée de " + plural(siteOverdueDays(site, ctx.today), "jour", "jours") + ". Avancement déclaré : " + formatPercent(site.progress) + ".", severity: "critical", origin: "computed" });
    for (const site of withoutTeam.slice(0, 3)) insights.push({ id: "site-team-" + site.id, kind: "anomaly", title: "Équipe non affectée : " + site.name, detail: "Le chantier n'est pas livré et aucune équipe n'est renseignée.", severity: "warn", origin: "recorded" });
    for (const site of critical.slice(0, 2)) insights.push({ id: "site-critical-" + site.id, kind: "vigilance", title: "Priorité critique : " + site.name, detail: "Le chantier est toujours actif et sa priorité est critique.", severity: "warn", origin: "recorded" });
    if (snapshot.sites.length) actions.push(...nav(ctx, "/chantiers", "Examiner les chantiers"));
  }

  if (canProjects) {
    analyzed += snapshot.projects.length;
    const overBudget = snapshot.projects.filter((project) => Number.isFinite(project.budget) && project.budget > 0 && Number.isFinite(project.spent) && project.spent > project.budget);
    const noManager = snapshot.projects.filter((project) => project.status !== "livré" && !project.manager?.trim());
    kpis.push({ label: "Projets", value: snapshot.projects.length, tone: "blue" });
    kpis.push({ label: "Budgets dépassés", value: overBudget.length, tone: overBudget.length ? "red" : "green" });
    for (const project of overBudget.slice(0, 4)) {
      const excess = project.spent - project.budget;
      insights.push({ id: "project-budget-" + project.id, kind: "risk", title: "Budget dépassé : " + project.name, detail: "Dépenses enregistrées supérieures de " + formatNumber(excess) + " au budget (" + formatPercent(project.spent / project.budget * 100) + " consommés).", severity: "critical", origin: "computed" });
    }
    for (const project of noManager.slice(0, 3)) insights.push({ id: "project-manager-" + project.id, kind: "anomaly", title: "Responsable manquant : " + project.name, detail: "Aucun responsable n'est renseigné pour ce projet non livré.", severity: "warn", origin: "recorded" });
    if (snapshot.projects.length) actions.push(...nav(ctx, "/projets", "Examiner les projets"));
  }

  if (canTasks) {
    analyzed += snapshot.tasks.length;
    const remaining = snapshot.tasks.filter((task) => task.column !== "done");
    const overdue = remaining.filter((task) => taskOverdueDays(task, ctx.today) > 0);
    const urgentUnassigned = remaining.filter((task) => (task.priority === "haute" || task.priority === "critique") && !hasOwner(task));
    const withoutDue = remaining.filter((task) => !parseDate(task.dueAt));
    kpis.push({ label: "Tâches en cours ou à faire", value: remaining.length, tone: "blue" });
    kpis.push({ label: "Tâches en retard", value: overdue.length, tone: overdue.length ? "red" : "green" });
    for (const task of overdue.slice(0, 4)) insights.push({ id: "task-late-" + task.id, kind: "risk", title: "Tâche en retard : " + task.title, detail: "Échéance dépassée de " + plural(taskOverdueDays(task, ctx.today), "jour", "jours") + (task.project ? " · Projet : " + task.project : "") + ".", severity: task.priority === "critique" ? "critical" : "warn", origin: "computed" });
    for (const task of urgentUnassigned.slice(0, 3)) insights.push({ id: "task-owner-" + task.id, kind: "anomaly", title: "Tâche prioritaire sans responsable : " + task.title, detail: "Priorité " + (task.priority === "critique" ? "critique" : "haute") + " et aucun responsable affecté.", severity: "warn", origin: "recorded" });
    if (withoutDue.length) insights.push({ id: "tasks-no-due", kind: "vigilance", title: plural(withoutDue.length, "tâche sans échéance", "tâches sans échéance"), detail: "Les tâches non terminées sans date ne peuvent pas être suivies par rapport à un délai.", severity: "info", origin: "recorded" });
    if (snapshot.tasks.length) actions.push(...nav(ctx, "/taches", "Examiner les tâches"));
  }

  if (canEmployees) {
    analyzed += snapshot.employees.length;
    const inactive = snapshot.employees.filter((employee) => employee.status === "inactive");
    kpis.push({ label: "Collaborateurs actifs", value: snapshot.employees.filter((employee) => employee.status === "active").length, tone: "blue" });
    if (inactive.length) insights.push({ id: "employees-inactive", kind: "fact", title: plural(inactive.length, "collaborateur inactif", "collaborateurs inactifs"), detail: "Statut inactif dans les fiches collaborateurs. À vérifier si ces personnes apparaissent encore dans les affectations.", severity: "info", origin: "recorded" });
    if (snapshot.employees.length) actions.push(...nav(ctx, "/employes", "Examiner l'équipe"));
  }

  if (canPresence) {
    const today = toIsoDay(ctx.today);
    const rows = snapshot.attendances.filter((row) => String(row["date"] ?? "") === today);
    analyzed += rows.length;
    const late = rows.filter((row) => row["status"] === "late" || row["state"] === "late");
    const absent = rows.filter((row) => row["status"] === "absent" || row["state"] === "absent");
    kpis.push({ label: "Pointages aujourd'hui", value: rows.length, tone: "blue" });
    if (late.length) insights.push({ id: "attendance-late", kind: "vigilance", title: plural(late.length, "retard enregistré aujourd'hui", "retards enregistrés aujourd'hui"), detail: "Retards constatés dans les pointages du " + formatDate(dayStart(ctx.today)) + ".", severity: "warn", origin: "recorded" });
    if (absent.length) insights.push({ id: "attendance-absent", kind: "fact", title: plural(absent.length, "absence enregistrée aujourd'hui", "absences enregistrées aujourd'hui"), detail: "Absences présentes dans les pointages du jour. Leur justification n'est pas déduite ici.", severity: "info", origin: "recorded" });
    if (rows.length) actions.push(...nav(ctx, "/presences", "Examiner les présences"));
  }

  if (!analyzed) return emptyResponse("proactive", "Aucune donnée n'est accessible pour réaliser une analyse proactive avec les permissions actuelles.");
  if (!insights.length) insights.push({ id: "portfolio-clear", kind: "fact", title: "Aucun signal prioritaire détecté", detail: "Les données accessibles ne révèlent pas d'anomalie parmi les contrôles effectués. Cela ne remplace pas une vérification métier complète.", severity: "info", origin: "computed" });

  const severityRank = { critical: 0, warn: 1, info: 2 };
  insights.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  const visible = insights.slice(0, 12);
  const critical = insights.filter((item) => item.severity === "critical").length;
  const warning = insights.filter((item) => item.severity === "warn").length;
  const summary = "**Analyse proactive terminée** sur " + plural(analyzed, "élément", "éléments") + " accessibles. " +
    (critical ? "**" + plural(critical, "alerte critique", "alertes critiques") + "**" : "Aucune alerte critique") + " et " +
    (warning ? plural(warning, "point de vigilance", "points de vigilance") : "aucun autre point de vigilance") + " détectés. Les constats sont calculés à partir des données enregistrées.";
  const spoken = "Analyse terminée sur " + analyzed + " éléments accessibles. " +
    (critical ? critical + (critical > 1 ? " alertes critiques." : " alerte critique.") : "Aucune alerte critique.") +
    (warning ? " " + warning + (warning > 1 ? " points de vigilance." : " point de vigilance.") : "");
  const blocks: BlockInput[] = [];
  if (kpis.length) blocks.push({ id: "proactive-kpis", type: "kpi", source: "computed", title: "Vue d'ensemble", items: kpis.slice(0, 8) });
  blocks.push({ id: "proactive-insights", type: "insights", source: "computed", title: "Signaux détectés", items: visible });
  return finalize({ version: 1, intent: "proactive", spoken, summary, blocks, actions: actions.slice(0, 5), grounded: true });
}

/* ───────────────────────────── briefing quotidien ───────────────────────────── */

function briefingResponse(snapshot: Snapshot, ctx: EngineContext): ArchiResponse {
  const base = proactiveResponse(snapshot, ctx);
  const today = toIsoDay(ctx.today);
  const nextWeek = new Date(ctx.today);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const end = toIsoDay(nextWeek);
  const items: Array<{ id: string; title: string; date?: string; detail?: string; status: "done" | "active" | "upcoming" | "late" | "unknown" }> = [];

  if (ctx.canSee("taches")) {
    for (const task of snapshot.tasks) {
      const due = parseDate(task.dueAt);
      if (!due || task.column === "done") continue;
      const day = toIsoDay(due);
      if (day < today || day > end) continue;
      items.push({
        id: "brief-task-" + task.id, title: task.title, date: formatDate(due),
        detail: (task.project ? task.project + " · " : "") + (hasOwner(task) ? task.assignee : "Sans responsable") + " · Priorité " + (PRIORITY_LABEL[task.priority] ?? task.priority),
        status: day === today ? "active" : "upcoming",
      });
    }
  }
  if (ctx.canSee("calendrier")) {
    for (const event of snapshot.events) {
      const rawDate = String(event["date"] ?? "");
      const day = rawDate.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || day > end) continue;
      const parsedDate = parseDate(day);
      items.push({
        id: "brief-event-" + String(event["id"] ?? items.length),
        title: String(event["title"] ?? "Événement"),
        ...(parsedDate ? { date: formatDate(parsedDate) } : {}),
        detail: String(event["detail"] ?? event["kind"] ?? "Événement planifié"),
        status: day === today ? "active" : "upcoming",
      });
    }
  }
  items.sort((a, b) => String(a.date ?? "").localeCompare(String(b.date ?? "")));
  const blocks: BlockInput[] = [...base.blocks];
  if (items.length) blocks.push({
    id: "briefing-agenda", type: "timeline", source: "recorded",
    title: "Aujourd'hui et les 7 prochains jours",
    description: "Échéances et événements enregistrés dans ArchiPoint.",
    orientation: "vertical", items: items.slice(0, 20),
  });
  const insightBlock = base.blocks.find((block) => block.type === "insights");
  const critical = insightBlock?.type === "insights" ? insightBlock.items.filter((item) => item.severity === "critical").length : 0;
  const summary = "**Briefing du jour — " + formatDate(ctx.today) + "**\n\n" +
    base.summary.replace(/^\*\*Analyse proactive terminée\*\* sur /, "Portefeuille analysé sur ") +
    (items.length ? "\n\n**Agenda :** " + items.length + " échéance(s) ou événement(s) dans les 7 prochains jours." : "\n\nAucune échéance ou événement à venir n'est renseigné sur les 7 prochains jours.");
  const spoken = "Voici ton briefing du jour. " +
    (critical ? critical + (critical > 1 ? " alertes critiques à traiter. " : " alerte critique à traiter. ") : "Aucune alerte critique détectée. ") +
    (items.length ? items.length + " échéances ou événements sont prévus dans les sept prochains jours." : "Aucun événement ni échéance à venir n'est enregistré.");
  return finalize({
    version: 1, intent: "briefing", spoken, summary, blocks,
    actions: [...base.actions, ...nav(ctx, "/calendrier", "Ouvrir le calendrier")].slice(0, 6),
    grounded: true,
  });
}

/* ───────────────────────────── tâches ───────────────────────────── */

function projectNameOf(task: Snapshot["tasks"][number], snapshot: Snapshot): string {
  return task.project || (task.projectId ? snapshot.projects.find((project) => project.id === task.projectId)?.name : "") || "Projet non renseigné";
}

function taskRows(tasks: Snapshot["tasks"], snapshot: Snapshot, ctx: EngineContext) {
  return tasks.map((task) => {
    const overdue = taskOverdueDays(task, ctx.today);
    return {
      id: task.id,
      title: task.title,
      project: projectNameOf(task, snapshot),
      status: TASK_STATUS_LABEL[task.column] ?? task.column,
      assignee: hasOwner(task) ? (task.assignee || "Responsable inconnu") : "Sans responsable",
      priority: PRIORITY_LABEL[task.priority] ?? task.priority,
      dueAt: parseDate(task.dueAt) ? task.dueAt : "",
      progress: Number.isFinite(task.progress) ? clampPercent(task.progress) : null,
      overdueDays: overdue,
    };
  });
}

function tasksResponse(snapshot: Snapshot, ctx: EngineContext, question: string): ArchiResponse {
  const total = snapshot.tasks.length;
  const remaining = snapshot.tasks.filter((task) => task.column !== "done");
  const writeActions = ctx.canWrite ? [ask("create-task", "Créer une tâche", "Crée une tâche pour un projet existant.")] : [];
  const actions = [...nav(ctx, "/taches", "Ouvrir les tâches"), ...writeActions];
  if (!total) return emptyResponse("tasks", "Aucune tâche n'est enregistrée pour le moment.", actions);
  if (!remaining.length) return emptyResponse("tasks", "Toutes les tâches enregistrées (" + total + ") sont terminées.", actions);

  const doing = remaining.filter((task) => task.column === "doing").length;
  const review = remaining.filter((task) => task.column === "review").length;
  const todo = remaining.filter((task) => task.column === "todo").length;
  const unassigned = remaining.filter((task) => !hasOwner(task)).length;
  const late = remaining.filter((task) => taskOverdueDays(task, ctx.today) > 0).length;
  const noDate = remaining.filter((task) => !parseDate(task.dueAt)).length;

  const parts = [doing && plural(doing, "est en cours", "sont en cours"), review && plural(review, "est en revue", "sont en revue"), todo && plural(todo, "reste à faire", "restent à faire")].filter(Boolean) as string[];
  const flags = [unassigned && plural(unassigned, "n'a pas de responsable", "n'ont pas de responsable"), late && plural(late, "est en retard", "sont en retard")].filter(Boolean) as string[];
  const lead = remaining.length === 1 ? "Il reste **1 tâche** à terminer." : "Il reste **" + remaining.length + " tâches** à terminer.";
  const summary = [lead, parts.length ? parts.join(", ") + "." : "", flags.length ? "Dont " + flags.join(" et ") + "." : ""].filter(Boolean).join(" ");
  const spoken = (remaining.length === 1 ? "Il reste une tâche à terminer." : "Il reste " + remaining.length + " tâches à terminer.") +
    (parts.length ? " " + parts.slice(0, 2).join(", ").replace(/^\w/, (c) => c.toUpperCase()) + "." : "") +
    (unassigned ? " " + (unassigned === 1 ? "Une n'a pas de responsable." : unassigned + " n'ont pas de responsable.") : "");

  const rows = taskRows(remaining, snapshot, ctx).sort((a, b) => (b.overdueDays - a.overdueDays) || a.project.localeCompare(b.project, "fr") || a.title.localeCompare(b.title, "fr"));
  const blocks: BlockInput[] = [
    { id: "tasks-kpi", type: "kpi", source: "computed", items: [
      { label: "Restantes", value: remaining.length, detail: "sur " + total + " tâches", tone: "blue", progress: clampPercent(((total - remaining.length) / total) * 100) },
      { label: "En cours", value: doing },
      { label: "Sans responsable", value: unassigned, tone: unassigned ? "amber" : "green" },
      { label: "En retard", value: late, detail: noDate ? noDate + " sans échéance" : undefined, tone: late ? "red" : "green" },
    ] },
    { id: "tasks-table", type: "table", source: "recorded", title: "Tâches restantes", description: "Regroupées par projet. Cliquer un en-tête pour trier.",
      columns: [
        { key: "title", label: "Tâche", kind: "text" }, { key: "project", label: "Projet", kind: "text" }, { key: "status", label: "Statut", kind: "status" },
        { key: "assignee", label: "Responsable", kind: "text" }, { key: "priority", label: "Priorité", kind: "priority" },
        { key: "dueAt", label: "Échéance", kind: "date" }, { key: "progress", label: "Avancement", kind: "progress" },
      ],
      rows, pageSize: 8, groupBy: "project", filters: ["status", "priority"] },
  ];
  if (/\bchantiers?\b/.test(question)) {
    blocks.push({ id: "tasks-note", type: "notice", source: "recorded", tone: "info",
      message: "Dans les données actuelles, les tâches sont rattachées aux projets, pas directement aux chantiers : je ne les attribue donc pas à un chantier." });
  }
  return finalize({ version: 1, intent: "tasks", spoken, summary, blocks, actions, grounded: true });
}

/* ───────────────────────────── chantiers ───────────────────────────── */

type SiteT = Snapshot["sites"][number];

function siteTone(site: SiteT, overdue: number) {
  if (overdue > 0) return "red" as const;
  if (site.status === "delivered") return "green" as const;
  if (site.priority === "critique") return "amber" as const;
  if (site.status === "active") return "blue" as const;
  return "neutral" as const;
}

function siteAlerts(site: SiteT, ctx: EngineContext): string[] {
  const alerts: string[] = [];
  const overdue = siteOverdueDays(site, ctx.today);
  if (overdue > 0) alerts.push("Livraison dépassée de " + plural(overdue, "jour", "jours"));
  if (site.status !== "delivered" && !(site.team?.length)) alerts.push("Aucune équipe affectée");
  if (site.priority === "critique" && site.status !== "delivered") alerts.push("Priorité critique");
  if (site.status === "active" && site.progress === 0) alerts.push("Aucun avancement enregistré");
  return alerts;
}

function siteEntity(site: SiteT, ctx: EngineContext) {
  const overdue = siteOverdueDays(site, ctx.today);
  const delivery = parseDate(site.deliveryAt);
  return {
    id: site.id, kind: "site" as const, name: site.name,
    status: SITE_STATUS_LABEL[site.status] ?? site.status, tone: siteTone(site, overdue),
    progress: Number.isFinite(site.progress) ? clampPercent(site.progress) : undefined,
    manager: site.manager || undefined,
    location: [site.city, site.country].filter(Boolean).join(", ") || undefined,
    dueAt: delivery ? formatDate(delivery) : undefined,
    teamCount: site.team?.length ?? 0,
    nextStep: delivery && site.status !== "delivered" ? (overdue > 0 ? "Livraison prévue le " + formatDate(delivery) + " (dépassée)" : "Livraison prévue le " + formatDate(delivery)) : undefined,
    alerts: siteAlerts(site, ctx),
    href: "/chantiers" as const,
  };
}

function sitesResponse(snapshot: Snapshot, ctx: EngineContext): ArchiResponse {
  const sites = snapshot.sites;
  const actions = [...nav(ctx, "/chantiers", "Ouvrir les chantiers"), ask("map", "Voir sur la carte", "Où sont mes chantiers ?")];
  if (!sites.length) return emptyResponse("sites", "Aucun chantier n'est enregistré dans les données accessibles.", nav(ctx, "/chantiers", "Ouvrir les chantiers"));
  const byStatus = countBy(sites, (site) => site.status);
  const entities = sites.map((site) => siteEntity(site, ctx));
  const attention = entities.filter((entity) => entity.alerts.length > 0);
  const avg = mean(sites.map((site) => site.progress));
  const lateCount = sites.filter((site) => siteOverdueDays(site, ctx.today) > 0).length;
  const noTeam = sites.filter((site) => site.status !== "delivered" && !(site.team?.length)).length;

  const statusParts = (["active", "study", "paused", "delivered"] as const)
    .map((status) => ({ status, n: byStatus.get(status) ?? 0 })).filter((item) => item.n > 0)
    .map((item) => item.n + " " + SITE_STATUS_LABEL[item.status].toLowerCase());
  const summary = "Tu as **" + plural(sites.length, "chantier", "chantiers") + "** : " + statusParts.join(", ") + "." +
    (attention.length ? " " + plural(attention.length, "nécessite", "nécessitent") + " une attention particulière." : " Aucune alerte détectée sur les données renseignées.");
  const worst = attention.slice(0, 2).map((entity) => entity.name);
  const spoken = "Tu as " + plural(sites.length, "chantier", "chantiers") + ", " + (byStatus.get("active") ?? 0) + " actif" + ((byStatus.get("active") ?? 0) > 1 ? "s" : "") + "." +
    (attention.length ? " À surveiller : " + worst.join(" et ") + "." : " Aucune alerte détectée.");

  const sorted = [...entities].sort((a, b) => b.alerts.length - a.alerts.length || a.name.localeCompare(b.name, "fr")).slice(0, 12);
  const blocks: BlockInput[] = [
    { id: "sites-kpi", type: "kpi", source: "computed", items: [
      { label: "Chantiers", value: sites.length, tone: "blue" },
      ...(avg !== null ? [{ label: "Avancement moyen", value: formatPercent(avg), progress: clampPercent(avg) }] : []),
      { label: "Livraison dépassée", value: lateCount, tone: lateCount ? "red" as const : "green" as const },
      { label: "Sans équipe", value: noTeam, tone: noTeam ? "amber" as const : "green" as const },
    ] },
    { id: "sites-cards", type: "entities", source: "recorded", title: "État par chantier", entities: sorted,
      ...(sites.length > sorted.length ? { description: sorted.length + " chantiers affichés sur " + sites.length + ", les plus à surveiller en premier." } : {}) },
  ];
  return finalize({ version: 1, intent: "sites", spoken, summary, blocks, actions, grounded: true });
}

/* ───────────────────────────── projets ───────────────────────────── */

function projectsResponse(snapshot: Snapshot, ctx: EngineContext): ArchiResponse {
  const projects = snapshot.projects;
  const actions = nav(ctx, "/projets", "Ouvrir les projets");
  if (!projects.length) return emptyResponse("projects", "Aucun projet n'est enregistré dans les données accessibles.", actions);
  const byStatus = countBy(projects, (project) => project.status);
  const avg = mean(projects.map((project) => project.progress));
  const late = projects.filter((project) => projectOverdueDays(project, ctx.today) > 0).length;
  const entities = projects.map((project) => {
    const overdue = projectOverdueDays(project, ctx.today);
    const due = parseDate(project.dueAt);
    return {
      id: project.id, kind: "project" as const, name: project.name, code: String(project.code),
      status: PROJECT_STATUS_LABEL[project.status] ?? project.status,
      tone: overdue > 0 ? "red" as const : project.status === "livré" ? "green" as const : "blue" as const,
      progress: Number.isFinite(project.progress) ? clampPercent(project.progress) : undefined,
      manager: project.manager || undefined, location: project.location || undefined,
      dueAt: due ? formatDate(due) : undefined,
      ...(project.budget > 0 ? { budget: project.budget, spent: project.spent } : {}),
      alerts: overdue > 0 ? ["Échéance dépassée de " + plural(overdue, "jour", "jours")] : [],
      href: "/projets" as const,
    };
  }).sort((a, b) => b.alerts.length - a.alerts.length || a.name.localeCompare(b.name, "fr")).slice(0, 12);
  const active = projects.filter((project) => project.status !== "livré").length;
  const summary = "Tu as **" + plural(projects.length, "projet", "projets") + "**, dont " + active + " en cours (hors livrés)." + (late ? " " + plural(late, "a dépassé", "ont dépassé") + " son échéance." : "");
  const spoken = "Tu as " + plural(projects.length, "projet", "projets") + ", dont " + active + " en cours." + (late ? " " + plural(late, "est", "sont") + " en retard sur l'échéance." : "");
  return finalize({ version: 1, intent: "projects", spoken, summary, actions, grounded: true, blocks: [
    { id: "projects-kpi", type: "kpi", source: "computed", items: [
      { label: "Projets", value: projects.length, tone: "blue" },
      { label: "En exécution", value: byStatus.get("exécution") ?? 0 },
      ...(avg !== null ? [{ label: "Avancement moyen", value: formatPercent(avg), progress: clampPercent(avg) }] : []),
      { label: "Échéance dépassée", value: late, tone: late ? "red" as const : "green" as const },
    ] },
    { id: "projects-cards", type: "entities", source: "recorded", title: "Projets", entities },
  ] });
}

/* ───────────────────────────── carte ───────────────────────────── */

function siteMapStatus(site: SiteT, overdue: number) {
  if (site.status === "delivered") return "delivered" as const;
  if (overdue > 0) return "overdue" as const;
  if (site.status === "study") return "planned" as const;
  if (site.priority === "critique") return "at_risk" as const;
  return "in_progress" as const;
}

function mapResponse(snapshot: Snapshot, ctx: EngineContext, question: string): ArchiResponse {
  const actions = nav(ctx, "/chantiers", "Ouvrir les chantiers");
  const located = snapshot.sites.filter(hasValidCoordinates);
  const missing = snapshot.sites.length - located.length;
  if (!snapshot.sites.length) return emptyResponse("map", "Aucun chantier n'est enregistré : il n'y a rien à localiser.", actions);
  if (!located.length) return emptyResponse("map", "Aucun chantier n'a de coordonnées GPS enregistrées. Je ne peux donc pas les placer sur une carte.", actions);

  const points: Array<Record<string, unknown>> = located.map((site) => {
    const overdue = siteOverdueDays(site, ctx.today);
    return { id: site.id, label: site.name, sublabel: [site.city, site.country].filter(Boolean).join(", ") || undefined,
      lat: site.lat, lng: site.lng, status: siteMapStatus(site, overdue), progress: Number.isFinite(site.progress) ? clampPercent(site.progress) : undefined,
      teamCount: site.team?.length ?? 0, kind: "chantier" };
  });
  let teamPoints = 0;
  if (/\b(equipes?|personnes?|collaborateurs?|qui)\b/.test(question) && ctx.canSee("presences")) {
    const today = toIsoDay(ctx.today);
    const names = new Map(snapshot.employees.map((employee) => [employee.id, personName(employee)]));
    for (const record of snapshot.attendances) {
      const lat = Number(record["latitude"]); const lng = Number(record["longitude"]);
      if (String(record["date"] ?? "").slice(0, 10) !== today || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue;
      points.push({ id: "pointage-" + record.id, label: names.get(String(record["employeeId"])) ?? "Collaborateur", sublabel: "Pointage du jour", lat, lng, status: "selection", kind: "pointage" });
      teamPoints += 1;
    }
  }
  const cities = countBy(located, (site) => [site.city, site.country].filter(Boolean).join(", ") || "Localité non renseignée");
  const blocks: BlockInput[] = [{ id: "sites-map", type: "map", source: "recorded", title: "Implantation des chantiers", points: points as never }];
  if (cities.size > 1) {
    const rows = [...cities.entries()].map(([place, count]) => {
      const inPlace = located.filter((site) => ([site.city, site.country].filter(Boolean).join(", ") || "Localité non renseignée") === place);
      return { place, count, progress: mean(inPlace.map((site) => site.progress)) };
    }).sort((a, b) => b.count - a.count);
    blocks.push({ id: "sites-by-place", type: "table", source: "computed", title: "Regroupement géographique",
      columns: [{ key: "place", label: "Localité", kind: "text" }, { key: "count", label: "Chantiers", kind: "number" }, { key: "progress", label: "Avancement moyen", kind: "progress" }],
      rows: rows.map((row) => ({ place: row.place, count: row.count, progress: row.progress === null ? null : Math.round(row.progress) })), pageSize: 6, filters: [] });
  }
  if (missing > 0) blocks.push({ id: "map-missing", type: "notice", source: "missing", tone: "warn", message: plural(missing, "chantier n'a pas", "chantiers n'ont pas") + " de coordonnées GPS valides : " + (missing > 1 ? "ils ne sont" : "il n'est") + " pas affiché" + (missing > 1 ? "s" : "") + " sur la carte." });
  const summary = "**" + plural(located.length, "chantier localisé", "chantiers localisés") + "** sur " + snapshot.sites.length + (cities.size > 1 ? ", répartis sur " + cities.size + " localités" : "") + "." + (teamPoints ? " " + plural(teamPoints, "position d'équipe", "positions d'équipe") + " issue" + (teamPoints > 1 ? "s" : "") + " des pointages du jour." : "");
  const spoken = plural(located.length, "chantier est localisé", "chantiers sont localisés") + " sur la carte." + (missing ? " " + plural(missing, "n'a pas", "n'ont pas") + " de coordonnées." : "");
  return finalize({ version: 1, intent: "map", spoken, summary, blocks, actions, grounded: true });
}

/* ───────────────────────────── budget ───────────────────────────── */

function budgetResponse(snapshot: Snapshot, ctx: EngineContext): ArchiResponse {
  const actions = nav(ctx, "/projets", "Ouvrir les projets");
  const withBudget = snapshot.projects.filter((project) => Number.isFinite(project.budget) && project.budget > 0);
  const without = snapshot.projects.length - withBudget.length;
  if (!snapshot.projects.length) return emptyResponse("budget", "Aucun projet n'est enregistré : aucun budget à analyser.", actions);
  if (!withBudget.length) return emptyResponse("budget", "Aucun budget n'est renseigné dans les " + plural(snapshot.projects.length, "projet", "projets") + ". Je ne peux donc pas calculer de consommation.", actions);

  const total = withBudget.reduce((sum, project) => sum + project.budget, 0);
  const spent = withBudget.reduce((sum, project) => sum + (Number.isFinite(project.spent) ? project.spent : 0), 0);
  const left = total - spent;
  const ratio = (spent / total) * 100;
  const over = withBudget.filter((project) => project.spent > project.budget);
  const rows = [...withBudget].sort((a, b) => b.budget - a.budget).slice(0, 12)
    .map((project) => ({ name: project.name, budget: project.budget, spent: Number.isFinite(project.spent) ? project.spent : 0 }));

  const summary = "Le budget consommé représente **" + formatPercent(ratio) + "** du budget total (" + formatNumber(spent) + " sur " + formatNumber(total) + ")." +
    (over.length ? " " + plural(over.length, "projet dépasse", "projets dépassent") + " son budget." : left >= 0 ? " Il reste " + formatNumber(left) + " disponible." : "");
  const spoken = "Le budget consommé représente " + formatPercent(ratio) + " du budget total." + (over.length ? " " + plural(over.length, "projet dépasse", "projets dépassent") + " son budget." : " Aucun dépassement détecté.");
  const blocks: BlockInput[] = [
    { id: "budget-kpi", type: "kpi", source: "computed", description: "Devise non renseignée dans les données : montants affichés sans unité.", items: [
      { label: "Budget total", value: formatNumber(total), tone: "blue" },
      { label: "Dépensé", value: formatNumber(spent), progress: clampPercent(ratio), tone: ratio > 100 ? "red" : "neutral" },
      { label: left >= 0 ? "Solde" : "Dépassement", value: formatNumber(Math.abs(left)), tone: left >= 0 ? "green" : "red" },
      { label: "Consommé", value: formatPercent(ratio), progress: clampPercent(ratio), tone: ratio > 100 ? "red" : ratio > 85 ? "amber" : "neutral" },
    ] },
    { id: "budget-chart", type: "chart", source: "recorded", kind: "bar", title: "Budget et dépenses par projet", xKey: "name",
      series: [{ key: "budget", label: "Budget" }, { key: "spent", label: "Dépensé" }], data: rows },
  ];
  const insights: Array<Record<string, unknown>> = [];
  for (const project of over.slice(0, 4)) {
    insights.push({ id: "over-" + project.id, kind: "risk", severity: "critical", origin: "computed", title: project.name + " dépasse son budget",
      detail: formatNumber(project.spent) + " dépensés pour " + formatNumber(project.budget) + " prévus (" + formatPercent((project.spent / project.budget) * 100) + ")." });
  }
  if (without > 0) insights.push({ id: "no-budget", kind: "vigilance", severity: "info", origin: "recorded", title: plural(without, "projet sans budget renseigné", "projets sans budget renseigné"), detail: "Ils sont exclus des totaux ci-dessus." });
  if (insights.length) blocks.push({ id: "budget-insights", type: "insights", source: "computed", title: "Points de vigilance", items: insights as never });
  return finalize({ version: 1, intent: "budget", spoken, summary, blocks, actions, grounded: true });
}

/* ───────────────────────────── équipe ───────────────────────────── */

function teamResponse(snapshot: Snapshot, ctx: EngineContext): ArchiResponse {
  const actions = [...nav(ctx, "/employes", "Ouvrir l'équipe"), ...nav(ctx, "/presences", "Voir les présences")];
  const employees = snapshot.employees;
  if (!employees.length) return emptyResponse("team", "Aucun collaborateur n'est enregistré dans les données accessibles.", actions);
  const byStatus = countBy(employees, (employee) => employee.status);
  const active = byStatus.get("active") ?? 0;
  const leave = byStatus.get("leave") ?? 0;
  const noSite = employees.filter((employee) => employee.status === "active" && !employee.site?.trim());
  const sitesNoTeam = snapshot.sites.filter((site) => site.status !== "delivered" && !(site.team?.length));
  const remaining = snapshot.tasks.filter((task) => task.column !== "done");
  const unassigned = remaining.filter((task) => !hasOwner(task)).length;

  const names = new Map(employees.map((employee) => [employee.id, personName(employee)]));
  const load = new Map<string, number>();
  for (const task of remaining) {
    if (!hasOwner(task)) continue;
    const label = (task.assigneeId ? names.get(task.assigneeId) : undefined) ?? task.assignee;
    if (label) load.set(label, (load.get(label) ?? 0) + 1);
  }
  const loadData = [...load.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, tasks]) => ({ name, tasks }));
  const siteCount = new Set(employees.map((employee) => employee.site?.trim()).filter(Boolean)).size;

  const summary = "Ton équipe compte **" + plural(employees.length, "collaborateur", "collaborateurs") + "** : " + active + " actif" + (active > 1 ? "s" : "") + (leave ? ", " + leave + " en congé" : "") +
    (siteCount ? ", répartis sur " + plural(siteCount, "affectation", "affectations") : "") + "." +
    (noSite.length || sitesNoTeam.length || unassigned ? " Quelques points d'organisation sont à vérifier." : " Aucune anomalie d'affectation détectée.");
  const spoken = "Ton équipe compte " + plural(employees.length, "collaborateur", "collaborateurs") + ", dont " + active + " actif" + (active > 1 ? "s" : "") + "." +
    (noSite.length ? " " + plural(noSite.length, "n'a pas", "n'ont pas") + " de chantier affecté." : "") + (unassigned ? " " + plural(unassigned, "tâche n'a pas", "tâches n'ont pas") + " de responsable." : "");

  const blocks: BlockInput[] = [
    { id: "team-kpi", type: "kpi", source: "computed", items: [
      { label: "Collaborateurs", value: employees.length, tone: "blue" },
      { label: "Actifs", value: active, tone: "green" },
      { label: "En congé", value: leave },
      { label: "Sans affectation", value: noSite.length, tone: noSite.length ? "amber" : "green" },
    ] },
  ];
  if (loadData.length) blocks.push({ id: "team-load", type: "chart", source: "computed", kind: "bar", title: "Tâches restantes par responsable", xKey: "name", series: [{ key: "tasks", label: "Tâches restantes" }], data: loadData });
  const insights: Array<Record<string, unknown>> = [];
  if (noSite.length) insights.push({ id: "no-site", kind: "anomaly", severity: "warn", origin: "computed", title: plural(noSite.length, "collaborateur actif sans chantier", "collaborateurs actifs sans chantier"), detail: noSite.slice(0, 4).map(personName).join(", ") + (noSite.length > 4 ? "…" : "") });
  if (sitesNoTeam.length) insights.push({ id: "site-no-team", kind: "anomaly", severity: "warn", origin: "computed", title: plural(sitesNoTeam.length, "chantier sans équipe", "chantiers sans équipe"), detail: sitesNoTeam.slice(0, 4).map((site) => site.name).join(", ") + (sitesNoTeam.length > 4 ? "…" : "") });
  if (unassigned) insights.push({ id: "tasks-no-owner", kind: "vigilance", severity: "warn", origin: "computed", title: plural(unassigned, "tâche restante sans responsable", "tâches restantes sans responsable") });
  if (insights.length) blocks.push({ id: "team-insights", type: "insights", source: "computed", title: "Anomalies d'organisation", items: insights as never });
  blocks.push({ id: "team-table", type: "table", source: "recorded", title: "Collaborateurs", columns: [
    { key: "name", label: "Nom", kind: "text" }, { key: "role", label: "Fonction", kind: "text" }, { key: "department", label: "Département", kind: "text" },
    { key: "site", label: "Chantier", kind: "text" }, { key: "status", label: "Statut", kind: "status" } ],
  rows: employees.map((employee) => ({ id: employee.id, name: personName(employee), role: employee.role || "Non renseignée", department: employee.department, site: employee.site?.trim() || "Non affecté", status: EMPLOYEE_STATUS_LABEL[employee.status] ?? employee.status })),
  pageSize: 8, filters: ["department", "status"] });
  return finalize({ version: 1, intent: "team", spoken, summary, blocks, actions, grounded: true });
}

/* ───────────────────────────── présences ───────────────────────────── */

function presenceResponse(snapshot: Snapshot, ctx: EngineContext): ArchiResponse {
  const actions = nav(ctx, "/presences", "Ouvrir les présences");
  const today = toIsoDay(ctx.today);
  const todays = snapshot.attendances.filter((record) => String(record["date"] ?? "").slice(0, 10) === today);
  const names = new Map(snapshot.employees.map((employee) => [employee.id, personName(employee)]));
  if (!todays.length) {
    const dates = snapshot.attendances.map((record) => String(record["date"] ?? "").slice(0, 10)).filter(Boolean).sort();
    const last = dates[dates.length - 1];
    const lastDate = last ? parseDate(last) : null;
    return emptyResponse("presence", "Aucun pointage n'est enregistré aujourd'hui." + (lastDate ? " Le dernier pointage disponible date du " + formatDate(lastDate) + "." : ""), actions);
  }
  const statusOf = (record: Record<string, unknown>) => String(record["status"] ?? "");
  const present = todays.filter((record) => statusOf(record) === "present").length;
  const late = todays.filter((record) => statusOf(record) === "late").length;
  const absent = todays.filter((record) => statusOf(record) === "absent").length;
  const justified = todays.filter((record) => statusOf(record) === "justified").length;
  const activeStaff = snapshot.employees.filter((employee) => employee.status === "active").length;
  const summary = "**" + (present + late) + " pointage" + (present + late > 1 ? "s" : "") + "** de présence aujourd'hui" + (late ? " dont " + late + " en retard" : "") + (absent ? ", " + plural(absent, "absent", "absents") : "") + "." + (activeStaff ? " Effectif actif : " + activeStaff + "." : "");
  const spoken = (present + late) + " collaborateur" + (present + late > 1 ? "s ont" : " a") + " pointé aujourd'hui" + (late ? ", dont " + late + " en retard" : "") + (absent ? ", et " + plural(absent, "est absent", "sont absents") : "") + ".";
  const rows = todays.map((record) => ({
    id: record.id, name: names.get(String(record["employeeId"])) ?? "Collaborateur inconnu", site: String(record["site"] ?? "") || "Non renseigné",
    checkIn: typeof record["checkIn"] === "string" ? record["checkIn"] : "", checkOut: typeof record["checkOut"] === "string" ? record["checkOut"] : "",
    status: ATTENDANCE_STATUS_LABEL[statusOf(record)] ?? statusOf(record),
  }));
  return finalize({ version: 1, intent: "presence", spoken, summary, actions, grounded: true, blocks: [
    { id: "presence-kpi", type: "kpi", source: "computed", description: "Selon tes droits d'accès aux pointages.", items: [
      { label: "Présents", value: present + late, tone: "green", detail: activeStaff ? "sur " + activeStaff + " actifs" : undefined, ...(activeStaff ? { progress: clampPercent(((present + late) / activeStaff) * 100) } : {}) },
      { label: "En retard", value: late, tone: late ? "amber" : "green" },
      { label: "Absents", value: absent, tone: absent ? "red" : "green" },
      { label: "Justifiés", value: justified },
    ] },
    { id: "presence-table", type: "table", source: "recorded", title: "Pointages du jour", columns: [
      { key: "name", label: "Collaborateur", kind: "text" }, { key: "site", label: "Chantier", kind: "text" },
      { key: "checkIn", label: "Arrivée", kind: "text" }, { key: "checkOut", label: "Départ", kind: "text" }, { key: "status", label: "Statut", kind: "status" } ],
    rows, pageSize: 8, filters: ["status"] },
  ] });
}

/* ───────────────────────────── retards ───────────────────────────── */

function delaysResponse(snapshot: Snapshot, ctx: EngineContext): ArchiResponse {
  const actions = [...nav(ctx, "/chantiers", "Ouvrir les chantiers"), ...nav(ctx, "/taches", "Ouvrir les tâches")];
  const lateSites = ctx.canSee("chantiers") ? snapshot.sites.filter((site) => siteOverdueDays(site, ctx.today) > 0) : [];
  const lateTasks = ctx.canSee("taches") ? snapshot.tasks.filter((task) => taskOverdueDays(task, ctx.today) > 0) : [];
  const lateProjects = ctx.canSee("projets") ? snapshot.projects.filter((project) => projectOverdueDays(project, ctx.today) > 0) : [];
  const undatedSites = snapshot.sites.filter((site) => site.status !== "delivered" && !parseDate(site.deliveryAt)).length;
  const undatedTasks = snapshot.tasks.filter((task) => task.column !== "done" && !parseDate(task.dueAt)).length;

  if (!lateSites.length && !lateTasks.length && !lateProjects.length) {
    const gaps = [undatedSites && plural(undatedSites, "chantier", "chantiers"), undatedTasks && plural(undatedTasks, "tâche", "tâches")].filter(Boolean).join(" et ");
    const message = "Aucun retard n'est détecté sur les échéances renseignées." + (gaps ? " Attention : " + gaps + " n'ont pas de date d'échéance, ils ne peuvent donc pas être évalués." : "");
    return emptyResponse("delays", message, actions);
  }
  const parts = [lateSites.length && plural(lateSites.length, "chantier", "chantiers"), lateProjects.length && plural(lateProjects.length, "projet", "projets"), lateTasks.length && plural(lateTasks.length, "tâche", "tâches")].filter(Boolean) as string[];
  const summary = "**" + parts.join(", ") + "** " + (lateSites.length + lateProjects.length + lateTasks.length > 1 ? "ont dépassé" : "a dépassé") + " leur échéance.";
  const spoken = "Retards détectés : " + parts.join(", ") + "." + (lateSites.length ? " Le plus en retard : " + [...lateSites].sort((a, b) => siteOverdueDays(b, ctx.today) - siteOverdueDays(a, ctx.today))[0]?.name + "." : "");

  const blocks: BlockInput[] = [{ id: "delays-kpi", type: "kpi", source: "computed", items: [
    ...(ctx.canSee("chantiers") ? [{ label: "Chantiers en retard", value: lateSites.length, tone: lateSites.length ? "red" as const : "green" as const }] : []),
    ...(ctx.canSee("projets") ? [{ label: "Projets en retard", value: lateProjects.length, tone: lateProjects.length ? "red" as const : "green" as const }] : []),
    ...(ctx.canSee("taches") ? [{ label: "Tâches en retard", value: lateTasks.length, tone: lateTasks.length ? "red" as const : "green" as const }] : []),
  ] }];
  if (lateSites.length) blocks.push({ id: "delays-sites", type: "entities", source: "recorded", title: "Chantiers concernés", entities: lateSites.sort((a, b) => siteOverdueDays(b, ctx.today) - siteOverdueDays(a, ctx.today)).slice(0, 8).map((site) => siteEntity(site, ctx)) });
  if (lateTasks.length) {
    const rows = taskRows(lateTasks, snapshot, ctx).sort((a, b) => b.overdueDays - a.overdueDays).map((row) => ({ ...row, late: row.overdueDays }));
    blocks.push({ id: "delays-tasks", type: "table", source: "recorded", title: "Tâches en retard", columns: [
      { key: "title", label: "Tâche", kind: "text" }, { key: "project", label: "Projet", kind: "text" }, { key: "assignee", label: "Responsable", kind: "text" },
      { key: "dueAt", label: "Échéance", kind: "date" }, { key: "late", label: "Jours de retard", kind: "number" } ],
    rows, pageSize: 6, filters: [] });
  }
  const insights: Array<Record<string, unknown>> = [];
  const lateNoOwner = lateTasks.filter((task) => !hasOwner(task)).length;
  if (lateNoOwner) insights.push({ id: "rec-owner", kind: "recommendation", severity: "warn", origin: "computed", title: "Affecter un responsable", detail: plural(lateNoOwner, "tâche en retard n'a", "tâches en retard n'ont") + " personne d'assigné." });
  if (lateSites.some((site) => !(site.team?.length))) insights.push({ id: "rec-team", kind: "recommendation", severity: "warn", origin: "computed", title: "Affecter une équipe", detail: "Au moins un chantier en retard n'a aucune équipe affectée." });
  if (undatedSites + undatedTasks > 0) insights.push({ id: "gap-dates", kind: "vigilance", severity: "info", origin: "recorded", title: "Dates manquantes", detail: [undatedSites && plural(undatedSites, "chantier", "chantiers"), undatedTasks && plural(undatedTasks, "tâche", "tâches")].filter(Boolean).join(" et ") + " sans échéance : retard non évaluable." });
  if (insights.length) blocks.push({ id: "delays-insights", type: "insights", source: "computed", title: "Analyse", items: insights as never });
  return finalize({ version: 1, intent: "delays", spoken, summary, blocks, actions, grounded: true });
}

/* ───────────────────────────── échéances ───────────────────────────── */

function timelineResponse(snapshot: Snapshot, ctx: EngineContext): ArchiResponse {
  const actions = nav(ctx, "/calendrier", "Ouvrir le calendrier");
  const today = dayStart(ctx.today);
  type Entry = { id: string; title: string; date: Date; detail: string };
  const entries: Entry[] = [];
  if (ctx.canSee("taches")) for (const task of snapshot.tasks) {
    const date = parseDate(task.dueAt);
    if (task.column !== "done" && date) entries.push({ id: "task-" + task.id, title: task.title, date, detail: "Tâche · " + projectNameOf(task, snapshot) + " · " + (hasOwner(task) ? task.assignee : "sans responsable") });
  }
  if (ctx.canSee("chantiers")) for (const site of snapshot.sites) {
    const date = parseDate(site.deliveryAt);
    if (site.status !== "delivered" && date) entries.push({ id: "site-" + site.id, title: "Livraison — " + site.name, date, detail: "Chantier · avancement " + formatPercent(site.progress) });
  }
  if (ctx.canSee("projets")) for (const project of snapshot.projects) {
    const date = parseDate(project.dueAt);
    if (project.status !== "livré" && date) entries.push({ id: "project-" + project.id, title: "Échéance — " + project.name, date, detail: "Projet · avancement " + formatPercent(project.progress) });
  }
  for (const event of snapshot.events) {
    const date = parseDate(event.date);
    if (date && (event.kind === "échéance" || event.kind === "réunion")) entries.push({ id: "event-" + event.id, title: event.title, date, detail: (event.kind === "réunion" ? "Réunion" : "Échéance") + (event.detail ? " · " + event.detail : "") });
  }
  if (!entries.length) return emptyResponse("timeline", "Aucune échéance datée n'est enregistrée dans les données accessibles.", actions);

  entries.sort((a, b) => a.date.getTime() - b.date.getTime());
  const lateEntries = entries.filter((entry) => entry.date < today);
  const next30 = entries.filter((entry) => entry.date >= today && daysBetween(today, entry.date) <= 30);
  const upcoming = (next30.length ? next30 : entries.filter((entry) => entry.date >= today).slice(0, 8));
  const shown = [...lateEntries.slice(-5), ...upcoming].slice(0, 15);
  if (!shown.length) return emptyResponse("timeline", "Aucune échéance à venir : les " + plural(entries.length, "échéance enregistrée est", "échéances enregistrées sont") + " déjà passée" + (entries.length > 1 ? "s" : "") + ".", actions);

  const items = shown.map((entry) => {
    const delta = daysBetween(today, entry.date);
    return { id: entry.id, title: entry.title, date: formatDate(entry.date), detail: entry.detail + (delta < 0 ? " · en retard de " + plural(-delta, "jour", "jours") : delta === 0 ? " · aujourd'hui" : " · dans " + plural(delta, "jour", "jours")),
      status: delta < 0 ? "late" as const : delta <= 7 ? "active" as const : "upcoming" as const };
  });
  const summary = "**" + plural(upcoming.length, "échéance", "échéances") + "** " + (next30.length ? "dans les 30 prochains jours" : "à venir") + (lateEntries.length ? ", et " + plural(lateEntries.length, "échéance dépassée", "échéances dépassées") : "") + ".";
  const first = upcoming[0];
  const spoken = plural(upcoming.length, "échéance", "échéances") + (next30.length ? " dans les 30 prochains jours" : " à venir") + (lateEntries.length ? ", et " + plural(lateEntries.length, "est dépassée", "sont dépassées") : "") + (first ? ". La prochaine : " + first.title + ", le " + formatDate(first.date) + "." : ".");
  return finalize({ version: 1, intent: "timeline", spoken, summary, actions, grounded: true, blocks: [
    { id: "timeline", type: "timeline", source: "recorded", title: "Échéances", orientation: "vertical", items },
  ] });
}
