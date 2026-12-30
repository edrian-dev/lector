// All rows and lines are invented.
import { describe, expect, it } from 'vitest';
import { cap, cleanText } from '../../src/dict-tools/text';
import { parseEswiktLine } from '../../src/dict-tools/eswikt';
import { wikdictItems, type WikdictRow } from '../../src/dict-tools/wikdict';
import { computeStats, mergeItems } from '../../src/dict-tools/merge';

const row = (values: Partial<WikdictRow>): WikdictRow => ({
  lexentry: 'eng/glim__Noun__1',
  sense: 'small light',
  written_rep: 'glim',
  trans_list: 'lucecita',
  importance: 1,
  ...values,
});

describe('cleanText', () => {
  it('removes wiki markup, entities and invisible characters', () => {
    expect(cleanText(" [[uno|dos]] y [[tres]]&nbsp;…\u200b ''ya'' ")).toBe('dos y tres … ya');
  });
});

describe('cap', () => {
  it('cuts at a word boundary and marks the cut', () => {
    expect(cap('uno dos tres cuatro', 10)).toBe('uno dos…');
    expect(cap('corto', 10)).toBe('corto');
  });
});

describe('wikdictItems', () => {
  it('keeps the part of speech, the gloss and the equivalents in order, without repeats', () => {
    expect(wikdictItems([row({ trans_list: 'lucecita | brillo | lucecita' })])).toEqual([
      {
        headword: 'glim',
        fuente: 'wikdict',
        categoria: 'sustantivo',
        acepciones: [{ texto: 'lucecita, brillo', glosa: 'small light' }],
      },
    ]);
  });

  it('groups the senses of one lexical entry and orders entries by importance', () => {
    const items = wikdictItems([
      row({ lexentry: 'eng/glim__Verb__1', sense: null, trans_list: 'brillar', importance: 0.1 }),
      row({ importance: 2 }),
      row({ sense: 'glance', trans_list: 'vistazo', importance: 2 }),
    ]);
    expect(items.map((item) => [item.categoria, item.acepciones.length])).toEqual([
      ['sustantivo', 2],
      ['verbo', 1],
    ]);
    expect(items[1]!.acepciones).toEqual([{ texto: 'brillar' }]);
  });

  it('drops rows without a lexical entry or without Spanish text', () => {
    expect(wikdictItems([row({ lexentry: null }), row({ trans_list: '  ' })])).toEqual([]);
  });

  it('labels multiword verbs', () => {
    const [item] = wikdictItems([row({ lexentry: 'eng/glim_up__Verb__1', written_rep: 'glim up' })]);
    expect(item!.categoria).toBe('verbo');
  });
});

const line = (values: object) =>
  JSON.stringify({ word: 'glim', pos: 'noun', pos_title: 'Sustantivo', lang_code: 'en', ...values });

describe('parseEswiktLine', () => {
  it('keeps the part of speech and the last gloss of each sense', () => {
    const parsed = parseEswiktLine(
      line({ senses: [{ glosses: ['Luz.', 'Luz pequeña.'] }, { glosses: ['Vistazo.'] }] }),
    );
    expect(parsed.items).toEqual([
      {
        headword: 'glim',
        fuente: 'eswikt',
        categoria: 'sustantivo',
        acepciones: [{ texto: 'Luz pequeña.' }, { texto: 'Vistazo.' }],
      },
    ]);
    expect(parsed.forms).toEqual([]);
  });

  it('ignores other languages, broken lines and entries without text', () => {
    for (const input of [
      line({ lang_code: 'fr', senses: [{ glosses: ['Luz.'] }] }),
      'not json',
      line({ senses: [{ glosses: ['  '] }, {}] }),
    ]) {
      expect(parseEswiktLine(input)).toEqual({ items: [], forms: [] });
    }
  });

  it('turns form-of senses into forms, not definitions', () => {
    const parsed = parseEswiktLine(
      line({
        word: 'glims',
        pos_title: 'Forma sustantiva',
        senses: [{ glosses: ['Forma del plural de glim.'], form_of: [{ word: 'glim' }] }],
      }),
    );
    expect(parsed).toEqual({ items: [], forms: [['glims', 'glim']] });
  });

  it.each([
    ['Pasado simple del verbo (to) glim.', 'glim'],
    ['Participio presente y gerundio del verbo (to) glim.', 'glim'],
    ["Comparativo de glim ('luz').", 'glim'],
    ['Pretérito y participio pasado de glim.', 'glim'],
  ])('reads the lemma of an untagged form: %s', (gloss, lemma) => {
    const parsed = parseEswiktLine(line({ word: 'glommed', senses: [{ glosses: [gloss] }] }));
    expect(parsed).toEqual({ items: [], forms: [['glommed', lemma]] });
  });

  it('labels verbal locutions as verbs and keeps a definition that only mentions a plural', () => {
    const parsed = parseEswiktLine(
      line({
        word: 'glim up',
        pos: 'phrase',
        pos_title: 'Locución verbal transitiva',
        senses: [{ glosses: ['Plural.'] }],
      }),
    );
    expect(parsed.items[0]!.categoria).toBe('locución verbal transitiva');
  });
});

describe('mergeItems', () => {
  const sense = (texto: string) => [{ texto }];
  const merged = mergeItems(
    [
      { headword: 'Glim', fuente: 'wikdict', categoria: 'nombre propio', acepciones: sense('Glim') },
      { headword: 'glim', fuente: 'wikdict', categoria: 'sustantivo', acepciones: sense('luz') },
      { headword: 'glim', fuente: 'eswikt', categoria: 'sustantivo', acepciones: sense('Luz.') },
      { headword: 'brill up', fuente: 'wikdict', categoria: 'verbo', acepciones: sense('brillar') },
    ],
    [
      ['glims', 'glim'],
      ['glim', 'brill up'],
      ['zorps', 'zorp'],
    ],
  );

  it('puts es.wiktionary first and keeps the original casing for display', () => {
    expect(merged['glim']!.entradas!.map(({ fuente, lema }) => [fuente, lema])).toEqual([
      ['eswikt', undefined],
      ['wikdict', undefined],
      ['wikdict', 'Glim'],
    ]);
  });

  it('keeps a form only when its lemma exists and the form has no entry of its own', () => {
    expect(merged['glims']).toEqual({ formaDe: ['glim'] });
    expect(merged['glim']).not.toHaveProperty('formaDe');
    expect(merged).not.toHaveProperty('zorps');
  });

  it('orders keys so that rebuilds are identical', () => {
    expect(Object.keys(merged)).toEqual(['brill up', 'glim', 'glims']);
  });

  it('counts headwords per source', () => {
    expect(computeStats(merged)).toEqual({
      headwords: 2,
      multiword: 1,
      forms: 1,
      bySource: { eswikt: 1, wikdict: 2 },
    });
  });
});
