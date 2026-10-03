import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal/LegalLayout";

export const Route = createFileRoute("/remboursement")({
  head: () => ({ meta: [{ title: "Politique de remboursement — ArchiPoint." }, { name: "description", content: "Politique de remboursement d'ArchiPoint." }] }),
  component: RefundPage,
});

function RefundPage() {
  return <LegalLayout title="Politique de remboursement">
    <section><h2>Champ d'application</h2><p>Cette page s'applique uniquement aux offres ArchiPoint. pour lesquelles un paiement ou un abonnement est effectivement proposé. Si aucune offre payante n'est activée, aucune demande de remboursement ne peut être traitée sur cette base.</p></section>
    <section><h2>Conditions</h2><p>Les conditions de remboursement, les périodes d'abonnement, les éventuels essais et les modalités de résiliation doivent être indiqués dans l'offre commerciale ou le contrat souscrit par le client.</p></section>
    <section><h2>Demande</h2><p>Une demande de remboursement doit être adressée par le canal de contact indiqué dans le contrat ou l'offre concernée, avec les informations permettant d'identifier l'abonnement ou la transaction.</p></section>
    <section><h2>Mise à jour</h2><p>Cette politique doit être complétée avec les conditions commerciales réellement retenues par Archimed avant l'ouverture d'un paiement en ligne.</p></section>
  </LegalLayout>;
}
