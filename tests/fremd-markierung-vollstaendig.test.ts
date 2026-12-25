// Wächter (23.12., Nachtplan Punkt 2): jedes Werkzeug, dessen Ergebnis Text Dritter tragen kann (Mails, Kontaktnotizen, Aufgabentitel, Follow-up-Texte,
// Transkripte, Web, Dateien, WhatsApp, Gesprächsmitschriften, Bank-Verwendungszwecke), trägt in lib/werkzeuge/einordnung.ts eine Fremd-Quelle — damit
// das Gespräch danach „fremd gelesen“ ist — bzw. (Agenten-Werkzeuge) kapselt selbst. Werkzeuge, die bewusst nur Kennungen, Zahlen, Zustände und
// eigene feste Sätze liefern, stehen in OHNE_FREMDTEXT mit Grund; ein neues Lese-Werkzeug muss in eine der beiden Listen (sonst rot).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { FREMD_WERKZEUGE, SELBST_GEKAPSELT } from '@/lib/manni/fremd';

/** Register-Werkzeuge (Manni) mit Text Dritter → Fremd-Quelle Pflicht. */
const FREMD_TRAEGT: readonly string[] = [
  // Aufgaben, Planung, Kalender (Titel können aus Mails stammen)
  'meine_aufgaben', 'aufgaben_lage', 'projekt_unterlagen', 'datei_lesen', 'suche_arbeit', 'termine_lesen', 'planung_lage', 'plan_pruefen',
  'heute_lage', 'projekt_struktur', 'firmen_aufgaben_lage', // 24.12.: Space-Namen (Kartei/Register) wie projekt_struktur
  'brain_vorschlaege', // 24.12.: Titel der Brain-Vorschläge (können aus Läufen über fremden Text stammen) — gekapselt
  // Belege/Bank (Empfänger offener Rechnungen) — 24.12. nachgezogen
  'haushalt_stand',
  // Post, Dateien, Gespräche
  'mails_suchen', 'mail_faden_lesen', 'lies_postfach', 'mail_antwort_vorbereiten', 'datei_eingang', 'buchungsanfragen_lage', 'visitenkarte_lesen',
  'gespraech_auswerten', 'fruehere_gespraeche', 'tagesbilanz_lesen',
  'ausblick_lesen', // 25.12.: Titel von Fristen/Aufgaben der nächsten 14 Tage — gekapselt
  // Wissen, Gedächtnis, Web
  'suche_wissen', 'lies_notiz', 'frag_gedaechtnis', 'head_fragen',
  // Markttraktion (Notizen, Aktivitäten, Namen)
  'suche_kontakt', 'crm_lage', 'crm_suche', 'kontakt_akte', 'firma_akte', 'pipeline', 'mandate_lage', 'angebote_lage', 'kampagnen_lage', 'events_lage',
  'besuche_lage', 'marketing_lage', 'kennzahlen', 'sales_lage', 'qualifizierung_lage', 'stammdaten_lage', 'datenqualitaet', 'heads_lage', 'crm_datei_lesen',
  'deals_in_gefahr', 'prognose', 'deals_haengen', 'leads_eingeschlafen', 'rechnungen_lage', 'gespraeche_muster', 'automatik_lage', 'was_haengt',
  'vertrieb_woche', 'funde_stand', 'antworten_woche', 'lead_fit',
  // Finanzen (Bank-Empfänger, Verwendungszwecke, Belege)
  'haushalt_buchungen', 'finanzen_lage', 'buchhaltung_lage',
  // Lieferung, Prozesse, Unternehmen
  'lieferung_lage', 'prozess_ansehen', 'fulfillment_lage', 'unternehmen_akte',
];

/** Agenten-Werkzeuge (Heads/Mitarbeiter) mit Text Dritter — liefern die Quelle selbst und kapseln selbst. */
const AGENT_KAPSELT: readonly string[] = ['wissen_suchen', 'medien_suchen', 'gesundheit_unterlagen', 'vertrag_checkliste', 'web_lesen', 'fall_unterlagen', 'dossier_teile'];

/** Geprüft (23.12.): kein Text Dritter im Ergebnis — nur Kennungen, Zahlen, Zustände, feste bzw. eigene Sätze. */
const OHNE_FREMDTEXT: Readonly<Record<string, string>> = {
  freie_zeit: 'nur Zeiten',
  rueckfrage_stellen: 'nur die eigene Frage und Antwort-Knöpfe, die das Modell selbst formuliert — nichts aus einem Bestand',
  waechter_liste: 'eigene Wächter: Kennungen, Kennzahl-Namen aus dem Register, Schwellen der Person',
  leben_lage: 'Lebens-Überblick (24.12.): nur Zahlen, Tage, feste Wörter und Kennungen — nie Titel, Notizen oder Text der anderen Person',
  kapazitaet_lage: 'Stunden, Kennungen, Status — nie Labels (zeitFokusText)',
  inbox_lage: 'nur ig-Kennung, Fach, Zähler — Betreff/Absender bewusst nicht',
  postfaecher_lage: 'nur eigene Postfächer mit eigener Adresse',
  termin_brief: 'Kennungen, Stufe, weiterWenn aus der eigenen Stufen-Tabelle',
  anruf_vorbereiten: 'Kennungen, Zahlen, Arten; Einwände nur als Art',
  deal_gruende: 'gezählte Gründe aus fester Liste',
  vertrieb_naechste_schritte: 'Kennungen und Karten',
  vertrieb_montag: 'Zahlen und feste Fokus-Sätze (fokusPunkte)',
  einwaende_haeufig: 'Kategorien, Zahlen, eigene Antwortsätze des Haushalts',
  einwand_antwort: 'Einwand-Art und eigene/vorgegebene Antworten, nie der Wortlaut',
  followup_regeln_lage: 'eigene Regeln: Kennungen, Stichtage, eigener Betreff',
  freigaben_lage: 'nur Kennungen, Wirkung, Alter',
  netzwerk_lage: 'nur Kennungen, Zahlen, Zustände',
  marketing_stand: 'Kennungen, Zahlen, Zustände (Social-Titel über crmAntwort gekapselt)',
  kanaele_stand: 'Kennungen, Zahlen, Zustände, eigene Titel',
  manni_woche: 'Zahlen und feste Sätze',
  unternehmen_lage: 'Pflicht-Titel aus festem Katalog, Risiko-/Beschluss-Titel ausgeschlossen',
  gesellschaften_lesen: 'eigenes Register, Bezüge nur als Kennung',
  liquiplan_lage: 'eigene Planposten, Beträge, Daten',
  routinen_lage: 'eigene Routinen des Haushalts',
  gesundheit_lage: 'eigene Gesundheitsangaben der Person (Art. 9, Einwilligung b)',
  einkauf_lage: 'eigene Liste und Gerichte',
  familie_lage: 'eigene Familien-Einträge; Wochencheck setzt die Quelle dynamisch (FAMILIE_FREMD_QUELLE)',
  extern_oeffnen: 'nur Kennung und Kanal ans Modell',
  gesundheits_index: 'Index-Zahlen (Art.-9-Wege, keine Texte Dritter)',
  trainingsplan_lesen: 'eigener Trainingsplan',
  business_index: 'Kennzahlen',
  prozesse_lage: 'eigene Prozesse, Zustände',
  brevo_lage: 'nur Zahlen und Zustände (brevoText)',
  buchungslinks_lesen: 'eigene Buchungsseiten (Titel, Dauer, Link)',
  ablauf_lage: 'Kennungen, Zahlen, Zustände — eine Lage mit <fremde_daten lehnt der Kern ab',
};

describe('Fremd-Markierung vollständig', () => {
  it('jedes fremd-tragende Register-Werkzeug hat eine Fremd-Quelle und steht in FREMD_WERKZEUGE', () => {
    const fehlt = FREMD_TRAEGT.filter(n => !EINORDNUNG[n]?.fremd || !FREMD_WERKZEUGE[n]);
    expect(fehlt).toEqual([]);
  });

  it('Agenten-Werkzeuge mit Text Dritter kapseln selbst — und die Agenten-Schleife übernimmt die Marke (kein zweiter Rahmen, keine Kürzung im Rahmen)', () => {
    const fehlt = AGENT_KAPSELT.filter(n => !EINORDNUNG[n] || EINORDNUNG[n].herkunft !== 'agent');
    expect(fehlt).toEqual([]);
    const g = readFileSync('lib/agenten/gespraech.ts', 'utf8');
    expect(g).toContain('quelle: w.quelle, gekapselt: true');
    expect(g).toContain('quelle: WISSEN_QUELLE, gekapselt: true');
    for (const datei of ['lib/agenten/wissen-werkzeug.ts', 'lib/agenten/medien-werkzeuge.ts', 'lib/agenten/unterlagen-werkzeug.ts', 'lib/agenten/recht-werkzeuge.ts']) {
      expect(readFileSync(datei, 'utf8'), datei).toMatch(/fremd\([A-Z_]+_QUELLE/);
    }
  });

  it('ein Werkzeug, das sich als gekapselt meldet, nennt auch seine Quelle (sonst gilt das Gespräch nicht als „fremd gelesen“)', () => {
    const ohne = Object.entries(EINORDNUNG).filter(([, e]) => e.herkunft === 'zoe' && e.gekapselt && !e.fremd).map(([n]) => n);
    expect(ohne).toEqual([]);
  });

  it('jedes lesende Register-Werkzeug ist eingeordnet: Fremd-Quelle oder geprüft ohne Text Dritter', () => {
    const offen = Object.entries(EINORDNUNG)
      .filter(([n, e]) => e.herkunft === 'zoe' && e.rechte === 'lesen' && !e.fremd && !(n in OHNE_FREMDTEXT))
      .map(([n]) => n);
    expect(offen).toEqual([]);
  });

  it('Listen sind nicht verwaist', () => {
    const unbekannt = [...FREMD_TRAEGT, ...AGENT_KAPSELT, ...Object.keys(OHNE_FREMDTEXT)].filter(n => !EINORDNUNG[n]);
    expect(unbekannt).toEqual([]);
    const doppelt = Object.keys(OHNE_FREMDTEXT).filter(n => EINORDNUNG[n]?.fremd);
    expect(doppelt).toEqual([]);
  });

  it('Lese-Werkzeuge, deren Quelle selbst fremd() ruft, sind als gekapselt markiert (Stichprobe der Quellen)', () => {
    const quelleRuftFremd: Record<string, string> = {
      lead_fit: 'lib/manni/kundengewinnung-werkzeuge.ts',
      unternehmen_akte: 'lib/manni/unternehmen-werkzeuge.ts',
      vertrieb_woche: 'lib/manni/lage-werkzeuge.ts',
      buchhaltung_lage: 'lib/manni/finanz-werkzeuge.ts',
    };
    for (const [n, datei] of Object.entries(quelleRuftFremd)) {
      expect(readFileSync(datei, 'utf8')).toMatch(/fremd\(/);
      expect(SELBST_GEKAPSELT.has(n), n).toBe(true);
    }
  });
});
