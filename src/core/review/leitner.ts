// Leitner scheduling over local calendar days. Pure: the moment is always given.
// Dates are 'YYYY-MM-DD', so comparing the strings compares the days. No math
// is done in milliseconds: a day with a clock change has 23 or 25 hours.

export type Caja = 1 | 2 | 3 | 4 | 5;
export const CAJAS: readonly Caja[] = [1, 2, 3, 4, 5];

/** Days until the next review, by the box a word lands in. */
export const INTERVALS: Readonly<Record<Caja, number>> = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 };

export interface Progreso {
  caja: Caja;
  /** Local date on which it becomes due. */
  proximo: string;
  /** ISO timestamp of the last answer. */
  ultima: string | null;
  aciertos: number;
  fallos: number;
  aprendida: boolean;
}

export interface Reviewable {
  entradas: Readonly<Record<string, unknown>>;
  repaso: Readonly<Record<string, Progreso>>;
}

export interface Stats {
  guardadas: number;
  pendientesHoy: number;
  aprendidas: number;
}

const format = (year: number, month: number, day: number) =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export const localDate = (now: Date): string => format(now.getFullYear(), now.getMonth() + 1, now.getDate());

/** Calendar arithmetic on year, month and day; UTC has no clock changes. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const moved = new Date(0);
  moved.setUTCFullYear(year, month - 1, day + days);
  return format(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

export const isDate = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;

/** A new word can be reviewed at once. */
export const initialProgress = (now: Date): Progreso => ({
  caja: 1,
  proximo: localDate(now),
  ultima: null,
  aciertos: 0,
  fallos: 0,
  aprendida: false,
});

export function answer(progress: Progreso, knew: boolean, now: Date): Progreso {
  const caja: Caja = !knew ? 1 : (Math.min(progress.caja + 1, 5) as Caja);
  return {
    caja,
    proximo: addDays(localDate(now), INTERVALS[caja]),
    ultima: now.toISOString(),
    aciertos: progress.aciertos + (knew ? 1 : 0),
    fallos: progress.fallos + (knew ? 0 : 1),
    // Learned: known once more while already in the last box.
    aprendida: knew && (progress.aprendida || progress.caja === 5),
  };
}

export const isDue = (progress: Progreso, now: Date): boolean => localDate(now) >= progress.proximo;

/** Oldest date first, then the lower box. */
const byUrgency = (a: Progreso, b: Progreso) => a.proximo.localeCompare(b.proximo) || a.caja - b.caja;

const known = (data: Reviewable) => Object.entries(data.repaso).filter(([id]) => Object.hasOwn(data.entradas, id));

export const dueQueue = (data: Reviewable, now: Date): string[] =>
  known(data)
    .filter(([, progress]) => isDue(progress, now))
    .sort(([a, first], [b, second]) => byUrgency(first, second) || a.localeCompare(b))
    .map(([id]) => id);

export const stats = (data: Reviewable, now: Date): Stats => ({
  guardadas: Object.keys(data.entradas).length,
  pendientesHoy: dueQueue(data, now).length,
  aprendidas: known(data).filter(([, progress]) => progress.aprendida).length,
});

export function boxCounts(data: Reviewable): Record<Caja, number> {
  const counts: Record<Caja, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const [, { caja }] of known(data)) counts[caja] += 1;
  return counts;
}

/** The first date after today on which something becomes due. */
export function nextDue(progress: readonly Progreso[], now: Date): string | null {
  const today = localDate(now);
  const later = progress.map((item) => item.proximo).filter((date) => date > today);
  return later.sort()[0] ?? null;
}
