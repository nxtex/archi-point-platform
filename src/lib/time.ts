/**
 * Les heures de pointage sont enregistrées sous la forme « HH:MM » (heure locale du pointage),
 * alors que d'anciennes données ou des imports peuvent contenir une date ISO complète.
 * Date.parse("09:12") renvoie NaN : on lit donc les deux formats.
 */
const CLOCK_PATTERN = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;

type ParsedTime = { kind: "clock" | "iso"; minutes: number };

function parseTime(value: string | null | undefined): ParsedTime | null {
  if (!value) return null;
  const clock = CLOCK_PATTERN.exec(value.trim());
  if (clock) {
    const hours = Number(clock[1]);
    const minutes = Number(clock[2]);
    if (hours > 23 || minutes > 59) return null;
    return { kind: "clock", minutes: hours * 60 + minutes };
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? { kind: "iso", minutes: timestamp / 60000 } : null;
}

/** Heures travaillées entre deux pointages (0 si l'un manque, est illisible ou si la sortie précède l'entrée). */
export function workedHours(checkIn: string | null | undefined, checkOut: string | null | undefined): number {
  const start = parseTime(checkIn);
  const end = parseTime(checkOut);
  if (!start || !end || start.kind !== end.kind || end.minutes < start.minutes) return 0;
  return (end.minutes - start.minutes) / 60;
}
