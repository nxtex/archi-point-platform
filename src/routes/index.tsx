import { createFileRoute } from "@tanstack/react-router";
import { DesignBetaDashboard } from "@/components/dashboard/DesignBetaDashboard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — ArchiPoint. by Archimed" },
      { name: "description", content: "Pilotage des sites, projets, présences et activité des équipes Archimed." },
      { property: "og:title", content: "Dashboard — ArchiPoint." },
      { property: "og:description", content: "Vue en temps réel des projets, chantiers et présences." },
      { property: "og:url", content: "/" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: DesignBetaDashboard,
});
