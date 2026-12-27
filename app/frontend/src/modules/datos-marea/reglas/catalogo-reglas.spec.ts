import { describe, expect, it } from 'vitest';
import { REGLAS } from './catalogo-reglas';

// Todo código que pueda acompañar un hallazgo necesita su descripción. La importación de DBF no se usa en SIGMA.
const fuentes = import.meta.glob(
  ['../**/*.{ts,vue}', '../../../../../backend/src/datos-marea/*.ts', '!../**/*.spec.ts', '!../../../../../backend/src/datos-marea/*.spec.ts', '!../domain/importacionDbf.ts', '!./catalogo-reglas.ts'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('catálogo de reglas', () => {
  it('describe todas las reglas que SIGMA puede mostrar', () => {
    const emitidas = new Set(Object.values(fuentes).flatMap((s) => [...s.matchAll(/['"`](BR-[A-Z]{3}-\d{3})['"`]/g)].map((m) => m[1]!)));
    expect(emitidas.size).toBeGreaterThan(100);
    expect([...emitidas].filter((c) => !REGLAS[c]).sort()).toEqual([]);
  });
});
