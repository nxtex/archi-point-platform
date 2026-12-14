import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { requireFirebase, firebaseConfigured } from "@/lib/firebase";
import { readSession } from "@/lib/auth";
import { deleteSite, listSites } from "@/lib/firestoreData";
import { getDataset } from "./demo";
import { getOverrides, overlay, removeSite, logChange } from "./store";
import type { Site } from "./types";

function organizationId() {
  return readSession()?.organizationId ?? null;
}

export function useManagedSites() {
  const orgId = organizationId();
  return useQuery({
    queryKey: ["sites", orgId, "managed"],
    queryFn: async () => {
      if (firebaseConfigured && orgId) return listSites(requireFirebase().db, orgId);
      const overrides = getOverrides();
      return overlay(getDataset().sites, overrides.sites).filter((site) => !overrides.removedSites.includes(site.id));
    },
  });
}

export function useDeleteSite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ site, user }: { site: Site; user?: string | undefined }) => {
      const orgId = organizationId();
      if (firebaseConfigured && orgId) {
        await deleteSite(requireFirebase().db, site.id);
      } else {
        removeSite(site.id);
      }
      logChange({
        scope: "chantier",
        entityId: site.id,
        entityLabel: site.name,
        action: "suppression",
        user: user ?? "Utilisateur",
        fields: [{ field: "Chantier", before: site.name, after: "supprimé" }],
      });
      return site;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sites"] });
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}
