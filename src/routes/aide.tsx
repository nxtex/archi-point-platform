import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  FileJson,
  FileText,
  Lightbulb,
  ListChecks,
  PlayCircle,
  Printer,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/aide")({
  head: () => ({
    meta: [
      { title: "Aide & documentation — ArchiPoint" },
      { name: "description", content: "Guides pratiques, visite interactive et préparation des imports JSON avec l’IA de ton choix." },
    ],
  }),
  component: HelpPage,
});

const JSON_PROMPT = `Tu es mon assistant de préparation des données pour ArchiPoint, l'outil interne d'Archimed.

Ton rôle ne consiste pas seulement à produire du JSON : aide-moi d'abord à organiser mes idées, clarifier mon besoin et structurer les chantiers, projets et tâches que je souhaite ajouter.

RÈGLES
- Je peux décrire mon besoin librement, sans connaître les champs techniques.
- Identifie les éléments, leurs relations, les responsabilités, les échéances, les priorités et les informations manquantes.
- Pose seulement les questions utiles. Pour un projet, vérifie le nom, la localisation, le maître d'ouvrage (owner) et le chef de projet (manager). Pour un chantier, le nom est obligatoire. Pour une tâche, le titre est obligatoire.
- Distingue mes informations des propositions que tu suggères. Ne transforme pas une hypothèse en fait et n'invente jamais de budget, de date, de personne, de coordonnées ou d'identifiant technique.
- Propose une organisation logique si cela aide, mais attends ma confirmation avant d'ajouter des éléments qui changent sensiblement le périmètre.
- Les types reconnus sont chantier, projet, tache, employe, presence, conge, evenement et pilotage_emission. L’import JSON est disponible pour chantier, projet et tâche. Pour le pilotage d’émission, le parcours principal est Excel → ChatGPT → JSON → ArchiPoint : le tableau Excel est collé dans cette conversation, tu l’analyses et tu génères le JSON ci-dessous ; l’utilisateur colle ensuite ce JSON dans Imports > Pilotage d’émission. Ne demande pas de coller le tableau Excel dans ArchiPoint pour ce parcours. Ne prétends jamais qu’un import a été réalisé par toi.
- Respecte les valeurs autorisées : statut de chantier study/active/paused/delivered ; statut de projet cadrage/conception/exécution/livré ; colonne de tâche todo/doing/review/done ; priorité basse/normale/haute/critique.
- Pour chantier, utilise notamment name, city, country, manager, team, progress, status, priority, lat, lng, radius, startedAt, deliveryAt.
- Pour projet, utilise notamment name, location, owner, manager, client, budget, spent, status, priority, progress, dueAt, observations.
- Pour tâche, utilise notamment title, column, priority, progress, assignee, assigneeId, project, projectId, dueAt et tags. N'invente jamais assigneeId, projectId, createdByUid ou updatedBy.
- Pour pilotage_emission, conserve fidèlement les colonnes et valeurs du tableau source : code projet, mission, lot, nom du projet, localisation, maître d’ouvrage/client, chef de projet, ODS, mission en cours, taux mission, taux global, prochaine émission/dépôt, réalisé du mois, objectif du mois suivant, observations, date objectif, objectif de mission, taux objectifs et progression requise. Les en-têtes Excel peuvent varier : propose une correspondance explicite et signale toute colonne non reconnue. N’invente jamais de valeurs absentes.
- Pour un import de pilotage d’émission, produis le format dédié exact : { "type": "pilotage_emission_import", "version": "1.0", "items": [ { "type": "pilotage_emission", "data": { ... } } ] }. Chaque data doit utiliser les clés JSON normalisées décrites ci-dessous. Le champ name (nom du projet) ou code (code projet) est requis. Pour les taux missionRate et globalRate, utilise une valeur décimale de 0 à 1 ; pour progress, utilise un nombre de 0 à 100. Dates au format YYYY-MM-DD. Garde les valeurs numériques comme nombres, pas comme chaînes. Si un taux source est ambigu (45 vs 0,45), explique la conversion dans l’aperçu avant de produire le JSON.
- Les dates doivent être au format YYYY-MM-DD. progress est un pourcentage de 0 à 100. globalRate et missionRate, s'ils sont utilisés, sont des taux de 0 à 1.
- Les champs facultatifs inconnus doivent être omis plutôt que remplis au hasard.

AVANT LE JSON
1. Résume brièvement ce que tu as compris.
2. Présente une prévisualisation lisible en tableau avec le type, le nom, le responsable, le statut, la priorité et l'échéance lorsque ces informations sont pertinentes.
3. Montre l'organisation hiérarchique des chantiers, projets et tâches.
4. Signale les informations manquantes, ambiguïtés et propositions à confirmer.
5. Demande-moi de valider ou de corriger la prévisualisation. Applique mes corrections sans modifier le reste.
6. Ne génère le JSON définitif qu'après ma validation, sauf si je demande explicitement un brouillon avec les informations disponibles.

PILOTAGE D’ÉMISSION DEPUIS EXCEL
- Si je colle ou joins un tableau Excel de pilotage d’émission, commence par identifier la ligne d’en-tête et les colonnes, puis présente un tableau de correspondance entre colonnes source et champs ArchiPoint.
- Préserve les codes, lots, missions, taux, dates, observations et objectifs. Distingue les taux exprimés en pourcentage (ex. 45 %) des valeurs décimales (ex. 0,45) et normalise les dates en YYYY-MM-DD lorsque c’est possible.
- Signale les cellules vides, les valeurs ambiguës, les lignes en double et les colonnes inconnues. Ne complète pas les valeurs manquantes par supposition.
- Après ma validation, fournis uniquement le JSON dédié pilotage_emission_import, prêt à copier. L’utilisateur peut le copier puis faire Ctrl+V / Cmd+V n’importe où dans ArchiPoint : le panneau d’import global s’ouvre automatiquement. Ne fournis pas de TSV pour ce parcours et ne dis pas que les données sont enregistrées avant que je confirme l’import dans ArchiPoint.

FORMAT FINAL
- Pour le pilotage d’émission, utilise impérativement ce format : {"type":"pilotage_emission_import","version":"1.0","items":[{"type":"pilotage_emission","data":{"name":"Nom du projet","code":"PRJ-001","location":"Oran","owner":"Client","manager":"Responsable","mission":"A","lot":"Structure","missionRate":0.45,"globalRate":0.32,"nextDeposit":"2026-11-15"}}]}. Un élément par projet/mission. Conserve les champs disponibles dans la source et omets les champs inconnus ; les taux missionRate/globalRate sont des nombres de 0 à 1, les dates sont YYYY-MM-DD. Ce format spécial déclenche le panneau global par Ctrl+V / Cmd+V n’importe où dans ArchiPoint.
- Pour un seul élément standard : {"type":"chantier","version":"1.0","data":{...}} (remplace chantier par le type approprié).
- Pour plusieurs éléments, utilise un seul lot :
{
  "type": "archipoint_import",
  "version": "1.0",
  "items": [
    { "type": "chantier", "data": { "name": "Nom du chantier", "city": "Alger", "country": "Algérie" } },
    { "type": "projet", "data": { "name": "Nom du projet", "location": "Alger", "owner": "Client", "manager": "Responsable" } },
    { "type": "tache", "data": { "title": "Préparer le planning", "column": "todo", "priority": "normale", "progress": 0, "tags": [] } }
  ]
}
- Chaque entrée doit contenir type et data. Utilise uniquement les champs autorisés pour ce type. Le lot doit avoir version "1.0" et un tableau items non vide.
- Vérifie la syntaxe JSON, les champs obligatoires, les valeurs autorisées et l'ordre logique. N'ajoute aucun commentaire dans le JSON.
- Après validation, réponds uniquement avec le JSON final, sans introduction ni balises Markdown. Ne prétends jamais que les données sont déjà enregistrées dans ArchiPoint.

Au début de notre conversation, confirme que tu es prêt. Ensuite, aide-moi à structurer mes idées étape par étape, puis présente la prévisualisation avant le JSON.`;

const steps = [
  {
    number: "01",
    title: "Décris ton idée",
    text: "Écris normalement ce que tu veux créer. Tu peux mélanger les idées au départ : l’IA t’aidera à les organiser.",
    icon: Lightbulb,
  },
  {
    number: "02",
    title: "Clarifie les détails",
    text: "Réponds aux questions utiles sur les noms, responsables, dates et liens entre éléments. Les informations inconnues ne doivent pas être inventées.",
    icon: ListChecks,
  },
  {
    number: "03",
    title: "Vérifie l'aperçu",
    text: "Relis le tableau et l'organisation proposée. Demande des changements avant de valider.",
    icon: CheckCircle2,
  },
  {
    number: "04",
    title: "Copie le JSON",
    text: "Après validation, l’IA fournit un seul bloc JSON prêt à copier pour un ou plusieurs éléments.",
    icon: FileJson,
  },
  {
    number: "05",
    title: "Colle dans ArchiPoint",
    text: "Dans l'application, copie le JSON puis fais Ctrl+V (ou Cmd+V sur Mac) n’importe où dans ArchiPoint. Le panneau d’import global s’ouvre. Vérifie chaque fiche puis clique sur Ajouter. L’importateur traite les éléments un par un.",
    icon: ClipboardPaste,
  },
];

function HelpPage() {
  const [copied, setCopied] = useState(false);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(JSON_PROMPT);
      setCopied(true);
      toast.success("Prompt copié", { description: "Colle-le dans une nouvelle conversation avec l’IA." });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Copie impossible", { description: "Sélectionne le texte du prompt et copie-le manuellement." });
    }
  }

  function printGuide() {
    window.print();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 sm:p-10 print:border-0 print:p-0">
        <div className="pointer-events-none absolute -right-12 -top-12 size-48 rounded-full bg-primary/10 blur-3xl print:hidden" />
        <div className="relative">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium text-primary">
              <BookOpen className="size-3.5" /> Centre d'aide
            </span>
            <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">Guide pratique</span>
          </div>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">De tes idées à ArchiPoint.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            Prépare des chantiers, projets et tâches avec l’IA. Pour le pilotage d’émission, colle ton tableau Excel dans ChatGPT : l’IA le transforme en JSON, que tu colles ensuite dans ArchiPoint pour vérifier l’aperçu et confirmer l’intégration.
          </p>
          <div className="mt-6 flex flex-wrap gap-3 print:hidden">
            <Button onClick={copyPrompt} className="min-h-11">
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Prompt copié" : "Copier le prompt maître"}
            </Button>
            <Button variant="outline" onClick={printGuide} className="min-h-11">
              <Printer className="size-4" /> Imprimer / Enregistrer en PDF
            </Button>
            <Button variant="outline" asChild className="min-h-11">
              <a href="/docs/guide-import-json-archipoint.md" download>
                <Download className="size-4" /> Télécharger le guide
              </a>
            </Button>
            <Button variant="ghost" asChild className="min-h-11">
              <Link to="/">Retour au tableau de bord <ArrowRight className="size-4" /></Link>
            </Button>
          </div>
          <div className="mt-5 rounded-xl border border-border bg-background/70 p-3 text-xs leading-5 text-muted-foreground print:hidden">
            <Sparkles className="mr-1 inline size-3.5 text-primary" />
            Astuce : le prompt maître demande à l’IA de montrer les éléments prévus avant de générer le JSON. Tu peux corriger l'aperçu avant de le valider.
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">Le parcours</p>
          <h2 className="mt-2 text-2xl font-semibold">5 étapes, de l'idée à l'import</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <article key={step.number} className="relative rounded-2xl border border-border bg-card p-4 transition-transform duration-300 hover:-translate-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tabular-nums text-muted-foreground">{step.number} / 05</span>
                  <span className={index === 0 ? "relative flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary" : "flex size-9 items-center justify-center rounded-xl bg-secondary text-foreground"}>
                    {index === 0 && <span className="absolute inset-0 animate-ping rounded-xl bg-primary/10" />}
                    <Icon className="relative size-4" />
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-semibold">{step.title}</h3>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{step.text}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">Explorer</p>
          <h2 className="mt-2 text-2xl font-semibold">Les rubriques d'aide</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Ouvre une rubrique pour voir les conseils, ou accède directement à la page concernée.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <article className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-3"><PlayCircle className="size-5 text-primary" /><h3 className="font-semibold">Visite guidée</h3></div>
            <p className="mt-2 text-sm leading-5 text-muted-foreground">Un parcours interactif qui montre les principales zones de l'application.</p>
            <Button variant="outline" className="mt-4 w-full" onClick={() => window.dispatchEvent(new CustomEvent("archipoint:open-guide"))}>Lancer le tour</Button>
          </article>
          <article className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-3"><FileJson className="size-5 text-primary" /><h3 className="font-semibold">Import JSON avec l’IA de ton choix</h3></div>
            <p className="mt-2 text-sm leading-5 text-muted-foreground">Structure les idées, vérifie un aperçu JSON ou colle un tableau Excel de pilotage d’émission.</p>
            <a href="#json-workflow" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">Voir le guide <ArrowRight className="size-4" /></a>
          </article>
          <article className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-3"><BookOpen className="size-5 text-primary" /><h3 className="font-semibold">Chantiers</h3></div>
            <p className="mt-2 text-sm leading-5 text-muted-foreground">Retrouve les informations du terrain, la localisation, les équipes et l'avancement.</p>
            <Button variant="outline" asChild className="mt-4 w-full"><Link to="/chantiers">Ouvrir les chantiers</Link></Button>
          </article>
          <article className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-3"><ListChecks className="size-5 text-primary" /><h3 className="font-semibold">Projets et tâches</h3></div>
            <p className="mt-2 text-sm leading-5 text-muted-foreground">Structure les missions, découpe le travail en actions et suit leur progression.</p>
            <div className="mt-4 flex gap-2"><Button variant="outline" asChild className="min-w-0 flex-1"><Link to="/projets">Projets</Link></Button><Button variant="outline" asChild className="min-w-0 flex-1"><Link to="/taches">Tâches</Link></Button></div>
          </article>
          <article className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-3"><CheckCircle2 className="size-5 text-primary" /><h3 className="font-semibold">Présences</h3></div>
            <p className="mt-2 text-sm leading-5 text-muted-foreground">Consulte la page de présence et suis les options de pointage disponibles pour ton compte.</p>
            <Button variant="outline" asChild className="mt-4 w-full"><Link to="/presences">Ouvrir les présences</Link></Button>
          </article>
          <article className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-3"><ClipboardPaste className="size-5 text-primary" /><h3 className="font-semibold">Congés et calendrier</h3></div>
            <p className="mt-2 text-sm leading-5 text-muted-foreground">Retrouve les demandes de congé et les événements depuis les pages dédiées.</p>
            <div className="mt-4 flex gap-2"><Button variant="outline" asChild className="min-w-0 flex-1"><Link to="/conges">Congés</Link></Button><Button variant="outline" asChild className="min-w-0 flex-1"><Link to="/calendrier">Calendrier</Link></Button></div>
          </article>
        </div>
      </section>

      <section id="json-workflow" className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <article className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><WandSparkles className="size-5" /></div>
            <div>
              <h2 className="font-semibold">Exemple de demande</h2>
              <p className="text-xs text-muted-foreground">Tu n'as pas besoin d'écrire en JSON.</p>
            </div>
          </div>
          <blockquote className="mt-4 rounded-xl border border-border bg-background p-4 text-sm leading-6">
            « Analyse ce tableau Excel de pilotage d’émission. Identifie les colonnes et associe-les aux champs ArchiPoint. Conserve les codes, missions, lots, taux, échéances, objectifs et observations. Signale les doublons, valeurs manquantes ou ambiguës. Montre-moi la correspondance et un aperçu, puis après ma validation génère le JSON pilotage_emission_import au format attendu par ArchiPoint. »
          </blockquote>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            l’IA doit clarifier les informations indispensables, proposer une organisation, présenter les éléments à ajouter, puis attendre ta validation.
          </p>
        </article>
        <article className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600"><CheckCircle2 className="size-5" /></div>
            <div>
              <h2 className="font-semibold">Avant de valider</h2>
              <p className="text-xs text-muted-foreground">La vérification reste importante.</p>
            </div>
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            {[
              "Les noms et les responsables sont corrects.",
              "Les tâches sont liées au bon projet si l'association est connue.",
              "Les dates et priorités correspondent à ton besoin.",
              "Les propositions de l’IA ne sont pas présentées comme des faits.",
              "Tu sais quels types sont réellement importables.",
            ].map((item) => <li key={item} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span>{item}</span></li>)}
          </ul>
        </article>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-semibold">Ce qui est importable aujourd'hui</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          L’import JSON prend en charge les chantiers, projets et tâches. Le pilotage d’émission est importé depuis un JSON généré dans ChatGPT à partir du tableau Excel : copie le JSON, puis fais Ctrl+V / Cmd+V n’importe où dans ArchiPoint pour ouvrir le panneau d’import global et ajouter chaque fiche après vérification. Les employés, présences, congés et événements ne sont pas importables via le flux JSON actuel.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Chantiers", "Nom obligatoire, localisation, équipe et avancement si connus.", true],
            ["Projets", "Nom, localisation, maître d'ouvrage et chef de projet obligatoires.", true],
            ["Tâches", "Titre obligatoire, statut, priorité, responsable et échéance si connus.", true],
            ["Pilotage d’émission", "Coller le tableau Excel dans ChatGPT, générer le JSON, puis faire Ctrl+V / Cmd+V n’importe où dans ArchiPoint pour prévisualiser et ajouter les fiches projet.", true],
            ["Employés", "Import non activé dans le flux JSON actuel.", false],
            ["Présences et congés", "Import non activé dans le flux JSON actuel.", false],
            ["Événements", "Import non activé dans le flux JSON actuel.", false],
          ].map(([title, description, enabled]) => (
            <div key={String(title)} className="flex gap-3 rounded-xl border border-border p-3">
              <span className={enabled ? "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" : "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground"}>
                {enabled ? <Check className="size-3.5" /> : <FileText className="size-3.5" />}
              </span>
              <div>
                <p className="text-sm font-medium">{title}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Prompt maître pour l’IA</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Copie ce prompt au début d'une nouvelle conversation. Ensuite, décris tes idées normalement : l’IA t’aidera à les structurer avant de générer le JSON.
            </p>
          </div>
          <Button variant="outline" onClick={copyPrompt}><Copy className="size-4" /> Copier le prompt</Button>
        </div>
        <details className="mt-4 rounded-xl border border-border bg-background">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Afficher le prompt complet</summary>
          <pre className="max-h-[440px] overflow-auto whitespace-pre-wrap break-words border-t border-border p-4 text-xs leading-5 text-muted-foreground">{JSON_PROMPT}</pre>
        </details>
      </section>

      <section className="rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6 print:hidden">
        <h2 className="font-semibold">Besoin de revoir les pages principales ?</h2>
        <p className="mt-2 text-sm text-muted-foreground">Relance la visite interactive pour découvrir le tableau de bord, les présences, les chantiers, les projets et les tâches.</p>
        <Button className="mt-4" onClick={() => window.dispatchEvent(new CustomEvent("archipoint:open-guide"))}>
          <PlayCircle className="size-4" /> Lancer la visite guidée
        </Button>
      </section>

      <p className="pb-4 text-center text-xs text-muted-foreground print:hidden">
        Guide interne ArchiPoint · by Archimed
      </p>
    </div>
  );
}
