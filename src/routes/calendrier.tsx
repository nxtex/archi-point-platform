import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { EmptyState, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/calendrier")({
  head: () => ({
    meta: [
      { title: "Calendrier — ArchiPoint." },
      { name: "description", content: "Vues mensuelle, hebdomadaire et journalière : pointages, congés et échéances." },
      { property: "og:title", content: "Calendrier — ArchiPoint." },
      { property: "og:description", content: "Vues mensuelle, hebdomadaire et journalière : pointages, congés et échéances." },
      { property: "og:url", content: "/calendrier" },
    ],
    links: [{ rel: "canonical", href: "/calendrier" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Pilotage" title="Calendrier" description="Vues mensuelle, hebdomadaire et journalière : pointages, congés et échéances." />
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
