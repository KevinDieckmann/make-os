import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { QUELLE_VON, quelleHref } from '@/lib/manni/quellen';

describe('Manni: Quellen-Marken', () => {
  it('nur gelungene Läufe, nie eine Karte im Stapel', () => {
    expect(quelleHref('finanzen_lage', { ok: true })).toMatch(/^\/os\/finanzen/);
    expect(quelleHref('finanzen_lage', { ok: false })).toBeNull();
    expect(quelleHref('create_task', { ok: true, gestapelt: true })).toBeNull();
    expect(quelleHref('unbekannt', { ok: true })).toBeNull();
  });
  it('jede Quelle ist eine interne Adresse unter /os', () => {
    for (const [n, f] of Object.entries(QUELLE_VON)) expect(f(), n).toMatch(/^\/os(\/|\?|$)/);
  });
  it('jede Zuordnung nennt ein Werkzeug, das es gibt', () => {
    const defs = ['lib/manni/werkzeug-defs.ts', 'lib/manni/crm-werkzeug-defs.ts'].map(p => readFileSync(p, 'utf8')).join('\n');
    for (const n of Object.keys(QUELLE_VON)) expect(defs.includes(`'${n}'`), n).toBe(true);
  });
});
