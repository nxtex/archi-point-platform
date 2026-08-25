/**
 * Salutations contextuelles : varient selon l'heure et changent d'une visite
 * à l'autre pour donner un ton vivant au tableau de bord.
 */
const MORNING = ["Bonjour", "Belle matinée", "Bon démarrage", "Bienvenue"];
const MIDDAY = ["Bonjour", "Bon retour", "Belle journée", "Ravi de vous revoir"];
const AFTERNOON = ["Bon après-midi", "Bon retour", "Bonne fin de journée", "Content de vous revoir"];
const EVENING = ["Bonsoir", "Belle soirée", "Bonne soirée", "Bon retour"];
const NIGHT = ["Il est tard", "Bonne nuit", "Encore au travail ?", "Toujours debout"];

export interface Greeting {
  /** Salutation à afficher avant le prénom. */
  hello: string;
  /** Sous-titre court qui accompagne la salutation. */
  note: string;
}

function pick(list: string[], seed: number) {
  return list[seed % list.length] ?? list[0]!;
}

export function greetingFor(date = new Date(), seed = date.getMinutes() + date.getDate()): Greeting {
  const h = date.getHours();
  if (h < 6) return { hello: pick(NIGHT, seed), note: "La nuit est calme sur les chantiers." };
  if (h < 11) return { hello: pick(MORNING, seed), note: "Les pointages du matin arrivent." };
  if (h < 14) return { hello: pick(MIDDAY, seed), note: "Voici l'activité de la journée." };
  if (h < 18) return { hello: pick(AFTERNOON, seed), note: "Les équipes sont sur le terrain." };
  if (h < 23) return { hello: pick(EVENING, seed), note: "Bilan de la journée écoulée." };
  return { hello: pick(NIGHT, seed), note: "Pensez à souffler un peu." };
}
