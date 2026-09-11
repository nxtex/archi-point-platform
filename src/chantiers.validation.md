# Phase CH — contrat de gestion des chantiers

Les chantiers doivent conserver une identité, un responsable, une équipe affectée, un statut, une priorité, un avancement borné à 0–100, une position géographique et un rayon de géorepérage positif.

Le formulaire doit permettre : création, modification, recherche, filtrage, carte, recherche d’adresse, position courante, réglage du rayon et affectation d’équipe.

La persistance distante utilise Firestore avec `organizationId`. Les listes et écritures restent compatibles avec le cache offline déjà activé.
