import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal/LegalLayout";

export const Route = createFileRoute("/mentions-legales")({
  head: () => ({ meta: [{ title: "Mentions légales — ArchiPoint." }, { name: "description", content: "Mentions légales d'ArchiPoint. et d'Archimed en Algérie." }] }),
  component: LegalPage,
});

function LegalPage() {
  return <LegalLayout title="Mentions légales">
    <section><h2>Éditeur du site</h2><p>ArchiPoint. est une plateforme éditée et exploitée par <strong>Archimed</strong>, bureau d'études.</p><p>Adresse : <strong>14 Rue des Tourelles, Hydra, Alger, Algérie</strong>.</p><p>Les informations d'identification complémentaires de l'entité éditrice (forme juridique, registre de commerce, identifiants fiscaux et coordonnées de contact) doivent être maintenues à jour par l'exploitant.</p></section>
    <section><h2>Hébergement et services techniques</h2><p>ArchiPoint. s'appuie sur des services techniques tiers, notamment pour l'hébergement, le déploiement et les services de données. Les prestataires effectivement utilisés doivent être listés dans la politique de protection des données et maintenus à jour.</p></section>
    <section><h2>Propriété intellectuelle</h2><p>La marque, l'interface, les textes, éléments graphiques et logiciels d'ArchiPoint. sont protégés par les droits applicables. Toute reproduction ou réutilisation non autorisée des éléments appartenant à Archimed est interdite.</p></section>
    <section><h2>Contact</h2><p>Les coordonnées de contact officielles d'Archimed doivent être publiées et maintenues à jour par l'exploitant avant la mise en production publique.</p></section>
  </LegalLayout>;
}
