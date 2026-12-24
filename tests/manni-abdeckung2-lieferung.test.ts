// ─── Manni bedient die Lieferung (19.12., MANNI_ABDECKUNG.md › Runde 2 › L) ─────────────────────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, KEIN Netz: `fetch` wirft für jede Adresse und zählt mit — am Ende steht 0
// (Brevo und das Modell werden nie erreicht: Analyse-Läufe mit Kosten und „Projekt starten“ werden nur bis zur Karte bzw. zur Ablehnung geprüft).
// Geprüft je Fähigkeit aus lib/manni/aktionen/lieferung.ts:
//   · Katalog: Route im Routen-Register und freigeschaltet, Kennungen im Gleichlauf mit den Quellen, nichts Persönliches.
//   · Modus: im Modus Privat entsteht für KEINE dieser Aktionen eine Karte; fremder Haushalt bekommt nichts.
//   · Karte statt Direktwirkung: vorbereiten schreibt nichts, erst das Ja über die Route der Oberfläche.
//   · Geld/außen/Löschen/Freigaben nie ohne Sitzung; Stand-Konflikt → 409, nichts geändert.
//   · `lieferung_lage` Teile: nur Business, nur Haushalt, Kopfzeile ohne Titel.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-abdeckung2-lieferung-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-abdeckung2-lieferung', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  for (const k of ['MAKE_OS_DATEN_SCHLUESSEL', 'BREVO_API_KEY', 'BREVO_SCHREIBEN', 'ANTHROPIC_API_KEY']) delete process.env[k];
  return o;
});

import { AKTION, aktionPruefen, nurMitSitzung, nurPerKlick } from '@/lib/manni/aktionen';
import { AKTIONEN_LIEFERUNG, ANALYSE_AGENT_IDS, DOSSIER_ABSCHNITTE, AUSSAGE_ARTEN, BAUSTEIN_ARTEN_IDS, RITUAL_RHYTHMEN_IDS, POSITIONIERUNG_FELDER_IDS } from '@/lib/manni/aktionen/lieferung';
import { AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_WERKZEUG, AKTION_NUR_BUSINESS, MANNI_STAPEL_ART, aktionAusfuehren } from '@/lib/manni/aktion-werkzeug';
import { LIEFERUNG_WERKZEUGE, LIEFERUNG_LAGE, LIEFERUNG_NUR_BUSINESS, LIEFERUNG_WERKZEUG_DEFS } from '@/lib/manni/lieferung-werkzeuge';
import { LIEFERUNG_TEILE, treppeText, analyseText, neukundenText } from '@/lib/manni/lieferung-lesen';
import { ROUTEN_REGISTER, registerSchluesselFuer } from '@/lib/zugang/routen-register';
import { kontenSaeen } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
let netz = 0;
const altesFetch = globalThis.fetch;
const KARTE = `bg-${'a1b2c3d4'.repeat(2)}`;

afterAll(async () => {
  globalThis.fetch = altesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten?.();
  rmSync(ordner, { recursive: true, force: true });
});

/** Gültige Mindest-Eingabe je Aktion — für „im Modus Privat nie“ und die Prüfung der Anfrage-Körper. */
const GUELTIG: Record<string, Record<string, unknown>> = {
  treppe_lieferobjekt: { mandat: 'm-1', was: 'Beispiel-Konzept', erledigt: true },
  treppe_fortschritt: { mandat: 'm-1', schritt: 'Abstimmung', schrittDatum: '2027-01-15' },
  treppe_positionierung: { claim: 'Beispiel-Claim' },
  treppe_report_gesendet: { mandat: 'm-1' },
  report_erstellen: { mandat: 'm-1' },
  dossier_anlegen: { mandat: 'm-1' },
  dossier_eingaben: { mandat: 'm-1', branche: 'Software' },
  dossier_abwaegung: { mandat: 'm-1', zweck: 'Zweck A', erforderlichkeit: 'Erforderlich B', abwaegung: 'Abwägung C', schutz: 'Schutz D' },
  dossier_f1: { mandat: 'm-1', umfang: 'a0, a1' },
  dossier_lauf_uebernehmen: { mandat: 'm-1', lauf: 'al-test', abschnitte: 'unternehmen, diagnose' },
  dossier_lauf_verwerfen: { mandat: 'm-1', lauf: 'al-test' },
  dossier_pruefen: { mandat: 'm-1' },
  dossier_ueberstimmen: { mandat: 'm-1', index: 0, grund: 'Ist hier bewusst so gewollt.' },
  dossier_f2: { mandat: 'm-1' },
  dossier_aussage: { mandat: 'm-1', abschnitt: 'markt', text: 'Der Markt wächst.', art: 'hypothese', url: 'https://presse.example/markt' },
  dossier_aussage_entfernen: { mandat: 'm-1', abschnitt: 'markt', id: 'da-test' },
  analyse_starten: { mandat: 'm-1', agent: 'a1', bestaetigtCent: 45 },
  tiefenbericht_starten: { mandat: 'm-1', bestaetigtCent: 300 },
  analyse_abbrechen: { mandat: 'm-1', lauf: 'al-test' },
  wirkungsbericht_erstellen: { mandat: 'm-1' },
  wirkungsbericht_fuer_mail: { mandat: 'm-1' },
  fallstudie_entwurf: { mandat: 'm-1' },
  baustein_anlegen: { art: 'checkliste', titel: 'Beispiel-Checkliste' },
  baustein_aendern: { id: 'fb-test', titel: 'Neuer Titel' },
  baustein_geprueft: { id: 'fb-test', art: 'urheber' },
  ritual_anlegen: { titel: 'Wochenrunde', rhythmus: 'woche' },
  produkt_ablauf_zuordnen: { produkt: 'l-1', vorlage: 'fp-test' },
  lieferung_einstellungen: { willkommenStunden: 48 },
  onboarding_aus: { mandat: 'm-1', aus: true },
  analyse_zusatz: { agent: 'a1', text: 'Achte besonders auf den Vertrieb.' },
  neukunde_projekt_starten: { id: KARTE },
  neukunde_verwerfen: { id: KARTE },
  // 24.12. (Ausbau mt): Personenteil des Dossiers — Einzelheiten in tests/manni-ausbau-mt.test.ts.
  mandat_person_pruefen: { mandat: 'm-1', karte: 'pk-1' },
  mandat_person_art14: { mandat: 'm-1', karte: 'pk-1', gegebenAm: '2027-01-10', wie: 'mail' },
  mandat_person_verknuepfen: { mandat: 'm-1', karte: 'pk-1', kontakt: 'c-test' },
};

describe('Katalog Lieferung', () => {
  it('jede Aktion: Route im Register mit Methode, freigeschaltet, Bereich prozesse, Lese-Werkzeug, gültige Mindest-Eingabe', () => {
    expect(AKTIONEN_LIEFERUNG.length).toBe(Object.keys(GUELTIG).length);
    for (const a of AKTIONEN_LIEFERUNG) {
      expect(AKTION.get(a.id), a.id).toBe(a);
      const eintrag = ROUTEN_REGISTER[registerSchluesselFuer(a.route)!];
      expect(JSON.stringify(eintrag), `${a.id}: ${a.methode} ${a.route}`).toContain(a.methode);
      expect(AKTION_ROUTEN[a.route], a.id).toBeTypeOf('function');
      expect(a.bereich, a.id).toBe('prozesse');
      expect(a.liestAus, a.id).toBe(LIEFERUNG_LAGE);
      const p = aktionPruefen(a.id, GUELTIG[a.id]);
      expect(p.ok, `${a.id}: ${p.ok ? '' : p.fehler}`).toBe(true);
      if (p.ok) expect(a.vorschau(p.felder)).not.toMatch(/undefined|\[object/);
    }
  });

  it('Geld, außen, Löschen und Freigaben mit Gewicht — nur der Klick aus der eigenen Sitzung; der Rest intern', () => {
    const w = (art: string) => AKTIONEN_LIEFERUNG.filter(a => a.wirkung === art).map(a => a.id).sort();
    expect(w('geld')).toEqual(['analyse_starten', 'neukunde_projekt_starten', 'tiefenbericht_starten']);
    expect(w('aussen')).toEqual(['treppe_report_gesendet']);
    expect(w('loeschen')).toEqual(['dossier_aussage_entfernen', 'neukunde_verwerfen']);
    const klick = AKTIONEN_LIEFERUNG.filter(a => a.wirkung === 'intern' && a.freigabe === 'klick').map(a => a.id).sort();
    expect(klick).toEqual(['baustein_geprueft', 'dossier_f1', 'dossier_f2', 'dossier_lauf_verwerfen', 'dossier_ueberstimmen']);
    for (const id of [...w('geld'), ...w('aussen'), ...w('loeschen'), ...klick]) { expect(nurMitSitzung(AKTION.get(id)!), id).toBe(true); expect(nurPerKlick(AKTION.get(id)!), id).toBe(true); }
    // Kosten stehen als Betrag an der Karte; Löschen sagt, was und dass es nicht rückholbar ist.
    expect(AKTION.get('analyse_starten')!.vorschau({ mandat: 'm-1', agent: 'a1', bestaetigtCent: 45 })).toMatch(/A1.*m-1.*bestätigt bis 0,45\s€/);
    expect(AKTION.get('tiefenbericht_starten')!.vorschau({ mandat: 'm-1', bestaetigtCent: 300 })).toMatch(/3,00\s€.*Leseteil/);
    expect(AKTION.get('dossier_aussage_entfernen')!.vorschau({ mandat: 'm-1', abschnitt: 'markt', id: 'da-1' })).toMatch(/LÖSCHT 1 Aussage.*nicht rückholbar/);
    expect(AKTION.get('neukunde_verwerfen')!.vorschau({ id: KARTE })).toMatch(/VERWIRFT 1 Karte.*nicht rückholbar/);
    expect(AKTION.get('neukunde_projekt_starten')!.vorschau({ id: KARTE })).toMatch(/Mandat, Liquiplan-Posten/);
    // Rechtliches: nie eine Bewertung, immer der Hinweis.
    for (const id of ['dossier_abwaegung', 'baustein_geprueft']) expect(AKTION.get(id)!.beschreibung, id).toMatch(/keine Rechtsberatung/i);
  });

  it('Kennungen laufen gleich mit den Quellen', async () => {
    const l = await import('@/lib/fulfillment/lesen');
    const t = await import('@/lib/crm/treppe-daten');
    expect([...ANALYSE_AGENT_IDS]).toEqual([...l.ANALYSE_AGENTEN]);
    expect([...DOSSIER_ABSCHNITTE]).toEqual([...l.ABSCHNITT_IDS]);
    expect([...BAUSTEIN_ARTEN_IDS]).toEqual([...l.BAUSTEIN_ARTEN]);
    expect([...RITUAL_RHYTHMEN_IDS]).toEqual([...l.RITUAL_RHYTHMEN]);
    expect([...POSITIONIERUNG_FELDER_IDS]).toEqual([...t.POSITIONIERUNG_FELDER]);
    expect([...AUSSAGE_ARTEN]).toEqual(['fakt', 'schaetzung', 'hypothese']);
    // Das Lese-Werkzeug bietet genau die Teile an, die das Schema nennt.
    const schema = LIEFERUNG_WERKZEUG_DEFS.find(d => d.name === LIEFERUNG_LAGE)!.input_schema.properties as unknown as Record<string, { enum?: string[] }>;
    expect(schema.teil.enum).toEqual([...LIEFERUNG_TEILE]);
  });

  it('nichts Persönliches, keine Adresse als Literal (nur über WEG)', () => {
    for (const d of ['lib/manni/aktionen/lieferung.ts', 'lib/manni/lieferung-lesen.ts']) {
      const roh = readFileSync(d, 'utf8');
      expect(roh, d).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation/i);
      expect(roh, d).not.toMatch(/['"`]\/os\//);
    }
  });

  it('Anfrage-Körper wie die Oberfläche', () => {
    const k = 'mk-0000';
    const an = (id: string, f: Record<string, unknown>, stand?: string) => AKTION.get(id)!.anfrage(f, k, stand);
    expect(an('treppe_lieferobjekt', { mandat: 'm-1', was: 'X', erledigt: false })).toEqual({ ops: [{ op: 'lieferobjekt', mandatId: 'm-1', was: 'X', erledigt: false }] });
    expect(an('treppe_fortschritt', { mandat: 'm-1', stufe: 'ts-1', schritt: 'A', schrittDatum: '2027-01-15' }, 'st')).toEqual({ ops: [{ op: 'kunde', mandatId: 'm-1', felder: { stufeId: 'ts-1', naechster: { text: 'A', datum: '2027-01-15' } }, stand: 'st' }] });
    expect(an('treppe_fortschritt', { mandat: 'm-1', schrittWeg: true }, 'st')).toEqual({ ops: [{ op: 'kunde', mandatId: 'm-1', felder: { naechster: null }, stand: 'st' }] });
    expect(an('treppe_positionierung', { claim: 'C' }, 'st')).toEqual({ ops: [{ op: 'positionierung', felder: { claim: 'C' }, stand: 'st' }] });
    expect(an('treppe_report_gesendet', { mandat: 'm-1' })).toEqual({ ops: [{ op: 'report-gesendet', mandatId: 'm-1' }] });
    expect(an('report_erstellen', { mandat: 'm-1' })).toEqual({ aktion: 'erstellen', mandatId: 'm-1', anfrageId: k });
    expect(an('dossier_anlegen', { mandat: 'm-1' })).toEqual({ aktion: 'anlegen', mandatId: 'm-1' });
    expect(an('dossier_anlegen', { mandat: 'm-1', domains: 'a.example, b.example' })).toEqual({ aktion: 'anlegen', mandatId: 'm-1', eingaben: { domains: ['a.example', 'b.example'] } });
    expect(an('dossier_f1', { mandat: 'm-1', umfang: 'a0, a4', funktionen: 'Leitung Vertrieb; Leitung Einkauf', wie: 'mail' }, 'st')).toEqual({ aktion: 'f1', mandatId: 'm-1', stand: 'st', umfang: ['a0', 'a4'], funktionen: ['Leitung Vertrieb', 'Leitung Einkauf'], wie: 'mail' });
    expect(an('dossier_lauf_uebernehmen', { mandat: 'm-1', lauf: 'al-1', abschnitte: 'markt, diagnose' }, 'st')).toEqual({ aktion: 'uebernehmen', mandatId: 'm-1', stand: 'st', laufId: 'al-1', abschnitte: ['markt', 'diagnose'] });
    expect(an('dossier_ueberstimmen', { mandat: 'm-1', index: 2, grund: 'Bewusst so gewollt.' }, 'st')).toEqual({ aktion: 'ueberstimmen', mandatId: 'm-1', stand: 'st', index: 2, grund: 'Bewusst so gewollt.' });
    expect(an('dossier_aussage_entfernen', { mandat: 'm-1', abschnitt: 'markt', id: 'da-1' }, 'st')).toEqual({ aktion: 'aussage-entfernen', mandatId: 'm-1', stand: 'st', abschnitt: 'markt', id: 'da-1' });
    expect(an('analyse_starten', { mandat: 'm-1', agent: 'a1', bestaetigtCent: 45 })).toEqual({ aktion: 'starten', mandatId: 'm-1', agent: 'a1', bestaetigtCent: 45, anfrageId: k });
    expect(an('tiefenbericht_starten', { mandat: 'm-1', bestaetigtCent: 300, frage: 'Wie?' })).toEqual({ aktion: 'tiefenbericht', mandatId: 'm-1', bestaetigtCent: 300, anfrageId: k, frage: 'Wie?' });
    expect(an('analyse_abbrechen', { mandat: 'm-1', lauf: 'al-1' })).toEqual({ aktion: 'abbrechen', mandatId: 'm-1', laufId: 'al-1' });
    expect(an('wirkungsbericht_erstellen', { mandat: 'm-1', zitat: 'Top.', zitatEinwilligungAm: '2026-12-01', zitatWie: 'per Mail' })).toEqual({ aktion: 'erstellen', mandatId: 'm-1', zitat: { text: 'Top.', einwilligungAm: '2026-12-01', wie: 'per Mail' } });
    expect(an('fallstudie_entwurf', { mandat: 'm-1' })).toEqual({ aktion: 'fallstudie', mandatId: 'm-1' });
    expect(an('baustein_anlegen', { art: 'mail', titel: 'T', tags: 'willkommen, du' })).toEqual({ ops: [{ op: 'baustein', eintrag: { art: 'mail', titel: 'T', tags: ['willkommen', 'du'] } }] });
    expect(an('baustein_aendern', { id: 'fb-1', kundeSichtbar: false }, 'st')).toEqual({ ops: [{ op: 'baustein', eintrag: { id: 'fb-1', kundeSichtbar: false }, stand: 'st' }] });
    expect(an('baustein_geprueft', { id: 'fb-1', art: 'recht', notiz: 'Geprüft durch die Kanzlei.' })).toEqual({ ops: [{ op: 'recht-geprueft', id: 'fb-1', notiz: 'Geprüft durch die Kanzlei.' }] });
    expect(an('ritual_anlegen', { titel: 'R', rhythmus: 'monat', agenda: 'Zahlen; Ausblick', teilnehmende: 'intern, entscheider' })).toEqual({ ops: [{ op: 'ritual', eintrag: { titel: 'R', rhythmus: 'monat', agenda: ['Zahlen', 'Ausblick'], teilnehmende: ['intern', 'entscheider'] } }] });
    expect(an('produkt_ablauf_zuordnen', { produkt: 'l-1', loesen: true })).toEqual({ ops: [{ op: 'zuordnung', leistungId: 'l-1', vorlageId: null }] });
    expect(an('lieferung_einstellungen', { nachsorgeTage: '90, 30' })).toEqual({ ops: [{ op: 'einstellungen', felder: { nachsorgeTage: [90, 30] } }] });
    expect(an('onboarding_aus', { mandat: 'm-1', aus: false })).toEqual({ ops: [{ op: 'onboarding-aus', mandatId: 'm-1', aus: false }] });
    expect(an('analyse_zusatz', { agent: 'a3', entfernen: true })).toEqual({ ops: [{ op: 'agent-zusatz', agent: 'a3', text: '' }] });
    expect(an('neukunde_projekt_starten', { id: KARTE, gesellschaft: 'ug' }, 'st')).toEqual({ aktion: 'starten', id: KARTE, stand: 'st', gesellschaft: 'ug' });
    expect(an('neukunde_verwerfen', { id: KARTE }, 'st')).toEqual({ aktion: 'verwerfen', id: KARTE, stand: 'st' });
  });
});

describe('Felder prüfen — nichts wird still verworfen oder gekürzt', () => {
  const nein = (id: string, f: Record<string, unknown>, muster: RegExp) => { const p = aktionPruefen(id, f); expect(p.ok, id).toBe(false); if (!p.ok) expect(p.fehler).toMatch(muster); };
  it('Treppe und Report', () => {
    nein('treppe_lieferobjekt', { mandat: 'm 1', was: 'X', erledigt: true }, /mandat/);
    nein('treppe_lieferobjekt', { mandat: 'm-1', was: 'x'.repeat(161), erledigt: true }, /höchstens 160/);
    nein('treppe_fortschritt', { mandat: 'm-1' }, /Nichts zu ändern/);
    nein('treppe_fortschritt', { mandat: 'm-1', schritt: 'A' }, /Datum/);
    nein('treppe_fortschritt', { mandat: 'm-1', schritt: 'A', schrittDatum: '2027-01-15', schrittWeg: true }, /nicht beides/);
    nein('treppe_positionierung', {}, /Nichts zu ändern/);
    nein('report_erstellen', {}, /mandat/);
  });
  it('Dossier und Analyse', () => {
    nein('dossier_eingaben', { mandat: 'm-1' }, /Nichts zu ändern/);
    nein('dossier_abwaegung', { mandat: 'm-1', zweck: 'A' }, /Es fehlt/);
    nein('dossier_f1', { mandat: 'm-1', umfang: 'a0, zz' }, /umfang/);
    nein('dossier_lauf_uebernehmen', { mandat: 'm-1', lauf: 'al-1', abschnitte: 'alles' }, /abschnitte/);
    nein('dossier_ueberstimmen', { mandat: 'm-1', index: 0, grund: 'kurz' }, /mindestens 10/);
    nein('dossier_ueberstimmen', { mandat: 'm-1', index: 1.5, grund: 'Lang genug hier.' }, /index/);
    nein('dossier_aussage', { mandat: 'm-1', abschnitt: 'recht', text: 'T', art: 'fakt', url: 'https://presse.example/a' }, /abschnitt/);
    nein('dossier_aussage', { mandat: 'm-1', abschnitt: 'markt', text: 'T', art: 'fakt' }, /Es fehlt: url/);
    nein('dossier_aussage', { mandat: 'm-1', abschnitt: 'markt', text: 'T', art: 'fakt', url: 'ftp://x' }, /url/);
    nein('analyse_starten', { mandat: 'm-1', agent: 'tb', bestaetigtCent: 10 }, /agent/);
    nein('analyse_starten', { mandat: 'm-1', agent: 'a1' }, /bestaetigtCent/);
    nein('analyse_starten', { mandat: 'm-1', agent: 'a1', bestaetigtCent: -1 }, /bestaetigtCent/);
    nein('tiefenbericht_starten', { mandat: 'm-1', bestaetigtCent: 1.5 }, /bestaetigtCent/);
  });
  it('Wirkung, Bibliothek, Brevo', () => {
    nein('wirkungsbericht_erstellen', { mandat: 'm-1', zitat: 'Top.' }, /Einwilligung/);
    nein('baustein_anlegen', { art: 'video', titel: 'T' }, /art/);
    nein('baustein_aendern', { id: 'fb-1' }, /Nichts zu ändern/);
    nein('baustein_geprueft', { id: 'fb-1', art: 'recht' }, /notiz/);
    nein('ritual_anlegen', { titel: 'R', rhythmus: 'woche', dauerMin: 2 }, /dauerMin/);
    nein('ritual_anlegen', { titel: 'R', rhythmus: 'woche', teilnehmende: 'alle' }, /teilnehmende/);
    nein('produkt_ablauf_zuordnen', { produkt: 'l-1' }, /Entweder/);
    nein('lieferung_einstellungen', { willkommenStunden: 500 }, /willkommenStunden/);
    nein('lieferung_einstellungen', { nachsorgeTage: '30, x' }, /nachsorgeTage/);
    nein('analyse_zusatz', { agent: 'a1' }, /Entweder/);
    nein('neukunde_projekt_starten', { id: 'bg-kurz' }, /bg-/);
  });
});

describe('Ablauf über die Routen der Oberfläche', () => {
  let db: typeof import('@/lib/store/local-db');
  let sp: typeof import('@/lib/fulfillment/speicher');
  let gewonnenName = '';
  const vorbereiten = (aktion: string, felder: Record<string, unknown>, person: string | null = 'person-a', sicht?: 'privat' | 'business') =>
    AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion, felder }, 'http://test', person ?? undefined, sicht ? { sicht } as never : undefined).then(r => JSON.stringify(r));
  const karten = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni');
  const offen = async () => (await karten()).filter(v => v.status === 'offen');
  const karteZu = async (aktion: string, teil = '') => (await offen()).filter(v => v.eingabe.aktion === aktion && JSON.stringify(v.eingabe).includes(teil)).at(-1)!;
  const ja = (k: Vorschlag, sitzung = true, person = 'person-a') => MANNI_STAPEL_ART.freigeben(k, person, { sitzung });
  const treppe = async () => { const { ladeTreppe } = await import('@/lib/crm/treppe-server'); return ladeTreppe(); };
  const dossier = async (m = 'm-1') => (await sp.fulfillmentLesen('dossiers')).dossiers[m];
  const lage = (input: Record<string, unknown>, person: string | null = 'person-a', sicht?: 'privat' | 'business') =>
    LIEFERUNG_WERKZEUGE[LIEFERUNG_LAGE].lauf(input, 'http://test', person ?? undefined, sicht ? { sicht } : undefined).then(r => (typeof r === 'string' ? r : JSON.stringify(r)));
  const T0 = '2026-09-01T08:00:00.000Z';
  const mandat = (id: string, x: Record<string, unknown> = {}) => ({ id, kunde: 'Beispiel GmbH', firmaId: 'f-1', status: 'aktiv', kontaktIds: [], titel: 'Vertriebsaufbau', art: 'retainer', gesellschaft: 'ug', vertragUnterschrieben: true, verlaengerung: 'auto', honorar: { betrag: 0, basis: 'monat', netto: true }, ustSatz: 19, rechnungsrhythmus: 'monatlich', zahlungszielTage: 14, ziele: [], health: {}, leistungen: [], offen: [], geaendert: T0, ...x });

  beforeAll(async () => {
    globalThis.fetch = (async (url: unknown) => { netz++; throw new Error(`Netz im Test gesperrt: ${String(url).slice(0, 80)}`); }) as typeof fetch;
    await kontenSaeen();
    db = await import('@/lib/store/local-db');
    sp = await import('@/lib/fulfillment/speicher');
    await db.saveJson('crm', {
      firmen: [{ id: 'f-1', name: 'Beispiel GmbH', domain: 'beispiel-firma.example', branche: 'Software', stadt: 'Musterstadt', geaendert: T0 }],
      mandate: [mandat('m-1'), mandat('m-zwei', { titel: 'Zweites Mandat' })],
    });
    const { gewonnenBestand } = await import('@/lib/brevo/gewonnen');
    gewonnenName = gewonnenBestand(await (await import('@/lib/crm/sperrliste')).karteiHaushalt());
    await db.saveJson(gewonnenName, { karten: { [KARTE]: { id: KARTE, dealId: '6565a1b2c3d4e5f6a7b8c9d0', stufe: 'gewonnen', dealName: 'Beispiel-Deal', betrag: null, firma: { name: 'Beispiel GmbH' }, zustaendig: null, status: 'offen', erkanntAm: T0, geaendert: T0 } }, gesehen: {} });
  });

  it('Modus Privat: für KEINE Aktion des Pakets entsteht eine Karte; fremder Haushalt und ohne Person ebenso', async () => {
    for (const a of AKTIONEN_LIEFERUNG) expect(await vorbereiten(a.id, GUELTIG[a.id], 'person-a', 'privat'), a.id).toContain(AKTION_NUR_BUSINESS);
    expect(await vorbereiten('treppe_lieferobjekt', GUELTIG.treppe_lieferobjekt, 'gast')).toMatch(/Haushalt/);
    expect(await vorbereiten('dossier_anlegen', GUELTIG.dossier_anlegen, null)).toMatch(/Keine Person/);
    expect(await karten()).toHaveLength(0);
  });

  it('Geld, außen, Löschen, Freigaben: über den Dienstweg 403, ohne die Route zu treffen', async () => {
    for (const a of AKTIONEN_LIEFERUNG.filter(x => nurMitSitzung(x))) {
      const p = aktionPruefen(a.id, GUELTIG[a.id]);
      expect(p.ok && await aktionAusfuehren(a, p.felder, 'mk-test-0001', 'person-a', false, 'st'), a.id).toMatchObject({ status: 403 });
    }
    // Auch die internen Aktionen der Fulfillment-Routen laufen nie über den Dienstweg (Sicht hängt an der Adresse; die Route schreibt nur per Sitzung).
    const p = aktionPruefen('dossier_anlegen', GUELTIG.dossier_anlegen);
    expect(p.ok && await aktionAusfuehren(AKTION.get('dossier_anlegen')!, p.felder, 'mk-test-0002', 'person-a', false)).toMatchObject({ status: 403 });
    expect(await dossier()).toBeUndefined();
  });

  it('Leistungstreppe: Lieferobjekt abhaken → Karte → Ja; nächster Schritt mit Stand, Konflikt → 409', async () => {
    expect(await vorbereiten('treppe_lieferobjekt', { mandat: 'm-1', was: 'Beispiel-Konzept', erledigt: true })).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await treppe()).kunden['m-1']).toBeUndefined();
    const k = await karteZu('treppe_lieferobjekt');
    expect(await ja(k, true, 'person-b')).toMatchObject({ ok: false, status: 403 });
    // Über einen Kanal bzw. den Dienstweg schreibt die Treppe nie.
    expect(await ja(k, false)).toMatchObject({ ok: false });
    expect((await treppe()).kunden['m-1']).toBeUndefined();
    const r = await ja(k);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect((await treppe()).kunden['m-1'].erledigt.map(x => x.was)).toEqual(['Beispiel-Konzept']);

    // Nächster Schritt: der Stand des Fortschritts wird beim Vorbereiten festgehalten.
    expect(await vorbereiten('treppe_fortschritt', { mandat: 'm-1', schritt: 'Abstimmung mit dem Kunden', schrittDatum: '2027-01-15' })).toMatch(/NICHT AUSGEFÜHRT/);
    const f1 = await karteZu('treppe_fortschritt', 'Abstimmung');
    expect(typeof f1.eingabe.stand).toBe('string');
    // Inzwischen ändert jemand den Fortschritt (Häkchen zurück) — der Stand der Karte passt nicht mehr.
    await vorbereiten('treppe_lieferobjekt', { mandat: 'm-1', was: 'Beispiel-Konzept', erledigt: false });
    expect(await ja((await karteZu('treppe_lieferobjekt', 'false')))).toMatchObject({ ok: true });
    const konflikt = await ja(f1);
    expect(konflikt, JSON.stringify(konflikt)).toMatchObject({ ok: false, status: 409 });
    expect((await treppe()).kunden['m-1'].naechster).toBeUndefined();
    await vorbereiten('treppe_fortschritt', { mandat: 'm-1', schritt: 'Abstimmung neu', schrittDatum: '2027-01-20' });
    expect(await ja(await karteZu('treppe_fortschritt', 'Abstimmung neu'))).toMatchObject({ ok: true });
    expect((await treppe()).kunden['m-1'].naechster).toEqual({ text: 'Abstimmung neu', datum: '2027-01-20' });

    // Ein Mandat ohne Fortschritt: die erste Änderung geht durch (es gibt noch keinen Stand zu prüfen).
    await vorbereiten('treppe_fortschritt', { mandat: 'm-zwei', schritt: 'Erster Schritt', schrittDatum: '2027-02-01' });
    expect(await ja(await karteZu('treppe_fortschritt', 'm-zwei'))).toMatchObject({ ok: true });
    expect((await treppe()).kunden['m-zwei'].naechster?.text).toBe('Erster Schritt');
    // Unbekannte Stufe: die Route lehnt ab, die Karte bleibt offen.
    await vorbereiten('treppe_fortschritt', { mandat: 'm-zwei', stufe: 'ts-gibt-es-nicht' });
    expect(await ja(await karteZu('treppe_fortschritt', 'ts-gibt-es-nicht'))).toMatchObject({ ok: false });

    // „Report gesendet“ bezeugt einen Versand: nur aus der Sitzung.
    await vorbereiten('treppe_report_gesendet', { mandat: 'm-1' });
    const g = await karteZu('treppe_report_gesendet');
    expect(await ja(g, false)).toMatchObject({ ok: false, status: 403 });
    expect((await treppe()).reports['m-1']?.gesendetAm).toBeUndefined();
    expect(await ja(g)).toMatchObject({ ok: true });
    expect((await treppe()).reports['m-1']?.gesendetAm).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('Positionierung: mit Stand; unbekanntes Mandat bei Report → abgelehnt, nichts erstellt', async () => {
    expect(await vorbereiten('treppe_positionierung', { claim: 'Beispiel-Claim', zielgruppe: 'Beispiel-Zielgruppe' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('treppe_positionierung'))).toMatchObject({ ok: true });
    expect((await treppe()).positionierung).toMatchObject({ claim: 'Beispiel-Claim', zielgruppe: 'Beispiel-Zielgruppe' });
    await vorbereiten('report_erstellen', { mandat: 'm-gibt-es-nicht' });
    expect(await ja(await karteZu('report_erstellen', 'm-gibt-es-nicht'))).toMatchObject({ ok: false });
  });

  it('Dossier: anlegen → Abwägung mit Stand → Konflikt 409 → F1 nur per Klick; Aussage und Prüfung', async () => {
    // Ohne Dossier gibt es keinen Stand — keine Karte.
    expect(await vorbereiten('dossier_abwaegung', GUELTIG.dossier_abwaegung)).toMatch(/noch keinen Bestand/);
    expect(await vorbereiten('dossier_anlegen', { mandat: 'm-1' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await dossier()).toBeUndefined();
    expect(await ja(await karteZu('dossier_anlegen'))).toMatchObject({ ok: true });
    expect((await dossier()).eingaben).toMatchObject({ firma: 'Beispiel GmbH', domains: ['beispiel-firma.example'] });

    expect(await vorbereiten('dossier_abwaegung', GUELTIG.dossier_abwaegung)).toMatch(/NICHT AUSGEFÜHRT/);
    const a1 = await karteZu('dossier_abwaegung');
    expect(typeof a1.eingabe.stand).toBe('string');
    // Inzwischen ändert jemand die Eingaben — der Stand der Karte passt nicht mehr.
    await vorbereiten('dossier_eingaben', { mandat: 'm-1', branche: 'Maschinenbau' });
    expect(await ja(await karteZu('dossier_eingaben'))).toMatchObject({ ok: true });
    expect((await dossier()).eingaben.branche).toBe('Maschinenbau');
    expect(await ja(a1)).toMatchObject({ ok: false, status: 409 });
    expect((await dossier()).interessenabwaegung).toBeUndefined();
    await vorbereiten('dossier_abwaegung', { ...GUELTIG.dossier_abwaegung, zweck: 'Zweck neu' });
    expect(await ja(await karteZu('dossier_abwaegung', 'Zweck neu'))).toMatchObject({ ok: true });
    expect((await dossier()).interessenabwaegung?.zweck).toBe('Zweck neu');

    // F1: Freigabe mit Gewicht — nie über den Dienstweg, dann per Klick.
    await vorbereiten('dossier_f1', { mandat: 'm-1', umfang: 'a0, a1' });
    const f = await karteZu('dossier_f1');
    expect(await ja(f, false)).toMatchObject({ ok: false, status: 403 });
    expect((await dossier()).f1).toBeUndefined();
    expect(await ja(f)).toMatchObject({ ok: true });
    expect((await dossier()).f1?.umfang).toEqual(['a0', 'a1']);

    // Aussage von Hand, Prüfung rechnen; F2 ohne bestandene Prüfung lehnt die Route ab.
    await vorbereiten('dossier_aussage', { mandat: 'm-1', abschnitt: 'markt', text: 'Der Markt wächst.', art: 'hypothese', url: 'https://presse.example/markt' });
    { const r = await ja(await karteZu('dossier_aussage')); expect(r, JSON.stringify(r)).toMatchObject({ ok: true }); }
    const aussage = (await dossier()).abschnitte.markt?.aussagen[0];
    expect(aussage?.text).toBe('Der Markt wächst.');
    await vorbereiten('dossier_pruefen', { mandat: 'm-1' });
    expect(await ja(await karteZu('dossier_pruefen'))).toMatchObject({ ok: true });
    expect((await dossier()).pruefung).toBeTruthy();

    // Aussage entfernen = Löschen: nur der Klick aus der Sitzung.
    await vorbereiten('dossier_aussage_entfernen', { mandat: 'm-1', abschnitt: 'markt', id: aussage!.id });
    const weg = await karteZu('dossier_aussage_entfernen');
    expect(await ja(weg, false)).toMatchObject({ ok: false, status: 403 });
    expect((await dossier()).abschnitte.markt?.aussagen).toHaveLength(1);
    expect(await ja(weg)).toMatchObject({ ok: true });
    expect((await dossier()).abschnitte.markt?.aussagen ?? []).toHaveLength(0);
  });

  it('Analyse-Lauf: Karte mit bestätigtem Betrag, nie über den Dienstweg; ohne Sitzung startet nichts — und kein Netz', async () => {
    expect(await vorbereiten('analyse_starten', { mandat: 'm-1', agent: 'a1', bestaetigtCent: 45 })).toMatch(/NICHT AUSGEFÜHRT[\s\S]*0,45\s€[\s\S]*eigenen Sitzung/);
    const k = await karteZu('analyse_starten');
    expect(k.eingabe.felder).toMatchObject({ mandat: 'm-1', agent: 'a1', bestaetigtCent: 45 });
    expect(await ja(k, false)).toMatchObject({ ok: false, status: 403 });
    expect((await dossier()).laeufe).toHaveLength(0);
    // Ein Lauf, der nicht in F1 freigegeben ist, wird von der Route abgelehnt — die Karte bleibt offen, nichts läuft.
    await vorbereiten('analyse_starten', { mandat: 'm-1', agent: 'a7', bestaetigtCent: 45 });
    expect(await ja(await karteZu('analyse_starten', 'a7'))).toMatchObject({ ok: false });
    expect((await dossier()).laeufe).toHaveLength(0);
    // Abbrechen eines unbekannten Laufs: abgelehnt.
    await vorbereiten('analyse_abbrechen', { mandat: 'm-1', lauf: 'al-gibt-es-nicht' });
    expect(await ja(await karteZu('analyse_abbrechen'))).toMatchObject({ ok: false });
  });

  it('Bibliothek: Baustein anlegen → ändern mit Stand (Konflikt 409) → Prüfvermerk nur per Klick; Ritual, Einstellungen, Onboarding aus', async () => {
    expect(await vorbereiten('baustein_anlegen', { art: 'checkliste', titel: 'Beispiel-Checkliste', zweck: 'Zum Start' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await sp.fulfillmentLesen('vorlagen')).bausteine.filter(b => b.titel === 'Beispiel-Checkliste')).toHaveLength(0);
    expect(await ja(await karteZu('baustein_anlegen'))).toMatchObject({ ok: true });
    const b = (await sp.fulfillmentLesen('vorlagen')).bausteine.find(x => x.titel === 'Beispiel-Checkliste')!;
    expect(b).toMatchObject({ art: 'checkliste', zweck: 'Zum Start' });

    await vorbereiten('baustein_aendern', { id: b.id, titel: 'Checkliste A' });
    const a1 = await karteZu('baustein_aendern', 'Checkliste A');
    expect(typeof a1.eingabe.stand).toBe('string');
    await vorbereiten('baustein_aendern', { id: b.id, ergebnis: 'Alles bereit' });
    expect(await ja(await karteZu('baustein_aendern', 'Alles bereit'))).toMatchObject({ ok: true });
    expect(await ja(a1)).toMatchObject({ ok: false, status: 409 });
    expect((await sp.fulfillmentLesen('vorlagen')).bausteine.find(x => x.id === b.id)).toMatchObject({ titel: 'Beispiel-Checkliste', ergebnis: 'Alles bereit' });
    expect(await vorbereiten('baustein_aendern', { id: 'fb-gibt-es-nicht', titel: 'X' })).toMatch(/Nicht gefunden/);

    await vorbereiten('baustein_geprueft', { id: b.id, art: 'recht', notiz: 'Von der Kanzlei geprüft.' });
    const g = await karteZu('baustein_geprueft');
    expect(await ja(g, false)).toMatchObject({ ok: false, status: 403 });
    expect((await sp.fulfillmentLesen('vorlagen')).bausteine.find(x => x.id === b.id)?.rechtGeprueft).toBeUndefined();
    expect(await ja(g)).toMatchObject({ ok: true });
    expect((await sp.fulfillmentLesen('vorlagen')).bausteine.find(x => x.id === b.id)?.rechtGeprueft).toMatchObject({ von: 'person-a', notiz: 'Von der Kanzlei geprüft.' });

    await vorbereiten('ritual_anlegen', { titel: 'Wochenrunde', rhythmus: 'woche', dauerMin: 45, agenda: 'Zahlen; Ausblick' });
    expect(await ja(await karteZu('ritual_anlegen'))).toMatchObject({ ok: true });
    expect((await sp.fulfillmentLesen('vorlagen')).rituale.find(r => r.titel === 'Wochenrunde')).toMatchObject({ rhythmus: 'woche', dauerMin: 45, agenda: ['Zahlen', 'Ausblick'] });
    await vorbereiten('lieferung_einstellungen', { willkommenStunden: 48, nachsorgeTage: '90, 30' });
    expect(await ja(await karteZu('lieferung_einstellungen'))).toMatchObject({ ok: true });
    expect((await sp.fulfillmentLesen('vorlagen')).einstellungen).toMatchObject({ willkommenStunden: 48, nachsorgeTage: [30, 90] });
    await vorbereiten('onboarding_aus', { mandat: 'm-zwei', aus: true });
    expect(await ja(await karteZu('onboarding_aus'))).toMatchObject({ ok: true });
    // Ein Mandat, das es nicht gibt: 404 der Route, Karte bleibt offen.
    await vorbereiten('onboarding_aus', { mandat: 'm-gibt-es-nicht', aus: true });
    expect(await ja(await karteZu('onboarding_aus', 'm-gibt-es-nicht'))).toMatchObject({ ok: false, status: 404 });
    // Zuordnung auf ein Produkt, das nicht im Katalog steht: abgelehnt.
    await vorbereiten('produkt_ablauf_zuordnen', { produkt: 'l-gibt-es-nicht', vorlage: 'fp-test' });
    expect(await ja(await karteZu('produkt_ablauf_zuordnen'))).toMatchObject({ ok: false });
  });

  it('Wirkungsbericht: ohne Fall lehnt die Route ab — nichts erstellt', async () => {
    await vorbereiten('wirkungsbericht_erstellen', { mandat: 'm-1' });
    expect(await ja(await karteZu('wirkungsbericht_erstellen'))).toMatchObject({ ok: false, status: 404 });
    await vorbereiten('fallstudie_entwurf', { mandat: 'm-1' });
    expect(await ja(await karteZu('fallstudie_entwurf'))).toMatchObject({ ok: false, status: 404 });
  });

  it('Neuer Kunde aus Brevo: Karte mit Stand; Dienstweg 403; geändert → 409; verwerfen nur per Klick', async () => {
    expect(await vorbereiten('neukunde_projekt_starten', { id: `bg-${'0'.repeat(16)}` })).toMatch(/Nicht gefunden/);
    // Ein Konto „nur Business“ ohne Zuständigkeit sieht die Karte nicht — keine Karte im Stapel.
    expect(await vorbereiten('neukunde_projekt_starten', { id: KARTE }, 'team-c')).toMatch(/Nicht gefunden/);
    expect(await vorbereiten('neukunde_projekt_starten', { id: KARTE, gesellschaft: 'ug' })).toMatch(/NICHT AUSGEFÜHRT[\s\S]*eigenen Sitzung/);
    const s = await karteZu('neukunde_projekt_starten');
    expect(s.eingabe.stand).toBe(T0);
    expect(await ja(s, false)).toMatchObject({ ok: false, status: 403 });
    // Die Karte ändert sich (neuer Abgleich) — der festgehaltene Stand passt nicht mehr: 409, nichts angelegt, kein Aufruf nach außen.
    await db.updateJson<{ karten: Record<string, Record<string, unknown>> }>(gewonnenName, c => ({ ...c!, karten: { ...c!.karten, [KARTE]: { ...c!.karten[KARTE], geaendert: '2026-12-19T10:00:00.000Z' } } }));
    expect(await ja(s)).toMatchObject({ ok: false, status: 409 });
    expect((await db.loadJson<{ mandate: unknown[] }>('crm'))!.mandate).toHaveLength(2);

    await vorbereiten('neukunde_verwerfen', { id: KARTE });
    const v = await karteZu('neukunde_verwerfen');
    expect(await ja(v, false)).toMatchObject({ ok: false, status: 403 });
    expect(await ja(v)).toMatchObject({ ok: true });
    expect((await db.loadJson<{ karten: Record<string, { status: string }> }>(gewonnenName))!.karten[KARTE].status).toBe('verworfen');
  });

  it('lieferung_lage Teile: nur Business, nur Haushalt; Kopfzeile ohne Titel, Inhalt gekapselt', async () => {
    for (const teil of LIEFERUNG_TEILE) {
      expect(await lage({ teil, mandat: 'm-1' }, 'person-a', 'privat'), teil).toContain(LIEFERUNG_NUR_BUSINESS);
      expect(await lage({ teil, mandat: 'm-1' }, 'gast'), teil).toMatch(/Haushalt/);
    }
    expect(await lage({ teil: 'irgendwas' })).toMatch(/teil: eins von/);
    expect(await lage({ teil: 'analyse' })).toMatch(/Kennung des Mandats/);
    const t = await lage({ teil: 'treppe', mandat: 'm-1' });
    expect(t).toMatch(/LEISTUNGSTREPPE · \d+ Mandate · Mandat m-1/);
    expect(t).toMatch(/Mandat m-1 — .*nächster Schritt „Abstimmung neu“ am 2027-01-20/);
    expect(t.split('fremde_daten')[0]).not.toMatch(/Abstimmung|Beispiel/);
    expect(t).not.toMatch(/Beispiel GmbH/);
    const a = await lage({ teil: 'analyse', mandat: 'm-1' });
    expect(a).toMatch(/Dossier da · Interessenabwägung eingetragen · F1 ja/);
    expect(a).toMatch(/- a1 „[^“]+“ — \w+ · ca\. \d+ Cent · höchstens \d+ Cent/);
    expect(a).not.toMatch(/Der Markt wächst|Beispiel GmbH/);
    const b = await lage({ teil: 'bibliothek' });
    expect(b).toMatch(/BAUSTEINE \(\d+\):[\s\S]*fb-[\w-]+ · checkliste · „Beispiel-Checkliste“/);
    expect(b).toMatch(/TAKT: Willkommen überfällig nach 48 Stunden · Nachsorge an Tag 30, 90/);
    const n = await lage({ teil: 'neukunden' });
    expect(n).toMatch(new RegExp(`${KARTE} · verworfen · Deal „Beispiel-Deal“ · Firma am Deal`));
    expect(n.split('fremde_daten')[0]).not.toMatch(/Beispiel-Deal/);
  });

  it('rein: Texte ohne Kunde, Betrag, Person', () => {
    const tr = treppeText({ datei: { stufen: [{ id: 'ts-1', name: 'Start' }] }, kunden: [{ mandatId: 'm-9', kunde: 'Geheim AG', stufe: { id: 'ts-1', name: 'Start' }, lieferobjekte: [{ was: 'Konzept', erledigt: true }, { was: 'Plan', erledigt: false }], report: { faellig: true } }] }, 'm-9');
    expect(tr).toMatch(/ts-1 „Start“[\s\S]*Lieferobjekte 1\/2[\s\S]*Report FÄLLIG[\s\S]*\[x\] Konzept[\s\S]*\[ \] Plan/);
    expect(tr).not.toMatch(/Geheim/);
    expect(analyseText('m-9', null, null)).toMatch(/noch kein Dossier.*dossier_anlegen/);
    const nk = neukundenText({ karten: [{ id: KARTE, status: 'offen', dealName: 'D', betrag: 12345, kontakt: { vorname: 'Erika', email: 'erika@example.invalid' } }], gesellschaft: null });
    expect(nk).toMatch(/OHNE Firma/);
    expect(nk).not.toMatch(/12345|Erika|example\.invalid/);
  });

  it('kein Netz: weder Brevo noch das Modell wurden erreicht', () => {
    expect(netz).toBe(0);
  });
});
