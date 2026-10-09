import { createFileRoute } from "@tanstack/react-router";
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Activity, LockKeyhole, RefreshCw, Save, Users } from "lucide-react";

import { KpiCard, PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useEmployees, useProjects } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";

export const Route = createFileRoute("/contributions")({
  head: () => ({ meta: [{ title: "Contributions — ArchiPoint." }, { name: "description", content: "Répartition quotidienne des contributions par projet et pilotage d'équipe." }] }),
  component: Page,
});

type ContributionRow = {
  id: string;
  organizationId: string;
  employeeId: string;
  employeeName: string;
  date: string;
  allocations: Record<string, number>;
  updatedAt?: unknown;
};
type ProjectAllocation = { projectId: string; name: string; percent: number; locked: boolean };

function dateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function distribute(allocations: ProjectAllocation[], projectId: string, value: number) {
  const next = allocations.map((item) => ({ ...item }));
  const target = next.find((item) => item.projectId === projectId);
  if (!target) return next;
  const lockedTotal = next.filter((item) => item.locked && item.projectId !== projectId).reduce((sum, item) => sum + item.percent, 0);
  const desired = Math.max(0, Math.min(100 - lockedTotal, Math.round(value)));
  target.percent = desired;
  target.locked = true;
  const others = next.filter((item) => item.projectId !== projectId && !item.locked);
  const remaining = 100 - next.filter((item) => item.locked).reduce((sum, item) => sum + item.percent, 0);
  if (others.length) {
    const oldTotal = others.reduce((sum, item) => sum + item.percent, 0);
    let assigned = 0;
    others.forEach((item, index) => {
      item.percent = index === others.length - 1 ? remaining - assigned : Math.round(remaining * (oldTotal > 0 ? item.percent / oldTotal : 1 / others.length));
      assigned += item.percent;
    });
  }
  return next;
}

function Page() {
  const { user } = useAuth();
  const { data: projects, isLoading: projectsLoading } = useProjects();
  const { data: employees, isLoading: employeesLoading } = useEmployees();
  const managerView = user?.role === "Direction" || user?.role === "RH";
  const [date, setDate] = useState(dateKey());
  const [records, setRecords] = useState<ContributionRow[]>([]);
  const [allocations, setAllocations] = useState<ProjectAllocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const organizationId = user?.organizationId ?? "";
  const employeeId = user?.employeeId ?? "";

  const activeProjects = useMemo(() => (projects ?? []).filter((p) => p.status !== "livré"), [projects]);
  const employeeName = user?.name ?? "Collaborateur";

  const load = useCallback(async () => {
    if (!firebaseConfigured || !organizationId || !user) { setLoading(false); return; }
    setLoading(true);
    try {
      const db = requireFirebase().db;
      const base = [where("organizationId", "==", organizationId), where("date", "==", date)];
      const constraints = managerView ? base : [...base, where("employeeId", "==", employeeId)];
      const snapshot = await getDocs(query(collection(db, "projectContributions"), ...constraints));
      const rows = snapshot.docs.map((snap) => ({ id: snap.id, ...snap.data() }) as ContributionRow);
      setRecords(rows);
      if (!managerView) {
        const mine = rows.find((row) => row.employeeId === employeeId);
        const initial = activeProjects.map((project) => ({
          projectId: project.id,
          name: project.name,
          percent: mine?.allocations?.[project.id] ?? Math.floor(100 / Math.max(activeProjects.length, 1)),
          locked: false,
        }));
        if (initial.length && !mine) initial[initial.length - 1]!.percent += 100 - initial.reduce((sum, item) => sum + item.percent, 0);
        setAllocations(initial);
        setDirty(false);
      }
    } catch (error) {
      toast.error("Impossible de charger les contributions", { description: error instanceof Error ? error.message : "Erreur de lecture." });
    } finally { setLoading(false); }
  }, [activeProjects, date, employeeId, managerView, organizationId, user]);

  useEffect(() => { void load(); }, [load]);

  const total = allocations.reduce((sum, item) => sum + item.percent, 0);
  const lockedTotal = allocations.filter((item) => item.locked).reduce((sum, item) => sum + item.percent, 0);
  const canSave = allocations.length > 0 && total === 100 && lockedTotal <= 100 && !saving && dirty;

  async function save() {
    if (!user || !organizationId || !employeeId || !canSave) return;
    setSaving(true);
    try {
      const db = requireFirebase().db;
      const id = `${organizationId}_${employeeId}_${date}`;
      await setDoc(doc(db, "projectContributions", id), {
        organizationId, employeeId, employeeName, date,
        allocations: Object.fromEntries(allocations.map((item) => [item.projectId, item.percent])),
        updatedByUid: user.uid, updatedAt: serverTimestamp(),
      }, { merge: true });
      toast.success("Contribution enregistrée");
      setDirty(false);
      await load();
    } catch (error) {
      toast.error("Enregistrement impossible", { description: error instanceof Error ? error.message : "Vérifie les autorisations Firestore." });
    } finally { setSaving(false); }
  }

  const teamTotals = useMemo(() => {
    const totals = new Map<string, { name: string; value: number; people: Set<string> }>();
    records.forEach((record) => Object.entries(record.allocations ?? {}).forEach(([projectId, percent]) => {
      const projectName = activeProjects.find((project) => project.id === projectId)?.name ?? "Projet archivé";
      const current = totals.get(projectId) ?? { name: projectName, value: 0, people: new Set<string>() };
      current.value += Number(percent) || 0;
      current.people.add(record.employeeId);
      totals.set(projectId, current);
    }));
    return [...totals.entries()].map(([projectId, value]) => ({ projectId, ...value })).sort((a, b) => b.value - a.value);
  }, [activeProjects, records]);

  if (!user) return <div className="p-6">Connectez-vous pour consulter les contributions.</div>;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Production & pilotage" title="Contributions" description={managerView ? "Vue consolidée des contributions de l'équipe par projet et par journée." : "Répartissez votre contribution quotidienne entre les projets sur lesquels vous travaillez."} actions={<input aria-label="Date des contributions" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="h-10 rounded-lg border border-input bg-background px-3 text-sm" />} />
      {managerView ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Collaborateurs déclarants" value={new Set(records.map((row) => row.employeeId)).size} loading={loading} icon={Users} />
            <KpiCard label="Projets concernés" value={teamTotals.length} loading={loading} icon={Activity} />
            <KpiCard label="Contributions attendues" value={employees?.length ?? 0} loading={employeesLoading} />
            <KpiCard label="Déclarations manquantes" value={Math.max(0, (employees?.length ?? 0) - new Set(records.map((row) => row.employeeId)).size)} loading={loading || employeesLoading} />
          </div>
          <Panel title="Répartition par projet" description="Somme des pourcentages déclarés par les collaborateurs pour la date sélectionnée.">
            {loading ? <TableSkeleton rows={4} cols={3} /> : teamTotals.length ? <div className="space-y-4">{teamTotals.map((item) => <div key={item.projectId} className="space-y-2"><div className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">{item.name}</span><span className="tabular-nums text-muted-foreground">{item.value}% · {item.people.size} collaborateur(s)</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, item.value)}%` }} /></div></div>)}</div> : <p className="py-8 text-center text-sm text-muted-foreground">Aucune contribution enregistrée pour cette date.</p>}
          </Panel>
          <Panel title="Déclarations de l'équipe" description="La direction et les RH consultent les déclarations sans les saisir à la place des collaborateurs.">
            {loading ? <TableSkeleton rows={5} cols={3} /> : records.length ? <div className="divide-y divide-border">{records.map((record) => <div key={record.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"><span className="font-medium">{record.employeeName}</span><span className="text-sm text-muted-foreground">{Object.entries(record.allocations ?? {}).map(([id, value]) => `${activeProjects.find((p) => p.id === id)?.name ?? "Projet"} ${value}%`).join(" · ")}</span></div>)}</div> : <p className="py-8 text-center text-sm text-muted-foreground">Les contributions apparaîtront ici après leur enregistrement.</p>}
          </Panel>
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Projets suivis" value={allocations.length} loading={projectsLoading || loading} icon={Activity} />
            <KpiCard label="Répartition" value={total} unit="%" loading={projectsLoading || loading} accent />
            <KpiCard label="Valeurs verrouillées" value={allocations.filter((item) => item.locked).length} icon={LockKeyhole} />
          </div>
          <Panel title="Ma contribution du jour" description="Les curseurs verrouillés conservent leur valeur. Les autres projets se rééquilibrent automatiquement pour atteindre 100 %.">
            {projectsLoading || loading ? <TableSkeleton rows={4} cols={3} /> : allocations.length ? <div className="space-y-6">{allocations.map((item) => <div key={item.projectId} className="space-y-3"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{item.locked ? "Valeur verrouillée" : "Ajustement automatique"}</p></div><div className="flex items-center gap-3"><span className="w-12 text-right text-sm font-semibold tabular-nums">{item.percent}%</span><Button size="icon" variant={item.locked ? "default" : "outline"} aria-label={item.locked ? "Déverrouiller la valeur" : "Verrouiller la valeur"} onClick={() => { setAllocations((old) => old.map((row) => row.projectId === item.projectId ? { ...row, locked: !row.locked } : row)); setDirty(true); }}><LockKeyhole className="size-4" /></Button></div></div><Slider disabled={item.locked} value={[item.percent]} min={0} max={100} step={1} onValueChange={(value) => { const v = value[0] ?? item.percent; setAllocations((old) => distribute(old, item.projectId, v)); setDirty(true); }} /></div>)}</div> : <p className="py-8 text-center text-sm text-muted-foreground">Aucun projet actif disponible pour votre répartition.</p>}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><div className={total === 100 ? "text-sm text-emerald-600" : "text-sm text-destructive"}>{total === 100 ? "Répartition équilibrée : 100 %" : `La répartition totalise ${total} %. Elle doit atteindre 100 %.`}</div><div className="flex gap-2"><Button variant="outline" onClick={() => { setAllocations((old) => old.map((item) => ({ ...item, locked: false }))); setDirty(true); }}><RefreshCw className="size-4" /> Déverrouiller tout</Button><Button onClick={save} disabled={!canSave}><Save className="size-4" /> {saving ? "Enregistrement…" : "Enregistrer"}</Button></div></div>
          </Panel>
          <p className="text-xs text-muted-foreground">Chaque déclaration est conservée par collaborateur et par date afin de pouvoir alimenter les rapports. Les accès direction/RH sont en lecture seule sur cette page.</p>
        </>
      )}
    </div>
  );
}
