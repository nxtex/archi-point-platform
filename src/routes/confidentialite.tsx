import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal/LegalLayout";

export const Route = createFileRoute("/confidentialite")({
  head: () => ({ meta: [{ title: "Protection des données — ArchiPoint." }, { name: "description", content: "Politique de protection des données personnelles d'ArchiPoint. en Algérie." }] }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <LegalLayout title="Protection des données personnelles">
    <section><h2>Cadre applicable</h2><p>Les traitements de données personnelles réalisés par Archimed sont encadrés par la législation algérienne applicable, notamment la loi n° 18-07 du 10 juin 2018 relative à la protection des personnes physiques dans le traitement des données à caractère personnel, modifiée et complétée par la loi n° 25-11 du 24 juillet 2025.</p></section>
    <section><h2>Données susceptibles d'être traitées</h2><ul><li>identité, coordonnées professionnelles et informations de compte ;</li><li>données nécessaires à la gestion des employés et des rôles ;</li><li>présences, pointages et informations liées aux sites de travail ;</li><li>données de localisation lorsque le mode de pointage l'exige et qu'il est autorisé ;</li><li>journaux d'audit et historique des actions effectuées dans la plateforme ;</li><li>informations techniques nécessaires à la sécurité et au fonctionnement du service.</li></ul></section>
    <section><h2>Minimisation et finalités</h2><p>ArchiPoint. doit collecter uniquement les données nécessaires à ses finalités : authentification, gestion des équipes, suivi des présences, gestion opérationnelle, sécurité, traçabilité et administration du service. Les données ne doivent pas être réutilisées pour une finalité incompatible avec celle pour laquelle elles ont été collectées.</p></section>
    <section><h2>Géolocalisation</h2><p>La géolocalisation est utilisée uniquement lorsque le fonctionnement du pointage ou d'une fonctionnalité autorisée le nécessite. Elle ne doit pas être utilisée comme une surveillance permanente lorsqu'une localisation ponctuelle suffit. Les accès sont limités selon les rôles et les besoins opérationnels.</p></section>
    <section><h2>Conservation et sécurité</h2><p>Les données sont conservées pendant une durée proportionnée à leur finalité et aux obligations applicables. Des mesures techniques et organisationnelles doivent protéger les données contre l'accès, la modification, la perte ou la divulgation non autorisés.</p></section>
    <section><h2>Droits des personnes</h2><p>Selon les conditions prévues par la législation algérienne, les personnes concernées disposent notamment de droits à l'information, à l'accès, à la rectification et d'opposition. Les demandes doivent être adressées au responsable du traitement via le canal de contact officiel d'Archimed.</p></section>
    <section><h2>Sous-traitants et services tiers</h2><p>Les services tiers réellement utilisés par ArchiPoint. doivent être documentés : hébergement, base de données, authentification, cartographie, e-mail, analyse d'audience ou autres intégrations. Toute transmission doit être limitée à ce qui est nécessaire au service et encadrée conformément aux obligations applicables.</p></section>
    <section><h2>ANPDP</h2><p>La politique doit être maintenue en cohérence avec les exigences et démarches de l'Autorité Nationale de Protection des Données à caractère Personnel (ANPDP). Les informations de déclaration, d'autorisation ou de contact applicables au traitement doivent être vérifiées par Archimed avant la mise en production.</p></section>
  </LegalLayout>;
}
