import { useMutation, useQueryClient } from "@tanstack/react-query";

import { requireFirebase } from "@/lib/firebase";
import { readSession } from "@/lib/auth";
import { deleteSite } from "@/lib/firestoreData";
import { removeSite, logChange } from "./store";
import { firebaseConfigured } from "@/lib/firebase";
import type { Site } from "./types";

function organizationId() {
  return readSession()?.organizationId ?? null;
}

export function useDeleteSite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ site, user }: { site: Site; user?: string }) => {
      const orgId = organizationId();
      if (firebaseConfigured && orgId) {
        deleteSite(requireFirebase().db, site.id);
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
