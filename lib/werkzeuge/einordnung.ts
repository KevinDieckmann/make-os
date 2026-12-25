// ─── Werkzeug-Verträge: die EINE Einordnung je Werkzeug (10.10., Paket V3, AGENTEN_KONZEPT_V2.md C3) — rein, Server UND Browser ─────────────
// Was ein Werkzeug darf und was es zurückbringt, stand bis V3 in vier Listen an vier Orten (LESEND in lib/manni/gespraech-schutz.ts,
// FREMD_WERKZEUGE und SELBST_GEKAPSELT in lib/manni/fremd.ts, WERKZEUG_KATEGORIE in lib/datenschutz/ki-werkzeuge.ts) — und die Rechteklasse
// stand nirgends. Jetzt steht JE WERKZEUG EINE Zeile hier; die alten Listen werden daraus ABGELEITET (gleiche Namen, gleicher Inhalt —
// Wächter tests/werkzeug-vertraege.test.ts › „abgeleitete Listen“). Was es schon an anderer Stelle gab, bleibt dort und wird nur gelesen:
// Gruppe und Stufe (frei/Freigabe, `risikoFuer`) im Register lib/manni/register.ts, das Eingabe-Schema in lib/manni/werkzeug-defs.ts (bzw. den
// Teil-Quellen), die KI-Kategorie einer Gruppe in lib/datenschutz/ki-werkzeuge.ts (`GRUPPE_KATEGORIE`).
//
// Felder:
//   rechte     lesen · vorschlag · intern · aussen · geld · loeschen (lib/werkzeuge/vertrag.ts) — `lesen`/`vorschlag` laufen auch nach fremdem
//              Text (daraus: LESEND), `aussen`/`geld`/`loeschen` wirken NIE ohne Klick.
//   bereich    nur, wo die Gruppe ihn nicht schon sagt (Agenten-Werkzeuge ohne Gruppe) — sonst leitet das Register ihn aus der Gruppe ab
//              (lib/manni/bereich.ts BUSINESS_GRUPPEN/PRIVAT_GRUPPEN, lib/arbeitsrahmen/regel.ts ZOE_BUSINESS_GRUPPEN).
//   fremd      trägt Text Dritter → Quelle im <fremde_daten>-Rahmen (daraus: FREMD_WERKZEUGE; danach wirkt Schreibendes nur als Vorschlag).
//   gekapselt  kapselt die Antwort selbst (Kopfzeile + eigener Rahmen; ins Protokoll nur die Kopfzeile) (daraus: SELBST_GEKAPSELT).
//   kategorie  Ausnahme zur KI-Kategorie der Gruppe (auch `null` = keine) (daraus: WERKZEUG_KATEGORIE).
//
// Neues Werkzeug = eine Zeile hier + Schema (werkzeug-defs.ts bzw. die Teil-Quelle) + Stufe im Register — sonst wird der Wächter rot.

import type { KiKategorie } from '@/lib/datenschutz/ki-einstellungen';
import type { Rechteklasse, WerkzeugBereich } from './vertrag';

export interface Einordnung {
  rechte: Rechteklasse;
  /** zoe = Register-Werkzeug · steuerung = run_agent/open_agent im Manni-Gespräch · agent = nur Heads/Mitarbeiter. */
  herkunft: 'zoe' | 'steuerung' | 'agent';
  bereich?: WerkzeugBereich;
  fremd?: string;
  gekapselt?: true;
  /** Ausnahme zur Kategorie der Gruppe — `null` heißt ausdrücklich „keine“. */
  kategorie?: KiKategorie | null;
}

const z = (rechte: Rechteklasse, x: Omit<Einordnung, 'rechte' | 'herkunft'> = {}): Einordnung => ({ rechte, herkunft: 'zoe', ...x });
const a = (rechte: Rechteklasse, x: Omit<Einordnung, 'rechte' | 'herkunft'> = {}): Einordnung => ({ rechte, herkunft: 'agent', ...x });
const s = (rechte: Rechteklasse, x: Omit<Einordnung, 'rechte' | 'herkunft'> = {}): Einordnung => ({ rechte, herkunft: 'steuerung', ...x });
// Markttraktion lesen (28.09., C7): alle kapseln selbst (Kopfzeile + fremd(), lib/manni/crm-werkzeuge.ts).
const MT = { fremd: 'markttraktion', gekapselt: true } as const;
/** 22.12. (Kundengewinnung 2.6): Quelle der gekapselten Antworten-Liste (wie KG_QUELLE in lib/manni/kundengewinnung-werkzeuge.ts). */
const KG_FREMD = 'kundengewinnung';

export const EINORDNUNG: Readonly<Record<string, Einordnung>> = {
  // ── Aufgaben, Planung, Kalender ─────────────────────────────────────────────────────────────────────────────────────────
  create_task: z('intern'),
  aufgabe_an_zoe: z('intern'),
  // 28.09. (C4): Titel der eigenen Manni-Aufgaben.
  meine_aufgaben: z('lesen', { fremd: 'aufgaben' }),
  // 13.12. (Vision Control A2): Manni liest die Aufgaben-Lage (Titel können Text Dritter tragen) und ändert EINE Aufgabe über den
  // Schreibweg — eigene direkt, fremde nur mit `fremd: true` (Register: Freigabe).
  aufgaben_lage: z('lesen', { fremd: 'aufgaben' }),
  aufgabe_aendern: z('intern'),
  // 28.09. (C2): Projekt-/Aufgaben-Dateien und Notizen — kapseln selbst.
  projekt_unterlagen: z('lesen', { fremd: 'projekt-unterlagen', gekapselt: true }),
  datei_lesen: z('lesen', { fremd: 'projekt-unterlagen', gekapselt: true }),
  // 29.09. (B3): eine Suche über Brain und App — kapselt selbst.
  suche_arbeit: z('lesen', { fremd: 'arbeitsbestaende', gekapselt: true }),
  setze_meilenstein: z('intern'),
  setze_fokus: z('intern'),
  // K6a (29.09.): freie Zeit — nur Zeiten, nichts wird angelegt.
  freie_zeit: z('lesen'),
  // F2 M8 (29.09.): ein Block ist ein Termin — nur über den Stapel. #K1: bei einer Kollision nennt die Antwort den Titel des festen Termins —
  // Titel können aus Einladungen Dritter stammen.
  plan_block: z('intern', { fremd: 'kalender' }),
  // 18.12.: Termine der Person lesen (Titel und Orte können aus Einladungen Dritter stammen) und EINEN Termin als Karte vorbereiten (anlegen ·
  // verschieben · absagen) — die Karte trägt die Rechteklasse der Wirkung (mit Gästen `aussen`, Absagen `loeschen`), lib/manni/termin-werkzeug.ts.
  termine_lesen: z('lesen', { fremd: 'kalender' }),
  termin_vorbereiten: z('vorschlag'),
  // 24.12. (Ausbau Kalender & Planung): Kalender-Zuordnung und Wochenvorschlag lesen.
  kalender_zuordnung_lage: z('lesen', { fremd: 'kalender' }),
  wochenvorschlag_lage: z('lesen', { fremd: 'aufgaben' }),
  // Gegenprüfung 18.12. (Punkt 4): Termin ↔ Kontakt — wirkt auf das CRM über PATCH /api/kalender/termin (Register: freigabe, immer Karte).
  termin_verknuepfen: z('intern'),
  // A5a (18.12., lib/manni/planung-werkzeuge.ts): Planung lesen — Ziel-/Meilenstein-Titel sind Text des Haushalts (wie aufgaben_lage); Kapazität trägt
  // nur Kennungen und Stunden (nie Erholungswerte), Kategorie über die Gruppe `planer` (kalender).
  planung_lage: z('lesen', { fremd: 'aufgaben' }),
  kapazitaet_lage: z('lesen'),
  // 23.12. (Planen per Stimme): Zeit · Geld · To-dos — Titel der Meilensteine nur im eigenen fremd()-Block; Geld zählt am Schalter „Finanzen“ im Werkzeug selbst.
  plan_pruefen: z('lesen', { fremd: 'aufgaben', gekapselt: true }),
  // A5b (18.12.): Heute (Top 3 + Briefing: Aufgaben-/Termintitel = Text des Haushalts), Projekt-Struktur (Titel wie aufgaben_lage), Inbox-Lage OHNE
  // Text Dritter (nur neutrale Kennungen, Fach, Zähler — Betreff/Absender nie) und die internen Handgriffe (eigene Top 3, eigene Aufgaben umhängen,
  // Projekt/Listen anlegen, Inbox: erledigen · gelesen · später · zurück · in Aufgabe) — nach fremdem Text macht die Hülle sie zur Karte.
  heute_lage: z('lesen', { fremd: 'aufgaben' }),
  top3_festlegen: z('intern'),
  projekt_struktur: z('lesen', { fremd: 'aufgaben' }),
  aufgabe_verschieben: z('intern'),
  projekt_anlegen: z('intern'),
  inbox_lage: z('lesen'),
  inbox_aktion: z('intern'),
  // 22.12. (A1 „Mail ganz“): Mails suchen und einen Faden ganz lesen — Text Dritter, kapseln selbst.
  mails_suchen: z('lesen', { fremd: 'postfach', gekapselt: true }),
  mail_faden_lesen: z('lesen', { fremd: 'postfach', gekapselt: true }),
  // 19.12. (Abdeckung P4): Aufgabe/Projekt archivieren bzw. in den Papierkorb — Klasse `loeschen`: IMMER Karte, nur der Klick aus der eigenen Sitzung
  // (nie endgültig; lib/manni/projekt-werkzeuge.ts). Fokus-Zähler starten/beenden (bucht beim Beenden die Zeit) — intern, Register: immer Karte.
  aufgabe_ablegen: z('loeschen'),
  // 24.12. (Aufgaben je Firma): Lage je Space — nur Zahlen, Space-Namen der Instanz und Vornamen des Haushalts; Space-Namen tragen Namen der Kartei → Fremd-Quelle wie projekt_struktur.
  firmen_aufgaben_lage: z('lesen', { fremd: 'aufgaben' }),
  // Projekt/Liste ändern und Datei umbenennen: interne Wirkung über die Routen (Register: immer Karte); Datei entfernen = endgültig → nur Klick.
  projekt_aendern: z('intern'),
  datei_bearbeiten: z('intern'),
  datei_entfernen: z('loeschen'),
  // Brain-Vorschläge: Titel können aus fremdem Text stammen (Vorschläge aus Läufen) → Fremd-Quelle notizen, gekapselt im Werkzeug.
  brain_vorschlaege: z('lesen', { fremd: 'notizen', gekapselt: true, kategorie: 'brain' }),
  brain_vorschlag_entscheiden: z('intern', { kategorie: 'brain' }),
  brain_regel_vorbereiten: z('intern', { kategorie: 'brain' }),
  fokus_schalten: z('intern'),
  // 19.12. (Abdeckung Runde 2 · D): Austausch am Meilenstein (immer Karte); Datei aus dem Chat-Anhang — Vorschau kapselt selbst (Text aus der Datei),
  // der Import (Mandate mit Honorar, Produkte mit Preis, viele auf einmal) nur per Klick aus der eigenen Sitzung, die Ablage in eine Akte intern.
  meilenstein_austausch: z('intern'),
  datei_eingang: z('lesen', { fremd: 'datei-eingang', gekapselt: true }),
  buchungsanfragen_lage: z('lesen', { bereich: 'business', fremd: 'kalender', gekapselt: true }), // 22.12. Abdeckung
  visitenkarte_lesen: z('lesen', { bereich: 'business', fremd: 'visitenkarte', gekapselt: true }), // 22.12. Abdeckung
  datei_importieren: z('geld'),
  datei_ablegen: z('intern'),
  // 19.12. (Gespräch → Kontakt, lib/manni/gespraech-auswerten-server.ts): liest ein Transkript (Text Dritter, Quelle `meeting` = vertraulich) und legt NUR
  // Karten über crm_vorschlag — kapselt selbst; danach gilt das Gespräch als „fremd gelesen“. Kategorie über die Gruppe `markttraktion` (crm).
  gespraech_auswerten: z('vorschlag', { fremd: 'meeting', gekapselt: true }),
  starte_auftraege: z('intern'),
  // ── Wissen, Gedächtnis, Bauplan ─────────────────────────────────────────────────────────────────────────────────────────
  suche_wissen: z('lesen', { fremd: 'notizen' }),
  lies_notiz: z('lesen', { fremd: 'notizen' }),
  notiz_anlegen: z('intern'),
  notiz_ergaenzen: z('intern'),
  fakt_merken: z('intern'),
  frag_gedaechtnis: z('lesen', { fremd: 'gedaechtnis' }),
  bauplan_notieren: z('intern'),
  // ── Postfach ────────────────────────────────────────────────────────────────────────────────────────────────────────────
  lies_postfach: z('lesen', { fremd: 'postfach' }),
  // 18.12.: Antwort-Entwurf auf eine Mail — legt NUR eine Karte in den Stapel (Art „mail“, Karte mit Rechteklasse `aussen`: gesendet wird allein
  // auf den Klick aus der eigenen Sitzung). Der Entwurf entsteht aus Text Dritter → das Gespräch gilt danach als „fremd gelesen“; kapselt selbst.
  mail_antwort_vorbereiten: z('vorschlag', { fremd: 'postfach', gekapselt: true }),
  // 19.12.: NEUE Mail an einen Kontakt der Kartei (Follow-up, Nachfassen, Mahn-Mail) — legt NUR eine Karte in den Stapel (Art „mail“, Karte mit
  // Rechteklasse `aussen`: gesendet wird allein auf den Klick aus der eigenen Sitzung). Empfänger nur als Kontakt-Kennung; die Antwort an das Modell
  // trägt nur Kennungen und die maskierte Adresse (kein Text Dritter). Gruppe „kontakte“ → Bereich Business, KI-Kategorie „crm“.
  mail_neu_vorbereiten: z('vorschlag'),
  // 19.12.: Follow-up-Regel (lib/manni/followup-regel-werkzeuge.ts) — `…_vorbereiten` legt NUR eine Karte (Stapel-Art „followup-regel“, Rechteklasse
  // `aussen` an der Karte: frei nur per Klick aus der eigenen Sitzung); die Lage trägt nur Kennungen, Daten, Zustände und den eigenen Betreff;
  // Abbrechen nimmt eine eigene, noch nicht gesendete Automatik zurück. Gruppe „kontakte“ → Bereich Business, KI-Kategorie „crm“.
  followup_regel_vorbereiten: z('vorschlag'),
  followup_regeln_lage: z('lesen'),
  followup_regel_abbrechen: z('intern'),
  // 22.12.: Vertrieb lesen (lib/manni/automatik-werkzeuge.ts) — was automatisch läuft, Deal-Gesundheit 0–100, Prognose gegen das Vertriebsziel.
  // Gruppe „markttraktion“ → Business, KI-Kategorie „crm“; Titel (Deals, Prozesse) nur gekapselt.
  automatik_lage: z('lesen', { fremd: 'prozesse', gekapselt: true }),
  deals_in_gefahr: z('lesen', MT),
  prognose: z('lesen', MT),
  // 23.12. Vertriebs-Assistenten (lib/manni/vertrieb-assist-werkzeuge.ts): lesen + höchstens Karten in den Stapel (crm_vorschlag/lege) — Titel/Namen gekapselt.
  deals_haengen: z('vorschlag', MT),
  leads_eingeschlafen: z('vorschlag', MT),
  vertrieb_montag: z('vorschlag'),
  angebot_im_anruf: z('vorschlag'),
  // 22.12. (Kundengewinnung 2.6, lib/manni/kundengewinnung-werkzeuge.ts): Funde-Stand und Einwand-Bibliothek nur Zahlen/eigene Sätze; Antworten der Woche
  // tragen Namen aus der Kartei → gekapselt; die Firmen-Suche stellt Einstellungen um und startet einen Lauf (OSM) — nur als Karte (Register: Freigabe).
  // 23.12. (Lücke 9): Teil „zielliste“ trägt Firmennamen aus Recherchen (Text Dritter) → gekapselt; der Funde-Stand selbst bleibt Zahlen in der Kopfzeile.
  funde_stand: z('lesen', { fremd: KG_FREMD, gekapselt: true }),
  funde_suche_vorbereiten: z('intern'),
  antworten_woche: z('lesen', { fremd: KG_FREMD, gekapselt: true }),
  einwaende_haeufig: z('lesen'),
  // 23.12. (Nachtprüfung Fremd-Text): lead_fit kapselt den Namen des Leads selbst (`fremd(KG_QUELLE, …)`) — ohne Quelle galt das Gespräch danach
  // nicht als „fremd gelesen“ und die Kopfzeile wurde auf die Listen-Grenze gekürzt.
  lead_fit: z('lesen', { fremd: KG_FREMD, gekapselt: true }),
  // 22.12. (Manni bedient die Kundengewinnung): eigenes Follow-up erledigen = interne Buchführung (nach fremdem Text Karte über die Hülle).
  followup_erledigen: z('intern'),
  // 19.12. spät: Mehrkanal-Ablauf je Leadgruppe (lib/manni/mehrkanal-server.ts) — legt NUR eine Karte (Stapel-Art „mehrkanal“, Rechteklasse `aussen` an der
  // Karte: frei nur per Klick aus der eigenen Sitzung); der Klick legt die Kampagne über die Routen des Motors an. Gruppe „markttraktion“ → Business.
  mehrkanal_ablauf_vorbereiten: z('vorschlag'),
  // 19.12.: Angebot/Rechnung mit PDF aus dem Postfach der Gesellschaft — legt nur die Karte; eigene Postfächer mit Bereich (nur eigene Angaben).
  beleg_mail_vorbereiten: z('vorschlag'),
  postfaecher_lage: z('lesen'),
  // ── Gesundheit, Einkauf (Privat) ────────────────────────────────────────────────────────────────────────────────────────
  gesundheits_index: z('lesen'),
  trainingsplan_lesen: z('lesen'),
  // Gespeichert wird erst nach der Freigabe der Person (Stufe „freigabe“) — dann schreibt es ihre Vorlage.
  trainingsplan_vorschlagen: z('intern'),
  setze_vitalwerte: z('intern'),
  // Routinen abhaken (09.10., Funde klein): neutral statt „Gesundheit“ — eine Business-Routine braucht keine Gesundheits-Einwilligung. Das Werkzeug
  // prüft je Routine selbst (lib/manni/werkzeuge.ts `hakeRoutine`): Einwilligung (a) zum Schreiben (`health-log` ist Art. 9, wie in der Oberfläche),
  // Business-Routinen nur mit eingeschaltetem Bereich „Aufgaben & Ziele“, Privat-Routinen nur mit (b) „an die KI“ (ihre Namen gehen an das Modell).
  // Neutral, damit der Gesundheits-Head (Kategorie Gesundheit) das Werkzeug behält; kimmi nennt die Kategorien im Protokoll.
  // Bereich „beide“ (nicht der der Gruppe „gesundheit“): es gibt Business-Routinen — welche Routine es trifft, entscheidet das Werkzeug je Routine.
  hake_routine: z('intern', { kategorie: null, bereich: 'beide' }),
  haut_eintrag: z('intern'),
  journal_eintrag: z('intern'),
  streak_eintrag: z('intern'),
  // Die Einkaufsliste steht in der Gruppe „gesundheit“, ist aber keine Gesundheitsangabe.
  einkauf_setzen: z('intern', { kategorie: null }),
  // ── Haushaltsfinanzen (Privat) ──────────────────────────────────────────────────────────────────────────────────────────
  // 24.12. (Fremd-Audit): nennt Empfänger/Verursacher offener Rechnungen aus eingelesenen Belegen — Text Dritter wie haushalt_buchungen.
  haushalt_stand: z('lesen', { fremd: 'bank' }),
  haushalt_buchungen: z('lesen', { fremd: 'bank' }),
  haushalt_zuordnen: z('geld'),
  haushalt_rechnung_bezahlt: z('geld'),
  haushalt_rechnung_erfassen: z('geld'),
  // ── Finanzen, Business, Gesellschaften ──────────────────────────────────────────────────────────────────────────────────
  business_index: z('lesen'),
  gesellschaften_lesen: z('lesen'),
  // 13.12. Nacht: Prozesse (Titel, Status, Zahlen) — keine Finanzwerte, darum Kategorie Aufgaben statt der Gruppe „business“ (= finanzen).
  prozesse_lage: z('lesen', { kategorie: 'aufgaben' }),
  // 18.12. (Vision Control A4, lib/manni/lieferung-werkzeuge.ts): Lieferstand der Mandate (nur Kennungen, Zahlen, Titel der EIGENEN Vorlage) und Prozess-Schritte
  // mit Auslösern (eigene Bezeichnungen der Werkstatt).
  // Gegenprüfung 18.12. (Punkt 1a): Titel aus Prozess, Fall-Schritten und Vorlagen können importiert bzw. aus einer Analyse übernommen sein — die
  // Antwort kapselt sich deshalb selbst (Kopfzeile nur Kennungen/Zahlen + `fremd()`-Block); danach wirkt Schreibendes nur als Vorschlag.
  lieferung_lage: z('lesen', { kategorie: 'crm', fremd: 'fulfillment', gekapselt: true }),
  prozess_ansehen: z('lesen', { kategorie: 'aufgaben', fremd: 'prozesse', gekapselt: true }),
  // 18.12.: Rechnungen einzeln mit Kennung (Gruppe business = Finanzen). Sicherheitsprüfung 19.12. (M2): Kunden-/Firmennamen und Titel können über
  // Formulare/Abgleich von Dritten kommen — die Antwort kapselt sich selbst (Kopfzeile nur Zahlen); danach wirkt Schreibendes nur als Vorschlag.
  rechnungen_lage: z('lesen', MT),
  // 18.12. (Vision Control A2): Finanzen Business auf einen Blick — nur gerechnete Zahlen, Daten, Kennungen, eigene Bezeichnungen; kein Text Dritter.
  // Gegenprüfung 18.12. (Punkt 1b): die Hinweise zur Datenlage sind Text aus dem Finanzbild (Konten-/Import-Bezeichnungen) — gekapselt im eigenen
  // `fremd()`-Block hinter der Kopfzeile; danach wirkt Schreibendes nur als Vorschlag.
  finanzen_lage: z('lesen', { fremd: 'finanzbild', gekapselt: true }),
  // 19.12. (Abdeckung P3 Finanzen): Buchungen (Empfänger, Verwendungszweck = Text der Bank), Regeln, Konten, Steuer-Fristen, Planung der
  // Gesellschaften — kapselt selbst (Kopfzeile nur Zahlen, alles andere im Block); danach wirkt Schreibendes nur als Karte per Klick.
  buchhaltung_lage: z('lesen', { fremd: 'bank', gekapselt: true }),
  // 20.12.: Planposten — Titel/Notiz tippt die Person selbst (eigene Bezeichnungen), kein Text Dritter.
  liquiplan_lage: z('lesen'),
  // 18.12.: die Runde „Was hängt“ — Aufgaben-/Deal-Titel und Follow-up-Namen können Text Dritter tragen (wie aufgaben_lage).
  was_haengt: z('lesen', { fremd: 'aufgaben' }),
  // 18.12.: Wochenbericht des Akquise-Systems aus dem Vault — Text eines anderen Systems, kapselt selbst; Kategorie wie im CEO-Kontext (brain).
  vertrieb_woche: z('lesen', { fremd: 'akquise-bericht', gekapselt: true, kategorie: 'brain' }),
  // 18.12. (Bank-Härtung): Zustand der Brevo-Anbindung — nur Zahlen/Zustände (lib/brevo/lage.ts), kein Text Dritter; Gruppe markttraktion = Business, Kategorie crm.
  brevo_lage: z('lesen'),
  monatsabschluss_erfassen: z('geld'),
  setze_kontostand: z('geld'),
  erfasse_rechnung: z('geld'),
  erfasse_zahlung: z('geld'),
  erfasse_planposten: z('geld'),
  setze_ziele: z('geld'),
  // 26.09.: Honorare landen im MRR und im Business-Index — Geld.
  setze_kunde: z('geld'),
  // ── Markttraktion ───────────────────────────────────────────────────────────────────────────────────────────────────────
  suche_kontakt: z('lesen', { fremd: 'kontakte', gekapselt: true }),
  crm_lage: z('lesen', { fremd: 'crm', gekapselt: true }),
  notiere_kontakt: z('intern'),
  chance_anlegen: z('intern'),
  uebergeben: z('intern'),
  // Ein Entwurf für draußen (Mail, LinkedIn) — verschickt nichts, schreibt nichts; nach fremdem Text trotzdem nur als Vorschlag (kein `lesen`).
  entwurf_ansprache: z('intern'),
  crm_suche: z('lesen', MT), kontakt_akte: z('lesen', MT), firma_akte: z('lesen', MT), pipeline: z('lesen', MT), mandate_lage: z('lesen', MT),
  angebote_lage: z('lesen', MT), kampagnen_lage: z('lesen', MT), events_lage: z('lesen', MT), besuche_lage: z('lesen', MT), marketing_lage: z('lesen', MT),
  kennzahlen: z('lesen', MT), sales_lage: z('lesen', MT), qualifizierung_lage: z('lesen', MT), stammdaten_lage: z('lesen', MT), datenqualitaet: z('lesen', MT),
  crm_datei_lesen: z('lesen', { fremd: 'crm-ablage', gekapselt: true }), heads_lage: z('lesen', MT),
  // Legt NUR in den Stapel (Art „crm“) — übernommen wird erst per Klick.
  crm_vorschlag: z('vorschlag'),
  // Manni handelt (13.12., F1): legt nur eine Karte in den Stapel — die Wirkung (intern/außen/Geld) steht je Aktion im Katalog.
  aktion_vorbereiten: z('vorschlag'),
  // 18.12. (lib/manni/vorgang-werkzeuge.ts): ein früheres eigenes Manni-Gespräch nachlesen — kapselt selbst; der Verlauf kann Daten Dritter tragen
  // (Antworten aus CRM, Postfach …), deshalb Fremd-Quelle `gespraech` (vertraulich, lib/manni/gespraech-schutz.ts). Keine feste Kategorie.
  fruehere_gespraeche: z('lesen', { fremd: 'gespraech', gekapselt: true, kategorie: null }),
  // 18.12.: eigene Regel in Worten — legt im Gespräch NUR eine Karte in den Stapel; die Hintergrundaufgabe entsteht erst auf das Ja. Die Regel
  // selbst ist keine Finanzangabe (Gruppe „business“ nur für das Business-Fach des Stapels) → keine Kategorie.
  regel_anlegen: z('vorschlag', { kategorie: null }),
  // 19.12. spät (lib/manni/brain-auftraege.ts): Auftrag für Claude bzw. Lernsatz ins Brain — im Gespräch NUR eine Karte; angehängt erst auf das Ja.
  // Inhalt ist Text der Person über Software bzw. Mannis Verhalten (Prüfung gegen persönliche Daten im Werkzeug) → keine Kategorie.
  claude_auftrag: z('vorschlag', { kategorie: null }),
  // 23.12.: liest die Notiz selbst (Vorher/Nachher an der Karte, nie an das Modell) und legt nur die Karte — geschrieben wird erst auf das Ja.
  notiz_aendern: z('vorschlag'),
  notiz_verknuepfen: z('vorschlag'),
  lernsatz_merken: z('vorschlag', { kategorie: null }),
  // 22.12. (MANNI_5X_PLAN A6): Notiz für Claude = Vorschlag in _inbox/ (intern: nach fremdem Text erst Karte) · Wochen-Rückblick (nur Zahlen).
  claude_notiz: z('intern', { kategorie: null }),
  manni_woche: z('lesen', { kategorie: null }),
  tagesbilanz_lesen: z('lesen', { fremd: 'aufgaben' }), // 23.12.: Tagesbilanz — Aufgabentitel/Follow-up-Texte können aus fremdem Text stammen
  buchungslinks_lesen: z('lesen'), // 23.12.: eigene Buchungsseiten (Titel, Dauer, Link)
  // 18.12. (Vision Control F1, lib/manni/ablauf-werkzeuge.ts): geführte Abläufe. Starten und Weiter sind interne Handgriffe im eigenen Gespräch (nach
  // fremdem Text nur als Karte — Hülle; Werbesperre immer als Karte — Art). Die Lage kapselt selbst und trägt Text aus dem Bestand der Art
  // (Power Hour: Markttraktion). Keine feste Kategorie: die Art prüft den KI-Schalter ihres Bereichs selbst, kimmi etikettiert über `ablaufKategorien`.
  ablauf_starten: z('intern', { kategorie: null }),
  ablauf_weiter: z('intern', { kategorie: null }),
  // A1 (18.12.): die Lage trägt NUR selbst gerechnete Angaben (Kennungen, Zustände, Zahlen) — keine Fremd-Quelle mehr; der Kern weist eine Art ab, die
  // doch einen gekapselten Block liefert (`ablaufLageText`). Inhalte liest Manni über das Lese-Werkzeug des Bereichs (z. B. sales_lage).
  ablauf_lage: z('lesen', { kategorie: null }),
  // 19.12. (Vertrieb mit Manni, lib/manni/vertrieb-hilfe-werkzeuge.ts): Einwand → erkannte Art + eigene Antwortvorschläge (Vorgaben bzw. Haushalt) — die
  // Antwort trägt keinen Text Dritter (nie den eingegebenen Satz) und liest keinen CRM-Bestand (keine Kategorie). Termin-Brief per Regel: nur Kennungen,
  // Zahlen, Tage, feste Arten aus Kartei und Kalender (Gruppe markttraktion = crm; die Kalender-Sperre prüft das Werkzeug selbst).
  einwand_antwort: z('lesen', { kategorie: null }),
  termin_brief: z('lesen'),
  // 23.12. (lib/manni/vertrieb-hebel-werkzeuge.ts): Anruf-Vorbereitung und Deal-Gründe liefern nur Kennungen, Zahlen, Tage, Arten und Vorlagen (kein Text
  // Dritter); „nächste Schritte“ legt nur Karten (Prüfwege von crm_vorschlag bzw. followup_regel_vorbereiten).
  anruf_vorbereiten: z('lesen'),
  deal_gruende: z('lesen'),
  vertrieb_naechste_schritte: z('vorschlag'),
  // ── Heads (Paket 4a, 09.10.) ────────────────────────────────────────────────────────────────────────────────────────────
  // an_head reiht nur ein (Thread + Warteschlange) — keine feste Kategorie: der Head läuft mit SEINEN aktiven Kategorien durch das KI-Tor.
  an_head: z('intern', { kategorie: null }),
  // head_fragen liest nur (der Head bekommt nur lesende Werkzeuge); die Antwort ist Text eines anderen Agenten (er liest Kartei, Postfach,
  // Notizen seines Bereichs) und trägt die Kategorien, mit denen der Head lief (lib/agenten/manni-heads.ts `headFrageKategorien`).
  head_fragen: z('lesen', { fremd: 'agent', kategorie: null }),

  // ── Manni-Steuerung im Gespräch (nicht im Register; app/api/kimmi) ────────────────────────────────────────────────────────
  // Ein Fach-Agent läuft und liefert sein Ergebnis — nach fremdem Text bzw. vertraulichem Lesen nur als Auftrag im Stapel (`agentNurVorschlag`).
  run_agent: s('intern', { bereich: 'beide' }),
  // Nur ein Verweis in die Oberfläche (Antwort `handoffs`) — kein Lauf.
  open_agent: s('lesen', { bereich: 'beide' }),
  // Vision Control (13.12.): Manni öffnet eine Ansicht auf der Bühne — nur Navigation (Antwort `buehne`), kein Lauf, keine Wirkung.
  ansicht_zeigen: s('lesen', { bereich: 'beide' }),
  // 23.12.: Manni holt die Werkzeuge EINES Bereichs für die nächste Runde dazu — reine Steuerung, kein Lauf, keine Wirkung (lib/manni/bereich-anfordern.ts).
  bereich_anfordern: s('lesen', { bereich: 'beide' }),

  // ── Agenten-Werkzeuge (nur Heads/Mitarbeiter, lib/agenten/werkzeuge.ts `agentenDefs`, nie im Manni-Register) ──────────────
  an_mitarbeiter: a('intern', { bereich: 'beide' }),
  skill_laden: a('lesen', { bereich: 'beide' }),
  // Persönlich legt der Agent selbst ab (sichtbar, löschbar), für den Haushalt nur als Vorschlag — beides schreibt eigene Bestände.
  merksatz_vorschlagen: a('intern', { bereich: 'beide' }),
  skill_vorschlagen: a('vorschlag', { bereich: 'beide' }),
  mitarbeiter_vorschlagen: a('vorschlag', { bereich: 'beide' }),
  brett_antworten: a('intern', { bereich: 'beide' }),
  brett_eintragen: a('intern', { bereich: 'beide' }),
  hilfe_anfragen: a('intern', { bereich: 'beide' }),
  rat_holen: a('lesen', { bereich: 'beide' }),
  fach_agent: a('intern', { bereich: 'beide' }),
  // Paket 4c: Medien-Werkzeuge der Business-Heads (lib/agenten/medien-werkzeuge.ts). `bild_bearbeiten` schickt die PIXEL eines Fotos hinaus
  // (Kategorie `medien`, Schalter „Bilder an die KI“); suchen, erzeugen (aus Text) und Vorschläge lesen keine Bildinhalte. Nachschliff 09.10.:
  // `medien_suchen` kapselt selbst (Dateinamen, Album-Titel, Notizen im eigenen Rahmen). Bilder kosten Geld (Budget prüft der Server) — das ist
  // keine Geldbewegung, deshalb `intern`; ein Video startet nie selbst (`vorschlag`).
  medien_suchen: a('lesen', { bereich: 'business', gekapselt: true, kategorie: null }),
  medien_vorschlagen: a('vorschlag', { bereich: 'business', kategorie: null }),
  bild_erzeugen: a('intern', { bereich: 'business', kategorie: null }),
  bild_bearbeiten: a('intern', { bereich: 'business', kategorie: 'medien' }),
  video_starten: a('vorschlag', { bereich: 'business', kategorie: null }),
  // 09.10.: Wissen des Business-Heads im Brain (lib/agenten/wissen-werkzeug.ts) — Privat-Heads haben dort nie Wissen.
  wissen_suchen: a('lesen', { bereich: 'business' }),
  // 09.10.: Gesundheits-Unterlagen der Person (nur der Gesundheits-Head, lib/agenten/unterlagen-werkzeug.ts) — Kopfzeile + eigener Rahmen.
  gesundheit_unterlagen: a('lesen', { bereich: 'privat', gekapselt: true }),
  // 10.10.: Head of Recht (lib/agenten/recht-werkzeuge.ts) — nur Business, Gesellschafts-Daten (Kategorie wie `gesellschaften_lesen`). `vertrag_checkliste`
  // liest Vertragstext DRITTER aus der Ablage (Kopfzeile + eigener Rahmen, Quelle wie die CRM-Ablage); `recht_vorschlag` legt NUR in den Stapel.
  recht_lage: a('lesen', { bereich: 'business', kategorie: 'finanzen' }),
  vertrag_checkliste: a('lesen', { bereich: 'business', kategorie: 'finanzen', fremd: 'crm-ablage', gekapselt: true }),
  recht_vorschlag: a('vorschlag', { bereich: 'business', kategorie: 'finanzen' }),
  // 10.10.: Fulfillment · Analyse (lib/fulfillment/analyse/werkzeuge.ts) — NUR der Analyse-Handler bietet sie an (nie Manni, nie die Heads), jeder
  // Lauf nach dem Klick auf genau diesen Lauf. `web_lesen` liest öffentliche Seiten (Text Dritter, eigener Rahmen); `fall_unterlagen` freigegebene
  // Unterlagen und Playbook-Antworten DIESES Mandats; `dossier_teile` fertige Abschnitte DIESES Dossiers (Personenteil nur für A11–A13, nie der Leseteil).
  web_lesen: a('lesen', { bereich: 'business', fremd: 'web', gekapselt: true, kategorie: 'web' }),
  fall_unterlagen: a('lesen', { bereich: 'business', fremd: 'mandat-unterlagen', gekapselt: true, kategorie: 'crm' }),
  dossier_teile: a('lesen', { bereich: 'business', fremd: 'dossier', gekapselt: true, kategorie: 'crm' }),
  // 10.10.: Manni liest Fulfillment eines Mandats (Fall, Onboarding, Wert-Konto, Dossier-Unternehmensteil; Personenteil nur mit `mitPersonen` und
  // Zugang; den Leseteil nie) — kapselt selbst (Kopfzeile + eigener Rahmen).
  fulfillment_lage: z('lesen', { fremd: 'fulfillment', gekapselt: true }),
  // 18.12. (A7 „Privat komplett“, lib/manni/privat-werkzeuge.ts): Bereich Privat aus den Gruppen gesundheit/familie. Routinen/Training = Gesundheit
  // (Einwilligung (a)+(b)); Einkauf/Essensplan ohne Kategorie (wie einkauf_setzen); Familie = schaltbarer KI-Bereich `familie`. Eigene Einträge des
  // Haushalts, kein Text Dritter.
  routinen_lage: z('lesen'),
  gesundheit_lage: z('lesen'),
  // 24.12.: Lebens-Überblick Privat — nur Zahlen, Tage, feste Wörter, Kennungen.
  leben_lage: z('lesen', { kategorie: 'aufgaben' }),
  // 24.12.: Privat-Vault (eigener Ordner + Gemeinsam, nur Modus Privat; lib/brain/privat-vault*.ts).
  privat_notizen: z('lesen', { fremd: 'privat-notizen', gekapselt: true, kategorie: 'brain', bereich: 'privat' }),
  // intern wie familie_eintrag: der Lauf prüft Sicht und Konto selbst und legt nur eine Karte (geschrieben wird erst nach dem Ja).
  privat_notiz: z('intern', { kategorie: 'brain', bereich: 'privat' }),
  einkauf_lage: z('lesen', { kategorie: null }),
  essen_planen: z('intern', { kategorie: null }),
  training_eintragen: z('intern'),
  familie_lage: z('lesen', { kategorie: 'familie' }),
  familie_eintrag: z('intern', { kategorie: 'familie' }),
  // 18.12. (A6, lib/manni/unternehmen-werkzeuge.ts): Unternehmens-Lage (Gruppe business, Pflicht-Titel aus dem festen Katalog, Risiko-/Beschluss-Titel
  // bleiben draußen) und Freigaben-Lage (nur Kennungen, Wirkung, Alter — nie Kartentitel). Kein Text Dritter.
  unternehmen_lage: z('lesen'),
  // 19.12. (Abdeckung P5): die Akte EINER Gesellschaft mit den Kennungen ihrer Einträge — Titel von Risiken, Verträgen, Beschlüssen sind Text des Haushalts
  // (kann Dritte nennen bzw. aus einer Unterlage stammen): das Werkzeug kapselt selbst, die Kopfzeile trägt nur Kennungen und Zahlen.
  unternehmen_akte: z('lesen', { fremd: 'unternehmen', gekapselt: true }),
  freigaben_lage: z('lesen', { kategorie: null }),
  // 18.12. (A3 „Marketing, Netzwerken, Events“, lib/manni/marketing-werkzeuge.ts): Gruppe markttraktion → Business. netzwerk_lage liefert NUR Kennungen,
  // Zahlen, Zustände (kein Text Dritter, deshalb ohne Fremd-Quelle); die Handgriffe gehen über die offiziellen Routen.
  netzwerk_lage: z('lesen'),
  event_notiz: z('intern'),
  kampagne_zuordnen: z('intern'),
  netzwerk_erinnerung: z('intern'),
  // 19.12. (Abdeckung P2): Kennungen für Marketing/Events/Verträge — nur Kennungen, Zahlen, Zustände, gelesen wie ein Klick über die Routen.
  marketing_stand: z('lesen'),
  // 19.12. (Runde 2, Paket K, lib/manni/kanaele-werkzeuge.ts): Kennungen für Website/Social/Brevo/WhatsApp — nur Kennungen, Zahlen, Zustände, eigene Titel
  // (kein Text Dritter, keine Adresse/Nummer); die Nachricht über Brevo-Vorlage bzw. WhatsApp legt nur eine Karte (Antwort nur Kennungen).
  kanaele_stand: z('lesen'),
  // 19.12. (Kampagne aus Gesprächen, lib/manni/kampagne-aus-gespraechen-server.ts): die Muster stammen aus Notizen über Dritte — das Werkzeug kapselt
  // selbst (Kopf nur Zahlen und eigene Listen-Namen); die Kampagne legt nur eine Karte (die Karte trägt aussen: nur Klick aus der eigenen Sitzung).
  gespraeche_muster: z('lesen', MT),
  kampagne_aus_gespraechen_vorbereiten: z('vorschlag'),
  kanal_nachricht_vorbereiten: z('vorschlag'),
  // 19.12. (lib/manni/extern-oeffnen.ts): EIN Knopf „LinkedIn/WhatsApp/Anruf/Mail öffnen“ für einen Kontakt — Adresse nur aus der Kartei und durch die
  // Allowlist, nichts gesendet. Ans Modell nur Kennung und Kanal (kein Text Dritter), deshalb ohne Fremd-Quelle.
  extern_oeffnen: z('lesen'),
  rueckfrage_stellen: z('lesen', { bereich: 'beide' }),
  // 25.12. (12/10): die nächsten 14 Tage des Bereichs — Titel von Fristen/Aufgaben im fremd-Block.
  ausblick_lesen: z('lesen', { fremd: 'aufgaben', bereich: 'beide' }),
  // 25.12. Kennzahl-Wächter (lib/manni/waechter-werkzeuge.ts): eigene Erinnerung je Bereich — Bereich aus dem Gespräch, Werte aus den Finanz-Indizes.
  waechter_anlegen: z('intern', { bereich: 'beide', kategorie: 'finanzen' }),
  waechter_liste: z('lesen', { bereich: 'beide', kategorie: 'finanzen' }),
  waechter_entfernen: z('intern', { bereich: 'beide', kategorie: null }),
};

/**
 * Frühere Werkzeug-Namen, die in alten Verläufen (`ran`) noch stehen können — sie zählen weiter als Leser mit Text Dritter (S1 #4: ein Gespräch
 * bleibt „fremd gelesen“). Es gibt sie nicht mehr als Werkzeug, deshalb keinen Vertrag.
 */
export const ALT_NAMEN: Readonly<Record<string, Einordnung>> = {
  finde_kontakt: z('lesen', { fremd: 'kontakte' }),
  lies_kontakt: z('lesen', { fremd: 'kontakte' }),
};

const ALLE: readonly [string, Einordnung][] = [...Object.entries(EINORDNUNG), ...Object.entries(ALT_NAMEN)];

/** Register-Werkzeuge, die nur lesen bzw. nur vorschlagen — sie laufen auch nach Fremdtext frei (→ lib/manni/gespraech-schutz.ts `LESEND`). */
export const LESEND_ABGELEITET: ReadonlySet<string> = new Set(ALLE.filter(([, e]) => e.herkunft === 'zoe' && (e.rechte === 'lesen' || e.rechte === 'vorschlag')).map(([n]) => n));
/** Register-Werkzeug → Fremd-Quelle (→ lib/manni/fremd.ts `FREMD_WERKZEUGE`). */
export const FREMD_ABGELEITET: Readonly<Record<string, string>> = Object.fromEntries(ALLE.filter(([, e]) => e.herkunft === 'zoe' && e.fremd).map(([n, e]) => [n, e.fremd!]));
/** Werkzeuge, die ihre Antwort selbst kapseln (→ lib/manni/fremd.ts `SELBST_GEKAPSELT`). */
export const GEKAPSELT_ABGELEITET: ReadonlySet<string> = new Set(ALLE.filter(([, e]) => e.gekapselt).map(([n]) => n));
/** Ausnahmen zur Kategorie der Gruppe (→ lib/datenschutz/ki-werkzeuge.ts `WERKZEUG_KATEGORIE`). */
export const KATEGORIE_ABGELEITET: Readonly<Record<string, KiKategorie | null>> = Object.fromEntries(ALLE.filter(([, e]) => 'kategorie' in e).map(([n, e]) => [n, e.kategorie ?? null]));
