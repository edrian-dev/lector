// Remembers what was answered, under a hash: no text of the book is stored.
// It is not keyed by model on purpose, so changing model asks nothing again.
import type { ChooserInput } from './chooser';

export const CACHE_KEY = 'lector:cache-modelo';
export const CACHE_LIMIT = 2000;

/**
 * A chosen position (-1 for none), or a translation the model wrote ('' for
 * none). The two never share a key.
 */
export type CacheValue = number | string;

/** Hash and answer. A list, oldest first: the storage keeps no key order. */
export type CacheEntry = [string, CacheValue];

async function hash(parts: unknown[]): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(parts));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const cacheKey = ({ palabra, oracion, candidatos }: Pick<ChooserInput, 'palabra' | 'oracion' | 'candidatos'>) =>
  hash([palabra, oracion, candidatos]);

/** The tag comes first, and the third part is a text where a choice has a list. */
export const translationKey = ({ palabra, oracion }: Pick<ChooserInput, 'palabra' | 'oracion'>) =>
  hash(['traduccion', palabra, oracion]);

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
  resolve<T extends CacheValue>(key: string, compute: () => Promise<T>, onPending?: () => void): Promise<T>;
  size(): Promise<number>;
  clear(): Promise<void>;
}

export function createChoiceCache({ read, write, limit = CACHE_LIMIT }: CacheBackend): ChoiceCache {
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
    async resolve<T extends CacheValue>(key: string, compute: () => Promise<T>, onPending?: () => void) {
      await queue;
      // A key names one kind of question, so the answer is of the kind asked.
      const found = (await entries()).find(([other]) => other === key);
      if (found) return found[1] as T;
      let pending = inFlight.get(key);
      if (!pending) {
        pending = miss(key, compute).finally(() => inFlight.delete(key));
        inFlight.set(key, pending);
      }
      onPending?.();
      return pending as Promise<T>;
    },
    size: async () => (await entries()).length,
    clear() {
      cleared += 1;
      return enqueue(() => write([]));
    },
  };
}
