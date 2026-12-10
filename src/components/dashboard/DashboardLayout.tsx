import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, rectSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Eye, EyeOff, GripVertical, RotateCcw, Settings2 } from "lucide-react";
import { Children, isValidElement, useEffect, useMemo, useState, type ReactNode, type ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const GROUPS = [
  { id: "presence", label: "Présences" },
  { id: "projects", label: "Projets" },
  { id: "team", label: "Équipe" },
  { id: "activity", label: "Activité" },
  { id: "uncategorized", label: "Non classés" },
] as const;
type GroupId = (typeof GROUPS)[number]["id"];
type Widget = { id: string; label: string; group: GroupId; visible: boolean; order: number; node: ReactNode };

function nodeLabel(node: ReactNode, index: number): string {
  if (!isValidElement(node)) return `Widget ${index + 1}`;
  const props = node.props as Record<string, unknown>;
  if (typeof props.className === "string" && props.className.includes("surface-panel") && props.className.includes("relative")) return "En-tête et actions";
  const typeName = typeof node.type === "function" ? node.type.name : "";
  if (typeof props.title === "string" && props.title) return props.title;
  if (typeof props.label === "string" && props.label) return props.label;
  if (typeName === "QuickLink" && typeof props.label === "string") return props.label;
  const text = Children.toArray(props.children).map((child) => {
    if (typeof child === "string") return child;
    if (isValidElement(child)) {
      const childProps = child.props as Record<string, unknown>;
      return typeof childProps.children === "string" ? childProps.children : "";
    }
    return "";
  }).join(" ").trim();
  return text || `Widget ${index + 1}`;
}

function flattenWidgets(children: ReactNode): ReactNode[] {
  const result: ReactNode[] = [];
  const visit = (node: ReactNode) => {
    if (node == null || typeof node === "boolean") return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (!isValidElement(node)) { result.push(node); return; }
    const element = node as ReactElement<{ children?: ReactNode; className?: string }>;
    if (element.type === Symbol.for("react.fragment")) { visit(element.props.children); return; }
    const typeName = typeof element.type === "function" ? element.type.name : "";
    if (["Panel", "KpiCard", "QuickLink"].includes(typeName)) { result.push(node); return; }
    const className = element.props.className ?? "";
    const isLayout = element.type === "section" || element.type === "div";
    if (isLayout && (className.includes("grid") || className.includes("space-y") || !className)) {
      const nested = Children.toArray(element.props.children);
      if (nested.length > 1 || className.includes("space-y")) { nested.forEach(visit); return; }
    }
    result.push(node);
  };
  Children.toArray(children).forEach(visit);
  return result;
}

function defaultGroup(label: string): GroupId {
  const value = label.toLowerCase();
  if (/présen|présent|absent|retard|pointage|carte des|heures et présences|taux par pôle/.test(value)) return "presence";
  if (/projet|chantier|avancement|répartition/.test(value)) return "projects";
  if (/employé|équipe|top employés|sites suivis/.test(value)) return "team";
  if (/tâche|alerte|activité|synthèse|à suivre|accès|quick|pilotage|heures|moyenne|import|rapport/.test(value)) return "activity";
  return "uncategorized";
}

function SortableWidget({ widget, editing, onToggle, onMove, children }: {
  widget: Widget; editing: boolean; onToggle: () => void; onMove: (group: GroupId) => void; children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: widget.id, disabled: !editing });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("relative min-w-0", isDragging && "z-50 opacity-70", editing && "rounded-xl ring-1 ring-dashed ring-primary/40", widget.label.toLowerCase().includes("carte des présences") && "md:col-span-2 xl:col-span-3")}>
      {editing && <div className="absolute right-2 top-2 z-20 flex items-center gap-1 rounded-lg border border-border bg-background/95 p-1 shadow-sm backdrop-blur">
        <button type="button" className="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted" aria-label="Déplacer le widget" title="Glisser pour déplacer" {...attributes} {...listeners}><GripVertical className="size-4" /></button>
        <button type="button" className="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted" onClick={onToggle} aria-label={widget.visible ? "Masquer le widget" : "Afficher le widget"} title={widget.visible ? "Masquer" : "Afficher"}>{widget.visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</button>
        <select aria-label="Groupe du widget" value={widget.group} onChange={(event) => onMove(event.target.value as GroupId)} className="h-8 max-w-32 rounded-md border border-border bg-background px-2 text-xs">
          {GROUPS.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}
        </select>
      </div>}
      <div className={cn(editing && "pt-1")}>{children}</div>
    </div>
  );
}

export function DashboardLayout({ children, storageKey = "archipoint-dashboard-widgets" }: { children: ReactNode; storageKey?: string }) {
  const nodes = useMemo(() => flattenWidgets(children), [children]);
  const defaults = useMemo<Widget[]>(() => nodes.map((node, index) => {
    const label = nodeLabel(node, index);
    return { id: `widget-${index}`, label, group: defaultGroup(label), visible: true, order: index, node };
  }), [nodes]);
  const [editing, setEditing] = useState(false);
  const [settings, setSettings] = useState(() => defaults.map(({ id, label, group, visible, order }) => ({ id, label, group, visible, order })));

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Array<Partial<Widget>> | null;
      if (!Array.isArray(saved)) return;
      setSettings(defaults.map((widget) => {
        const previous = saved.find((item) => item.id === widget.id);
        return { id: widget.id, label: widget.label, group: (GROUPS.some((g) => g.id === previous?.group) ? previous?.group : widget.group) as GroupId, visible: typeof previous?.visible === "boolean" ? previous.visible : true, order: typeof previous?.order === "number" ? previous.order : widget.order };
      }));
    } catch { /* Ignore malformed local preferences. */ }
  }, [defaults, storageKey]);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* Preferences are optional. */ }
  }, [settings, storageKey]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const widgetById = new Map(defaults.map((widget) => [widget.id, widget]));
  const configured = settings.map((item) => ({ ...widgetById.get(item.id)!, ...item })).filter((item) => widgetById.has(item.id));
  const moveGroup = (id: string, group: GroupId) => setSettings((current) => current.map((item) => item.id === id ? { ...item, group } : item));
  const toggle = (id: string) => setSettings((current) => current.map((item) => item.id === id ? { ...item, visible: !item.visible } : item));
  const reset = () => setSettings(defaults.map(({ id, label, group, order }) => ({ id, label, group, visible: true, order })));
  const onDragEnd = (event: DragEndEvent, group: GroupId) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setSettings((current) => {
      const members = current.filter((item) => item.group === group).sort((a, b) => a.order - b.order);
      const oldIndex = members.findIndex((item) => item.id === active.id);
      const newIndex = members.findIndex((item) => item.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return current;
      const reordered = arrayMove(members, oldIndex, newIndex);
      const positions = new Map(reordered.map((item, index) => [item.id, index]));
      return current.map((item) => positions.has(item.id) ? { ...item, order: positions.get(item.id)! } : item);
    });
  };

  return <div className="space-y-7">
    <div className="flex justify-end">
      <Button type="button" variant={editing ? "default" : "outline"} size="sm" onClick={() => setEditing((value) => !value)} aria-expanded={editing}>
        <Settings2 className="size-4" />{editing ? "Terminer" : "Personnaliser"}
      </Button>
    </div>
    {editing && <div className="surface-panel space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-sm font-semibold">Personnaliser le dashboard</h2><p className="mt-1 text-xs text-muted-foreground">Déplace chaque widget, change son groupe ou masque-le avec l'œil. Les changements sont enregistrés automatiquement.</p></div>
        <Button type="button" variant="ghost" size="sm" onClick={reset}><RotateCcw className="size-3.5" />Réinitialiser</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {configured.map((widget) => <div key={widget.id} className="flex min-w-0 items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs">
          <button type="button" onClick={() => toggle(widget.id)} className="shrink-0 rounded p-1 hover:bg-muted" aria-label={widget.visible ? "Masquer" : "Afficher"}>{widget.visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</button>
          <span className="min-w-0 flex-1 truncate">{widget.label}</span>
          <select value={widget.group} onChange={(event) => moveGroup(widget.id, event.target.value as GroupId)} className="max-w-28 rounded-md border border-border bg-background px-2 py-1.5">
            {GROUPS.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}
          </select>
        </div>)}
      </div>
    </div>}
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(event) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      setSettings((current) => {
        const members = current.filter((item) => item.visible).sort((a, b) => a.order - b.order);
        const oldIndex = members.findIndex((item) => item.id === active.id);
        const newIndex = members.findIndex((item) => item.id === over.id);
        if (oldIndex < 0 || newIndex < 0) return current;
        const reordered = arrayMove(members, oldIndex, newIndex);
        const positions = new Map(reordered.map((item, index) => [item.id, index]));
        return current.map((item) => positions.has(item.id) ? { ...item, order: positions.get(item.id)! } : item);
      });
    }}>
      <SortableContext items={configured.filter((widget) => widget.visible).sort((a, b) => a.order - b.order).map((widget) => widget.id)} strategy={rectSortingStrategy}>
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
          {configured.filter((widget) => widget.visible).sort((a, b) => a.order - b.order).map((widget) => <SortableWidget key={widget.id} widget={widget} editing={editing} onToggle={() => toggle(widget.id)} onMove={(next) => moveGroup(widget.id, next)}>{widget.node}</SortableWidget>)}
        </div>
      </SortableContext>
    </DndContext>
    {editing && configured.some((widget) => !widget.visible) && <section className="surface-panel p-4"><h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Widgets masqués</h3><div className="flex flex-wrap gap-2">{configured.filter((widget) => !widget.visible).map((widget) => <button key={widget.id} type="button" onClick={() => toggle(widget.id)} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs hover:bg-muted"><Eye className="size-3.5" />{widget.label}</button>)}</div></section>}
  </div>;
}
