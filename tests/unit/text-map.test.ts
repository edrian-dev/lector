import { describe, expect, it } from 'vitest';
import { BLOCK_SELECTOR, buildTextMap, closestBlock } from '../../src/core/text-map';

function render(html: string): Element {
  document.body.innerHTML = html;
  return document.body.firstElementChild!;
}

function textNodes(root: Node): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  return nodes;
}

describe('buildTextMap text', () => {
  it('concatenates the raw text nodes without normalizing whitespace', () => {
    const block = render('<p>  The  <em>tide</em>\n rises </p>');
    expect(buildTextMap(block).text).toBe('  The  tide\n rises ');
  });

  it('inserts a newline for br', () => {
    expect(buildTextMap(render('<p>foo<br>bar</p>')).text).toBe('foo\nbar');
  });

  it('replaces a nested block with a single newline and omits its text', () => {
    const block = render('<ul><li>Outer<ul><li>inner</li></ul>after</li></ul>').firstElementChild!;
    expect(buildTextMap(block).text).toBe('Outer\nafter');
  });

  it('skips script, style, template and images', () => {
    const block = render(
      '<div><p>a<script>x()</script><style>p{}</style><template>t</template><img alt="no">b</p></div>',
    ).firstElementChild!;
    expect(buildTextMap(block).text).toBe('ab');
  });

  it('does not mutate the DOM', () => {
    const block = render('<p>The arch<em>itect</em><br>decides <span></span></p>');
    const before = { html: block.outerHTML, count: textNodes(block).length };
    const map = buildTextMap(block);
    map.rangeFor(4, 13);
    map.positionAt(8, 'end');
    expect({ html: block.outerHTML, count: textNodes(block).length }).toEqual(before);
  });
});

describe('offsetOf and positionAt', () => {
  const html = '<p>The <strong>old <em>keeper</em></strong> waits<br>here</p>';

  it('round-trips every position of a multi-node paragraph', () => {
    const block = render(html);
    const map = buildTextMap(block);
    for (const node of textNodes(block)) {
      for (let offset = 0; offset <= node.length; offset += 1) {
        const global = map.offsetOf(node, offset)!;
        for (const bias of ['start', 'end'] as const) {
          const position = map.positionAt(global, bias)!;
          expect(map.offsetOf(position.node, position.offset)).toBe(global);
        }
        if (offset > 0 && offset < node.length) {
          expect(map.positionAt(global)).toEqual({ node, offset });
        }
      }
    }
  });

  it('picks the side of a node boundary according to the bias', () => {
    const block = render(html);
    const [first, second] = textNodes(block);
    const map = buildTextMap(block);
    expect(map.positionAt(4)).toEqual({ node: second, offset: 0 });
    expect(map.positionAt(4, 'start')).toEqual({ node: second, offset: 0 });
    expect(map.positionAt(4, 'end')).toEqual({ node: first, offset: 4 });
  });

  it('returns null for nodes outside the map and for bad offsets', () => {
    const block = render('<div><p>tide</p><p>other</p></div>').firstElementChild!;
    const map = buildTextMap(block);
    const node = block.firstChild!;
    expect(map.offsetOf(block, 0)).toBeNull();
    expect(map.offsetOf(block.nextElementSibling!.firstChild!, 0)).toBeNull();
    expect(map.offsetOf(node, -1)).toBeNull();
    expect(map.offsetOf(node, 5)).toBeNull();
    expect(map.positionAt(-1)).toBeNull();
    expect(map.positionAt(5)).toBeNull();
    expect(map.rangeFor(3, 9)).toBeNull();
    expect(map.rangeFor(3, 2)).toBeNull();
  });

  it('builds a range that stays inside the original nodes', () => {
    const block = render('<p>A <em>seaward</em> lamp</p>');
    const node = textNodes(block)[1]!;
    const range = buildTextMap(block).rangeFor(2, 9)!;
    expect(range.startContainer).toBe(node);
    expect(range.endContainer).toBe(node);
    expect([range.startOffset, range.endOffset]).toEqual([0, 7]);
  });
});

describe('closestBlock', () => {
  it('returns the nearest block inside the root', () => {
    const root = render('<div><table><tbody><tr><td><p><em>x</em></p></td></tr></tbody></table></div>');
    const paragraph = root.querySelector('p')!;
    expect(closestBlock(root.querySelector('em')!.firstChild!, root)).toBe(paragraph);
    expect(closestBlock(paragraph, root)).toBe(paragraph);
  });

  it('returns null without a block strictly inside the root', () => {
    const outer = render('<ul><li><div id="root">loose text</div></li></ul>');
    const root = outer.querySelector('#root')!;
    expect(closestBlock(root.firstChild!, root)).toBeNull();
    const paragraphRoot = render('<p>text</p>');
    expect(closestBlock(paragraphRoot.firstChild!, paragraphRoot)).toBeNull();
  });

  it('covers headings and table cells', () => {
    for (const tag of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'td', 'th', 'pre', 'dt', 'dd']) {
      expect(document.createElement(tag).matches(BLOCK_SELECTOR)).toBe(true);
    }
  });
});
