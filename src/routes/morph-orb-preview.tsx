import { createFileRoute } from "@tanstack/react-router";
import MorphOrb from "@/components/ai/MorphOrb";

export const Route = createFileRoute("/morph-orb-preview")({
  head: () => ({
    meta: [
      { title: "MorphOrb — Aperçu animé | ArchiPoint" },
      { name: "description", content: "Aperçu indépendant de l'animation MorphOrb, sans modifier la recherche globale." },
    ],
  }),
  component: MorphOrbPreview,
});

function MorphOrbPreview() {
  return (
    <MorphOrb
      minThinkMs={2200}
      onSubmit={(question) =>
        `Aperçu de démonstration : « ${question} ». L'animation MorphOrb fonctionne, mais aucune IA n'est connectée pour le moment.`
      }
    />
  );
}
