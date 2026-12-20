import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, LayoutDashboard, RotateCcw, Settings2 } from "lucide-react";
import { Children, useEffect, useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type DashboardLayoutProps = {
  children: ReactNode;
  storageKey?: string;
  moduleNames?: string[];
};

type ModuleConfig = {
  id: string;
  label: string;
  visible: boolean;
};

const DEFAULT_MODULES = [
  { id: "overview", label: "En-tête et actions", visible: true },
  { id: "presence-kpis", label: "KPIs présence", visible: true },
  { id: "operations-kpis", label: "KPIs opérationnels", visible: true },
  { id: "hours-kpis", label: "KPIs heures et taux", visible: true },
  { id: "project-analytics", label: "Analyse des projets et présences", visible: true },
  { id: "hours-charts", label: "Graphiques heures et statuts", visible: true },
  { id: "tasks-summary", label: "Tâches et synthèse", visible: true },
  { id: "attendance-feed", label: "Dernières présences et alertes", visible: true },
  { id: "team", label: "Équipe et projets", visible: true },
  { id: "quick-links", label: "Accès rapides", visible: true },
] as const;

function SortableModule({
  id,
  children,
  editing,
}: {
  id: string;
  children: ReactNode;
  editing: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        "ap-drag-card relative",
        isDragging && "ap-drag-lift ap-drag-lift-lg",
        editing && "rounded-xl ring-1 ring-dashed ring-primary/40",
      )}
    >
      {editing && (
        <button
          type="button"
          className="absolute right-3 top-3 z-10 inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-background/95 px-2.5 text-xs font-medium shadow-sm backdrop-blur"
          aria-label="Déplacer le module"
          title="Glisser pour déplacer"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-3.5" />
          Déplacer
        </button>
      )}
      {children}
    </div>
  );
}

export function DashboardLayout({
  children,
  storageKey = "archipoint-dashboard-layout",
  moduleNames,
}: DashboardLayoutProps) {
  const childArray = useMemo(() => Children.toArray(children), [children]);
  const [editing, setEditing] = useState(false);
  const [modules, setModules] = useState<ModuleConfig[]>(() =>
    DEFAULT_MODULES.map((module) => ({ ...module })),
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as ModuleConfig[];
      if (!Array.isArray(saved)) return;
      const defaults = DEFAULT_MODULES.map((module) => ({ ...module }));
      const known = new Map(saved.map((module) => [module.id, module]));
      const restored = defaults.map((module) => ({
        ...module,
        ...known.get(module.id),
      }));
      const savedOrder = saved.map((module) => module.id);
      restored.sort((a, b) => {
        const ai = savedOrder.indexOf(a.id);
        const bi = savedOrder.indexOf(b.id);
        return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
      });
      setModules(restored);
    } catch {
      // Ignore malformed local dashboard preferences.
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(modules));
    } catch {
      // Preferences are optional; keep the dashboard usable if storage is unavailable.
    }
  }, [modules, storageKey]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const childById = useMemo(() => new Map<string, (typeof childArray)[number] | undefined>(DEFAULT_MODULES.map((module, index) => [module.id, childArray[index]] as const)), [childArray]);
  const available = modules.filter((module) => childById.has(module.id));
  const labels = new Map<string | undefined, string>((moduleNames ?? DEFAULT_MODULES.map((module) => module.label)).map((label, index) => [DEFAULT_MODULES[index]?.id, label]));

  const toggleModule = (id: string) => {
    setModules((current) =>
      current.map((module) => (module.id === id ? { ...module, visible: !module.visible } : module)),
    );
  };

  const reset = () => {
    setModules(DEFAULT_MODULES.map((module) => ({ ...module })));
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setModules((current) => {
      const oldIndex = current.findIndex((module) => module.id === active.id);
      const newIndex = current.findIndex((module) => module.id === over.id);
      return oldIndex === -1 || newIndex === -1 ? current : arrayMove(current, oldIndex, newIndex);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
          <LayoutDashboard className="size-4" />
          Tableau de bord personnalisable
        </div>
        <div className="ml-auto">
          <Button
            type="button"
            variant={editing ? "default" : "outline"}
            size="sm"
            onClick={() => setEditing((value) => !value)}
            aria-expanded={editing}
          >
            <Settings2 className="size-4" />
            {editing ? "Terminer" : "Personnaliser"}
          </Button>
        </div>
      </div>

      {editing && (
        <div className="surface-panel p-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-semibold">Personnaliser le dashboard</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Affichez les modules utiles et glissez-les pour changer leur ordre. Vos choix sont conservés sur cet appareil.
              </p>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={reset}>
              <RotateCcw className="size-3.5" />
              Réinitialiser
            </Button>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {modules.map((module, index) => (
              <label
                key={module.id}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs hover:bg-muted/40"
              >
                <input
                  type="checkbox"
                  checked={module.visible}
                  onChange={() => toggleModule(module.id)}
                  className="size-4 accent-primary"
                />
                <span>{labels.get(module.id) ?? module.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={available.map((module) => module.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-10 xl:space-y-12">
            {available.map((module, index) => {
              const child = childById.get(module.id);
              if (!module.visible || !child) return null;
              return (
                <SortableModule key={module.id} id={module.id} editing={editing}>
                  {child}
                </SortableModule>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
