import { useEffect, useMemo, useState } from "react";
import { Check, ClipboardPaste, FileJson, Loader2, X } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/kit";
import { useProjects, useSaveProject, useSaveSite, useSaveTask } from "@/data/hooks";
import { newId } from "@/data/store";
import type { Project, Site, Task } from "@/data/types";
import { ARCHIPOINT_JSON_VERSION, type ArchiPointJsonItem, type ArchiPointJsonPayload } from "@/data/archipointJson";
import { ARCHI_IMAGES } from "@/data/demo";
import { useAuth } from "@/lib/auth";

type ImportItem = ArchiPointJsonItem<Record<string, unknown>> | { type: "pilotage_emission"; version?: string; data: Record<string, unknown> };

type ImportState = {
  items: ImportItem[];
  index: number;
  error?: string;
};

const ROUTES: Record<string, string> = {
  chantier: "/chantiers",
  projet: "/projets",
  tache: "/taches",
  employe: "/employes",
  presence: "/presences",
  conge: "/conges",
  evenement: "/calendrier",
  pilotage_emission: "/imports",
};

const LABELS: Record<string, string> = {
  chantier: "Chantier",
  projet: "Projet",
  tache: "Tâche",
  employe: "Employé",
  presence: "Présence",
  conge: "Congé",
  evenement: "Événement",
  pilotage_emission: "Pilotage d’émission",
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePayload(value: unknown): ImportItem[] {
  if (!isObject(value)) throw new Error("Le contenu collé n'est pas un objet JSON.");

  if (value.type === "pilotage_emission_import") {
    if (value.version !== ARCHIPOINT_JSON_VERSION) throw new Error("Version JSON non supportée. Attendu : " + ARCHIPOINT_JSON_VERSION + ".");
    if (!Array.isArray(value.items) || value.items.length === 0) throw new Error("Le JSON de pilotage d’émission ne contient aucune entrée.");
    return value.items.map((item, index) => validateItem(item, index));
  }

  if (value.type === "archipoint_import") {
    if (value.version !== ARCHIPOINT_JSON_VERSION) {
      throw new Error(`Version JSON non supportée. Attendu : ${ARCHIPOINT_JSON_VERSION}.`);
    }
    if (!Array.isArray(value.items) || value.items.length === 0) {
      throw new Error("Le lot ArchiPoint ne contient aucune entrée.");
    }
    return value.items.map((item, index) => validateItem(item, index));
  }

  return [validateItem(value, 0)];
}

function validateItem(value: unknown, index: number): ImportItem {
  if (!isObject(value)) throw new Error(`Entrée ${index + 1} invalide.`);
  const type = value.type;
  if (typeof type !== "string" || !(type in ROUTES)) {
    throw new Error(`Type inconnu à l'entrée ${index + 1}.`);
  }
  if (value.version && value.version !== ARCHIPOINT_JSON_VERSION) {
    throw new Error(`Version non supportée à l'entrée ${index + 1}.`);
  }
  if (!isObject(value.data)) {
    throw new Error(`Les données de l'entrée ${index + 1} sont absentes ou invalides.`);
  }
  return { type: type as ImportItem["type"], version: String(value.version ?? ARCHIPOINT_JSON_VERSION), data: value.data } as ImportItem;
}

function stringValue(data: Record<string, unknown>, key: string, fallback = "") {
  return typeof data[key] === "string" ? data[key] : fallback;
}

function numberValue(data: Record<string, unknown>, key: string, fallback = 0) {
  return typeof data[key] === "number" && Number.isFinite(data[key]) ? data[key] : fallback;
}

function stringArray(data: Record<string, unknown>, key: string) {
  return Array.isArray(data[key]) ? data[key].filter((v): v is string => typeof v === "string") : [];
}

function normalizeSite(data: Record<string, unknown>): Site {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: stringValue(data, "id") || newId("site"),
    name: stringValue(data, "name"),
    city: stringValue(data, "city"),
    country: stringValue(data, "country", "Algérie"),
    image: stringValue(data, "image", ARCHI_IMAGES.siteWork),
    manager: stringValue(data, "manager"),
    team: stringArray(data, "team"),
    progress: Math.min(100, Math.max(0, numberValue(data, "progress"))),
    status: (["study", "active", "paused", "delivered"].includes(stringValue(data, "status")) ? stringValue(data, "status") : "study") as Site["status"],
    priority: (["basse", "normale", "haute", "critique"].includes(stringValue(data, "priority")) ? stringValue(data, "priority") : "normale") as Site["priority"],
    lat: numberValue(data, "lat", 36.7538),
    lng: numberValue(data, "lng", 3.0588),
    radius: Math.max(20, numberValue(data, "radius", 200)),
    startedAt: stringValue(data, "startedAt", today),
    deliveryAt: stringValue(data, "deliveryAt", today),
  };
}

function normalizeProject(data: Record<string, unknown>): Project {
  const today = new Date().toISOString().slice(0, 10);
  const globalRate = Math.min(1, Math.max(0, numberValue(data, "globalRate", numberValue(data, "progress") / 100)));
  return {
    id: stringValue(data, "id") || newId("prj"),
    code: numberValue(data, "code"),
    mission: (stringValue(data, "mission") === "B" ? "B" : "A"),
    lot: stringValue(data, "lot"),
    location: stringValue(data, "location"),
    owner: stringValue(data, "owner"),
    odsDate: stringValue(data, "odsDate", today),
    currentMission: stringValue(data, "currentMission"),
    missionRate: Math.min(1, Math.max(0, numberValue(data, "missionRate"))),
    globalRate,
    previousGlobalRate: numberValue(data, "previousGlobalRate"),
    monthProgress: numberValue(data, "monthProgress"),
    objectiveDate: stringValue(data, "objectiveDate", today),
    objectiveMission: stringValue(data, "objectiveMission"),
    objectiveMissionRate: numberValue(data, "objectiveMissionRate"),
    objectiveGlobalRate: numberValue(data, "objectiveGlobalRate"),
    requiredGlobalProgress: numberValue(data, "requiredGlobalProgress"),
    nextDeposit: stringValue(data, "nextDeposit"),
    monthDone: numberValue(data, "monthDone"),
    nextMonth: numberValue(data, "nextMonth"),
    observations: stringValue(data, "observations"),
    name: stringValue(data, "name"),
    client: stringValue(data, "client", stringValue(data, "owner")),
    budget: Math.max(0, numberValue(data, "budget")),
    spent: Math.max(0, numberValue(data, "spent")),
    status: (["cadrage", "conception", "exécution", "livré"].includes(stringValue(data, "status")) ? stringValue(data, "status") : "cadrage") as Project["status"],
    priority: (["basse", "normale", "haute", "critique"].includes(stringValue(data, "priority")) ? stringValue(data, "priority") : "normale") as Project["priority"],
    manager: stringValue(data, "manager"),
    progress: Math.round(globalRate * 100),
    taskIds: stringArray(data, "taskIds"),
    dueAt: stringValue(data, "dueAt", today),
    image: stringValue(data, "image", ARCHI_IMAGES.plans),
  };
}

function normalizeTask(data: Record<string, unknown>): Task {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: stringValue(data, "id") || newId("task"),
    title: stringValue(data, "title"),
    column: (["todo", "doing", "review", "done"].includes(stringValue(data, "column")) ? stringValue(data, "column") : "todo") as Task["column"],
    priority: (["basse", "normale", "haute", "critique"].includes(stringValue(data, "priority")) ? stringValue(data, "priority") : "normale") as Task["priority"],
    progress: Math.min(100, Math.max(0, numberValue(data, "progress"))),
    assigneeId: typeof data.assigneeId === "string" ? data.assigneeId : null,
    projectId: typeof data.projectId === "string" ? data.projectId : null,
    assignee: stringValue(data, "assignee"),
    assigneePhoto: stringValue(data, "assigneePhoto"),
    dueAt: stringValue(data, "dueAt", today),
    tags: stringArray(data, "tags"),
    project: stringValue(data, "project"),
  };
}

function preview(item: ImportItem) {
  const data = item.data;
  if (item.type === "chantier") return stringValue(data, "name") || "Chantier sans nom";
  if (item.type === "projet") return stringValue(data, "name") || "Projet sans nom";
  if (item.type === "tache") return stringValue(data, "title") || "Tâche sans intitulé";
  if (item.type === "pilotage_emission") return stringValue(data, "name") || stringValue(data, "code") || "Projet sans nom";
  return "Import ArchiPoint";
}

export function GlobalJsonImport() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const saveSite = useSaveSite();
  const saveProject = useSaveProject();
  const { data: projects = [] } = useProjects();
  const saveTask = useSaveTask();
  const [state, setState] = useState<ImportState | null>(null);
  const [busy, setBusy] = useState(false);
  const [pastePromptOpen, setPastePromptOpen] = useState(false);
  const [motionPermissionNeeded, setMotionPermissionNeeded] = useState(false);

  const current = state?.items[state.index];
  const total = state?.items.length ?? 0;
  const progress = total ? ((state!.index) / total) * 100 : 0;

  useEffect(() => {
    const motionApi = typeof DeviceMotionEvent !== "undefined" ? DeviceMotionEvent as typeof DeviceMotionEvent & { requestPermission?: () => Promise<PermissionState> } : null;
    if (motionApi?.requestPermission) setMotionPermissionNeeded(true);
    const openFromText = (rawText: string) => {
      const text = rawText.trim();
      if (!text.startsWith("{")) return false;
      let parsed: unknown;
      try { parsed = JSON.parse(text); } catch { return false; }
      if (!isObject(parsed) || (parsed.type !== "archipoint_import" && parsed.type !== "pilotage_emission_import" && !(typeof parsed.type === "string" && parsed.type in ROUTES))) return false;
      try {
        const items = parsePayload(parsed);
        setState({ items, index: 0 });
        setPastePromptOpen(false);
        return true;
      } catch (error) {
        toast.error("JSON ArchiPoint invalide", { description: error instanceof Error ? error.message : "Format non reconnu." });
        return true;
      }
    };
    const onPaste = (event: ClipboardEvent) => {
      const text = event.clipboardData?.getData("text/plain");
      if (text && openFromText(text)) event.preventDefault();
    };
    const onImportText = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (typeof detail === "string") openFromText(detail);
    };
    let lastShake = 0;
    let shakePeak = 0;
    let shakeCount = 0;
    let shakeWindowStart = 0;
    const onMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;
      const magnitude = Math.sqrt((acc.x ?? 0) ** 2 + (acc.y ?? 0) ** 2 + (acc.z ?? 0) ** 2);
      const now = Date.now();
      if (magnitude > 22) {
        shakePeak = Math.max(shakePeak, magnitude);
        if (now - shakeWindowStart > 900) { shakeWindowStart = now; shakeCount = 0; }
        shakeCount += 1;
        if (shakeCount >= 2 && now - lastShake > 2200) {
          lastShake = now;
          shakeCount = 0;
          shakePeak = 0;
          setPastePromptOpen(true);
        }
      } else if (magnitude < 13) {
        shakePeak = 0;
      }
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("archipoint:import-json", onImportText as EventListener);
    window.addEventListener("devicemotion", onMotion);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("archipoint:import-json", onImportText as EventListener);
      window.removeEventListener("devicemotion", onMotion);
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    void navigate({ to: ROUTES[current.type] as never });
  }, [current, navigate]);

  const details = useMemo(() => {
    if (!current) return [];
    const data = current.data;
    return Object.entries(data)
      .filter(([, value]) => value !== undefined && value !== null && value !== "")
      .slice(0, 7)
      .map(([key, value]) => [key, Array.isArray(value) ? value.join(", ") : String(value)] as const);
  }, [current]);

  if (!current || !state) {
    if (!pastePromptOpen && !motionPermissionNeeded) return null;
    return (
      <div className="fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-[90] flex flex-wrap justify-center gap-2 px-4">
        {motionPermissionNeeded && !pastePromptOpen && (
          <Button
            variant="outline"
            className="min-h-11 rounded-full bg-card px-4 shadow-lg"
            onClick={async () => {
              try {
                const motionApi = DeviceMotionEvent as typeof DeviceMotionEvent & { requestPermission?: () => Promise<PermissionState> };
                if (motionApi.requestPermission) {
                  const permission = await motionApi.requestPermission();
                  if (permission !== "granted") throw new Error("Autorisation de mouvement refusée.");
                }
                setMotionPermissionNeeded(false);
                toast.success("Détection de secousse activée");
              } catch (error) {
                toast.error("Détection non activée", {
                  description: error instanceof Error ? error.message : "Autorise les capteurs de mouvement dans Safari.",
                });
              }
            }}
          >
            Activer la secousse
          </Button>
        )}
        {pastePromptOpen && (
          <>
            <Button
              className="min-h-12 rounded-full px-6 shadow-xl"
              onClick={async () => {
                try {
                  if (!navigator.clipboard?.readText) {
                    throw new Error("La lecture du presse-papiers n’est pas disponible dans ce navigateur.");
                  }
                  const text = await navigator.clipboard.readText();
                  if (!text.trim()) throw new Error("Le presse-papiers est vide.");
                  window.dispatchEvent(new CustomEvent("archipoint:import-json", { detail: text }));
                } catch (error) {
                  toast.error("Impossible de coller le JSON", {
                    description: error instanceof Error ? error.message : "Vérifie les autorisations du navigateur.",
                  });
                }
              }}
            >
              <ClipboardPaste className="size-4" /> Coller le JSON
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full bg-card shadow"
              onClick={() => setPastePromptOpen(false)}
              aria-label="Fermer le bouton Coller"
            >
              <X className="size-4" />
            </Button>
          </>
        )}
      </div>
    );
  }

  async function addCurrent() {
    setBusy(true);
    try {
      if (current.type === "chantier") {
        const item = normalizeSite(current.data);
        if (!item.name.trim()) throw new Error("Le nom du chantier est obligatoire.");
        await saveSite.mutateAsync({ next: item, previous: null, user: user?.name });
      } else if (current.type === "projet") {
        const item = normalizeProject(current.data);
        if (!item.name.trim()) throw new Error("L'intitulé du projet est obligatoire.");
        if (!item.location.trim()) throw new Error("La localisation du projet est obligatoire.");
        if (!item.owner.trim()) throw new Error("Le maître d'ouvrage est obligatoire.");
        if (!item.manager.trim()) throw new Error("Le chef de projet est obligatoire.");
        await saveProject.mutateAsync({ next: item, previous: null, user: user?.name });
      } else if (current.type === "tache") {
        const item = normalizeTask(current.data);
        if (!item.title.trim()) throw new Error("L'intitulé de la tâche est obligatoire.");
        await saveTask.mutateAsync({ next: item, previous: null, user: user?.name });
      } else if (current.type === "pilotage_emission") {
        const data = current.data;
        const code = String(data.code ?? data.projectCode ?? data.codeProjet ?? "").trim();
        const name = stringValue(data, "name", stringValue(data, "projectName", stringValue(data, "nomProjet")));
        if (!name.trim() && !code) throw new Error("Le nom du projet ou le code projet est obligatoire.");
        const existing = projects.find((project) => (code && String(project.code) === code) || (name && project.name.trim().toLowerCase() === name.trim().toLowerCase()));
        const merged = { ...(existing ?? {}), ...data, ...(name ? { name } : {}), ...(code ? { code: Number(code) || existing?.code || 0 } : {}) };
        const item = normalizeProject(merged);
        if (!item.name.trim()) throw new Error("Le nom du projet est obligatoire.");
        if (!item.location.trim()) throw new Error("La localisation du projet est obligatoire.");
        if (!item.owner.trim()) throw new Error("Le maître d’ouvrage est obligatoire.");
        if (!item.manager.trim()) throw new Error("Le chef de projet est obligatoire.");
        await saveProject.mutateAsync({ next: item, previous: existing ?? null, user: user?.name });
      } else {
        throw new Error(`L'import de ${LABELS[current.type]} sera activé dans une prochaine étape.`);
      }

      const nextIndex = state.index + 1;
      if (nextIndex >= total) {
        setState(null);
        toast.success("Import terminé", { description: `${total} élément(s) ajouté(s).` });
      } else {
        setState({ ...state, index: nextIndex });
      }
    } catch (error) {
      toast.error("Ajout impossible", { description: error instanceof Error ? error.message : "Erreur inconnue." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] pointer-events-none">
      <div className="absolute inset-x-0 top-0 flex justify-center p-4">
        <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-border bg-card/95 p-5 shadow-2xl backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileJson className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Import JSON ArchiPoint</p>
              <h2 className="mt-1 text-lg font-semibold">{LABELS[current.type]} · {preview(current)}</h2>
              <p className="mt-1 text-sm text-muted-foreground">Ajout {state.index + 1} sur {total}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setState(null)} aria-label="Fermer">
              <X className="size-4" />
            </Button>
          </div>

          <div className="mt-5 grid gap-2 rounded-xl border border-border bg-background/70 p-3">
            {details.map(([key, value]) => (
              <div key={key} className="flex gap-3 text-xs">
                <span className="w-32 shrink-0 text-muted-foreground">{key}</span>
                <span className="min-w-0 truncate">{value}</span>
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-center gap-3">
            <Button onClick={addCurrent} disabled={busy} className="min-h-11">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              Ajouter {LABELS[current.type].toLowerCase()}
            </Button>
            <Button variant="outline" onClick={() => setState(null)} disabled={busy}>Annuler l'import</Button>
          </div>

          <div className="mt-5 rounded-xl border border-border bg-surface/60 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{state.index + 1} / {total}</span>
              <span className="text-muted-foreground">{Math.max(total - state.index - 1, 0)} restant(s)</span>
            </div>
            <Progress value={progress} className="mt-2 h-2" />
            <p className="mt-2 flex items-center gap-1.5 text-[0.7rem] text-muted-foreground">
              <ClipboardPaste className="size-3.5" />
              Collez un autre JSON à tout moment pour lancer un nouvel import.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
