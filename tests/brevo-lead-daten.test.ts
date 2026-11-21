// Brevo — Homepage-Leads (15.11.): die Abbildung „Lead-Ereignis → Brevo-Daten“ (lib/brevo/lead-daten.ts), der Weg über Schalter, Probelauf und
// Ausgang (lead-daten-server.ts), die Einhänger (lead-quellen.ts) und die Vorschau. Dazu die WÄCHTER: was nie an Brevo geht.
// Nachgebautes Brevo (tests/fixtures/brevo-fake.ts), eigener Datenordner, erfundene Daten, kein Netz. Die Attribut-Liste unten ist dem Brevo-Konto
// vom 15.11.2026 nachgebildet (Namen, Arten, Auswahl-Werte der Felder, die MAKE OS füllt) — sie enthält keine Personendaten.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';
import {
  BEISPIEL_KONTAKT, EREIGNIS_MERKMALE, LEAD_EREIGNISSE, LEAD_FUNKTION, LEAD_KANAELE, attributArt, felderLage, leadAbbilden, leadBeispiele, leadEreignisMerkmale,
  leadEreignisName, leadFaktenSaeubern, leadListen, leadWerte, type AbbildEingabe, type BrevoAttribut, type LeadFakten, type LeadKontakt,
} from '@/lib/brevo/lead-daten';
import { LEAD_FELDER, LEAD_WERTE_VORGABE } from '@/lib/brevo/lead-plan';
import { BREVO_AENDERUNGEN, LEAD_AENDERUNGEN, einstellungenLeer, einstellungenPruefen, type BrevoEinstellungen } from '@/lib/brevo/einstellungen';
import { checkFakten } from '@/lib/brevo/lead-quellen';
import { vorlageVon } from '@/lib/check/katalog';
import type { CheckSitzung } from '@/lib/check/speicher';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-lead-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-lead', MAKE_OS_KEY: 'dienst-test-brevo-lead', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.BREVO_API_KEY;
  return o;
});

// ── Attribute wie im Brevo-Konto vom 15.11. (nur die Felder des Plans, die es dort gab) ────────────────────────────────────────────
const T = (name: string): BrevoAttribut => ({ name, category: 'normal', type: 'text' });
const Z = (name: string): BrevoAttribut => ({ name, category: 'normal', type: 'float' });
const D = (name: string): BrevoAttribut => ({ name, category: 'normal', type: 'date' });
const A = (name: string, ...labels: string[]): BrevoAttribut => ({ name, category: 'category', enumeration: labels.map((label, i) => ({ label, value: i + 1 })) });
const ATTRIBUTE: BrevoAttribut[] = [
  T('VORNAME'), T('NACHNAME'), T('FIRMA'), T('JOB_TITLE'), T('SMS'), T('EXT_ID'), T('OWNER'), T('QUELLE'), T('BRANCHE'), T('MITARBEITER'),
  T('CHECK_STUFE'), Z('CHECK_PUNKTE'), D('CHECK_DATUM'), Z('SCORE'), T('STUFE_GRUND'), D('OPTIN_DATUM'), T('OPTIN_QUELLE'),
  { name: 'WERBESPERRE', category: 'normal', type: 'boolean' },
  { name: 'INTERESSE', category: 'normal', type: 'multiple-choice', multiCategoryOptions: ['Gastro', 'Sichtbarkeit', 'Vertrieb', 'Innovation'] },
  A('LEADKANAL', 'K1 Event', 'K2 Telefon Gastro', 'K3 Telefon mit Anlass', 'K4 Netzwerk', 'K5 LinkedIn-Ansprache', 'K6 LinkedIn-Beiträge', 'K7 Instagram', 'K8 Faceless', 'K9 Newsletter', 'K10 Homepage und Check', 'K11 Partner und Bühnen', 'K12 Empfehlung', 'K13 WhatsApp-Community', 'K14 Webinar und Freebie', 'K15 Bestandskunden'),
  A('STUFE', 'A', 'B', 'C'),
  A('KONTAKTBASIS', 'Kunde', 'persönlich bekannt', 'Geschäftskontakt', 'kalt recherchiert', 'Opt-in'),
  A('LIFECYCLE', 'Recherchiert', 'Kontaktiert', 'Interessent', 'Qualifiziert', 'Kunde', 'Fan/Empfehler', 'Später', 'Nicht passend', 'Werbesperre'),
  A('DOUBLE_OPT-IN', 'Yes', 'No'),
  // Systemfelder, die MAKE OS nie schreibt:
  { name: 'CONTACT_TIMEZONE', category: 'normal', type: 'text' }, { name: 'LISTE', category: 'category', enumeration: [{ label: 'Eine Liste', value: 1 }] },
];
const NEU_NAMEN = LEAD_FELDER.filter(f => f.neu).map(f => f.name);

const E: BrevoEinstellungen = { ...einstellungenLeer(), newsletterListe: 14, anfragenListe: 20, formulare: { check: { liste: 15 } }, leadListen: { events: 16, kunden: 17 } };
const AM = '2026-11-15T10:00:00.000Z';
const eingabe = (fakten: LeadFakten, o: Partial<AbbildEingabe> = {}): AbbildEingabe =>
  ({ fakten, kontakt: BEISPIEL_KONTAKT, email: BEISPIEL_KONTAKT.email!, einstellungen: E, am: AM, attribute: ATTRIBUTE, bestand: null, owner: 'Beispiel', ...o });
const bsp = (titel: string): LeadFakten => leadBeispiele('2026-11-15').find(b => b.titel === titel)!.fakten;
const CHECK = bsp('Check kurz abgeschlossen'), ZWEI = bsp('Zweiter Check (Sichtbarkeit und Vertrieb) abgeschlossen');
const wertVon = (a: ReturnType<typeof leadAbbilden>, name: string) => a.kontakt?.attributes?.[name];

describe('Plan und Schalter', () => {
  it('jeder Kanal hat einen Schalter (Vorgabe AUS), ein Beispiel und ein Ereignis mit gültigem Namen', () => {
    const e = einstellungenLeer();
    for (const k of LEAD_KANAELE) {
      expect(LEAD_AENDERUNGEN).toContain(LEAD_FUNKTION[k]);
      expect(BREVO_AENDERUNGEN).toContain(LEAD_FUNKTION[k]);
      expect(e.aenderungen?.[LEAD_FUNKTION[k]]).toBeUndefined();
      expect(leadBeispiele('2026-11-15').some(b => b.fakten.kanal === k)).toBe(true);
    }
    // Belegt: Ereignis-Namen und Merkmal-Schlüssel nur Buchstaben, Ziffern, - und _.
    for (const n of LEAD_EREIGNISSE) { expect(n).toMatch(/^[A-Za-z0-9_-]{1,255}$/); for (const m of EREIGNIS_MERKMALE[n]) expect(m).toMatch(/^[A-Za-z0-9_-]{1,255}$/); }
    expect(new Set(leadBeispiele('2026-11-15').map(b => leadEreignisName(b.fakten)))).toEqual(new Set(LEAD_EREIGNISSE));
    expect(new Set(LEAD_FELDER.map(f => f.key)).size).toBe(LEAD_FELDER.length);
    expect(new Set(LEAD_FELDER.map(f => f.name)).size).toBe(LEAD_FELDER.length);
  });
  it('Einstellungen: Lead-Schalter, eigene Feldnamen, Werte und Listen werden geprüft — Unbekanntes 400, Newsletter-Liste nie', () => {
    const basis = { stufen: {}, marketingWerte: [], gespraechTypen: [], nutzer: {}, newsletterListe: 14 };
    const ok = einstellungenPruefen({ ...basis, aenderungen: { leadCheck: true, leadTermin: false }, leadFelder: { vorname: 'FIRSTNAME', doppeltOptin: 'DOUBLE_OPT-IN' }, leadWerte: { 'leadkanal.check': 'Web' }, leadListen: { kunden: 17 } });
    expect(ok.ok && ok.wert.aenderungen).toEqual({ leadCheck: true });
    expect(ok.ok && ok.wert.leadFelder).toEqual({ vorname: 'FIRSTNAME', doppeltOptin: 'DOUBLE_OPT-IN' });
    expect(ok.ok && ok.wert.leadListen).toEqual({ kunden: 17 });
    expect(einstellungenPruefen({ ...basis, leadFelder: { gibtEsNicht: 'X' } })).toMatchObject({ ok: false, status: 400 });
    expect(einstellungenPruefen({ ...basis, leadFelder: { vorname: 'mit leer' } })).toMatchObject({ ok: false, status: 400 });
    expect(einstellungenPruefen({ ...basis, leadWerte: { 'leadkanal.unbekannt': 'K1' } })).toMatchObject({ ok: false, status: 400 });
    expect(einstellungenPruefen({ ...basis, leadListen: { kunden: 14 } })).toMatchObject({ ok: false, status: 400 });
    // Ohne die neuen Felder bleibt der Bestand (und sein Stand) wie vorher.
    const alt = einstellungenPruefen(basis);
    expect(alt.ok && Object.keys(alt.wert).sort()).toEqual(['crmQuelle', 'gespraechTypen', 'marketingWerte', 'newsletterListe', 'nutzer', 'stufen']);
  });
});

describe('Abbildung je Kanal (rein)', () => {
  it('Check: Kontaktfelder, Leadkanal K10, Interesse, Stufe/Score, Liste der Check-Teilnehmer, Ereignis — neue Felder fehlen und gehen nicht mit', () => {
    const a = leadAbbilden(eingabe(CHECK));
    expect(a.funktion).toBe('leadCheck');
    expect(a.kontakt).toMatchObject({ email: 'erika.beispiel@example.invalid', ext_id: 'c-beispiel', updateEnabled: true, listIds: [15] });
    expect(a.kontakt!.attributes).toMatchObject({
      VORNAME: 'Erika', NACHNAME: 'Beispiel', FIRMA: 'Beispiel GmbH', JOB_TITLE: 'Geschäftsführung', SMS: '+4915500000000', OWNER: 'Beispiel',
      LEADKANAL: 10, QUELLE: 'homepage_hero', INTERESSE: ['Innovation'], LIFECYCLE: 3,
      CHECK_STUFE: '2 – Einsteiger', CHECK_PUNKTE: 46, CHECK_DATUM: '2026-11-15', STUFE: 2, SCORE: 21, BRANCHE: 'Dienstleistung', MITARBEITER: '10 bis 49',
    });
    expect(String(wertVon(a, 'STUFE_GRUND'))).toContain('21 Punkte, Klasse B');
    // Was Brevo nicht kennt, steht nicht im Körper — und ist als „fehlt“ genannt.
    for (const n of NEU_NAMEN) expect(a.kontakt!.attributes).not.toHaveProperty(n);
    const fehlt = a.felder.filter(f => f.status === 'fehlt').map(f => f.name);
    expect(fehlt).toEqual(expect.arrayContaining(['CHECK_ART', 'CHECK_HEBEL', 'CHECK_DATEN', 'ANREDE', 'UMSATZ_KLASSE', 'ZIEL', 'STARTUP']));
    expect(a.ereignis).toMatchObject({ event_name: 'check_abgeschlossen', identifiers: { email_id: 'erika.beispiel@example.invalid' }, event_date: AM });
    expect(a.ereignis.event_properties).toMatchObject({ art: 'kurz', stufe: 2, punkte: 46, hebel: 'Daten und Systeme', klasse: 'B', genau: false });
  });
  it('legt man ein fehlendes Feld in Brevo an, geht es ab dann mit (Art muss passen, Text nimmt alles)', () => {
    const mit = [...ATTRIBUTE, T('CHECK_ART'), Z('CHECK_SICHTBARKEIT'), Z('CHECK_VERTRIEB'), T('CHECK_HEBEL'), T('STARTUP'), D('CHECK_DATEN')];
    const a = leadAbbilden(eingabe(ZWEI, { attribute: mit }));
    expect(a.kontakt!.attributes).toMatchObject({ CHECK_ART: 'beispiel-zwei', CHECK_SICHTBARKEIT: 64, CHECK_VERTRIEB: 40, CHECK_HEBEL: 'Neukunden', INTERESSE: ['Vertrieb'] });
    const b = leadAbbilden(eingabe(CHECK, { attribute: mit }));
    expect(wertVon(b, 'STARTUP')).toBe('nein');                 // Text-Attribut nimmt Ja/Nein als Wort
    expect(b.kontakt!.attributes).not.toHaveProperty('CHECK_DATEN'); // Datum statt Zahl → weggelassen
    expect(b.felder.find(f => f.name === 'CHECK_DATEN')?.status).toBe('art-passt-nicht');
    expect(felderLage(E, mit).fehlt.find(f => f.name === 'CHECK_DATEN')).toMatchObject({ grund: 'andere-art' });
  });
  it('Termin, Vorlage, Baustein, Newsletter, Nachricht: Leadkanal, Liste und Ereignis je Kanal', () => {
    const termin = leadAbbilden(eingabe(bsp('Termin bestätigt')));
    expect(wertVon(termin, 'LEADKANAL')).toBe(10);
    expect(termin.kontakt!.listIds).toEqual([20]);
    expect(termin.ereignis).toMatchObject({ event_name: 'termin_bestaetigt', event_properties: { datum: '2026-11-15', art: 'Erstgespräch' } });
    expect(leadAbbilden(eingabe(bsp('Termin abgesagt'))).ereignis.event_name).toBe('termin_abgesagt');
    expect(leadAbbilden(eingabe(bsp('Termin angefragt'))).ereignis.event_name).toBe('termin_angefragt');

    const vorlage = leadAbbilden(eingabe(bsp('Vorlage angefordert')));
    expect(vorlage.kontakt!.attributes).toMatchObject({ LEADKANAL: 14, INTERESSE: ['Vertrieb'], LIFECYCLE: 3 });
    expect(vorlage.ereignis).toMatchObject({ event_name: 'vorlage_angefordert', event_properties: { id: 'beispiel-vorlage', titel: 'Beispiel-Vorlage', thema: 'vertrieb' } });

    const bestellt = leadAbbilden(eingabe(bsp('Baustein bestellt')));
    expect(bestellt.kontakt!.attributes).toMatchObject({ LEADKANAL: 14, INTERESSE: ['Sichtbarkeit'], LIFECYCLE: 3 });
    expect(bestellt.kontakt!.attributes).not.toHaveProperty('KONTAKTBASIS');
    const geliefert = leadAbbilden(eingabe(bsp('Baustein geliefert')));
    expect(geliefert.kontakt!.attributes).toMatchObject({ LIFECYCLE: 5, KONTAKTBASIS: 1 });
    expect(geliefert.kontakt!.listIds).toEqual([17, 20]);
    expect(geliefert.ereignis.event_name).toBe('baustein_geliefert');

    const nl = leadAbbilden(eingabe(bsp('Newsletter bestätigt'), { newsletterEinwilligung: true }));
    expect(nl.kontakt!.attributes).toMatchObject({ LEADKANAL: 9, OPTIN_DATUM: '2026-11-15', OPTIN_QUELLE: 'Newsletter-Seite', 'DOUBLE_OPT-IN': 1, KONTAKTBASIS: 5 });
    expect(nl.kontakt!.listIds).toEqual([14]);
    // Ohne Einwilligung mit vollem Nachweis nie die Newsletter-Liste (der Server sendet dann gar nicht).
    expect(leadListen(bsp('Newsletter bestätigt'), E, false)).toEqual([]);

    const nachricht = leadAbbilden(eingabe(bsp('Nachricht eingegangen')));
    expect(wertVon(nachricht, 'LEADKANAL')).toBe(10);
    expect(nachricht.kontakt!.listIds).toEqual([16, 20]);
    expect(nachricht.ereignis).toMatchObject({ event_name: 'nachricht_eingegangen', event_properties: { anlass: 'events' } });
    // Ohne benannte Newsletter-Liste keine Listen (die Regel des Eingangs).
    expect(leadListen(CHECK, { ...E, newsletterListe: undefined }, true)).toEqual([]);
  });
  it('Regeln gegen den Stand in Brevo: Leadkanal/Quelle nur wenn leer, Lifecycle nur aufwärts, Interesse kommt dazu, Vorlagen zählen hoch', () => {
    const mit = [...ATTRIBUTE, Z('VORLAGEN_ANZAHL'), T('VORLAGE_LETZTE')];
    const vorlage = bsp('Vorlage angefordert');
    // Bestandskunde aus einem anderen Kanal: nichts davon wird überschrieben.
    const kunde = leadAbbilden(eingabe(vorlage, { attribute: mit, bestand: { LEADKANAL: 1, QUELLE: 'messe', LIFECYCLE: 'Kunde', INTERESSE: ['Gastro'], OWNER: 'Jemand', VORLAGEN_ANZAHL: 2 } }));
    expect(kunde.kontakt!.attributes).not.toHaveProperty('LEADKANAL');
    expect(kunde.kontakt!.attributes).not.toHaveProperty('QUELLE');
    expect(kunde.kontakt!.attributes).not.toHaveProperty('LIFECYCLE');
    expect(kunde.kontakt!.attributes).not.toHaveProperty('OWNER');
    expect(kunde.kontakt!.attributes).toMatchObject({ INTERESSE: ['Gastro', 'Vertrieb'], VORLAGEN_ANZAHL: 3, VORLAGE_LETZTE: 'Beispiel-Vorlage' });
    expect(kunde.felder.filter(f => f.status === 'belassen').map(f => f.name).sort()).toEqual(['LEADKANAL', 'LIFECYCLE', 'OWNER', 'QUELLE']);
    // Aufwärts geht: Recherchiert (als Zahl geliefert) → Interessent. Von Hand gesetztes „Später“ bleibt.
    expect(wertVon(leadAbbilden(eingabe(vorlage, { attribute: mit, bestand: { LIFECYCLE: 1 } })), 'LIFECYCLE')).toBe(3);
    expect(leadAbbilden(eingabe(vorlage, { attribute: mit, bestand: { LIFECYCLE: 'Später' } })).kontakt!.attributes).not.toHaveProperty('LIFECYCLE');
    // Interesse schon da → nicht noch einmal senden.
    expect(leadAbbilden(eingabe(vorlage, { attribute: mit, bestand: { INTERESSE: ['Vertrieb'] } })).kontakt!.attributes).not.toHaveProperty('INTERESSE');
    // Neuer Kontakt: alles gesetzt, Zähler 1. Nicht gelesen (Vorschau): Wert steht, Feld trägt „bedingt“.
    expect(leadAbbilden(eingabe(vorlage, { attribute: mit, bestand: null })).kontakt!.attributes).toMatchObject({ LEADKANAL: 14, VORLAGEN_ANZAHL: 1 });
    const vorschau = leadAbbilden(eingabe(vorlage, { attribute: mit, bestand: undefined }));
    expect(vorschau.felder.filter(f => f.bedingt).map(f => f.name).sort()).toEqual(['INTERESSE', 'LEADKANAL', 'LIFECYCLE', 'OWNER', 'QUELLE', 'VORLAGEN_ANZAHL']);
  });
  it('Auswahl-Wert, den Brevo nicht kennt → weggelassen und genannt; eigene Feldnamen und Werte der Instanz wirken', () => {
    const ohneK10 = ATTRIBUTE.map(a => (a.name === 'LEADKANAL' ? A('LEADKANAL', 'Messe', 'Empfehlung') : a));
    const a = leadAbbilden(eingabe(CHECK, { attribute: ohneK10 }));
    expect(a.kontakt!.attributes).not.toHaveProperty('LEADKANAL');
    expect(a.felder.find(f => f.name === 'LEADKANAL')?.status).toBe('wert-fehlt');
    const eigen: BrevoEinstellungen = { ...E, leadFelder: { vorname: 'FIRSTNAME' }, leadWerte: { 'leadkanal.check': 'Empfehlung' } };
    const b = leadAbbilden(eingabe(CHECK, { attribute: [...ohneK10, T('FIRSTNAME')], einstellungen: eigen }));
    expect(b.kontakt!.attributes).toMatchObject({ FIRSTNAME: 'Erika', LEADKANAL: 2 });
    expect(b.kontakt!.attributes).not.toHaveProperty('VORNAME');
  });
  it('ohne Attribut-Liste (nie gelesen) gilt der Plan: vorhandene Felder nach Vorgabe, neue als „fehlt“', () => {
    const a = leadAbbilden(eingabe(CHECK, { attribute: null, bestand: undefined }));
    expect(a.kontakt!.attributes).toMatchObject({ VORNAME: 'Erika', LEADKANAL: 'K10', STUFE: 'B' });
    expect(a.felder.filter(f => f.status === 'fehlt').every(f => f.neu)).toBe(true);
    expect(felderLage(E, null).fehlt.map(f => f.name).sort()).toEqual([...NEU_NAMEN].sort());
    expect(felderLage(E, ATTRIBUTE).fehlt.map(f => f.name).sort()).toEqual([...NEU_NAMEN].sort());
  });
  it('Attribut-Arten: berechnete, globale und fremde Typen schreibt MAKE OS nie', () => {
    expect(attributArt({ name: 'X', category: 'calculated', type: 'float' })).toBeNull();
    expect(attributArt({ name: 'X', category: 'global', type: 'text' })).toBeNull();
    expect(attributArt({ name: 'X', category: 'normal', type: 'id' })).toBeNull();
    expect(attributArt({ name: 'X', category: 'category' })).toBe('auswahl');
  });
});

// ── WÄCHTER: was nie an Brevo geht ───────────────────────────────────────────────────────────────────────────────────────────────
const GIFT = 'GIFT-darf-nie-nach-Brevo';
describe('Wächter — Feld X geht nie an Brevo', () => {
  const erlaubteAttribute = new Set(LEAD_FELDER.map(f => f.name));
  const erlaubteKoerper = new Set(['email', 'ext_id', 'updateEnabled', 'attributes', 'listIds']);

  it('vom Kontakt nur die benannten Felder: Notizen, private Notiz, Verlauf, Zahlungsdaten, Anschrift, Geburtstag … erscheinen nirgends', () => {
    const vergiftet = {
      ...BEISPIEL_KONTAKT,
      notiz: GIFT, privatNotiz: GIFT, privatNotizVon: GIFT, naechsterSchritt: GIFT, personInfo: GIFT, geburtstag: GIFT, linkedin: GIFT, strasse: GIFT, plz: GIFT, ort: GIFT,
      zahlung: { iban: GIFT, inhaber: GIFT, bic: GIFT }, aktivitaeten: [{ am: AM, art: 'notiz', text: GIFT, von: 'x' }], einwilligungen: [{ kanal: 'newsletter', wortlaut: GIFT }],
      emails: [{ adresse: `${GIFT}@example.invalid` }], stationen: [{ firmaId: GIFT }], labels: [GIFT], eingeschraenkt: undefined,
    } as unknown as LeadKontakt;
    for (const b of leadBeispiele('2026-11-15')) {
      const a = leadAbbilden(eingabe(b.fakten, { kontakt: vergiftet, attribute: null, bestand: undefined, newsletterEinwilligung: true }));
      expect(JSON.stringify(a), b.titel).not.toContain(GIFT);
    }
  });
  it('freie Texte, Antworten, Beträge, Anschrift in den Fakten fallen beim Säubern weg — und zu lange bzw. mehrzeilige „Titel“ auch', () => {
    const boese = { nachricht: GIFT, anliegen: GIFT, freitext: GIFT, antworten: { B1: { freitext: GIFT } }, anmerkung: GIFT, betrag: 99900, preisCent: 99900, strasse: GIFT, iban: GIFT, notiz: GIFT, text: GIFT };
    for (const b of leadBeispiele('2026-11-15')) {
      const sauber = leadFaktenSaeubern({ ...b.fakten, ...boese });
      expect(sauber, b.titel).not.toBeNull();
      expect(JSON.stringify(sauber)).not.toContain(GIFT);
      expect(JSON.stringify(sauber)).not.toContain('99900');
      expect(JSON.stringify(leadAbbilden(eingabe(sauber!, { attribute: null })))).not.toContain(GIFT);
    }
    // Ein „Titel“, der in Wahrheit ein Text ist (zu lang, mit Zeilen oder Markup), fällt weg bzw. macht den Lead ungültig — nie gekürzt.
    expect(leadFaktenSaeubern({ kanal: 'vorlage', id: 'v', titel: 'x'.repeat(201) })).toBeNull();
    expect(leadFaktenSaeubern({ kanal: 'vorlage', id: 'v', titel: '<b>Titel</b>' })).toBeNull();
    expect((leadFaktenSaeubern({ ...CHECK, hebel: 'y'.repeat(500), branche: `Zeile 1\u0007${GIFT}` }) as { hebel?: string; branche?: string })).not.toHaveProperty('hebel');
    expect(JSON.stringify(leadFaktenSaeubern({ ...CHECK, branche: `a\u0007${GIFT}` }))).not.toContain(GIFT);
    // Der Anlass einer Nachricht ist nur eine Kennung — ein Satz fällt weg.
    expect(leadFaktenSaeubern({ kanal: 'nachricht', anlass: 'Bitte rufen Sie mich an' })).toEqual({ kanal: 'nachricht' });
    expect(leadFaktenSaeubern({ kanal: 'gibt-es-nicht' })).toBeNull();
    expect(leadFaktenSaeubern(null)).toBeNull();
  });
  it('die Körper tragen nur erlaubte Schlüssel: Attribute aus dem Plan, Ereignis-Merkmale aus der Positivliste, keine contact_properties', () => {
    const alles = [...ATTRIBUTE, ...LEAD_FELDER.filter(f => f.neu).map(f => (f.art === 'zahl' ? Z(f.name) : f.art === 'datum' ? D(f.name) : f.art === 'ja-nein' ? { name: f.name, category: 'normal', type: 'boolean' } : T(f.name)))];
    for (const b of leadBeispiele('2026-11-15')) {
      const a = leadAbbilden(eingabe(b.fakten, { attribute: alles, newsletterEinwilligung: true }));
      for (const n of Object.keys(a.kontakt?.attributes ?? a.aendern?.attributes ?? {})) expect(erlaubteAttribute.has(n), `${b.titel}: ${n}`).toBe(true);
      for (const k of Object.keys(a.kontakt ?? {})) expect(erlaubteKoerper.has(k), `${b.titel}: ${k}`).toBe(true);
      expect(Object.keys(a.ereignis).sort()).toEqual(a.ereignis.event_properties ? ['event_date', 'event_name', 'event_properties', 'identifiers'] : ['event_date', 'event_name', 'identifiers']);
      for (const m of Object.keys(a.ereignis.event_properties ?? {})) expect(EREIGNIS_MERKMALE[a.ereignis.event_name], `${b.titel}: ${m}`).toContain(m);
      expect(leadEreignisMerkmale(b.fakten)).toEqual(a.ereignis.event_properties ?? {});
    }
    // Kein Merkmal und kein Feld heißt nach etwas Verbotenem.
    const verboten = /nachricht|anliegen|antwort|freitext|notiz|iban|bic|betrag|preis|strasse|anschrift|plz|rechnung/i;
    for (const m of Object.values(EREIGNIS_MERKMALE).flat()) expect(m).not.toMatch(verboten);
    for (const f of LEAD_FELDER) expect(`${f.key} ${f.name}`).not.toMatch(verboten);
  });
  it('Werbesperre: NUR die Sperre — keine Kontaktangaben, keine Liste, kein Interesse; es wird nie ein Kontakt angelegt', () => {
    const a = leadAbbilden(eingabe(bsp('Werbesperre gesetzt')));
    expect(a.kontakt).toBeNull();
    expect(a.aendern).toEqual({ attributes: { WERBESPERRE: true, LIFECYCLE: 9 } });
    expect(a.ereignis).toMatchObject({ event_name: 'werbesperre_gesetzt', event_properties: { datum: '2026-11-15' } });
    expect(leadWerte(bsp('Werbesperre gesetzt'), BEISPIEL_KONTAKT).map(w => w.key)).toEqual(['werbesperre', 'lifecycle']);
    expect(leadListen(bsp('Werbesperre gesetzt'), E, true)).toEqual([]);
  });
  it('Check: aus der Sitzung nur Ergebnis-Zahlen und Katalog-Bezeichnungen — nie eigene Worte, Beleg-Antworten, Anmerkungen oder einzelne Antworten', () => {
    const v = vorlageVon('innovations-check')!;
    const a1 = v.katalog.abschnitte.find(a => a.id === 'A')!.fragen.find(f => f.feld === 'branche')!;
    const sonstige = a1.optionen!.find(o => o.code === 'sonstige')!;
    const groesse = v.katalog.abschnitte.find(a => a.id === 'A')!.fragen.find(f => f.feld === 'groesse')!;
    const antworten: CheckSitzung['antworten'] = {};
    // Jede Frage bekommt vergiftete freie Texte; die Profilfragen dazu eine echte Auswahl.
    for (const ab of v.katalog.abschnitte) for (const f of ab.fragen) antworten[f.id] = { ...(f.optionen?.[0] ? { optionIds: [f.optionen[0].id] } : {}), freitext: GIFT, optionText: GIFT, anmerkung: GIFT, belegVon: GIFT };
    antworten[a1.id] = { optionIds: [sonstige.id], optionText: GIFT, zusatz: true, anmerkung: GIFT };
    antworten[groesse.id] = { optionIds: [groesse.optionen![1].id], anmerkung: GIFT };
    const s: CheckSitzung = {
      id: 'cs-1', vorlage: v.id, tokenHash: GIFT, gestartet: AM, geaendert: AM, quelle: 'homepage_hero', antworten, uebersprungen: [], kontaktStand: 'erfasst', umfang: 'kurz',
      kontakt: { vorname: GIFT, email: `${GIFT}@example.invalid`, firma: GIFT, telefon: GIFT, newsletterWunsch: false, hinweisFassung: '1', am: AM },
      ergebnis: { am: AM, gesamt: 46, stufe: 2, stufeName: 'Einsteiger', genauigkeit: 'vorlaeufig', dimensionen: { strategie: 55, ki: 40, automatisierung: 45, daten: 30, team: 60 }, lead: { punkte: 21, klasse: 'B' } },
      crm: { status: 'ok', am: AM, kontaktId: 'c-1', followUpId: 'fu-1' },
    };
    const f = checkFakten(v, s, { marke: 'Beispielmarke' })!;
    expect(JSON.stringify(f)).not.toContain(GIFT);
    expect(f).toMatchObject({ kanal: 'check', vorlage: 'innovations-check', art: 'kurz', genau: false, punkte: 46, stufe: 2, klasse: 'B', score: 21, hebel: 'Daten und Systeme', interesse: ['innovation'], branche: sonstige.text, mitarbeiter: groesse.optionen![1].text, startup: true, quelle: 'homepage_hero', marke: 'Beispielmarke' });
    // Und was daraus an Brevo ginge, auch nicht.
    expect(JSON.stringify(leadAbbilden(eingabe(leadFaktenSaeubern(f)!, { attribute: null })))).not.toContain(GIFT);
    // Ohne Lead, mit unbestätigter Adresse oder ohne Ergebnis: nichts.
    expect(checkFakten(v, { ...s, crm: { ...s.crm!, unbestaetigt: true } })).toBeNull();
    expect(checkFakten(v, { ...s, crm: { status: 'abgelehnt', am: AM } })).toBeNull();
    expect(checkFakten(v, { ...s, ergebnis: undefined })).toBeNull();
    // Ausführlich; ohne gemerkten Umfang entscheidet die Genauigkeit.
    expect(checkFakten(v, { ...s, umfang: 'lang' })!.art).toBe('ausfuehrlich');
    expect(checkFakten(v, { ...s, umfang: undefined, ergebnis: { ...s.ergebnis!, genauigkeit: 'genau' } })).toMatchObject({ art: 'ausfuehrlich', genau: true });
  });
  it('zweiter Check: Art = Kennung der Vorlage, die zwei Werte, Hebel = schwächste Säule, Interesse = der schwächere Wert', () => {
    const v = vorlageVon('sichtbarkeit-vertrieb')!;
    const s: CheckSitzung = {
      id: 'cs-2', vorlage: v.id, tokenHash: 'x', gestartet: AM, geaendert: AM, antworten: {}, uebersprungen: [], kontaktStand: 'erfasst',
      ergebnis: { am: AM, gesamt: 52, stufe: 2, stufeName: 'Auf dem Weg', genauigkeit: 'genau', dimensionen: {}, saeulen: { botschaft: 70, website: 60, reichweite: 62, organisation: 50, zahlen: 40, neukunden: 30 }, lead: { punkte: 22, klasse: 'B' } },
      crm: { status: 'ok', am: AM, kontaktId: 'c-2', followUpId: 'fu-2' },
    };
    const f = checkFakten(v, s)!;
    expect(f).toMatchObject({ art: 'sichtbarkeit-vertrieb', sichtbarkeit: 64, vertrieb: 40, hebel: 'Neukunden', interesse: ['vertrieb'] });
    expect(f).not.toHaveProperty('bereiche');
  });
});

// ── Server: Schalter, Probelauf, Ausgang, Senden, Vorschau ────────────────────────────────────────────────────────────────────────
describe('Server — Schalter, Probelauf, Senden gegen das nachgebaute Brevo', () => {
  let db: typeof import('@/lib/store/local-db');
  let api: typeof import('@/lib/brevo/api');
  let srv: typeof import('@/lib/brevo/lead-daten-server');
  let ausgang: typeof import('@/lib/brevo/ausgang-server');
  let fake: BrevoFake;
  const EINST = { stufen: {}, marketingWerte: [], gespraechTypen: [], nutzer: {}, newsletterListe: 14, anfragenListe: 20, formulare: { check: { liste: 15 } } };
  const NL = { kanal: 'newsletter', grundlage: 'einwilligung', erteiltAm: '2026-11-15', zeitpunkt: AM, erfasstVon: 'system', wortlaut: 'Ja, Newsletter.', belegRef: 'newsletter:nl-1' };
  const kontakt = (id: string, o: Record<string, unknown> = {}) => ({ id, vorname: 'Erika', nachname: 'Beispiel', email: `${id}@kunde.example.invalid`, firma: 'Beispiel GmbH', telefon: '0155 000 00 00', stufe: 'neu', aktivitaeten: [{ am: AM, art: 'notiz', text: GIFT, von: 'x' }], notiz: GIFT, privatNotiz: GIFT, ...o });
  const schalter = (an: Record<string, boolean>) => db.saveJson('brevo-einstellungen', { ...EINST, aenderungen: an });
  const netz = () => fake.aufrufe.map(a => `${a.methode} ${decodeURIComponent(a.pfad)}`);
  const roh = (name: string): string => {
    // Was auf der Platte steht, ist verschlüsselt — der Inhalt über die Datenschicht.
    return JSON.stringify(dbCache[name] ?? null);
  };
  const dbCache: Record<string, unknown> = {};
  const lesen = async (name: string) => { dbCache[name] = await db.loadJson(name); return dbCache[name] as Record<string, unknown> | null; };

  beforeAll(async () => {
    db = await import('@/lib/store/local-db');
    api = await import('@/lib/brevo/api');
    srv = await import('@/lib/brevo/lead-daten-server');
    ausgang = await import('@/lib/brevo/ausgang-server');
  });
  afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  beforeEach(async () => {
    for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
    db.leseCacheLeeren();
    vi.unstubAllEnvs();
    vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
    vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
    fake = brevoFake();
    fake.attribute = ATTRIBUTE;
    api._fetchSetzen(fake.fetch);
    await db.saveJson('kontakte', { kontakte: [
      kontakt('c-ok'), kontakt('c-nl', { einwilligungen: [NL] }), kontakt('c-sperre', { werbesperre: { seit: '2026-11-01', grund: 'Widerspruch' } }),
      kontakt('c-art18', { eingeschraenkt: { seit: '2026-11-01', grund: 'Antrag', von: 'x' } }), kontakt('c-sammel', { email: 'info@firma.example.invalid' }),
    ] });
    await schalter({});
  });

  it('alle Schalter aus → Probelauf: nur Kennungen, Feldnamen und Fakten — keine Adresse, kein Name; an Brevo geht nichts', async () => {
    expect(await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK })).toBe('probelauf');
    expect(await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK })).toBeNull(); // derselbe Vorgang: ein Nichts
    expect(netz()).toEqual([]);
    const p = (await lesen('brevo-probelauf')) as { eintraege: Record<string, { funktion: string; grund: string; kontaktId: string; felder: string[]; lead: LeadFakten }> };
    const e = Object.values(p.eintraege);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ funktion: 'leadCheck', grund: 'schalter-aus', kontaktId: 'c-ok', lead: { kanal: 'check', punkte: 46 } });
    expect(e[0].felder).toEqual(expect.arrayContaining(['VORNAME', 'LEADKANAL', 'CHECK_STUFE', 'CHECK_ART']));
    const text = roh('brevo-probelauf');
    for (const nie of ['Erika', 'Beispiel GmbH', 'kunde.example.invalid', '0155', GIFT]) expect(text).not.toContain(nie);
    expect(await db.loadJson('brevo-ausgang')).toBeNull();
    // Schalter an, aber Schreiben am Server aus → weiter Probelauf (mit dem anderen Grund).
    await schalter({ leadTermin: true });
    expect(await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'bu-1', fakten: bsp('Termin bestätigt') })).toBe('probelauf');
    expect(Object.values(((await lesen('brevo-probelauf')) as typeof p).eintraege).find(x => x.funktion === 'leadTermin')?.grund).toBe('schreiben-aus');
  });
  it('Brevo nicht eingerichtet → nichts, kein Bestand; Art. 18 → nichts, auch kein Probelauf; Werbesperre → nur als Sperre', async () => {
    vi.stubEnv('BREVO_API_KEY', '');
    expect(await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK })).toBeNull();
    expect(existsSync(path.join(ordner, 'brevo-probelauf.json'))).toBe(false);
    vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
    for (const f of leadBeispiele('2026-11-15')) expect(await srv.brevoLeadVormerken({ kontaktId: 'c-art18', kennung: 'x', fakten: f.fakten }), f.titel).toBeNull();
    for (const f of leadBeispiele('2026-11-15').filter(x => x.fakten.kanal !== 'sperre')) expect(await srv.brevoLeadVormerken({ kontaktId: 'c-sperre', kennung: 'x', fakten: f.fakten }), f.titel).toBeNull();
    expect(await db.loadJson('brevo-probelauf')).toBeNull();
    expect(await srv.brevoLeadVormerken({ kontaktId: 'c-sperre', kennung: 'c-sperre', fakten: bsp('Werbesperre gesetzt') })).toBe('probelauf');
    // Ohne Werbesperre gibt es keine „Sperre“.
    expect(await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'c-ok', fakten: bsp('Werbesperre gesetzt') })).toBeNull();
    expect(netz()).toEqual([]);
  });
  it('Schalter an + Schreiben an → Ausgang; der Lauf liest Attribute und Stand, setzt den Kontakt und sendet EIN Ereignis — danach nur noch Kennungen', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    await schalter({ leadCheck: true });
    expect(await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK })).toBe('ausgang');
    expect(await db.loadJson('brevo-probelauf')).toBeNull();
    expect(netz()).toEqual([]); // vormerken ohne Netz
    const r = await ausgang.ausgangSenden();
    expect(r).toMatchObject({ ok: true, gesendet: 1, gescheitert: 0 });
    expect(netz()).toEqual(['GET /contacts/attributes', 'GET /contacts/c-ok@kunde.example.invalid', 'POST /contacts', 'POST /events']);
    const k = fake.kontakteAngelegt[0] as { email: string; ext_id: string; attributes: Record<string, unknown>; listIds: number[] };
    expect(k).toMatchObject({ email: 'c-ok@kunde.example.invalid', ext_id: 'c-ok', updateEnabled: true, listIds: [15] });
    expect(k.attributes).toMatchObject({ VORNAME: 'Erika', SMS: '+491550000000', LEADKANAL: 10, STUFE: 2, CHECK_PUNKTE: 46, INTERESSE: ['Innovation'] });
    for (const n of NEU_NAMEN) expect(k.attributes).not.toHaveProperty(n);
    expect(fake.ereignisse).toHaveLength(1);
    expect(fake.ereignisse[0]).toMatchObject({ event_name: 'check_abgeschlossen', identifiers: { email_id: 'c-ok@kunde.example.invalid' } });
    // Nichts aus der Akte außer den benannten Feldern.
    expect(JSON.stringify(fake.aufrufe)).not.toContain(GIFT);
    const a = Object.values(((await lesen('brevo-ausgang')) as { auftraege: Record<string, Record<string, unknown>> }).auftraege)[0];
    expect(a).toMatchObject({ art: 'lead', status: 'gesendet', kontaktId: 'c-ok' });
    expect(a).not.toHaveProperty('lead');
    // Die Attribut-Liste liegt jetzt im Zwischenspeicher — der nächste Lauf fragt sie nicht noch einmal.
    expect(await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'bu-9', fakten: bsp('Termin bestätigt') })).toBe('probelauf'); // leadTermin ist aus
    await schalter({ leadCheck: true, leadTermin: true });
    expect(await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'bu-10', fakten: bsp('Termin bestätigt') })).toBe('ausgang');
    fake.aufrufe.length = 0;
    await ausgang.ausgangSenden({ jetzt: new Date(Date.now() + 5 * 60_000) });
    expect(netz()).toEqual(['GET /contacts/c-ok@kunde.example.invalid', 'POST /contacts', 'POST /events']);
  });
  it('legt man ein Feld in Brevo an, geht es nach „neu lesen“ mit; der Stand in Brevo wird nicht überschrieben', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    await schalter({ leadVorlage: true });
    fake.attribute = [...ATTRIBUTE, Z('VORLAGEN_ANZAHL'), T('VORLAGE_LETZTE')];
    fake.kontaktStand['c-ok@kunde.example.invalid'] = { attributes: { LEADKANAL: 1, LIFECYCLE: 'Kunde', VORLAGEN_ANZAHL: 4 } };
    await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'fu-7', fakten: bsp('Vorlage angefordert') });
    await ausgang.ausgangSenden();
    const k = fake.kontakteAngelegt[0] as { attributes: Record<string, unknown> };
    expect(k.attributes).toMatchObject({ VORLAGEN_ANZAHL: 5, VORLAGE_LETZTE: 'Beispiel-Vorlage', INTERESSE: ['Vertrieb'] });
    expect(k.attributes).not.toHaveProperty('LEADKANAL');
    expect(k.attributes).not.toHaveProperty('LIFECYCLE');
  });
  it('der Schalter gilt beim Senden noch einmal: aus → entfallen, nichts geht raus; Recht im Augenblick des Sendens', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    await schalter({ leadCheck: true, leadNachricht: true });
    await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK });
    await srv.brevoLeadVormerken({ kontaktId: 'c-nl', kennung: 'fu-1', fakten: bsp('Nachricht eingegangen') });
    await srv.brevoLeadVormerken({ kontaktId: 'c-sammel', kennung: 'fu-2', fakten: bsp('Nachricht eingegangen') });
    // Zwischen Vormerken und Senden: Check-Schalter aus, und die zweite Person widerspricht.
    await schalter({ leadNachricht: true });
    const kartei = (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!;
    await db.saveJson('kontakte', { kontakte: kartei.kontakte.map(k => (k.id === 'c-nl' ? { ...k, werbesperre: { seit: '2026-11-15', grund: 'Widerspruch' } } : k)) });
    const r = await ausgang.ausgangSenden();
    expect(r).toMatchObject({ gesendet: 0, entfallen: 3 });
    expect(netz().filter(x => x.startsWith('POST') || x.startsWith('PUT'))).toEqual([]);
    const gruende = Object.values(((await lesen('brevo-ausgang')) as { auftraege: Record<string, { grund?: string }> }).auftraege).map(a => a.grund).sort();
    expect(gruende).toEqual(['Werbesperre oder Art. 18', 'ohne Adresse', 'Änderung in Brevo nicht freigegeben']);
  });
  it('Abbruch nach dem Kontakt → der nächste Versuch sendet nur noch das Ereignis (kein doppeltes Zählen)', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    await schalter({ leadCheck: true });
    await srv.brevoAttributeLaden(); // Attribute schon im Zwischenspeicher
    fake.aufrufe.length = 0;
    await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK });
    // GET Kontakt (404 normal), POST /contacts ok, POST /events → 500.
    const echt = fake.fetch;
    let n = 0;
    api._fetchSetzen(async (u, init) => (String(u).endsWith('/events') && n++ === 0 ? new Response('{}', { status: 500 }) : echt(u, init)));
    const r1 = await ausgang.ausgangSenden();
    expect(r1).toMatchObject({ gesendet: 0, gescheitert: 0 });
    const offen = Object.values(((await lesen('brevo-ausgang')) as { auftraege: Record<string, Record<string, unknown>> }).auftraege)[0];
    expect(offen).toMatchObject({ status: 'offen', kontaktGesetzt: true, versuche: 1 });
    fake.aufrufe.length = 0;
    const r2 = await ausgang.ausgangSenden({ jetzt: new Date(Date.now() + 10 * 60_000) });
    expect(r2).toMatchObject({ gesendet: 1 });
    expect(netz()).toEqual(['POST /events']);
    expect(fake.kontakteAngelegt).toHaveLength(1);
  });
  it('Konflikt bei der Kennung (400) → einmal ohne ext_id und SMS; Newsletter nur mit Einwilligung mit vollem Nachweis', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    await schalter({ leadCheck: true, leadNewsletter: true });
    fake.extIdVergeben.add('c-ok');
    await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK });
    expect(await ausgang.ausgangSenden()).toMatchObject({ gesendet: 1 });
    const posts = fake.aufrufe.filter(a => a.methode === 'POST' && a.pfad === '/contacts').map(a => a.koerper as { ext_id?: string; attributes: Record<string, unknown> });
    expect(posts).toHaveLength(2);
    expect(posts[0].ext_id).toBe('c-ok');
    expect(posts[1]).not.toHaveProperty('ext_id');
    expect(posts[1].attributes).not.toHaveProperty('SMS');
    expect(posts[1].attributes).toMatchObject({ VORNAME: 'Erika', LEADKANAL: 10 });
    // Newsletter: ohne Einwilligung entfällt es; mit Einwilligung Liste 14 und der Vermerk für die spätere Abmeldung.
    await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'nl-0', fakten: bsp('Newsletter bestätigt') });
    await srv.brevoLeadVormerken({ kontaktId: 'c-nl', kennung: 'nl-1', fakten: bsp('Newsletter bestätigt') });
    fake.kontakteAngelegt.length = 0;
    expect(await ausgang.ausgangSenden({ jetzt: new Date(Date.now() + 5 * 60_000) })).toMatchObject({ gesendet: 1, entfallen: 1 });
    expect(fake.kontakteAngelegt).toHaveLength(1);
    expect(fake.kontakteAngelegt[0]).toMatchObject({ email: 'c-nl@kunde.example.invalid', listIds: [14], attributes: { OPTIN_DATUM: '2026-11-15', 'DOUBLE_OPT-IN': 1, KONTAKTBASIS: 5 } });
    expect(JSON.stringify(await db.loadJson('brevo-newsletter-liste'))).toContain('c-nl');
  });
  it('Werbesperre: nur Feld und Ereignis für einen Kontakt, den Brevo kennt — nie anlegen', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    await schalter({ leadSperre: true });
    await srv.brevoLeadVormerken({ kontaktId: 'c-sperre', kennung: 'c-sperre', fakten: bsp('Werbesperre gesetzt') });
    expect(await ausgang.ausgangSenden()).toMatchObject({ gesendet: 0, entfallen: 1 }); // Brevo kennt die Adresse nicht
    expect(fake.ereignisse).toHaveLength(0);
    expect(fake.kontakteAngelegt).toHaveLength(0);
    fake.kontaktStand['c-sperre@kunde.example.invalid'] = { attributes: { LIFECYCLE: 3 } };
    await db.saveJson('brevo-ausgang', null);
    db.leseCacheLeeren();
    await srv.brevoLeadVormerken({ kontaktId: 'c-sperre', kennung: 'c-sperre', fakten: bsp('Werbesperre gesetzt') });
    expect(await ausgang.ausgangSenden({ jetzt: new Date(Date.now() + 5 * 60_000) })).toMatchObject({ gesendet: 1 });
    expect(fake.kontaktAenderungen).toEqual([{ email: 'c-sperre@kunde.example.invalid', koerper: { attributes: { WERBESPERRE: true, LIFECYCLE: 9 } } }]);
    expect(fake.ereignisse).toHaveLength(1);
    expect(fake.kontakteAngelegt).toHaveLength(0);
  });
  it('Vorschau: je Kanal ein Beispiel mit den Körpern für Brevo, die fehlenden Felder, echte Probelauf-Einträge mit maskierter Adresse — sendet nichts', async () => {
    await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK });
    await srv.brevoLeadVormerken({ kontaktId: 'c-nl', kennung: 'fu-1', fakten: bsp('Vorlage angefordert') });
    // Nach dem Vormerken eingeschränkt → die Vorschau zeigt für diese Person nichts mehr.
    const kartei = (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!;
    await db.saveJson('kontakte', { kontakte: kartei.kontakte.map(k => (k.id === 'c-nl' ? { ...k, eingeschraenkt: { seit: '2026-11-15', grund: 'Antrag', von: 'x' } } : k)) });
    const v = await srv.leadVorschauLaden();
    expect(v.eingerichtet).toBe(true);
    expect(v.schreiben).toBe(false);
    expect(v.kanaele.every(k => k.an === false)).toBe(true);
    expect(v.attribute?.anzahl).toBe(ATTRIBUTE.length);
    expect(v.felder.fehlt.map(f => f.name).sort()).toEqual([...NEU_NAMEN].sort());
    for (const k of LEAD_KANAELE) {
      const b = v.beispiele.filter(x => x.kanal === k);
      expect(b.length, k).toBeGreaterThan(0);
      for (const x of b) { expect(x.abbild?.ereignis.event_name).toBeTruthy(); expect(x.abbild!.felder.some(f => f.status === 'gesendet')).toBe(true); }
    }
    expect(v.probelaufGesamt).toBe(2);
    const ok = v.probelauf.find(x => x.abbild)!;
    expect(ok.abbild!.kontakt!.email).not.toContain('c-ok@');
    expect(ok.abbild!.kontakt!.email).toContain('*');
    expect(ok.abbild!.kontakt).toMatchObject({ ext_id: 'c-ok', attributes: { VORNAME: 'Erika', LEADKANAL: 10 } });
    expect(v.probelauf.find(x => x.entfaellt)?.entfaellt).toContain('Art. 18');
    expect(JSON.stringify(v)).not.toContain(GIFT);
    // Nur gelesen (die Attribut-Liste) — nichts geschrieben, kein Kontakt abgefragt.
    expect(netz()).toEqual(['GET /contacts/attributes']);
    // Ohne Brevo: die Vorschau rechnet nach Plan.
    vi.stubEnv('BREVO_API_KEY', '');
    await db.saveJson('brevo-attribute', null); db.leseCacheLeeren();
    const plan = await srv.leadVorschauLaden();
    expect(plan).toMatchObject({ eingerichtet: false, attribute: null });
    expect(plan.beispiele).toHaveLength(leadBeispiele('2026-11-15').length);
  });
  it('Einhänger: Werbesperre in der Kartei → Probelauf „leadSperre“ neben der vorhandenen Sperre; unter „Rückmeldung aus Brevo“ nichts', async () => {
    const { aendereKontakte } = await import('@/lib/crm/kartei-schreiben');
    const { ohneBrevoSpiegel } = await import('@/lib/brevo/aenderung-freigabe');
    const sperren = (id: string) => aendereKontakte(cur => ({ ...cur!, kontakte: cur!.kontakte.map(k => (k.id === id ? { ...k, werbesperre: { seit: '2026-11-15', grund: 'Widerspruch' } } : k)) }));
    await sperren('c-ok');
    const p = (await lesen('brevo-probelauf')) as { eintraege: Record<string, { funktion: string; kontaktId: string; felder: string[] }> };
    const fuer = Object.values(p.eintraege).filter(x => x.kontaktId === 'c-ok').map(x => x.funktion).sort();
    expect(fuer).toEqual(['leadSperre', 'sperre']);
    expect(Object.values(p.eintraege).find(x => x.funktion === 'leadSperre')!.felder).toEqual(['WERBESPERRE', 'LIFECYCLE']);
    await ohneBrevoSpiegel(() => sperren('c-nl'));
    expect(Object.values(((await lesen('brevo-probelauf')) as typeof p).eintraege).filter(x => x.kontaktId === 'c-nl')).toEqual([]);
  });
  it('Einhänger Check: Sitzung mit Ergebnis und Lead → Probelauf „leadCheck“; je Genauigkeit einmal', async () => {
    const v = vorlageVon('innovations-check')!;
    const s: CheckSitzung = {
      id: 'cs-77', vorlage: v.id, tokenHash: 'x', gestartet: AM, geaendert: AM, antworten: {}, uebersprungen: [], kontaktStand: 'erfasst', umfang: 'kurz',
      ergebnis: { am: AM, gesamt: 40, stufe: 2, stufeName: 'Einsteiger', genauigkeit: 'vorlaeufig', dimensionen: { strategie: 50, daten: 30 }, lead: { punkte: 19, klasse: 'B' } },
      crm: { status: 'ok', am: AM, kontaktId: 'c-ok', followUpId: 'fu-1' },
    };
    await db.saveJson('check-sitzungen', { sitzungen: [s] });
    const { leadAusCheck } = await import('@/lib/brevo/lead-quellen');
    await leadAusCheck('cs-77'); await leadAusCheck('cs-77');
    const p1 = (await lesen('brevo-probelauf')) as { eintraege: Record<string, { funktion: string; lead: { genau: boolean } }> };
    expect(Object.values(p1.eintraege)).toHaveLength(1);
    await db.saveJson('check-sitzungen', { sitzungen: [{ ...s, ergebnis: { ...s.ergebnis!, genauigkeit: 'genau', gesamt: 55, stufe: 3 } }] });
    await leadAusCheck('cs-77');
    const p2 = (await lesen('brevo-probelauf')) as typeof p1;
    expect(Object.values(p2.eintraege).map(x => x.lead.genau).sort()).toEqual([false, true]);
    // Unbestätigte Adresse: nichts.
    await db.saveJson('brevo-probelauf', null); db.leseCacheLeeren();
    await db.saveJson('check-sitzungen', { sitzungen: [{ ...s, crm: { ...s.crm!, unbestaetigt: true } }] });
    await leadAusCheck('cs-77');
    expect(await db.loadJson('brevo-probelauf')).toBeNull();
  });
  it('Einhänger Termin: „abgesagt“ nur, wenn für die Buchung „bestätigt“ gemeldet wurde', async () => {
    const { leadAusTermin } = await import('@/lib/brevo/lead-quellen');
    const zahl = async () => Object.keys(((await db.loadJson<{ eintraege: Record<string, unknown> }>('brevo-probelauf'))?.eintraege) ?? {}).length;
    await leadAusTermin({ kontaktId: 'c-ok', buchungId: 'bu-1', status: 'abgesagt', start: '2026-11-20T10:00:00', titel: 'Erstgespräch', nurNachBestaetigt: true });
    expect(await zahl()).toBe(0);
    await leadAusTermin({ kontaktId: 'c-ok', buchungId: 'bu-1', status: 'bestaetigt', start: '2026-11-20T10:00:00', titel: 'Erstgespräch' });
    await leadAusTermin({ kontaktId: 'c-ok', buchungId: 'bu-1', status: 'abgesagt', start: '2026-11-20T10:00:00', titel: 'Erstgespräch', nurNachBestaetigt: true });
    const p = (await db.loadJson<{ eintraege: Record<string, { lead: { status: string; datum: string; art: string } }> }>('brevo-probelauf'))!;
    expect(Object.values(p.eintraege).map(x => x.lead.status).sort()).toEqual(['abgesagt', 'bestaetigt']);
    expect(Object.values(p.eintraege)[0].lead).toMatchObject({ datum: '2026-11-20', art: 'Erstgespräch' });
    // Andere Buchung: keine Absage ohne ihre Bestätigung.
    await leadAusTermin({ kontaktId: 'c-ok', buchungId: 'bu-2', status: 'abgesagt', start: '2026-11-21T10:00:00', nurNachBestaetigt: true });
    expect(await zahl()).toBe(2);
  });
  it('Art. 17: Probelauf- und Ausgang-Einträge der Person fallen weg (die vorhandenen Wege kennen die Lead-Einträge)', async () => {
    await srv.brevoLeadVormerken({ kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK });
    const { probelaufOhne } = await import('@/lib/brevo/aenderung-freigabe');
    const r = probelaufOhne(await db.loadJson('brevo-probelauf'), ['c-ok']);
    expect(r.n).toBe(1);
    const { ausgangOhneKontakt, auftragNeu, auftragAblegen, ausgangLeer } = await import('@/lib/brevo/ausgang');
    const a = auftragNeu({ art: 'lead', kontaktId: 'c-ok', kennung: 'cs-1', fakten: CHECK }, AM)!;
    expect(a.lead).toMatchObject({ kanal: 'check' });
    expect(ausgangOhneKontakt(auftragAblegen(ausgangLeer(), a).bestand, ['c-ok']).n).toBe(1);
    // Ungültige Fakten ergeben keinen Auftrag.
    expect(auftragNeu({ art: 'lead', kontaktId: 'c-ok', kennung: 'x', fakten: { kanal: 'vorlage' } as unknown as LeadFakten }, AM)).toBeNull();
  });
});

describe('Route GET /api/brevo?nur=lead-daten', () => {
  afterAll(async () => { (await import('@/lib/brevo/api'))._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });
  it('nur volle Mitglieder per Sitzung — Dienstweg, fremder Haushalt und ohne Sitzung 403; die Antwort sendet nichts', async () => {
    const db = await import('@/lib/store/local-db');
    const api = await import('@/lib/brevo/api');
    for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
    db.leseCacheLeeren();
    vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
    vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
    const fake = brevoFake(); fake.attribute = ATTRIBUTE; api._fetchSetzen(fake.fetch);
    const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', haushalt?: string) =>
      ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, ...(haushalt ? { haushalt } : {}) });
    await db.saveJson('konten', { konten: [konto('k1', 'inhaberin', 'inhaber', 'test-haus'), konto('k3', 'fremd', 'mitglied', 'anderer-haus')], einladungen: [] });
    const route = await import('../app/api/brevo/route') as { GET: (r: Request) => Promise<Response> };
    const get = (kopf: Record<string, string>) => route.GET(new Request('http://localhost/api/brevo?nur=lead-daten', { headers: kopf }));
    const koepfe: Record<string, string>[] = [{}, { 'x-make-user': 'fremd' }, { 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', 'x-make-person': 'inhaberin' }];
    for (const kopf of koepfe) {
      const r = await get(kopf);
      expect(r.status).toBe(403);
      expect(await r.text()).not.toContain('beispiele');
    }
    const r = await get({ 'x-make-user': 'inhaberin' });
    expect(r.status).toBe(200);
    const text = await r.text();
    expect(text).not.toContain(FAKE_SCHLUESSEL);
    const j = JSON.parse(text);
    expect(j.beispiele.length).toBe(leadBeispiele('2026-11-15').length);
    expect(j.kanaele.every((k: { an: boolean }) => k.an === false)).toBe(true);
    expect(fake.aufrufe.every(a => a.methode === 'GET')).toBe(true);
    // Auch die Datei der Platte nennt keine Vorgabe-Werte als Klartext-Personendaten: nur Namen der Attribute.
    expect(readFileSync(path.join(ordner, 'brevo-attribute.json'), 'utf8')).not.toContain('VORNAME');
  });
});

it('Vorgabe-Werte: jeder Wert-Schlüssel des Plans wird von einem Kanal benutzt oder ist eine Stufe', () => {
  const benutzt = new Set<string>();
  for (const b of leadBeispiele('2026-11-15')) for (const w of leadWerte(b.fakten, BEISPIEL_KONTAKT, { owner: 'x' })) for (const s of (Array.isArray(w.wahl) ? w.wahl : w.wahl ? [w.wahl] : [])) benutzt.add(s);
  for (const k of Object.keys(LEAD_WERTE_VORGABE)) expect(benutzt.has(k) || k.startsWith('stufe.') || k === 'interesse.gastro', k).toBe(true);
});
