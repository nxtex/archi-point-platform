import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, CloudUpload, Copy, FileSpreadsheet, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState, KpiCard, PageHeader, Panel } from "@/components/kit";
import { Button } from "@/components/ui/button";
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

function ImportsPage() {
  const [dragging, setDragging] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setBusy(true);
    setImported(false);
    try {
      let columns: string[] = [];
      let rows: string[][] = [];
      if (/\.(xlsx|xls)$/i.test(file.name)) {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]!]!;
        const json = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false });
        columns = (json[0] ?? []).map(String);
        rows = json.slice(1, 9).map((r) => (r ?? []).map((c) => String(c ?? "")));
      } else {
        const Papa = (await import("papaparse")).default;
        const text = await file.text();
        const res = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true });
        columns = (res.data[0] ?? []).map(String);
        rows = res.data.slice(1, 9).map((r) => r.map((c) => String(c ?? "")));
      }
      const keys = rows.map((r) => r.join("|"));
      const duplicates = keys.length - new Set(keys).size;
      setParsed({
        name: file.name,
        columns,
        mapped: detect(columns),
        rows,
        duplicates,
        errors: rows.filter((r) => r.length !== columns.length).length,
      });
      toast.success("Fichier analysé", { description: `${columns.length} colonnes détectées` });
    } catch {
      toast.error("Fichier illisible", { description: "Formats acceptés : CSV, XLS, XLSX." });
    } finally {
      setBusy(false);
    }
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
                onClick={() => {
                  setImported(true);
                  toast.success("Import terminé", {
                    description: `${parsed.rows.length} lignes intégrées, ${parsed.duplicates} doublon(s) ignoré(s).`,
                  });
                }}
              >
                Confirmer l'import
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
            {imported && (
              <p className="flex items-center gap-2 border-t border-border px-5 py-4 text-sm text-success">
                <CheckCircle2 className="size-4" /> Import intégré au registre des présences.
              </p>
            )}
          </Panel>
        </>
      ) : (
        <Panel title="Historique des imports">
          <EmptyState
            icon={FileSpreadsheet}
            title="Aucun fichier en cours d'analyse"
            description="Les imports confirmés apparaîtront ici avec leur rapport détaillé : lignes intégrées, doublons et erreurs."
          />
        </Panel>
      )}
    </div>
  );
}
