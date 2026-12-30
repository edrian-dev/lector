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

describe('validateImport', () => {
  it('accepts what export produces', () => {
    expect(file()).toMatchObject({ formato: 'lector-export', version: 1, exportado: '2026-02-02T00:00:00.000Z' });
    expect(validateImport(file())).toEqual({ ok: true, data: data() });
  });

  it('migrates an older file', () => {
    const old = { ...file(), version: 0 };
    delete old.ajustes;
    expect(validateImport(old)).toMatchObject({ ok: true, data: { version: 1, ajustes: { marcasVisibles: true } } });
  });

  it.each([null, 3, 'x', [], {}])('rejects %o without throwing', (value) => {
    expect(errorsOf(value)).not.toBe('');
  });

  it('rejects an unknown format and a future version', () => {
    expect(errorsOf({ ...file(), formato: 'otro' })).toContain('formato');
    expect(errorsOf({ ...file(), version: 2 })).toContain('versión');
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
    ['an extra top-level field', (v) => (v.otra = 1), 'otra'],
  ];
  it.each(broken)('rejects %s, naming it', (_name, breakIt, expected) => {
    const value = file();
    breakIt(value);
    expect(errorsOf(value)).toContain(expected);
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
