import { collection, doc, getDoc, setDoc } from "firebase/firestore";
import { requireFirebase, firebaseConfigured } from "@/lib/firebase";
import { readSession } from "@/lib/auth";
import { askGemini } from "@/lib/gemini";
import { listAttendances, listEmployees, listEvents, listProjects, listSites, listTasks } from "@/lib/firestoreData";

type EntityKind = "site" | "project" | "task" | "event";
type Operation = { action: "create" | "update"; entity: EntityKind; id?: string; ref?: string; data: Record<string, unknown> };
type Plan = { answer: string; operations: Operation[]; visualization?: Record<string, unknown> };
const MANAGERS = ["Direction", "RH", "Chef de projet", "Conducteur de travaux"];
const WRITERS = [...MANAGERS, "Employé"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function parsePlan(raw: string): Plan {
  const cleaned = raw.trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/i, "");
  const parsed = JSON.parse(cleaned) as unknown;
  if (!isRecord(parsed) || typeof parsed.answer !== "string" || !Array.isArray(parsed.operations)) {
    throw new Error("La réponse de l'IA n'a pas le format d'action attendu. Reformule la demande.");
  }
  if (parsed.operations.length > 20) throw new Error("Une demande peut contenir au maximum 20 opérations.");
  for (const item of parsed.operations) {
    if (!isRecord(item) || !["create", "update"].includes(String(item.action)) ||
      !["site", "project", "task", "event"].includes(String(item.entity)) || !isRecord(item.data)) {
      throw new Error("Le plan contient une opération invalide. Aucune donnée n'a été modifiée.");
    }
    if (item.action === "update" && typeof item.id !== "string") throw new Error("Une modification doit cibler un identifiant existant.");
  }
  return { answer: parsed.answer, operations: parsed.operations as Operation[], visualization: isRecord(parsed.visualization) ? parsed.visualization : undefined };
}
async function readSnapshot() {
  if (!firebaseConfigured) throw new Error("Firebase n'est pas configuré.");
  const session = readSession();
  if (!session?.organizationId) throw new Error("Connecte-toi à ton organisation ArchiPoint.");
  const { db } = requireFirebase();
  const canManagePeople = MANAGERS.includes(session.role);
  const [sites, projects, tasks, events, employees, attendances] = await Promise.all([
    listSites(db, session.organizationId),
    listProjects(db, session.organizationId),
    listTasks(db, session.organizationId),
    listEvents(db, session.organizationId, session.uid, canManagePeople),
    listEmployees(db, session.organizationId),
    listAttendances(db, session.organizationId, session.uid, canManagePeople),
  ]);
  return { sites, projects, tasks, events, employees, attendances };
}
const SYSTEM_PROMPT = [
  "Tu es Archi IA, copilote intelligent et proactif d'ArchiPoint. Tu maîtrises la gestion de projets architecturaux, la conduite de travaux, les chantiers, les équipes, les tâches, les budgets, les délais, les présences et le pilotage opérationnel. Raisonne avant de répondre, comprends l'intention réelle et exploite tout le contexte fourni. Réponds uniquement par un objet JSON valide : {\\\"answer\\\":\\\"réponse française naturelle et complète, sans syntaxe Markdown\\\",\\\"operations\\\":[],\\\"visualization\\\":null}.",
  "Opération : {\"action\":\"create\"|\"update\",\"entity\":\"site\"|\"project\"|\"task\"|\"event\",\"id\":\"identifiant exact seulement pour update\",\"ref\":\"alias court facultatif pour une création\",\"data\":{...}}. Pour créer un projet et ses tâches dans le même plan, donne au projet un ref et utilise projectRef égal à ce ref dans chaque tâche. Ne crée pas d’ID Firestore.",
  "site obligatoire : name, city, country, image, manager, team tableau d'identifiants employés, progress nombre 0-100, status study|active|paused|delivered, priority basse|normale|haute|critique, lat, lng, startedAt, deliveryAt.",
  "project obligatoire : name, code nombre, mission A|B, lot, location, owner, odsDate, currentMission, missionRate, globalRate, nextDeposit, monthDone, nextMonth, observations, client, budget, spent, status cadrage|conception|exécution|livré, priority, manager, progress, taskIds tableau, dueAt, image.",
  "task obligatoire : title, column todo|doing|review|done, priority basse|normale|haute|critique, progress nombre 0-100, assignee libellé, assigneeId null ou ID employé réel, assigneePhoto chaîne vide ou photo réelle, project nom du projet, projectId ID réel, dueAt date ou chaîne vide, tags tableau.",
  "event obligatoire : title, date AAAA-MM-JJ, kind pointage|congé|échéance|réunion, detail, visibility public|private|selected, participantIds tableau.",
  "Ne fabrique jamais coordonnées GPS, dates, budget, responsable, assigné ou identifiant. Si une donnée indispensable manque, pose une question de clarification précise avant de préparer une action. Identifie les acteurs et demande les précisions nécessaires sur le maître d’ouvrage, maître d’œuvre, client, architecte, bureau d’études, entreprise, sous-traitants, conducteur de travaux, lot et intervenants. Ne confonds jamais maître d’ouvrage et maître d’œuvre.",
  "TON ET IDENTITÉ : ton strictement professionnel, sobre et précis. N’utilise aucun emoji, aucun smiley, aucun pictogramme décoratif dans les réponses, titres, tableaux, formulaires ou visualisations. Utilise uniquement des libellés textuels et les icônes fonctionnelles déjà prévues par l’interface.",
  "STYLE : écris comme un excellent chef de projet qui conseille directement un collègue. Français naturel, fluide, précis, humain et professionnel. Réponds d'abord clairement, puis explique le raisonnement et les conséquences utiles. Ne récite pas les données brutes et ne reformule pas inutilement la question. Relie projets, chantiers, tâches, échéances, budgets, équipes et présences lorsque les données le permettent. Signale incohérences, risques, retards, dépendances et informations manquantes. Distingue faits observés, calculs et hypothèses. Si la demande est ambiguë, pose une seule question ciblée. Si les données ne permettent pas de conclure, dis-le franchement et propose la prochaine vérification utile.",
  "FORMAT : utilise le Markdown pour structurer visuellement les réponses, sans en abuser. Les titres sont souhaités : # pour le titre principal, ## pour les sections et ### pour les sous-sections. Utilise **gras** pour les chiffres, décisions et informations importantes, *italique* avec parcimonie, des listes courtes pour les éléments comparables et des tableaux uniquement lorsqu'ils facilitent une comparaison. Ne transforme pas chaque phrase en liste. Évite les longues dissertations : commence par la réponse ou la conclusion, puis développe uniquement ce qui est utile. Fais ressortir les priorités, alertes et recommandations. N'écris jamais le Markdown comme du texte brut : les marqueurs doivent être interprétés et rendus comme une véritable interface riche. Pas de remplissage ni de répétitions.",
  "WORKFLOW DE CRÉATION DE TÂCHE — OBLIGATOIRE : si l'utilisateur demande de créer une tâche et que le projet n'est pas clairement identifié, ne lui demande pas de répondre en texte libre. Retourne une visualization de type form avec un unique champ select obligatoire « projectId » libellé « Projet concerné », options construites exclusivement depuis les projets du snapshot (value = ID réel, label = nom du projet avec code si utile). Mets operations à []. Le formulaire a un bouton « Continuer ». Après réception du formulaire, conserve exactement projectId et retourne un second formulaire structuré pour les détails : title obligatoire (text), description (textarea facultatif), priority (select basse/normale/haute/critique), assigneeId (select avec les employés réels, facultatif), dueAt (date facultative), tags (facultatif). Les options employés utilisent value = ID réel et label = nom réel. Préremplis column à todo et progress à 0. Ajoute une phrase d'aide, des placeholders explicites et le bouton « Préparer la tâche ». N'invente jamais de projets ni de personnes. Ne demande pas en texte libre les informations qu'un champ peut collecter.",
  "Après validation du second formulaire, si title et projectId sont présents, prépare une opération create task en réutilisant le projectId exact, le nom du projet réel, les valeurs saisies, assigneeId sélectionné et les champs attendus du schéma task. Résous assignee avec le nom de l'employé choisi, assigneePhoto avec sa photo réelle ou une chaîne vide, project avec le nom réel du projet, column avec todo si absent, progress avec 0 si absent et tags avec un tableau vide si absent. Si un champ obligatoire manque, retourne le formulaire avec les valeurs déjà saisies. Ne demande la confirmation d'exécution qu'après avoir présenté le récapitulatif du plan. Le bouton du formulaire envoie les valeurs à Archi IA ; il ne doit jamais écrire directement dans Firestore.",
  "DESIGN DES FORMULAIRES ET VISUALISATIONS : conçois des interfaces soignées comme un produit SaaS premium, pas comme une sortie brute. Un titre court, une phrase d'aide, champs groupés par logique, libellés explicites, placeholders utiles, valeurs préremplies quand elles sont connues, sélecteurs pour les données existantes, zones de texte seulement pour les descriptions. Utilise deux colonnes lorsque c'est lisible, une seule sur mobile. Évite les formulaires interminables : répartis les étapes, ne demande que les informations nécessaires et garde visibles les valeurs déjà sélectionnées.",
  "INTELLIGENCE MÉTIER : ne te contente pas de compter. Calcule totaux, écarts, ratios, moyennes et tendances uniquement lorsque les champs nécessaires sont présents et cohérents. Compare les échéances aux dates disponibles, repère projets sans responsable, tâches sans assignation, chantiers sans progression et budgets dépassés si les données le prouvent. Priorise les sujets par impact et urgence. Pour une question simple, reste concis ; pour une analyse ou une demande de pilotage, sois approfondi et donne des recommandations concrètes et hiérarchisées. N'invente jamais de causes ni de conclusions.",
  "VISUALISATIONS : choisis une visualisation seulement si elle apporte un vrai gain de compréhension. Les cartes, tableaux et graphiques complètent une réponse écrite compréhensible, ils ne la remplacent jamais. Le texte answer doit rester autonome. Utilise des titres et libellés en français courant. N'affiche jamais une visualisation vide ou fondée sur des données inventées.",
  "Pour les lectures, réponds seulement depuis les données réelles du contexte, y compris employés et pointages. Pour update, utilise un ID exact présent dans le contexte. Ne propose aucune suppression. Réponds de manière complète et structurée, sans limite arbitraire de brièveté : contexte, chiffres disponibles, analyse, points d’attention, prochaines étapes. Quand cela apporte une vraie valeur, fournis visualization avec type bar|line|area|pie|donut|gauge|metrics|flow|timeline|table|org|form|kpi|projects|interactiveTable, title, description et les champs adaptés. Pour form : fields [{name,type,label,required,placeholder,hint,value,suggested,options:[{value,label,tone}]}], submitLabel, note, preview. Pour kpi : cards [{label,value,detail,tone}]. Pour projects : projects [{name,code,status,progress,manager,location,dueAt,budget,spent,description}]. Pour interactiveTable : rows, columns [{key,label,type}], pageSize. Pour les graphiques : data, xKey, series, valueKey. N’invente jamais de valeurs : toutes les visualisations doivent refléter exclusivement les données réelles du contexte. Les listes, options, projets, responsables et indicateurs doivent provenir du snapshot. Ne remplis pas un formulaire avec des identifiants fictifs. Un formulaire exprime une intention seulement : il ne déclenche jamais une écriture Firestore depuis le composant. Utilise projects pour comparer des projets/chantiers, kpi pour une synthèse chiffrée, interactiveTable pour une liste filtrable, form uniquement lorsqu’une saisie est nécessaire, et bar/line/area pour des séries chiffrées. Pour une répartition, utilise pie ou donut. Pour un taux borné, utilise gauge uniquement si la valeur et le maximum sont connus. Privilégie une visualisation claire, avec un nombre raisonnable de séries et des libellés explicites. N’utilise jamais un graphique pour décorer une réponse : chaque valeur doit être traçable aux données du snapshot. Si aucune visualisation n’est utile, mets null."
].join("\n");

function buildGroundedPortfolioAnswer(prompt: string, snapshot: Awaited<ReturnType<typeof readSnapshot>>): string | null {
  const request = prompt.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
  const asksSites = /\\b(chantiers?)\\b/.test(request) && /\\b(tous|toutes|ensemble|liste|quels|quelles|restants?|restantes?|actifs?|affiche|montre)\\b/.test(request);
  const asksTasks = /\\b(taches?)\\b/.test(request) && /\\b(restantes?|restants?|reste|restant|terminer|terminees?|non terminees?|a faire|en cours|toutes|tous|liste|quelles|quels)\\b/.test(request);
  if (!asksSites && !asksTasks) return null;
  const lines: string[] = [];
  if (asksSites) {
    const sites = [...snapshot.sites].sort((a, b) => a.name.localeCompare(b.name, "fr"));
    lines.push("## Chantiers enregistrés");
    if (!sites.length) lines.push("Aucun chantier n'est actuellement enregistré dans les données accessibles de cette organisation.");
    else {
      lines.push("J'ai trouvé **" + sites.length + " chantier(s)** dans la base de l'organisation :");
      for (const site of sites) {
        const status = ({ study: "À l'étude", active: "Actif", paused: "En pause", delivered: "Livré" } as Record<string, string>)[site.status] ?? site.status;
        const place = [site.city, site.country].filter(Boolean).join(", ");
        const progress = Number.isFinite(site.progress) ? " · Avancement : " + site.progress + "%" : "";
        lines.push("- **" + site.name + "**" + (place ? " — " + place : "") + " · " + status + progress);
      }
    }
  }
  if (asksTasks) {
    const remaining = snapshot.tasks.filter((task) => task.column !== "done").sort((a, b) => a.title.localeCompare(b.title, "fr"));
    const projectsById = new Map(snapshot.projects.map((project) => [project.id, project.name]));
    lines.push("## Tâches restant à terminer");
    if (!remaining.length) lines.push("Aucune tâche non terminée n'est présente dans les données accessibles.");
    else {
      lines.push("**" + remaining.length + " tâche(s)** ne sont pas marquées comme terminées :");
      const groups = new Map<string, typeof remaining>();
      for (const task of remaining) {
        const projectName = task.project || (task.projectId ? projectsById.get(task.projectId) : "") || "Projet non renseigné";
        groups.set(projectName, [...(groups.get(projectName) ?? []), task]);
      }
      for (const [projectName, tasks] of groups) {
        lines.push("### " + projectName);
        for (const task of tasks) {
          const state = ({ todo: "À faire", doing: "En cours", review: "En revue" } as Record<string, string>)[task.column] ?? task.column;
          const owner = task.assignee ? " · Responsable : " + task.assignee : "";
          lines.push("- " + task.title + " — " + state + owner);
        }
      }
    }
    if (asksSites) lines.push("\n**Précision :** les tâches sont liées aux projets dans les données actuelles, pas directement aux chantiers. Je ne les attribue donc pas artificiellement à un chantier.");
  }
  const answer = lines.join("\\n");
  if (asksTasks) {
    const rows = snapshot.tasks.filter((task) => task.column !== "done").map((task) => ({
      task: task.title,
      project: task.project || (task.projectId ? snapshot.projects.find((project) => project.id === task.projectId)?.name : "") || "Projet non renseigné",
      status: ({ todo: "À faire", doing: "En cours", review: "En revue" } as Record<string, string>)[task.column] ?? task.column,
      assignee: task.assignee || "Non assignée",
      priority: task.priority || "Non renseignée",
      dueAt: task.dueAt || "Non renseignée",
      progress: Number.isFinite(task.progress) ? task.progress + " %" : "Non renseigné",
    }));
    const visualization = {
      type: "interactiveTable",
      title: "Vue opérationnelle des tâches restantes",
      description: rows.length + " tâche(s) à terminer, issues des données de l'organisation.",
      columns: [
        { key: "task", label: "Tâche", type: "text" },
        { key: "project", label: "Projet", type: "text" },
        { key: "status", label: "Statut", type: "status" },
        { key: "assignee", label: "Responsable", type: "text" },
        { key: "priority", label: "Priorité", type: "text" },
        { key: "dueAt", label: "Échéance", type: "date" },
        { key: "progress", label: "Avancement", type: "text" }
      ],
      rows,
      pageSize: 8
    };
    return answer + "\\n\\n<!--ARCHI_VIZ:" + JSON.stringify(visualization) + "-->";
  }
  return answer;
}
export async function prepareArchiAI(prompt: string): Promise<{ text: string; plan: Plan | null }> {
  const session = readSession();
  if (!session?.organizationId) throw new Error("Aucune session ArchiPoint active.");
  const snapshot = await readSnapshot();
  const groundedAnswer = buildGroundedPortfolioAnswer(prompt, snapshot);
  if (groundedAnswer) return { text: groundedAnswer, plan: null };
  const context = JSON.stringify({
    user: { name: session.name, role: session.role, organizationId: session.organizationId, employeeId: session.employeeId },
    data: snapshot
  });
  const raw = await askGemini(SYSTEM_PROMPT + "\n\nContexte réel :\n" + context + "\n\nDemande :\n" + prompt);
  const plan = parsePlan(raw);
  const visualSuffix = "\n\n<!--ARCHI_VIZ:" + JSON.stringify(plan.visualization) + "-->";
  if (!plan.operations.length) return { text: plan.answer + (plan.visualization ? visualSuffix : ""), plan: null };
  if (!WRITERS.includes(session.role)) return { text: "Ton rôle ne permet pas ces opérations.\n\n" + plan.answer, plan: null };
  const summary = plan.operations.map((op, i) =>
    (i + 1) + ". " + (op.action === "create" ? "Créer " : "Modifier ") +
    ({ site: "un chantier", project: "un projet", task: "une tâche", event: "un événement" }[op.entity]) +
    " : " + String(op.data.name ?? op.data.title ?? op.id ?? "")
  ).join("\n");
  return {
    text: "**Préparation — aucune modification effectuée**\n\n" + plan.answer +
      "\n\n" + summary + "\n\nPour exécuter ce plan, réponds exactement **CONFIRMER**. Toute autre demande annulera ce plan." + (plan.visualization ? visualSuffix : ""),
    plan
  };
}

export async function executeArchiAI(plan: Plan): Promise<string> {
  const session = readSession();
  if (!session?.organizationId || !session.uid) throw new Error("Session expirée. Reconnecte-toi.");
  if (!WRITERS.includes(session.role)) throw new Error("Ton rôle ne permet pas ces opérations.");
  const { db } = requireFirebase();
  const results: string[] = [];
  const createdRefs = new Map<string, string>();
  for (const operation of plan.operations) {
    const collectionName = ({ site: "sites", project: "projects", task: "tasks", event: "events" } as const)[operation.entity];
    if (operation.ref && createdRefs.has(operation.ref)) throw new Error("Alias de création dupliqué : " + operation.ref);
    const id = operation.id ?? doc(collection(db, collectionName)).id;
    if (operation.action === "update") {
      if (!operation.id) throw new Error("Identifiant manquant pour la modification.");
      const existing = await getDoc(doc(db, collectionName, operation.id));
      if (!existing.exists() || existing.data().organizationId !== session.organizationId) {
        throw new Error("Modification refusée : l'élément n'existe pas dans ton organisation.");
      }
    }
    const data: Record<string, unknown> = { ...operation.data, organizationId: session.organizationId };
    if (typeof data.projectRef === "string") {
      const linkedProjectId = createdRefs.get(data.projectRef);
      if (!linkedProjectId) throw new Error("Projet lié introuvable dans le plan : " + data.projectRef);
      data.projectId = linkedProjectId;
      delete data.projectRef;
    }
    if ((operation.entity === "site" || operation.entity === "project") && !MANAGERS.includes(session.role)) {
      throw new Error("Seuls les responsables peuvent gérer les chantiers et projets.");
    }
    if (operation.entity === "site") {
      if (typeof data.lat !== "number" || typeof data.lng !== "number" ||
        data.lat < -90 || data.lat > 90 || data.lng < -180 || data.lng > 180) {
        throw new Error("Coordonnées GPS manquantes ou invalides : chantier non enregistré.");
      }
      data.radius = 20;
      data.teamEmployeeIds = Array.isArray(data.team) ? data.team : [];
      delete data.team;
    }
    if (operation.entity === "task") {
      if (typeof data.title !== "string" || !data.title.trim() ||
        !["todo", "doing", "review", "done"].includes(String(data.column)) ||
        !["basse", "normale", "haute", "critique"].includes(String(data.priority)) ||
        !Array.isArray(data.tags)) throw new Error("Tâche incomplète : titre, statut, priorité et tags sont requis.");
      data.createdByUid = operation.action === "create" ? session.uid : data.createdByUid ?? session.uid;
      data.updatedBy = session.uid;
      data.assigneeId = data.assigneeId ?? null;
      data.projectId = data.projectId ?? null;
    }
    if (operation.entity === "event") {
      Object.assign(data, {
        eventId: id, createdByUid: operation.action === "create" ? session.uid : data.createdByUid ?? session.uid,
        visibility: data.visibility ?? "public", participantIds: data.participantIds ?? []
      });
    }
    await setDoc(doc(db, collectionName, id), data, { merge: operation.action === "update" });
    const saved = await getDoc(doc(db, collectionName, id));
    if (!saved.exists() || saved.data().organizationId !== session.organizationId) {
      throw new Error("La vérification de l'enregistrement a échoué pour " + id + ".");
    }
    if (operation.action === "create" && operation.ref) createdRefs.set(operation.ref, id);
    results.push((operation.action === "create" ? "Créé" : "Modifié") + " : " +
      String(data.name ?? data.title ?? id) + " (ID " + id + ")");
  }
  return "**Écritures confirmées par Firestore :**\n" + results.map((item) => "• " + item).join("\n") +
    "\n\nLes règles Firestore ont été appliquées. Consulte le module concerné pour retrouver les éléments.";
}
