// Einwand-Antworten selbst pflegen (19.12.): Stand/409, Grenzen 413, leer = Standard, andere Arten unberührt.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'einwand-'));
let S: typeof import('@/lib/crm/einwaende-server');
beforeAll(async () => { process.env.MAKE_OS_DATEN_DIR = ordner; S = await import('@/lib/crm/einwaende-server'); });
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('einwandAntwortenSchreiben', () => {
  it('schreibt eine Art mit Stand, lehnt veralteten Stand ab', async () => {
    const leer = S.einwandStand({});
    const r = await S.einwandAntwortenSchreiben('haus', 'preis', ['  Eigener   Satz. ', ''], leer);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.eigene.preis).toEqual(['Eigener Satz.']);
    expect(await S.eigeneEinwandAntworten('haus')).toEqual({ preis: ['Eigener Satz.'] });
    const alt = await S.einwandAntwortenSchreiben('haus', 'budget', ['X'], leer);
    expect(alt.ok).toBe(false);
    if (!alt.ok) expect(alt.status).toBe(409);
    const zwei = await S.einwandAntwortenSchreiben('haus', 'budget', ['Budget-Satz.'], r.stand);
    expect(zwei.ok && zwei.eigene).toEqual({ preis: ['Eigener Satz.'], budget: ['Budget-Satz.'] });
    if (!zwei.ok) return;
    const zurueck = await S.einwandAntwortenSchreiben('haus', 'preis', null, zwei.stand);
    expect(zurueck.ok && zurueck.eigene).toEqual({ budget: ['Budget-Satz.'] });
  });
  it('Grenzen → 413, unbekannte Art → 400, nie gekürzt', async () => {
    const st = S.einwandStand(await S.eigeneEinwandAntworten('haus2'));
    const zuViele = await S.einwandAntwortenSchreiben('haus2', 'preis', ['a', 'b', 'c', 'd', 'e', 'f'], st);
    expect(!zuViele.ok && zuViele.status).toBe(413);
    const zuLang = await S.einwandAntwortenSchreiben('haus2', 'preis', ['x'.repeat(301)], st);
    expect(!zuLang.ok && zuLang.status).toBe(413);
    const art = await S.einwandAntwortenSchreiben('haus2', 'gibtsnicht', ['x'], st);
    expect(!art.ok && art.status).toBe(400);
    expect(await S.eigeneEinwandAntworten('haus2')).toEqual({});
  });
});
