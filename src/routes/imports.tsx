import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, CloudUpload, Copy, FileSpreadsheet, XCircle, ClipboardPaste, Workflow } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { KpiCard, PageHeader, Panel } from "@/components/kit";
import { ChangeTimeline } from "@/components/kit/history";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useEmployees, useImportAttendance, useSaveEmployee, useProjects, useSaveProject } from "@/data/hooks";
import { newId } from "@/data/store";
import { computeDay } from "@/data/rules";
import type { AttendanceRecord, Employee, Project } from "@/data/types";
import { useAuth } from "@/lib/auth";
import { normalize } from "@/lib/search";
import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/imports")({
  head: () => ({
    meta: [
      { title: "Import des pointages — ArchiPoint." },
      { name: "description", content: "Importez vos pointages CSV, XLS ou XLSX avec détection automatique des colonnes." },
      { property: "og:title", content: "Import des pointages — ArchiPoint." },
      { property: "og:description", content: "Drag and drop, prévisualisation et rapport d'import détaillé." },
      { property: "og:url", content: "/imports" },
    ],
    links: [{ rel: "canonical", href: "/imports" }],
  }),
  component: ImportsPage,
});

interface Parsed {
  name: string;
  columns: string[];
  mapped: Record<string, string>;
  rows: string[][];
  allRows: string[][];
  duplicates: number;
  errors: number;
}

const FIELD_HINTS: Array<[string, string[]]> = [
  ["Collaborateur", ["nom", "name", "employe", "collaborateur", "matricule"]],
  ["Date", ["date", "jour", "day"]],
  ["Entrée", ["entree", "arrivee", "in", "checkin", "debut"]],
  ["Sortie", ["sortie", "depart", "out", "checkout", "fin"]],
  ["Chantier", ["chantier", "site", "projet", "lieu"]],
];

function detect(columns: string[]) {
  const mapped: Record<string, string> = {};
  for (const [field, hints] of FIELD_HINTS) {
    const found = columns.find((c) => hints.some((h) => c.toLowerCase().replace(/[éè]/g, "e").includes(h)));
    mapped[field] = found ?? "—";
  }
  return mapped;
}

/** Normalise une date issue d'un export (JJ/MM/AAAA ou AAAA-MM-JJ). */
function toIsoDate(value: string): string | null {
  const raw = value.trim();
  const fr = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (fr) {
    const [, d, m, y] = fr;
    const year = y!.length === 2 ? `20${y}` : y!;
    return `${year}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
  }
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2]!.padStart(2, "0")}-${iso[3]!.padStart(2, "0")}`;
  return null;
}

function toTime(value: string): string | null {
  const m = value.trim().match(/^(\d{1,2})[:h.]?(\d{2})?/);
  if (!m) return null;
  return `${m[1]!.padStart(2, "0")}:${(m[2] ?? "00").padStart(2, "0")}`;
}

function ImportsPage() {
  const [dragging, setDragging] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState<number | null>(null);
  const [emissionText, setEmissionText] = useState("");
  const [emissionPreview, setEmissionPreview] = useState<Project[]>([]);
  const [emissionBusy, setEmissionBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: employees } = useEmployees();
  const { data: projects = [] } = useProjects();
  const { settings } = useSettings();
  const { user, can } = useAuth();
  const importAttendance = useImportAttendance();
  const saveEmployee = useSaveEmployee();
  const saveProject = useSaveProject();

  async function handleFile(file: File) {
    setBusy(true);
    setImported(null);
    try {
      let columns: string[] = [];
      let rows: string[][] = [];
      let allRows: string[][] = [];
      if (/\.(xlsx|xls)$/i.test(file.name)) {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]!]!;
        const json = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false });
        columns = (json[0] ?? []).map(String);
        allRows = json.slice(1).map((r) => (r ?? []).map((c) => String(c ?? "")));
        rows = allRows.slice(0, 8);
      } else {
        const Papa = (await import("papaparse")).default;
        const text = await file.text();
        const res = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true });
        columns = (res.data[0] ?? []).map(String);
        allRows = res.data.slice(1).map((r) => r.map((c) => String(c ?? "")));
        rows = allRows.slice(0, 8);
      }
      const keys = allRows.map((r) => r.join("|"));
      const duplicates = keys.length - new Set(keys).size;
      setParsed({
        name: file.name,
        columns,
        mapped: detect(columns),
        rows,
        allRows,
        duplicates,
        errors: rows.filter((r) => r.length !== columns.length).length,
      });
      toast.success("Fichier analysé", {
        description: `${columns.length} colonnes · ${allRows.length} lignes détectées`,
      });
    } catch {
      toast.error("Fichier illisible", { description: "Formats acceptés : CSV, XLS, XLSX." });
    } finally {
      setBusy(false);
    }
  }

  function prepareEmissionPaste() {
    try {
      const parsedJson = JSON.parse(emissionText) as unknown;
      const root = parsedJson as { type?: string; version?: string; items?: unknown[]; data?: Record<string, unknown> };
      const rawItems = Array.isArray(parsedJson)
        ? parsedJson
        : Array.isArray(root.items)
          ? root.items
          : root.data && typeof root.data === "object"
            ? [{ type: root.type ?? "pilotage_emission", data: root.data }]
            : null;
      if (!rawItems?.length) {
        toast.error("Format JSON invalide", { description: "Attendu : un objet avec items, ou un tableau d'éléments pilotage_emission." });
        return;
      }
      const getData = (item: unknown): Record<string, unknown> | null => {
        if (!item || typeof item !== "object") return null;
        const candidate = item as { type?: string; data?: Record<string, unknown> };
        if (candidate.type && !["pilotage_emission", "projet", "project"].includes(candidate.type)) return null;
        const data = candidate.data && typeof candidate.data === "object" ? candidate.data : item as Record<string, unknown>;
        return data;
      };
      const text = (data: Record<string, unknown>, ...keys: string[]) => {
        for (const key of keys) {
          const value = data[key];
          if (value !== undefined && value !== null && String(value).trim() !== "") return String(value).trim();
        }
        return "";
      };
      const numeric = (value: unknown, fallback = 0) => {
        if (value === undefined || value === null || String(value).trim() === "") return fallback;
        const raw = String(value).trim();
        const parsed = Number(raw.replace(/[%\\s]/g, "").replace(",", "."));
        if (!Number.isFinite(parsed)) return fallback;
        return raw.includes("%") && parsed > 1 ? parsed / 100 : parsed;
      };
      const rate = (value: unknown, fallback = 0) => {
        const parsed = numeric(value, fallback);
        return (String(value ?? "").includes("%") || parsed > 1) ? parsed / 100 : parsed;
      };
      const date = (value: unknown) => {
        const raw = String(value ?? "").trim();
        return raw ? (toIsoDate(raw) ?? raw) : "";
      };
      const next: Project[] = rawItems.map((item, index) => {
        const data = getData(item);
        if (!data) throw new Error("Un élément n'est pas de type pilotage_emission.");
        const name = text(data, "name", "projectName", "nomProjet", "nom_projet", "intitule", "projet");
        const codeText = text(data, "code", "projectCode", "codeProjet", "code_projet");
        if (!name && !codeText) throw new Error("Chaque ligne doit contenir un nom de projet ou un code projet.");
        const existing = projects.find((p) =>
          (codeText && String(p.code) === codeText) ||
          (name && normalize(p.name) === normalize(name))
        );
        const statusRaw = normalize(text(data, "status", "statut"));
        const status: Project["status"] = statusRaw.includes("liv") ? "livré" : statusRaw.includes("exec") ? "exécution" : statusRaw.includes("conc") ? "conception" : existing?.status ?? "cadrage";
        const priorityRaw = normalize(text(data, "priority", "priorite", "priorité"));
        const priority: Project["priority"] = priorityRaw.includes("crit") ? "critique" : priorityRaw.includes("haut") ? "haute" : priorityRaw.includes("bas") ? "basse" : existing?.priority ?? "normale";
        const globalRate = rate(data.globalRate ?? data.tauxGlobal ?? data.taux_global, existing?.globalRate ?? 0);
        const progressRaw = data.progress ?? data.progression;
        const progress = progressRaw !== undefined ? Math.max(0, Math.min(100, numeric(progressRaw))) : Math.round(globalRate * 100);
        const missionRaw = text(data, "mission", "phase").toUpperCase();
        return {
          id: existing?.id ?? newId("proj"),
          code: Number(codeText) || existing?.code || (index + 1),
          mission: missionRaw === "B" ? "B" : missionRaw === "A" ? "A" : existing?.mission ?? "A",
          lot: text(data, "lot", "lotTechnique", "lot_technique") || existing?.lot || "",
          location: text(data, "location", "localisation", "lieu", "ville") || existing?.location || "",
          owner: text(data, "owner", "maitreOuvrage", "maitre_ouvrage", "client") || existing?.owner || "",
          odsDate: date(data.odsDate ?? data.ods ?? data.ordreService) || existing?.odsDate || "",
          currentMission: text(data, "currentMission", "missionEnCours", "mission_en_cours") || existing?.currentMission || "",
          missionRate: rate(data.missionRate ?? data.tauxMission ?? data.taux_mission, existing?.missionRate ?? 0),
          globalRate,
          previousGlobalRate: existing?.previousGlobalRate,
          monthProgress: numeric(data.monthProgress ?? data.realiseMois ?? data.realise_du_mois, existing?.monthProgress ?? 0),
          objectiveDate: date(data.objectiveDate ?? data.dateObjectif ?? data.date_objectif) || existing?.objectiveDate,
          objectiveMission: text(data, "objectiveMission", "objectifMission") || existing?.objectiveMission,
          objectiveMissionRate: data.objectiveMissionRate !== undefined ? numeric(data.objectiveMissionRate) : existing?.objectiveMissionRate,
          objectiveGlobalRate: data.objectiveGlobalRate !== undefined ? numeric(data.objectiveGlobalRate) : existing?.objectiveGlobalRate,
          requiredGlobalProgress: data.requiredGlobalProgress !== undefined ? numeric(data.requiredGlobalProgress) : existing?.requiredGlobalProgress,
          nextDeposit: date(data.nextDeposit ?? data.prochaineEmission ?? data.prochaine_emission ?? data.prochainDepot) || existing?.nextDeposit || "",
          monthDone: numeric(data.monthDone ?? data.realiseMois ?? data.realise_du_mois, existing?.monthDone ?? 0),
          nextMonth: numeric(data.nextMonth ?? data.objectifMoisSuivant ?? data.objectif_mois_suivant, existing?.nextMonth ?? 0),
          observations: text(data, "observations", "observation", "commentaires") || existing?.observations || "",
          name: name || existing?.name || codeText,
          client: text(data, "client", "owner", "maitreOuvrage", "maitre_ouvrage") || existing?.client || "",
          budget: numeric(data.budget, existing?.budget ?? 0),
          spent: numeric(data.spent ?? data.depenses, existing?.spent ?? 0),
          status, priority,
          manager: text(data, "manager", "chefProjet", "chef_projet", "responsable") || existing?.manager || "",
          progress,
          taskIds: existing?.taskIds ?? [],
          dueAt: date(data.dueAt ?? data.echeance ?? data.dateLivraison) || existing?.dueAt || "",
          image: existing?.image || "",
        };
      }).filter((p) => p.name.trim());
      setEmissionPreview(next);
      toast.success("JSON prêt à vérifier", { description: `${next.length} projet(s) reconnu(s) dans le JSON.` });
    } catch (error) {
      toast.error("JSON invalide ou incomplet", { description: error instanceof Error ? error.message : "Vérifie la syntaxe JSON et réessaie." });
    }
  }

  async function confirmEmissionImport() {
    if (!can("write") || !emissionPreview.length) return;
    setEmissionBusy(true);
    try {
      for (const project of emissionPreview) {
        const previous = projects.find((p) => p.id === project.id) ?? null;
        await saveProject.mutateAsync({ next: project, previous, user: user?.name });
      }
      toast.success("Pilotage d'émission intégré", { description: `${emissionPreview.length} projet(s) créé(s) ou mis à jour.` });
      setEmissionText("");
      setEmissionPreview([]);
    } catch {
      toast.error("Import partiel ou échoué", { description: "Vérifie les droits et les données, puis consulte la gestion de projet avant de relancer." });
    } finally {
      setEmissionBusy(false);
    }
  }

  /** Convertit les lignes du fichier en pointages, en créant les employés manquants. */
  async function confirmImport() {
    if (!parsed) return;
    const index = (name: string) => parsed.columns.findIndex((c) => c === name);
    const cols = {
      who: index(parsed.mapped["Collaborateur"] ?? ""),
      date: index(parsed.mapped["Date"] ?? ""),
      in: index(parsed.mapped["Entrée"] ?? ""),
      out: index(parsed.mapped["Sortie"] ?? ""),
      site: index(parsed.mapped["Chantier"] ?? ""),
    };
    if (cols.who < 0 || cols.date < 0) {
      toast.error("Colonnes insuffisantes", {
        description: "Un collaborateur et une date sont nécessaires pour intégrer les pointages.",
      });
      return;
    }

    const roster = [...(employees ?? [])];
    const created: Employee[] = [];
    const records: AttendanceRecord[] = [];

    for (const row of parsed.allRows) {
      const who = (row[cols.who] ?? "").trim();
      const date = toIsoDate(row[cols.date] ?? "");
      if (!who || !date) continue;

      let employee = roster.find(
        (e) =>
          normalize(`${e.firstName} ${e.lastName}`) === normalize(who) ||
          normalize(e.employeeNumber) === normalize(who),
      );

      if (!employee) {
        const [firstName, ...rest] = who.split(/\s+/);
        employee = {
          id: newId("emp"),
          employeeNumber: `IMP-${roster.length + created.length + 1}`,
          firstName: firstName ?? who,
          lastName: rest.join(" ") || "—",
          role: "Collaborateur",
          department: "Technique",
          email: "",
          phone: "",
          photo: "",
          hiredAt: date,
          status: "active",
          site: (cols.site >= 0 ? row[cols.site] : "") || "Non affecté",
          monthHours: 0,
          yearHours: 0,
          attendanceRate: 100,
          lateCount: 0,
          absenceCount: 0,
          justifiedCount: 0,
          contract: "CDI",
        };
        roster.push(employee);
        created.push(employee);
      }

      const checkIn = cols.in >= 0 ? toTime(row[cols.in] ?? "") : null;
      const checkOut = cols.out >= 0 ? toTime(row[cols.out] ?? "") : null;
      const base = {
        id: `att-import-${employee.id}-${date}`,
        employeeId: employee.id,
        date,
        checkIn,
        checkOut,
        hours: 0,
        status: "present" as const,
        site: (cols.site >= 0 ? row[cols.site] : "") || employee.site,
        comment: `Importé depuis ${parsed.name}`,
      };
      const computed = computeDay(base, settings);
      records.push({ ...base, hours: computed.hours, status: computed.status });
    }

    if (!records.length) {
      toast.error("Aucune ligne exploitable", { description: "Vérifiez les colonnes collaborateur et date." });
      return;
    }

    for (const employee of created) {
      await saveEmployee.mutateAsync({ next: employee, previous: null, user: user?.name });
    }

    const count = await importAttendance.mutateAsync({
      records,
      user: user?.name,
      fileName: parsed.name,
    });
    setImported(count);
    toast.success("Import terminé", {
      description: `${count} pointages intégrés · ${created.length} collaborateur(s) créé(s) · ${parsed.duplicates} doublon(s) ignoré(s).`,
    });
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ressources humaines"
        title="Import des pointages"
        description="Déposez un fichier CSV ou Excel : les colonnes sont reconnues automatiquement, sans configuration manuelle."
        actions={
          <Button variant="outline" onClick={() => inputRef.current?.click()}>
            <FileSpreadsheet className="size-4" /> Choisir un fichier
          </Button>
        }
      />

      <Panel title="Pilotage d’émission — importer le JSON généré par ChatGPT" description="Colle ici le JSON que ChatGPT a préparé à partir de ton tableau Excel. Le tableau Excel ne se colle pas dans cette zone.">
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Parcours conseillé : Excel → ChatGPT → JSON → cette zone → prévisualisation → confirmation.</p>
          <Textarea
            value={emissionText}
            onChange={(event) => { setEmissionText(event.target.value); setEmissionPreview([]); }}
            placeholder={'Colle ici le JSON généré par ChatGPT…\n{ "type": "pilotage_emission_import", "version": "1.0", "items": [...] }'}
            className="min-h-48 font-mono text-xs"
            aria-label="JSON de pilotage d’émission"
          />
          <div className="flex flex-wrap gap-2">
            <Button onClick={prepareEmissionPaste} disabled={!emissionText.trim()}>
              <ClipboardPaste className="size-4" /> Analyser le JSON
            </Button>
            <Button variant="outline" onClick={() => { setEmissionText(""); setEmissionPreview([]); }}>Effacer</Button>
          </div>
          {emissionPreview.length > 0 && (
            <Panel title="Prévisualisation du pilotage d’émission" description={`${emissionPreview.length} projet(s) — aucune donnée n’est enregistrée avant confirmation.`}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2">Code</th><th className="px-3 py-2">Projet</th><th className="px-3 py-2">Mission</th><th className="px-3 py-2">Lot</th><th className="px-3 py-2">Taux global</th><th className="px-3 py-2">Prochaine émission</th><th className="px-3 py-2">Responsable</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {emissionPreview.map((project) => <tr key={project.id}>
                      <td className="px-3 py-2">{project.code}</td><td className="px-3 py-2">{project.name}</td><td className="px-3 py-2">{project.mission}</td><td className="px-3 py-2">{project.lot || "—"}</td><td className="px-3 py-2">{Math.round(project.globalRate * 100)}%</td><td className="px-3 py-2">{project.nextDeposit || "—"}</td><td className="px-3 py-2">{project.manager || "—"}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
              <Button className="mt-4" onClick={() => void confirmEmissionImport()} disabled={!can("write") || emissionBusy}>
                {emissionBusy ? "Intégration…" : "Confirmer l’intégration"}
              </Button>
            </Panel>
          )}
        </div>
      </Panel>

      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xls,.xlsx"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        className={cn(
          "rule-grid flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface px-6 py-16 text-center transition-colors duration-200",
          dragging && "border-primary bg-primary-soft",
        )}
      >
        <CloudUpload className={cn("size-8 transition-transform duration-300", dragging ? "-translate-y-1 text-primary" : "text-muted-foreground")} />
        <h2 className="mt-4 text-display text-xl">Glissez votre fichier de pointage ici</h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          CSV, XLS ou XLSX. Détection automatique des colonnes collaborateur, date, entrée, sortie et chantier.
        </p>
        <Button className="mt-6" onClick={() => inputRef.current?.click()} disabled={busy}>
          {busy ? "Analyse…" : "Parcourir"}
        </Button>
      </div>

      {parsed ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Lignes prévisualisées" value={parsed.rows.length} icon={FileSpreadsheet} accent />
            <KpiCard label="Colonnes détectées" value={parsed.columns.length} icon={CheckCircle2} />
            <KpiCard label="Doublons" value={parsed.duplicates} icon={Copy} />
            <KpiCard label="Erreurs" value={parsed.errors} icon={XCircle} />
          </section>

          <Panel title="Correspondance automatique" description={parsed.name}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(parsed.mapped).map(([field, column]) => (
                <div key={field} className="rounded-lg border border-border p-3">
                  <p className="text-[0.66rem] uppercase tracking-[0.18em] text-muted-foreground">{field}</p>
                  <p className={cn("mt-1 truncate text-sm", column === "—" && "text-destructive")}>{column}</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel
            title="Prévisualisation"
            bodyClassName="p-0"
            actions={
              <Button
                onClick={() => void confirmImport()}
                disabled={!can("write") || importAttendance.isPending}
              >
                {importAttendance.isPending ? "Intégration…" : "Confirmer l'import"}
              </Button>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                    {parsed.columns.map((c) => (
                      <th key={c} className="whitespace-nowrap px-5 py-3 font-normal">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {parsed.rows.map((r, i) => (
                    <tr key={i} className="hover:bg-surface">
                      {r.map((c, j) => (
                        <th key={j} scope="row" className="whitespace-nowrap px-5 py-2.5 text-left font-normal">{c}</th>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {imported !== null && (
              <p className="flex items-center gap-2 border-t border-border px-5 py-4 text-sm text-success">
                <CheckCircle2 className="size-4" /> {imported} pointages intégrés au registre des présences.
              </p>
            )}
          </Panel>

          <Panel title="Historique des imports">
            <ChangeTimeline scope="rh" limit={6} emptyHint="Les imports confirmés seront tracés ici." />
          </Panel>
        </>
      ) : (
        <Panel title="Historique des imports">
          <ChangeTimeline
            scope="rh"
            limit={6}
            emptyHint="Les imports confirmés apparaîtront ici avec leur rapport détaillé."
          />
        </Panel>
      )}
    </div>
  );
}
