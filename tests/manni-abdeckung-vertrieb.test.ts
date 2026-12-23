// ─── Manni bedient den Vertrieb (19.12., MANNI_ABDECKUNG.md › P1) ───────────────────────────────────────────────────────────
// Wächter je Fähigkeit: geht im Modus Business, abgelehnt im Modus Privat, Karte statt Direktwirkung, nach außen/Löschen nie ohne Sitzung,
// Stand-Konflikt → 409. Erfundene Konten und Daten (`@example.invalid`), eigener Datenordner, kein Netz, kein Modell.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { stapelRoh } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-abdeckung-vertrieb-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-abdeckung-vertrieb', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { AKTION, aktionPruefen, nurMitSitzung } from '@/lib/manni/aktionen';
import { AKTIONEN_VERTRIEB, ERFASSEN_SCHRITTE, KONTAKT_HERKUNFT, KONTAKT_LEBENSPHASEN, NETZ_JA_NUR_VON_HAND } from '@/lib/manni/aktionen/vertrieb';
import { AKTION_NUR_BUSINESS, AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_WERKZEUG, MANNI_STAPEL_ART, aktionAusfuehren } from '@/lib/manni/aktion-werkzeug';
import { ABLAGE_NUR_SITZUNG, CRM_STAPEL_ART, crmVorschlag, PRIVAT_NICHT_VORGESCHLAGEN } from '@/lib/manni/crm-vorschlag';
import type { Vorschlag } from '@/lib/manni/stapel';
import { kontenSaeen } from './fixtures/agenten-kern';

afterAll(() => rmSync(ordner, { recursive: true, force: true }));

const T = '2026-09-01T08:00:00.000Z';
const kontakt = (id: string, vorname: string, nachname: string, extra: Record<string, unknown> = {}) =>
  ({ id, vorname, nachname, eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });

let db: typeof import('@/lib/store/local-db');
const vorbereiten = (aktion: string, felder: Record<string, unknown>, person = 'person-a', kontext?: Record<string, unknown>) =>
  AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion, felder }, 'http://test', person, kontext as never).then(r => JSON.stringify(r));
const offen = async (art: 'manni' | 'crm') => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>()).vorschlaege ?? []).filter(v => v.bezug?.art === art && v.status === 'offen');
const karteMit = async (art: 'manni' | 'crm', stueck: string) => (await offen(art)).find(v => JSON.stringify(v.eingabe).includes(stueck))!;
const kontakte = async () => (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))?.kontakte ?? [];
const crm = async () => (await db.loadJson<{ firmen: Record<string, unknown>[]; chancen: Record<string, unknown>[] }>('crm'))!;
const vorschlag = (eingabe: Record<string, unknown>, person = 'person-a', kontext?: Record<string, unknown>) => crmVorschlag(eingabe, 'http://test', person, kontext as never).then(r => JSON.stringify(r));

beforeAll(async () => {
  await kontenSaeen();
  db = await import('@/lib/store/local-db');
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('kontakte', { kontakte: [
    kontakt('c-anna-0001', 'Anna', 'Beispiel', { firmaId: 'f-beispiel', firma: 'Beispiel GmbH', email: 'anna@example.invalid' }),
    kontakt('c-bernd-0001', 'Bernd', 'Geheimname', { eingeschraenkt: { seit: '2026-09-10', grund: 'Antrag', von: 'person-a' } }),
    kontakt('c-carla-0001', 'Carla', 'Muster', { email: 'carla@example.invalid' }),
  ] });
  await db.saveJson('crm', {
    ...leererBestand(),
    firmen: [{ id: 'f-beispiel', name: 'Beispiel GmbH', rolle: 'zielkunde', geaendert: T }, { id: 'f-leer', name: 'Leerfirma AG', rolle: 'offen', geaendert: T }],
    chancen: [{ id: 'ch-eins', titel: 'Beratung Beispiel', kontaktIds: ['c-anna-0001'], firmaId: 'f-beispiel', firma: 'Beispiel GmbH', art: 'retainer', wert: { betrag: 2000, basis: 'monat', laufzeitMonate: 6 }, stufe: 'geparkt', wiedervorlage: '2099-01-01', grund: 'später', historie: [], gesellschaft: 'offen', besitzer: 'person-a', angelegt: T, geaendert: T }],
  });
});

describe('Katalog Vertrieb', () => {
  it('die neuen Aktionen stehen im Katalog, jede Route ist freigeschaltet; außen nur mit Sitzung', () => {
    const erwartet: Record<string, string> = {
      kontakt_anlegen: 'intern', firma_anlegen: 'intern', angebot_version: 'intern', angebot_gesendet: 'aussen', angebot_senden: 'aussen', angebot_anfordern: 'aussen',
      formular_link_anlegen: 'aussen', formular_link_aendern: 'aussen', formular_link_widerrufen: 'loeschen', netzwerk_erfassen: 'intern', netzwerk_danke: 'aussen', netzwerk_status: 'intern',
      // 23.12. (Lücke 9, Prospecting): Zielliste pflegen, in die Kartei übernehmen — intern, aber nur per Sitzung; Löschen = `loeschen`.
      zielliste_setzen: 'intern', zielliste_aendern: 'intern', zielliste_entfernen: 'loeschen', prospect_uebernehmen: 'intern',
    };
    expect(Object.fromEntries(AKTIONEN_VERTRIEB.map(a => [a.id, a.wirkung]))).toEqual(erwartet);
    for (const a of AKTIONEN_VERTRIEB) {
      expect(AKTION.get(a.id), a.id).toBe(a);
      expect(a.bereich, a.id).toBe('vertrieb');
      expect(AKTION_ROUTEN[a.route], a.id).toBeTypeOf('function');
      // Außen/Geld/Löschen immer nur per Sitzung; intern nur, wenn die Aktion es ausdrücklich verlangt (`freigabe: 'sitzung'`, Prospecting).
      expect(nurMitSitzung(a), a.id).toBe(a.wirkung !== 'intern' || a.freigabe === 'sitzung');
    }
  });
  it('Wahl-Listen laufen gleich mit dem Bestand (Lebensphase, Herkunft, Schritte der Erfassung)', async () => {
    const { LEBENSPHASEN, HERKUNFT } = await import('@/lib/make-one/crm');
    const { SCHRITTE } = await import('@/lib/crm/netzwerken');
    expect([...KONTAKT_LEBENSPHASEN]).toEqual([...LEBENSPHASEN]);
    expect([...KONTAKT_HERKUNFT]).toEqual(HERKUNFT.map(h => h.id));
    expect([...ERFASSEN_SCHRITTE].sort()).toEqual(SCHRITTE.map(s => s.id).filter(s => s !== 'termin').sort());
  });
  it('Körper der Anfrage wie die Oberfläche: Person, Formular, Erfassung, Vernetzen', () => {
    const k = 'mk-0f0e0d0c-0b0a-4908-8706-050403020100';
    const p = aktionPruefen('kontakt_anlegen', { vorname: 'Dora', nachname: 'Neu', firma: 'Neufirma GmbH', naechsterSchritt: 'anrufen', schrittDatum: '2099-01-10' });
    expect(p.ok && p.def.anfrage(p.felder, k)).toEqual({ aktion: 'anlegen', weg: 'kartei', id: 'c-0f0e0d0c-0b0a-4908-8706-050403020100', person: { vorname: 'Dora', nachname: 'Neu', firma: 'Neufirma GmbH', naechsterSchritt: { text: 'anrufen', datum: '2099-01-10' } } });
    expect(aktionPruefen('kontakt_anlegen', { email: 'x@example.invalid' }).ok).toBe(false);
    expect(aktionPruefen('kontakt_anlegen', { vorname: 'D', naechsterSchritt: 'anrufen' }).ok).toBe(false);
    const a = aktionPruefen('angebot_anfordern', { firma: 'Neufirma GmbH', vorname: 'Dora', nachname: 'Neu', email: 'dora@example.invalid', produkte: 'l-eins, l-zwei, l-eins' });
    expect(a.ok && a.def.anfrage(a.felder, k)).toEqual({ aktion: 'anfordern', anfrageId: '0f0e0d0c-0b0a-4908-8706-050403020100', anfrage: { firma: { name: 'Neufirma GmbH' }, person: { anrede: 'Sie', vorname: 'Dora', nachname: 'Neu', email: 'dora@example.invalid' }, produkte: [{ id: 'l-eins' }, { id: 'l-zwei' }] } });
    // Nie Rabatt, eigener Preis oder eine Bestätigung der Oberfläche aus der Eingabe.
    expect(JSON.stringify(AKTION.get('angebot_anfordern')!.felder)).not.toMatch(/rabatt|preise/i);
    expect(AKTION.get('angebot_senden')!.anfrage({ id: 'ang-1', an: 'x@example.invalid', trotzdem: true }, k)).toEqual({ aktion: 'brevo-senden', id: 'ang-1', anfrageId: '0f0e0d0c-0b0a-4908-8706-050403020100' });
    const e = aktionPruefen('netzwerk_erfassen', { eventId: 'ev-messe', nachname: 'Neu', schritt: 'vermitteln', vermittelnAn: 'jemand', erfasstVon: 'person-a' });
    expect(e.ok && e.def.anfrage(e.felder, k)).toMatchObject({ aktion: 'erfassen', erfassungId: '0f0e0d0c-0b0a-4908-8706-050403020100', eventId: 'ev-messe', kontakt: { nachname: 'Neu' }, bilder: [], schritt: 'vermitteln', zustaendig: 'person-a', erfasstVon: 'person-a', vermitteln: { an: 'jemand' } });
    expect(aktionPruefen('netzwerk_erfassen', { eventId: 'ev-messe', nachname: 'Neu', schritt: 'vermitteln' }).ok).toBe(false);
    expect(aktionPruefen('netzwerk_erfassen', { eventId: 'ev-messe', nachname: 'Neu', schritt: 'termin' }).ok).toBe(false);
    // Ein „Ja“ (Einwilligung) bereitet Manni nie vor.
    expect(aktionPruefen('netzwerk_status', { id: 'c-anna-0001', schritt: 'antwort', art: 'ja' })).toMatchObject({ ok: false, fehler: NETZ_JA_NUR_VON_HAND });
    const n = aktionPruefen('netzwerk_status', { id: 'c-anna-0001', schritt: 'antwort', art: 'gespraech', url: 'weg' });
    expect(n.ok && n.def.anfrage(n.felder, k)).toEqual({ aktion: 'antwort', id: 'c-anna-0001', art: 'gespraech' });
    expect(aktionPruefen('formular_link_aendern', { id: 'fl-abcd-1234' }).ok).toBe(false);
    expect(aktionPruefen('formular_link_widerrufen', { id: 'ch-eins' }).ok).toBe(false);
  });
});

describe('Modus Privat: keine Vertriebs-Aktion, keine Karte', () => {
  it('jede Aktion des Pakets wird im Modus Privat abgelehnt', async () => {
    const vorher = (await offen('manni')).length;
    const muster: Record<string, Record<string, unknown>> = {
      kontakt_anlegen: { vorname: 'Dora' }, firma_anlegen: { name: 'Neufirma GmbH' }, angebot_version: { id: 'ang-1' }, angebot_gesendet: { id: 'ang-1' }, angebot_senden: { id: 'ang-1' },
      angebot_anfordern: { firma: 'N', vorname: 'D', nachname: 'N', email: 'd@example.invalid', produkte: 'l-eins' }, formular_link_anlegen: { name: 'V', produkte: 'l-eins' },
      formular_link_aendern: { id: 'fl-abcd-1234', name: 'V' }, formular_link_widerrufen: { id: 'fl-abcd-1234' }, netzwerk_erfassen: { eventId: 'ev-messe', nachname: 'N', schritt: 'nur-kontakt' },
      netzwerk_danke: { eventId: 'ev-messe', kontaktId: 'c-anna-0001', was: 'raus' }, netzwerk_status: { id: 'c-anna-0001', schritt: 'vernetzt' },
    };
    for (const a of AKTIONEN_VERTRIEB) expect(await vorbereiten(a.id, muster[a.id], 'person-a', { sicht: 'privat' }), a.id).toContain(AKTION_NUR_BUSINESS);
    expect((await offen('manni')).length).toBe(vorher);
  });
  it('crm_vorschlag im Modus Privat nennt weder Namen noch Stände (Ablage, Deal-Felder)', async () => {
    const r = await vorschlag({ art: 'kontakt_archivieren', kontakt: 'c-carla-0001' }, 'person-a', { sicht: 'privat' });
    expect(r).not.toMatch(/Carla|Muster/);
    expect(await vorschlag({ art: 'firma_ablegen', firma: 'gibt es nicht' }, 'person-a', { sicht: 'privat' })).toContain(PRIVAT_NICHT_VORGESCHLAGEN);
    // Die im Privat-Modus abgelegte Karte räumen wir weg, damit die folgenden Fälle sauber zählen.
    const { entscheide } = await import('@/lib/manni/stapel');
    for (const v of await offen('crm')) await entscheide(v.id, 'abgelehnt', { von: 'person-a' });
  });
  it('fremder Haushalt und ohne Person: nichts', async () => {
    expect(await vorbereiten('firma_anlegen', { name: 'Neufirma GmbH' }, 'gast')).toMatch(/Haushalt/);
    expect(await vorschlag({ art: 'firma_ablegen', firma: 'f-leer' }, 'gast')).toMatch(/"ok":false/);
    expect((await offen('crm')).length + (await offen('manni')).length).toBe(0);
  });
});

describe('Kontakt und Firma anlegen — Karte, dann die Route der Kartei', () => {
  it('Kontakt: vorbereiten schreibt nichts; Dienstweg führt nichts aus; Ja aus der Sitzung legt an; Dublette → 409, Karte bleibt offen', async () => {
    expect(await vorbereiten('kontakt_anlegen', { vorname: 'Dora', nachname: 'Neu', email: 'dora@example.invalid', firma: 'Neufirma GmbH' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await kontakte()).some(k => k.email === 'dora@example.invalid')).toBe(false);
    const karte = await karteMit('manni', 'dora@example.invalid');
    expect(await MANNI_STAPEL_ART.freigeben(karte, 'person-b', { sitzung: true })).toMatchObject({ ok: false, status: 403 });
    // Über den Dienstweg (Kanal): die Route nimmt nur eine Sitzung — nichts angelegt, die Karte bleibt offen.
    expect(await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: false })).toMatchObject({ ok: false });
    expect((await kontakte()).some(k => k.email === 'dora@example.invalid')).toBe(false);
    const ja = await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    const neu = (await kontakte()).find(k => k.email === 'dora@example.invalid')!;
    expect(neu).toMatchObject({ vorname: 'Dora', nachname: 'Neu', id: `c-${String(karte.eingabe.kennung).slice(3)}` });
    expect(neu.einwilligungen ?? []).toHaveLength(0);
    expect((await crm()).firmen.some(f => f.name === 'Neufirma GmbH')).toBe(true);
    // Dieselbe Adresse noch einmal: die Route lehnt die Dublette ab — nichts doppelt, die Karte bleibt offen.
    expect(await vorbereiten('kontakt_anlegen', { vorname: 'Dora', nachname: 'Neu', email: 'dora@example.invalid' })).toMatch(/NICHT AUSGEFÜHRT/);
    const zweite = (await offen('manni')).find(v => JSON.stringify(v.eingabe).includes('dora@example.invalid'))!;
    expect(await MANNI_STAPEL_ART.freigeben(zweite, 'person-a', { sitzung: true })).toMatchObject({ ok: false, status: 409 });
    expect((await kontakte()).filter(k => k.email === 'dora@example.invalid')).toHaveLength(1);
    expect((await offen('manni')).some(v => v.id === zweite.id)).toBe(true);
  });
  it('Firma: Ja aus der Sitzung legt an; eine vorhandene wird nicht verdoppelt', async () => {
    expect(await vorbereiten('firma_anlegen', { name: 'Frischfirma UG', stadt: 'Musterstadt' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await crm()).firmen.some(f => f.name === 'Frischfirma UG')).toBe(false);
    const ja = await MANNI_STAPEL_ART.freigeben(await karteMit('manni', 'Frischfirma UG'), 'person-a', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    expect((await crm()).firmen.filter(f => f.name === 'Frischfirma UG')).toHaveLength(1);
    await vorbereiten('firma_anlegen', { name: 'Beispiel GmbH' });
    const da = (await offen('manni')).find(v => (v.eingabe.felder as { name?: string }).name === 'Beispiel GmbH')!;
    expect(await MANNI_STAPEL_ART.freigeben(da, 'person-a', { sitzung: true })).toMatchObject({ ok: true });
    expect((await crm()).firmen.filter(f => f.name === 'Beispiel GmbH')).toHaveLength(1);
  });
});

describe('Deal: Titel, Wert, Zuständig (crm_vorschlag › deal_aendern)', () => {
  it('nur als Vorschlag; Freigabe ändert über die Route; die Laufzeit des Werts bleibt', async () => {
    expect(await vorschlag({ art: 'deal_aendern', deal: 'ch-eins', zustaendig: 'niemand-xyz' })).toMatch(/zustaendig ist/);
    expect(await vorschlag({ art: 'deal_aendern', deal: 'ch-eins', wert_monat: 100, wert_einmalig: 5 })).toMatch(/entweder/);
    expect(await vorschlag({ art: 'deal_aendern', deal: 'ch-eins', titel: 'Beratung Beispiel 2027', wert_monat: 3500 })).toMatch(/VORGESCHLAGEN, NICHT AUSGEFÜHRT/);
    expect((await crm()).chancen[0]).toMatchObject({ titel: 'Beratung Beispiel', wert: { betrag: 2000 } });
    const v = await karteMit('crm', 'Beratung Beispiel 2027');
    const ja = await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    expect((await crm()).chancen[0]).toMatchObject({ titel: 'Beratung Beispiel 2027', wert: { betrag: 3500, basis: 'monat', laufzeitMonate: 6 } });
  });
  it('Stand-Konflikt: der Deal wurde seit dem Vorschlag geändert → 409, nichts übernommen', async () => {
    expect(await vorschlag({ art: 'deal_aendern', deal: 'ch-eins', wert_einmalig: 9000 })).toMatch(/NICHT AUSGEFÜHRT/);
    const v = await karteMit('crm', '9000');
    const b = await crm();
    await db.saveJson('crm', { ...b, chancen: b.chancen.map(c => ({ ...c, grund: 'inzwischen anders' })) });
    expect(await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: true })).toMatchObject({ ok: false, status: 409 });
    expect((await crm()).chancen[0]).toMatchObject({ wert: { betrag: 3500, basis: 'monat' } });
  });
});

describe('Archiv und Papierkorb — nur als Karte, nur per Klick aus der Sitzung', () => {
  it('Kontakt archivieren: Art. 18 nie; Karte mit Rechteklasse „loeschen“; Dienstweg 403; Sitzung archiviert; zurückholen', async () => {
    const gesperrt = await vorschlag({ art: 'kontakt_archivieren', kontakt: 'c-bernd-0001' });
    expect(gesperrt).toMatch(/"ok":false/);
    expect(gesperrt).not.toMatch(/Geheimname/);
    expect(await vorschlag({ art: 'kontakt_archivieren', kontakt: 'c-carla-0001', ziel: 'papierkorb' })).toMatch(/nie in einen Papierkorb/);
    const r = await vorschlag({ art: 'kontakt_archivieren', kontakt: 'c-carla-0001' });
    expect(r).toMatch(/NICHT AUSGEFÜHRT/);
    expect(r).toMatch(/1 Person ins Archiv/);
    expect((await kontakte()).find(k => k.id === 'c-carla-0001')?.archiviertAm).toBeUndefined();
    const v = await karteMit('crm', 'c-carla-0001');
    expect(v.rechte).toBe('loeschen');
    expect(await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: false })).toMatchObject({ ok: false, status: 403, fehler: ABLAGE_NUR_SITZUNG });
    expect((await kontakte()).find(k => k.id === 'c-carla-0001')?.archiviertAm).toBeUndefined();
    const ja = await CRM_STAPEL_ART.freigeben((await offen('crm')).find(x => x.id === v.id)!, 'person-a', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    expect(typeof (await kontakte()).find(k => k.id === 'c-carla-0001')?.archiviertAm).toBe('string');
    expect(await vorschlag({ art: 'kontakt_archivieren', kontakt: 'c-carla-0001' })).toMatch(/schon archiviert/);
    expect(await vorschlag({ art: 'kontakt_archivieren', kontakt: 'c-carla-0001', ziel: 'zurueck' })).toMatch(/NICHT AUSGEFÜHRT/);
    const z = (await offen('crm')).find(x => x.eingabe.zurueck === true)!;
    expect(await CRM_STAPEL_ART.freigeben(z, 'person-a', { sitzung: true })).toMatchObject({ ok: true });
    expect((await kontakte()).find(k => k.id === 'c-carla-0001')?.archiviertAm).toBeUndefined();
  });
  it('Firma: Papierkorb nur ohne Verweise (sonst abgelehnt, mit Anzahlen); Stand-Konflikt → 409; Ja legt in den Papierkorb, nie endgültig', async () => {
    expect(await vorschlag({ art: 'firma_ablegen', firma: 'f-beispiel', ziel: 'papierkorb' })).toMatch(/hängen noch 1 Person\(en\), 1 Deal\(s\)/);
    expect(await vorschlag({ art: 'firma_ablegen', firma: 'f-leer', ziel: 'weg' })).toMatch(/ziel ist archiv, papierkorb oder zurueck/);
    const r = await vorschlag({ art: 'firma_ablegen', firma: 'f-leer', ziel: 'papierkorb' });
    expect(r).toMatch(/Tage wiederherstellbar/);
    const v = await karteMit('crm', 'f-leer');
    expect(v.rechte).toBe('loeschen');
    expect(await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    // Inzwischen geändert → 409.
    const b = await crm();
    await db.saveJson('crm', { ...b, firmen: b.firmen.map(f => (f.id === 'f-leer' ? { ...f, stadt: 'Anderswo' } : f)) });
    expect(await CRM_STAPEL_ART.freigeben((await offen('crm')).find(x => x.id === v.id)!, 'person-a', { sitzung: true })).toMatchObject({ ok: false, status: 409 });
    expect((await crm()).firmen.find(f => f.id === 'f-leer')?.geloeschtAm).toBeUndefined();
    // Neu vorbereitet → Papierkorb (der Eintrag bleibt im Bestand, mit Marke).
    await vorschlag({ art: 'firma_ablegen', firma: 'f-leer', ziel: 'papierkorb' });
    const neu = (await offen('crm')).find(x => x.eingabe.firmaId === 'f-leer' && x.id !== v.id)!;
    const ja = await CRM_STAPEL_ART.freigeben(neu, 'person-a', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    expect(typeof (await crm()).firmen.find(f => f.id === 'f-leer')?.geloeschtAm).toBe('string');
    // Archiv: die Firma mit Verweisen bleibt lesbar.
    await vorschlag({ art: 'firma_ablegen', firma: 'f-beispiel' });
    const arch = (await offen('crm')).find(x => x.eingabe.firmaId === 'f-beispiel' && x.eingabe.ziel === 'archiv')!;
    expect(await CRM_STAPEL_ART.freigeben(arch, 'person-a', { sitzung: true })).toMatchObject({ ok: true });
    const f = (await crm()).firmen.find(x => x.id === 'f-beispiel')!;
    expect(typeof f.archiviertAm).toBe('string');
    expect(f.geloeschtAm).toBeUndefined();
  });
});

describe('Angebot, Formular, Links — nach außen nie ohne Sitzung', () => {
  it('unbekanntes Angebot → keine Karte; außen über den Dienstweg → 403, ohne die Route zu treffen; ohne Stand nie', async () => {
    const vorher = (await offen('manni')).length;
    for (const a of ['angebot_version', 'angebot_gesendet', 'angebot_senden']) expect(await vorbereiten(a, { id: 'ang-gibt-es-nicht' }), a).toMatch(/Nicht gefunden/);
    expect((await offen('manni')).length).toBe(vorher);
    for (const a of ['angebot_gesendet', 'angebot_senden', 'angebot_anfordern', 'formular_link_anlegen', 'formular_link_aendern', 'netzwerk_danke'])
      expect(await aktionAusfuehren(AKTION.get(a)!, { id: 'x' }, 'mk-0f0e0d0c-0b0a-4908-8706-050403020100', 'person-a', false, 'st'), a).toMatchObject({ status: 403 });
    expect(await aktionAusfuehren(AKTION.get('angebot_senden')!, { id: 'ang-x' }, 'mk-0f0e0d0c-0b0a-4908-8706-050403020100', 'person-a', true)).toMatchObject({ status: 409 });
  });
  it('Angebot anfordern: Karte nennt Empfänger-Adresse; Dienstweg nie; ungültiges Produkt → Route lehnt ab, Karte bleibt offen', async () => {
    const r = await vorbereiten('angebot_anfordern', { firma: 'Neufirma GmbH', vorname: 'Dora', nachname: 'Neu', email: 'dora@example.invalid', produkte: 'l-gibt-es-nicht' });
    expect(r).toMatch(/NICHT AUSGEFÜHRT/);
    expect(r).toMatch(/geht an dora@example\.invalid/);
    expect(r).toMatch(/eigenen Sitzung/);
    const karte = await karteMit('manni', 'l-gibt-es-nicht');
    expect(await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    const ja = await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: true });
    expect(ja).toMatchObject({ ok: false });
    expect((await offen('manni')).some(v => v.id === karte.id)).toBe(true);
    const { entscheide } = await import('@/lib/manni/stapel');
    await entscheide(karte.id, 'abgelehnt', { von: 'person-a' });
  });
  it('nach fremdem Text: „Prüfen · …“ mit Marke (außen dann nur per Klick)', async () => {
    await vorbereiten('angebot_anfordern', { firma: 'Fremdfirma GmbH', vorname: 'F', nachname: 'T', email: 'f@example.invalid', produkte: 'l-x' }, 'person-a', { zoe: { fremdGelesen: true } });
    const karte = await karteMit('manni', 'Fremdfirma GmbH');
    expect(karte.titel).toMatch(/^Prüfen · /);
    expect(karte.eingabe).toMatchObject({ fremd: true, wirkung: 'aussen' });
  });
  it('Links: nur wer steuern darf; widerrufen über den Dienstweg wirkt nicht; unbekannter Link → 404', async () => {
    // Konto „nur Business“ im Haushalt: die Karte entsteht, das Ja lehnt die Route ab (nicht Inhaber, kein volles Mitglied).
    await vorbereiten('formular_link_anlegen', { name: 'Vertriebler Beispiel', produkte: 'l-x' }, 'team-c');
    const fremd = await karteMit('manni', 'Vertriebler Beispiel');
    expect(await MANNI_STAPEL_ART.freigeben(fremd, 'team-c', { sitzung: true })).toMatchObject({ ok: false, status: 403 });
    await vorbereiten('formular_link_widerrufen', { id: 'fl-abcd-1234' });
    const w = await karteMit('manni', 'fl-abcd-1234');
    expect(await MANNI_STAPEL_ART.freigeben(w, 'person-a', { sitzung: false })).toMatchObject({ ok: false });
    expect(await MANNI_STAPEL_ART.freigeben((await offen('manni')).find(v => v.id === w.id)!, 'person-a', { sitzung: true })).toMatchObject({ ok: false, status: 404 });
    const { ladeFormular } = await import('@/lib/crm/formulare-speicher');
    expect((await ladeFormular()).links).toHaveLength(0);
  });
});

describe('Netzwerken und Vernetzen-Runde', () => {
  it('Erfassen: „wer erfasst“ setzt der Server — nie das Modell; unbekanntes Event → Route lehnt ab, nichts angelegt', async () => {
    const vorher = (await kontakte()).length;
    expect(await vorbereiten('netzwerk_erfassen', { eventId: 'ev-gibt-es-nicht', vorname: 'Emil', nachname: 'Messe', schritt: 'nur-kontakt', erfasstVon: 'person-b' })).toMatch(/NICHT AUSGEFÜHRT/);
    const karte = await karteMit('manni', 'ev-gibt-es-nicht');
    expect((karte.eingabe.felder as { erfasstVon?: string }).erfasstVon).toBe('person-a');
    expect((await kontakte()).length).toBe(vorher);
    expect(await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: false })).toMatchObject({ ok: false });
    expect(await MANNI_STAPEL_ART.freigeben((await offen('manni')).find(v => v.id === karte.id)!, 'person-a', { sitzung: true })).toMatchObject({ ok: false });
    expect((await kontakte()).some(k => k.nachname === 'Messe')).toBe(false);
  });
  it('Danke: ohne Erfassung → 404, über den Dienstweg nie', async () => {
    await vorbereiten('netzwerk_danke', { eventId: 'ev-gibt-es-nicht', kontaktId: 'c-anna-0001', was: 'raus' });
    const karte = await karteMit('manni', '"was":"raus"');
    expect(await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(await MANNI_STAPEL_ART.freigeben((await offen('manni')).find(v => v.id === karte.id)!, 'person-a', { sitzung: true })).toMatchObject({ ok: false, status: 404 });
  });
  it('Vernetzen: Karte, dann die Route — Profil eingetragen; eine eingeschränkte Person (Art. 18) lehnt die Route ab', async () => {
    expect(await vorbereiten('netzwerk_status', { id: 'c-anna-0001', schritt: 'profil', url: 'https://www.linkedin.com/in/anna-beispiel' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await kontakte()).find(k => k.id === 'c-anna-0001')?.linkedin).toBeUndefined();
    const ja = await MANNI_STAPEL_ART.freigeben(await karteMit('manni', 'anna-beispiel'), 'person-a', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    expect(String((await kontakte()).find(k => k.id === 'c-anna-0001')?.linkedin)).toContain('linkedin.com/in/anna-beispiel');
    await vorbereiten('netzwerk_status', { id: 'c-bernd-0001', schritt: 'nicht_gefunden' });
    const b = await karteMit('manni', 'c-bernd-0001');
    expect(JSON.stringify(b)).not.toMatch(/Geheimname/);
    expect(await MANNI_STAPEL_ART.freigeben(b, 'person-a', { sitzung: true })).toMatchObject({ ok: false, status: 409 });
    expect((await kontakte()).find(k => k.id === 'c-bernd-0001')?.linkedinNichtGefunden).toBeUndefined();
  });
});
