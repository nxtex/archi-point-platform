import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { EmptyState, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — ArchiPoint." },
      { name: "description", content: "Centre de notifications : retards, absences, anomalies et imports." },
      { property: "og:title", content: "Notifications — ArchiPoint." },
      { property: "og:description", content: "Centre de notifications : retards, absences, anomalies et imports." },
      { property: "og:url", content: "/notifications" },
    ],
    links: [{ rel: "canonical", href: "/notifications" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Système" title="Notifications" description="Centre de notifications : retards, absences, anomalies et imports." />
      <Panel>
        <EmptyState
          icon={Construction}
          title="Module en cours de finalisation"
          description="Cette section du produit sera livrée dans le prochain lot, avec les mêmes composants premium que le reste de la plateforme."
        />
      </Panel>
    </div>
  );
}
