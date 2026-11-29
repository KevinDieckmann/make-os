// ─── Neue private Instanz von null an — fünfmal hintereinander (29.11.) ──────────────────────────────────────────────────────────
// Auftrag: „boarde 3-4-5 mal durch … schau, dass es duplizierbar ist, wenn es andere haben wollen“. Jede Runde ist eine LEERE Instanz der Art
// `privat` in einem eigenen Ordner: Einmal-Code → erstes Konto (Inhaber) → Einladung → zweites Konto → beide gehen durchs Ankommen → die
// Familie (Paar-Funktionen) antwortet beiden → nur die zwei Konten, kein drittes ohne Code. Erfundene Namen, nie der echte Bestand.
import { describe, it, expect, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
const ordnerListe: string[] = [];
afterAll(() => { for (const o of ordnerListe) rmSync(o, { recursive: true, force: true }); });

type Handler = (r: Request) => Promise<Response>;
const anfrage = (h: Handler, pfad: string, methode: string, kopf: Record<string, string>, body?: unknown) =>
  h(new Request(`http://test${pfad}`, { method: methode, headers: { 'content-type': 'application/json', ...kopf }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }))
    .then(async r => ({ status: r.status, json: await r.json().catch(() => ({})) as Record<string, any> })); // eslint-disable-line @typescript-eslint/no-explicit-any

const RUNDEN = [
  { a: { name: 'Lea Probe', email: 'lea@example.invalid' }, b: { name: 'Tom Probe', email: 'tom@example.invalid' } },
  { a: { name: 'Sara Muster', email: 'sara@example.invalid' }, b: { name: 'Ben Muster', email: 'ben@example.invalid' } },
  { a: { name: 'Ida Beispiel', email: 'ida@example.invalid' }, b: { name: 'Max Beispiel', email: 'max@example.invalid' } },
  { a: { name: 'Nora Test', email: 'nora@example.invalid' }, b: { name: 'Paul Test', email: 'paul@example.invalid' } },
  { a: { name: 'Emil Probe', email: 'emil@example.invalid' }, b: { name: 'Juna Probe', email: 'juna@example.invalid' } },
];

describe.each(RUNDEN.map((r, i) => ({ ...r, nr: i + 1 })))('Runde $nr: leere private Instanz bis „angekommen“', ({ a, b }) => {
  it('Einrichten → Einladen → Beitreten → Ankommen → Familie, und kein drittes Konto ohne Code', async () => {
    vi.resetModules();
    const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-neue-privat-'));
    ordnerListe.push(ordner);
    Object.assign(process.env, { MAKE_OS_DATEN_DIR: ordner, MAKE_OS_KEY: 'pruef-schluessel-neue-instanz', MAKE_OS_INSTANZ: 'privat', NEXT_PUBLIC_MAKE_OS_INSTANZ: 'privat', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus', SESSION_SECRET: 'pruef-sitzung-neue-instanz-0123456789abcdef' });
    delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

    const E = await import('@/lib/zugang/einrichtung.mjs');
    const einrichten = (await import('@/app/api/konto/einrichten/route')).POST as Handler;
    const einladen = (await import('@/app/api/konto/einladen/route')).POST as Handler;
    const beitreten = (await import('@/app/api/konto/beitreten/route')).POST as Handler;
    const ankommen = (await import('@/app/api/ankommen/route')) as unknown as { GET: Handler; POST: Handler };
    const familie = (await import('@/app/api/familie/route')) as unknown as { GET: Handler };
    const K = await import('@/lib/zugang/konten');
    const S = await import('@/lib/ankommen/schritte');

    // 1 · erstes Konto nur mit Einmal-Code
    expect((await anfrage(einrichten, '/api/konto/einrichten', 'POST', {}, { ...a, passwort: 'ein-langes-pruef-passwort' })).status).toBe(403);
    const { code } = await E.codeAblegen(ordner);
    const r1 = await anfrage(einrichten, '/api/konto/einrichten', 'POST', {}, { ...a, passwort: 'ein-langes-pruef-passwort', code });
    expect(r1.status, JSON.stringify(r1.json)).toBe(200);
    const konten1 = (await K.ladeKonten()).konten;
    expect(konten1).toHaveLength(1);
    const inhaber = konten1[0];
    expect(inhaber.rolle).toBe('inhaber');

    // 2 · Einladung für die zweite Person — nur der Inhaber
    const ein = await anfrage(einladen, '/api/konto/einladen', 'POST', { 'x-make-user': inhaber.speicher }, { fuer: b.name.split(' ')[0] });
    expect(ein.status, JSON.stringify(ein.json)).toBe(200);
    expect(typeof ein.json.code).toBe('string');

    // 3 · ohne gültigen Code kommt niemand hinein; mit Code genau die eingeladene Person
    expect((await anfrage(beitreten, '/api/konto/beitreten', 'POST', {}, { ...b, passwort: 'noch-ein-pruef-passwort', code: 'FALSCH-0000' })).status).toBe(403);
    const r2 = await anfrage(beitreten, '/api/konto/beitreten', 'POST', {}, { ...b, passwort: 'noch-ein-pruef-passwort', code: ein.json.code });
    expect(r2.status, JSON.stringify(r2.json)).toBe(200);
    const konten2 = (await K.ladeKonten()).konten;
    expect(konten2).toHaveLength(2);
    const partner = konten2.find(k => k.speicher !== inhaber.speicher)!;
    expect(partner.haushalt).toBe(inhaber.haushalt);
    // derselbe Code ein zweites Mal: verbraucht
    expect((await anfrage(beitreten, '/api/konto/beitreten', 'POST', {}, { name: 'Dritte Person', email: 'dritte@example.invalid', passwort: 'drittes-pruef-passwort', code: ein.json.code })).status).toBe(403);
    expect((await K.ladeKonten()).konten).toHaveLength(2);
    // ein zweites erstes Konto: 409
    const { code: c2 } = await E.codeAblegen(ordner);
    expect((await anfrage(einrichten, '/api/konto/einrichten', 'POST', {}, { name: 'Fremd', email: 'fremd@example.invalid', passwort: 'fremdes-pruef-passwort', code: c2 })).status).toBe(409);

    // 4 · beide gehen durchs Ankommen — jede Person ihre eigene Spur
    for (const p of [inhaber, partner]) {
      const kopf = { 'x-make-user': p.speicher };
      const start = await anfrage(ankommen.GET, '/api/ankommen', 'GET', kopf);
      expect(start.status).toBe(200);
      expect(start.json.stand).toEqual({ schritte: {} });
      expect(start.json.inhaber).toBe(p === inhaber);
      for (const s of S.schritteFuer(p === inhaber)) {
        const body = s.id === 'fertig' ? { aktion: 'fertig' } : { aktion: 'schritt', id: s.id, uebersprungen: !!s.ueberspringbar };
        const r = await anfrage(ankommen.POST, '/api/ankommen', 'POST', kopf, body);
        expect(r.status, `${p.speicher} ${s.id} ${JSON.stringify(r.json)}`).toBe(200);
      }
      const ende = await anfrage(ankommen.GET, '/api/ankommen', 'GET', kopf);
      expect(ende.json.stand.fertigAm).toBeTruthy();
      expect(S.naechsterSchritt(ende.json.stand, p === inhaber)).toBe('fertig');
    }
    // der Partner kann den Inhaber-Schritt nicht setzen
    expect((await anfrage(ankommen.POST, '/api/ankommen', 'POST', { 'x-make-user': partner.speicher }, { aktion: 'schritt', id: 'instanz' })).status).toBe(403);

    // 5 · die Familie (Paar-Funktionen) antwortet beiden in der leeren Instanz
    for (const p of [inhaber, partner]) {
      const f = await anfrage(familie.GET, '/api/familie', 'GET', { 'x-make-user': p.speicher });
      expect(f.status, `${p.speicher} ${JSON.stringify(f.json).slice(0, 200)}`).toBe(200);
    }
  }, 60_000);
});

// Der Haushalt von Anfang an gilt NUR in der privaten App — Business/voll bleiben bit-gleich (der Inhaber ordnet dort selbst zu).
describe('Haushalt von Anfang an nur in `privat`', () => {
  it('reine Regel', async () => {
    const H = await import('@/lib/instanz/privat-haushalt');
    expect(H.haushaltFuerErstesKonto('privat')).toBe(H.PRIVAT_HAUSHALT_VORGABE);
    expect(H.haushaltFuerErstesKonto('voll')).toBeUndefined();
    expect(H.haushaltFuerErstesKonto('business')).toBeUndefined();
    expect(H.haushaltFuerBeitritt('privat', 'zuhause')).toBe('zuhause');
    expect(H.haushaltFuerBeitritt('privat', null)).toBeUndefined();
    expect(H.haushaltFuerBeitritt('voll', 'zuhause')).toBeUndefined();
    expect(H.haushaltFuerBeitritt('business', 'zuhause')).toBeUndefined();
    const { HAUSHALT_OK } = await import('@/lib/finanzen/haushalt/zugriff');
    expect(HAUSHALT_OK.test(H.PRIVAT_HAUSHALT_VORGABE)).toBe(true);
  });
  it('volle Instanz: erstes Konto und Beigetretene ohne Haushalt wie bisher', async () => {
    vi.resetModules();
    const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-neue-voll-'));
    ordnerListe.push(ordner);
    Object.assign(process.env, { MAKE_OS_DATEN_DIR: ordner, MAKE_OS_INSTANZ: 'voll', NEXT_PUBLIC_MAKE_OS_INSTANZ: 'voll' });
    const E = await import('@/lib/zugang/einrichtung.mjs');
    const einrichten = (await import('@/app/api/konto/einrichten/route')).POST as Handler;
    const einladen = (await import('@/app/api/konto/einladen/route')).POST as Handler;
    const beitreten = (await import('@/app/api/konto/beitreten/route')).POST as Handler;
    const K = await import('@/lib/zugang/konten');
    const { code } = await E.codeAblegen(ordner);
    expect((await anfrage(einrichten, '/api/konto/einrichten', 'POST', {}, { name: 'Vera Voll', email: 'vera@example.invalid', passwort: 'ein-langes-pruef-passwort', code })).status).toBe(200);
    const inhaber = (await K.ladeKonten()).konten[0];
    expect(inhaber.haushalt).toBeUndefined();
    const ein = await anfrage(einladen, '/api/konto/einladen', 'POST', { 'x-make-user': inhaber.speicher }, { fuer: 'Udo' });
    expect(ein.status).toBe(200);
    expect((await anfrage(beitreten, '/api/konto/beitreten', 'POST', {}, { name: 'Udo Voll', email: 'udo@example.invalid', passwort: 'noch-ein-pruef-passwort', code: ein.json.code })).status).toBe(200);
    const udo = (await K.ladeKonten()).konten.find(k => k.speicher !== inhaber.speicher)!;
    expect(udo.haushalt).toBeUndefined();
  }, 60_000);
});
