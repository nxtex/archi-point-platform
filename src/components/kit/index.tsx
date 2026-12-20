import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight, CheckCircle2, CircleAlert, CircleX, Clock3, PauseCircle, CircleDot } from "lucide-react";
import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { NumberOdometer } from "@/components/ui/micro-interactions";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:pb-6">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-primary sm:mb-2 sm:text-[0.68rem] sm:tracking-[0.24em]">
            {eyebrow}
          </p>
        )}
        <h1 className="text-display text-[26px] leading-tight sm:text-[32px]">{title}</h1>
        {description && (
          <p className="mt-2 max-w-2xl text-[0.82rem] leading-relaxed text-muted-foreground sm:text-sm">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="-mx-1 flex w-full snap-x items-center gap-2 overflow-x-auto px-1 pb-1 [&>*]:shrink-0 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          {actions}
        </div>
      )}
    </header>
  );
}


export function Panel({
  title,
  description,
  actions,
  className,
  bodyClassName,
  children,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("surface-panel overflow-hidden", className)}>
      {(title || actions) && (
        <div className="flex flex-col gap-2 border-b border-border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            {title && <h2 className="text-[0.95rem] font-medium leading-snug sm:truncate sm:text-base">{title}</h2>}
            {description && (
              <p className="mt-0.5 text-xs text-muted-foreground sm:truncate">{description}</p>
            )}
          </div>
          {actions && (
            <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 [&>*]:shrink-0 sm:mx-0 sm:shrink-0 sm:overflow-visible sm:px-0">
              {actions}
            </div>
          )}
        </div>
      )}
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function KpiCard({
  label,
  value,
  unit,
  delta,
  icon: Icon,
  loading,
  accent,
}: {
  label: string;
  value: string | number;
  unit?: string;
  delta?: number;
  icon?: LucideIcon;
  loading?: boolean;
  accent?: boolean;
}) {
  if (loading) {
    return (
      <div className="surface-panel p-5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-4 h-8 w-20" />
        <Skeleton className="mt-3 h-3 w-16" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "surface-panel group relative overflow-hidden p-4 transition-shadow sm:p-5 duration-300 hover:shadow-[var(--shadow-lift)]",
        accent && "border-l-2 border-l-primary",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p
          className={cn(
            "text-[0.68rem] uppercase tracking-[0.18em]",
            "text-muted-foreground",
          )}
        >
          {label}
        </p>
        {Icon && (
          <Icon
            className={cn(
              "size-4 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5",
              "text-primary",
            )}
          />
        )}
      </div>
      <p className="mt-3 flex items-baseline gap-1.5 sm:mt-4">
        <span className="font-mono text-[1.8rem] font-semibold leading-none tabular-nums sm:text-[2.5rem]">{typeof value === "number" ? <NumberOdometer value={value} /> : value}</span>
        {unit && (
          <span className={cn("text-xs", "text-muted-foreground")}>
            {unit}
          </span>
        )}
      </p>
      {typeof delta === "number" && (
        <p
          className={cn(
            "mt-2 inline-flex items-center gap-1 text-xs",
            delta >= 0 ? "text-success" : "text-destructive",
          )}
        >
          {delta >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
          {Math.abs(delta)}% vs mois précédent
        </p>
      )}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  present: "bg-success/12 text-success border-success/25",
  absent: "bg-destructive/12 text-destructive border-destructive/25",
  late: "bg-destructive/10 text-destructive border-destructive/25",
  justified: "bg-info/12 text-info border-info/25",
  active: "bg-info/10 text-info border-info/25",
  leave: "bg-warning/18 text-warning-foreground border-warning/35 dark:text-warning",
  inactive: "bg-muted text-muted-foreground border-border",
  study: "bg-info/12 text-info border-info/25",
  paused: "bg-warning/18 text-warning-foreground border-warning/35 dark:text-warning",
  delivered: "bg-success/10 text-success border-success/25",
  cadrage: "bg-info/12 text-info border-info/25",
  conception: "bg-info/10 text-info border-info/25",
  "exécution": "bg-warning/18 text-warning-foreground border-warning/35 dark:text-warning",
  "livré": "bg-success/12 text-success border-success/25",
};

export const STATUS_LABELS: Record<string, string> = {
  present: "Présent",
  absent: "Absent",
  late: "En retard",
  justified: "Justifié",
  active: "En cours",
  leave: "En congé",
  inactive: "Inactif",
  study: "Étude",
  paused: "Suspendu",
  delivered: "Livré",
};

const STATUS_ICONS: Record<string, typeof CheckCircle2> = {
  present: CheckCircle2, absent: CircleX, late: CircleAlert, justified: CheckCircle2,
  active: CircleDot, leave: Clock3, inactive: CircleDot, study: Clock3, paused: PauseCircle,
  delivered: CheckCircle2, cadrage: Clock3, conception: CircleDot, "exécution": CircleDot, "livré": CheckCircle2,
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const Icon = STATUS_ICONS[status] ?? CircleDot;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-semibold leading-5", STATUS_STYLES[status] ?? "bg-muted text-muted-foreground border-border", className)}>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      <span>{STATUS_LABELS[status] ?? status}</span>
    </span>
  );
}

const PRIORITY_STYLES: Record<string, string> = {
  basse: "border-border text-muted-foreground",
  normale: "border-info/30 text-info",
  haute: "border-warning/40 text-warning-foreground dark:text-warning",
  critique: "border-destructive/40 text-destructive bg-destructive/8",
};

export function PriorityTag({ priority }: { priority: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[0.65rem] uppercase tracking-[0.12em]",
        PRIORITY_STYLES[priority] ?? "border-border text-muted-foreground",
      )}
    >
      {priority}
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="rule-grid flex size-16 items-center justify-center rounded-2xl border border-border bg-surface">
        <Icon className="size-6 text-primary" />
      </div>
      <h3 className="mt-5 text-display text-lg">{title}</h3>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className="h-5" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="surface-panel overflow-hidden">
          <Skeleton className="h-40 w-full rounded-none" />
          <div className="space-y-3 p-5">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-2 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-secondary", className)}>
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function QuickLink({ to, label, hint }: { to: string; label: string; hint: string }) {
  return (
    <Link
      to={to}
      className="group flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 transition-colors hover:border-primary/40 hover:bg-primary-soft"
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{hint}</span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-primary transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </Link>
  );
}