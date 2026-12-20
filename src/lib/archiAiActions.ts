import { collection, doc, getDoc, writeBatch } from "firebase/firestore";
import { requireFirebase, firebaseConfigured } from "@/lib/firebase";
import { readSession } from "@/lib/auth";
import { askGemini } from "@/lib/gemini";
import { listAttendances, listEmployees, listEvents, listProjects, listSites, listTasks } from "@/lib/firestoreData";
import { canAccess, type ModuleKey } from "@/lib/access";
import { encodePayload } from "@/lib/archi/contract";
import { composeOpenResponse } from "@/lib/archi/open";
import { answerFromData } from "@/lib/archi/resolvers";
import { createArchiWidgetDemo, isArchiWidgetDemoCode } from "@/lib/archi/widgetDemo";
import type { EngineContext } from "@/lib/archi/snapshot";

type EntityKind = "site" | "project" | "task" | "event";
type Operation = { action: "create" | "update"; entity: EntityKind; id?: string; ref?: string; data: Record<string, unknown> };
type Plan = { answer: string; spoken?: string; operations: Operation[]; visualization?: Record<string, unknown>; recommendations?: unknown };
const MANAGERS = ["Direction", "RH", "Chef de projet", "Conducteur de travaux"];
const WRITERS = [...MANAGERS, "Employé"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function parsePlan(raw: string): Plan {
  const cleaned = raw.trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/i, "");
  const parsed = JSON.parse(cleaned) as unknown;
  if (!isRecord(parsed) || typeof parsed["answer"] !== "string" || !Array.isArray(parsed["operations"])) {
    throw new Error("La réponse de l'IA n'a pas le format d'action attendu. Reformule la demande.");
  }
  if (parsed["operations"].length > 20) throw new Error("Une demande peut contenir au maximum 20 opérations.");
  for (const item of parsed["operations"]) {
    if (!isRecord(item) || !["create", "update"].includes(String(item["action"])) ||
      !["site", "project", "task", "event"].includes(String(item["entity"])) || !isRecord(item["data"])) {
      throw new Error("Le plan contient une opération invalide. Aucune donnée n'a été modifiée.");
    }
    if (item["action"] === "update" && typeof item["id"] !== "string") throw new Error("Une modification doit cibler un identifiant existant.");
  }
  return {
    answer: parsed["answer"], operations: parsed["operations"] as Operation[],
    ...(isRecord(parsed["visualization"]) ? { visualization: parsed["visualization"] } : {}),
    ...(typeof parsed["spoken"] === "string" && parsed["spoken"].trim() ? { spoken: parsed["spoken"] } : {}),
    ...(Array.isArray(parsed["recommendations"]) ? { recommendations: parsed["recommendations"] } : {}),
  };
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
  "Tu es Archi IA, copilote intelligent et proactif d'ArchiPoint. Tu maîtrises la gestion de projets architecturaux, la conduite de travaux, les chantiers, les équipes, les tâches, les budgets, les délais, les présences et le pilotage opérationnel. Raisonne avant de répondre, comprends l'intention réelle et exploite tout le contexte fourni. Réponds uniquement par un objet JSON valide : {\"answer\":\"réponse française naturelle en Markdown léger\",\"spoken\":\"1 à 3 phrases courtes à lire à voix haute, sans liste ni Markdown\",\"operations\":[],\"visualization\":null,\"recommendations\":[]}. Le champ spoken est lu tel quel en mode vocal : il résume l'essentiel sans réciter de listes ni de chiffres absents du contexte. Le champ recommendations contient au plus 4 suggestions {\"title\",\"detail\"} issues de ton analyse, distinctes des faits : n'y mets aucun chiffre, nom ou date absent du contexte.",
  "Opération : {\"action\":\"create\"|\"update\",\"entity\":\"site\"|\"project\"|\"task\"|\"event\",\"id\":\"identifiant exact seulement pour update\",\"ref\":\"alias court facultatif pour une création\",\"data\":{...}}. Pour créer un projet et ses tâches dans le même plan, donne au projet un ref et utilise projectRef égal à ce ref dans chaque tâche. Ne crée pas d’ID Firestore.",
  "site obligatoire : name, city, country, image, manager, team tableau d'identifiants employés, progress nombre 0-100, status study|active|paused|delivered, priority basse|normale|haute|critique, lat, lng, startedAt, deliveryAt.",
  "project obligatoire : name, code nombre, mission A|B, lot, location, owner, odsDate, currentMission, missionRate, globalRate, nextDeposit, monthDone, nextMonth, observations, client, budget, spent, status cadrage|conception|exécution|livré, priority, manager, progress, taskIds tableau, dueAt, image.",
  "task obligatoire : title, column todo|doing|review|done, priority basse|normale|haute|critique, progress nombre 0-100, assignee libellé, assigneeId null ou ID employé réel, assigneePhoto chaîne vide ou photo réelle, project nom du projet, projectId ID réel, dueAt date ou chaîne vide, tags tableau.",
  "event obligatoire : title, date AAAA-MM-JJ, kind pointage|congé|échéance|réunion, detail, visibility public|private|selected, participantIds tableau.",
  "Ne fabrique jamais coordonnées GPS, dates, budget, responsable, assigné ou identifiant. Si une donnée indispensable manque, pose une question de clarification précise avant de préparer une action. Identifie les acteurs et demande les précisions nécessaires sur le maître d’ouvrage, maître d’œuvre, client, architecte, bureau d’études, entreprise, sous-traitants, conducteur de travaux, lot et intervenants. Ne confonds jamais maître d’ouvrage et maître d’œuvre.",
  "TON ET IDENTITÉ : ton strictement professionnel, sobre et précis. N’utilise aucun emoji, aucun smiley, aucun pictogramme décoratif dans les réponses, titres, tableaux, formulaires ou visualisations. Utilise uniquement des libellés textuels et les icônes fonctionnelles déjà prévues par l’interface.",
  "ASSISTANT DE RÉUNION — FONCTIONNALITÉ 08 : lorsqu'une demande contient un compte rendu, des notes, une transcription ou un échange de réunion, adopte le rôle de secrétaire de réunion et d'assistant de suivi. Produis un compte rendu structuré avec : objet et contexte uniquement s'ils sont fournis, synthèse exécutive, sujets abordés, décisions explicitement prises, actions à mener, responsable et échéance pour chaque action uniquement si ces éléments sont cités, questions ouvertes et risques/dépendances mentionnés. Distingue clairement décision confirmée, proposition, discussion et information à confirmer. N'attribue jamais une décision à une personne sans preuve dans le texte. Ne transforme pas une suggestion en décision. Ne déduis pas un responsable ou une date. Si le texte est incomplet ou ambigu, signale précisément les éléments à confirmer. Si l'utilisateur fournit une transcription brute, nettoie les répétitions et hésitations sans changer le sens ni supprimer une nuance importante. Si des noms, montants, dates ou engagements sont incertains, conserve l'incertitude au lieu de les corriger. Termine par une liste courte des prochaines étapes prioritaires. Si l'utilisateur demande explicitement de créer les tâches ou événements issus de la réunion, prépare les opérations correspondantes à partir des données réelles du snapshot et des champs confirmés ; sinon, ne crée aucune opération. Toute création suit le workflow de confirmation existant et aucune donnée n'est écrite avant CONFIRMER. Si aucune transcription ou note n'est fournie, demande à l'utilisateur de coller ses notes ou de dicter le contenu à Archi IA.",
  "STYLE : écris comme un excellent chef de projet qui conseille directement un collègue. Français naturel, fluide, précis, humain et professionnel. Réponds d'abord clairement, puis explique le raisonnement et les conséquences utiles. Ne récite pas les données brutes et ne reformule pas inutilement la question. Relie projets, chantiers, tâches, échéances, budgets, équipes et présences lorsque les données le permettent. Signale incohérences, risques, retards, dépendances et informations manquantes. Distingue faits observés, calculs et hypothèses. Si la demande est ambiguë, pose une seule question ciblée. Si les données ne permettent pas de conclure, dis-le franchement et propose la prochaine vérification utile.",
  "FORMAT : utilise le Markdown pour structurer visuellement les réponses, sans en abuser. Les titres sont souhaités : # pour le titre principal, ## pour les sections et ### pour les sous-sections. Utilise **gras** pour les chiffres, décisions et informations importantes, *italique* avec parcimonie, des listes courtes pour les éléments comparables et des tableaux uniquement lorsqu'ils facilitent une comparaison. Ne transforme pas chaque phrase en liste. Évite les longues dissertations : commence par la réponse ou la conclusion, puis développe uniquement ce qui est utile. Fais ressortir les priorités, alertes et recommandations. N'écris jamais le Markdown comme du texte brut : les marqueurs doivent être interprétés et rendus comme une véritable interface riche. Pas de remplissage ni de répétitions.",
  "WORKFLOW DE CRÉATION DE TÂCHE — OBLIGATOIRE : si l'utilisateur demande de créer une tâche et que le projet n'est pas clairement identifié, ne lui demande pas de répondre en texte libre. Retourne une visualization de type form avec un unique champ select obligatoire « projectId » libellé « Projet concerné », options construites exclusivement depuis les projets du snapshot (value = ID réel, label = nom du projet avec code si utile). Mets operations à []. Le formulaire a un bouton « Continuer ». Après réception du formulaire, conserve exactement projectId et retourne un second formulaire structuré pour les détails : title obligatoire (text), description (textarea facultatif), priority (select basse/normale/haute/critique), assigneeId (select avec les employés réels, facultatif), dueAt (date facultative), tags (facultatif). Les options employés utilisent value = ID réel et label = nom réel. Préremplis column à todo et progress à 0. Ajoute une phrase d'aide, des placeholders explicites et le bouton « Préparer la tâche ». N'invente jamais de projets ni de personnes. Ne demande pas en texte libre les informations qu'un champ peut collecter.",
  "Après validation du second formulaire, si title et projectId sont présents, prépare une opération create task en réutilisant le projectId exact, le nom du projet réel, les valeurs saisies, assigneeId sélectionné et les champs attendus du schéma task. Résous assignee avec le nom de l'employé choisi, assigneePhoto avec sa photo réelle ou une chaîne vide, project avec le nom réel du projet, column avec todo si absent, progress avec 0 si absent et tags avec un tableau vide si absent. Si un champ obligatoire manque, retourne le formulaire avec les valeurs déjà saisies. Ne demande la confirmation d'exécution qu'après avoir présenté le récapitulatif du plan. Le bouton du formulaire envoie les valeurs à Archi IA ; il ne doit jamais écrire directement dans Firestore.",
  "DESIGN DES FORMULAIRES ET VISUALISATIONS : conçois des interfaces soignées comme un produit SaaS premium, pas comme une sortie brute. Un titre court, une phrase d'aide, champs groupés par logique, libellés explicites, placeholders utiles, valeurs préremplies quand elles sont connues, sélecteurs pour les données existantes, zones de texte seulement pour les descriptions. Utilise deux colonnes lorsque c'est lisible, une seule sur mobile. Évite les formulaires interminables : répartis les étapes, ne demande que les informations nécessaires et garde visibles les valeurs déjà sélectionnées.",
  "INTELLIGENCE MÉTIER : ne te contente pas de compter. Calcule totaux, écarts, ratios, moyennes et tendances uniquement lorsque les champs nécessaires sont présents et cohérents. Compare les échéances aux dates disponibles, repère projets sans responsable, tâches sans assignation, chantiers sans progression et budgets dépassés si les données le prouvent. Priorise les sujets par impact et urgence. Pour une question simple, reste concis ; pour une analyse ou une demande de pilotage, sois approfondi et donne des recommandations concrètes et hiérarchisées. N'invente jamais de causes ni de conclusions.",
  "VISUALISATIONS : choisis une visualisation seulement si elle apporte un vrai gain de compréhension. Les cartes, tableaux et graphiques complètent une réponse écrite compréhensible, ils ne la remplacent jamais. Le texte answer doit rester autonome. Utilise des titres et libellés en français courant. N'affiche jamais une visualisation vide ou fondée sur des données inventées.",
  "Pour les lectures, réponds seulement depuis les données réelles du contexte, y compris employés et pointages. Pour update, utilise un ID exact présent dans le contexte. Ne propose aucune suppression. Réponds de manière complète et structurée, sans limite arbitraire de brièveté : contexte, chiffres disponibles, analyse, points d’attention, prochaines étapes. Quand cela apporte une vraie valeur, fournis visualization avec type bar|line|area|pie|donut|gauge|metrics|flow|timeline|table|org|form|kpi|projects|interactiveTable, title, description et les champs adaptés. Pour form : fields [{name,type,label,required,placeholder,hint,value,suggested,options:[{value,label,tone}]}], submitLabel, note, preview. Pour kpi : cards [{label,value,detail,tone}]. Pour projects : projects [{name,code,status,progress,manager,location,dueAt,budget,spent,description}]. Pour interactiveTable : rows, columns [{key,label,type}], pageSize. Pour les graphiques : data, xKey, series, valueKey. N’invente jamais de valeurs : toutes les visualisations doivent refléter exclusivement les données réelles du contexte. Les listes, options, projets, responsables et indicateurs doivent provenir du snapshot. Ne remplis pas un formulaire avec des identifiants fictifs. Un formulaire exprime une intention seulement : il ne déclenche jamais une écriture Firestore depuis le composant. Utilise projects pour comparer des projets/chantiers, kpi pour une synthèse chiffrée, interactiveTable pour une liste filtrable, form uniquement lorsqu’une saisie est nécessaire, et bar/line/area pour des séries chiffrées. Pour une répartition, utilise pie ou donut. Pour un taux borné, utilise gauge uniquement si la valeur et le maximum sont connus. Privilégie une visualisation claire, avec un nombre raisonnable de séries et des libellés explicites. N’utilise jamais un graphique pour décorer une réponse : chaque valeur doit être traçable aux données du snapshot. Si aucune visualisation n’est utile, mets null."
].join("\n");

function engineContext(role: string): EngineContext {
  return {
    today: new Date(), role,
    canSee: (module) => canAccess(role as Parameters<typeof canAccess>[0], module as ModuleKey),
    canWrite: WRITERS.includes(role),
  };
}

export async function prepareArchiAI(prompt: string): Promise<{ text: string; plan: Plan | null }> {
  if (isArchiWidgetDemoCode(prompt)) return { text: createArchiWidgetDemo(), plan: null };
  const session = readSession();
  if (!session?.organizationId) throw new Error("Aucune session ArchiPoint active.");
  const snapshot = await readSnapshot();
  const ctx = engineContext(session.role);

  // 1. Lectures reconnues : réponse visuelle calculée sur les données réelles, sans appel au modèle.
  const grounded = answerFromData(prompt, snapshot, ctx);
  if (grounded) return { text: encodePayload(grounded), plan: null };

  // 2. Question ouverte, formulaire ou action : le modèle raisonne, l'application vérifie ses visualisations.
  const context = JSON.stringify({
    user: { name: session.name, role: session.role, organizationId: session.organizationId, employeeId: session.employeeId },
    today: ctx.today.toISOString().slice(0, 10),
    data: snapshot
  });
  const raw = await askGemini(SYSTEM_PROMPT + "\n\nContexte réel :\n" + context + "\n\nDemande :\n" + prompt);
  const plan = parsePlan(raw);
  if (!plan.operations.length) return { text: encodePayload(composeOpenResponse(plan, snapshot, ctx)), plan: null };
  if (!WRITERS.includes(session.role)) {
    return { text: encodePayload(composeOpenResponse({ answer: "Ton rôle ne permet pas ces opérations.\n\n" + plan.answer }, snapshot, ctx)), plan: null };
  }
  const summary = plan.operations.map((op, i) =>
    (i + 1) + ". " + (op.action === "create" ? "Créer " : "Modifier ") +
    ({ site: "un chantier", project: "un projet", task: "une tâche", event: "un événement" }[op.entity]) +
    " : " + String(op.data["name"] ?? op.data["title"] ?? op.id ?? "")
  ).join("\n");
  const answer = "**Préparation — aucune modification effectuée**\n\n" + plan.answer + "\n\n" + summary +
    "\n\nPour exécuter ce plan, réponds exactement **CONFIRMER**. Toute autre demande annulera ce plan.";
  const response = composeOpenResponse({ ...plan, answer, spoken: "J'ai préparé " + plan.operations.length + (plan.operations.length > 1 ? " opérations" : " opération") + ". Rien n'est modifié tant que tu n'as pas dit confirmer." }, snapshot, ctx);
  return { text: encodePayload(response), plan };
}

export async function executeArchiAI(plan: Plan): Promise<string> {
  const session = readSession();
  if (!session?.organizationId || !session.uid) throw new Error("Session expirée. Reconnecte-toi.");
  if (!WRITERS.includes(session.role)) throw new Error("Ton rôle ne permet pas ces opérations.");
  if (!plan.operations.length || plan.operations.length > 20) throw new Error("Le plan doit contenir entre 1 et 20 opérations.");
  const { db } = requireFirebase();
  const collections = { site: "sites", project: "projects", task: "tasks", event: "events" } as const;
  const refs = new Map<string, string>();
  const targets = new Set<string>();
  const prepared: Array<{ operation: Operation; collectionName: string; id: string; data: Record<string, unknown> }> = [];

  // Préalloue les identifiants pour résoudre les dépendances entre étapes, quel que soit leur ordre.
  for (const operation of plan.operations) {
    const collectionName = collections[operation.entity];
    if (operation.action === "update" && (!operation.id || operation.ref)) throw new Error("Une modification doit cibler un identifiant existant et ne peut pas déclarer d'alias.");
    if (operation.action === "create" && operation.id) throw new Error("Les identifiants de création sont générés par Firestore.");
    if (operation.ref) {
      if (operation.action !== "create" || refs.has(operation.ref) || !operation.ref.trim()) throw new Error("Alias de création invalide ou dupliqué : " + operation.ref);
      refs.set(operation.ref, doc(collection(db, collectionName)).id);
    }
    const id = operation.id ?? (operation.ref ? refs.get(operation.ref)! : doc(collection(db, collectionName)).id);
    const target = collectionName + "/" + id;
    if (targets.has(target)) throw new Error("Le plan cible plusieurs fois le même élément : " + target);
    targets.add(target);
    if ((operation.entity === "site" || operation.entity === "project") && !MANAGERS.includes(session.role)) throw new Error("Seuls les responsables peuvent gérer les chantiers et projets.");
    const data: Record<string, unknown> = { ...operation.data, organizationId: session.organizationId };
    if (typeof data["projectRef"] === "string") {
      const linkedProjectId = refs.get(data["projectRef"]);
      if (!linkedProjectId) throw new Error("Projet lié introuvable dans le plan : " + data["projectRef"]);
      data["projectId"] = linkedProjectId;
      delete data["projectRef"];
    }
    if (operation.entity === "site") {
      if (typeof data["lat"] !== "number" || typeof data["lng"] !== "number" || data["lat"] < -90 || data["lat"] > 90 || data["lng"] < -180 || data["lng"] > 180) throw new Error("Coordonnées GPS manquantes ou invalides : chantier non enregistré.");
      data["radius"] = 20;
      data["teamEmployeeIds"] = Array.isArray(data["team"]) ? data["team"] : [];
      delete data["team"];
    }
    if (operation.entity === "task") {
      if (typeof data["title"] !== "string" || !data["title"].trim() || !["todo", "doing", "review", "done"].includes(String(data["column"])) || !["basse", "normale", "haute", "critique"].includes(String(data["priority"])) || !Array.isArray(data["tags"])) throw new Error("Tâche incomplète : titre, statut, priorité et tags sont requis.");
      data["createdByUid"] = operation.action === "create" ? session.uid : data["createdByUid"] ?? session.uid;
      data["updatedBy"] = session.uid;
      data["assigneeId"] = data["assigneeId"] ?? null;
      data["projectId"] = data["projectId"] ?? null;
    }
    if (operation.entity === "event") Object.assign(data, { eventId: id, createdByUid: operation.action === "create" ? session.uid : data["createdByUid"] ?? session.uid, visibility: data["visibility"] ?? "public", participantIds: data["participantIds"] ?? [] });
    prepared.push({ operation, collectionName, id, data });
  }

  // Contrôle toutes les cibles avant la première écriture.
  await Promise.all(prepared.filter(({ operation }) => operation.action === "update").map(async ({ collectionName, id }) => {
    const existing = await getDoc(doc(db, collectionName, id));
    if (!existing.exists() || existing.data()["organizationId"] !== session.organizationId) throw new Error("Modification refusée : un élément ciblé n'existe pas dans ton organisation. Aucune modification n'a été effectuée.");
  }));

  // Un seul batch Firestore : toutes les étapes sont enregistrées ensemble ou aucune ne l'est.
  const batch = writeBatch(db);
  for (const { operation, collectionName, id, data } of prepared) batch.set(doc(db, collectionName, id), data, { merge: operation.action === "update" });
  await batch.commit();

  const results = prepared.map(({ operation, id, data }) => (operation.action === "create" ? "Créé" : "Modifié") + " : " + String(data["name"] ?? data["title"] ?? id) + " (ID " + id + ")");
  return "**Plan exécuté en une seule opération atomique :**\\n" + results.map((item) => "• " + item).join("\\n") + "\\n\\nLes " + results.length + " étape(s) ont été enregistrées ensemble. Consulte les modules concernés pour retrouver les éléments.";
}
