// ─── Vision Control › Werkzeuge in Worten (19.12., Tempo) — rein, client-sicher ───────────────────────────────────────────────────────
// Im Gespräch steht, was Manni gerade tut („liest die Finanzen …“) und was in einer Antwort lief (Chips). Bis 19.12. hatten nur acht
// Werkzeuge einen Klartext — alle anderen erschienen als roher Name („finanzen lage“). Hier steht für JEDES Werkzeug ein kurzer Satzteil.
//
// Warum eine eigene Liste: die Beschreibungen der Werkzeuge (lib/manni/werkzeug-defs.ts) sind lange Anweisungen an das Modell und hängen an
// Server-Modulen — beides gehört nicht in den Browser. Diese Liste ist aus ihnen abgeleitet (je Werkzeug der Kern des ersten Satzes) und über
// den Wächter an sie gebunden (tests/vision-tempo-ablauf.test.ts): jedes Werkzeug der einen Quelle `werkzeugDefs()` hat hier einen Text, kein
// Eintrag ist verwaist. Neues Werkzeug = eine Zeile hier.
//
// Form: Verb in der dritten Person, klein, ohne Punkt — passt hinter den Namen („Manni liest die Finanzen …“) und in einen Chip. Nie eine
// Eingabe, nie ein Name, nie ein Betrag. Fach-Agenten (`run_agent` meldet die Kennung des Agenten) bekommen ihren Namen aus den Agenten-Daten.
// Unbekanntes zeigt nie den Rohnamen, sondern `WERKZEUG_RUECKFALL`.

import { LIVE_AGENTS } from '@/lib/make-one/agents-data';

export const WERKZEUG_RUECKFALL = 'arbeitet';

export const WERKZEUG_WORTE: Readonly<Record<string, string>> = {
  // ── Kern und Bühne ──
  ansicht_zeigen: 'öffnet eine Ansicht',
  aktion_vorbereiten: 'bereitet eine Karte vor',
  an_head: 'gibt einen Auftrag weiter',
  head_fragen: 'fragt einen Head',
  run_agent: 'startet einen Agenten',
  starte_auftraege: 'schickt Agenten in den Hintergrund',
  open_agent: 'schlägt einen Agenten vor',
  suche_arbeit: 'sucht im Brain und in der App',
  suche_wissen: 'sucht im Brain',
  lies_notiz: 'liest eine Notiz',
  notiz_anlegen: 'bereitet ein Protokoll im Brain vor',
  notiz_ergaenzen: 'bereitet eine Ergänzung im Brain vor',
  notiz_aendern: 'bereitet eine Änderung im Brain vor',
  notiz_verknuepfen: 'bereitet eine Verknüpfung im Brain vor',
  fakt_merken: 'merkt sich etwas',
  frag_gedaechtnis: 'sieht im Gedächtnis nach',
  fruehere_gespraeche: 'liest frühere Gespräche',
  regel_anlegen: 'schlägt eine eigene Regel vor',
  claude_auftrag: 'bereitet einen Auftrag für die Entwicklung vor',
  lernsatz_merken: 'schlägt einen Lernsatz vor',
  claude_notiz: 'legt eine Notiz für Claude vor',
  manni_woche: 'schaut auf die Woche zurück',
  tagesbilanz_lesen: 'zieht die Tagesbilanz',
  buchungslinks_lesen: 'holt deinen Buchungslink',
  bauplan_notieren: 'notiert eine Idee im Bauplan',
  // ── Aufgaben, Projekte, Heute ──
  create_task: 'legt eine Aufgabe an',
  aufgaben_lage: 'liest die offenen Aufgaben',
  aufgabe_aendern: 'ändert eine Aufgabe',
  meine_aufgaben: 'sieht nach den Aufgaben, die bei ihm liegen',
  aufgabe_an_zoe: 'übernimmt eine Aufgabe',
  aufgabe_verschieben: 'hängt eine Aufgabe um',
  projekt_struktur: 'liest Spaces und Projekte',
  firmen_aufgaben_lage: 'liest die Aufgaben je Firma',
  projekt_aendern: 'bereitet die Projektänderung vor',
  datei_bearbeiten: 'bereitet die Dateiänderung vor',
  datei_entfernen: 'bereitet das Entfernen der Datei vor',
  brain_vorschlaege: 'liest die Brain-Vorschläge',
  brain_vorschlag_entscheiden: 'bereitet die Entscheidung vor',
  brain_regel_vorbereiten: 'bereitet die Brain-Regel vor',
  projekt_anlegen: 'legt ein Projekt an',
  aufgabe_ablegen: 'bereitet das Ablegen vor',
  projekt_unterlagen: 'liest die Unterlagen eines Projekts',
  datei_lesen: 'liest eine Datei',
  heute_lage: 'liest den heutigen Tag',
  top3_festlegen: 'legt die Top 3 fest',
  // ── Abläufe ──
  ablauf_starten: 'startet einen Ablauf',
  ablauf_weiter: 'macht den nächsten Schritt im Ablauf',
  ablauf_lage: 'liest den Stand des Ablaufs',
  // ── Kalender und Planung ──
  termine_lesen: 'liest die Termine',
  kalender_zuordnung_lage: 'liest die Kalender-Zuordnung',
  wochenvorschlag_lage: 'liest den Wochenvorschlag',
  termin_vorbereiten: 'bereitet einen Termin vor',
  termin_verknuepfen: 'bereitet die Verknüpfung eines Termins vor',
  termin_brief: 'liest den Termin-Brief',
  freie_zeit: 'sucht freie Zeit',
  plan_block: 'schlägt einen Block im Kalender vor',
  planung_lage: 'liest Ziele und Planung',
  kapazitaet_lage: 'liest die Kapazität',
  fokus_schalten: 'bereitet den Fokus-Zähler vor',
  meilenstein_austausch: 'bereitet einen Eintrag am Meilenstein vor',
  datei_eingang: 'liest die Vorschau einer Datei',
  buchungsanfragen_lage: 'liest die offenen Buchungsanfragen',
  plan_pruefen: 'prüft den Plan gegen Zeit, Geld und To-dos',
  visitenkarte_lesen: 'liest die Visitenkarte',
  datei_importieren: 'bereitet die Übernahme einer Tabelle vor',
  datei_ablegen: 'bereitet die Ablage einer Unterlage vor',
  gespraech_auswerten: 'wertet das Gespräch aus und bereitet Vorlagen vor',
  setze_ziele: 'bereitet Ziele vor',
  setze_meilenstein: 'bereitet einen Meilenstein vor',
  setze_fokus: 'bereitet den Fokus vor',
  // ── Inbox und Mail ──
  inbox_lage: 'liest die Inbox',
  inbox_aktion: 'räumt ein Gespräch der Inbox auf',
  mails_suchen: 'sucht in den Mails',
  mail_faden_lesen: 'liest den Mail-Faden',
  lies_postfach: 'liest das Postfach',
  mail_antwort_vorbereiten: 'bereitet eine Antwort vor',
  mail_neu_vorbereiten: 'bereitet eine Mail vor',
  followup_regel_vorbereiten: 'bereitet eine Follow-up-Regel vor',
  followup_regeln_lage: 'liest deine Follow-up-Regeln',
  followup_regel_abbrechen: 'bricht eine Follow-up-Regel ab',
  automatik_lage: 'liest, was automatisch läuft',
  deals_in_gefahr: 'prüft die Deals auf Gefahr',
  prognose: 'rechnet die Prognose',
  deals_haengen: 'sieht nach, welche Deals hängen',
  leads_eingeschlafen: 'sucht eingeschlafene Leads',
  vertrieb_montag: 'rechnet den Vertriebsbericht',
  angebot_im_anruf: 'bereitet das Angebot vor',
  funde_stand: 'liest den Stand der Firmen-Suche',
  funde_suche_vorbereiten: 'bereitet eine Firmen-Suche vor',
  antworten_woche: 'ordnet die Antworten der Woche ein',
  einwaende_haeufig: 'zählt die häufigsten Einwände',
  lead_fit: 'prüft den Fit des Leads',
  followup_erledigen: 'hakt das Follow-up ab',
  mehrkanal_ablauf_vorbereiten: 'bereitet einen Mehrkanal-Ablauf vor',
  beleg_mail_vorbereiten: 'bereitet den Versand mit PDF vor',
  postfaecher_lage: 'liest deine Postfächer',
  // ── Finanzen Business ──
  finanzen_lage: 'liest die Finanzen',
  rechnungen_lage: 'liest die Rechnungen',
  buchhaltung_lage: 'liest die Buchhaltung',
  business_index: 'liest den Business-Index',
  monatsabschluss_erfassen: 'bereitet einen Monatsabschluss vor',
  erfasse_planposten: 'bereitet einen Planposten vor',
  liquiplan_lage: 'liest die Liquiplanung',
  setze_kontostand: 'bereitet einen Kontostand vor',
  erfasse_rechnung: 'bereitet eine Rechnung vor',
  erfasse_zahlung: 'bereitet eine Zahlung vor',
  // ── Unternehmen, Lieferung, Prozesse ──
  gesellschaften_lesen: 'liest das Gesellschafts-Register',
  unternehmen_lage: 'liest die Lage der Gesellschaften',
  unternehmen_akte: 'liest die Akte einer Gesellschaft',
  freigaben_lage: 'liest die offenen Freigaben',
  was_haengt: 'sieht nach, was hängt',
  prozesse_lage: 'liest die Prozesse',
  prozess_ansehen: 'sieht sich einen Prozess an',
  fulfillment_lage: 'liest die Lieferung eines Mandats',
  lieferung_lage: 'liest die laufenden Lieferungen',
  // ── Markttraktion ──
  crm_lage: 'liest die Markttraktion',
  crm_suche: 'sucht in der Markttraktion',
  suche_kontakt: 'sucht einen Kontakt',
  kontakt_akte: 'liest eine Kontakt-Akte',
  firma_akte: 'liest eine Firmen-Akte',
  notiere_kontakt: 'bereitet einen Vermerk am Kontakt vor',
  entwurf_ansprache: 'entwirft eine Ansprache',
  chance_anlegen: 'bereitet einen Deal vor',
  uebergeben: 'bereitet eine Übergabe vor',
  setze_kunde: 'bereitet ein Mandat vor',
  crm_vorschlag: 'bereitet einen Vorschlag in der Markttraktion vor',
  crm_datei_lesen: 'liest eine Datei der Ablage',
  pipeline: 'liest die Pipeline',
  sales_lage: 'liest die Sales-Lage',
  qualifizierung_lage: 'liest die Qualifizierung',
  mandate_lage: 'liest die Mandate',
  angebote_lage: 'liest die Angebote',
  kampagnen_lage: 'liest die Kampagnen',
  kampagne_zuordnen: 'ordnet einen Kontakt einer Kampagne zu',
  events_lage: 'liest die eigenen Events',
  besuche_lage: 'liest die besuchten Events',
  event_notiz: 'hält eine Notiz am Event fest',
  marketing_lage: 'liest das Marketing',
  netzwerk_lage: 'liest das Netzwerk',
  marketing_stand: 'liest Kennungen für Marketing, Events und Verträge',
  gespraeche_muster: 'wertet die letzten Gespräche aus',
  kampagne_aus_gespraechen_vorbereiten: 'bereitet eine Kampagne vor',
  kanaele_stand: 'liest Kennungen für Website, Social, Brevo und WhatsApp',
  extern_oeffnen: 'öffnet LinkedIn, Instagram, WhatsApp, Anruf oder Mail',
  rueckfrage_stellen: 'fragt nach',
  kanal_nachricht_vorbereiten: 'bereitet eine Nachricht vor',
  netzwerk_erinnerung: 'legt eine Erinnerung im Netzwerk an',
  kennzahlen: 'liest die Kennzahlen',
  stammdaten_lage: 'liest die Stammdaten',
  datenqualitaet: 'prüft die Datenqualität',
  heads_lage: 'liest die Vorschläge der Heads',
  einwand_antwort: 'ordnet einen Einwand ein',
  anruf_vorbereiten: 'bereitet den Anruf vor',
  vertrieb_naechste_schritte: 'sucht die nächsten Schritte im Vertrieb',
  deal_gruende: 'zählt die Gründe gewonnener und verlorener Deals',
  vertrieb_woche: 'liest den Vertriebs-Wochenbericht',
  brevo_lage: 'liest den Stand des Versands',
  // ── Privat ──
  haushalt_stand: 'liest den Haushalt',
  haushalt_buchungen: 'sucht in den Buchungen',
  haushalt_zuordnen: 'bereitet eine Zuordnung von Buchungen vor',
  haushalt_rechnung_bezahlt: 'bereitet „bezahlt“ vor',
  haushalt_rechnung_erfassen: 'bereitet eine Rechnung vor',
  gesundheits_index: 'liest den Gesundheits-Index',
  setze_vitalwerte: 'trägt die Tagesform ein',
  hake_routine: 'hakt eine Routine ab',
  routinen_lage: 'liest die Routinen von heute',
  gesundheit_lage: 'liest deine eigene Gesundheit',
  leben_lage: 'liest den Lebens-Überblick',
  privat_notizen: 'liest deine privaten Notizen',
  privat_notiz: 'bereitet eine private Notiz vor',
  haut_eintrag: 'trägt ins Tagebuch ein',
  journal_eintrag: 'trägt ins Journal ein',
  streak_eintrag: 'trägt den Streak ein',
  trainingsplan_lesen: 'liest den Trainingsplan',
  trainingsplan_vorschlagen: 'schlägt eine Trainingswoche vor',
  training_eintragen: 'trägt ein Training ein',
  einkauf_lage: 'liest Einkauf und Essensplan',
  einkauf_setzen: 'setzt etwas auf die Einkaufsliste',
  essen_planen: 'trägt eine Mahlzeit ein',
  familie_lage: 'liest Familie & Partnerschaft',
  familie_eintrag: 'trägt etwas bei Familie & Partnerschaft ein',
};

const AGENT_NAME: ReadonlyMap<string, string> = new Map(LIVE_AGENTS.map(a => [a.id, a.name]));

/**
 * Was ein Werkzeug gerade tut — in Worten. `name` ist der Name eines Werkzeugs oder (bei `run_agent`) die Kennung eines Fach-Agenten.
 * Nie der Rohname: Unbekanntes heißt „arbeitet“.
 */
export function werkzeugWort(name: string | null | undefined): string {
  if (typeof name !== 'string' || !name) return WERKZEUG_RUECKFALL;
  // Nur eigene Einträge — ein Name wie „constructor“ darf nie etwas aus der Objekt-Kette treffen.
  if (Object.prototype.hasOwnProperty.call(WERKZEUG_WORTE, name)) return WERKZEUG_WORTE[name];
  const agent = AGENT_NAME.get(name);
  return agent ? `lässt „${agent}“ arbeiten` : WERKZEUG_RUECKFALL;
}

/** Hat dieser Name einen eigenen Text (Werkzeug oder Fach-Agent) — für den Wächter. */
export const werkzeugHatWort = (name: string): boolean => Object.prototype.hasOwnProperty.call(WERKZEUG_WORTE, name) || AGENT_NAME.has(name);
