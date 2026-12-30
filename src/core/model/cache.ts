// Remembers what was answered, under a hash: no text of the book is stored.
// It is not keyed by model on purpose, so changing model asks nothing again.
import type { Tarjeta } from './card';
import type { CardInput } from './port';

export const CACHE_KEY = 'lector:cache-modelo';
// A card is about a kilobyte.
export const CACHE_LIMIT = 1000;

/** A cleaned card, or null when the model did not know the word. */
export type CacheValue = Tarjeta | null;

/** Hash and answer. A list, oldest first: the storage keeps no key order. */
export type CacheEntry = [string, CacheValue];

/** The tag keeps these apart from what earlier versions stored. */
export async function cardKey({ palabra, oracion }: Pick<CardInput, 'palabra' | 'oracion'>): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(['tarjeta', palabra, oracion]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export interface CacheBackend {
  read(): Promise<unknown>;
  write(entries: CacheEntry[]): Promise<void>;
  limit?: number;
}

export interface CardCache {
  /**
   * The stored answer, or else the computed one. `onPending` is called only when
   * there is something to wait for. A failed computation is not remembered.
   */
  resolve(key: string, compute: () => Promise<CacheValue>, onPending?: () => void): Promise<CacheValue>;
  size(): Promise<number>;
  clear(): Promise<void>;
}

export function createCardCache({ read, write, limit = CACHE_LIMIT }: CacheBackend): CardCache {
  const inFlight = new Map<string, Promise<CacheValue>>();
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

  async function miss(key: string, compute: () => Promise<CacheValue>): Promise<CacheValue> {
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
