import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal/LegalLayout";

export const Route = createFileRoute("/cookies")({
  head: () => ({ meta: [{ title: "Politique de cookies — ArchiPoint." }, { name: "description", content: "Politique de cookies et de stockage local d'ArchiPoint." }] }),
  component: CookiesPage,
});

function CookiesPage() {
  return <LegalLayout title="Politique de cookies">
    <section><h2>Principe</h2><p>ArchiPoint. privilégie les mécanismes strictement nécessaires au fonctionnement, à la sécurité, à l'authentification et aux préférences de l'utilisateur.</p></section>
    <section><h2>Traceurs non essentiels</h2><p>Aucun outil d'analyse d'audience ou de publicité tiers ne doit être activé sans avoir préalablement identifié sa finalité, son fournisseur, les données transmises et le régime de consentement applicable. Si un tel outil est ajouté, cette politique et le mécanisme de consentement doivent être mis à jour avant son activation.</p></section>
    <section><h2>Stockage local</h2><p>L'application peut utiliser le stockage local du navigateur pour certaines préférences ou fonctions d'interface. Ce mécanisme n'est pas présenté comme un cookie publicitaire et ne doit pas servir à contourner les règles applicables aux traceurs.</p></section>
    <section><h2>Gestion</h2><p>Avant toute mise en place d'un traceur non nécessaire, Archimed doit vérifier les exigences algériennes applicables et, si un consentement est requis, permettre à l'utilisateur de l'accepter ou de le refuser de manière claire et aussi facilement.</p></section>
  </LegalLayout>;
}
