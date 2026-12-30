import { beforeAll, describe, expect, it } from 'vitest';
import {
  addDays,
  answer,
  boxCounts,
  dueQueue,
  initialProgress,
  INTERVALS,
  isDate,
  isDue,
  localDate,
  nextDue,
  stats,
  type Progreso,
} from '../../src/core/review/leitner';

// The tests run in forked processes, where Node applies a new TZ at once. The
// first test proves that it did.
process.env.TZ = 'America/New_York';

/** A local moment: month is 1 to 12. */
const at = (year: number, month: number, day: number, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute);

const progress = (over: Partial<Progreso> = {}): Progreso => ({
  caja: 1,
  proximo: '2026-05-10',
  ultima: null,
  aciertos: 0,
  fallos: 0,
  aprendida: false,
  ...over,
});

const store = (repaso: Record<string, Progreso>) => ({
  entradas: Object.fromEntries(Object.keys(repaso).map((id) => [id, {}])),
  repaso,
});

beforeAll(() => {
  expect(new Date(2026, 2, 8, 12).getTimezoneOffset()).not.toBe(new Date(2026, 0, 8, 12).getTimezoneOffset());
});

describe('calendar days', () => {
  it('runs in a timezone with daylight saving time', () => {
    expect(at(2026, 1, 8).getTimezoneOffset()).toBe(300);
    expect(at(2026, 3, 8).getTimezoneOffset()).toBe(240);
  });

  it('takes the local date, not the UTC one', () => {
    const late = at(2026, 5, 10, 23, 59);
    expect(late.toISOString()).toBe('2026-05-11T03:59:00.000Z');
    expect(localDate(late)).toBe('2026-05-10');
  });

  it.each([
    ['2026-01-31', 1, '2026-02-01'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2028-02-29', 1, '2028-03-01'],
    ['2026-02-28', 1, '2026-03-01'],
    ['2028-02-21', 8, '2028-02-29'],
    ['2026-12-25', 16, '2027-01-10'],
    ['2026-03-07', 1, '2026-03-08'],
    ['2026-03-07', 2, '2026-03-09'],
    ['2026-10-31', 2, '2026-11-02'],
  ])('%s plus %i days is %s', (from, days, to) => {
    expect(addDays(from, days)).toBe(to);
  });

  it('knows a real date', () => {
    expect(isDate('2028-02-29')).toBe(true);
    for (const bad of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-1-1', 'x', '']) {
      expect(isDate(bad), bad).toBe(false);
    }
  });
});

describe('Leitner boxes', () => {
  it('has five intervals', () => {
    expect(INTERVALS).toEqual({ 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 });
  });

  it('starts a new word in box 1, due the same local day', () => {
    const now = at(2026, 5, 10, 23, 30);
    expect(initialProgress(now)).toEqual(progress());
    expect(isDue(initialProgress(now), now)).toBe(true);
  });

  it('goes from box 1 to 5 and then is learned', () => {
    let current = initialProgress(at(2026, 5, 10));
    const seen: [number, string, boolean][] = [];
    for (let n = 0; n < 6; n += 1) {
      const [year, month, day] = current.proximo.split('-').map(Number) as [number, number, number];
      current = answer(current, true, at(year, month, day));
      seen.push([current.caja, current.proximo, current.aprendida]);
    }
    expect(seen).toEqual([
      [2, '2026-05-12', false],
      [3, '2026-05-16', false],
      [4, '2026-05-24', false],
      [5, '2026-06-09', false],
      [5, '2026-06-25', true],
      [5, '2026-07-11', true],
    ]);
    expect(current).toMatchObject({ aciertos: 6, fallos: 0 });
  });

  it('sends a miss back to box 1 and clears learned', () => {
    const now = at(2026, 5, 10);
    expect(answer(progress({ caja: 4, aciertos: 3, aprendida: true }), false, now)).toEqual({
      caja: 1,
      proximo: '2026-05-11',
      ultima: now.toISOString(),
      aciertos: 3,
      fallos: 1,
      aprendida: false,
    });
  });

  it('does not change what it is given', () => {
    const before = progress();
    answer(before, true, at(2026, 5, 10));
    expect(before).toEqual(progress());
  });

  it('flips at local midnight, not at UTC midnight', () => {
    const missed = answer(progress(), false, at(2026, 5, 10, 23, 59));
    // 20:00 local is already the next day in UTC.
    expect(isDue(missed, at(2026, 5, 10, 20, 0))).toBe(false);
    expect(isDue(missed, at(2026, 5, 10, 23, 59))).toBe(false);
    expect(isDue(missed, at(2026, 5, 11, 0, 1))).toBe(true);
  });

  it.each([
    ['spring forward', [2026, 3, 7], '2026-03-08', '2026-03-09'],
    ['fall back', [2026, 10, 31], '2026-11-01', '2026-11-02'],
  ] as const)('counts whole calendar days across the %s', (_name, [year, month, day], one, two) => {
    // Late enough that 24 or 48 hours later would fall on another day.
    for (const hour of [0, 23]) {
      const now = at(year, month, day, hour, 30);
      expect(answer(progress(), false, now).proximo).toBe(one);
      expect(answer(progress(), true, now).proximo).toBe(two);
    }
  });

  it('is not due again the day it was reviewed', () => {
    const now = at(2026, 5, 10, 8);
    const once = answer(progress(), true, now);
    const twice = answer(once, false, at(2026, 5, 10, 9));
    expect(isDue(once, at(2026, 5, 10, 23, 59))).toBe(false);
    expect(isDue(twice, at(2026, 5, 10, 23, 59))).toBe(false);
  });
});

describe('the queue', () => {
  const data = store({
    newer: progress({ proximo: '2026-05-10' }),
    oldHigh: progress({ proximo: '2026-05-01', caja: 4 }),
    oldLow: progress({ proximo: '2026-05-01', caja: 2 }),
    later: progress({ proximo: '2026-05-20', caja: 3 }),
    done: progress({ proximo: '2026-06-01', caja: 5, aprendida: true }),
  });
  const now = at(2026, 5, 10);

  it('puts the oldest date first, then the lower box', () => {
    expect(dueQueue(data, now)).toEqual(['oldLow', 'oldHigh', 'newer']);
  });

  it('counts saved, pending today and learned', () => {
    expect(stats(data, now)).toEqual({ guardadas: 5, pendientesHoy: 3, aprendidas: 1 });
  });

  it('counts per box', () => {
    expect(boxCounts(data)).toEqual({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 });
  });

  it('gives the next date after today', () => {
    expect(nextDue(Object.values(data.repaso), now)).toBe('2026-05-20');
    expect(nextDue([], now)).toBeNull();
  });

  it('ignores progress without its word', () => {
    expect(dueQueue({ entradas: {}, repaso: { x: progress() } }, now)).toEqual([]);
  });
});
