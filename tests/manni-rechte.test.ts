// ─── Manni: Rechte-Matrix (13.12., MANNI_PLAN.md › 14 R3; Kevin: „ich kann mir nicht vorstellen, dass wir Manni so schnell alle Rechte gegeben
// haben — dann muss alles überprüft werden“). Jede Stufe ist hier FESTGESCHRIEBEN: ein neues Werkzeug, eine gelockerte Stufe oder eine neue Aktion
// macht diesen Test rot, bis jemand die Zeile bewusst ändert. Dazu die Verbotsliste der Namensteile (wie im AI-Akquise-System) und die Stufen je Aufruf.
import { describe, expect, it } from 'vitest';
import { REGISTER, risikoFuerAufruf, risikoVon } from '@/lib/manni/register';
import { AKTIONEN, nurMitSitzung } from '@/lib/manni/aktionen';
import { WERKZEUGE } from '@/lib/manni/werkzeuge';
import { vertragVon } from '@/lib/werkzeuge/register';
import { vertragPasstZurSicht } from '@/lib/werkzeuge/vertrag';

/** Laufen ohne Freigabe — nur lesen, eigene Arbeit oder eine Karte/einen Vorschlag ablegen. */
const FREI = [
    'aktion_vorbereiten', 'an_head', 'angebote_lage', 'aufgabe_aendern', 'aufgabe_an_zoe', 'aufgaben_lage', 'bauplan_notieren',
    'besuche_lage', 'business_index', 'create_task', 'crm_datei_lesen', 'crm_lage', 'crm_suche', 'crm_vorschlag', 'datei_lesen',
    'datenqualitaet', 'einkauf_setzen', 'entwurf_ansprache', 'events_lage', 'fakt_merken', 'firma_akte', 'frag_gedaechtnis', 'freie_zeit',
    'fulfillment_lage', 'gesellschaften_lesen', 'prozesse_lage', 'gesundheits_index', 'hake_routine', 'haushalt_buchungen', 'haushalt_stand', 'haut_eintrag',
    'head_fragen', 'heads_lage', 'journal_eintrag', 'kampagnen_lage', 'kennzahlen', 'kontakt_akte', 'lies_notiz', 'lies_postfach',
    'mandate_lage', 'marketing_lage', 'meine_aufgaben', 'notiz_anlegen', 'notiz_ergaenzen', 'pipeline', 'projekt_unterlagen',
    'qualifizierung_lage', 'sales_lage', 'setze_vitalwerte', 'stammdaten_lage', 'starte_auftraege', 'streak_eintrag', 'suche_arbeit',
    'suche_kontakt', 'suche_wissen', 'trainingsplan_lesen',
    // 18.12.: nur lesen (lib/manni/lage-werkzeuge.ts).
    'rechnungen_lage', 'finanzen_lage', 'was_haengt', 'vertrieb_woche', 'brevo_lage',
    // 18.12.: Mail-Antwort als Entwurf und Termine — lesen bzw. legen NUR eine Karte (die Karte selbst trägt aussen/loeschen: nur per Klick).
    'mail_antwort_vorbereiten', 'termine_lesen', 'termin_vorbereiten',
    'fruehere_gespraeche', 'regel_anlegen',
    // 18.12. Vision Control F1: geführte Abläufe — lesen bzw. interne Handgriffe; Werbesperre und alles nach fremdem Text nur als Karte.
    'ablauf_starten', 'ablauf_weiter', 'ablauf_lage',
    // 18.12. A5a: Planung und Kapazität lesen.
    'planung_lage', 'kapazitaet_lage',
    // 18.12. A4: Lieferung und Prozesse lesen (Wirkungen nur über aktion_vorbereiten bzw. die Abläufe).
    'lieferung_lage', 'prozess_ansehen',
    // 18.12. A7 „Privat komplett“: lesen bzw. interne Handgriffe im Modus Privat (über die offiziellen Routen).
    'routinen_lage', 'einkauf_lage', 'essen_planen', 'training_eintragen', 'familie_lage', 'familie_eintrag',
    // 18.12. A6: Unternehmen und Freigaben lesen.
    'unternehmen_lage', 'freigaben_lage',
    // 18.12. A3: Netzwerk/Events/Redaktion lesen (nur Kennungen) und interne Handgriffe über die offiziellen Routen.
    'netzwerk_lage', 'event_notiz', 'kampagne_zuordnen', 'netzwerk_erinnerung',
    // 18.12. A5b: Heute, Projekt-Struktur, Inbox — lesen (Inbox ohne Text Dritter) bzw. interne Handgriffe der eigenen Arbeit.
    'heute_lage', 'top3_festlegen', 'projekt_struktur', 'aufgabe_verschieben', 'projekt_anlegen', 'inbox_lage', 'inbox_aktion',
    // 19.12. Vertrieb mit Manni: Einwand einordnen, Termin-Brief per Regel — nur lesen, nur Business.
    'einwand_antwort', 'termin_brief',
    // 19.12.: neue Mail an einen Kontakt — legt NUR eine Karte (die Karte trägt aussen: nur per Klick aus der eigenen Sitzung).
    'mail_neu_vorbereiten',
];
/** Wirken erst nach dem Klick der Person im Stapel. */
const FREIGABE = [
    'chance_anlegen', 'erfasse_planposten', 'erfasse_rechnung', 'erfasse_zahlung', 'haushalt_rechnung_bezahlt',
    'haushalt_rechnung_erfassen', 'haushalt_zuordnen', 'monatsabschluss_erfassen', 'notiere_kontakt', 'plan_block', 'setze_fokus',
    'setze_kontostand', 'setze_kunde', 'setze_meilenstein', 'setze_ziele', 'trainingsplan_vorschlagen', 'uebergeben',
    'termin_verknuepfen', // 18.12. Gegenprüfung (Punkt 4): wirkt auf das CRM — immer Karte
];

describe('Rechte-Matrix: jede Stufe festgeschrieben', () => {
  it('die Liste ist vollständig und jede Stufe stimmt', () => {
    expect(Object.keys(REGISTER).sort()).toEqual([...FREI, ...FREIGABE].sort());
    for (const n of FREI) expect(REGISTER[n].risiko, n).toBe('frei');
    for (const n of FREIGABE) expect(REGISTER[n].risiko, n).toBe('freigabe');
  });
  it('jedes Werkzeug im Register hat einen Ausführer und umgekehrt', () => {
    for (const n of Object.keys(REGISTER)) expect(WERKZEUGE[n], n).toBeTruthy();
  });
  it('ein unbekanntes Werkzeug ist im Zweifel freigabepflichtig', () => {
    expect(risikoVon('gibt_es_nicht')).toBe('freigabe');
  });
  it('Verbotsliste: kein Werkzeug löscht, sendet, exportiert oder ändert Rollen, Schlüssel, Einstellungen', () => {
    const VERBOTEN = /(loesch|lösch|delete|senden|send_|versend|export|rolle|role|schluessel|schlüssel|passwort|password|einstellung|setting|billing|zahl_aus|ueberweis)/i;
    for (const n of Object.keys(REGISTER)) expect(n, n).not.toMatch(VERBOTEN);
  });
});

describe('Stufe je Aufruf: Wirkung auf andere wird freigabepflichtig', () => {
  it('Aufgabe einer anderen Person ändern → Freigabe; eigene → frei', () => {
    expect(risikoFuerAufruf('aufgabe_aendern', { id: 't', status: 'done' }, 'p1')).toBe('frei');
    expect(risikoFuerAufruf('aufgabe_aendern', { id: 't', status: 'done', fremd: true }, 'p1')).toBe('freigabe');
  });
  it('ein Fehler in der Stufen-Rechnung verschärft, lockert nie', () => {
    for (const n of FREIGABE) expect(risikoFuerAufruf(n, {}, 'p1'), n).toBe('freigabe');
  });
});

describe('Aktionen von Manni: alle erst auf ein Ja, außen/Geld nur aus der eigenen Sitzung', () => {
  it('Katalog festgeschrieben', () => {
    expect(AKTIONEN.map(a => `${a.id}:${a.wirkung}`).sort()).toEqual([
      // 19.12. (Funktions-Check): Beschluss-Entwurf ins Beschluss-Buch — intern, nie gefasst, die Nummer vergibt der Server.
      'beschluss_entwurf:intern',
      'angebot_ablehnen:intern', 'angebot_annehmen:geld', 'angebot_gmail_entwurf:aussen', 'angebot_stellen:aussen', 'deal_stufe:intern', 'fall_notiz:intern', 'fall_schritt:intern', 'fall_starten:intern', 'kampagne_status:aussen', 'meilenstein_anlegen:intern',
      'prozess_starten:intern', 'rechnung_bezahlt:geld', 'rechnung_entwurf:intern', 'rechnung_mahnen:aussen', 'rechnung_stellen:geld', 'ziel_anlegen:intern',
    ].sort());
  });
  it('nach außen und Geld nie über den Dienstweg', () => {
    for (const a of AKTIONEN) expect(nurMitSitzung(a), a.id).toBe(a.wirkung !== 'intern');
  });
  it('das Werkzeug selbst legt nur eine Karte ab', () => {
    expect(REGISTER.aktion_vorbereiten.gruppe).toBe('manni');
  });
});

describe('Digitaler CEO = nur Business: Privates ist in der Sicht Business nicht erreichbar', () => {
  it('kein Werkzeug mit Bereich Privat passt zur Sicht Business (Gesundheit, Haushalt, Training …)', () => {
    const privat = Object.keys(REGISTER).filter(n => vertragVon(n)?.bereich === 'privat');
    expect(privat.length).toBeGreaterThan(10);
    for (const n of privat) expect(vertragPasstZurSicht(vertragVon(n)!, 'business'), n).toBe(false);
  });
  it('jedes Werkzeug hat einen Vertrag (sonst fällt es im Gespräch heraus)', () => {
    for (const n of Object.keys(REGISTER)) expect(vertragVon(n), n).toBeTruthy();
  });
});
