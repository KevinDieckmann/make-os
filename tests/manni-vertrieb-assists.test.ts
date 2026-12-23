// ─── Manni · Vertriebs-Assistenten (23.12.): hängende Deals, eingeschlafene Leads, Montagsbericht, Morgen-Briefing, Angebot im Anruf ─────────────
// Wächter:
//   · Sicht Privat, fremder Haushalt und „ohne Person“ bekommen nichts (kein Titel, keine Kennung).
//   · Karten sind idempotent: je Deal und Woche bzw. je Kontakt und Monat genau eine (auch beim zweiten Aufruf / Morgenlauf).
//   · Eingeschlafene Leads ohne Werbesperre und Widerspruch; Grenze 60 Tage an EINER Stelle.
//   · Morgen-Briefing: der Vertriebs-Block nur in Business — Privat bekommt das Feld nie.
//   · Glocke je Deal und Woche einmal (auch nach dem Lesen), Telegram-Text neutral.
//   · Angebot im Anruf: nie gestellt, nie gesendet — nur eine Entwurf-Karte; ohne laufende Power Hour Rückfrage.
// Eigener Datenordner, erfundene Daten (@example.invalid), kein Netz, kein Modell.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'manni-vertrieb-assists-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_OHNE_APPLE = '1';
process.env.MAKE_OS_PEPPER = 'pruef-pepper-manni-vertrieb-assists-0123456789';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU', 'ANTHROPIC_API_KEY']) delete process.env[n];

import {
  KALT_LEAD_TAGE, VERTRIEB_ASSIST, dealsHaengen, fokusPunkte, haengtGruende, isoWocheKennung, kalteLeads, letzteWoche, naechsterWerktag,
  tageszielGespraeche, vertriebSatz, wochenZahlen,
} from '@/lib/crm/vertrieb-assist';
import { angebotSatz, VERTRIEB_ASSIST_FRAGEN } from '@/lib/manni/vertrieb-assist-satz';
import type { Chance } from '@/lib/crm/typen';
import type { Kontakt } from '@/lib/make-one/crm';

const HAUS = 'haus-va';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const chance = (id: string, extra: Partial<Chance> = {}): Chance => ({
  id, titel: `Geheimer Titel ${id}`, kontaktIds: [], firma: '', wert: { betrag: 1000, basis: 'einmalig' }, stufe: 'angebot',
  historie: [{ stufe: 'angebot', am: '2026-01-01T10:00:00.000Z', von: 'anna' }], besitzer: 'anna', angelegt: '2026-01-01T10:00:00.000Z', ...extra,
} as Chance);

describe('Regeln (rein)', () => {
  const heute = '2026-12-23';
  it('hängt: ohne Schritt, überfällig, zu lange in der Stufe — nur offene Deals', () => {
    expect(haengtGruende(chance('a'), heute).map(g => g.art)).toEqual(['ohneSchritt', 'stufeZuLange']);
    expect(haengtGruende(chance('b', { naechsterSchritt: { text: 'x', datum: '2026-12-20' }, historie: [{ stufe: 'angebot', am: '2026-12-20T10:00:00.000Z', von: 'anna' }] }), heute).map(g => g.art)).toEqual(['schrittUeberfaellig']);
    expect(haengtGruende(chance('c', { naechsterSchritt: { text: 'x', datum: '2026-12-28' }, historie: [{ stufe: 'angebot', am: '2026-12-20T10:00:00.000Z', von: 'anna' }] }), heute)).toEqual([]);
    expect(haengtGruende(chance('d', { stufe: 'gewonnen' }), heute)).toEqual([]);
    expect(dealsHaengen([chance('b', { naechsterSchritt: { text: 'x', datum: '2026-12-20' } }), chance('a')], heute)[0].id).toBe('a');
  });
  it('Grenzen an einer Stelle: 60 Tage, Wochen-/Monatskennung, nächster Werktag', () => {
    expect(KALT_LEAD_TAGE).toBe(60);
    expect(VERTRIEB_ASSIST.kaltLeadTage).toBe(60);
    expect(isoWocheKennung('2026-12-23')).toBe('2026W52');
    expect(isoWocheKennung('2027-01-01')).toBe('2026W53');
    expect(naechsterWerktag('2026-12-25')).toBe('2026-12-28'); // Fr → Mo
    expect(letzteWoche('2026-12-28')).toEqual({ von: '2026-12-21', bis: '2026-12-27' });
    expect(tageszielGespraeche(20)).toBe(4);
    expect(tageszielGespraeche(null)).toBe(VERTRIEB_ASSIST.tageszielVorgabe);
  });
  it('eingeschlafen: nur offene Leads/Deals, ohne Werbesperre, Widerspruch, geplante Wiedervorlage', () => {
    const alt = (id: string, extra: Partial<Kontakt> = {}) => ({ id, vorname: 'V', nachname: 'N', stufe: 'gespraech', letzterKontakt: '2026-09-01', aktivitaeten: [], lead: { status: 'kontaktiert' }, ...extra } as unknown as Kontakt);
    const liste = kalteLeads({
      kontakte: [alt('c-kalt'), alt('c-sperre', { werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }), alt('c-widerruf', { einwilligungen: [{ kanal: 'mail', widerrufenAm: '2026-10-01' }] } as unknown as Partial<Kontakt>),
        alt('c-geplant'), alt('c-kunde', { lead: { status: 'kunde' } } as unknown as Partial<Kontakt>), alt('c-frisch', { letzterKontakt: '2026-12-01' } as unknown as Partial<Kontakt>)],
      chancen: [], followups: [{ id: 'f1', kontaktId: 'c-geplant', status: 'offen', faellig: '2026-12-30' } as never], heute,
    });
    expect(liste.map(l => l.id)).toEqual(['c-kalt']);
    expect(liste[0].tage).toBeGreaterThanOrEqual(60);
  });
  it('Woche in Zahlen und Fokus — höchstens drei, nur aus Lücken', () => {
    const z = wochenZahlen({
      kontakte: [{ aktivitaeten: [{ am: '2026-12-15T10:00:00.000Z', art: 'anruf', von: 'a', ergebnis: 'termin' }, { am: '2026-12-01T10:00:00.000Z', art: 'anruf', von: 'a' }] } as never],
      chancen: [chance('g', { stufe: 'gewonnen', historie: [{ stufe: 'gewonnen', am: '2026-12-16T10:00:00.000Z', von: 'a' }] })], angebote: [],
      von: '2026-12-14', bis: '2026-12-20', istGespraech: a => a.art === 'anruf',
    });
    expect(z).toMatchObject({ anrufe: 1, gespraeche: 1, termine: 1, gewonnen: 1, gewonnenWert: 1000 });
    const f = fokusPunkte({ zahlen: z, zielGespraeche: 10, haengen: 2, kalt: 3, offeneAngebote: 1 });
    expect(f).toHaveLength(3);
    expect(JSON.stringify(f)).not.toMatch(/Geheim/);
  });
  it('Satz des Briefings: nur Zahlen', () => {
    const s = vertriebSatz({ termine: { anzahl: 2, erster: '09:30' }, followups: 1, wartend: 0, haengen: { anzahl: 1, top: [{ id: 'ch-x', grund: 'kein nächster Schritt mit Datum' }] }, tagesziel: { gespraeche: 4, heute: 1 } });
    expect(s).toBe('Vertrieb: 2 Termine mit Kontakten (erster 09:30 Uhr) · 1 Follow-up fällig · 1 Deal hängt · Tagesziel 1/4 Gespräche.');
  });
  it('Angebot per Stimme: erkennt den Satz, nicht Fragen/Verneinungen', () => {
    expect(angebotSatz('Mach ihm ein Angebot über das Diagnose-Paket')).toBe('Diagnose-Paket');
    expect(angebotSatz('ok, schreib ihr mal ein Angebot für Website Relaunch')).toBe('Website Relaunch');
    expect(angebotSatz('Ich brauche ein Angebot über Coaching.')).toBe('Coaching');
    expect(angebotSatz('Machst du ihm ein Angebot über X?')).toBeNull();
    expect(angebotSatz('Mach ihm kein Angebot über X')).toBeNull();
    expect(angebotSatz('Wie läuft der Vertrieb?')).toBeNull();
    expect(VERTRIEB_ASSIST_FRAGEN.haengen.test('Welche Deals hängen?')).toBe(true);
    expect(VERTRIEB_ASSIST_FRAGEN.kalt.test('Welche Leads sind eingeschlafen?')).toBe(true);
    expect(VERTRIEB_ASSIST_FRAGEN.montag.test('Wie lief der Vertrieb letzte Woche?')).toBe(true);
  });
  it('Telegram-Text der Vertriebs-Glocke ist neutral', async () => {
    const { telegramText } = await import('@/lib/meldungen/speicher');
    const t = telegramText({ art: 'prozess', titel: 'Geheimer Titel', bezug: { art: 'prozess', id: 'vd-ch-x-2026W52' } } as never);
    expect(t).toBe('Im Vertrieb wartet etwas auf dich — Details in MAKE OS');
  });
  it('Quelltext: nichts wird gestellt oder versendet', () => {
    for (const f of ['lib/manni/vertrieb-assist-server.ts', 'lib/manni/vertrieb-assist-werkzeuge.ts']) {
      const q = readFileSync(f, 'utf8');
      expect(q).not.toMatch(/inboxSenden|aktion: 'stellen'|angebotStellen|updateJson|saveJson|askText/);
    }
  });
});

describe('Server', () => {
  let W: typeof import('@/lib/manni/vertrieb-assist-werkzeuge');
  let stapel: typeof import('@/lib/manni/stapel');
  let heute: string;
  beforeAll(async () => {
    const db = await import('@/lib/store/local-db');
    heute = (await import('@/lib/zeit')).localDay();
    await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' })], einladungen: [] });
    await db.saveJson('kontakte', { kontakte: [
      { id: 'c-kalt', vorname: 'Erika', nachname: 'Beispiel', email: 'erika@firma-beispiel.example', stufe: 'gespraech', besitzer: 'anna', lead: { status: 'kontaktiert' }, aktivitaeten: [{ am: '2026-01-05T10:00:00.000Z', art: 'anruf', von: 'anna' }], importiertAm: '2026-01-01', geaendertAm: '2026-01-01' },
      { id: 'c-sperre', vorname: 'Max', nachname: 'Gesperrt', email: 'max@firma-beispiel.example', stufe: 'gespraech', werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' }, lead: { status: 'kontaktiert' }, aktivitaeten: [{ am: '2026-01-05T10:00:00.000Z', art: 'anruf', von: 'anna' }], importiertAm: '2026-01-01', geaendertAm: '2026-01-01' },
    ] });
    await db.saveJson('crm', {
      chancen: [chance('ch-haengt', { kontaktIds: ['c-kalt'] })],
      wertelisten: { ziele: { umsatzNeuMonat: 5000, gespraecheWoche: 10 } },
    });
    W = await import('@/lib/manni/vertrieb-assist-werkzeuge');
    stapel = await import('@/lib/manni/stapel');
  }, 60_000);
  afterAll(() => rmSync(ordner, { recursive: true, force: true }));

  const lauf = (name: string, person: string | undefined, sicht: 'business' | 'privat', input: Record<string, unknown> = {}) =>
    W.VERTRIEB_ASSIST_WERKZEUGE[name].lauf(input, 'http://test', person, { sicht } as never);
  const text = (r: unknown) => (typeof r === 'string' ? r : JSON.stringify(r));

  it('Rechte: Privat, fremder Haushalt, ohne Person bekommen nichts', async () => {
    for (const name of Object.keys(W.VERTRIEB_ASSIST_WERKZEUGE)) {
      for (const [p, s] of [[undefined, 'business'], ['anna', 'privat'], ['gast', 'business']] as const) {
        const r = await lauf(name, p, s, { produkt: 'Diagnose', karten: true });
        expect(typeof r === 'object' && r !== null && 'ok' in r ? r.ok : true, `${name} ${p} ${s}`).toBe(false);
        expect(text(r)).not.toMatch(/Geheimer Titel|ch-haengt|c-kalt/);
      }
    }
    expect((await stapel.lies('offen')).length).toBe(0);
  });

  it('deals_haengen: Grund + Kennung im Kopf, Titel gekapselt, Karte je Deal und Woche einmal', async () => {
    const r1 = await lauf('deals_haengen', 'anna', 'business');
    const t = text(r1);
    expect(t).toMatch(/HÄNGENDE DEALS/);
    expect(t.split('<fremde_daten')[0]).toMatch(/ch-haengt/);
    expect(t.split('<fremde_daten')[0]).not.toMatch(/Geheimer Titel/);
    await lauf('deals_haengen', 'anna', 'business');
    const karten = (await stapel.lies('offen')).filter(v => v.einmalig?.startsWith('dn-ch-haengt-'));
    expect(karten).toHaveLength(1);
    expect(karten[0].eingabe).toMatchObject({ art: 'deal_aendern', dealId: 'ch-haengt' });
  });

  it('leads_eingeschlafen: ohne Werbesperre; Karte je Kontakt und Monat einmal', async () => {
    const t = text(await lauf('leads_eingeschlafen', 'anna', 'business'));
    expect(t).toMatch(/c-kalt/);
    expect(t).not.toMatch(/c-sperre/);
    await lauf('leads_eingeschlafen', 'anna', 'business', { karten: true });
    await lauf('leads_eingeschlafen', 'anna', 'business', { karten: true });
    const karten = (await stapel.lies('offen')).filter(v => v.einmalig === `reakt-c-kalt-${heute.slice(0, 7)}`);
    expect(karten).toHaveLength(1);
    expect(karten[0].eingabe).toMatchObject({ art: 'followup', kontaktId: 'c-kalt', followupArt: 'anruf' });
  });

  it('vertrieb_montag: Zahlen, Fokus, Aufgaben-Karten einmal je Woche', async () => {
    const t = text(await lauf('vertrieb_montag', 'anna', 'business', { karten: true }));
    expect(t).toMatch(/VERTRIEB LETZTE WOCHE/);
    expect(t).not.toMatch(/Geheimer Titel|Erika/);
    await lauf('vertrieb_montag', 'anna', 'business', { karten: true });
    const karten = (await stapel.lies('offen')).filter(v => v.werkzeug === 'create_task' && v.einmalig?.startsWith('vmf-anna-'));
    expect(karten.length).toBeGreaterThan(0);
    expect(karten.length).toBeLessThanOrEqual(3);
    expect(new Set(karten.map(k => k.einmalig)).size).toBe(karten.length);
  });

  it('angebot_im_anruf: ohne laufende Power Hour Rückfrage, keine Karte', async () => {
    const vorher = (await stapel.lies('offen')).length;
    const r = await lauf('angebot_im_anruf', 'anna', 'business', { produkt: 'Diagnose' });
    expect(text(r)).toMatch(/Rückfrage nötig/);
    expect((await stapel.lies('offen')).length).toBe(vorher);
  });

  it('Morgen-Briefing: Vertriebs-Block nur Business, Privat bekommt nichts', async () => {
    const S = await import('@/lib/manni/vertrieb-assist-server');
    expect(await S.vertriebBriefingLesen('anna', 'privat')).toBeNull();
    expect(await S.vertriebBriefingLesen('gast', 'business')).toBeNull();
    const v = await S.vertriebBriefingLesen('anna', 'business');
    expect(v?.haengen.anzahl).toBe(1);
    expect(v?.tagesziel.gespraeche).toBe(2);
    expect(JSON.stringify(v)).not.toMatch(/Geheimer Titel|Erika/);
    const { briefingLesen } = await import('@/lib/heute/briefing-server');
    const p = await briefingLesen('anna', 'privat');
    expect(p && 'vertrieb' in p).toBe(false);
  });

  it('Morgenlauf: Glocke je Deal und Woche einmal (auch nach dem Lesen), keine Namen', async () => {
    const S = await import('@/lib/manni/vertrieb-assist-server');
    const erst = await S.vertriebMorgenlauf(heute);
    expect(erst.deals).toBe(1);
    const { loadJson, saveJson } = await import('@/lib/store/local-db');
    const { meldungenSpeicher } = await import('@/lib/meldungen/speicher');
    const b = await loadJson<{ eintraege: { bezug?: { id: string }; titel: string; gelesenAm?: string }[] }>(meldungenSpeicher('anna'));
    const id = S.MERKER.dealWoche('ch-haengt', heute);
    const m = b!.eintraege.filter(x => x.bezug?.id === id);
    expect(m).toHaveLength(1);
    expect(JSON.stringify(b)).not.toMatch(/Geheimer Titel|Erika/);
    await saveJson(meldungenSpeicher('anna'), { ...b, eintraege: b!.eintraege.map(x => ({ ...x, gelesenAm: new Date().toISOString() })) });
    const zweit = await S.vertriebMorgenlauf(heute);
    expect(zweit.deals).toBe(0);
    const b2 = await loadJson<{ eintraege: { bezug?: { id: string } }[] }>(meldungenSpeicher('anna'));
    expect(b2!.eintraege.filter(x => x.bezug?.id === id)).toHaveLength(1);
    // Reaktivierungs-Karte aus dem Morgenlauf ist dieselbe wie aus dem Werkzeug (einmal je Kontakt und Monat).
    expect((await stapel.lies('offen')).filter(v => v.einmalig === `reakt-c-kalt-${heute.slice(0, 7)}`)).toHaveLength(1);
  });

  // 23.12. (Sicherheits-Audit seit 9d9e9475f): der Morgenlauf hielt weder den Not-Aus noch schloss er Team-Konten aus.
  it('Morgenlauf: ein Team-Konto (operativ) bekommt keine Glocke und keine Karte', async () => {
    const S = await import('@/lib/manni/vertrieb-assist-server');
    const db = await import('@/lib/store/local-db');
    const { meldungenSpeicher } = await import('@/lib/meldungen/speicher');
    await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'team', 'mitglied', { finanzRecht: 'business', operativ: true }), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' })], einladungen: [] });
    const crm = await db.loadJson<{ chancen: Chance[] }>('crm');
    await db.saveJson('crm', { ...crm, chancen: [...crm!.chancen, chance('ch-team', { besitzer: 'team', kontaktIds: [] })] });
    const r = await S.vertriebMorgenlauf(heute);
    expect(r.sperre).toBeUndefined();
    expect(r.deals).toBe(0);
    const m = await db.loadJson<{ eintraege?: unknown[] }>(meldungenSpeicher('team'));
    expect(m?.eintraege ?? []).toHaveLength(0);
    expect((await stapel.lies('offen')).filter(v => v.person === 'team')).toHaveLength(0);
  });

  it('Morgenlauf: Not-Aus sperrt (fail-closed) — keine Glocke, keine Karte; ohne Not-Aus läuft er wieder', async () => {
    const S = await import('@/lib/manni/vertrieb-assist-server');
    const db = await import('@/lib/store/local-db');
    const { einstellungBestand } = await import('@/lib/agenten/typen');
    const crm = await db.loadJson<{ chancen: Chance[] }>('crm');
    await db.saveJson('crm', { ...crm, chancen: [...crm!.chancen, chance('ch-neu', { kontaktIds: [] })] });
    await db.saveJson(einstellungBestand(HAUS), { notAus: { seit: new Date().toISOString(), von: 'anna' } });
    const vorher = (await stapel.lies('offen')).length;
    const gesperrt = await S.vertriebMorgenlauf(heute);
    expect(gesperrt).toMatchObject({ sperre: 'not-aus', deals: 0, karten: 0, montag: 0 });
    expect((await stapel.lies('offen')).length).toBe(vorher);
    await db.saveJson(einstellungBestand(HAUS), {});
    const frei = await S.vertriebMorgenlauf(heute);
    expect(frei.sperre).toBeUndefined();
    expect(frei.deals).toBe(1);
  });
});
