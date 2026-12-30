// Selection to phrase. All prose is invented.
import { describe, expect, it } from 'vitest';
import { PHRASE_LIMIT, selectionToPhrase } from '../../src/core/phrase';

function book(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.replaceChildren(root);
  return root;
}

/** A range from inside the first text node holding `from` to the one holding `to`. */
function select(root: Element, from: string, to: string): Range {
  const texts: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  const first = texts.find((node) => node.data.includes(from))!;
  const last = texts.find((node) => node.data.includes(to))!;
  const range = document.createRange();
  range.setStart(first, first.data.indexOf(from));
  range.setEnd(last, last.data.indexOf(to) + to.length);
  return range;
}

const phraseOf = (root: Element, range: Range) => {
  const result = selectionToPhrase(root, range);
  if (!result || 'error' in result) throw new Error(JSON.stringify(result));
  return result;
};

describe('selectionToPhrase', () => {
  it('takes a phrase that crosses inline elements, without changing the book', () => {
    const root = book('<p>A keeper writes <em>slowly</em> and <span class="x">chec</span>ks it <strong>twice</strong>.</p>');
    const before = root.innerHTML;
    const found = phraseOf(root, select(root, 'writes', 'twice'));
    expect(found.exacto).toBe('writes slowly and checks it twice');
    expect(found.range.toString()).toBe('writes slowly and checks it twice');
    expect(found.oracion).toBe('A keeper writes slowly and checks it twice.');
    expect(found.offsetInSentence).toBe(9);
    expect(found.text.slice(found.start, found.end)).toBe(found.exacto);
    expect(root.innerHTML).toBe(before);
  });

  it('expands partial words at both ends and drops outer punctuation and space', () => {
    const root = book('<p>The sea wall ends here, then. Gates open.</p>');
    expect(phraseOf(root, select(root, 'ea wa', 'ea wa')).exacto).toBe('sea wall');
    expect(phraseOf(root, select(root, ' here, ', ' here, ')).exacto).toBe('here');
  });

  it('collapses the line breaks of the markup', () => {
    const root = book('<p>The sea\n      wall holds.</p>');
    expect(phraseOf(root, select(root, 'sea', 'wall')).exacto).toBe('sea wall');
  });

  it('accepts a whole paragraph selected up to the start of the next one', () => {
    const root = book('<p>Two boats.</p><p>Next one.</p>');
    const range = document.createRange();
    range.setStart(root.querySelector('p')!.firstChild!, 0);
    range.setEnd(root.querySelectorAll('p')[1]!, 0);
    expect(phraseOf(root, range).exacto).toBe('Two boats');
  });

  it('refuses ends in different blocks', () => {
    const root = book('<p>One boat.</p><p>Another boat.</p>');
    expect(selectionToPhrase(root, select(root, 'boat', 'Another'))).toEqual({ error: 'varios-bloques' });
  });

  it('refuses a selection that runs over a nested block', () => {
    const root = book('<ul><li>Before<ul><li>inner</li></ul>after</li></ul>');
    expect(selectionToPhrase(root, select(root, 'Before', 'after'))).toEqual({ error: 'varios-bloques' });
  });

  it('caps the length', () => {
    const root = book(`<p>${'tide '.repeat(100)}</p>`);
    const range = document.createRange();
    range.selectNodeContents(root.querySelector('p')!);
    expect(selectionToPhrase(root, range)).toEqual({ error: 'demasiado-larga' });
    range.setEnd(root.querySelector('p')!.firstChild!, PHRASE_LIMIT - 1);
    expect(phraseOf(root, range).exacto.length).toBeLessThanOrEqual(PHRASE_LIMIT);
  });

  it('is null for nothing selected, punctuation alone or a selection outside the book', () => {
    const root = book('<p>Boats — wait.</p>');
    const caret = document.createRange();
    caret.setStart(root.querySelector('p')!.firstChild!, 2);
    expect(selectionToPhrase(root, caret)).toBeNull();
    expect(selectionToPhrase(root, select(root, '—', '—'))).toBeNull();

    const outside = document.createElement('p');
    outside.textContent = 'Interface text';
    document.body.append(outside);
    expect(selectionToPhrase(root, select(document.body, 'wait', 'Interface'))).toBeNull();
    expect(selectionToPhrase(root, select(outside, 'Interface', 'text'))).toBeNull();
  });
});
