import { describe, expect, it } from 'vitest';
import { toExport, validateImport } from '../../src/core/store/validate';
import { aparicion, entrada, stored } from './store-fixtures';

const data = () => stored([entrada()], [aparicion()], false);
const file = () => JSON.parse(JSON.stringify(toExport(data(), '2026-02-02T00:00:00.000Z')));

function errorsOf(value: unknown): string {
  const result = validateImport(value);
  expect(result.ok).toBe(false);
  return result.ok ? '' : result.errores.join('\n');
}

const term = (over: object = {}) => ({
  termino: 'tide ledger',
  variantes: ['tide ledgers'],
  explicacion: 'Cuaderno de mareas.',
  ejemplo: '',
  nota: '',
  actualizada: '2026-01-01T00:00:00.000Z',
  ...over,
});

describe('validateImport', () => {
  it('imports a v1 file, adding what v2 has', () => {
    const { glosarioUsuario: _glossary, ...v1 } = file();
    v1.version = 1;
    delete v1.repaso;
    delete v1.capitulos;
    v1.ajustes = { marcasVisibles: false };
    delete v1.apariciones.a1.tipo;
    expect(validateImport(v1)).toEqual({ ok: true, data: data() });
  });

  it('accepts the user glossary, hidden terms, image places and a term named constructor', () => {
    const value = file();
    value.glosarioUsuario['tide ledger'] = term();
    value.glosarioUsuario['constructor'] = term({ termino: 'constructor', variantes: [] });
    value.glosarioUsuario['coupling'] = term({ termino: 'coupling', variantes: [], explicacion: '', oculto: true });
    Object.assign(value.apariciones.a1, { tipo: 'imagen', estado: 'sin-ancla', prefijo: '', sufijo: '' });
    expect(validateImport(value)).toMatchObject({ ok: true });
  });

  it('accepts what export produces', () => {
    expect(file()).toMatchObject({ formato: 'lector-export', version: 4, exportado: '2026-02-02T00:00:00.000Z' });
    expect(validateImport(file())).toEqual({ ok: true, data: data() });
  });

  it('keeps the model settings, and adds them to a version 3 file', () => {
    const value = file();
    value.ajustes.modelo = { activo: true, modelo: 'claude-opus-5-6' };
    expect(validateImport(value)).toMatchObject({ ok: true, data: { ajustes: { modelo: value.ajustes.modelo } } });
    const v3 = { ...file(), version: 3 };
    delete v3.ajustes.modelo;
    expect(validateImport(v3)).toEqual({ ok: true, data: data() });
  });

  it('migrates an older file', () => {
    const old = { ...file(), version: 0 };
    delete old.ajustes;
    delete old.repaso;
    delete old.capitulos;
    expect(validateImport(old)).toMatchObject({ ok: true, data: { version: 4, ajustes: { marcasVisibles: true } } });
  });

  it.each([null, 3, 'x', [], {}])('rejects %o without throwing', (value) => {
    expect(errorsOf(value)).not.toBe('');
  });

  it('rejects an unknown format and a future version', () => {
    expect(errorsOf({ ...file(), formato: 'otro' })).toContain('formato');
    expect(errorsOf({ ...file(), version: 5 })).toContain('versión');
  });

  const broken: [string, (value: any) => void, string][] = [
    ['a missing field', (v) => delete v.entradas.e1.significado, 'significado'],
    ['a wrong type', (v) => (v.entradas.e1.nota = 4), 'nota'],
    ['an unknown field', (v) => (v.apariciones.a1.extra = 1), 'extra'],
    ['a long prefix', (v) => (v.apariciones.a1.prefijo = 'x'.repeat(33)), 'prefijo'],
    ['a long suffix', (v) => (v.apariciones.a1.sufijo = 'x'.repeat(33)), 'sufijo'],
    ['a long meaning', (v) => (v.entradas.e1.significado = 'x'.repeat(2001)), 'significado'],
    ['an empty exact text', (v) => (v.apariciones.a1.exacto = ''), 'exacto'],
    ['a relative pathname', (v) => (v.apariciones.a1.pathname = 'ch01.html'), 'pathname'],
    ['an unknown state', (v) => (v.apariciones.a1.estado = 'rara'), 'estado'],
    ['an unknown origin', (v) => (v.entradas.e1.origen = 'ia'), 'origen'],
    ['a dangling reference', (v) => (v.apariciones.a1.entradaId = 'e9'), 'e9'],
    ['an entry without appearances', (v) => (v.apariciones = {}), 'aparic'],
    ['a key that differs from the id', (v) => (v.entradas.e1.id = 'e2'), 'id'],
    ['a bad setting', (v) => (v.ajustes.marcasVisibles = 'no'), 'marcasVisibles'],
    ['a list instead of a record', (v) => (v.entradas = []), 'entradas'],
    ['an image place with context', (v) => Object.assign(v.apariciones.a1, { tipo: 'imagen', estado: 'sin-ancla' }), 'imagen'],
    ['a text place without anchor', (v) => (v.apariciones.a1.estado = 'sin-ancla'), 'sin-ancla'],
    ['an unknown kind', (v) => (v.apariciones.a1.tipo = 'audio'), 'tipo'],
    ['a shortcut without modifier', (v) => (v.ajustes.atajos.frase = { code: 'KeyL', alt: false, shift: false, ctrl: false, meta: false }), 'frase'],
    ['missing model settings', (v) => delete v.ajustes.modelo, 'modelo'],
    ['an unknown model', (v) => (v.ajustes.modelo.modelo = 'claude-haiku-4-5'), 'modelo'],
    ['a model switch that is not a boolean', (v) => (v.ajustes.modelo.activo = 'si'), 'activo'],
    ['an API key among the model settings', (v) => (v.ajustes.modelo.clave = 'x'), 'clave'],
    ['two equal shortcuts', (v) => (v.ajustes.atajos.frase = { ...v.ajustes.atajos.buscar }), 'atajos'],
    ['a user term under another key', (v) => (v.glosarioUsuario.other = term()), 'glosarioUsuario.other'],
    ['a user term without explanation', (v) => (v.glosarioUsuario['tide ledger'] = term({ explicacion: ' ' })), 'explicacion'],
    ['an extra top-level field', (v) => (v.otra = 1), 'otra'],
  ];
  it.each(broken)('rejects %s, naming it', (_name, breakIt, expected) => {
    const value = file();
    breakIt(value);
    expect(errorsOf(value)).toContain(expected);
  });

  it('rejects __proto__ also as a glossary key', () => {
    const json = JSON.stringify(file()).replace('"glosarioUsuario":{', '"glosarioUsuario":{"__proto__":{}');
    expect(errorsOf(JSON.parse(json))).toContain('__proto__');
  });

  it.each(['__proto__', 'constructor', 'prototype'])('rejects the key %s anywhere', (key) => {
    const json = JSON.stringify(file());
    const polluted = JSON.parse(json.replace('"e1":{', `"${key}":{"polluted":true},"e1":{`));
    expect(errorsOf(polluted)).toContain(key);
    const nested = JSON.parse(json.replace('"nota":""', `"nota":"","${key}":{"polluted":true}`));
    expect(errorsOf(nested)).toContain(key);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });

  it('rejects too many entries and keeps the error list short', () => {
    const value = file();
    for (let n = 0; n < 500; n += 1) value.apariciones[`x${n}`] = 1;
    const result = validateImport(value);
    expect(!result.ok && result.errores.length).toBeLessThanOrEqual(21);
  });
});
