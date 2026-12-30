// Owns the glossary, the dictionary and the saved words. Reads only files
// packaged with the extension: nothing is ever sent anywhere.
import glossaryEntries from '../../data/glosario.json';
import { analyzePhrase, searchTerm } from '../core/analyze';
import { createShardDictionary, type Attribution, type Shard } from '../core/dictionary';
import { createGlossary, mergeGlossary, type Glossary } from '../core/glossary';
import { resolve, type Sources } from '../core/resolve';
import { migrate } from '../core/store/migrate';
import { STORAGE_KEY } from '../core/store/types';
import { isLookupRequest, isPhraseRequest, isSearchRequest } from '../shared/messages';
import { isStoreRequest, STORE_CHANGED } from '../shared/store-messages';
import { createStoreService } from './store';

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

const read = async () => (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY];

// The packaged glossary with the user's over it, rebuilt after any change.
let merged: Promise<Glossary> | undefined;
const forget = () => (merged = undefined);

function glossary(): Promise<Glossary> {
  merged ??= read()
    .then((raw) => createGlossary(mergeGlossary(glossaryEntries, migrate(raw).glosarioUsuario)))
    .catch((error: unknown) => {
      // Lookups keep working on data this version cannot read.
      console.error('[lector]', error);
      forget();
      return createGlossary(glossaryEntries);
    });
  return merged;
}

// Only the extension's own pages may read the storage, never a content script.
const restricted = chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
restricted.catch((error: unknown) => console.error('[lector]', error));

/** Content scripts cannot listen to the storage, so they are told. */
async function tellTabs(): Promise<void> {
  // Ids need no permission; a tab without our script just does not answer.
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs.map(({ id }) => id !== undefined && chrome.tabs.sendMessage(id, { type: STORE_CHANGED }).catch(() => {})),
  );
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[STORAGE_KEY]) return;
  forget();
  void tellTabs();
});

const store = createStoreService({
  read,
  write: async (value) => {
    await chrome.storage.local.set({ [STORAGE_KEY]: value });
    forget();
  },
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
    if ((message as { type?: unknown } | null)?.type === 'page:vocabulary') {
      // Opening a tab of our own page needs no permission.
      void chrome.tabs.create({ url: chrome.runtime.getURL('vocabulario.html') });
      return false;
    }
    let task: (sources: Sources) => Promise<object>;
    if (isLookupRequest(message)) task = (sources) => resolve(message, sources);
    else if (isPhraseRequest(message)) task = (sources) => analyzePhrase(message.frase, sources);
    else if (isSearchRequest(message)) task = (sources) => searchTerm(message.texto, sources);
    else return false;

    Promise.all([glossary().then((terms) => task({ glossary: terms, dictionary })), loadAttribution()]).then(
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
