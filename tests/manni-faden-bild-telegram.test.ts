// ─── Wächter (22.12. spät, MANNI_5X_PLAN A3 + A5): Ergebnis-Bild bleibt im Faden · Telegram mit kurzem Verlauf je Person UND Modus ─────────────
// A3: das Bild übersteht Speichern/Laden (Thread → `zuegeAusFaden`), trägt nur Zahlen/feste Schlüssel; Altbestand ohne Feld liest gleich.
// A5: Telegram-Tages-Thread je Modus (`fd-tg-b-…`/`fd-tg-p-…`); die Vorgeschichte für einen Zug kommt NUR aus dem Thread desselben Modus derselben Person.
import { describe, it, expect, vi, afterAll } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { wurzel } = await vi.hoisted(async () => {
  const fsm = await import('node:fs');
  const os = await import('node:os');
  const { default: p } = await import('node:path');
  const wurzel = fsm.mkdtempSync(p.join(os.tmpdir(), 'make-os-faden-bild-tg-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: p.join(wurzel, 'daten'), MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_OHNE_APPLE: '1' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return { wurzel };
});
afterAll(() => rmSync(wurzel, { recursive: true, force: true }));

import { manniFadenFuer, manniAntwortAnhaengen, manniKanalZug, manniKanalVerlauf, kanalVerlaufFuerPrompt, kanalFadenId } from '@/lib/agenten/manni-faden';
import { eigenerFaden } from '@/lib/agenten/faeden-server';
import { zuegeAusFaden } from '@/components/os/manni/DockGespraech';
import type { Nachricht } from '@/lib/agenten/typen';

const FREMD = 'Beispiel GmbH Geheimprojekt';
const TRICHTER = { art: 'trichter', stufen: [{ stufe: 'angebot', anzahl: 2, wert: 5000, gewichtet: 2500 }], offen: 5000, gewichtet: 2500 };

describe('A3 · Bild im Faden', () => {
  it('übersteht Speichern und Laden, beim Laden wieder gezeigt', async () => {
    const z = await manniFadenFuer('pa', 'neu', 'Wie steht die Pipeline?', { bereich: 'business', sicht: 'business' });
    if ('ok' in z && z.ok === false) throw new Error(z.fehler);
    const fadenId = (z as { faden: { id: string } }).faden.id;
    await manniAntwortAnhaengen('pa', fadenId, 'Zwei Deals im Angebot.', { ki: true, fremdGelesen: false, vertraulich: false, bild: TRICHTER });
    const f = await eigenerFaden('pa', fadenId);
    const antwort = f!.nachrichten.find(n => n.rolle === 'agent')!;
    expect(antwort.bild).toEqual(TRICHTER);
    const zuege = zuegeAusFaden(f!.nachrichten as Nachricht[]);
    expect(zuege.find(x => x.wer === 'manni')?.bild).toEqual(TRICHTER);
  });

  it('nur Zahlen und feste Schlüssel — Namen/Freitext fallen weg, ein falsches Bild wird gar nicht gespeichert', async () => {
    const z = await manniFadenFuer('pa', 'neu', 'Deals in Gefahr?', { bereich: 'business', sicht: 'business' });
    const fadenId = (z as { faden: { id: string } }).faden.id;
    await manniAntwortAnhaengen('pa', fadenId, 'Einer ist rot.', { ki: true, fremdGelesen: false, vertraulich: false,
      bild: { art: 'ampel', titel: FREMD, zaehler: { rot: 1, gelb: 0 }, punkte: [{ id: 'ch-1', wert: 20, ampel: 'rot', grund: FREMD, name: FREMD }], weitere: 0 } });
    await manniAntwortAnhaengen('pa', fadenId, 'Noch eins.', { ki: true, fremdGelesen: false, vertraulich: false,
      bild: { art: 'trichter', stufen: [{ stufe: FREMD, anzahl: 1, wert: 1, gewichtet: 1 }], offen: 1, gewichtet: 1 } });
    const f = await eigenerFaden('pa', fadenId);
    const [a, b] = f!.nachrichten.filter(n => n.rolle === 'agent');
    expect(JSON.stringify(a.bild)).not.toMatch(/Beispiel|Geheim/);
    expect(a.bild).toEqual({ art: 'ampel', zaehler: { rot: 1, gelb: 0 }, punkte: [{ id: 'ch-1', wert: 20, ampel: 'rot' }], weitere: 0 });
    expect(b.bild).toBeUndefined();
    expect('bild' in b).toBe(false);
  });

  it('Altbestand ohne Feld liest gleich; ein manipuliertes Feld erscheint beim Laden nicht', () => {
    const alt = [{ id: 'nr-1', rolle: 'person', von: 'pa', text: 'Frage', zeit: '2026-12-22T10:00:00Z' }, { id: 'nr-2', rolle: 'agent', von: 'zoe', text: 'Antwort', zeit: '2026-12-22T10:00:01Z', ki: true }] as Nachricht[];
    expect(zuegeAusFaden(alt)[1]).not.toHaveProperty('bild');
    const kaputt = [alt[0], { ...alt[1], bild: { art: 'ziel', zeitraum: FREMD } }] as unknown as Nachricht[];
    expect(zuegeAusFaden(kaputt)[1]).not.toHaveProperty('bild');
  });

  it('/api/kimmi speichert das Bild an der Antwort (beide Wege)', () => {
    const q = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(q.match(/manniAntwortAnhaengen\([^\n]*bild: bildZug/g)?.length).toBe(2);
  });
});

describe('A5 · Telegram mit kurzem Verlauf je Modus', () => {
  const JETZT = new Date('2026-12-22T09:00:00Z');

  it('je Modus ein eigener Tages-Thread im Bereich des Modus', async () => {
    expect(kanalFadenId('telegram', '2026-12-22', 'business')).toBe('fd-tg-b-2026-12-22');
    expect(kanalFadenId('telegram', '2026-12-22', 'privat')).toBe('fd-tg-p-2026-12-22');
    expect(kanalFadenId('telegram', '2026-12-22')).toBe('fd-tg-2026-12-22');
    expect(kanalFadenId('whatsapp', '2026-12-22', 'business')).toBe('fd-wa-2026-12-22');
    await manniKanalZug('pb', 'telegram', 'Wie läuft die Pipeline?', 'Business-Antwort Pipeline.', JETZT, 'business');
    await manniKanalZug('pb', 'telegram', 'Wie schlafe ich?', 'Privat-Antwort Erholung.', JETZT, 'privat');
    expect((await eigenerFaden('pb', 'fd-tg-b-2026-12-22'))?.bereich).toBe('business');
    expect((await eigenerFaden('pb', 'fd-tg-p-2026-12-22'))?.bereich).toBe('privat');
  });

  it('Privat-Verlauf erscheint nie im Business-Modus und umgekehrt', async () => {
    const b = JSON.stringify(await manniKanalVerlauf('pb', 'telegram', 'business', JETZT));
    const p = JSON.stringify(await manniKanalVerlauf('pb', 'telegram', 'privat', JETZT));
    expect(b).toContain('Business-Antwort');
    expect(b).not.toMatch(/Privat-Antwort|schlafe/);
    expect(p).toContain('Privat-Antwort');
    expect(p).not.toMatch(/Business-Antwort|Pipeline/);
  });

  it('eine fremde Person bekommt nie den Verlauf', async () => {
    expect(await manniKanalVerlauf('pc', 'telegram', 'business', JETZT)).toEqual([]);
    const f = await eigenerFaden('pb', 'fd-tg-b-2026-12-22');
    expect(kanalVerlaufFuerPrompt(f, { person: 'pc', modus: 'business' })).toEqual([]);
    expect(kanalVerlaufFuerPrompt(f, { person: 'pb', modus: 'privat' })).toEqual([]);
  });

  it('nur die letzten Wechsel, Form user → assistant, endet mit der Antwort', async () => {
    for (let i = 1; i <= 5; i++) await manniKanalZug('pd', 'telegram', `Frage ${i}`, `Antwort ${i}`, JETZT, 'business');
    const v = await manniKanalVerlauf('pd', 'telegram', 'business', JETZT);
    expect(v.map(x => x.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user', 'assistant']);
    expect(v[0].content).toBe('Frage 3');
    // 22.12. (Härtung 2): frühere Antworten nur gekapselt als Daten.
    expect(v[v.length - 1].content).toMatch(/^<fremde_daten quelle="telegram-vorgeschichte">\nAntwort 5\n<\/fremde_daten>$/);
    // Am nächsten Tag beginnt der Chat neu.
    expect(await manniKanalVerlauf('pd', 'telegram', 'business', new Date('2026-12-23T09:00:00Z'))).toEqual([]);
  });

  it('die Route schreibt mit Modus, kimmi liest nur über Person + Modus des Servers', () => {
    const r = readFileSync('app/api/telegram/eingang/route.ts', 'utf8');
    expect(r).toMatch(/inDenVerlauf\(person, frage, gezeigt, jetzt, modus\)/);
    const k = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(k).toMatch(/manniKanalVerlauf\(person, 'telegram', werkzeugSicht\)/);
  });
});
