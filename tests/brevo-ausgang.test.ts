// Brevo Paket E (13.11.) — Automatik MAKE OS → Brevo über EINEN Ausgang `brevo-ausgang`. Rein (Körper, Merkmale, Budget, Backoff, Frist, Art. 15/17)
// und Server mit einem nachgebauten Brevo (tests/fixtures/brevo-fake.ts, kein Netz): ohne Schalter nichts (kein Bestand, kein Aufruf), vormerken
// ohne Netz und idempotent, Anfrage nie in die Newsletter-Liste, Einwilligung mit vollem Nachweis → Newsletter-Liste, Art. 18 / Werbesperre /
// Sperrliste → nichts gesendet, Ereignis ohne Antworten/Texte/Beträge, Projekt abgeschlossen → Notiz + Stufe am Deal (genau einmal), Budget je Lauf,
// 429 → Pause, 5xx → Backoff, 400 → „gescheitert“ (Zähler für den Head of IT). Erfundene Daten (@example.invalid).
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { brevoFake, deal, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';
import {
  AUSGANG_JE_LAUF, BREVO_AUSGANG, ausgangAufraeumen, ausgangLeer, ausgangOhneKontakt, auftragAblegen, auftragNeu, backoffMs, budgetFrei, budgetZaehlen,
  merkmaleSaeubern, type AusgangBestand,
} from '@/lib/brevo/ausgang';
import { einstellungenPruefen, einstellungenLesen } from '@/lib/brevo/einstellungen';
import { mapEintraegeRaus, merkmaleVon } from '@/lib/crm/person-weitere';
import { brevoBefunde } from '@/lib/hoi/lage';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-ausgang-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-ausgang', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault'), MAKE_OS_BRAIN_INDEX: p.join(o, 'brain-index.sqlite') });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

const EINSTELLUNGEN = {
  pipelineId: 'p1', newsletterListe: 12, anfragenListe: 34, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: {},
  stufen: { 's-gew': { kategorie: 'gewonnen' } },
  automatik: { eingang: true, ergebnis: true, fulfillment: true },
  herkunftAttribut: 'HERKUNFT', vornameAttribut: 'FIRSTNAME', nachnameAttribut: 'LASTNAME',
  formulare: { check: { liste: 55, herkunft: 'Innovations-Check' } },
  abgeschlossenStufe: 's-ver',
};
const VOLLER_NACHWEIS = { kanal: 'newsletter', grundlage: 'einwilligung', erteiltAm: '2026-11-01', zeitpunkt: '2026-11-01T10:00:00Z', erfasstVon: 'formular', wortlaut: 'Ja, Newsletter.', belegRef: 'newsletter:a1' };

// ── Rein ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Einstellungen der Automatik (rein)', () => {
  it('Vorgabe: alles aus — ein alter Bestand ohne die Felder bleibt gleich', () => {
    const alt = { stufen: {}, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: {} };
    expect(einstellungenLesen(alt)).toEqual(alt);
    expect(einstellungenLesen(alt).automatik).toBeUndefined();
  });
  it('nimmt Schalter, Attribute, Zuordnung je Formular und Stufe; „aus“ fällt weg', () => {
    const r = einstellungenPruefen({ ...EINSTELLUNGEN, automatik: { eingang: true, ergebnis: false } });
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.wert.automatik).toEqual({ eingang: true }); expect(r.wert.formulare?.check).toEqual({ liste: 55, herkunft: 'Innovations-Check' }); }
  });
  it('lehnt ab: unbekannte Automatik, Formular-Liste = Newsletter-Liste, kaputtes Attribut, zu langer Herkunfts-Wert (413)', () => {
    expect(einstellungenPruefen({ ...EINSTELLUNGEN, automatik: { alles: true } }).ok).toBe(false);
    expect(einstellungenPruefen({ ...EINSTELLUNGEN, formulare: { kontaktformular: { liste: 12 } } }).ok).toBe(false);
    expect(einstellungenPruefen({ ...EINSTELLUNGEN, herkunftAttribut: 'HER KUNFT' }).ok).toBe(false);
    const lang = einstellungenPruefen({ ...EINSTELLUNGEN, formulare: { check: { herkunft: 'x'.repeat(81) } } });
    expect(lang.ok === false && lang.status).toBe(413);
  });
});

describe('Aufträge (rein)', () => {
  const jetzt = '2026-11-13T10:00:00.000Z';
  it('Kennung aus Quelle + Kennung + Art — derselbe Vorgang legt nie zweimal ab', () => {
    const a = auftragNeu({ art: 'eingang', quelle: 'anfrage', kennung: 'fu-1', kontaktId: 'c-1', formular: 'kontaktformular' }, jetzt)!;
    const b = auftragNeu({ art: 'eingang', quelle: 'anfrage', kennung: 'fu-1', kontaktId: 'c-1', formular: 'kontaktformular' }, jetzt)!;
    expect(a.id).toBe(b.id);
    const r1 = auftragAblegen(ausgangLeer(), a);
    expect(r1.neu).toBe(true);
    expect(auftragAblegen(r1.bestand, b).neu).toBe(false);
    expect(auftragNeu({ art: 'eingang', quelle: 'anfrage', kennung: 'fu-1', kontaktId: '../x', formular: 'kontaktformular' }, jetzt)).toBeNull();
  });
  it('Ereignis-Merkmale: nur Check-Art, Datum, Link-Typ — Antworten, Texte, Beträge fallen weg', () => {
    expect(merkmaleSaeubern({ check_art: 'innovation', datum: '2026-11-13', link_typ: 'bericht', antworten: 'geheim', betrag: 4900, text: 'Ergebnis …' }))
      .toEqual({ check_art: 'innovation', datum: '2026-11-13', link_typ: 'bericht' });
    expect(merkmaleSaeubern({ check_art: 'Mit Leerzeichen', datum: '13.11.2026' })).toEqual({});
  });
  it('Backoff 5 · 3^(n−1) min, höchstens 3 h; Budget je Stunde', () => {
    expect(backoffMs(1)).toBe(5 * 60_000);
    expect(backoffMs(2)).toBe(15 * 60_000);
    expect(backoffMs(9)).toBe(3 * 3600_000);
    const b: AusgangBestand = { ...ausgangLeer(), stunde: budgetZaehlen(ausgangLeer(), 15, jetzt) };
    expect(budgetFrei(b, Date.parse(jetzt) + 60_000)).toBe(5);
    expect(budgetFrei(b, Date.parse(jetzt) + 3600_000)).toBe(20);
  });
  it('Frist 30 Tage nur für Erledigtes; Art. 17 nimmt die Aufträge einer Person heraus, Art. 15 findet sie über die Kennung', () => {
    const alt = auftragNeu({ art: 'eingang', quelle: 'q', kennung: 'alt', kontaktId: 'c-1', formular: 'website' }, '2026-10-01T00:00:00Z')!;
    const neu = auftragNeu({ art: 'eingang', quelle: 'q', kennung: 'neu', kontaktId: 'c-2', formular: 'website' }, jetzt)!;
    const b: AusgangBestand = { ...ausgangLeer(), auftraege: { [alt.id]: alt, [neu.id]: neu } };
    // 14.11. (M4): ein offener Auftrag fällt nie nach der Frist weg — nur ein erledigter.
    expect(ausgangAufraeumen(b, Date.parse(jetzt)).n).toBe(0);
    expect(ausgangAufraeumen({ ...b, auftraege: { ...b.auftraege, [alt.id]: { ...alt, status: 'gesendet', erledigtAm: alt.angelegt } } }, Date.parse(jetzt)).n).toBe(1);
    expect(ausgangOhneKontakt(b, ['c-2']).n).toBe(1);
    const r = mapEintraegeRaus('auftraege')(b as unknown as Record<string, unknown>, merkmaleVon('c-1', { vorname: 'Erika', nachname: 'Beispiel', email: 'erika@example.invalid' }));
    expect(r.n).toBe(1);
    expect(Object.values((r.neu as unknown as AusgangBestand).auftraege).map(a => a.kontaktId)).toEqual(['c-2']);
  });
  it('Head of IT: gelb nur bei Gescheiterten bzw. lange Offenen — nur Zahlen', () => {
    const befund = (ausgang: { an: boolean; offen: number; gescheitert: number; aeltesterOffenMin: number | null } | null) =>
      brevoBefunde({ eingerichtet: true, zustand: 'ok', erfolgVorMin: 5, anfragen: 3, ausgang }).find(b => b.id === 'brevo-ausgang');
    expect(befund(null)).toBeUndefined();
    expect(befund({ an: false, offen: 0, gescheitert: 0, aeltesterOffenMin: null })).toBeUndefined();
    expect(befund({ an: true, offen: 2, gescheitert: 0, aeltesterOffenMin: 10 })?.ampel).toBe('gruen');
    expect(befund({ an: true, offen: 0, gescheitert: 1, aeltesterOffenMin: null })?.ampel).toBe('gelb');
    expect(befund({ an: true, offen: 1, gescheitert: 0, aeltesterOffenMin: 400 })?.ampel).toBe('gelb');
  });
});

// ── Server ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let A: typeof import('@/lib/brevo/ausgang-server');
let fake: BrevoFake;

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied') =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, haushalt: 'test-haus' });
const kontakt = (id: string, x: Record<string, unknown> = {}) =>
  ({ id, vorname: 'Erika', nachname: `Beispiel${id}`, email: `${id}@example.invalid`, stufe: 'neu', aktivitaeten: [], einwilligungen: [], ...x });
const bestand = async () => (await db.loadJson<AusgangBestand>(BREVO_AUSGANG));
const auftraege = async () => Object.values((await bestand())?.auftraege ?? {});
const posts = (pfad: string) => fake.aufrufe.filter(a => a.methode !== 'GET' && a.pfad === pfad);
const eingang = (kontaktId: string, kennung = `fu-${kontaktId}`, formular: 'kontaktformular' | 'check' | 'newsletter' = 'kontaktformular') =>
  A.brevoEingangVormerken({ kontaktId, formular, quelle: 'anfrage', kennung });

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  A = await import('@/lib/brevo/ausgang-server');
});
afterAll(async () => {
  api._fetchSetzen(null); vi.unstubAllEnvs();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => undefined);
  rmSync(ordner, { recursive: true, force: true });
});
beforeEach(async () => {
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  fake = brevoFake({ deals: [deal('d1', 's-gew', 5000, '2026-11-01')] });
  api._fetchSetzen(fake.fetch);
  await db.saveJson('konten', { konten: [konto('k1', 'kevin', 'inhaber'), konto('k2', 'malin', 'mitglied')], einladungen: [] });
  await db.saveJson('brevo-einstellungen', EINSTELLUNGEN);
  await db.saveJson('kontakte', { kontakte: [kontakt('c-1'), kontakt('c-2')] });
  await db.saveJson('crm-sperrliste--test-haus', { eintraege: [] });
  await db.bestandEntfernen(BREVO_AUSGANG).catch(() => undefined);
});

describe('Ohne Schalter: nichts — kein Bestand, kein Aufruf (bit-gleich)', () => {
  it.each([
    ['ohne BREVO_SCHREIBEN', async () => { vi.stubEnv('BREVO_SCHREIBEN', ''); }],
    ['ohne Schlüssel', async () => { vi.stubEnv('BREVO_API_KEY', ''); }],
    ['Automatik aus (Vorgabe)', async () => { const { automatik: _a, ...ohne } = EINSTELLUNGEN; await db.saveJson('brevo-einstellungen', ohne); }],
  ])('%s', async (_name, aus) => {
    await aus();
    expect(await eingang('c-1')).toBe(false);
    expect(await A.brevoEreignisVormerken({ kontaktId: 'c-1', ereignis: 'termin_gebucht', formular: 'buchung', quelle: 'buchung', kennung: 'b-1', merkmale: { datum: '2026-11-20' } })).toBe(false);
    expect(await bestand()).toBeNull();
    expect((await A.ausgangSenden()).gesendet).toBe(0);
    expect(fake.aufrufe).toEqual([]);
  });
});

describe('CRM führt MAKE OS (14.11.): Eingang und Ergebnis laufen trotzdem, Fulfillment nicht', () => {
  it('Eingang + Ereignis werden vorgemerkt und gesendet; Abschluss am Brevo-Deal nie', async () => {
    await db.saveJson('brevo-einstellungen', { ...EINSTELLUNGEN, crmQuelle: 'make' });
    await db.saveJson('brevo-gewonnen--test-haus', { karten: {}, gesehen: { d1: 's-gew' } });
    expect(await eingang('c-1')).toBe(true);
    expect(await A.brevoEreignisVormerken({ kontaktId: 'c-1', ereignis: 'termin_gebucht', formular: 'buchung', quelle: 'buchung', kennung: 'b-1', merkmale: { datum: '2026-11-20' } })).toBe(true);
    const m = (await import('@/lib/brevo/gewonnen-server')).mandatIdFuer('test-haus', 'd1');
    expect(await A.brevoAbschlussVormerken({ mandatId: m, anlass: 'fall' })).toBe(false);
    await A.ausgangSenden(); await A.ausgangSenden(); // das Ereignis wartet auf den Eingang seines Kontakts
    expect(fake.kontakteAngelegt).toHaveLength(1);
    expect(posts('/events')).toHaveLength(1);
    expect(fake.notizen).toEqual([]);
  });
  it('ein noch offener Abschluss-Auftrag entfällt, sobald MAKE OS das CRM führt', async () => {
    await db.saveJson('brevo-gewonnen--test-haus', { karten: {}, gesehen: { d1: 's-gew' } });
    const m = (await import('@/lib/brevo/gewonnen-server')).mandatIdFuer('test-haus', 'd1');
    expect(await A.brevoAbschlussVormerken({ mandatId: m, anlass: 'fall' })).toBe(true);
    await db.saveJson('brevo-einstellungen', { ...EINSTELLUNGEN, crmQuelle: 'make' });
    expect(await A.ausgangSenden()).toMatchObject({ entfallen: 1 });
    expect(fake.notizen).toEqual([]);
  });
});

describe('Vormerken (Formular-Weg): ohne Netz, idempotent', () => {
  it('derselbe Vorgang zweimal → ein Auftrag; im Formular-Weg kein einziger Aufruf an Brevo', async () => {
    expect(await eingang('c-1')).toBe(true);
    expect(await eingang('c-1')).toBe(false);
    expect(await auftraege()).toHaveLength(1);
    expect(fake.aufrufe).toEqual([]);
  });
});

describe('Senden: Kontakt anlegen bzw. aktualisieren', () => {
  it('Anfrage → Liste der Anfragen, nie die Newsletter-Liste; Attribute nur mit Namen; nach dem Senden nur Kennungen', async () => {
    await eingang('c-1');
    const r = await A.ausgangSenden();
    expect(r).toMatchObject({ ok: true, gesendet: 1 });
    expect(fake.kontakteAngelegt).toEqual([{ email: 'c-1@example.invalid', updateEnabled: true, attributes: { HERKUNFT: 'Kontaktformular', FIRSTNAME: 'Erika', LASTNAME: 'Beispielc-1' }, listIds: [34] }]);
    const [a] = await auftraege();
    expect(a.status).toBe('gesendet');
    expect(a.formular).toBeUndefined();
    // Zweiter Lauf: nichts mehr offen.
    await A.ausgangSenden();
    expect(posts('/contacts')).toHaveLength(1);
  });
  it('Upsert: zweiter Vorgang derselben Person → `updateEnabled`, Brevo antwortet 204 — kein Fehler', async () => {
    await eingang('c-1', 'fu-a'); await eingang('c-1', 'fu-b', 'check');
    expect(await A.ausgangSenden()).toMatchObject({ gesendet: 2, gescheitert: 0 });
    expect(fake.kontakteAngelegt.map(k => (k as { listIds: number[] }).listIds)).toEqual([[34], [55]]);
  });
  it('Newsletter-Liste nur mit Einwilligung mit vollem Nachweis', async () => {
    await db.saveJson('kontakte', { kontakte: [
      kontakt('c-1', { einwilligungen: [VOLLER_NACHWEIS] }),
      kontakt('c-2', { einwilligungen: [{ ...VOLLER_NACHWEIS, belegRef: undefined }] }),
      kontakt('c-3', { einwilligungen: [{ ...VOLLER_NACHWEIS, widerrufenAm: '2026-11-05' }] }),
    ] });
    await eingang('c-1'); await eingang('c-2'); await eingang('c-3', 'fu-c-3', 'newsletter');
    await A.ausgangSenden();
    const listen = Object.fromEntries(fake.kontakteAngelegt.map(k => [(k as { email: string }).email, (k as { listIds?: number[] }).listIds]));
    expect(listen['c-1@example.invalid']).toEqual([34, 12]);
    expect(listen['c-2@example.invalid']).toEqual([34]);
    expect(listen['c-3@example.invalid']).toBeUndefined(); // Newsletter ohne gültige Einwilligung: keine Liste
  });
  it.each([
    ['Art. 18 (eingeschränkt)', { eingeschraenkt: { seit: '2026-11-01', grund: 'Antrag', von: 'kevin' } }],
    ['Werbesperre', { werbesperre: true }],
  ])('%s → nichts gesendet, Auftrag „entfallen“', async (_n, x) => {
    await eingang('c-1');
    await db.saveJson('kontakte', { kontakte: [kontakt('c-1', x)] });
    expect(await A.ausgangSenden()).toMatchObject({ gesendet: 0, entfallen: 1 });
    expect(posts('/contacts')).toEqual([]);
    expect((await auftraege())[0].status).toBe('entfallen');
  });
  it('Sperrliste → nichts gesendet', async () => {
    await eingang('c-1');
    const { sperren } = await import('@/lib/crm/sperrliste');
    await sperren([kontakt('c-1') as never], 'werbesperre', '2026-11-13');
    expect(await A.ausgangSenden()).toMatchObject({ gesendet: 0, entfallen: 1 });
    expect(posts('/contacts')).toEqual([]);
  });
  it('Automatik nach dem Vormerken ausgeschaltet → entfällt, nichts gesendet', async () => {
    await eingang('c-1');
    await db.saveJson('brevo-einstellungen', { ...EINSTELLUNGEN, automatik: { ergebnis: true } });
    expect(await A.ausgangSenden()).toMatchObject({ entfallen: 1 });
    expect(posts('/contacts')).toEqual([]);
  });
});

describe('Ereignis: Ergebnis verschickt / Termin gebucht', () => {
  it('legt den Eingang mit an, sendet nur Name, Adresse, Datum und erlaubte Merkmale', async () => {
    expect(await A.brevoEreignisVormerken({ kontaktId: 'c-1', ereignis: 'check_ergebnis_versendet', formular: 'check', quelle: 'check-bericht', kennung: 's-1',
      merkmale: { check_art: 'innovation', datum: '2026-11-13', link_typ: 'bericht', antworten: 'nie', ergebnis: 'nie' } as never })).toBe(true);
    expect((await auftraege()).map(a => a.art).sort()).toEqual(['eingang', 'ereignis']);
    // Erst der Kontakt (das Ereignis wartet, solange sein Eingang offen ist), im nächsten Lauf das Ereignis.
    expect(await A.ausgangSenden()).toMatchObject({ gesendet: 1 });
    expect(fake.kontakteAngelegt).toHaveLength(1);
    expect(fake.ereignisse).toHaveLength(0);
    expect(await A.ausgangSenden()).toMatchObject({ gesendet: 1 });
    expect(fake.ereignisse).toHaveLength(1);
    const ev = fake.ereignisse[0] as Record<string, unknown>;
    expect(ev.event_name).toBe('check_ergebnis_versendet');
    expect(ev.identifiers).toEqual({ email_id: 'c-1@example.invalid' });
    expect(ev.event_properties).toEqual({ check_art: 'innovation', datum: '2026-11-13', link_typ: 'bericht' });
    expect(JSON.stringify(ev)).not.toMatch(/nie|Beispiel/);
  });
  it('ohne Schalter „Ergebnis“ → kein Ereignis', async () => {
    await db.saveJson('brevo-einstellungen', { ...EINSTELLUNGEN, automatik: { eingang: true } });
    expect(await A.brevoEreignisVormerken({ kontaktId: 'c-1', ereignis: 'termin_gebucht', formular: 'buchung', quelle: 'buchung', kennung: 'b-1', merkmale: {} })).toBe(false);
    expect(await bestand()).toBeNull();
  });
});

describe('Fulfillment: Projekt abgeschlossen → Notiz + Stufe am Brevo-Deal', () => {
  const mandat = async () => (await import('@/lib/brevo/gewonnen-server')).mandatIdFuer('test-haus', 'd1');
  beforeEach(async () => { await db.saveJson('brevo-gewonnen--test-haus', { karten: {}, gesehen: { d1: 's-gew' } }); });

  it('Fall abgeschlossen + Mandatsende → EIN Auftrag; Notiz und Stufe genau einmal', async () => {
    const m = await mandat();
    expect(await A.brevoAbschlussVormerken({ mandatId: m, anlass: 'fall' })).toBe(true);
    expect(await A.brevoAbschlussVormerken({ mandatId: m, anlass: 'mandatsende' })).toBe(false);
    expect(await auftraege()).toHaveLength(1);
    await A.ausgangSenden(); await A.ausgangSenden();
    expect(fake.notizen).toHaveLength(1);
    expect(JSON.stringify(fake.notizen[0])).not.toMatch(/@|Beispiel/);
    expect((fake.notizen[0] as { dealIds: string[] }).dealIds).toEqual(['d1']);
    expect(fake.dealAenderungen).toEqual([{ id: 'd1', koerper: { attributes: { pipeline: 'p1', deal_stage: 's-ver' } } }]);
  });
  it('ohne Stufe nur die Notiz; Mandat ohne Brevo-Deal → nichts', async () => {
    const { abgeschlossenStufe: _s, ...ohne } = EINSTELLUNGEN;
    await db.saveJson('brevo-einstellungen', ohne);
    await A.brevoAbschlussVormerken({ mandatId: await mandat(), anlass: 'fall' });
    expect(await A.brevoAbschlussVormerken({ mandatId: 'm-eigenes-mandat', anlass: 'fall' })).toBe(false);
    expect(await A.brevoAbschlussVormerken({ mandatId: 'mb-0000000000000000', anlass: 'fall' })).toBe(false);
    await A.ausgangSenden();
    expect(fake.notizen).toHaveLength(1);
    expect(fake.dealAenderungen).toEqual([]);
  });
  it('Stufe scheitert vorläufig → zweiter Versuch setzt nur noch die Stufe (keine zweite Notiz)', async () => {
    await A.brevoAbschlussVormerken({ mandatId: await mandat(), anlass: 'fall' });
    // Notiz geht durch, PATCH bekommt 503.
    const echt = fake.fetch;
    let n = 0;
    api._fetchSetzen(async (u, i) => (i.method === 'PATCH' && n++ === 0 ? new Response('{}', { status: 503 }) : echt(u, i)));
    expect(await A.ausgangSenden()).toMatchObject({ gesendet: 0 });
    const [a] = await auftraege();
    expect(a).toMatchObject({ status: 'offen', versuche: 1, notizGesetzt: true });
    await A.ausgangSenden({ jetzt: new Date(Date.parse(a.naechsterVersuch!) + 1000) });
    expect(fake.notizen).toHaveLength(1);
    expect(fake.dealAenderungen).toHaveLength(1);
  });
});

describe('Budget, Pause, Backoff, gescheitert', () => {
  it(`höchstens ${AUSGANG_JE_LAUF} Aufträge je Lauf`, async () => {
    await db.saveJson('kontakte', { kontakte: Array.from({ length: 12 }, (_, i) => kontakt(`c-${i}`)) });
    for (let i = 0; i < 12; i++) await eingang(`c-${i}`);
    expect(await A.ausgangSenden()).toMatchObject({ gesendet: AUSGANG_JE_LAUF });
    expect((await auftraege()).filter(a => a.status === 'offen')).toHaveLength(2);
  });
  it('Stundenbudget aufgebraucht → kein Aufruf', async () => {
    await eingang('c-1');
    await db.updateJson<AusgangBestand>(BREVO_AUSGANG, b => ({ ...b!, stunde: { beginn: new Date().toISOString(), anfragen: 20 } }));
    expect(await A.ausgangSenden()).toMatchObject({ grund: 'leer' });
    expect(fake.aufrufe).toEqual([]);
  });
  it('429 → Pause nach Brevo, der Auftrag bleibt offen; der nächste Lauf wartet', async () => {
    await eingang('c-1');
    fake.stoerung.push({ status: 429, kopf: { 'x-sib-ratelimit-reset': '120' } });
    await A.ausgangSenden();
    const b = (await bestand())!;
    expect(Date.parse(b.pauseBis!)).toBeGreaterThan(Date.now() + 100_000);
    expect(Object.values(b.auftraege)[0].status).toBe('offen');
    expect(await A.ausgangSenden()).toMatchObject({ grund: 'pause' });
    expect(posts('/contacts')).toHaveLength(1);
  });
  it('5xx → Backoff je Auftrag; 400 → „gescheitert“ mit kurzem Grund und Zähler', async () => {
    await eingang('c-1'); await eingang('c-2');
    fake.stoerung.push({ status: 503 }, { status: 400 });
    await A.ausgangSenden();
    const l = await auftraege();
    const offen = l.find(a => a.status === 'offen')!, kaputt = l.find(a => a.status === 'gescheitert')!;
    expect(offen.versuche).toBe(1);
    expect(Date.parse(offen.naechsterVersuch!) - Date.now()).toBeGreaterThan(4 * 60_000);
    expect(kaputt.grund).toBe('Brevo lehnt ab (400)');
    expect(JSON.stringify(kaputt)).not.toMatch(/@/);
    expect(await A.ausgangLage()).toMatchObject({ an: true, gescheitert: 1, offen: 1 });
  });
});

describe('Morgenlauf', () => {
  it('Aufträge älter als 30 Tage fallen weg', async () => {
    await A.brevoEingangVormerken({ kontaktId: 'c-1', formular: 'website', quelle: 'q', kennung: 'alt' }, { jetzt: new Date('2026-09-01T00:00:00Z') });
    await eingang('c-2');
    // 14.11. (M4): nur Erledigtes fällt nach der Frist weg — ein offener Auftrag nie.
    expect(await A.ausgangFristLauf()).toBe(0);
    await db.updateJson<AusgangBestand>(BREVO_AUSGANG, b => ({ ...b!, auftraege: Object.fromEntries(Object.entries(b!.auftraege).map(([id, a]) => [id, a.kontaktId === 'c-1' ? { ...a, status: 'gesendet' as const, erledigtAm: '2026-09-01T00:00:00Z' } : a])) }));
    expect(await A.ausgangFristLauf()).toBe(1);
    expect((await auftraege()).map(a => a.kontaktId)).toEqual(['c-2']);
  });
});
