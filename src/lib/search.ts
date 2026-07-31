/** Normalise (accents, casse, ponctuation) pour une recherche tolérante. */
export function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Recherche multi-mots : chaque terme saisi doit apparaître dans l'un des
 * champs. « casbah 205 » trouve donc le projet 205 de la Casbah.
 */
export function matches(query: string, ...fields: Array<string | number | undefined | null>) {
  const terms = normalize(query).split(" ").filter(Boolean);
  if (!terms.length) return true;
  const hay = normalize(fields.filter((f) => f != null).join(" "));
  return terms.every((t) => hay.includes(t));
}