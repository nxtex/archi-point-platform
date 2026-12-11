import { createFileRoute } from "@tanstack/react-router";
import { BellOff, CalendarDays, CheckCheck, Clock, FileWarning, TriangleAlert, UploadCloud, UserRoundX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { EmptyState, PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAlerts, useMarkAlerts } from "@/data/hooks";
import type { Alert } from "@/data/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — ArchiPoint." },
      { name: "description", content: "Alertes RH : retards, absences, anomalies de pointage et imports." },
      { property: "og:title", content: "Notifications — ArchiPoint." },
      { property: "og:description", content: "Centre d'alertes RH : retards, absences répétées et anomalies." },
      { property: "og:url", content: "/notifications" },
    ],
    links: [{ rel: "canonical", href: "/notifications" }],
  }),
  component: Page,
});

const ICONS = {
  retard: Clock,
  absence: UserRoundX,
  anomalie: TriangleAlert,
  import: UploadCloud,
  erreur: FileWarning,
  conge: CalendarDays,
} as const;

const SEVERITY = {
  info: "border-border text-muted-foreground",
  success: "border-success/30 text-success bg-success/8",
  warning: "border-warning/35 text-warning bg-warning/10",
  critical: "border-destructive/30 text-destructive bg-destructive/8",
} as const;

function Page() {
  const { data } = useAlerts();
  const mark = useMarkAlerts();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [tab, setTab] = useState("all");

  useEffect(() => {
    if (data) setAlerts(data);
  }, [data]);

  const filtered = useMemo(
    () =>
      alerts.filter((a) =>
        tab === "all" ? true : tab === "unread" ? !a.read : tab === "critical" ? a.severity === "critical" : a.type === tab,
      ),
    [alerts, tab],
  );

  const unread = alerts.filter((a) => !a.read).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Suivi RH"
        title="Notifications"
        description="Alertes automatiques : demandes de congé, retards, absences, anomalies de pointage et imports."
        actions={
          <Button
            variant="outline"
            disabled={unread === 0}
            onClick={() => {
              const ids = alerts.filter((a) => !a.read).map((a) => a.id);
              setAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
              mark.mutate({ ids, read: true }, { onSuccess: () => toast.success("Toutes les alertes marquées comme lues"), onError: () => toast.error("Impossible de mettre à jour les notifications.") });
            }}
          >
            <CheckCheck className="size-4" /> Tout marquer comme lu
          </Button>
        }
      />

      <Panel
        title={`${filtered.length} alertes`}
        description={`${unread} non lues`}
        bodyClassName="p-0"
        actions={
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="all">Toutes</TabsTrigger>
              <TabsTrigger value="unread">Non lues</TabsTrigger>
              <TabsTrigger value="critical">Critiques</TabsTrigger>
              <TabsTrigger value="retard">Retards</TabsTrigger>
              <TabsTrigger value="absence">Absences</TabsTrigger>
              <TabsTrigger value="conge">Congés</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      >
        {!data ? (
          <div className="p-5">
            <TableSkeleton rows={7} cols={3} />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title="Aucune alerte"
            description="Rien à signaler pour ce filtre — les équipes sont à jour."
          />
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((a) => {
              const Icon = ICONS[a.type];
              return (
                <li key={a.id} className={cn("flex items-start gap-4 px-5 py-4", !a.read && "bg-primary-soft/40")}>
                  <span
                    className={cn(
                      "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border",
                      SEVERITY[a.severity],
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium">{a.title}</p>
                      {!a.read && <Badge variant="secondary">Nouveau</Badge>}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{a.detail}</p>
                    <p className="mt-1 text-[0.68rem] tabular-nums text-muted-foreground">
                      {new Date(a.at).toLocaleString("fr-FR")}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      setAlerts((prev) => prev.map((x) => (x.id === a.id ? { ...x, read: !x.read } : x)));
                      mark.mutate({ ids: [a.id], read: !a.read }, { onError: () => toast.error("Impossible de mettre à jour la notification.") });
                    }}
                  >
                    {a.read ? "Marquer non lu" : "Marquer lu"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}