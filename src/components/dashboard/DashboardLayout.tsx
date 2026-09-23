import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, LayoutDashboard, Maximize2, RotateCcw, Settings2 } from "lucide-react";
import { Children, useEffect, useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Size = 1 | 2 | 3 | 4;
type ModuleConfig = { id: string; label: string; visible: boolean; width: Size; height: 1 | 2 | 3 };

const DEFAULT_MODULES: ModuleConfig[] = [
  { id: "overview", label: "En-tête et actions", visible: true, width: 4, height: 1 },
  { id: "presence-kpis", label: "KPIs présence", visible: true, width: 4, height: 1 },
  { id: "operations-kpis", label: "KPIs opérationnels", visible: true, width: 4, height: 1 },
  { id: "charts", label: "Graphiques", visible: true, width: 4, height: 1 },
  { id: "tasks", label: "Tâches et synthèse", visible: true, width: 4, height: 1 },
  { id: "attendance", label: "Pointages et alertes", visible: true, width: 4, height: 1 },
  { id: "team", label: "Équipe et projets", visible: true, width: 4, height: 1 },
  { id: "quick-links", label: "Accès rapides", visible: true, width: 4, height: 1 },
];

function SortableBox({ id, children, editing, width, height, onSize }: {
  id: string; children: ReactNode; editing: boolean; width: Size; height: 1 | 2 | 3;
  onSize: (width: Size, height: 1 | 2 | 3) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("relative h-full min-h-0", isDragging && "z-50 opacity-80", editing && "rounded-xl ring-1 ring-dashed ring-primary/40")}>
      {editing && (
        <div className="absolute right-3 top-3 z-30 flex items-center gap-1 rounded-lg border border-border bg-background/95 p-1 shadow-sm backdrop-blur">
          <button type="button" className="inline-flex size-8 items-center justify-center rounded hover:bg-muted" title="Déplacer" {...attributes} {...listeners}>
            <GripVertical className="size-4" />
          </button>
          <select value={width} onChange={(e) => onSize(Number(e.target.value) as Size, height)} className="h-8 rounded border border-border bg-background px-1 text-[11px]" aria-label="Largeur">
            <option value={1}>¼</option><option value={2}>½</option><option value={3}>¾</option><option value={4}>Pleine</option>
          </select>
          <select value={height} onChange={(e) => onSize(width, Number(e.target.value) as 1 | 2 | 3)} className="h-8 rounded border border-border bg-background px-1 text-[11px]" aria-label="Hauteur">
            <option value={1}>1x</option><option value={2}>2x</option><option value={3}>3x</option>
          </select>
        </div>
      )}
      {children}
    </div>
  );
}

export function DashboardLayout({ children, storageKey = "archipoint-dashboard-layout" }: { children: ReactNode; storageKey?: string }) {
  const childArray = useMemo(() => Children.toArray(children), [children]);
  const [editing, setEditing] = useState(false);
  const [modules, setModules] = useState<ModuleConfig[]>(DEFAULT_MODULES);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<ModuleConfig>[];
      if (!Array.isArray(saved)) return;
      const known = new Map(saved.map((m) => [m.id, m]));
      const restored = DEFAULT_MODULES.map((m) => ({ ...m, ...known.get(m.id) }));
      restored.sort((a, b) => {
        const ai = saved.findIndex((m) => m.id === a.id);
        const bi = saved.findIndex((m) => m.id === b.id);
        return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
      });
      setModules(restored as ModuleConfig[]);
    } catch {}
  }, [storageKey]);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(modules)); } catch {}
  }, [modules, storageKey]);

  const childById = useMemo(() => new Map(DEFAULT_MODULES.map((m, i) => [m.id, childArray[i]])), [childArray]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setModules((current) => {
      const from = current.findIndex((m) => m.id === active.id);
      const to = current.findIndex((m) => m.id === over.id);
      return from < 0 || to < 0 ? current : arrayMove(current, from, to);
    });
  };

  const update = (id: string, patch: Partial<ModuleConfig>) =>
    setModules((current) => current.map((m) => m.id === id ? { ...m, ...patch } : m));

  const reset = () => setModules(DEFAULT_MODULES.map((m) => ({ ...m })));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex"><LayoutDashboard className="size-4" /> Dashboard personnalisable</div>
        <Button type="button" variant={editing ? "default" : "outline"} size="sm" onClick={() => setEditing((v) => !v)}>
          <Settings2 className="size-4" /> {editing ? "Terminer" : "Personnaliser"}
        </Button>
      </div>

      {editing && (
        <div className="surface-panel p-4">
          <div className="flex items-center justify-between gap-3">
            <div><p className="text-sm font-semibold">Mise en page</p><p className="mt-1 text-xs text-muted-foreground">Déplace chaque bloc avec ⋮⋮ et règle sa largeur/hauteur.</p></div>
            <Button type="button" variant="ghost" size="sm" onClick={reset}><RotateCcw className="size-3.5" /> Réinitialiser</Button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
            <span className="rounded border border-border px-2 py-1">¼ = 25%</span>
            <span className="rounded border border-border px-2 py-1">½ = 50%</span>
            <span className="rounded border border-border px-2 py-1">¾ = 75%</span>
            <span className="rounded border border-border px-2 py-1">Pleine = 100%</span>
          </div>
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={modules.map((m) => m.id)}>
          <div className="grid auto-rows-[minmax(120px,auto)] grid-cols-1 gap-5 sm:grid-cols-4">
            {modules.map((module) => {
              const child = childById.get(module.id);
              if (!module.visible || !child) return null;
              const widthClass = module.width === 4 ? "sm:col-span-4" : module.width === 3 ? "sm:col-span-3" : module.width === 2 ? "sm:col-span-2" : "sm:col-span-1";
              const heightClass = module.height === 3 ? "sm:row-span-3" : module.height === 2 ? "sm:row-span-2" : "sm:row-span-1";
              return (
                <div key={module.id} className={cn(widthClass, heightClass)}>
                  <SortableBox id={module.id} editing={editing} width={module.width} height={module.height}
                    onSize={(width, height) => update(module.id, { width, height })}>
                    {child}
                  </SortableBox>
                </div>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
