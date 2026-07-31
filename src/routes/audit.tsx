import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { EmptyState, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/audit")({
  head: () => ({
    meta: [
      { title: "Audit — ArchiPoint." },
      { name: "description", content: "Journal complet des actions : utilisateur, date, ancienne et nouvelle valeur." },
      { property: "og:title", content: "Audit — ArchiPoint." },
      { property: "og:description", content: "Journal complet des actions : utilisateur, date, ancienne et nouvelle valeur." },
      { property: "og:url", content: "/audit" },
    ],
    links: [{ rel: "canonical", href: "/audit" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Système" title="Audit" description="Journal complet des actions : utilisateur, date, ancienne et nouvelle valeur." />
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
