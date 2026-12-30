import { describe, expect, it } from 'vitest';
import { formatNote } from '../../src/core/note';
import { aparicion, entrada } from './store-fixtures';

describe('formatNote', () => {
  it('puts term and meaning, the note and the short context', () => {
    expect(formatNote(entrada({ nota: 'del puerto' }), aparicion())).toBe(
      'glim — luz pequeña\nNota: del puerto\n"A glim at dusk."',
    );
  });

  it('leaves out what is not there', () => {
    expect(formatNote(entrada())).toBe('glim — luz pequeña');
    expect(formatNote(entrada(), aparicion({ tipo: 'imagen', prefijo: '', sufijo: '' }))).toBe('glim — luz pequeña');
    expect(formatNote(entrada(), aparicion({ prefijo: '', sufijo: '' }))).toBe('glim — luz pequeña');
  });

  it('stays plain text on single lines', () => {
    expect(formatNote(entrada({ significado: 'una\nluz', nota: '<b>x</b>\ny' }))).toBe(
      'glim — una luz\nNota: <b>x</b> y',
    );
  });
});
