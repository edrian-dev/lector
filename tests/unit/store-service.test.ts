import { describe, expect, it } from 'vitest';
import { createStoreService } from '../../src/background/store';
import { stored } from './store-fixtures';

function setup(initial: unknown = undefined) {
  let value = initial;
  let writes = 0;
  let count = 0;
  const service = createStoreService({
    read: async () => {
      await new Promise((done) => setTimeout(done, 1));
      return structuredClone(value);
    },
    write: async (next) => {
      writes += 1;
      value = structuredClone(next);
    },
    newId: () => `id${(count += 1)}`,
    now: () => '2026-02-02T00:00:00.000Z',
  });
  return { service, value: () => value, writes: () => writes };
}

const save = (significado: string) => ({
  type: 'store:save' as const,
  input: {
    termino: 'glim',
    formaBase: '',
    significado,
    nota: '',
    origen: 'manual' as const,
    pathname: '/a',
    exacto: 'glim',
    prefijo: 'A ',
    sufijo: '.',
  },
});

describe('store service', () => {
  it('serializes concurrent writes so that none is lost', async () => {
    const { service, value } = setup();
    await Promise.all(['uno', 'dos', 'tres'].map((meaning) => service.handle(save(meaning))));
    expect(Object.keys((value() as ReturnType<typeof stored>).entradas)).toHaveLength(3);
  });

  it('answers the view of one path', async () => {
    const { service } = setup();
    await service.handle(save('uno'));
    const here = await service.handle({ type: 'store:get-for-path', pathname: '/a' });
    expect(here).toMatchObject({ ok: true, marcasVisibles: true });
    expect(here.ok && 'apariciones' in here && here.apariciones).toHaveLength(1);
    const elsewhere = await service.handle({ type: 'store:get-for-path', pathname: '/b' });
    expect(elsewhere).toMatchObject({ apariciones: [], entradas: [] });
  });

  it('writes nothing when nothing changes', async () => {
    const { service, writes } = setup();
    await service.handle({ type: 'store:set-visible', visible: true });
    await service.handle({ type: 'store:set-estados', cambios: [{ id: 'nope', estado: 'ambigua' }] });
    expect(writes()).toBe(0);
  });

  it('never overwrites a store from a newer version', async () => {
    const future = { version: 9, secret: true };
    const { service, value, writes } = setup(future);
    for (const request of [save('uno'), { type: 'store:set-visible' as const, visible: false }]) {
      expect(await service.handle(request)).toMatchObject({ ok: false });
    }
    expect([value(), writes()]).toEqual([future, 0]);
  });

  it('keeps working after a failed request', async () => {
    const { service } = setup();
    expect(await service.handle({ type: 'store:import', data: { formato: 'x' } })).toMatchObject({ ok: false });
    expect(await service.handle(save('uno'))).toMatchObject({ ok: true });
  });

  it('refuses a save that breaks the limits', async () => {
    const { service, writes } = setup();
    const bad = save('uno');
    bad.input.prefijo = 'x'.repeat(33);
    expect(await service.handle(bad)).toMatchObject({ ok: false });
    expect(writes()).toBe(0);
  });

  it('refuses an edit or a state that breaks the limits', async () => {
    const { service, writes } = setup();
    const saved = await service.handle(save('uno'));
    if (!saved.ok || !('entradaId' in saved)) throw new Error('not saved');
    const { entradaId, aparicionId } = saved as unknown as { entradaId: string; aparicionId: string };
    for (const [significado, nota] of [['x'.repeat(2001), ''], ['dos', 'x'.repeat(2001)], ['  ', '']] as const) {
      expect(await service.handle({ type: 'store:edit', entradaId, significado, nota })).toMatchObject({ ok: false });
    }
    const cambios = [{ id: aparicionId, estado: 'rara' as never }];
    expect(await service.handle({ type: 'store:set-estados', cambios })).toMatchObject({ ok: false });
    expect(writes()).toBe(1);
  });
});

describe('store service, version 2', () => {
  it('writes an older document back upgraded the first time it is read', async () => {
    const { service, value, writes } = setup({ version: 1, entradas: {}, apariciones: {}, ajustes: { marcasVisibles: false } });
    await service.handle({ type: 'store:get-settings' });
    expect(value()).toMatchObject({ version: 3, glosarioUsuario: {}, ajustes: { marcasVisibles: false } });
    await service.handle({ type: 'store:get-settings' });
    expect(writes()).toBe(1);
  });

  it('refuses a shortcut that is bare or taken, and a state nobody can give', async () => {
    const { service, writes } = setup();
    const taken = { code: 'KeyB', alt: true, shift: true, ctrl: false, meta: false };
    for (const atajo of [taken, { ...taken, code: 'KeyK', alt: false, shift: false }]) {
      expect(await service.handle({ type: 'store:set-atajo', action: 'frase', atajo })).toMatchObject({ ok: false });
    }
    const cambios = [{ id: 'x', estado: 'sin-ancla' as const }];
    expect(await service.handle({ type: 'store:set-estados', cambios })).toMatchObject({ ok: false });
    expect(writes()).toBe(0);
  });

  it('refuses a user term without explanation or named __proto__', async () => {
    const { service, writes } = setup();
    const term = { termino: 'glim', variantes: [], explicacion: 'Luz.', ejemplo: '', nota: '' };
    for (const bad of [{ ...term, explicacion: ' ' }, { ...term, termino: '__proto__' }, { ...term, termino: '- -' }]) {
      expect(await service.handle({ type: 'store:save-term', term: bad })).toMatchObject({ ok: false });
    }
    expect(await service.handle({ type: 'store:hide-term', termino: '__proto__', oculto: true })).toMatchObject({ ok: false });
    expect(writes()).toBe(0);
    expect(await service.handle({ type: 'store:save-term', term: { ...term, termino: 'constructor' } })).toMatchObject({ ok: true });
  });
});
