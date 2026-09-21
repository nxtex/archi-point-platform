import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings2, UserRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useEmployees, useSites } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { DEFAULT_PRESENCE_POLICY, listPresencePolicies, savePresencePolicy, type PresencePolicy } from "@/lib/presence";

export const Route = createFileRoute("/presences/configuration")({ validateSearch: (search) => ({ employee: typeof search.employee === "string" ? search.employee : undefined }), component: PresenceConfigurationPage });

const EXCLUDED_ROLES = new Set(["Direction"]);
const MANAGER_ROLES = new Set(["Direction", "RH"]);

function PresenceConfigurationPage() {
  const { user } = useAuth();
  const { employee: employeeParam } = Route.useSearch();
  const { data: employees = [], isLoading } = useEmployees();
  const { data: sites = [] } = useSites();
  const org = user?.organizationId ?? "";
  const canManage = !!user && MANAGER_ROLES.has(user.role);
  const collaborators = useMemo(() => employees.filter((employee) => !EXCLUDED_ROLES.has((employee as { role?: string }).role ?? "")), [employees]);
  const [selectedId, setSelectedId] = useState(employeeParam ?? "");
  const [draft, setDraft] = useState<PresencePolicy | null>(null);
  const qc = useQueryClient();

  const { data: policies = [] } = useQuery({
    queryKey: ["presence-configuration-policies", org],
    queryFn: () => firebaseConfigured && org ? listPresencePolicies(requireFirebase().db, org) : Promise.resolve([]),
    enabled: canManage && !!org,
  });

  const save = useMutation({
    mutationFn: (policy: PresencePolicy) => savePresencePolicy(requireFirebase().db, policy),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["presence-configuration-policies"] }); void qc.invalidateQueries({ queryKey: ["presence-policies"] }); toast.success("Configuration enregistrée"); setDraft(null); },
    onError: () => toast.error("Impossible d'enregistrer la configuration. Veuillez réessayer."),
  });

  if (!canManage) return <div className="mx-auto max-w-3xl py-12"><h1 className="text-2xl font-semibold">Configuration des présences</h1><p className="mt-2 text-sm text-muted-foreground">Cette section est réservée aux responsables des ressources humaines.</p></div>;

  function openEditor(employeeId: string) {
    const employee = collaborators.find((item) => item.id === employeeId);
    if (!employee) return;
    const existing = policies.find((item) => item.employeeId === employeeId);
    setSelectedId(employeeId);
    setDraft(existing ?? { id: employeeId, organizationId: org, employeeId, ...DEFAULT_PRESENCE_POLICY, fixedSiteId: sites.find((site) => site.name === employee.site)?.id ?? null, fixedSiteName: employee.site || null, updatedAt: "", updatedBy: "" });
  }

  useEffect(() => {
    const employeeId = new URLSearchParams(window.location.search).get("employee");
    if (!employeeId || isLoading || !employees.length || !sites.length) return;
    if (!collaborators.some((employee) => employee.id === employeeId)) return;
    if (selectedId === employeeId && draft) return;
    openEditor(employeeId);
  }, [collaborators, draft, employees.length, isLoading, policies, selectedId, sites.length]);

  function updateDraft(patch: Partial<PresencePolicy>) { setDraft((current) => current ? { ...current, ...patch } : current); }
  function saveDraft() {
    if (!draft || !user) return;
    const site = sites.find((item) => item.id === draft.fixedSiteId);
    save.mutate({ ...draft, fixedSiteName: site?.name ?? null, updatedAt: new Date().toISOString(), updatedBy: user.uid });
  }

  return <div className="space-y-8">
    <div><p className="text-sm font-medium text-primary">Ressources humaines</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Configuration des présences</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Choisissez un collaborateur puis définissez simplement ses règles de pointage.</p></div>
    <div className="rounded-2xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4"><div className="flex items-center gap-2"><UserRound className="size-4" /><div><h2 className="font-semibold">Collaborateurs</h2><p className="text-xs text-muted-foreground">La Direction est exclue du pointage.</p></div></div></div>
      <div className="divide-y divide-border">
        {isLoading && <div className="px-5 py-8 text-sm text-muted-foreground">Chargement des collaborateurs…</div>}
        {!isLoading && collaborators.length === 0 && <div className="px-5 py-8 text-sm text-muted-foreground">Aucun collaborateur disponible.</div>}
        {collaborators.map((employee) => {
          const policy = policies.find((item) => item.employeeId === employee.id);
          const mode = policy?.workMode === "mobile" ? "Mobile" : policy?.fixedSiteName || employee.site || "À configurer";
          const status = policy ? "Configuré" : "À configurer";
          return <div key={employee.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">{employee.firstName} {employee.lastName}</p><p className="text-sm text-muted-foreground">{mode} · {status}</p></div><Button variant="outline" onClick={() => openEditor(employee.id)}><Settings2 className="size-4" />Configurer</Button></div>;
        })}
      </div>
    </div>

    <Dialog open={!!draft} onOpenChange={(open) => { if (!open) setDraft(null); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Règles de présence</DialogTitle><DialogDescription>{collaborators.find((employee) => employee.id === selectedId)?.firstName} {collaborators.find((employee) => employee.id === selectedId)?.lastName}</DialogDescription></DialogHeader>
        {draft && <div className="space-y-5">
          <div className="space-y-2"><Label>Mode de travail</Label><Select value={draft.workMode} onValueChange={(value) => updateDraft({ workMode: value as PresencePolicy["workMode"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed_site">Chantier fixe</SelectItem><SelectItem value="mobile">Mobile</SelectItem></SelectContent></Select></div>
          {draft.workMode === "fixed_site" && <div className="space-y-2"><Label>Chantier habituel</Label><Select value={draft.fixedSiteId ?? "none"} onValueChange={(value) => updateDraft({ fixedSiteId: value === "none" ? null : value })}><SelectTrigger><SelectValue placeholder="Choisir un chantier" /></SelectTrigger><SelectContent><SelectItem value="none">Aucun chantier</SelectItem>{sites.map((site) => <SelectItem key={site.id} value={site.id}>{site.name}{site.city ? ` · ${site.city}` : ""}</SelectItem>)}</SelectContent></Select></div>}
          <div className="grid gap-3 sm:grid-cols-2"><label className="flex items-center gap-2 rounded-xl border border-border p-3 text-sm"><input type="checkbox" checked={draft.allowNoGeolocation} onChange={(event) => updateDraft({ allowNoGeolocation: event.target.checked })} />Sans géolocalisation</label><label className="flex items-center gap-2 rounded-xl border border-border p-3 text-sm"><input type="checkbox" checked={draft.allowTelework} onChange={(event) => updateDraft({ allowTelework: event.target.checked })} />Télétravail</label><label className="flex items-center gap-2 rounded-xl border border-border p-3 text-sm"><input type="checkbox" checked={draft.allowMobileSiteSelection} onChange={(event) => updateDraft({ allowMobileSiteSelection: event.target.checked })} />Choix du chantier</label></div>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Début de validité</Label><Input type="date" value={draft.validFrom ?? ""} onChange={(event) => updateDraft({ validFrom: event.target.value || null })} /></div><div className="space-y-2"><Label>Fin de validité</Label><Input type="date" value={draft.validUntil ?? ""} onChange={(event) => updateDraft({ validUntil: event.target.value || null })} /></div></div>
          <div className="space-y-2"><Label>Note</Label><Textarea value={draft.note ?? ""} onChange={(event) => updateDraft({ note: event.target.value })} placeholder="Précision utile pour cette configuration…" /></div>
          <Button className="w-full" onClick={saveDraft} disabled={save.isPending}>{save.isPending ? "Enregistrement…" : "Enregistrer la configuration"}</Button>
        </div>}
      </DialogContent>
    </Dialog>
  </div>;
}
