// Opens the three kinds of tooltip and connects them to the worker.
import { contextAt, snapshot } from '../core/anchor';
import { normalizeHeadword } from '../core/dictionary';
import type { Lookup } from '../core/lookup';
import { PHRASE_LIMIT, type PhraseResult } from '../core/phrase';
import { termSpan } from '../core/store/span';
import { LIMITS } from '../core/store/types';
import type { SaveInput } from '../core/store/reducers';
import type { LookupRequest, LookupResponse, PhraseRequest, PhraseResponse, SearchRequest } from '../shared/messages';
import { send, type OpenVocabularyRequest } from '../shared/store-messages';
import { showToast } from '../ui/card';
import { phraseContent } from '../ui/phrase';
import { el, resultContent, sentenceParagraph, type EditTerm } from '../ui/render';
import type { Choice, SavePort } from '../ui/saved';
import { openTooltip, type Tooltip } from '../ui/tooltip';
import { BOOK_CONTENT_ID, type Marks } from './marks';
import { askSense } from './sense';

const MANY_BLOCKS =
  'Lector no admite frases que abarquen varios párrafos. Selecciona dentro de uno solo.';
const TOO_LONG = `La selección supera los ${PHRASE_LIMIT} caracteres. Selecciona una frase más corta.`;

/** An extension that was reloaded or removed leaves its scripts orphaned. */
async function ask<R extends LookupResponse | PhraseResponse>(
  request: LookupRequest | PhraseRequest | SearchRequest,
): Promise<Extract<R, { ok: true }>> {
  let response: R | undefined;
  try {
    response = (await chrome.runtime.sendMessage(request)) as R;
  } catch {
    response = undefined;
  }
  if (response?.ok) return response as Extract<R, { ok: true }>;
  throw new Error(
    chrome.runtime?.id
      ? 'No se pudo completar la consulta. Inténtalo de nuevo.'
      : 'Recarga la página para seguir usando Lector.',
  );
}

/** Names the chapter and the book; read together with the path. */
const pageTitle = () => document.title.slice(0, LIMITS.titulo);

export function createOpener(marks: Marks, hideCard: () => void) {
  let tooltip: Tooltip | undefined;
  marks.onRepaint(() => tooltip?.refresh());

  /** What every tooltip can do with saved words. */
  function port(range: Range | null, build: (choice: Choice) => SaveInput): SavePort {
    const saved = new Set<string>();
    return {
      items: () => marks.savedAt(range, saved),
      async save(choice) {
        const { aparicionId } = await send({ type: 'store:save', input: build(choice) });
        saved.add(aparicionId);
        await marks.refresh();
      },
      async edit(entradaId, significado, nota) {
        await send({ type: 'store:edit', entradaId, significado, nota });
        await marks.refresh();
      },
      async remove(aparicionId) {
        await send({ type: 'store:delete-aparicion', aparicionId });
        await marks.refresh();
      },
      openWords() {
        const request: OpenVocabularyRequest = { type: 'page:vocabulary' };
        void chrome.runtime?.sendMessage(request);
      },
      openSearch() {
        const root = document.getElementById(BOOK_CONTENT_ID);
        if (root) search(root);
      },
    };
  }

  function word(found: Lookup, root: Element): void {
    const { palabra, oracion, offsetInSentence, range } = found;
    hideCard();
    // The context is copied now, as text: the paragraph may be rewritten
    // before the user decides to save.
    const pathname = location.pathname;
    const titulo = pageTitle();
    const place = snapshot(root, range);
    const build = (choice: Choice): SaveInput => {
      if (!place) throw new Error('No block around the word');
      const span =
        choice.origen === 'manual'
          ? { start: offsetInSentence, end: offsetInSentence + palabra.length }
          : termSpan(oracion, offsetInSentence, choice.termino);
      const context = contextAt(
        place.text,
        place.start + span.start - offsetInSentence,
        place.start + span.end - offsetInSentence,
      );
      return { ...choice, ...context, pathname, titulo };
    };
    tooltip = openTooltip({
      kind: 'palabra',
      term: palabra,
      label: `Significado de «${palabra}»`,
      bookContent: root,
      range,
      port: port(range, build),
      intro: [sentenceParagraph(oracion, palabra, offsetInSentence)],
      async load(_term, edit) {
        const { result, atribuciones } = await ask<LookupResponse>({
          type: 'lookup',
          palabra,
          oracion,
          offsetInSentence,
        });
        return resultContent(result, atribuciones, edit);
      },
      model: {
        ask: (onPending) => askSense({ palabra, oracion, offsetInSentence }, onPending),
        sentence: { oracion, offset: offsetInSentence },
      },
    });
  }

  function search(root: Element): void {
    hideCard();
    const pathname = location.pathname;
    const titulo = pageTitle();
    let typed = '';
    // A word read in an image: no context, and never marked.
    const images = port(null, (choice) => ({
      ...choice,
      exacto: typed,
      prefijo: '',
      sufijo: '',
      pathname,
      titulo,
      tipo: 'imagen',
    }));
    tooltip = openTooltip({
      kind: 'busqueda',
      term: '',
      label: 'Buscar palabra o expresión',
      bookContent: root,
      range: null,
      // Only what was saved for the term on screen.
      port: { ...images, items: () => images.items().filter((item) => item.aparicion.exacto === typed) },
      intro: [],
      async load(term: string, edit: EditTerm) {
        typed = term;
        const { result, atribuciones } = await ask<LookupResponse>({ type: 'lookup-search', texto: term });
        return resultContent(result, atribuciones, edit);
      },
    });
  }

  /** A selection that cannot be looked up: only the reason. */
  function refuse(message: string, root: Element, selection: Range): void {
    tooltip = openTooltip({
      kind: 'frase',
      term: 'Selección no admitida',
      label: 'Selección no admitida',
      bookContent: root,
      range: selection,
      port: null,
      intro: [el('p', { class: 'problem', role: 'alert' }, message)],
      load: null,
    });
  }

  function phrase(found: PhraseResult, selection: Range, root: Element): void {
    hideCard();
    if ('error' in found) return refuse(found.error === 'varios-bloques' ? MANY_BLOCKS : TOO_LONG, root, selection);
    const { exacto, text, start, end, range } = found;
    const pathname = location.pathname;
    const titulo = pageTitle();
    const context = contextAt(text, start, end);
    tooltip = openTooltip({
      kind: 'frase',
      term: exacto,
      label: `Frase «${exacto}»`,
      bookContent: root,
      range,
      selection,
      port: port(range, (choice) => ({
        ...choice,
        termino: normalizeHeadword(exacto),
        ...context,
        pathname,
        titulo,
      })),
      intro: [
        sentenceParagraph(found.oracion, exacto, found.offsetInSentence),
        el('p', { class: 'note untranslated' }, 'Lector no traduce frases automáticamente: escribe tu significado.'),
      ],
      async load(_term, edit) {
        const { result, atribuciones } = await ask<PhraseResponse>({ type: 'lookup-phrase', frase: exacto });
        return phraseContent(result, atribuciones, edit);
      },
    });
  }

  return {
    word,
    search,
    phrase,
    /** The open phrase tooltip, if any. */
    openPhrase: () => (tooltip?.isOpen() && tooltip.kind === 'frase' ? tooltip : null),
    async toggleMarks(root: Element): Promise<void> {
      const visible = !marks.visible();
      try {
        await send({ type: 'store:set-visible', visible });
        await marks.refresh();
        showToast(visible ? 'Marcas visibles' : 'Marcas ocultas', root);
      } catch {
        showToast('Recarga la página para seguir usando Lector.', root);
      }
    },
  };
}
