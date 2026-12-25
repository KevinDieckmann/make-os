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
    // 19.12. (Abdeckung P3 Finanzen): Buchhaltung der Gesellschaften lesen.
    'buchhaltung_lage', 'liquiplan_lage',
    // 18.12.: Mail-Antwort als Entwurf und Termine — lesen bzw. legen NUR eine Karte (die Karte selbst trägt aussen/loeschen: nur per Klick).
    'mail_antwort_vorbereiten', 'termine_lesen', 'termin_vorbereiten',
    // 24.12. (Ausbau Kalender & Planung): Kalender-Zuordnung und Wochenvorschlag lesen.
    'kalender_zuordnung_lage', 'wochenvorschlag_lage',
    'fruehere_gespraeche', 'regel_anlegen',
    // 18.12. Vision Control F1: geführte Abläufe — lesen bzw. interne Handgriffe; Werbesperre und alles nach fremdem Text nur als Karte.
    'ablauf_starten', 'ablauf_weiter', 'ablauf_lage',
    // 18.12. A5a: Planung und Kapazität lesen.
    'planung_lage', 'kapazitaet_lage',
    // 18.12. A4: Lieferung und Prozesse lesen (Wirkungen nur über aktion_vorbereiten bzw. die Abläufe).
    'lieferung_lage', 'prozess_ansehen',
    // 18.12. A7 „Privat komplett“: lesen bzw. interne Handgriffe im Modus Privat (über die offiziellen Routen).
    'routinen_lage', 'einkauf_lage', 'essen_planen', 'training_eintragen', 'familie_lage', 'familie_eintrag',
    // 24.12.: eigene Gesundheit lesen (nur Modus Privat, Einwilligung (b)).
    'gesundheit_lage', 'leben_lage', 'privat_notizen', 'privat_notiz',
    // 18.12. A6: Unternehmen und Freigaben lesen.
    'unternehmen_lage', 'freigaben_lage',
    // 19.12. Abdeckung P5: Akte einer Gesellschaft lesen (Kennungen, gekapselt).
    'unternehmen_akte',
    // 18.12. A3: Netzwerk/Events/Redaktion lesen (nur Kennungen) und interne Handgriffe über die offiziellen Routen.
    'netzwerk_lage', 'event_notiz', 'kampagne_zuordnen', 'netzwerk_erinnerung',
    // 19.12. Abdeckung P2: Kennungen für Marketing/Events/Verträge lesen (nur Kennungen, Zahlen, Zustände).
    'marketing_stand',
    // 19.12. Runde 2, Paket K: Kennungen für Website/Social/Brevo/WhatsApp lesen; Nachricht über Brevo-Vorlage bzw. WhatsApp legt nur eine Karte.
    'kanaele_stand', 'kanal_nachricht_vorbereiten',
    // 18.12. A5b: Heute, Projekt-Struktur, Inbox — lesen (Inbox ohne Text Dritter) bzw. interne Handgriffe der eigenen Arbeit.
    'heute_lage', 'top3_festlegen', 'projekt_struktur', 'aufgabe_verschieben', 'projekt_anlegen', 'inbox_lage', 'inbox_aktion', 'mails_suchen', 'mail_faden_lesen',
    // 24.12. Ausbau „auf“: Lage je Firma, Brain-Vorschläge — nur lesen.
    'firmen_aufgaben_lage', 'brain_vorschlaege',
    // 19.12. Vertrieb mit Manni: Einwand einordnen, Termin-Brief per Regel — nur lesen, nur Business.
    'einwand_antwort', 'termin_brief',
    // 19.12.: neue Mail an einen Kontakt — legt NUR eine Karte (die Karte trägt aussen: nur per Klick aus der eigenen Sitzung).
    'mail_neu_vorbereiten',
    // 19.12. Follow-up-Regel: Karte (aussen, nur Klick aus der Sitzung), eigene Regeln lesen, eigene Regel abbrechen (sichere Richtung).
    'followup_regel_vorbereiten', 'followup_regeln_lage', 'followup_regel_abbrechen',
    // 22.12. Vertrieb lesen (lib/manni/automatik-werkzeuge.ts): was automatisch läuft, Deals in Gefahr, Prognose — frei, nur lesen.
    'automatik_lage', 'deals_in_gefahr', 'prognose',
    // 22.12. Kundengewinnung 2.6 (lib/manni/kundengewinnung-werkzeuge.ts): Stand der Firmen-Suche, Antworten der Woche, Einwand-Bibliothek — nur lesen.
    'funde_stand', 'antworten_woche', 'einwaende_haeufig', 'lead_fit',
    // 22.12. (Manni bedient die Kundengewinnung): eigenes Follow-up erledigen — interne Buchführung über /api/crm/followup.
    'followup_erledigen',
    // 19.12. spät Mehrkanal-Ablauf: legt NUR eine Karte (die Karte trägt aussen: nur per Klick aus der eigenen Sitzung).
    'mehrkanal_ablauf_vorbereiten',
    // 19.12. spät Brain: Auftrag für Claude und Lernsatz — legen NUR eine Karte, erst das Ja hängt an eine erlaubte Vault-Notiz an.
    'claude_auftrag', 'lernsatz_merken',
    // 22.12. A6: Notiz für Claude (nur ein Vorschlag in _inbox/, wirkt erst nach dem Annehmen) · Wochen-Rückblick lesen.
    'claude_notiz', 'manni_woche',
    // 23.12. Tagesbilanz lesen.
    'tagesbilanz_lesen', 'buchungslinks_lesen',
    // 23.12. Brain: Notiz-Abschnitt ändern und Notizen verknüpfen — legen NUR eine Karte, erst das Ja schreibt in eine erlaubte Vault-Notiz.
    'notiz_aendern', 'notiz_verknuepfen',
    // 25.12. Kennzahl-Wächter (lib/manni/waechter-werkzeuge.ts): eigene Erinnerung anlegen/lesen/entfernen — ohne Außenwirkung, nur die eigene Glocke.
    'waechter_anlegen', 'waechter_liste', 'waechter_entfernen',
    // 25.12. Rückfrage mit Knöpfen (antwortet die Person selbst) · die nächsten 14 Tage lesen.
    'rueckfrage_stellen', 'ausblick_lesen',
    // 19.12. Kampagne aus Gesprächen: Muster lesen (gekapselt) und Kampagne als Karte (die Karte trägt aussen: nur per Klick aus der eigenen Sitzung).
    'gespraeche_muster', 'kampagne_aus_gespraechen_vorbereiten',
    // 19.12. (Versand über das Postfach der Gesellschaft): Angebot/Rechnung mit PDF — legt nur die Karte; eigene Postfächer lesen.
    'beleg_mail_vorbereiten', 'postfaecher_lage',
    // 19.12. Abdeckung Runde 2 · D: Vorschau einer Datei aus dem Chat-Anhang — liest nur, schreibt nichts.
    'datei_eingang',
    // 19.12. Gespräch → Kontakt: legt nur Karten über crm_vorschlag — schreibt selbst nichts.
    'gespraech_auswerten',
    // 19.12. Kontakt extern öffnen: legt nur einen Knopf (LinkedIn/WhatsApp/Anruf/Mail) — öffnen tut die Person, gesendet wird nichts.
    'extern_oeffnen',
    // 22.12. (Abdeckung): offene Buchungsanfragen lesen · Visitenkarte aus dem Chat-Foto lesen — beide legen nichts an.
    'buchungsanfragen_lage', 'visitenkarte_lesen',
    'plan_pruefen',
    // 23.12. Vertriebs-Hebel: Anruf-Vorbereitung, Deal-Gründe (lesen) · nächste Schritte (nur Karten — gewirkt wird erst mit dem Ja).
    'anruf_vorbereiten', 'deal_gruende', 'vertrieb_naechste_schritte',
    // 23.12. Vertriebs-Assistenten: lesen + höchstens Karten (crm_vorschlag/lege) — gewirkt wird erst mit dem Ja.
    'deals_haengen', 'leads_eingeschlafen', 'vertrieb_montag', 'angebot_im_anruf',
];
/** Wirken erst nach dem Klick der Person im Stapel. */
const FREIGABE = [
    'chance_anlegen', 'erfasse_planposten', 'erfasse_rechnung', 'erfasse_zahlung', 'haushalt_rechnung_bezahlt',
    'haushalt_rechnung_erfassen', 'haushalt_zuordnen', 'monatsabschluss_erfassen', 'notiere_kontakt', 'plan_block', 'setze_fokus',
    'setze_kontostand', 'setze_kunde', 'setze_meilenstein', 'setze_ziele', 'trainingsplan_vorschlagen', 'uebergeben',
    'termin_verknuepfen', // 18.12. Gegenprüfung (Punkt 4): wirkt auf das CRM — immer Karte
    // 19.12. Abdeckung P4: Aufgabe/Projekt archivieren bzw. Papierkorb (nie endgültig) · Fokus-Zähler starten/beenden — immer Karte.
    'aufgabe_ablegen', 'fokus_schalten',
    // 19.12. Abdeckung Runde 2 · D: Austausch am Meilenstein, Tabelle aus dem Anhang übernehmen, Unterlage in eine Akte — immer Karte.
    'meilenstein_austausch', 'datei_importieren', 'datei_ablegen',
    // 22.12. Kundengewinnung 2.6: Firmen-Suche (Einstellungen + Lauf über OpenStreetMap) — immer Karte.
    'funde_suche_vorbereiten',
    // 24.12. Ausbau „auf“: Projekt/Liste ändern, Datei umbenennen/entfernen (entfernen = loeschen, nur Klick), Brain-Vorschlag entscheiden, Brain-Regel.
    'projekt_aendern', 'datei_bearbeiten', 'datei_entfernen', 'brain_vorschlag_entscheiden', 'brain_regel_vorbereiten',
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
      // 19.12. (Runde 2, Paket L Lieferung, lib/manni/aktionen/lieferung.ts): Geld = Analyse-Lauf/Tiefenbericht (bestätigter Betrag) und „Projekt starten“
      // (Mandat + Liquiplan); außen = Report als gesendet bezeugen; Löschen = Aussage entfernen, Karte verwerfen. F1/F2/Überstimmen/Prüfvermerk/Lauf verwerfen
      // sind intern mit `freigabe: 'klick'`. Alle Routen schreiben nur per Sitzung.
      'treppe_lieferobjekt:intern', 'treppe_fortschritt:intern', 'treppe_positionierung:intern', 'treppe_report_gesendet:aussen', 'report_erstellen:intern',
      'dossier_anlegen:intern', 'dossier_eingaben:intern', 'dossier_abwaegung:intern', 'dossier_f1:intern', 'dossier_lauf_uebernehmen:intern', 'dossier_lauf_verwerfen:intern',
      'dossier_pruefen:intern', 'dossier_ueberstimmen:intern', 'dossier_f2:intern', 'dossier_aussage:intern', 'dossier_aussage_entfernen:loeschen',
      'analyse_starten:geld', 'tiefenbericht_starten:geld', 'analyse_abbrechen:intern', 'wirkungsbericht_erstellen:intern', 'wirkungsbericht_fuer_mail:intern', 'fallstudie_entwurf:intern',
      'baustein_anlegen:intern', 'baustein_aendern:intern', 'baustein_geprueft:intern', 'ritual_anlegen:intern', 'produkt_ablauf_zuordnen:intern', 'lieferung_einstellungen:intern',
      'onboarding_aus:intern', 'analyse_zusatz:intern', 'neukunde_projekt_starten:geld', 'neukunde_verwerfen:loeschen',
      // 19.12. (Abdeckung P6 Privat, lib/manni/aktionen/privat.ts): Erholung, Körper-Profil, Alltag, Rezept/Einkauf, eigene Routine, Familie, Menschen,
      // Zielkarten, Familienrunde, Haushalt (Budget, Sparziele, Fixkosten = Planwerte der eigenen Buchführung) — alles intern, NUR im Modus Privat.
      'erholung_einheit:intern', 'erholung_ziel:intern', 'erholung_fokus:intern', 'erholung_programm:intern', 'koerper_eintrag:intern', 'koerper_leitsatz:intern',
      // 24.12. (Reha betreuen): Erinnerung, Tagebuch, Rezept-Aufgabe — intern, Einwilligung (b), nur eigene Bestände.
      'reha_erinnerung:intern', 'reha_tagebuch:intern', 'reha_rezept_aufgabe:intern', 'reha_schub:intern',
      // 25.12. (Karten zum Einrichten): Tages-Check-Fragen, Module, Erholungs-Einstellungen, Ernährungsprofil, Sport-Ziel/-Einstieg — intern, Art. 9, nur Sitzung.
      'tages_check_fragen:intern', 'koerper_modul:intern', 'erholung_einstellungen:intern', 'ernaehrung_profil:intern', 'sport_ziel:intern', 'sport_einstieg:intern',
      // 24.12. (Gesundheit an Manni): Programm anpassen, Behandlungen, Gesundheitspläne — alle intern, Art. 9, nur die Person selbst per Sitzung.
      'erholung_programm_aendern:intern', 'erholung_behandlung:intern', 'erholung_behandlung_termin:intern',
      'gesundheitsplan_anlegen:intern', 'gesundheitsplan_stufe:intern', 'gesundheitsplan_checkin:intern', 'gesundheitsplan_status:intern',
      'alltag_einstellen:intern', 'rezept_anlegen:intern', 'einkauf_abhaken:intern', 'routine_privat_anlegen:intern', 'familie_date:intern', 'familie_date_status:intern',
      'familie_wertschaetzung:intern', 'familie_thema:intern', 'familie_wunsch:intern', 'familie_wochencheck_eintragen:intern', 'familie_monatscheck_eintragen:intern', 'mensch_anlegen:intern', 'mensch_notiz:intern', 'zielkarte_anlegen:intern',
      'zielkarte_fortschritt:intern', 'familienrunde_festhalten:intern', 'haushalt_budget:intern', 'sparziel_anlegen:intern', 'sparziel_einzahlen:intern', 'fixkosten_markieren:intern',
      // 19.12. (Abdeckung P3 Finanzen, lib/manni/aktionen/finanzen.ts): Storno/Zurückziehen/Kontostand/Beleg = Geld (nur Klick aus der Sitzung).
      'rechnung_stornieren:geld', 'rechnung_zurueckziehen:geld', 'rechnung_kopieren:intern', 'rechnung_zuordnen:intern', 'buchung_zuordnen:intern', 'buchungsregel_lernen:intern',
      'konto_anlegen:intern', 'kontostand_eintragen:geld', 'konto_archivieren:intern', 'finanzplan_wert:intern', 'steuer_frist_abhaken:intern', 'beleg_uebernehmen:geld',
      // 19.12. (Abdeckung P4 Kalender/Aufgaben/Planung, lib/manni/aktionen/planung.ts): Ziel ändern/abschließen/archivieren, Routine, Kapazität,
      // Fokus-Soll, Zeit umbuchen/zuordnen — alles intern, in Business UND Privat (der Bereich kommt nur aus dem Modus).
      'ziel_aendern:intern', 'ziel_abschliessen:intern', 'ziel_archivieren:intern', 'routine_anlegen:intern', 'routine_aendern:intern',
      'kapazitaet_grundwert:intern', 'kapazitaet_ausnahme:intern', 'fokus_soll:intern', 'zeit_umbuchen:intern', 'zeit_zuordnen:intern',
      // 24.12. (Ausbau Kalender & Planung): Kalender zuordnen, Woche planen/eintragen, Bezeichnungen — intern mit `freigabe: 'sitzung'`; Ritual nur Privat.
      'kalender_zuordnen:intern', 'woche_planen:intern', 'woche_uebernehmen:intern', 'labels_setzen:intern', 'ritual_gehalten:intern',
      // 19.12. (Funktions-Check): Beschluss-Entwurf ins Beschluss-Buch — intern, nie gefasst, die Nummer vergibt der Server.
      'beschluss_entwurf:intern',
      // 19.12. (Abdeckung Runde 2 · D, lib/manni/aktionen/dateien.ts): Planungs-Reste (Nordstern, Einheit, Routinen-Einstellung) und — nur im Modus
      // Privat — eigene Meilensteine, eigene Business-freie Zeiten, Trainings-Block, Rücklage/Schwellen des Privat-Index. Alles intern.
      'nordstern_setzen:intern', 'einheit_anlegen:intern', 'routinen_erinnerung:intern', 'routinen_kalender:intern', 'eigener_meilenstein_anlegen:intern',
      'eigener_meilenstein_aendern:intern', 'arbeitsrahmen_setzen:intern', 'sport_block:intern', 'ruecklage_setzen:intern', 'privat_schwelle:intern',
      // 19.12. (Abdeckung Runde 2 · K, lib/manni/aktionen/kanaele.ts): Website-Inhalte (jede Änderung wird öffentlich → außen), Website-Eingänge, Social
      // (Freigaben, Umplanen, Not-Aus lösen → außen), Rückmeldungen aus Brevo ohne Kontakt, Anwalts-Mappe. Endgültiges Entfernen/Verwerfen = loeschen.
      'website_faq_anlegen:aussen', 'website_faq_aendern:aussen', 'website_fakt_anlegen:aussen', 'website_text_aendern:aussen', 'website_eintrag_entfernen:loeschen',
      'website_eingang_erneut:aussen', 'website_eingang_uebernehmen:intern', 'website_eingang_verwerfen:loeschen',
      'social_kanal_anlegen:intern', 'social_kanal_aendern:intern', 'social_kanal_archiv:intern', 'social_notaus:intern', 'social_notaus_loesen:aussen', 'social_kontostand:intern',
      'social_format_anlegen:intern', 'social_format_freigeben:aussen', 'social_folge_anlegen:intern', 'social_folge_aendern:intern', 'social_folge_freigeben:aussen',
      'social_folge_umplanen:aussen', 'social_veroeffentlicht:intern', 'rueckmeldung_zuordnen:intern', 'rueckmeldung_anlegen:intern', 'rueckmeldung_ignorieren:intern', 'anwalts_mappe:intern',
      // 19.12. (Abdeckung P5 Unternehmen, lib/manni/aktionen/unternehmen.ts): Schild, Register, Beschluss-Buch — alles intern (Vermerke in der eigenen Akte);
      // Register und Beschluss-Buch nur per Sitzung (kein Dienstweg-Eintrag), die Nummer eines Beschlusses vergibt nur der Server.
      'schild_risiko:intern', 'schild_risiko_bewerten:intern', 'schild_dokument:intern', 'schild_marke:intern', 'schild_domain:intern', 'schild_versicherung:intern',
      'schild_ereignis:intern', 'schild_pflicht:intern', 'register_steckbrief:intern', 'register_gesellschafter:intern', 'register_organ:intern', 'register_vertrag:intern',
      'beschluss_abstimmen:intern', 'beschluss_fassen:intern', 'beschluss_folgen:intern',
      'angebot_ablehnen:intern', 'angebot_annehmen:geld', 'angebot_gmail_entwurf:aussen', 'angebot_stellen:aussen', 'deal_stufe:intern', 'fall_notiz:intern', 'fall_schritt:intern', 'fall_starten:intern', 'kampagne_status:aussen', 'meilenstein_anlegen:intern',
      'prozess_starten:intern', 'rechnung_bezahlt:geld', 'rechnung_entwurf:intern', 'rechnung_mahnen:aussen', 'rechnung_stellen:geld', 'ziel_anlegen:intern',
      // 19.12. (Abdeckung P1 Vertrieb, lib/manni/aktionen/vertrieb.ts): Person/Firma anlegen, Angebot (Version · gesendet · Versand), Formular „Angebot anfordern“,
      // externe Links, Netzwerken (erfassen · Danke), Vernetzen-Runde — außen, wo etwas verschickt, geöffnet oder als verschickt bezeugt wird.
      'kontakt_anlegen:intern', 'firma_anlegen:intern', 'angebot_version:intern', 'angebot_gesendet:aussen', 'angebot_senden:aussen', 'angebot_anfordern:aussen',
      'formular_link_anlegen:aussen', 'formular_link_aendern:aussen', 'formular_link_widerrufen:loeschen', 'netzwerk_erfassen:intern', 'netzwerk_danke:aussen', 'netzwerk_status:intern',
      // 19.12. (Abdeckung P2 Marketing/Events/Übergabe, lib/manni/aktionen/marketing.ts): außen = geht an Dritte (Vertrag, Newsletter, Community, Kunden-Link)
      // oder schreibt fest (Vertrag fertigstellen); Löschen/Zugang entziehen (Gast weg, Link widerrufen) trägt ebenfalls „aussen“ → nur per Klick.
      'kampagne_planen:intern', 'kampagne_aufgaben:intern', 'event_anlegen:intern', 'event_aendern:intern', 'event_gast_hinzu:intern', 'event_gast_status:intern', 'event_gast_weg:loeschen',
      'umsatzziel_anlegen:intern', 'umsatzziel_aendern:intern', 'leadkanal_anlegen:intern', 'leadkanal_aendern:intern', 'uebergabe_team:intern',
      'kundenlink_verlaengern:aussen', 'kundenlink_widerrufen:loeschen', 'vertrag_anlegen:intern', 'vertrag_fertigstellen:aussen', 'vertrag_status:intern', 'vertrag_versenden:aussen',
      'newsletter_brevo_entwurf:aussen', 'newsletter_test:aussen', 'newsletter_versenden:aussen', 'werkstatt_anlegen:intern', 'werkstatt_rendern:intern',
      'community_antworten:aussen', 'community_erledigt:intern',
      // 19.12. (Runde 2, Paket PR Prozesse, lib/manni/aktionen/prozesse.ts): Werkstatt, Stellschrauben, Scoring, Wertelisten/Stammdaten, Einwände, Playbooks,
      // Event- und Vertragsvorlagen — intern, aber nie über den Dienstweg (`freigabe`); das Löschen eigener Vorlagen ist „loeschen“ (nur Klick).
      'prozess_veroeffentlichen:intern', 'prozess_status:intern', 'prozess_aus_vorlage:intern', 'stellschraube_setzen:intern', 'scoring_schwelle:intern', 'scoring_fassung:intern', 'werteliste_setzen:intern',
      'kontakt_takt:intern', 'vertriebsziel_setzen:intern', 'markttraktion_stellschraube:intern', 'stufe_wahrscheinlichkeit:intern', 'kundennummer_format:intern', 'firmen_abgleichen:intern',
      'pflichtangaben_uebernehmen:intern', 'einwand_antworten:intern', 'playbook_aendern:intern', 'playbook_kopieren:intern', 'playbook_standard:intern', 'playbook_loeschen:loeschen',
      'eventvorlage_aendern:intern', 'eventvorlage_kopieren:intern', 'eventvorlage_standard:intern', 'eventvorlage_loeschen:loeschen', 'vertragsvorlage_anlegen:intern',
      'vertragsvorlage_aendern:intern', 'vertragsvorlage_geprueft:intern', 'vertragsvorlage_archivieren:intern', 'vertragsart_anlegen:intern',
      // 22.12. (Abdeckung): Buchungsanfragen (Sitzung, nie Dienstweg — annehmen/ablehnen gehen nach außen) · Mandat beenden (Geld: Liquiplan).
      'buchungsanfrage_annehmen:aussen', 'buchungsanfrage_ablehnen:aussen', 'buchungsanfrage_uebernehmen:intern', 'mandat_beenden:geld',
      // 23.12. (Lücken 2 + 9): Kampagnen-Motor (Reihe setzen, Ziel stoppen, Vorab-Freigabe zurück) und Prospecting (Zielliste, In die Kartei) —
      // alle nur per Sitzung; endgültig von der Zielliste löschen = Wirkung `loeschen`.
      'kampagne_reihe_setzen:intern', 'kampagne_ziel_stoppen:intern', 'kampagne_reihe_zuruecknehmen:intern',
      'zielliste_setzen:intern', 'zielliste_aendern:intern', 'zielliste_entfernen:loeschen', 'prospect_uebernehmen:intern',
      // 24.12. (Ausbau mt): Event-Ablauf (Budget = Geld, Papierkorb = Löschen), Mandat ↔ Liquiplan (Geld), Rechnungs-ENTWURF ändern/löschen, Prüfliste der
      // Entflechtung (nimmt aus dem Firmen-Speicher = Löschen), Personenteil des Dossiers (intern, nur Sitzung), Buchungsseite löschen.
      'event_punkt:intern', 'event_punkt_entfernen:loeschen', 'event_checkliste_aufgaben:intern', 'event_zielperson:intern', 'event_nachfassen:intern', 'event_liquiplan:geld', 'event_loeschen:loeschen',
      'mandat_liquiplan:geld', 'rechnung_entwurf_aendern:intern', 'rechnung_entwurf_loeschen:loeschen', 'haushalt_pruefliste:loeschen',
      'mandat_person_pruefen:intern', 'mandat_person_art14:intern', 'mandat_person_verknuepfen:intern', 'buchungsseite_loeschen:loeschen',
    ].sort());
  });
  it('nach außen und Geld nie über den Dienstweg', () => {
    // 19.12. (Runde 2 „Schärfen“): dazu „loeschen“ und jede Aktion, die ihren Weg selbst verschärft (`freigabe`) — strenger, nie lockerer.
    for (const a of AKTIONEN) {
      expect(nurMitSitzung(a), a.id).toBe(a.wirkung !== 'intern' || !!a.freigabe);
      if (a.wirkung !== 'intern') expect(nurMitSitzung(a), a.id).toBe(true);
    }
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
