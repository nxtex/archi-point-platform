import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { EmptyState, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/rapports")({
  head: () => ({
    meta: [
      { title: "Rapports — ArchiPoint." },
      { name: "description", content: "Rapports RH, individuels, par équipe, mensuels et annuels avec exports PDF, Excel et CSV." },
      { property: "og:title", content: "Rapports — ArchiPoint." },
      { property: "og:description", content: "Rapports RH, individuels, par équipe, mensuels et annuels avec exports PDF, Excel et CSV." },
      { property: "og:url", content: "/rapports" },
    ],
    links: [{ rel: "canonical", href: "/rapports" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Pilotage" title="Rapports" description="Rapports RH, individuels, par équipe, mensuels et annuels avec exports PDF, Excel et CSV." />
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
