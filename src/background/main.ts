// Owns the glossary and the dictionary. Reads only files packaged with the
// extension: nothing is ever sent anywhere.
import glossaryEntries from '../../data/glosario.json';
import { createShardDictionary, type Attribution, type Shard } from '../core/dictionary';
import { createGlossary } from '../core/glossary';
import { resolve } from '../core/resolve';
import { isLookupRequest, type LookupResponse } from '../shared/messages';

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

chrome.runtime.onMessage.addListener(
  (message: unknown, sender, sendResponse: (response: LookupResponse) => void) => {
    if (sender.id !== chrome.runtime.id || !isLookupRequest(message)) return false;
    Promise.all([resolve(message, { glossary, dictionary }), loadAttribution()]).then(
      ([result, atribuciones]) => sendResponse({ ok: true, result, atribuciones }),
      (error: unknown) => {
        console.error('[lector]', error);
        sendResponse({ ok: false, error: String(error) });
      },
    );
    // The answer comes later.
    return true;
  },
);
