import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal/LegalLayout";

export const Route = createFileRoute("/cgu")({
  head: () => ({ meta: [{ title: "Conditions générales d'utilisation — ArchiPoint." }, { name: "description", content: "Conditions générales d'utilisation d'ArchiPoint." }] }),
  component: TermsPage,
});

function TermsPage() {
  return <LegalLayout title="Conditions générales d'utilisation">
    <section><h2>Objet</h2><p>Les présentes conditions encadrent l'utilisation d'ArchiPoint., plateforme de gestion des présences, employés, chantiers, projets et opérations associées.</p></section>
    <section><h2>Accès au service</h2><p>L'accès est réservé aux utilisateurs autorisés par l'organisation qui exploite la plateforme. Chaque utilisateur est responsable de la confidentialité de ses identifiants et doit signaler toute utilisation non autorisée de son compte.</p></section>
    <section><h2>Utilisation acceptable</h2><p>L'utilisateur s'engage à utiliser le service conformément aux lois applicables, aux règles internes de son organisation et aux droits des autres personnes. Il est interdit de contourner les contrôles d'accès, d'altérer les données ou d'utiliser le service pour une finalité frauduleuse ou abusive.</p></section>
    <section><h2>Données et responsabilité</h2><p>L'organisation cliente reste responsable des traitements qu'elle détermine et des données qu'elle introduit dans la plateforme, dans la mesure prévue par la réglementation applicable. Archimed met en œuvre les mesures techniques et organisationnelles relevant de son rôle de prestataire.</p></section>
    <section><h2>Disponibilité</h2><p>Des interruptions peuvent survenir pour maintenance, mise à jour, incident technique ou dépendance à un service tiers. Archimed s'efforce de maintenir la disponibilité du service sans garantir une disponibilité absolue.</p></section>
    <section><h2>Évolution</h2><p>Les fonctionnalités peuvent évoluer pour des raisons techniques, réglementaires ou commerciales. Les changements substantiels des présentes conditions doivent être communiqués par un moyen approprié.</p></section>
  </LegalLayout>;
}
