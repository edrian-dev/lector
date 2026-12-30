import { describe, expect, it } from 'vitest';
import { migrate, VERSION } from '../../src/core/store/migrate';
import { aparicion, entrada, stored } from './store-fixtures';

describe('migrate', () => {
  it.each([undefined, null, {}])('turns an empty store (%o) into an empty v4', (raw) => {
    expect(migrate(raw)).toEqual(stored());
  });

  it('upgrades an older shape that had no settings', () => {
    const old = { version: 0, entradas: { e1: entrada() }, apariciones: { a1: aparicion() } };
    expect(migrate(old)).toEqual(stored([entrada()], [aparicion()]));
    expect(old).not.toHaveProperty('ajustes');
  });

  it('leaves a current document as it is', () => {
    const current = stored([entrada()], [aparicion()], false);
    expect(migrate(current)).toEqual(current);
  });

  it('turns a v1 document into the current one, keeping all of it', () => {
    const { tipo: _tipo, ...place } = aparicion();
    const v1 = { version: 1, entradas: { e1: entrada() }, apariciones: { a1: place }, ajustes: { marcasVisibles: false } };
    const before = structuredClone(v1);
    expect(migrate(v1)).toEqual(stored([entrada()], [aparicion()], false));
    expect(v1).toEqual(before);
  });

  it('turns a v3 document into v4, with the model off', () => {
    const current = stored([entrada()], [aparicion()], false);
    const { modelo: _modelo, ...ajustes } = current.ajustes;
    const v3 = { ...current, version: 3, ajustes };
    const before = structuredClone(v3);
    expect(VERSION).toBe(4);
    expect(migrate(v3)).toEqual(current);
    expect(migrate(v3).ajustes.modelo).toEqual({ activo: false, modelo: 'claude-haiku-5-5' });
    expect(v3).toEqual(before);
  });

  it('runs every step in order', () => {
    const steps = [(data: object) => ({ ...data, path: 'a' }), (data: any) => ({ ...data, path: `${data.path}b` })];
    expect(migrate({ version: 0 }, steps)).toMatchObject({ version: 2, path: 'ab' });
  });

  it.each([VERSION + 1, -1, 0.5, '1'])('refuses version %o', (version) => {
    expect(() => migrate({ version })).toThrow(/versión/);
  });

  it.each(['text', 7, []])('refuses a value that is not a document: %o', (raw) => {
    expect(() => migrate(raw)).toThrow();
  });
});
