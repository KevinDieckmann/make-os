// ─── Manni bedient Prozesse und die Einstellungen der Markttraktion (19.12., MANNI_ABDECKUNG.md › Runde 2 › PR Prozesse) ──────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, KEIN Netz (`fetch` wirft und zählt mit — am Ende 0). Geprüft je Fähigkeit aus
// lib/manni/aktionen/prozesse.ts und den drei Lese-Teilen von `prozess_ansehen` (lib/manni/prozesse-einstellungen.ts):
//   · Katalog: Route im Routen-Register und freigeschaltet, nie in lib/manni/innen.ts, Kennungen im Gleichlauf mit den Fachmodulen, nichts Persönliches.
//   · Modus: im Modus Privat entsteht für KEINE dieser Aktionen eine Karte; fremder Haushalt und „ohne Person“ bekommen nichts.
//   · Karte statt Direktwirkung: vorbereiten schreibt nichts; erst das Ja aus der eigenen Sitzung schreibt über die Route der Oberfläche.
//   · nie über den Dienstweg; Löschen nur per Klick; Konto „nur Business“ → 403 der Route; Stand-Konflikt → 409, nichts geändert.
//   · Probelauf: nur lesen (kein Bestand ändert sich), nur Business, gekapselt.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-abdeckung2-prozesse-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-abdeckung2-prozesse', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  for (const k of ['MAKE_OS_DATEN_SCHLUESSEL', 'BREVO_API_KEY', 'ANTHROPIC_API_KEY']) delete process.env[k];
  return o;
});

import { AKTION, aktionPruefen, nurMitSitzung } from '@/lib/manni/aktionen';
import {
  AKTIONEN_PROZESSE, PROZESS_STATUS_MANNI, SCORING_FELDER_IDS, WERTELISTEN_IDS, KREISE_IDS, VERTRIEBSZIEL_IDS, OFFENE_STUFEN_IDS, EINWAND_ARTEN_IDS, EINWAND_SAETZE, EINWAND_ZEICHEN,
  PLAYBOOK_KANAELE_IDS, VERTRAG_GERUESTE, listeAusText, schritteAusText, ablaufAusText,
} from '@/lib/manni/aktionen/prozesse';
import { AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_WERKZEUG, AKTION_NUR_BUSINESS, MANNI_STAPEL_ART } from '@/lib/manni/aktion-werkzeug';
import { LIEFERUNG_WERKZEUGE, LIEFERUNG_WERKZEUG_DEFS, PROZESS_ANSEHEN, LIEFERUNG_NUR_BUSINESS } from '@/lib/manni/lieferung-werkzeuge';
import { PROZESS_TEILE, stellschraubenText, einstellungenText, probelaufText, probeZahlen } from '@/lib/manni/prozesse-einstellungen';
import { ROUTEN_REGISTER, registerSchluesselFuer } from '@/lib/zugang/routen-register';
import { kontenSaeen, HAUS } from './fixtures/agenten-kern';
import { definition, fk, schritt, PZ, J } from './fixtures/prozess-bau';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
let netz = 0;
const altesFetch = globalThis.fetch;
afterAll(() => { globalThis.fetch = altesFetch; rmSync(ordner, { recursive: true, force: true }); });

/** Gültige Mindest-Eingabe je Aktion. */
const GUELTIG: Record<string, Record<string, unknown>> = {
  prozess_veroeffentlichen: { prozess: PZ, name: 'Zweite Fassung' },
  prozess_status: { prozess: PZ, status: 'pausiert' },
  stellschraube_setzen: { id: 'buchung.halteMin', zahl: 45 },
  scoring_schwelle: { feld: 'sales', punkte: 30, stand: 'abc' },
  scoring_fassung: { fassung: 'bisherig' },
  werteliste_setzen: { liste: 'branchen', werte: 'Beispielbranche; Zweite Branche' },
  kontakt_takt: { kreis: 'B', tage: 45 },
  vertriebsziel_setzen: { ziel: 'sqlMonat', wert: 6 },
  markttraktion_stellschraube: { id: 'nachfassWerktage', wert: 3 },
  stufe_wahrscheinlichkeit: { stufe: 'angebot', prozent: 70 },
  kundennummer_format: { format: 'K-{JJ}-{NR4}' },
  firmen_abgleichen: {},
  pflichtangaben_uebernehmen: {},
  einwand_antworten: { art: 'preis', antwort1: 'Was wäre es Ihnen wert, wenn das Thema in drei Monaten gelöst ist?' },
  playbook_aendern: { id: 'empfehlung', kennzahl: 'Intros je Monat' },
  playbook_kopieren: { id: 'empfehlung', name: 'Empfehlung kurz' },
  playbook_standard: { id: 'empfehlung' },
  playbook_loeschen: { id: 'pb-eigen-1' },
  eventvorlage_aendern: { id: 'ev-vorlage', kapazitaet: 24 },
  eventvorlage_kopieren: { id: 'ev-vorlage' },
  eventvorlage_standard: { id: 'ev-vorlage' },
  eventvorlage_loeschen: { id: 'ev-eigen-1' },
  vertragsvorlage_anlegen: { geruest: 'start-nda' },
  vertragsvorlage_aendern: { id: 'vv-test-0001', titel: 'NDA Standard' },
  vertragsvorlage_geprueft: { id: 'vv-test-0001', am: '2026-12-01' },
  vertragsvorlage_archivieren: { id: 'vv-test-0001' },
  vertragsart_anlegen: { label: 'Kooperation' },
  // 22.12.: Vorlage V01–V18 übernehmen (lib/manni/automatik-vorlage.ts).
  prozess_aus_vorlage: { vorlage: 'V09' },
};

describe('Katalog Prozesse & Einstellungen', () => {
  it('jede Aktion: Route im Register mit Methode, freigeschaltet, NIE im Dienstweg-Hop, gültige Mindest-Eingabe bekannt', () => {
    expect(AKTIONEN_PROZESSE.map(a => a.id).sort()).toEqual(Object.keys(GUELTIG).sort());
    const innen = readFileSync('lib/manni/innen.ts', 'utf8');
    for (const a of AKTIONEN_PROZESSE) {
      expect(AKTION.get(a.id), a.id).toBe(a);
      const eintrag = ROUTEN_REGISTER[registerSchluesselFuer(a.route)!];
      expect(JSON.stringify(eintrag), `${a.id}: ${a.methode} ${a.route}`).toContain(a.methode);
      expect(AKTION_ROUTEN[a.route], a.id).toBeTypeOf('function');
      expect(innen, `${a.id}: Route darf nicht über den Dienstweg laufen`).not.toContain(`'${a.route}'`);
      expect(['prozesse', 'vertrieb', 'marketing'], a.id).toContain(a.bereich);
      expect(a.freigabe, `${a.id}: nie über einen Kanal`).toMatch(/^(sitzung|klick)$/);
      if (a.stand || a.standDokument) expect(JSON.stringify(eintrag), `${a.id}: GET für den Stand`).toContain('GET');
      const p = aktionPruefen(a.id, GUELTIG[a.id]);
      expect(p.ok, `${a.id}: ${p.ok ? '' : p.fehler}`).toBe(true);
      if (p.ok) { expect(a.vorschau(p.felder)).not.toMatch(/undefined|\[object|NaN/); expect(a.zeigen?.(p.felder, 'mk-1') ?? '/os').toMatch(/^\/os/); }
    }
  });

  it('Wirkung: nur das Löschen eigener Vorlagen ist „loeschen“ (nur Klick) — mit Vorschau „was, wie viele, rückholbar?“; Gewichtiges nur per Klick', () => {
    expect(AKTIONEN_PROZESSE.filter(a => a.wirkung !== 'intern').map(a => `${a.id}:${a.wirkung}`).sort()).toEqual(['eventvorlage_loeschen:loeschen', 'playbook_loeschen:loeschen']);
    for (const id of ['playbook_loeschen', 'eventvorlage_loeschen']) {
      expect(nurMitSitzung(AKTION.get(id)!), id).toBe(true);
      expect(AKTION.get(id)!.vorschau(GUELTIG[id])).toMatch(/GELÖSCHT \(1 Vorlage, nicht rückholbar/);
    }
    expect(AKTIONEN_PROZESSE.filter(a => a.freigabe === 'klick').map(a => a.id).sort()).toEqual(['firmen_abgleichen', 'pflichtangaben_uebernehmen', 'prozess_veroeffentlichen', 'scoring_fassung', 'werteliste_setzen']);
    expect(AKTION.get('vertragsvorlage_archivieren')!.vorschau({ id: 'vv-test-0001' })).toMatch(/1 Vorlage, rückholbar/);
    expect(AKTION.get('werteliste_setzen')!.vorschau({ liste: 'branchen', werte: 'A-Branche; B-Branche' })).toMatch(/genau diese 2: „A-Branche“, „B-Branche“ \(alle anderen eigenen entfallen\)/);
    // Recht: Manni prüft nichts und schreibt keinen Vertragstext.
    expect(AKTION.get('vertragsvorlage_geprueft')!.vorschau({ id: 'vv-test-0001', am: '2026-12-01' })).toMatch(/nach Angabe der Person.*Manni hat nichts geprüft/);
    for (const id of ['vertragsvorlage_anlegen', 'vertragsvorlage_aendern']) expect(Object.keys(AKTION.get(id)!.felder), id).not.toContain('paragraphen');
    expect(AKTION.get('vertragsvorlage_anlegen')!.vorschau(GUELTIG.vertragsvorlage_anlegen)).toMatch(/keine Rechtsberatung/);
    // Kein Weg, einen Prozess aktiv/scharf zu schalten oder zu archivieren.
    expect([...PROZESS_STATUS_MANNI]).toEqual(['probelauf', 'pausiert']);
  });

  it('Kennungen laufen gleich mit den Fachmodulen', async () => {
    const { SCORING_FELDER } = await import('@/lib/prozesse/stellschrauben');
    const { PROZESS_STATUS } = await import('@/lib/prozesse/definition');
    const { KREISE, ZIEL_FELDER, wertelistenPruefen } = await import('@/lib/crm/wertelisten');
    const { STUFEN } = await import('@/lib/crm/pipeline');
    const { EINWAND_ARTEN, EINWAND_ANTWORT_GRENZEN } = await import('@/lib/crm/einwaende');
    const { PLAYBOOK_KANAELE, VORLAGEN_GRENZEN } = await import('@/lib/crm/vorlagen-regeln');
    const { STARTVORLAGEN } = await import('@/lib/vertraege/modell');
    expect([...SCORING_FELDER_IDS]).toEqual([...SCORING_FELDER]);
    for (const s of PROZESS_STATUS_MANNI) expect(PROZESS_STATUS as readonly string[]).toContain(s);
    expect([...KREISE_IDS]).toEqual([...KREISE]);
    expect([...VERTRIEBSZIEL_IDS]).toEqual(ZIEL_FELDER.map(z => z.id));
    expect([...OFFENE_STUFEN_IDS]).toEqual(STUFEN.filter(s => s.offen).map(s => s.id));
    expect([...EINWAND_ARTEN_IDS]).toEqual([...EINWAND_ARTEN]);
    expect([EINWAND_SAETZE, EINWAND_ZEICHEN]).toEqual([EINWAND_ANTWORT_GRENZEN.jeArt, EINWAND_ANTWORT_GRENZEN.zeichen]);
    expect([...PLAYBOOK_KANAELE_IDS]).toEqual(PLAYBOOK_KANAELE.map(k => k.id));
    expect([...VERTRAG_GERUESTE]).toEqual(STARTVORLAGEN.map(s => s.id));
    // Jede Liste des Katalogs nimmt der Säuberer der Wertelisten an (ein unbekanntes Feld bliebe wirkungslos).
    for (const l of WERTELISTEN_IDS) { const p = wertelistenPruefen({ [l]: ['Beispielwert'] }, {}); expect(p.ok && JSON.stringify(p.wertelisten), l).toContain('Beispielwert'); }
    // Grenzen der Vorlagen-Felder: der Katalog ist nie großzügiger als der Server.
    const pb = AKTION.get('playbook_aendern')!.felder, ev = AKTION.get('eventvorlage_aendern')!.felder;
    expect([pb.name.max, pb.kurz.max, pb.warum.max, pb.kennzahl.max, ev.label.max, ev.beschreibung.max]).toEqual([VORLAGEN_GRENZEN.name, VORLAGEN_GRENZEN.kurz, VORLAGEN_GRENZEN.warum, VORLAGEN_GRENZEN.kennzahl, VORLAGEN_GRENZEN.label, VORLAGEN_GRENZEN.beschreibung]);
    // Das Lese-Werkzeug bietet genau die drei Teile an.
    const def = LIEFERUNG_WERKZEUG_DEFS.find(d => d.name === PROZESS_ANSEHEN)!;
    expect((def.input_schema.properties as unknown as Record<string, { enum?: string[] }>).teil.enum).toEqual([...PROZESS_TEILE]);
  });

  it('nichts Persönliches, keine Adresse als Literal (nur über WEG)', () => {
    for (const d of ['lib/manni/aktionen/prozesse.ts', 'lib/manni/prozesse-einstellungen.ts']) {
      const roh = readFileSync(d, 'utf8');
      expect(roh, d).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation/i);
      if (d.includes('aktionen/')) expect(roh, d).not.toMatch(/['"`]\/os\//);
    }
  });

  it('Anfrage-Körper wie die Oberfläche', () => {
    const an = (id: string, f: Record<string, unknown>, stand?: string) => AKTION.get(id)!.anfrage(f, 'mk-0000', stand);
    expect(an('prozess_veroeffentlichen', { prozess: PZ, name: 'V2', notiz: 'kürzer' }, 'st')).toEqual({ aktion: 'veroeffentlichen', id: PZ, stand: 'st', name: 'V2', notiz: 'kürzer' });
    expect(an('prozess_status', { prozess: PZ, status: 'pausiert' }, 'st')).toEqual({ aktion: 'status', id: PZ, stand: 'st', status: 'pausiert' });
    expect(an('stellschraube_setzen', { id: 'buchung.halteMin', zahl: 45 }, 'st')).toEqual({ stand: 'st', ops: [{ id: 'buchung.halteMin', wert: 45 }] });
    expect(an('stellschraube_setzen', { id: 'head.sales.power_hour.an', an: false }, 'st')).toEqual({ stand: 'st', ops: [{ id: 'head.sales.power_hour.an', wert: false }] });
    expect(an('stellschraube_setzen', { id: 'buchung.halteMin', vorgabe: true }, 'st')).toEqual({ stand: 'st', ops: [{ id: 'buchung.halteMin', wert: null }] });
    expect(an('scoring_schwelle', { feld: 'sales', punkte: 30, stand: 'sc-1' })).toEqual({ weg: { art: 'scoring', feld: 'sales', stand: 'sc-1' }, wert: 30 });
    expect(an('scoring_schwelle', { feld: 'lau', vorgabe: true, stand: 'sc-1' })).toEqual({ weg: { art: 'scoring', feld: 'lau', stand: 'sc-1' }, wert: null });
    expect(an('scoring_fassung', { fassung: 'zurueck' }, 'st')).toEqual({ aktion: 'zurueck', stand: 'st' });
    expect(an('werteliste_setzen', { liste: 'labels', werte: 'A-Label;  B-Label ; a-label' })).toEqual({ aktion: 'wertelisten', wertelisten: { labels: ['A-Label', 'B-Label'] } });
    expect(an('werteliste_setzen', { liste: 'labels', leeren: true })).toEqual({ aktion: 'wertelisten', wertelisten: { labels: null } });
    expect(an('kontakt_takt', { kreis: 'B', tage: 45 })).toEqual({ aktion: 'wertelisten', wertelisten: { kadenzTage: { B: 45 } } });
    expect(an('vertriebsziel_setzen', { ziel: 'sqlMonat', entfernen: true })).toEqual({ aktion: 'wertelisten', wertelisten: { ziele: { sqlMonat: null } } });
    expect(an('markttraktion_stellschraube', { id: 'verschobenGelb', wert: 3 })).toEqual({ aktion: 'wertelisten', wertelisten: { stellschrauben: { verschobenGelb: 3 } } });
    expect(an('stufe_wahrscheinlichkeit', { stufe: 'angebot', vorgabe: true })).toEqual({ aktion: 'wahrscheinlichkeit', stufe: 'angebot', p: null });
    expect(an('kundennummer_format', { vorgabe: true })).toEqual({ aktion: 'kundennummer', format: null });
    expect(an('firmen_abgleichen', {})).toEqual({ aktion: 'firmen-abgleich' });
    expect(an('pflichtangaben_uebernehmen', {})).toEqual({ aktion: 'pflichtangaben' });
    expect(an('einwand_antworten', { art: 'preis', antwort1: 'Eins', antwort3: 'Drei' }, 'st')).toEqual({ art: 'preis', antworten: ['Eins', 'Drei'], stand: 'st' });
    expect(an('einwand_antworten', { art: 'preis', standard: true }, 'st')).toEqual({ art: 'preis', antworten: null, stand: 'st' });
    expect(an('playbook_aendern', { id: 'pb-1', name: 'N', segmentWeg: true, schritte: '0: Start; 3: Nachfassen' }, 'st')).toEqual({ art: 'playbook', stand: 'st', op: 'speichern', id: 'pb-1', vorlage: { name: 'N', segmentId: null, schritte: [{ tag: 0, text: 'Start' }, { tag: 3, text: 'Nachfassen' }] } });
    expect(an('playbook_kopieren', { id: 'pb-1' }, 'st')).toEqual({ art: 'playbook', stand: 'st', op: 'kopieren', id: 'pb-1' });
    expect(an('eventvorlage_loeschen', { id: 'ev-1' }, 'st')).toEqual({ art: 'event', stand: 'st', op: 'loeschen', id: 'ev-1' });
    expect(an('eventvorlage_aendern', { id: 'ev-1', zielkunden: 60, kunden: 20, ablauf: '18:30 Einlass\n19:00 Begrüßung' }, 'st')).toEqual({ art: 'event', stand: 'st', op: 'speichern', id: 'ev-1', vorlage: { mixZiel: { zielkunden: 60, kunden: 20 }, ablauf: [{ zeit: '18:30', punkt: 'Einlass' }, { zeit: '19:00', punkt: 'Begrüßung' }] } });
    expect(an('vertragsvorlage_anlegen', { geruest: 'start-nda' })).toEqual({ aktion: 'geruest', start: 'start-nda' });
    expect(an('vertragsvorlage_aendern', { id: 'vv-1', titel: 'T' }, 'st')).toEqual({ aktion: 'speichern', id: 'vv-1', stand: 'st', felder: { titel: 'T' } });
    expect(an('vertragsvorlage_geprueft', { id: 'vv-1', am: '2026-12-01', notiz: 'Kanzlei' }, 'st')).toEqual({ aktion: 'pruefung', id: 'vv-1', stand: 'st', am: '2026-12-01', notiz: 'Kanzlei' });
    expect(an('vertragsvorlage_geprueft', { id: 'vv-1', entfernen: true }, 'st')).toEqual({ aktion: 'pruefung', id: 'vv-1', stand: 'st', loeschen: true });
    expect(an('vertragsvorlage_archivieren', { id: 'vv-1', zurueck: true }, 'st')).toEqual({ aktion: 'archiv', id: 'vv-1', stand: 'st', zurueck: true });
    expect(an('vertragsart_anlegen', { label: 'Kooperation' })).toEqual({ aktion: 'art', label: 'Kooperation' });
    // Die Adresse der Vorlagen-Route trägt die Art (Stand lesen UND schreiben) — solche Aktionen laufen nie über den Dienstweg.
    expect([AKTION.get('playbook_aendern')!.abfrage, AKTION.get('eventvorlage_kopieren')!.abfrage]).toEqual(['art=playbook', 'art=event']);
  });
});

describe('Felder prüfen — nichts wird still verworfen oder gekürzt', () => {
  const nein = (id: string, f: Record<string, unknown>, muster: RegExp) => { const p = aktionPruefen(id, f); expect(p.ok, `${id} ${JSON.stringify(f)}`).toBe(false); if (!p.ok) expect(p.fehler).toMatch(muster); };
  it('Listen aus Text (rein)', () => {
    expect(listeAusText(' A ;B\n\n a ; C  D ')).toEqual(['A', 'B', 'C D']);
    expect(schritteAusText('Tag 0: Hallo; 3. Nachfassen\n10 - Letzter Versuch')).toEqual([{ tag: 0, text: 'Hallo' }, { tag: 3, text: 'Nachfassen' }, { tag: 10, text: 'Letzter Versuch' }]);
    expect(schritteAusText('einfach so')).toBeNull();
    expect(ablaufAusText('18:30 Einlass; 19:00 Uhr - Begrüßung')).toEqual([{ zeit: '18:30', punkt: 'Einlass' }, { zeit: '19:00', punkt: 'Begrüßung' }]);
    expect(ablaufAusText('25:00 Quatsch')).toBeNull();
  });
  it('Prozess und Stellschrauben', () => {
    nein('prozess_veroeffentlichen', { prozess: 'fp-paket-1', name: 'V' }, /pz-/);
    nein('prozess_veroeffentlichen', { prozess: PZ }, /name/);
    nein('prozess_status', { prozess: PZ, status: 'aktiv' }, /status/);
    nein('prozess_status', { prozess: PZ, status: 'archiviert' }, /status/);
    nein('stellschraube_setzen', { id: 'gibt.es.nicht', zahl: 1 }, /gibt es nicht/);
    nein('stellschraube_setzen', { id: 'buchung.halteMin' }, /genau eines/);
    nein('stellschraube_setzen', { id: 'buchung.halteMin', zahl: 45, vorgabe: true }, /genau eines/);
    nein('stellschraube_setzen', { id: 'buchung.halteMin', zahl: 999 }, /5–240/);
    nein('stellschraube_setzen', { id: 'buchung.halteMin', zahl: 45.5 }, /ganze Zahl/);
    nein('stellschraube_setzen', { id: 'buchung.halteMin', an: true }, /Feld zahl/);
    nein('stellschraube_setzen', { id: 'head.sales.power_hour.an', zahl: 1 }, /Feld an/);
  });
  it('Scoring, Wertelisten, Stammdaten', () => {
    nein('scoring_schwelle', { feld: 'sales', punkte: 30 }, /stand/);
    nein('scoring_schwelle', { feld: 'sales', stand: 'x' }, /genau eines/);
    nein('scoring_schwelle', { feld: 'sales', punkte: 2.5, stand: 'x' }, /ganze Zahl/);
    nein('scoring_schwelle', { feld: 'gewicht', punkte: 3, stand: 'x' }, /feld/);
    nein('scoring_fassung', { fassung: 'speichern' }, /fassung/);
    nein('werteliste_setzen', { liste: 'branchen' }, /genau eines/);
    nein('werteliste_setzen', { liste: 'branchen', werte: 'A-Branche', leeren: true }, /genau eines/);
    nein('werteliste_setzen', { liste: 'branchen', werte: ' ; ; ' }, /leer/);
    nein('werteliste_setzen', { liste: 'branchen', werte: Array.from({ length: 61 }, (_, i) => `Wert ${i}`).join(';') }, /höchstens 60/);
    nein('werteliste_setzen', { liste: 'stufen', werte: 'A' }, /liste/);
    nein('kontakt_takt', { kreis: 'B', tage: 3 }, /7 bis 730/);
    nein('kontakt_takt', { kreis: 'E', tage: 30 }, /kreis/);
    nein('vertriebsziel_setzen', { ziel: 'sqlMonat', wert: -1 }, /ab 0/);
    nein('markttraktion_stellschraube', { id: 'nachfassWerktage', wert: 99 }, /1–10/);
    nein('stufe_wahrscheinlichkeit', { stufe: 'gewonnen', prozent: 50 }, /stufe/);
    nein('stufe_wahrscheinlichkeit', { stufe: 'angebot', prozent: 120 }, /0 bis 100/);
    nein('kundennummer_format', {}, /genau eines/);
    nein('kundennummer_format', { format: 'x'.repeat(41) }, /höchstens 40/);
  });
  it('Einwände, Vorlagen, Vertragsvorlagen', () => {
    nein('einwand_antworten', { art: 'preis' }, /mindestens einen Antwortsatz/);
    nein('einwand_antworten', { art: 'preis', antwort1: 'Satz', standard: true }, /entweder/);
    nein('einwand_antworten', { art: 'preis', antwort1: 'x'.repeat(301) }, /höchstens 300/);
    nein('einwand_antworten', { art: 'wetter', antwort1: 'Satz' }, /art/);
    nein('playbook_aendern', { id: 'empfehlung' }, /nichts zu ändern/);
    nein('playbook_aendern', { id: 'empfehlung', schritte: 'irgendwas ohne Tag' }, /Tag: Text/);
    nein('playbook_aendern', { id: 'empfehlung', schritte: Array.from({ length: 21 }, (_, i) => `${i}: Schritt`).join(';') }, /höchstens 20/);
    nein('playbook_aendern', { id: 'empfehlung', segmentId: 'seg-1', segmentWeg: true }, /ODER/);
    nein('playbook_aendern', { id: 'Hallo Welt', name: 'N' }, /Kennung/);
    nein('playbook_aendern', { id: 'empfehlung', kanal: 'fax' }, /kanal/);
    nein('eventvorlage_aendern', { id: 'ev-1', zielkunden: 60 }, /zielkunden UND kunden/);
    nein('eventvorlage_aendern', { id: 'ev-1', zielkunden: 80, kunden: 30 }, /höchstens 100/);
    nein('eventvorlage_aendern', { id: 'ev-1', uhrzeit: '25:00' }, /HH:MM/);
    nein('eventvorlage_aendern', { id: 'ev-1', ablauf: 'abends Einlass' }, /HH:MM Punkt/);
    nein('vertragsvorlage_anlegen', { geruest: 'start-mietvertrag' }, /geruest/);
    nein('vertragsvorlage_aendern', { id: 'vv-test-0001' }, /nichts zu ändern/);
    nein('vertragsvorlage_aendern', { id: 'x-1', titel: 'T' }, /vv-/);
    nein('vertragsvorlage_geprueft', { id: 'vv-test-0001' }, /entweder/);
    nein('vertragsvorlage_geprueft', { id: 'vv-test-0001', am: '01.12.2026' }, /Datum/);
    nein('vertragsart_anlegen', { label: 'K' }, /zwei Zeichen/);
  });
});

describe('Ablauf über die Routen der Oberfläche', () => {
  let db: typeof import('@/lib/store/local-db');
  const vorbereiten = (aktion: string, felder: Record<string, unknown>, person: string | null = 'person-a', sicht?: 'privat' | 'business') =>
    AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion, felder }, 'http://test', person ?? undefined, sicht ? { sicht } as never : undefined).then(r => JSON.stringify(r));
  const karten = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni');
  /** Die JÜNGSTE offene Karte der Person zu dieser Aktion (der Stapel führt neue zuerst). */
  const karteZu = async (aktion: string, teil = '', person = 'person-a') => (await karten()).filter(v => v.status === 'offen' && v.person === person && v.eingabe.aktion === aktion && JSON.stringify(v.eingabe).includes(teil))[0]!;
  const ja = (k: Vorschlag, sitzung = true, person = 'person-a') => MANNI_STAPEL_ART.freigeben(k, person, { sitzung });
  const ansehen = (input: Record<string, unknown>, person: string | null = 'person-a', sicht?: 'privat' | 'business') =>
    LIEFERUNG_WERKZEUGE[PROZESS_ANSEHEN].lauf(input, 'http://test', person ?? undefined, sicht ? { sicht } as never : undefined).then(r => (typeof r === 'string' ? r : String((r as { meldung?: unknown }).meldung ?? JSON.stringify(r))));
  const bestand = async <T>(name: string) => (await db.loadJson<T>(name));
  let prozesseName = '';

  beforeAll(async () => {
    globalThis.fetch = (async (url: unknown) => { netz++; throw new Error(`Netz im Test gesperrt: ${String(url).slice(0, 80)}`); }) as typeof fetch;
    await kontenSaeen();
    db = await import('@/lib/store/local-db');
    const { leererBestand } = await import('@/lib/crm/speicher');
    await db.saveJson('crm', leererBestand());
    await db.saveJson('kontakte', { kontakte: [] });
    await db.saveJson('tasks', { tasks: [], projects: [] });
    // Ein Werkstatt-Prozess im Probelauf mit Version 1; der Entwurf ist seitdem geändert (ein Schritt heißt anders).
    const V1 = definition([schritt(10, 'Anrufen', 1), schritt(13, 'Fertig', 2, { form: 'ende', ende: { ergebnis: 'erfolg' } })], { laeuftAls: 'person-a', geaendertVon: 'person-a' });
    const ENTWURF = definition([schritt(10, 'Anrufen und nachfassen', 1), schritt(13, 'Fertig', 2, { form: 'ende', ende: { ergebnis: 'erfolg' } })], { laeuftAls: 'person-a', geaendertVon: 'person-a', fassung: 2 });
    const { prozesseBestand } = await import('@/lib/prozesse/definition');
    prozesseName = prozesseBestand(HAUS);
    await db.saveJson(prozesseName, { v: 1, prozesse: [{ id: PZ, entwurf: ENTWURF, status: 'probelauf', angelegtAm: J, angelegtVon: 'person-a', entwurfAm: J, entwurfVon: 'person-a', versionen: [{ nr: 1, name: 'v1', am: J, von: 'person-a', definition: V1 }] }] });
  });

  it('Modus Privat: für KEINE Aktion des Pakets entsteht eine Karte; fremder Haushalt und ohne Person ebenso', async () => {
    for (const a of AKTIONEN_PROZESSE) expect(await vorbereiten(a.id, GUELTIG[a.id], 'person-a', 'privat'), a.id).toContain(AKTION_NUR_BUSINESS);
    expect(await vorbereiten('kontakt_takt', GUELTIG.kontakt_takt, 'gast')).toMatch(/Haushalt/);
    expect(await vorbereiten('kontakt_takt', GUELTIG.kontakt_takt, 'kunde')).toMatch(/Haushalt/);
    expect(await vorbereiten('kontakt_takt', GUELTIG.kontakt_takt, null)).toMatch(/Keine Person/);
    expect(await karten()).toHaveLength(0);
  });

  it('Stellschraube: Karte schreibt nichts; Dienstweg nie; Ja aus der Sitzung schreibt; zweite Karte mit altem Stand → 409; Konto „nur Business“ → 403', async () => {
    const { stellschraubenBestand } = await import('@/lib/prozesse/stellschrauben-werte-server');
    const name = stellschraubenBestand(HAUS);
    expect(await vorbereiten('stellschraube_setzen', { id: 'buchung.halteMin', zahl: 45 })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await vorbereiten('stellschraube_setzen', { id: 'treppe.reportTage', zahl: 21 })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(JSON.stringify(await bestand(name) ?? {})).not.toContain('halteMin');
    const k1 = await karteZu('stellschraube_setzen', 'halteMin'), k2 = await karteZu('stellschraube_setzen', 'reportTage');
    expect(k1.nachher).toMatch(/Buchung · Platz halten → 45 Minuten/);
    expect(typeof k1.eingabe.stand).toBe('string');
    // Über den Dienstweg (Kanal) wird nichts ausgeführt; eine andere Person gibt nicht frei.
    expect(await ja(k1, false)).toMatchObject({ ok: false });
    expect(await ja(k1, true, 'person-b')).toMatchObject({ ok: false, status: 403 });
    expect(JSON.stringify(await bestand(name) ?? {})).not.toContain('halteMin');
    const r = await ja(k1);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect((await bestand<{ werte: Record<string, unknown> }>(name))?.werte).toEqual({ 'buchung.halteMin': 45 });
    // Die zweite Karte hält den ALTEN Stand: 409, nichts geändert, die Karte bleibt offen.
    expect(await ja(k2)).toMatchObject({ ok: false, status: 409 });
    expect((await bestand<{ werte: Record<string, unknown> }>(name))?.werte).toEqual({ 'buchung.halteMin': 45 });
    // Ein Konto „nur Business“ sieht die Werte, ändert sie aber nicht (403 der Route).
    expect(await vorbereiten('stellschraube_setzen', { id: 'buchung.halteMin', vorgabe: true }, 'team-c')).toMatch(/NICHT AUSGEFÜHRT/);
    const kc = await karteZu('stellschraube_setzen', '', 'team-c');
    expect(await ja(kc, true, 'team-c')).toMatchObject({ ok: false, status: 403 });
    expect((await bestand<{ werte: Record<string, unknown> }>(name))?.werte).toEqual({ 'buchung.halteMin': 45 });
  });

  it('Wertelisten und Stammdaten: Liste, Takt, Ziel, Schraube, Wahrscheinlichkeit, Kundennummer — erst das Ja schreibt ins CRM', async () => {
    const schritte: [string, Record<string, unknown>][] = [
      ['werteliste_setzen', { liste: 'branchen', werte: 'Beispielbranche; Zweite Branche' }], ['kontakt_takt', { kreis: 'B', tage: 45 }], ['vertriebsziel_setzen', { ziel: 'sqlMonat', wert: 6 }],
      ['markttraktion_stellschraube', { id: 'nachfassWerktage', wert: 3 }], ['stufe_wahrscheinlichkeit', { stufe: 'angebot', prozent: 70 }], ['kundennummer_format', { format: 'K-{JJ}-{NR4}' }],
    ];
    for (const [a, f] of schritte) expect(await vorbereiten(a, f), a).toMatch(/NICHT AUSGEFÜHRT/);
    expect(JSON.stringify(await bestand('crm'))).not.toMatch(/Beispielbranche|K-\{JJ\}/);
    for (const [a] of schritte) { const k = await karteZu(a); expect(await ja(k, false), a).toMatchObject({ ok: false }); const r = await ja(k); expect(r, `${a}: ${JSON.stringify(r)}`).toMatchObject({ ok: true }); }
    const crm = await bestand<{ wertelisten: Record<string, unknown>; wahrscheinlichkeiten: Record<string, number>; kundennummern: { format?: string } }>('crm');
    expect(crm?.wertelisten).toMatchObject({ branchen: ['Beispielbranche', 'Zweite Branche'], kadenzTage: { B: 45 }, ziele: { sqlMonat: 6 }, stellschrauben: { nachfassWerktage: 3 } });
    expect(crm?.wahrscheinlichkeiten).toMatchObject({ angebot: 70 });
    expect(crm?.kundennummern?.format).toBe('K-{JJ}-{NR4}');
    // Ein Fehler des Servers lässt die Karte offen und ändert nichts (Format ohne laufende Nummer).
    expect(await vorbereiten('kundennummer_format', { format: 'OHNE-NUMMER' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('kundennummer_format', 'OHNE-NUMMER'))).toMatchObject({ ok: false, status: 400 });
    expect((await bestand<{ kundennummern: { format?: string } }>('crm'))?.kundennummern?.format).toBe('K-{JJ}-{NR4}');
  });

  it('Einwand-Antworten: eigene Sätze auf Ja; Stand-Konflikt 409; „nur Business“ 403', async () => {
    const { einwandAntwortenName } = await import('@/lib/crm/einwaende-server');
    const name = einwandAntwortenName(HAUS);
    expect(await vorbereiten('einwand_antworten', { art: 'preis', antwort1: 'Erster eigener Satz.', antwort2: 'Zweiter eigener Satz.' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await vorbereiten('einwand_antworten', { art: 'budget', antwort1: 'Satz zum Budget.' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await vorbereiten('einwand_antworten', { art: 'spaeter', antwort1: 'Satz vom Team-Konto.' }, 'team-c')).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await bestand(name)).toBeNull();
    const kc = await karteZu('einwand_antworten', 'Team-Konto', 'team-c');
    expect(await ja(kc, true, 'team-c')).toMatchObject({ ok: false, status: 403 });
    const r = await ja(await karteZu('einwand_antworten', 'Erster eigener'));
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect((await bestand<{ antworten: Record<string, string[]> }>(name))?.antworten).toEqual({ preis: ['Erster eigener Satz.', 'Zweiter eigener Satz.'] });
    expect(await ja(await karteZu('einwand_antworten', 'Budget'))).toMatchObject({ ok: false, status: 409 });
    expect(Object.keys((await bestand<{ antworten: Record<string, string[]> }>(name))?.antworten ?? {})).toEqual(['preis']);
  });

  it('Scoring: eine Schwelle mit dem gelesenen Stand; falscher Stand → 409; Fassung nur auf Ja', async () => {
    const { scoringDateiLaden, scoringStand } = await import('@/lib/crm/scoring-server');
    const vorher = (await scoringDateiLaden()).einstellungen;
    const text = await ansehen({ teil: 'einstellungen' });
    const stand = /SCORING · Stand (\S+)/.exec(text)?.[1] ?? '';
    expect(stand).toBe(scoringStand(vorher));
    expect(await vorbereiten('scoring_schwelle', { feld: 'sales', punkte: vorher.sales.schwelle + 2, stand: 'falscher-stand' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('scoring_schwelle', 'falscher-stand'))).toMatchObject({ ok: false, status: 409 });
    expect((await scoringDateiLaden()).einstellungen.sales.schwelle).toBe(vorher.sales.schwelle);
    expect(await vorbereiten('scoring_schwelle', { feld: 'sales', punkte: vorher.sales.schwelle + 2, stand })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('scoring_schwelle', stand);
    expect(await ja(k, false)).toMatchObject({ ok: false });
    const r = await ja(k);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect((await scoringDateiLaden()).einstellungen.sales.schwelle).toBe(vorher.sales.schwelle + 2);
    // Fassung: zurück auf den Standard — Karte, dann Ja.
    expect(await vorbereiten('scoring_fassung', { fassung: 'standard' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await scoringDateiLaden()).einstellungen.sales.schwelle).toBe(vorher.sales.schwelle + 2);
    const rf = await ja(await karteZu('scoring_fassung'));
    expect(rf, JSON.stringify(rf)).toMatchObject({ ok: true });
    expect((await scoringDateiLaden()).einstellungen.sales.schwelle).toBe(vorher.sales.schwelle);
  });

  it('Playbook: anpassen, kopieren, eigene Kopie löschen (nur Klick aus der Sitzung), System-Vorlage nie löschbar', async () => {
    const { playbookBestandLesen, vorlagenHaushalt } = await import('@/lib/crm/vorlagen-anpassung-server');
    const { PLAYBOOKS } = await import('@/lib/crm/kampagnen');
    const pb = PLAYBOOKS.find(p => p.id !== 'vernetzen')!.id;
    const lies = async () => playbookBestandLesen(await vorlagenHaushalt());
    expect(await vorbereiten('playbook_aendern', { id: pb, kennzahl: 'Intros je Monat', schritte: '0: Erste Nachricht; 4: Nachfassen' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(Object.keys((await lies()).geaendert)).toHaveLength(0);
    const r1 = await ja(await karteZu('playbook_aendern'));
    expect(r1, JSON.stringify(r1)).toMatchObject({ ok: true });
    expect((await lies()).geaendert[pb]).toMatchObject({ kennzahl: 'Intros je Monat', schritte: [{ tag: 0, text: 'Erste Nachricht' }, { tag: 4, text: 'Nachfassen' }] });
    expect(await vorbereiten('playbook_kopieren', { id: pb, name: 'Eigene Fassung' })).toMatch(/NICHT AUSGEFÜHRT/);
    const r2 = await ja(await karteZu('playbook_kopieren'));
    expect(r2, JSON.stringify(r2)).toMatchObject({ ok: true });
    const eigene = (await lies()).eigene;
    expect(eigene.map(e => e.name)).toEqual(['Eigene Fassung']);
    // Löschen: über den Dienstweg nie; System-Vorlage lehnt der Server ab (400), die eigene Kopie geht.
    expect(await vorbereiten('playbook_loeschen', { id: pb })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('playbook_loeschen', pb))).toMatchObject({ ok: false, status: 400 });
    expect(await vorbereiten('playbook_loeschen', { id: eigene[0].id })).toMatch(/NICHT AUSGEFÜHRT/);
    const kl = await karteZu('playbook_loeschen', eigene[0].id);
    expect(await ja(kl, false)).toMatchObject({ ok: false, status: 403 });
    expect((await lies()).eigene).toHaveLength(1);
    const r3 = await ja(kl);
    expect(r3, JSON.stringify(r3)).toMatchObject({ ok: true });
    expect((await lies()).eigene).toHaveLength(0);
    // Zurück auf den Standard nimmt die Abweichung wieder heraus; Konto „nur Business“ ändert Vorlagen nie.
    expect(await vorbereiten('playbook_standard', { id: pb }, 'team-c')).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('playbook_standard', '', 'team-c'), true, 'team-c')).toMatchObject({ ok: false, status: 403 });
    expect(await vorbereiten('playbook_standard', { id: pb })).toMatch(/NICHT AUSGEFÜHRT/);
    const r4 = await ja(await karteZu('playbook_standard'));
    expect(r4, JSON.stringify(r4)).toMatchObject({ ok: true });
    expect((await lies()).geaendert[pb]).toBeUndefined();
  });

  it('Event-Vorlage: Plätze und Ablauf auf Ja', async () => {
    const { eventBestandLesen, vorlagenHaushalt } = await import('@/lib/crm/vorlagen-anpassung-server');
    const { VORLAGEN } = await import('@/lib/crm/eventplanung');
    const id = VORLAGEN[0].id;
    expect(await vorbereiten('eventvorlage_aendern', { id, kapazitaet: (VORLAGEN[0].kapazitaet ?? 10) + 3, ablauf: '18:30 Einlass; 19:00 Begrüßung' })).toMatch(/NICHT AUSGEFÜHRT/);
    const r = await ja(await karteZu('eventvorlage_aendern'));
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect((await eventBestandLesen(await vorlagenHaushalt())).geaendert[id]).toMatchObject({ kapazitaet: (VORLAGEN[0].kapazitaet ?? 10) + 3, ablauf: [{ zeit: '18:30', punkt: 'Einlass' }, { zeit: '19:00', punkt: 'Begrüßung' }] });
  });

  it('Vertragsvorlage: aus Gerüst anlegen, Kopfdaten ändern (Paragraphen bleiben), Prüfvermerk, Archiv; Stand-Konflikt 409; „nur Business“ 403', async () => {
    const { vorlagenLaden } = await import('@/lib/vertraege/server');
    expect(await vorbereiten('vertragsvorlage_anlegen', { geruest: 'start-nda' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await vorlagenLaden(HAUS)).vorlagen).toHaveLength(0);
    const k0 = await karteZu('vertragsvorlage_anlegen');
    expect(await ja(k0, false)).toMatchObject({ ok: false });
    const r0 = await ja(k0);
    expect(r0, JSON.stringify(r0)).toMatchObject({ ok: true });
    const [v] = (await vorlagenLaden(HAUS)).vorlagen;
    expect(v.paragraphen.length).toBeGreaterThan(2);
    // Zwei Karten auf demselben Stand: die erste geht, die zweite ist veraltet.
    expect(await vorbereiten('vertragsvorlage_aendern', { id: v.id, titel: 'NDA Standard', anrede: 'Du' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await vorbereiten('vertragsvorlage_geprueft', { id: v.id, am: '2026-12-01', notiz: 'Kanzlei Beispiel' })).toMatch(/NICHT AUSGEFÜHRT/);
    const ka = await karteZu('vertragsvorlage_aendern'), kp = await karteZu('vertragsvorlage_geprueft');
    expect(ka.nachher).toMatch(/Paragraphen bleiben unverändert/);
    const r1 = await ja(ka);
    expect(r1, JSON.stringify(r1)).toMatchObject({ ok: true });
    const nach = (await vorlagenLaden(HAUS)).vorlagen[0];
    expect([nach.titel, nach.anrede, JSON.stringify(nach.paragraphen)]).toEqual(['NDA Standard', 'Du', JSON.stringify(v.paragraphen)]);
    expect(await ja(kp)).toMatchObject({ ok: false, status: 409 });
    expect((await vorlagenLaden(HAUS)).vorlagen[0].pruefung?.anwaltlichGeprueftAm).toBeUndefined();
    // Neu vorbereitet: Vermerk und Archiv.
    expect(await vorbereiten('vertragsvorlage_geprueft', { id: v.id, am: '2026-12-01' })).toMatch(/NICHT AUSGEFÜHRT/);
    const r2 = await ja(await karteZu('vertragsvorlage_geprueft', '2026-12-01'));
    expect(r2, JSON.stringify(r2)).toMatchObject({ ok: true });
    expect((await vorlagenLaden(HAUS)).vorlagen[0].pruefung).toMatchObject({ anwaltlichGeprueftAm: '2026-12-01', von: 'person-a' });
    expect(await vorbereiten('vertragsvorlage_archivieren', { id: v.id }, 'team-c')).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('vertragsvorlage_archivieren', '', 'team-c'), true, 'team-c')).toMatchObject({ ok: false, status: 403 });
    expect(await vorbereiten('vertragsvorlage_archivieren', { id: v.id })).toMatch(/NICHT AUSGEFÜHRT/);
    const r3 = await ja(await karteZu('vertragsvorlage_archivieren'));
    expect(r3, JSON.stringify(r3)).toMatchObject({ ok: true });
    expect((await vorlagenLaden(HAUS)).vorlagen[0].archiviert).toBe(true);
    // Unbekannte Kennung → keine Karte.
    expect(await vorbereiten('vertragsvorlage_aendern', { id: 'vv-gibt-es-nicht', titel: 'T' })).toMatch(/Nicht gefunden/);
    // Eigene Art.
    expect(await vorbereiten('vertragsart_anlegen', { label: 'Kooperation' })).toMatch(/NICHT AUSGEFÜHRT/);
    const r4 = await ja(await karteZu('vertragsart_anlegen'));
    expect(r4, JSON.stringify(r4)).toMatchObject({ ok: true });
    expect((await vorlagenLaden(HAUS)).arten?.map(a => a.label)).toEqual(['Kooperation']);
  });

  it('Probelauf (lesen): Schritte „würde …“, nur Business, nur Haushalt — und KEIN Bestand ändert sich', async () => {
    const vorher = JSON.stringify(await bestand(prozesseName));
    const kartenVorher = (await karten()).length;
    const t = await ansehen({ prozess: PZ, teil: 'probelauf' }, 'person-a', 'business');
    expect(t).toMatch(/PROBELAUF pz-.* · \d+ Schritte/);
    expect(t).toMatch(/erfundenes Beispiel — nichts gesendet, nichts angelegt, kein Modell gefragt/);
    expect(t).toContain('Anrufen und nachfassen');
    // Die Kopfzeile trägt keine Titel (nur Kennung und Zahlen) — die stehen im gekapselten Block.
    expect(t.split('\n')[0]).not.toContain('Anrufen');
    expect(await ansehen({ prozess: PZ, teil: 'probelauf', quelle: 'version' })).toMatch(/jüngste Version/);
    expect(JSON.stringify(await bestand(prozesseName))).toBe(vorher);
    expect((await karten()).length).toBe(kartenVorher);
    expect(await ansehen({ prozess: PZ, teil: 'probelauf' }, 'person-a', 'privat')).toContain(LIEFERUNG_NUR_BUSINESS);
    expect(await ansehen({ prozess: PZ, teil: 'probelauf' }, 'gast')).toMatch(/nicht freigegeben/);
    expect(await ansehen({ teil: 'probelauf' })).toMatch(/fehlt der Prozess/);
    expect(await ansehen({ teil: 'alles' })).toMatch(/probelauf, stellschrauben oder einstellungen/);
  });

  it('Stellschrauben und Einstellungen lesen: Kennungen, Werte, Stand — fremder Haushalt nichts, Privat nichts', async () => {
    const s = await ansehen({ teil: 'stellschrauben' });
    expect(s).toMatch(/buchung\.halteMin · Platz halten · jetzt 45 Minuten \(geändert; Vorgabe 30 Minuten\) · Zahl 5–240 \(Feld zahl\)/);
    expect(s).toMatch(/head\.sales\.power_hour\.an · .* · jetzt an \(Vorgabe\) · Schalter \(Feld an\)/);
    const e = await ansehen({ teil: 'einstellungen' });
    expect(e).toMatch(/branchen: 2 eigene — Beispielbranche; Zweite Branche/);
    expect(e).toMatch(/KONTAKT-TAKT.*B 45 \(Vorgabe \d+\)/);
    expect(e).toMatch(/nachfassWerktage · .* · jetzt 3 Werktage/);
    expect(e).toMatch(/angebot 70 \(von Hand; Standard 75\)/);
    expect(e).toMatch(/PLAYBOOKS \(\d+\)/);
    expect(e).toMatch(/EINWAND-ANTWORTEN.*preis 2/);
    expect(e).toMatch(/5 von 5 Abschnitten lesbar/);
    for (const teil of ['stellschrauben', 'einstellungen']) {
      expect(await ansehen({ teil }, 'gast'), teil).toMatch(/nicht freigegeben/);
      expect(await ansehen({ teil }, 'person-a', 'privat'), teil).toContain(LIEFERUNG_NUR_BUSINESS);
    }
  });

  it('Prozess: pausieren und Entwurf veröffentlichen — Stand je Prozess, veraltete Karte 409, „nur Business“ 403, Dienstweg nie', async () => {
    const lies = async () => (await bestand<{ prozesse: { id: string; status: string; versionen: { nr: number; name: string }[] }[] }>(prozesseName))!.prozesse[0];
    expect(await vorbereiten('prozess_veroeffentlichen', { prozess: PZ, name: 'Zweite Fassung', notiz: 'Schritt umbenannt' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await vorbereiten('prozess_status', { prozess: PZ, status: 'pausiert' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await vorbereiten('prozess_status', { prozess: PZ, status: 'pausiert' }, 'team-c')).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await lies()).versionen).toHaveLength(1);
    const kv = await karteZu('prozess_veroeffentlichen');
    expect(kv.nachher).toMatch(/„Probe“: Entwurf wird als neue Version „Zweite Fassung“ veröffentlicht/);
    expect(await ja(kv, false)).toMatchObject({ ok: false, status: 403 });
    expect(await ja(await karteZu('prozess_status', '', 'team-c'), true, 'team-c')).toMatchObject({ ok: false, status: 403 });
    const r = await ja(kv);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect((await lies()).versionen.map(v => `${v.nr}:${v.name}`)).toEqual(['1:v1', '2:Zweite Fassung']);
    // Die Status-Karte hält den Stand VOR dem Veröffentlichen → 409, der Prozess läuft weiter im Probelauf.
    expect(await ja(await karteZu('prozess_status'))).toMatchObject({ ok: false, status: 409 });
    expect((await lies()).status).toBe('probelauf');
    expect(await vorbereiten('prozess_status', { prozess: PZ, status: 'pausiert' })).toMatch(/NICHT AUSGEFÜHRT/);
    const rs = await ja(await karteZu('prozess_status'));
    expect(rs, JSON.stringify(rs)).toMatchObject({ ok: true });
    expect((await lies()).status).toBe('pausiert');
    // Unbekannter Prozess → keine Karte.
    expect(await vorbereiten('prozess_status', { prozess: 'pz-00000000-0000-4000-8000-000000000099', status: 'pausiert' })).toMatch(/Nicht gefunden/);
  });

  it('kein Netz in diesem Lauf', () => { expect(netz).toBe(0); });
});

describe('Textformen der Lese-Teile (rein)', () => {
  it('Stellschrauben: jede Kennung steht da, geänderte mit Vorgabe', () => {
    const t = stellschraubenText({ 'kapa.machbarBis': 60 }, { 'kapa.machbarBis': 60 });
    expect(t).toMatch(/kapa\.machbarBis · Machbar bis · jetzt 60 % der freien Zeit \(geändert; Vorgabe 70 % der freien Zeit\)/);
    expect(t).toMatch(/head\.sales\.wochenreview\.wochentag · .* jetzt 5 \(Fr\)/);
  });
  it('Probelauf: Zähler in der Kopfzeile, sperrende Punkte genannt', () => {
    const s = [{ knotenId: fk(10), status: 'wuerde', text: 'würde eine Aufgabe anlegen' }, { knotenId: fk(11), status: 'freigabe', text: 'würde senden', kostenCent: 2 }];
    expect(probeZahlen(s, [{ stufe: 'fehler', text: 'Postfach fehlt' }])).toBe('2 Schritte · 1 mit Freigabe · 1 offene Punkte (1 sperren das Veröffentlichen)');
    expect(probelaufText(PZ, 'entwurf', s, [{ stufe: 'fehler', text: 'Postfach fehlt', knotenId: fk(11) }], 2)).toMatch(/2\. \[fk-.*\] braucht Freigabe: würde senden \(ca\. 2 ct\)[\s\S]*fehler \[fk-.*\]: Postfach fehlt[\s\S]*ca\. 2 ct/);
  });
  it('Einstellungen: ein nicht lesbarer Abschnitt wird genannt, nie geraten', () => {
    const t = einstellungenText({ scoring: { stand: 'sc-9', einstellungen: { marketing: { schwelle: 8 }, sales: { schwelle: 28 }, temperaturAb: { lau: 5, warm: 12, heiss: 25 } } } });
    expect(t).toMatch(/WERTELISTEN: nicht lesbar\./);
    expect(t).toMatch(/SCORING · Stand sc-9 .*marketing \(MQL ab\) 8 · sales \(SQL ab\) 28 · lau 5 · warm 12 · heiss 25/);
    expect(t).toMatch(/PLAYBOOKS: nicht lesbar\./);
  });
});
