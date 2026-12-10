import { createFileRoute } from "@tanstack/react-router";

import { BetaDashboard } from "@/components/beta/BetaDashboard";

export const Route = createFileRoute("/beta")({
  head: () => ({
    meta: [
      { title: "Dashboard (bêta) — ArchiPoint." },
      { name: "robots", content: "noindex" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" },
    ],
  }),
  component: BetaDashboard,
});
