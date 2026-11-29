import type { Role } from "@/lib/auth";

/** Modules fonctionnels de la plateforme (clé = préfixe de route). */
export type ModuleKey =
  | "dashboard"
  | "rapports"
  | "contributions"
  | "exports"
  | "calendrier"
  | "employes"
  | "presences"
  | "imports"
  | "paie"
  | "conges"
  | "chantiers"
  | "pointeuse"
  | "projets"
  | "taches"
  | "documents"
  | "notifications"
  | "parametres"
  | "audit";

/**
 * Matrice d'accès : la Direction voit tout, les RH le périmètre RH,
 * les autres rôles uniquement les modules qui les concernent.
 */
const ACCESS: Record<Role, ModuleKey[] | "all"> = {
  Direction: "all",
  RH: [
    "dashboard", "rapports", "exports", "contributions", "calendrier", "employes", "presences", "imports",
    "paie", "conges", "chantiers", "projets", "taches", "documents", "notifications", "parametres", "audit",
  ],
  "Chef de projet": [
    "dashboard", "rapports", "contributions", "calendrier", "employes", "presences", "conges", "chantiers",
    "pointeuse", "projets", "taches", "documents", "notifications", "parametres",
  ],
  "Conducteur de travaux": [
    "dashboard", "contributions", "calendrier", "presences", "conges", "chantiers", "pointeuse",
    "projets", "taches", "documents", "notifications", "parametres",
  ],
  Employé: [
    "dashboard", "contributions", "calendrier", "employes", "presences", "conges", "chantiers",
    "pointeuse", "projets", "taches", "documents", "notifications", "parametres",
  ],
  Consultation: [
    "dashboard", "rapports", "contributions", "calendrier", "chantiers", "projets", "taches", "documents", "notifications", "parametres",
  ],
};

export function canAccess(role: Role | undefined, module: ModuleKey): boolean {
  if (!role) return false;
  const allowed = ACCESS[role];
  return allowed === "all" || allowed.includes(module);
}

/** Portée des données personnelles : tout le personnel ou uniquement soi-même. */
export type DataScope = "all" | "self";

export function dataScope(role: Role | undefined): DataScope {
  return role === "Direction" || role === "RH" ? "all" : "self";
}

/** Seuls ces rôles peuvent inviter un collaborateur et gérer les comptes. */
export function canInvite(role: Role | undefined): boolean {
  return role === "Direction" || role === "RH";
}

const ROUTE_MODULES: Array<[string, ModuleKey]> = [
  ["/rapports", "rapports"],
  ["/contributions", "contributions"],
  ["/exports", "exports"],
  ["/calendrier", "calendrier"],
  ["/employes", "employes"],
  ["/presences", "presences"],
  ["/imports", "imports"],
  ["/paie", "paie"],
  ["/conges", "conges"],
  ["/chantiers", "chantiers"],
  ["/pointeuse", "pointeuse"],
  ["/projets", "projets"],
  ["/taches", "taches"],
  ["/documents", "documents"],
  ["/notifications", "notifications"],
  ["/parametres", "parametres"],
  ["/audit", "audit"],
];

export function moduleForPath(pathname: string): ModuleKey | null {
  if (pathname === "/") return "dashboard";
  return ROUTE_MODULES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? null;
}
