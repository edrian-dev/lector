// A page left open across local midnight has to notice the new day: a coarse
// timer, plus a check when it is looked at again (timers sleep with the laptop).
import { localDate } from '../core/review/leitner';

const EVERY_MS = 30_000;

/** Calls `changed` when the local date is no longer the last one seen. */
export function watchDay(changed: () => void): () => void {
  let day = localDate(new Date());
  const check = () => {
    const now = localDate(new Date());
    if (now === day) return;
    day = now;
    changed();
  };
  const timer = setInterval(check, EVERY_MS);
  document.addEventListener('visibilitychange', check);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  };
}
