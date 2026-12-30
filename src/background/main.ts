// Owns the glossary, the dictionary and the saved words. Reads only files
// packaged with the extension: nothing is ever sent anywhere.
import glossaryEntries from '../../data/glosario.json';
import { createShardDictionary, type Attribution, type Shard } from '../core/dictionary';
import { createGlossary } from '../core/glossary';
import { resolve } from '../core/resolve';
import { STORAGE_KEY } from '../core/store/types';
import { isLookupRequest, type LookupResponse } from '../shared/messages';
import { isStoreRequest } from '../shared/store-messages';
import { createStoreService } from './store';

const glossary = createGlossary(glossaryEntries);

const packaged = (file: string) => fetch(chrome.runtime.getURL(`dict/${file}`));

/** A shard that was not packaged simply has no entries. */
async function loadShard(key: string): Promise<Shard | null> {
  let response: Response;
  try {
    response = await packaged(`s_${key}.json`);
  } catch {
    return null;
  }
  return response.ok ? ((await response.json()) as Shard) : null;
}

/** Reads a packaged file once; a failed read is tried again next time. */
function once<T>(file: string): () => Promise<T> {
  let value: Promise<T> | undefined;
  return () => {
    if (!value) {
      value = packaged(file).then((response) => response.json() as Promise<T>);
      value.catch(() => (value = undefined));
    }
    return value;
  };
}

const loadIndex = once<{ split: string[] }>('INDEX.json');
const loadAttribution = once<Attribution[]>('ATTRIBUTION.json');

const dictionary = createShardDictionary(loadShard, {
  split: async () => (await loadIndex()).split,
});

const store = createStoreService({
  read: async () => (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY],
  write: (value) => chrome.storage.local.set({ [STORAGE_KEY]: value }),
  newId: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
});
// Lets the tests seed many words without going through the interface.
if (LECTOR_DEV) Object.assign(globalThis, { lectorStore: store });

chrome.runtime.onMessage.addListener(
  (message: unknown, sender, sendResponse: (response: unknown) => void) => {
    if (sender.id !== chrome.runtime.id) return false;
    if (isStoreRequest(message)) {
      void store.handle(message).then(sendResponse);
      return true;
    }
    if ((message as { type?: unknown } | null)?.type === 'options:open') {
      void chrome.runtime.openOptionsPage();
      return false;
    }
    if (!isLookupRequest(message)) return false;
    const respond: (response: LookupResponse) => void = sendResponse;
    Promise.all([resolve(message, { glossary, dictionary }), loadAttribution()]).then(
      ([result, atribuciones]) => respond({ ok: true, result, atribuciones }),
      (error: unknown) => {
        console.error('[lector]', error);
        respond({ ok: false, error: String(error) });
      },
    );
    // The answer comes later.
    return true;
  },
);
