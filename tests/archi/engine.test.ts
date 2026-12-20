// Tests du moteur d'Archi (logique pure). Exécution : npm run test:archi
import test from "node:test";
import assert from "node:assert/strict";
import { answerFromData, detectIntent, extractQuestion } from "../../src/lib/archi/resolvers.ts";
import { decodePayload, encodePayload, plainSpeech, spokenText, stripPayload, parseResponse } from "../../src/lib/archi/contract.ts";
import { adaptLegacyVisualization, buildKnownValues, verifyBlocks, unverifiedNumbersInText } from "../../src/lib/archi/grounding.ts";
import { composeOpenResponse } from "../../src/lib/archi/open.ts";
import type { EngineContext, Snapshot } from "../../src/lib/archi/snapshot.ts";

const today = new Date(2026, 11, 12, 12, 0, 0);
const ctx: EngineContext = { today, role: "Direction", canSee: () => true, canWrite: true };

const snapshot = {
  sites: [
    { id: "s1", name: "Résidence Les Pins", city: "Alger", country: "Algérie", image: "", manager: "Sara Ben", team: ["e1", "e2"], progress: 40, status: "active", priority: "normale", lat: 36.75, lng: 3.06, radius: 20, startedAt: "2026-01-01", deliveryAt: "2026-11-30" },
    { id: "s2", name: "Tour Horizon", city: "Oran", country: "Algérie", image: "", manager: "", team: [], progress: 10, status: "active", priority: "critique", lat: 35.69, lng: -0.63, radius: 20, startedAt: "2026-02-01", deliveryAt: "2027-06-30" },
    { id: "s3", name: "Pavillon Sud", city: "Oran", country: "Algérie", image: "", manager: "Sara Ben", team: ["e3"], progress: 100, status: "delivered", priority: "basse", lat: 0, lng: 0, radius: 20, startedAt: "2025-01-01", deliveryAt: "2026-03-01" },
  ],
  projects: [
    { id: "p1", code: 101, name: "Résidence Les Pins", budget: 1000000, spent: 340000, status: "exécution", progress: 40, manager: "Sara Ben", dueAt: "2026-11-30", location: "Alger", taskIds: [] },
    { id: "p2", code: 102, name: "Tour Horizon", budget: 500000, spent: 560000, status: "exécution", progress: 10, manager: "Sara Ben", dueAt: "2027-06-30", location: "Oran", taskIds: [] },
    { id: "p3", code: 103, name: "Étude Sud", budget: 0, spent: 0, status: "cadrage", progress: 0, manager: "", dueAt: "", location: "Oran", taskIds: [] },
  ],
  tasks: [
    { id: "t1", title: "Valider les plans", column: "doing", priority: "haute", progress: 50, assignee: "Sara Ben", assigneeId: "e1", assigneePhoto: "", dueAt: "2026-12-01", tags: [], project: "Résidence Les Pins", projectId: "p1" },
    { id: "t2", title: "Commander le béton", column: "todo", priority: "critique", progress: 0, assignee: "", assigneeId: null, assigneePhoto: "", dueAt: "2026-12-20", tags: [], project: "Tour Horizon", projectId: "p2" },
    { id: "t3", title: "Réception lot 1", column: "done", priority: "normale", progress: 100, assignee: "Sara Ben", assigneeId: "e1", assigneePhoto: "", dueAt: "2026-10-01", tags: [], project: "Résidence Les Pins", projectId: "p1" },
  ],
  events: [{ id: "ev1", eventId: "ev1", createdByUid: "u", visibility: "public", participantIds: [], title: "Réunion de chantier", date: "2026-12-15", kind: "réunion", detail: "Site Alger" }],
  employees: [
    { id: "e1", firstName: "Sara", lastName: "Ben", role: "Cheffe de projet", department: "Technique", site: "Résidence Les Pins", status: "active" },
    { id: "e2", firstName: "Karim", lastName: "Haddad", role: "Ingénieur", department: "Chantier", site: "Résidence Les Pins", status: "active" },
    { id: "e3", firstName: "Lina", lastName: "Cherif", role: "Architecte", department: "Conception", site: "", status: "leave" },
  ],
  attendances: [
    { id: "a1", employeeId: "e1", date: "2026-12-12", checkIn: "08:01", checkOut: null, hours: 0, status: "present", site: "Résidence Les Pins", latitude: 36.75, longitude: 3.06 },
    { id: "a2", employeeId: "e2", date: "2026-12-12", checkIn: "09:20", checkOut: null, hours: 0, status: "late", site: "Résidence Les Pins" },
  ],
} as unknown as Snapshot;

function reply(prompt: string, snap: Snapshot = snapshot, context: EngineContext = ctx) {
  const response = answerFromData(prompt, snap, context);
  assert.ok(response, "une réponse est attendue pour : " + prompt);
  return response;
}

test("détection d'intention : scénarios du cahier des charges", () => {
  assert.equal(detectIntent("Quelles sont les tâches restantes ?"), "tasks");
  assert.equal(detectIntent("Quelles sont les tâches restantes sur mes chantiers ?"), "tasks");
  assert.equal(detectIntent("Fais-moi un état de mes chantiers."), "sites");
  assert.equal(detectIntent("Où en est mon budget ?"), "budget");
  assert.equal(detectIntent("Comment est organisée mon équipe ?"), "team");
  assert.equal(detectIntent("Qu'est-ce que tu peux faire ?"), "capabilities");
  assert.equal(detectIntent("Quel chantier est en retard ?"), "delays");
  assert.equal(detectIntent("Où sont mes chantiers ?"), "map");
  assert.equal(detectIntent("Qui est présent aujourd'hui ?"), "presence");
  assert.equal(detectIntent("Quelles sont les prochaines échéances ?"), "timeline");
  assert.equal(detectIntent("Fais une analyse proactive de mes données."), "proactive");
  assert.equal(detectIntent("Donne-moi un diagnostic global de l’activité."), "proactive");
});

test("détection d'intention : actions, formulaires et questions ouvertes restent au modèle", () => {
  assert.equal(detectIntent("Crée une tâche pour un projet existant."), null);
  assert.equal(detectIntent("FORMULAIRE ARCHI IA — Projet\nValeurs renseignées : {}"), null);
  assert.equal(detectIntent("Explique-moi la différence entre maître d'ouvrage et maître d'œuvre"), null);
});

test("la dernière demande est extraite d'un prompt enrichi par l'historique", () => {
  const prompt = "CONTEXTE DE CONVERSATION — ...\n\nÉchange 1\nUtilisateur : budget ?\n\nNouvelle demande : Quelles sont les tâches restantes ?";
  assert.equal(extractQuestion(prompt), "Quelles sont les tâches restantes ?");
  assert.equal(detectIntent(prompt), "tasks");
});

test("analyse proactive : croise les signaux réels des projets, chantiers et tâches", () => {
  const response = reply("Fais une analyse proactive de mes données.");
  assert.equal(response.intent, "proactive");
  assert.match(response.summary, /Analyse proactive terminée/);
  const insights = response.blocks.find((block) => block.type === "insights");
  assert.ok(insights && insights.type === "insights");
  assert.ok(insights.items.some((item) => item.title.includes("Tour Horizon") && /Budget dépassé/.test(item.title)));
  assert.ok(insights.items.some((item) => item.title.includes("Résidence Les Pins") && /Livraison dépassée/.test(item.title)));
  assert.ok(insights.items.some((item) => item.title.includes("Commander le béton") && /sans responsable/.test(item.title)));
  assert.ok(insights.items.every((item) => item.origin !== "ai"), "les constats sont calculés depuis les données enregistrées");
  assert.ok(response.actions.some((action) => action.kind === "navigate" && action.to === "/projets"));
});

test("analyse proactive : respecte les permissions de chaque module", () => {
  const restricted = { ...ctx, canSee: (module: string) => module === "taches" };
  const response = reply("Fais une analyse proactive de mes données.", snapshot, restricted);
  const insights = response.blocks.find((block) => block.type === "insights");
  assert.ok(insights && insights.type === "insights");
  assert.ok(insights.items.some((item) => item.title.includes("Commander le béton")));
  assert.ok(!insights.items.some((item) => item.title.includes("Tour Horizon") && /Budget dépassé/.test(item.title)));
  assert.ok(response.actions.every((action) => action.kind !== "navigate" || action.to === "/taches"));
});

test("scénario 1 : tâches restantes (comptes réels, tableau, voix courte)", () => {
  const response = reply("Quelles sont les tâches restantes ?");
  assert.match(response.summary, /2 tâches/);
  const table = response.blocks.find((block) => block.type === "table");
  assert.ok(table && table.type === "table");
  assert.equal(table.rows.length, 2, "la tâche terminée est exclue");
  assert.ok(table.rows.every((row) => row["title"] !== "Réception lot 1"));
  assert.ok(response.spoken.length < 300);
  assert.ok(!/Valider les plans/.test(response.spoken), "la voix ne lit pas la liste");
  assert.ok(response.actions.some((action) => action.kind === "ask"), "création de tâche proposée à un rôle autorisé");
  const kpi = response.blocks.find((block) => block.type === "kpi");
  assert.ok(kpi && kpi.type === "kpi");
  assert.equal(kpi.items.find((item) => item.label === "Sans responsable")?.value, 1);
});

test("scénario 1 : pas d'action de création pour un rôle en lecture seule", () => {
  const readOnly = { ...ctx, role: "Consultation", canWrite: false };
  const response = reply("Quelles sont les tâches restantes ?", snapshot, readOnly);
  assert.ok(!response.actions.some((action) => action.kind === "ask"));
});

test("scénario 2 : état des chantiers (alertes calculées)", () => {
  const response = reply("Fais-moi un état de mes chantiers.");
  assert.match(response.summary, /3 chantiers/);
  const cards = response.blocks.find((block) => block.type === "entities");
  assert.ok(cards && cards.type === "entities");
  const tour = cards.entities.find((entity) => entity.name === "Tour Horizon");
  assert.ok(tour?.alerts.includes("Aucune équipe affectée"));
  assert.ok(tour?.alerts.includes("Priorité critique"));
  const pins = cards.entities.find((entity) => entity.name === "Résidence Les Pins");
  assert.ok(pins?.alerts.some((alert) => alert.startsWith("Livraison dépassée de 12 jours")));
});

test("scénario 3 : budget (pourcentage, dépassement, projet sans budget)", () => {
  const response = reply("Où en est mon budget ?");
  assert.match(response.summary, /60 %/, "900 000 / 1 500 000 = 60 %");
  assert.ok(response.blocks.some((block) => block.type === "chart"));
  const insights = response.blocks.find((block) => block.type === "insights");
  assert.ok(insights && insights.type === "insights");
  assert.ok(insights.items.some((item) => item.title.includes("Tour Horizon") && item.severity === "critical"));
  assert.ok(insights.items.some((item) => /sans budget/.test(item.title)));
});

test("scénario 4 : équipe (anomalies d'affectation)", () => {
  const response = reply("Comment est organisée mon équipe ?");
  const insights = response.blocks.find((block) => block.type === "insights");
  assert.ok(insights && insights.type === "insights");
  assert.ok(insights.items.some((item) => /chantier sans équipe/.test(item.title)));
  assert.ok(insights.items.some((item) => /sans responsable/.test(item.title)));
  assert.ok(response.blocks.some((block) => block.type === "table"));
});

test("scénario 6 : capacités sans long texte", () => {
  const response = reply("Qu'est-ce que tu peux faire ?");
  const block = response.blocks[0];
  assert.ok(block && block.type === "capabilities");
  assert.equal(block.categories.length, 6);
  assert.ok(response.summary.length < 120);
});

test("carte : seuls les chantiers aux coordonnées valides sont placés", () => {
  const response = reply("Où sont mes chantiers ?");
  const map = response.blocks.find((block) => block.type === "map");
  assert.ok(map && map.type === "map");
  assert.equal(map.points.length, 2, "(0,0) est ignoré");
  assert.ok(response.blocks.some((block) => block.type === "notice"), "le manque est signalé");
});

test("présences : jour courant uniquement et message honnête si vide", () => {
  const response = reply("Qui est présent aujourd'hui ?");
  assert.match(response.summary, /2 pointages/);
  const none = reply("Qui est présent aujourd'hui ?", { ...snapshot, attendances: [] });
  assert.match(none.summary, /Aucun pointage/);
  assert.equal(none.blocks.length, 0);
});

test("retards : détection factuelle et recommandations marquées comme calculées", () => {
  const response = reply("Quel chantier est en retard ?");
  assert.match(response.summary, /chantier/);
  assert.ok(!response.blocks.some((block) => block.type === "insights"), "aucune recommandation si rien ne la justifie");
  const lateUnowned = { ...snapshot, tasks: snapshot.tasks.map((task) => (task.id === "t2" ? { ...task, dueAt: "2026-12-05" } : task)) } as Snapshot;
  const withReco = reply("Quel chantier est en retard ?", lateUnowned);
  const insights = withReco.blocks.find((block) => block.type === "insights");
  assert.ok(insights && insights.type === "insights");
  assert.ok(insights.items.some((item) => item.kind === "recommendation"));
  assert.ok(insights.items.every((item) => item.origin !== "ai"), "recommandation calculée, pas générée par le modèle");
});

test("permissions : un rôle sans accès au module n'obtient aucune donnée", () => {
  const blocked = { ...ctx, canSee: (module: string) => module !== "employes" };
  const response = reply("Comment est organisée mon équipe ?", snapshot, blocked);
  assert.equal(response.blocks.length, 0);
  assert.match(response.summary, /rôle/);
});

test("aucune donnée : jamais de réponse inventée", () => {
  const empty = { sites: [], projects: [], tasks: [], events: [], employees: [], attendances: [] } as unknown as Snapshot;
  for (const question of ["Quelles sont les tâches restantes ?", "Fais-moi un état de mes chantiers.", "Où en est mon budget ?", "Comment est organisée mon équipe ?"]) {
    const response = reply(question, empty);
    assert.equal(response.blocks.length, 0, question);
    assert.match(response.summary, /Aucun|aucun/);
  }
});

test("contrat : aller-retour d'encodage, échappement et compatibilité", () => {
  const response = reply("Quelles sont les tâches restantes ?");
  const raw = encodePayload(response);
  const decoded = decodePayload(raw);
  assert.ok(decoded.response);
  assert.equal(decoded.response.intent, "tasks");
  assert.equal(stripPayload(raw), response.summary);
  assert.equal(spokenText(raw), response.spoken);
  assert.ok(!raw.slice(raw.indexOf("ARCHI_RESPONSE")).replace(/-->$/, "").includes("-->"));
  const hostile = { ...response, summary: "Test --> piège", spoken: "x" };
  assert.ok(decodePayload(encodePayload(hostile)).response, "« --> » dans les données ne casse pas le marqueur");
  assert.equal(decodePayload("Texte seul").response, null);
  assert.equal(decodePayload("Texte\n\n<!--ARCHI_RESPONSE:{pas du json-->").invalid, true);
  const legacy = decodePayload("Texte\n\n<!--ARCHI_VIZ:{\"type\":\"kpi\",\"cards\":[]}-->");
  assert.equal(legacy.text, "Texte");
  assert.ok(legacy.legacy);
});

test("contrat : un bloc invalide est refusé", () => {
  const bad = parseResponse({ version: 1, intent: "x", spoken: "", summary: "", grounded: true, blocks: [{ id: "b", type: "chart", source: "ai", kind: "radar", xKey: "a", series: [], data: [] }] });
  assert.equal(bad.ok, false);
});

test("voix : le Markdown est retiré et la longueur plafonnée", () => {
  assert.equal(plainSpeech("## Titre\n**Important** : *voir* `x`\n- point"), "Titre Important : voir x point");
  const long = plainSpeech(("Phrase assez longue pour remplir. ").repeat(40));
  assert.ok(long.length <= 430);
});

test("ancrage : les valeurs réelles passent, les valeurs inventées sont écartées", () => {
  const known = buildKnownValues(snapshot);
  const real = adaptLegacyVisualization({ type: "bar", title: "Budget", xKey: "name", series: [{ key: "budget", label: "Budget" }],
    data: [{ name: "Tour Horizon", budget: 500000 }, { name: "Résidence Les Pins", budget: 1000000 }] });
  assert.equal(verifyBlocks(real, known).kept.length, 1);
  const wrongNumber = adaptLegacyVisualization({ type: "bar", xKey: "name", series: [{ key: "budget", label: "Budget" }], data: [{ name: "Tour Horizon", budget: 777777 }] });
  assert.equal(verifyBlocks(wrongNumber, known).rejected.length, 1);
  const wrongName = adaptLegacyVisualization({ type: "interactiveTable", columns: [{ key: "p", label: "Projet", type: "text" }], rows: [{ p: "Chantier fantôme" }] });
  assert.equal(verifyBlocks(wrongName, known).rejected.length, 1);
  const derived = adaptLegacyVisualization({ type: "kpi", cards: [{ label: "Consommé", value: "60 %" }, { label: "Tâches", value: 3 }] });
  assert.equal(verifyBlocks(derived, known).kept.length, 1, "un agrégat calculable est accepté");
});

test("ancrage : un formulaire ne peut proposer que des projets et employés réels", () => {
  const known = buildKnownValues(snapshot);
  const ok = adaptLegacyVisualization({ type: "form", fields: [{ name: "projectId", type: "select", label: "Projet", options: [{ value: "p1", label: "Résidence Les Pins" }] }] });
  assert.equal(verifyBlocks(ok, known).kept.length, 1);
  const bad = adaptLegacyVisualization({ type: "form", fields: [{ name: "projectId", type: "select", label: "Projet", options: [{ value: "zzz", label: "Fantôme" }] }] });
  assert.equal(verifyBlocks(bad, known).rejected.length, 1);
});

test("ancrage : les blocs réservés aux résolveurs sont refusés quand le modèle les propose", () => {
  const known = buildKnownValues(snapshot);
  const forged = verifyBlocks([{ id: "m", type: "map", source: "ai", points: [{ id: "x", label: "Faux", lat: 1, lng: 1, status: "in_progress" }] }], known);
  assert.equal(forged.kept.length, 0);
});

test("question ouverte : texte libre conservé, visualisation inventée écartée et signalée", () => {
  const response = composeOpenResponse({
    answer: "Le chantier **Tour Horizon** a dépensé 4 242 424 au total.",
    visualization: { type: "bar", xKey: "name", series: [{ key: "v", label: "V" }], data: [{ name: "Tour Horizon", v: 4242424 }] },
    recommendations: [{ title: "Affecter une équipe à Tour Horizon", detail: "Aucune équipe n'est enregistrée." }, { title: "Réduire de 31 337 le budget" }],
  }, snapshot, ctx);
  assert.equal(response.grounded, false);
  assert.ok(!response.blocks.some((block) => block.type === "chart"));
  const notices = response.blocks.filter((block) => block.type === "notice");
  assert.equal(notices.length, 2, "visualisation écartée + chiffre du texte non rattaché");
  const insights = response.blocks.find((block) => block.type === "insights");
  assert.ok(insights && insights.type === "insights");
  assert.equal(insights.items.length, 1, "la recommandation au chiffre inventé est écartée");
  assert.equal(insights.items[0]?.origin, "ai");
});

test("question ouverte : la voix ne lit pas un long texte", () => {
  const answer = "Phrase de contexte détaillée. ".repeat(60);
  const response = composeOpenResponse({ answer }, snapshot, ctx);
  assert.ok(response.spoken.length <= 430);
});

test("chiffres du texte : petits entiers, années et dates ne déclenchent pas d'alerte", () => {
  const known = buildKnownValues(snapshot);
  assert.deepEqual(unverifiedNumbersInText("En 2026, 3 tâches avant le 2026-12-20 et le 20/12/2026.", known), []);
  assert.deepEqual(unverifiedNumbersInText("Il y a 987 654 anomalies.", known), [987654]);
});
