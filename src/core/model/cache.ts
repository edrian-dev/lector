// Remembers what was answered, under a hash: no text of the book is stored.
// It is not keyed by model on purpose, so changing model asks nothing again.
import type { ChooserInput } from './chooser';

export const CACHE_KEY = 'lector:cache-modelo';
export const CACHE_LIMIT = 2000;

/** Hash and chosen position, -1 for none. A list, oldest first: the storage keeps no key order. */
export type CacheEntry = [string, number];

export async function cacheKey({ palabra, oracion, candidatos }: Pick<ChooserInput, 'palabra' | 'oracion' | 'candidatos'>) {
  const bytes = new TextEncoder().encode(JSON.stringify([palabra, oracion, candidatos]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export interface CacheBackend {
  read(): Promise<unknown>;
  write(entries: CacheEntry[]): Promise<void>;
  limit?: number;
}

export interface ChoiceCache {
  /**
   * The stored answer, or else the computed one. `onPending` is called only when
   * there is something to wait for. A failed computation is not remembered.
   */
  resolve(key: string, compute: () => Promise<number>, onPending?: () => void): Promise<number>;
  size(): Promise<number>;
  clear(): Promise<void>;
}

export function createChoiceCache({ read, write, limit = CACHE_LIMIT }: CacheBackend): ChoiceCache {
  const inFlight = new Map<string, Promise<number>>();
  // Writes run one at a time, so that none is lost.
  let queue: Promise<unknown> = Promise.resolve();
  let cleared = 0;

  const entries = async (): Promise<CacheEntry[]> => {
    const value = await read();
    return Array.isArray(value) ? (value as CacheEntry[]) : [];
  };

  function enqueue(task: () => Promise<void>): Promise<void> {
    const done = queue.then(task);
    queue = done.catch(() => {});
    return done;
  }

  async function miss(key: string, compute: () => Promise<number>): Promise<number> {
    const generation = cleared;
    const value = await compute();
    // Emptied meanwhile: the answer is used, but not kept.
    await enqueue(async () => {
      if (generation !== cleared) return;
      const kept = (await entries()).filter(([other]) => other !== key);
      await write([...kept, [key, value] as CacheEntry].slice(-limit));
    }).catch(() => {});
    return value;
  }

  return {
    async resolve(key, compute, onPending) {
      await queue;
      const found = (await entries()).find(([other]) => other === key);
      if (found) return found[1];
      let pending = inFlight.get(key);
      if (!pending) {
        pending = miss(key, compute).finally(() => inFlight.delete(key));
        inFlight.set(key, pending);
      }
      onPending?.();
      return pending;
    },
    size: async () => (await entries()).length,
    clear() {
      cleared += 1;
      return enqueue(() => write([]));
    },
  };
}
