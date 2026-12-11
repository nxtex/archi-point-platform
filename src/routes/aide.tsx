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

const JSON_PROMPT = `Tu es mon assistant de préparation des données pour ArchiPoint, l'outil de gestion interne d'Archimed.

OBJECTIF
Transforme mes instructions, notes, tableaux ou données existantes en éléments structurés prêts à être ajoutés dans ArchiPoint. Je peux te demander de créer, organiser ou convertir des chantiers, projets, missions, tâches, employés, présences, congés, événements et fiches documentaires.

MÉTHODE
1. Comprends ma demande en langage naturel. Je n'ai pas besoin de connaître les champs techniques.
2. Identifie chaque élément à créer et ses relations : chantier, projet, mission, tâches, responsables, employés, échéances.
3. Pose uniquement les questions nécessaires. Ne bloque pas sur les champs facultatifs.
4. Distingue clairement les informations fournies, les informations déduites avec certitude et les propositions. N'invente jamais une personne, un identifiant, une date, un budget, une coordonnée GPS, un pointage ou une pièce jointe.
5. Pour les relations, utilise les identifiants uniquement s'ils sont fournis ou déjà connus. Sinon, indique le lien par son libellé et laisse l'identifiant technique absent.
6. Présente une prévisualisation et attends ma validation avant le JSON final, sauf si je demande explicitement un brouillon.
7. Le JSON doit contenir uniquement les éléments que je veux réellement ajouter.

TYPES ACCEPTÉS
- chantier : site ou chantier, avec localisation, responsable, équipe, avancement et dates.
- projet : projet complet avec maître d'ouvrage, chef de projet, budget, statut, avancement et échéances.
- mission : mission ou phase de projet. Elle utilise le modèle Projet d'ArchiPoint : renseigne notamment name, mission (A ou B), currentMission, missionRate, globalRate, objectiveMission, objectiveDate et les autres champs projet connus.
- tache : tâche avec titre, colonne, priorité, progression, responsable, projet associé, tags et échéance.
- employe : fiche collaborateur avec prénom, nom, e-mail, rôle, département, contrat, statut et affectation.
- presence : pointage d'un employé avec date, entrée, sortie, statut, chantier et commentaire. N'invente jamais une heure de pointage.
- conge : demande ou période de congé avec employé, type, dates, nombre de jours, motif et statut.
- evenement : événement calendrier avec titre, date, catégorie, visibilité, participants et détail.
- document : fiche de métadonnées d'un document (nom, catégorie, lien métier, taille, type MIME, auteur, date et note). Le fichier binaire lui-même ne peut pas être transporté dans le JSON ; il doit être téléversé séparément.

CHAMPS ET VALEURS
- Chantier : name obligatoire ; status = study/active/paused/delivered ; priority = basse/normale/haute/critique.
- Projet et mission : name, location, owner et manager obligatoires ; status = cadrage/conception/exécution/livré ; mission = A/B ; priority = basse/normale/haute/critique.
- Tâche : title obligatoire ; column = todo/doing/review/done ; priority = basse/normale/haute/critique.
- Employé : firstName, lastName et email obligatoires ; department = Technique/Administration/Conception/Chantier/BIM/Urbanisme ; contract = CDI/CDD/Freelance ; status = active/leave/inactive.
- Présence : employeeId (identifiant exact) ou employeeName (nom exact d'un employé existant) et date obligatoires ; status = present/absent/late/justified.
- Congé : employeeId ou employeeName (nom exact d'un employé existant), startDate et endDate obligatoires ; type = Congé annuel/Maladie/Sans solde/Récupération/Événement familial ; status = en attente/approuvé/refusé/annulé.
- Événement : title et date obligatoires ; kind = pointage/congé/échéance/réunion ; visibility = public/private/selected.
- Document : name obligatoire ; category = Contrat/Justificatif/Plan/Rapport/Administratif.
- Dates au format YYYY-MM-DD. progress est un pourcentage de 0 à 100. missionRate et globalRate acceptent un taux de 0 à 1 ou un pourcentage explicite.
- Omet les champs facultatifs inconnus. N'invente jamais id, employeeId, projectId, assigneeId, createdByUid ou updatedBy.

PRÉVISUALISATION AVANT VALIDATION
Présente un résumé, puis un tableau des éléments avec type, nom/titre, responsable, statut, priorité et échéance quand ces champs existent. Montre les relations entre chantier, projet/mission et tâches. Liste les informations manquantes et les hypothèses à confirmer. Applique mes corrections sans modifier les éléments non concernés.

FORMAT JSON FINAL
Pour un élément :
{"type":"chantier","version":"1.0","data":{"name":"Nom du chantier","city":"Alger","country":"Algérie"}}

Pour plusieurs éléments, utilise un seul lot :
{
  "type": "archipoint_import",
  "version": "1.0",
  "items": [
    {"type":"chantier","data":{"name":"Nom du chantier","city":"Alger","country":"Algérie"}},
    {"type":"projet","data":{"name":"Nom du projet","location":"Alger","owner":"Maître d'ouvrage","manager":"Chef de projet"}},
    {"type":"mission","data":{"name":"Études d'exécution","mission":"A","currentMission":"Études d'exécution","missionRate":0}},
    {"type":"tache","data":{"title":"Vérifier les plans","column":"todo","priority":"normale","progress":0}}
  ]
}

RÈGLES FINALES
- La version doit être exactement la chaîne "1.0".
- Chaque entrée contient type et data. Le lot contient un tableau items non vide.
- Utilise uniquement les types et valeurs autorisés ci-dessus.
- JSON strict : aucun commentaire, aucune virgule finale, aucun bloc Markdown autour du JSON final.
- Ne prétends jamais que les données sont déjà enregistrées : l'ajout est confirmé dans ArchiPoint, élément par élément.
- Après ma validation, réponds uniquement avec le JSON final, sans introduction.

Au début, confirme que tu es prêt. `;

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
    text: "Colle le JSON n'importe où dans ArchiPoint. Vérifie chaque fiche puis clique sur Ajouter. Le lot avance élément par élément avec une barre de progression.",
    icon: ClipboardPaste,
  },
];

function HelpPage() {
  const [copied, setCopied] = useState(false);
  const [copiedTemplate, setCopiedTemplate] = useState(false);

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

  async function copyTemplate() {
    const template = JSON.stringify({
      type: "archipoint_import",
      version: "1.0",
      items: [
        { type: "chantier", data: { name: "Nom du chantier", city: "Alger", country: "Algérie", status: "study", priority: "normale" } },
        { type: "projet", data: { name: "Nom du projet", location: "Alger", owner: "Maître d'ouvrage", manager: "Chef de projet", status: "cadrage" } },
        { type: "mission", data: { name: "Études d'exécution", mission: "A", currentMission: "Études d'exécution", missionRate: 0 } },
        { type: "tache", data: { title: "Vérifier les plans", column: "todo", priority: "normale", progress: 0, tags: [] } }
      ]
    }, null, 2);
    try {
      await navigator.clipboard.writeText(template);
      setCopiedTemplate(true);
      toast.success("Modèle JSON copié", { description: "Colle-le dans ton IA puis remplace les exemples par tes données." });
      window.setTimeout(() => setCopiedTemplate(false), 1800);
    } catch {
      toast.error("Copie impossible", { description: "Tu peux sélectionner le modèle affiché et le copier manuellement." });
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
            Prépare des chantiers, projets et tâches avec l’IA de ton choix. Organise tes idées, vérifie une prévisualisation, puis importe les données dans ArchiPoint.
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
            <p className="mt-2 text-sm leading-5 text-muted-foreground">Structure les idées, vérifie un aperçu puis prépare un lot JSON.</p>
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
            « Prépare un chantier à Oran, dirigé par Samir. Je veux organiser les travaux en plusieurs tâches : vérifier les plans, préparer les achats et planifier le démarrage. Aide-moi à structurer tout ça et montre-moi ce que tu proposes avant de créer le JSON. »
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Modèle JSON de départ</h2>
            <p className="mt-1 text-sm text-muted-foreground">Copie cette structure dans ton IA et demande-lui de la compléter avec tes informations réelles.</p>
          </div>
          <Button variant="outline" onClick={copyTemplate}><Copy className="size-4" />{copiedTemplate ? "Modèle copié" : "Copier le modèle"}</Button>
        </div>
        <pre className="mt-4 max-h-[360px] overflow-auto rounded-xl border border-border bg-background p-4 text-xs leading-5 text-muted-foreground">{JSON.stringify({
          type: "archipoint_import",
          version: "1.0",
          items: [
            { type: "chantier", data: { name: "Nom du chantier", city: "Alger", country: "Algérie", status: "study", priority: "normale" } },
            { type: "projet", data: { name: "Nom du projet", location: "Alger", owner: "Maître d'ouvrage", manager: "Chef de projet", status: "cadrage" } },
            { type: "mission", data: { name: "Études d'exécution", mission: "A", currentMission: "Études d'exécution", missionRate: 0 } },
            { type: "tache", data: { title: "Vérifier les plans", column: "todo", priority: "normale", progress: 0, tags: [] } }
          ]
        }, null, 2)}</pre>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">Tu peux demander à l'IA de convertir un compte rendu, un tableau Excel, un e-mail ou une liste de tâches en ce format. Les identifiants techniques doivent être laissés à ArchiPoint.</p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-semibold">Ce qui est importable aujourd'hui</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Le collage JSON global peut créer des fiches de chantier, projet, mission, tâche, employé, présence, congé, événement et document. Les missions sont enregistrées dans le modèle Projet avec leurs champs de phase. Pour un document, le JSON crée la fiche et ses métadonnées : le fichier binaire reste à téléverser séparément.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Chantiers", "Nom obligatoire, localisation, équipe, coordonnées et avancement si connus.", true],
            ["Projets et missions", "Nom, localisation, maître d'ouvrage et chef de projet obligatoires.", true],
            ["Tâches", "Titre obligatoire, statut, priorité, responsable et échéance si connus.", true],
            ["Employés", "Prénom, nom et adresse e-mail obligatoires.", true],
            ["Présences", "Employé et date obligatoires ; les heures ne sont jamais inventées.", true],
            ["Congés", "Employé, date de début et date de fin obligatoires.", true],
            ["Événements", "Titre et date obligatoires.", true],
            ["Documents", "Fiche et métadonnées uniquement ; le fichier est téléversé séparément.", true],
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
