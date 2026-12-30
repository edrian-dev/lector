import { beforeEach, describe, expect, it } from 'vitest';
import { lookupAt } from '../../src/core/lookup';

let root: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = '<p id="ui">Interface words</p><div id="book-content"></div>';
  root = document.getElementById('book-content')!;
});

function textNodes(node: Node): Text[] {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  return nodes;
}

/** Looks up with the caret `delta` characters into the first node containing `needle`. */
function lookup(needle: string, delta = 1) {
  const node = textNodes(root).find((candidate) => candidate.data.includes(needle))!;
  return lookupAt(root, node, node.data.indexOf(needle) + delta);
}

function snapshot() {
  return { html: root.outerHTML, lengths: textNodes(root).map((node) => node.length) };
}

describe('MANDATORY: "The arch" | "itect" | " decides" resolves to "architect"', () => {
  const variants: Record<string, () => void> = {
    'inline emphasis': () => {
      root.innerHTML = '<p>The arch<em>itect</em> decides</p>';
    },
    'three nodes with a wrapping span, as a native highlight leaves them': () => {
      const paragraph = document.createElement('p');
      const span = document.createElement('span');
      span.append('itect');
      paragraph.append('The arch', span, ' decides');
      root.append(paragraph);
    },
    'three sibling text nodes': () => {
      const paragraph = document.createElement('p');
      paragraph.append('The arch', 'itect', ' decides');
      root.append(paragraph);
    },
  };

  it.each(Object.keys(variants))('%s', (name) => {
    variants[name]!();
    const nodes = textNodes(root);
    expect(nodes.map((node) => node.data)).toEqual(['The arch', 'itect', ' decides']);
    const before = snapshot();

    const result = lookupAt(root, nodes[1]!, 1)!;

    expect(result.palabra).toBe('architect');
    expect(result.oracion).toBe('The architect decides');
    expect(result.range.startContainer).toBe(nodes[0]);
    expect(result.range.startOffset).toBe(4);
    expect(result.range.endContainer).toBe(nodes[1]);
    expect(result.range.endOffset).toBe(5);
    expect(result.range.toString()).toBe('architect');
    expect(snapshot()).toEqual(before);
  });
});

describe('lookupAt', () => {
  it('finds a word inside em and strong', () => {
    root.innerHTML = '<p>Write <em>slowly</em> and check <strong>twice</strong>.</p>';
    expect(lookup('slowly')?.palabra).toBe('slowly');
    expect(lookup('twice')?.palabra).toBe('twice');
  });

  it.each([
    ["They do<em>n't</em> argue", "don't", 'do'],
    ["They don'<em>t</em> argue", "don't", 'don'],
    ['They don<em>\u2019t</em> argue', 'don\u2019t', 'don'],
    ["They don't argue", "don't", 'don'],
    ['A trade<em>-off</em> here', 'trade-off', 'trade'],
    ['A trade-<em>off</em> here', 'trade-off', 'off'],
    ['A trade<em>-</em>off here', 'trade-off', 'off'],
    ['A trade-off here', 'trade-off', 'trade'],
  ])('keeps %j as one word', (markup, word, needle) => {
    root.innerHTML = `<p>${markup}</p>`;
    const result = lookup(needle)!;
    expect(result.palabra).toBe(word);
    expect(result.range.toString()).toBe(word);
  });

  it('accepts a caret at the end of a word', () => {
    root.innerHTML = '<p>High water</p>';
    expect(lookup('High', 4)?.palabra).toBe('High');
  });

  it('returns null on whitespace or punctuation', () => {
    root.innerHTML = '<p>High  , water</p>';
    expect(lookup('High', 5)).toBeNull();
    expect(lookup(',', 1)).toBeNull();
  });

  it('does not leak or fuse the text of a nested list', () => {
    root.innerHTML = '<ul><li>Spare<ul><li>flask</li></ul>Lantern</li></ul>';
    expect(lookup('Spare')?.palabra).toBe('Spare');
    expect(lookup('Lantern')?.palabra).toBe('Lantern');
    expect(lookup('flask')).toMatchObject({ palabra: 'flask', oracion: 'flask' });
    expect(lookup('Spare')?.oracion).not.toContain('flask');
  });

  it('treats br as a word separator', () => {
    root.innerHTML = '<p>foo<br>bar</p>';
    expect(lookup('foo')?.palabra).toBe('foo');
    expect(lookup('bar')?.palabra).toBe('bar');
  });

  it('works in table cells and headings', () => {
    root.innerHTML = '<h2>Reading Columns</h2><table><tbody><tr><td>Narrow tide</td></tr></tbody></table>';
    expect(lookup('Columns')).toMatchObject({ palabra: 'Columns', oracion: 'Reading Columns' });
    expect(lookup('Narrow')).toMatchObject({ palabra: 'Narrow', oracion: 'Narrow tide' });
  });

  it('picks the sentence that crosses inline elements', () => {
    root.innerHTML =
      '<p>One bell rang. A <em>careful</em> keeper <strong>checks</strong>\n the gate. Nobody left.</p>';
    expect(lookup('keeper')?.oracion).toBe('A careful keeper checks the gate.');
  });

  it('reports where the word sits in the collapsed sentence', () => {
    root.innerHTML = '<p>One rang. A  <em>careful</em>\n   keeper checks.</p>';
    const result = lookup('keeper')!;
    expect(result.offsetInSentence).toBe(result.oracion.indexOf('keeper'));
  });

  it('returns null outside the root', () => {
    const outside = document.getElementById('ui')!.firstChild!;
    expect(lookupAt(root, outside, 1)).toBeNull();
  });

  it('returns null for text that has no block', () => {
    root.innerHTML = '<div>loose words</div>';
    expect(lookup('loose')).toBeNull();
  });

  it('returns null for element nodes', () => {
    root.innerHTML = '<p>words</p>';
    expect(lookupAt(root, root.firstElementChild!, 0)).toBeNull();
  });

  it('leaves the DOM identical after several lookups', () => {
    root.innerHTML = '<p>The arch<em>itect</em> decides<br>alone.</p><ul><li>a<ul><li>b</li></ul></li></ul>';
    const before = snapshot();
    for (const node of textNodes(root)) {
      for (let offset = 0; offset <= node.length; offset += 1) lookupAt(root, node, offset);
    }
    expect(snapshot()).toEqual(before);
  });
});
