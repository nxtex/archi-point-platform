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
    const lines = emissionText.trim().split(/\r?\n/).filter((line) => line.trim());
    if (lines.length < 2) {
      toast.error("Données insuffisantes", { description: "Copie les cellules Excel avec la ligne d'en-tête, puis colle-les ici." });
      return;
    }
    const delimiter = lines[0]!.includes("\t") ? "\t" : ";";
    const split = (line: string) => line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, ""));
    const headers = split(lines[0]!).map((h) => normalize(h));
    const find = (...aliases: string[]) => headers.findIndex((h) => aliases.some((a) => h.includes(normalize(a))));
    const col = {
      code: find("code projet", "code", "numero projet", "n°"),
      mission: find("mission", "phase"),
      lot: find("lot", "lot technique"),
      name: headers.findIndex((h) => ["nom projet", "projet", "intitule", "operation", "opération"].some((a) => h === normalize(a) || h.startsWith(normalize(a) + " "))),
      location: find("localisation", "lieu", "ville", "site"),
      owner: find("maitre ouvrage", "maître d'ouvrage", "client", "donneur ordre"),
      client: find("client", "maitre ouvrage", "maître d'ouvrage"),
      manager: find("chef projet", "responsable", "pilote", "manager"),
      ods: find("ods", "ordre de service"),
      current: find("mission en cours", "mission actuelle", "mission courante"),
      missionRate: find("taux mission", "avancement mission", "mission rate"),
      globalRate: find("taux global", "avancement global", "global rate"),
      nextDeposit: find("prochain depot", "prochain dépôt", "prochaine emission", "prochaine émission", "prochain rendu"),
      monthDone: find("fait ce mois", "realise ce mois", "réalisé ce mois", "avancement du mois"),
      nextMonth: find("objectif mois prochain", "prevision mois prochain", "prévision mois prochain", "prochain mois"),
      observations: find("observation", "commentaire", "remarque"),
      objectiveDate: find("date objectif", "date cible", "prochaine echeance", "prochaine échéance"),
      objectiveMission: find("objectif mission", "mission objectif"),
      objectiveMissionRate: find("taux objectif mission", "objectif taux mission"),
      objectiveGlobalRate: find("taux global objectif", "objectif global"),
      requiredProgress: find("progression requise", "progression necessaire", "progression nécessaire"),
      dueAt: find("echeance", "échéance", "date livraison", "date fin"),
      status: find("statut", "status"),
      priority: find("priorite", "priorité"),
      budget: find("budget"),
      spent: find("depense", "dépense", "consomme", "consommé"),
    };
    const val = (row: string[], key: keyof typeof col) => col[key] >= 0 ? (row[col[key]] ?? "").trim() : "";
    const number = (value: string, fallback = 0) => {
      const n = Number(value.replace(/[%\\s]/g, "").replace(",", "."));
      if (!value || !Number.isFinite(n)) return fallback;
      return value.includes("%") && n > 1 ? n / 100 : n;
    };
    const date = (value: string) => toIsoDate(value) ?? value;
    const rate = (value: string, fallback = 0) => {
      const parsed = number(value, fallback);
      return value.includes("%") || parsed > 1 ? parsed / 100 : parsed;
    };
    const next: Project[] = lines.slice(1).map(split).filter((row) => row.some(Boolean)).map((row, i) => {
      const name = val(row, "name") || [val(row, "code"), val(row, "mission"), val(row, "lot")].filter(Boolean).join(" · ");
      const existing = projects.find((p) => (val(row, "code") && String(p.code) === val(row, "code")) || normalize(p.name) === normalize(name));
      const mission = val(row, "mission").toUpperCase() === "B" ? "B" as const : "A" as const;
      const globalRate = number(val(row, "globalRate"), existing?.globalRate ?? 0);
      const progress = Math.round(Math.min(100, Math.max(0, globalRate <= 1 ? globalRate * 100 : globalRate)));
      const statusRaw = normalize(val(row, "status"));
      const status: Project["status"] = statusRaw.includes("liv") ? "livré" : statusRaw.includes("exec") ? "exécution" : statusRaw.includes("conc") ? "conception" : "cadrage";
      const priorityRaw = normalize(val(row, "priority"));
      const priority: Project["priority"] = priorityRaw.includes("crit") ? "critique" : priorityRaw.includes("haut") ? "haute" : priorityRaw.includes("bas") ? "basse" : "normale";
      const id = existing?.id ?? newId("proj");
      return {
        id, code: Number(val(row, "code")) || existing?.code || (i + 1), mission, lot: val(row, "lot") || existing?.lot || "",
        location: val(row, "location") || existing?.location || "", owner: val(row, "owner") || existing?.owner || "",
        odsDate: date(val(row, "ods")) || existing?.odsDate || "", currentMission: val(row, "current") || existing?.currentMission || "",
        missionRate: rate(val(row, "missionRate"), existing?.missionRate ?? 0), globalRate: rate(val(row, "globalRate"), existing?.globalRate ?? 0), previousGlobalRate: existing?.previousGlobalRate,
        monthProgress: number(val(row, "monthDone"), existing?.monthProgress ?? 0),
        objectiveDate: date(val(row, "objectiveDate")) || existing?.objectiveDate,
        objectiveMission: val(row, "objectiveMission") || existing?.objectiveMission,
        objectiveMissionRate: val(row, "objectiveMissionRate") ? number(val(row, "objectiveMissionRate")) : existing?.objectiveMissionRate,
        objectiveGlobalRate: val(row, "objectiveGlobalRate") ? number(val(row, "objectiveGlobalRate")) : existing?.objectiveGlobalRate,
        requiredGlobalProgress: val(row, "requiredProgress") ? number(val(row, "requiredProgress")) : existing?.requiredGlobalProgress,
        nextDeposit: date(val(row, "nextDeposit")) || existing?.nextDeposit || "",
        monthDone: number(val(row, "monthDone"), existing?.monthDone ?? 0), nextMonth: number(val(row, "nextMonth"), existing?.nextMonth ?? 0),
        observations: val(row, "observations") || existing?.observations || "", name, client: val(row, "client") || existing?.client || val(row, "owner"),
        budget: number(val(row, "budget"), existing?.budget ?? 0), spent: number(val(row, "spent"), existing?.spent ?? 0),
        status, priority, manager: val(row, "manager") || existing?.manager || "", progress, taskIds: existing?.taskIds ?? [],
        dueAt: date(val(row, "dueAt")) || existing?.dueAt || "", image: existing?.image || "",
      };
    }).filter((p) => p.name.trim());
    if (!next.length) {
      toast.error("Aucun projet reconnu", { description: "Vérifie que le tableau contient un nom de projet ou un code, puis réessaie." });
      return;
    }
    setEmissionPreview(next);
    toast.success("Tableau prêt à vérifier", { description: `${next.length} ligne(s) de pilotage d'émission détectée(s).` });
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
