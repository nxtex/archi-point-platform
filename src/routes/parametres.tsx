import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { EmptyState, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/parametres")({
  head: () => ({
    meta: [
      { title: "Paramètres — ArchiPoint." },
      { name: "description", content: "Horaires, pauses, jours fériés, branding, rôles et connexion backend." },
      { property: "og:title", content: "Paramètres — ArchiPoint." },
      { property: "og:description", content: "Horaires, pauses, jours fériés, branding, rôles et connexion backend." },
      { property: "og:url", content: "/parametres" },
    ],
    links: [{ rel: "canonical", href: "/parametres" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Système" title="Paramètres" description="Horaires, pauses, jours fériés, branding, rôles et connexion backend." />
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
