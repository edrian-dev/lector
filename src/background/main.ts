// Owns the glossary and the dictionary. Reads only files packaged with the
// extension: nothing is ever sent anywhere.
import glossaryEntries from '../../data/glosario.json';
import { createShardDictionary, type Attribution, type Shard } from '../core/dictionary';
import { createGlossary } from '../core/glossary';
import { resolve } from '../core/resolve';
import { isLookupRequest, type LookupResponse } from '../shared/messages';

const glossary = createGlossary(glossaryEntries);

/** A shard that was not packaged simply has no entries. */
async function loadShard(key: string): Promise<Shard | null> {
  let response: Response;
  try {
    response = await fetch(chrome.runtime.getURL(`dict/${key}.json`));
  } catch {
    return null;
  }
  return response.ok ? ((await response.json()) as Shard) : null;
}

const dictionary = createShardDictionary(loadShard);

let attribution: Promise<Attribution> | undefined;
function loadAttribution(): Promise<Attribution> {
  attribution ??= fetch(chrome.runtime.getURL('dict/ATTRIBUTION.json')).then(
    (response) => response.json() as Promise<Attribution>,
  );
  attribution.catch(() => (attribution = undefined));
  return attribution;
}

chrome.runtime.onMessage.addListener(
  (message: unknown, sender, sendResponse: (response: LookupResponse) => void) => {
    if (sender.id !== chrome.runtime.id || !isLookupRequest(message)) return false;
    Promise.all([resolve(message, { glossary, dictionary }), loadAttribution()]).then(
      ([result, atribucion]) => sendResponse({ ok: true, result, atribucion }),
      (error: unknown) => {
        console.error('[lector]', error);
        sendResponse({ ok: false, error: String(error) });
      },
    );
    // The answer comes later.
    return true;
  },
);
