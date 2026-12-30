import { describe, expect, it } from 'vitest';
import { anchorAll, contextOf, CONTEXT_LENGTH } from '../../src/core/anchor';
import { buildTextMap } from '../../src/core/text-map';
import { aparicion } from './store-fixtures';

function render(html: string): Element {
  document.body.innerHTML = `<div id="root">${html}</div>`;
  return document.getElementById('root')!;
}

/** Saves the nth occurrence of `needle` in the block, as the content script does. */
function capture(root: Element, selector: string, needle: string, nth = 0) {
  const block = root.querySelectorAll(selector)[0]!;
  const map = buildTextMap(block);
  let at = -1;
  for (let n = 0; n <= nth; n += 1) at = map.text.indexOf(needle, at + 1);
  return contextOf(root, map.rangeFor(at, at + needle.length)!)!;
}

const locate = (root: Element, context: ReturnType<typeof capture>) =>
  anchorAll(root, [aparicion(context)])!.get('a1')!;

/** Text before the range inside its block. */
function before(root: Element, range: Range): string {
  const head = document.createRange();
  head.setStart(range.startContainer.parentElement!.closest('p, li, h1')!, 0);
  head.setEnd(range.startContainer, range.startOffset);
  return head.toString();
}

const FERRY =
  '<p>A ferry waits at the north quay. Every ferry carries salt, but no ferry carries the post. ' +
  'When the last ferry leaves, the keeper counts each ferry twice.</p>';

describe('contextOf', () => {
  it('keeps at most 32 characters on each side of a long paragraph', () => {
    const text = `${'lorem '.repeat(166)}target ${'ipsum '.repeat(166)}`;
    const root = render(`<p>${text}</p>`);
    expect(text.length).toBeGreaterThan(1990);
    const context = capture(root, 'p', 'target');
    expect(context.exacto).toBe('target');
    expect(context.prefijo).toHaveLength(CONTEXT_LENGTH);
    expect(context.sufijo).toHaveLength(CONTEXT_LENGTH);
    expect(JSON.stringify(context).length).toBeLessThan(2 * CONTEXT_LENGTH + 'target'.length + 60);
  });

  it('is cut at the block boundary, ignoring indentation', () => {
    const root = render('<p>\n   First words here\n  </p><p>Other paragraph.</p>');
    expect(capture(root, 'p', 'First')).toEqual({ exacto: 'First', prefijo: '', sufijo: ' words here' });
    expect(capture(root, 'p', 'here')).toEqual({ exacto: 'here', prefijo: 'First words ', sufijo: '' });
  });

  it('collapses whitespace runs and never splits a surrogate pair', () => {
    const root = render(`<p>\u{1F30A}${'x'.repeat(30)} one\n   two ${'y'.repeat(30)}\u{1F30A}</p>`);
    const context = capture(root, 'p', 'one\n   two');
    expect(context.exacto).toBe('one two');
    expect(context.prefijo).toBe(`${'x'.repeat(30)} `);
    expect(context.sufijo).toBe(` ${'y'.repeat(30)}`);
  });

  it('returns null outside any block', () => {
    const root = render('<div>loose text</div>');
    const range = document.createRange();
    range.selectNodeContents(root.firstElementChild!.firstChild!);
    expect(contextOf(root, range)).toBeNull();
  });
});

describe('anchorAll', () => {
  it('marks only the saved one of a word repeated five times', () => {
    const root = render(FERRY);
    for (let nth = 0; nth < 5; nth += 1) {
      const found = locate(root, capture(root, 'p', 'ferry', nth));
      expect(found.estado).toBe('localizada');
      const range = found.estado === 'localizada' ? found.range : null!;
      expect(range.toString()).toBe('ferry');
      expect(before(root, range).split('ferry')).toHaveLength(nth + 1);
    }
  });

  it('refuses to choose between identical contexts', () => {
    const line = '<p>The blue buoy marks the shallow end of the channel.</p>';
    const root = render(line + line);
    expect(locate(root, capture(root, 'p', 'buoy')).estado).toBe('ambigua');
  });

  it('refuses overlapping occurrences too', () => {
    const root = render('<p>na na na</p>');
    expect(locate(root, { exacto: 'na na', prefijo: '', sufijo: '' }).estado).toBe('ambigua');
  });

  it('finds nothing once the text changed', () => {
    const root = render(FERRY);
    const context = capture(root, 'p', 'ferry', 1);
    root.querySelector('p')!.textContent = 'Every barge carries salt.';
    expect(locate(root, context).estado).toBe('no-localizada');
  });

  it('survives a span wrapped around part of the word, and unwrapped again', () => {
    const root = render(FERRY);
    const context = capture(root, 'p', 'ferry', 2);
    const node = root.querySelector('p')!.firstChild as Text;
    const start = node.data.indexOf('no ferry') + 5;
    const middle = node.splitText(start);
    middle.splitText(8);
    const span = document.createElement('span');
    middle.replaceWith(span);
    span.append(middle);

    for (const step of ['wrapped', 'unwrapped']) {
      const found = locate(root, context);
      expect(found.estado, step).toBe('localizada');
      if (found.estado === 'localizada') expect(found.range.toString(), step).toBe('ferry');
      if (step === 'wrapped') span.replaceWith(...span.childNodes);
    }
  });

  it('matches across em and strong boundaries and different whitespace', () => {
    const root = render('<p>The arch<em>itect</em>  decides\n<strong>slowly</strong>.</p>');
    const found = locate(root, { exacto: 'architect', prefijo: 'The ', sufijo: ' decides slowly.' });
    expect(found.estado === 'localizada' && found.range.toString()).toBe('architect');
  });

  it('works at the very start and end of a block', () => {
    const root = render('<h1>Lanterns</h1><p>Lanterns burn all night long</p>');
    for (const needle of ['Lanterns burn', 'night long']) {
      const context = capture(root, 'p', needle);
      expect(locate(root, context).estado).toBe('localizada');
    }
  });

  it('never matches across two blocks', () => {
    const root = render('<p>high</p><p>water</p>');
    expect(locate(root, { exacto: 'high water', prefijo: '', sufijo: '' }).estado).toBe('no-localizada');
  });

  it('counts the text of a nested block once', () => {
    const root = render('<ul><li>Outer<ul><li>the inner lamp</li></ul></li></ul>');
    expect(locate(root, { exacto: 'lamp', prefijo: 'the inner ', sufijo: '' }).estado).toBe('localizada');
  });

  it('answers null for a chapter that has no text yet', () => {
    expect(anchorAll(render('<p> </p><div>Loading</div>'), [aparicion()])).toBeNull();
  });

  it('does not mutate the DOM', () => {
    const root = render(FERRY);
    const html = root.innerHTML;
    const nodes = root.querySelector('p')!.childNodes.length;
    locate(root, capture(root, 'p', 'ferry'));
    expect([root.innerHTML, root.querySelector('p')!.childNodes.length]).toEqual([html, nodes]);
  });

  it('anchors 300 appearances in a 200k character chapter', () => {
    const paragraphs = Array.from({ length: 500 }, (_, p) =>
      Array.from({ length: 6 }, (_, s) => `Station ${p}-${s} reports a <em>steady</em> swell and a northern breeze tonight.`).join(' '),
    );
    const root = render(paragraphs.map((text) => `<p>${text}</p>`).join(''));
    expect(root.textContent!.length).toBeGreaterThan(200_000);
    const items = Array.from({ length: 300 }, (_, n) =>
      aparicion({ id: `a${n}`, exacto: 'reports', prefijo: `Station ${n}-3 `, sufijo: ' a steady swell' }),
    );
    const started = performance.now();
    const found = anchorAll(root, items)!;
    const elapsed = performance.now() - started;
    console.log(`anchorAll: 300 appearances, ${root.textContent!.length} chars, ${elapsed.toFixed(0)} ms (jsdom)`);
    expect([...found.values()].filter((item) => item.estado === 'localizada')).toHaveLength(300);
    expect(elapsed).toBeLessThan(3000);
  });
});
