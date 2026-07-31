import type { Project, Site } from "./types";

/**
 * Couche d'édition locale : les créations et modifications sont conservées
 * dans le navigateur et fusionnées au jeu de données de démonstration.
 * Remplacer `read`/`write` par des appels backend suffira.
 */
const KEY = "archipoint.overrides.v1";

export interface Overrides {
  projects: Project[];
  sites: Site[];
}

const EMPTY: Overrides = { projects: [], sites: [] };

export function getOverrides(): Overrides {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<Overrides>;
    return { projects: parsed.projects ?? [], sites: parsed.sites ?? [] };
  } catch {
    return EMPTY;
  }
}

function write(next: Overrides) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* stockage indisponible */
  }
}

/** Les entrées modifiées remplacent la base ; les nouvelles passent en tête. */
export function overlay<T extends { id: string }>(base: T[], extra: T[]): T[] {
  const byId = new Map(extra.map((e) => [e.id, e]));
  const merged = base.map((b) => byId.get(b.id) ?? b);
  const added = extra.filter((e) => !base.some((b) => b.id === e.id));
  return [...added, ...merged];
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
}

export function saveProject(project: Project) {
  const current = getOverrides();
  write({ ...current, projects: upsert(current.projects, project) });
}

export function saveSite(site: Site) {
  const current = getOverrides();
  write({ ...current, sites: upsert(current.sites, site) });
}

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}`;
}