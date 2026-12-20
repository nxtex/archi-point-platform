import { createFileRoute } from "@tanstack/react-router";
import { Cloud, Download, ExternalLink, FileArchive, FilePlus2, FolderOpen, Pencil, RefreshCw, Settings2, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState, KpiCard, PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { ChangeTimeline } from "@/components/kit/history";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDeleteDocument, useDocuments, useEmployees, useProjects, useSaveDocument } from "@/data/hooks";
import { newId } from "@/data/store";
import type { DocumentEntry } from "@/data/types";
import { useAuth } from "@/lib/auth";
import { fileContentType, getDocumentUrl, validateDocument } from "@/lib/firebase-storage";
import { matches } from "@/lib/search";
import { cn } from "@/lib/utils";
import { completePersonalDriveRedirect, connectPersonalDrive, listPersonalDriveFiles, savePersonalDriveConnection, takePersonalDriveConnection, subscribeToPersonalDriveAccount, type PersonalDriveFile } from "@/lib/google-drive";

export const Route = createFileRoute("/documents")({
  head: () => ({
    meta: [
      { title: "Documents — ArchiPoint." },
      {
        name: "description",
        content: "Bibliothèque documentaire : contrats, justificatifs d'absence, plans et rapports rattachés aux dossiers.",
      },
      { property: "og:title", content: "Documents — ArchiPoint." },
      { property: "og:description", content: "Contrats, justificatifs et plans rattachés aux collaborateurs et projets." },
      { property: "og:url", content: "/documents" },
    ],
    links: [{ rel: "canonical", href: "/documents" }],
  }),
  component: DocumentsPage,
});

const CATEGORIES = ["Contrat", "Justificatif", "Plan", "Rapport", "Administratif", "Factures", "Autres"] as const;
type DocumentPreferences = { visibleCategories: string[]; visibleProjectIds: string[] };
type DriveClassification = { category: string; projectId: string };

function humanSize(bytes: number) {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

/** Ouvre le fichier : le lien est demandé à Storage au moment du clic (soumis aux règles d'accès). */
async function openDocument(entry: DocumentEntry) {
  if (!entry.storagePath) return;
  // Fenêtre ouverte tout de suite (geste de l'utilisateur) pour ne pas être bloquée par le navigateur.
  const target = window.open("", "_blank");
  try {
    const url = await getDocumentUrl(entry.storagePath, entry.category === "Contrat" || entry.category === "Justificatif");
    if (target) target.location.href = url;
    else window.location.assign(url);
  } catch {
    target?.close();
    toast.error("Téléchargement impossible", { description: "Vous n'avez pas accès à ce fichier ou il n'existe plus." });
  }
}

function DocumentsPage() {
  const { data: documents } = useDocuments();
  const { data: employees } = useEmployees();
  const { data: projects } = useProjects();
  const { user, can } = useAuth();
  const save = useSaveDocument();
  const remove = useDeleteDocument();
  const inputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [draft, setDraft] = useState<DocumentEntry | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [driveFiles, setDriveFiles] = useState<PersonalDriveFile[]>([]);
  const [driveEmail, setDriveEmail] = useState("");
  const [driveLinked, setDriveLinked] = useState(false);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveSettingsFile, setDriveSettingsFile] = useState<PersonalDriveFile | null>(null);
  const [driveError, setDriveError] = useState("");
  const preferenceKey = "archipoint:documents:preferences:" + (user?.uid ?? "anonymous");
  const classificationKey = "archipoint:documents:drive-classification:" + (user?.uid ?? "anonymous");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState("all");
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [preferences, setPreferences] = useState<DocumentPreferences>(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem("archipoint:documents:preferences:" + (user?.uid ?? "anonymous")) : null;
      const saved = raw ? JSON.parse(raw) as Partial<DocumentPreferences> : {};
      return { visibleCategories: Array.isArray(saved.visibleCategories) ? saved.visibleCategories : [...CATEGORIES], visibleProjectIds: Array.isArray(saved.visibleProjectIds) ? saved.visibleProjectIds : [] };
    } catch { return { visibleCategories: [...CATEGORIES], visibleProjectIds: [] }; }
  });
  const [driveClassifications, setDriveClassifications] = useState<Record<string, DriveClassification>>(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem("archipoint:documents:drive-classification:" + (user?.uid ?? "anonymous")) : null;
      return raw ? JSON.parse(raw) as Record<string, DriveClassification> : {};
    } catch { return {}; }
  });
  useEffect(() => { window.localStorage.setItem(preferenceKey, JSON.stringify(preferences)); }, [preferenceKey, preferences]);
  useEffect(() => {
    try { const raw = window.localStorage.getItem(classificationKey); setDriveClassifications(raw ? JSON.parse(raw) as Record<string, DriveClassification> : {}); }
    catch { setDriveClassifications({}); }
  }, [classificationKey]);
  function updateDriveClassification(fileId: string, patch: Partial<DriveClassification>) {
    setDriveClassifications((current) => {
      const next = { ...current, [fileId]: { category: current[fileId]?.category ?? "Autres", projectId: current[fileId]?.projectId ?? "", ...patch } };
      window.localStorage.setItem(classificationKey, JSON.stringify(next));
      return next;
    });
  }


  useEffect(() => {
    const unsubscribe = subscribeToPersonalDriveAccount((account) => {
      setDriveLinked(!!account);
      setDriveEmail(account?.email ?? "");
    });
    let active = true;
    void (async () => takePersonalDriveConnection() ?? await completePersonalDriveRedirect())()
      .then(async (connection) => {
        if (!connection || !active) return;
        setDriveBusy(true);
        setDriveEmail(connection.email);
        setDriveLinked(true);
        setDriveToken(connection.accessToken);
        const files = await listPersonalDriveFiles(connection.accessToken);
        if (!active) return;
        setDriveFiles(files);
        toast.success("Google Drive synchronisé", { description: `${files.length} fichiers chargés.` });
      })
      .catch((error) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "La reprise de la connexion Google a échoué.";
        setDriveError(message);
        toast.error("Google Drive indisponible", { description: message });
      })
      .finally(() => {
        if (active) setDriveBusy(false);
      });
    return () => { active = false; unsubscribe(); };
  }, []);

  async function loadPersonalDrive() {
    setDriveBusy(true);
    setDriveError("");
    try {
      const connection = await connectPersonalDrive();
      savePersonalDriveConnection(connection);
      const files = await listPersonalDriveFiles(connection.accessToken);
      setDriveToken(connection.accessToken);
      setDriveEmail(connection.email);
      setDriveLinked(true);
      setDriveFiles(files);
      toast.success("Google Drive synchronisé", { description: `${files.length} fichiers chargés.` });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Connexion Google Drive impossible.";
      setDriveError(message);
      toast.error("Google Drive indisponible", { description: message });
    } finally {
      setDriveBusy(false);
    }
  }

  async function refreshPersonalDrive() {
    if (!driveToken) return loadPersonalDrive();
    setDriveBusy(true);
    setDriveError("");
    try {
      const files = await listPersonalDriveFiles(driveToken);
      setDriveFiles(files);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible de rafraîchir Google Drive.";
      setDriveError(message);
      toast.error("Actualisation impossible", { description: message });
    } finally {
      setDriveBusy(false);
    }
  }

  const links = useMemo(
    () => [
      ...(employees ?? []).map((e) => `Employé · ${e.firstName} ${e.lastName}`),
      ...(projects ?? []).map((p) => `Projet · ${p.name}`),
    ],
    [employees, projects],
  );

  const rows = useMemo(
    () =>
      (documents ?? [])
        .filter((d) => preferences.visibleCategories.includes(d.category))
        .filter((d) => category === "all" || d.category === category)
        .filter((d) => projectFilter === "all" || d.linkedTo === "Projet · " + (projects ?? []).find((p) => p.id === projectFilter)?.name)
        .filter((d) => employeeFilter === "all" || d.linkedTo === "Employé · " + (employees ?? []).find((e) => e.id === employeeFilter)?.firstName + " " + (employees ?? []).find((e) => e.id === employeeFilter)?.lastName)
        .filter((d) => !preferences.visibleProjectIds.length || !d.linkedTo.startsWith("Projet · ") || preferences.visibleProjectIds.some((id) => d.linkedTo === "Projet · " + (projects ?? []).find((p) => p.id === id)?.name))
        .filter((d) => matches(query, d.name, d.category, d.linkedTo, d.addedBy)),
    [documents, category, query, preferences, projectFilter, employeeFilter, projects, employees],
  );

  function startFrom(file: File) {
    try {
      validateDocument(file);
    } catch (error) {
      toast.error("Fichier refusé", { description: error instanceof Error ? error.message : "Format ou taille non pris en charge." });
      return;
    }
    setPendingFile(file);
    setDraft({
      id: newId("doc"),
      name: file.name,
      category: /contrat/i.test(file.name) ? "Contrat" : "Justificatif",
      linkedTo: links[0] ?? "Général",
      size: file.size,
      mime: fileContentType(file) || "application/octet-stream",
      addedBy: user?.name ?? "Utilisateur",
      addedAt: new Date().toISOString(),
      note: "",
    });
    setOpen(true);
  }

  function submit() {
    if (!draft) return;
    save.mutate(
      { next: draft, previous: (documents ?? []).find((d) => d.id === draft.id) ?? null, user: user?.name, file: pendingFile },
      {
        onSuccess: () => {
          toast.success("Document enregistré", { description: draft.name });
          setOpen(false);
          setDraft(null);
          setPendingFile(null);
        },
        onError: (error) => toast.error("Impossible d'enregistrer le document", { description: error instanceof Error ? error.message : "Vérifiez vos droits puis réessayez." }),
      },
    );
  }

  const totalSize = rows.reduce((sum, d) => sum + d.size, 0);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Gestion documentaire"
        title="Documents"
        description="Centralisez contrats, justificatifs d'absence, plans et rapports, rattachés à un collaborateur ou à un projet."
        actions={<div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setSettingsOpen((value) => !value)}><Settings2 className="size-4" /> Paramètres des documents</Button>
          {can("write") && <Button onClick={() => inputRef.current?.click()}><FilePlus2 className="size-4" /> Ajouter un document</Button>}
        </div>}
      />

      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) startFrom(file);
          e.target.value = "";
        }}
      />

      {settingsOpen && <Panel title="Paramètres des documents" description="Configuration personnelle enregistrée pour votre compte uniquement.">
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3"><h3 className="text-sm font-semibold">Catégories visibles</h3>
            <div className="grid gap-3 sm:grid-cols-2">{CATEGORIES.map((item) => <label key={item} className="flex items-center gap-2 text-sm"><Checkbox checked={preferences.visibleCategories.includes(item)} onCheckedChange={(checked) => setPreferences((current) => ({ ...current, visibleCategories: checked === true ? [...current.visibleCategories, item] : current.visibleCategories.filter((value) => value !== item) }))} />{item}</label>)}</div>
          </section>
          <section className="space-y-3"><h3 className="text-sm font-semibold">Projets visibles</h3>
            <div className="max-h-56 space-y-3 overflow-y-auto">{(projects ?? []).map((project) => { const selected = !preferences.visibleProjectIds.length || preferences.visibleProjectIds.includes(project.id); return <label key={project.id} className="flex items-center gap-2 text-sm"><Checkbox checked={selected} onCheckedChange={(checked) => setPreferences((current) => { const all = (projects ?? []).map((item) => item.id); const selectedIds = current.visibleProjectIds.length ? current.visibleProjectIds : all; const next = checked === true ? [...new Set([...selectedIds, project.id])] : selectedIds.filter((id) => id !== project.id); return { ...current, visibleProjectIds: next.length === all.length ? [] : next }; })} />{project.name}</label>; })}</div>
            <p className="text-xs text-muted-foreground">Tous les projets sont visibles par défaut.</p>
          </section>
        </div>
      </Panel>}

      <Panel
        title="Google Drive personnel"
        description="Retrouvez les fichiers de votre compte Google dans votre espace documentaire ArchiPoint."
        actions={<Cloud className="size-4 text-muted-foreground" />}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{driveLinked ? (driveEmail || "Compte Google associé") : "Aucun compte Google Drive associé"}</p>
              <p className="text-xs text-muted-foreground">{driveLinked ? "Compte Google associé · autorisation Drive complète à renouveler pour charger et gérer les fichiers." : "Accès complet à votre Drive personnel · les fichiers restent dans votre Google Drive."}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={loadPersonalDrive} disabled={driveBusy}>
                <Cloud className="size-4" /> {driveBusy ? "Connexion…" : driveLinked ? "Autoriser et charger Drive" : "Connecter Google Drive"}
              </Button>
              {driveToken && <Button type="button" variant="outline" onClick={refreshPersonalDrive} disabled={driveBusy}><RefreshCw className="size-4" /> Actualiser</Button>}
            </div>
          </div>
          {driveError && <p role="alert" className="text-sm text-destructive">{driveError}</p>}
          {driveFiles.length > 0 ? (
            <div className="divide-y divide-border rounded-lg border border-border">
              {driveFiles.map((file) => (
                <div key={file.id} className="flex min-w-0 flex-wrap items-center gap-3 px-3 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface"><FileArchive className="size-4 text-primary" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{file.name}</span>
                    <span className="block text-xs text-muted-foreground">{file.size ? humanSize(Number(file.size)) : file.mimeType} {file.modifiedTime ? `· Modifié le ${new Date(file.modifiedTime).toLocaleDateString("fr-FR")}` : ""}</span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1"><Button type="button" variant="ghost" size="icon" aria-label={"Classer " + file.name} title="Paramètres du document" onClick={() => setDriveSettingsFile(file)}><Settings2 className="size-4" /></Button>{file.webViewLink && <Button type="button" variant="ghost" size="icon" aria-label={"Ouvrir " + file.name + " dans Google Drive"} onClick={() => window.open(file.webViewLink, "_blank", "noopener,noreferrer")}><ExternalLink className="size-4" /></Button>}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{driveLinked ? "Votre compte Google est associé. Autorisez l’accès à Drive pour charger vos fichiers." : "Connectez votre compte pour afficher vos 50 fichiers Drive les plus récents."}</p>
          )}
          <p className="text-xs leading-5 text-muted-foreground">Cette vue affiche les fichiers de votre Drive personnel. Les classements ArchiPoint restent personnels et ne déplacent pas les fichiers originaux.</p>
        </div>
      </Panel>

      <Dialog open={!!driveSettingsFile} onOpenChange={(next) => { if (!next) setDriveSettingsFile(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Classer le document</DialogTitle>
            <DialogDescription>{driveSettingsFile?.name ?? "Document Google Drive"}</DialogDescription>
          </DialogHeader>
          {driveSettingsFile && <div className="grid gap-4">
            <div className="space-y-2">
              <Label>Catégorie</Label>
              <Select value={driveClassifications[driveSettingsFile.id]?.category ?? "Autres"} onValueChange={(value) => updateDriveClassification(driveSettingsFile.id, { category: value })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Projet associé</Label>
              <Select value={driveClassifications[driveSettingsFile.id]?.projectId || "none"} onValueChange={(value) => updateDriveClassification(driveSettingsFile.id, { projectId: value === "none" ? "" : value })}>
                <SelectTrigger><SelectValue placeholder="Aucun projet" /></SelectTrigger>
                <SelectContent><SelectItem value="none">Aucun projet</SelectItem>{(projects ?? []).map((project) => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>}
          <DialogFooter><Button type="button" onClick={() => setDriveSettingsFile(null)}>Terminé</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Documents" value={rows.length} icon={FolderOpen} accent loading={!documents} />
        <KpiCard label="Volume total" value={humanSize(totalSize)} icon={FileArchive} loading={!documents} />
        <KpiCard
          label="Justificatifs"
          value={rows.filter((d) => d.category === "Justificatif").length}
          loading={!documents}
        />
      </div>

      <Panel
        title="Bibliothèque"
        description={`${rows.length} fichiers`}
        bodyClassName="p-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher…"
              className="h-9 w-40"
            />
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="h-9 w-40">
                <SelectValue placeholder="Catégorie" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes catégories</SelectItem>
                {CATEGORIES.filter((c) => preferences.visibleCategories.includes(c)).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={projectFilter} onValueChange={setProjectFilter}><SelectTrigger className="h-9 w-44"><SelectValue placeholder="Tous les projets" /></SelectTrigger><SelectContent><SelectItem value="all">Tous les projets</SelectItem>{(projects ?? []).filter((p) => !preferences.visibleProjectIds.length || preferences.visibleProjectIds.includes(p.id)).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
            <Select value={employeeFilter} onValueChange={setEmployeeFilter}><SelectTrigger className="h-9 w-44"><SelectValue placeholder="Tous les collaborateurs" /></SelectTrigger><SelectContent><SelectItem value="all">Tous les collaborateurs</SelectItem>{(employees ?? []).map((e) => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent></Select>
          </div>
        }
      >
        {!documents ? (
          <div className="p-5">
            <TableSkeleton rows={5} cols={4} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="Bibliothèque vide"
            description="Ajoutez un contrat, un justificatif d'absence ou un plan : le fichier sera rattaché au dossier choisi."
            action={
              can("write") ? (
                <Button onClick={() => inputRef.current?.click()}>
                  <FilePlus2 className="size-4" /> Ajouter un document
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface",
                  )}
                >
                  <FileArchive className="size-4 text-primary" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{d.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {d.linkedTo} · {humanSize(d.size)} · ajouté par {d.addedBy} le{" "}
                    {new Date(d.addedAt).toLocaleDateString("fr-FR")}
                  </span>
                </span>
                <Badge variant="secondary" className="shrink-0">
                  {d.category}
                </Badge>
                <span className="flex shrink-0 items-center gap-1">
                  {d.storagePath && (
                    <Button variant="ghost" size="icon" aria-label="Télécharger" onClick={() => void openDocument(d)}>
                      <Download className="size-4" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Détails"
                    onClick={() => {
                      setPendingFile(null);
                      setDraft(d);
                      setOpen(true);
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  {can("write") && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Supprimer"
                      onClick={() =>
                        remove.mutate(
                          { document: d, user: user?.name },
                          {
                            onSuccess: () => toast.success("Document supprimé"),
                            onError: (error) => toast.error("Suppression impossible", { description: error instanceof Error ? error.message : "Vérifiez vos droits." }),
                          },
                        )
                      }
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Historique documentaire">
        <ChangeTimeline scope="document" limit={8} emptyHint="Les ajouts et suppressions de documents apparaîtront ici." />
      </Panel>

      <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setPendingFile(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.name ?? "Document"}</DialogTitle>
            <DialogDescription>
              Rattachez le fichier à un collaborateur ou à un projet et précisez sa catégorie.
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="doc-name">Intitulé</Label>
                <Input
                  id="doc-name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Catégorie</Label>
                  <Select
                    value={draft.category}
                    onValueChange={(v) => setDraft({ ...draft, category: v as DocumentEntry["category"] })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Rattachement</Label>
                  <Select value={draft.linkedTo} onValueChange={(v) => setDraft({ ...draft, linkedTo: v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      <SelectItem value="Général">Général</SelectItem>
                      {links.map((l) => (
                        <SelectItem key={l} value={l}>
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="doc-note">Note</Label>
                <Textarea
                  id="doc-note"
                  value={draft.note ?? ""}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                  placeholder="Période couverte, référence, validation RH…"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button onClick={submit} disabled={!can("write") || save.isPending}>
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}