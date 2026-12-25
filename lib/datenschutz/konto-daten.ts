// ─── Konto: eigene Daten herunterladen (Art. 15/20) und Konto löschen (Art. 17) — 05.10., Paket „Betroffenenrechte v2“ ─────
// Kevin 05.10.: „Die Software muss auf allen Standards der DSGVO sein, damit wir auch die Daten der Kunden aufnehmen können.“
// Jede Person mit Konto bekommt ihre Daten selbst (Konto › Meine Daten) und kann ihr Konto selbst löschen — ohne den Inhaber.
//
// Welche Bestände zur Person gehören, folgt dem Speicher-Register (lib/crm/speicher-register.ts):
//   PERSON_BESTAENDE  Bestände JE PERSON (`<basis>--<speicher>`, beim Erstkonto auch `<basis>` — `speicherFuer`): gehen ganz in den
//                     Export und werden beim Löschen ganz entfernt (Datei + Tagessicherungen, `bestandEntfernen`).
//   GETEILTE_BESTAENDE geteilte Bestände mit Einträgen je Person (Feld `person` o. ä. — u. a. zoe-verlauf, telegram, tasks, agent-log
//                     seit 08.10.): im Export nur die eigenen Einträge; beim Löschen
//                     fallen sie weg bzw. die Kennung wird „[gelöscht]“ (Nachweise/Protokolle — rechtmäßige Umschreibung, die Hash-Kette
//                     zählt solche Einträge als „getilgt“, lib/store/protokoll-kette.ts).
//   NICHT_PERSOENLICH jedes andere Register-Muster `…--*` mit Grund (Haushalt, Kartei, Monat) — der Wächtertest
//                     tests/betroffenenrechte.test.ts verlangt, dass JEDES `--*`-Muster des Registers hier eingeordnet ist.
// Gelöscht wird nie ohne Rückfrage + Passwort/zweiten Faktor (Route app/api/konto/daten). Der Inhaber kann sein Konto nicht löschen,
// solange es andere Konten gibt. Ein Grabstein (nur HMAC der Konto-Kennung, lib/datenschutz/grabsteine.ts) sorgt dafür, dass ein
// Zurückspielen einer Sicherung das Konto nicht zurückholt (`kontenNachGrabstein`).

import { promises as fs } from 'fs';
import { datenOrdner, loadJson, updateJson, bestandEntfernen } from '@/lib/store/local-db';
import { aendereKonten, ladeKonten, oeffentlich, type Konto, type ZugangEinstellungen } from '@/lib/zugang/konten';
import { istHauptInhaber } from '@/lib/zugang/inhaber';
import { speicherFuer } from '@/lib/manni/raum';
import { teamSpeicherName } from '@/lib/make-one/team-speicher';
import { KONTO_PRAEFIX } from '@/lib/make-one/team-typen';
import { protokolliere } from '@/lib/store/aenderungsprotokoll';
import { grabsteinKennung, grabsteinSetzen, type Grabstein } from './grabsteine';
import { kennungsVersion } from './pepper';
import { familieName } from '@/lib/familie/speicher';
import { ladePostfaecher } from '@/lib/postfach/register';
import { uebergabenName } from '@/lib/inbox/uebergaben-speicher';
import { geteiltName, teamHaushalt, teamOhnePerson } from '@/lib/inbox/teilen-server';
import { einstellungenLesen, einstellungenOhneKonto } from '@/lib/brevo/einstellungen';
import { STAPEL_MUSTER } from '@/lib/manni/stapel-ablage';

// Manni-Ablagen (18.12., lib/manni/ablagen.ts): Altbestand UND Fächer je Haushalt/Bereich. Feste Muster (gleich gebaut wie `ablageMuster`) —
// bewusst ohne Import, weil lib/manni über einen Import-Kreis hierher zurückführt; Wächter in tests/manni-ablagen-trennung.test.ts.
export const GEDAECHTNIS_MUSTER = /^zoe-gedaechtnis(--[a-z0-9-]+--(business|privat|neutral))?$/;
export const PROTOKOLL_MUSTER = /^zoe-protokoll(--[a-z0-9-]+--(business|privat|unklar))?$/;
export const AUFTRAEGE_MUSTER = /^zoe-auftraege(--[a-z0-9-]+--(business|privat|unklar))?$/;
// Geführte Abläufe (18.12., lib/ablauf/typen.ts `ABLAEUFE_MUSTER` — gleich gebaut, ohne Import wie oben).
export const ABLAEUFE_MUSTER = /^ablaeufe--[a-z0-9-]+--(business|privat)$/;

export const GELOESCHT = '[gelöscht]';

/**
 * Bestände je Person — `export: false` = nie in eine Datei (Zugangsschlüssel), beim Löschen trotzdem weg. `nurMitSuffix`: der Bestand
 * heißt IMMER `<basis>--<speicher>` — `<basis>` selbst ist ein GETEILTER Bestand (Onboarding: `onboarding` = gemeinsame Häkchen) und
 * gehört nie einer Person (sonst fiele er beim Erstkonto über `speicherFuer` in Export und Löschen).
 */
export const PERSON_BESTAENDE: readonly { basis: string; export?: false; grund?: string; nurMitSuffix?: true; /** Je Person VIELE Bestände `<basis>--<speicher>--<kennung>` (E3: je Thread eine Datei). */ jeEintrag?: RegExp }[] = [
  { basis: 'zeit' }, { basis: 'fokus-laufend' }, { basis: 'wochenplan' }, { basis: 'sport' }, { basis: 'vitals' }, { basis: 'haut' },
  { basis: 'streak' }, { basis: 'health-log' }, { basis: 'journal' }, { basis: 'ziele-eigen' }, { basis: 'visitenkarten' },
  { basis: 'meldungen' }, { basis: 'performance' }, { basis: 'flaeche' }, { basis: 'kalender-google' }, { basis: 'gmail-stand' }, { basis: 'gmail-text' },
  { basis: 'imap-stand' }, { basis: 'imap-text' }, { basis: 'postfaecher' }, { basis: 'inbox-zustand' },
  // Inbox › Aufgaben-Vorschläge (10.10.): Merker der geprüften Nachrichten je Person — IMMER mit Suffix (lib/inbox/aufgaben-vorschlag-server.ts).
  { basis: 'inbox-vorschlaege', nurMitSuffix: true },
  { basis: 'postfach-zugang', export: false, grund: 'Passwörter der Postfächer (verschlüsselt) — nie in einer Datei; beim Löschen entfernt' },
  { basis: 'google-verbindung', export: false, grund: 'Zugangsschlüssel zu Google (verschlüsselte Token) — nie in einer Datei; beim Löschen widerrufen und entfernt' },
  // Weitere Google-Konten (30.10., nur Kalender lesen): der Spiegel gehört der Person (Export); der Zugang (Token) nie in eine Datei.
  { basis: 'kalender-google-zusatz' },
  // „Belegt“-Spiegel (01.11.): nur Kennungen der eigenen Blöcke im eigenen Google-Kalender — gehört der Person (Export, Löschen mit dem Konto).
  { basis: 'kalender-belegt-spiegel' },
  { basis: 'google-zusatz', export: false, grund: 'Zugangsschlüssel der weiteren Google-Konten (verschlüsselte Token) — nie in einer Datei; beim Löschen bei Google widerrufen und entfernt' },
  // iCloud je Person (06.10.): der Spiegel der eigenen Kalender gehört der Person; der Zugang (App-Passwort) nie in eine Datei.
  { basis: 'kalender-icloud' },
  { basis: 'icloud-verbindung', export: false, grund: 'Zugang zu iCloud (Apple-ID + app-spezifisches Passwort, verschlüsselt) — nie in einer Datei; beim Löschen entfernt (das App-Passwort bitte zusätzlich bei Apple widerrufen)' },
  // WHOOP je Person (08.10.): der Spiegel der eigenen Werte gehört der Person (Export); der Zugang (Token) nie in eine Datei.
  { basis: 'whoop-stand' },
  { basis: 'whoop-verbindung', export: false, grund: 'Zugang zu WHOOP (verschlüsselte Token) — nie in einer Datei; beim Löschen bei WHOOP widerrufen und entfernt' },
  // Körper-Profil (08.10. abends, Fragebogen Teil 3): gehört allein der Person — Export und Löschen mit dem Konto.
  { basis: 'gesundheit-koerper' },
  // Gesundheit im Alltag (09.10.): Einstellungen der Schlaf-Hilfe, des Tages-Checks und der Essens-Orientierung — gehören allein der Person.
  { basis: 'gesundheit-alltag' },
  // Gesundheits-Index (10.10., Inventur Trennung): Verlauf/Schwellen aus eigenen Werten — Export und Löschen mit dem Konto (fehlte bis dahin).
  { basis: 'gesundheit-index' },
  // Die zwei Scores (21.10.): der Privat-Score je Person — immer mit Suffix (lib/scores/server.ts `privatScoreName`).
  { basis: 'privat-score', nurMitSuffix: true },
  // Gesundheits-Unterlagen (09.10.): die Liste gehört allein der Person — IMMER mit Suffix; die Dateien entfernt `kontoLoeschen` vorher (Schritt 2e),
  // im Export steht die Liste, die Dateien einzeln über den Download (`nichtEnthalten`).
  { basis: 'gesundheit-unterlagen', nurMitSuffix: true },
  // Erholung (10.10.): Programme, Einheiten, Behandlungen, Erholungs-Ziele der Person — IMMER mit Suffix (lib/gesundheit/erholung.ts `erholungName`).
  { basis: 'erholung', nurMitSuffix: true },
  // Routinen 2 (10.10.): Zähler je Tag, Einstellung „Erinnerung aufs Handy“, Riegel, Kennungen eigener Routinen-Blöcke — IMMER mit Suffix
  // (lib/planung/routinen-person.ts `routinenPersonName`).
  { basis: 'routinen-person', nurMitSuffix: true },
  // Ankommen (29.11., private App): Spur des ersten Starts je Person (lib/ankommen/server.ts `ankommenName`).
  { basis: 'ankommen', nurMitSuffix: true },
  // Onboarding (08.10. spät): persönliche Häkchen der Einrichtung — `onboarding` ohne Suffix sind die GEMEINSAMEN (geteilter Bestand).
  { basis: 'onboarding', nurMitSuffix: true },
  // Seit 08.10. spät je Person (Datenschutz vor dem Upload): Tagesläufe mit Ausrichtung, Arbeits- und Gesundheits-Schalter.
  { basis: 'tageslauf' }, { basis: 'arbeitsmodus' }, { basis: 'gesundheitszeit' },
  // Business-frei (08.10., Lücke 7): die eigene Ergänzung des Arbeitsrahmens — immer mit Suffix (`arbeitsrahmen--<speicher>`).
  { basis: 'arbeitsrahmen', nurMitSuffix: true },
  // Was ist neu (18.10.): das zuletzt gesehene Update — IMMER mit Suffix (lib/neuigkeiten/server.ts `neuigkeitenName`).
  { basis: 'neuigkeiten', nurMitSuffix: true },
  // Web-Push (18.12.): die eigenen Geräte-Abos — IMMER mit Suffix (lib/push/regeln.ts `pushAbosName`).
  { basis: 'push-abos', nurMitSuffix: true },
  // Heute › Top 3 (10.10.): die eigene Festlegung der drei wichtigsten Aufgaben je Tag und Bereich — IMMER mit Suffix (lib/heute/top3-server.ts `top3Name`).
  { basis: 'heute-top3', nurMitSuffix: true },
  // Welt-Briefing (18.12., B1): nur der Tag, an dem es zuletzt lief — IMMER mit Suffix (lib/welt-briefing/server.ts `gesehenBestand`).
  { basis: 'welt-briefing-gesehen', nurMitSuffix: true },
  { basis: 'wochenvorschlag', nurMitSuffix: true },
  // Manni-Autonomie (24.12.): eigene Stufen und Protokoll der selbst erledigten Karten — Privat und Business getrennt, IMMER mit Suffix.
  { basis: 'manni-autonomie-privat', nurMitSuffix: true }, { basis: 'manni-autonomie-business', nurMitSuffix: true },
  { basis: 'manni-selbst-privat', nurMitSuffix: true }, { basis: 'manni-selbst-business', nurMitSuffix: true },
  // Kennzahl-Wächter (25.12.): eigene Erinnerungen je Bereich — Privat und Business getrennt, IMMER mit Suffix.
  { basis: 'manni-waechter-privat', nurMitSuffix: true }, { basis: 'manni-waechter-business', nurMitSuffix: true },
  // Mein Fokus (09.10.): Privat und Business getrennt, IMMER mit Suffix (lib/planung/fokus.ts `fokusBestand`).
  { basis: 'fokus-eigen', nurMitSuffix: true }, { basis: 'fokus-eigen-business', nurMitSuffix: true },
  // Soll-Zeit der Fokus-Steuerung (10.10.): Privat und Business getrennt, IMMER mit Suffix (lib/fokus/steuerung-server.ts).
  { basis: 'fokus-soll-privat', nurMitSuffix: true }, { basis: 'fokus-soll-business', nurMitSuffix: true },
  // Eigene Meilensteine an eigenen Zielen (10.10.): gehören allein der Person — IMMER mit Suffix (lib/planung/eigene-meilensteine.ts).
  { basis: 'meilensteine-eigen', nurMitSuffix: true },

  // Manni auf WhatsApp (08.10.): der Kanal der Person (Nummer, Nachweise, Sprachnachrichten-Liste) — IMMER mit Suffix; die Dateien der
  // Sprachnachrichten entfernt `kontoLoeschen` vorher (Schritt 2c).
  { basis: 'zoe-kanal', nurMitSuffix: true },

  // Agenten-Bereich und Medien unterwegs (08.10. spät, Paket 0 „Vertrag“; lib/agenten/typen.ts): Threads, Werkstatt der Privat-Heads,
  // Hintergrundaufgaben und private Medien gehören der Person — IMMER mit Suffix (die Haushalts-Bestände heißen anders:
  // `agenten-skills--<haushalt>`, `medien--<haushalt>`). Die Dateien der privaten Medien entfernt Paket 5 beim Konto-Löschen vorher;
  // im Export steht `medien-privat--<person>` nicht roh, sondern in eigener Form unter `medien` (ohne Schlüssel — `EIGENE_FORM`).
  { basis: 'agenten-faeden', nurMitSuffix: true },
  // E3 (09.10., „Gesprächs-Ablage teilen“): der Index oben trägt nur Köpfe — je Thread eine Datei `agenten-faden--<speicher>--<id>`, ganz in
  // den Export, beim Löschen alle entfernt (samt Tagessicherungen).
  { basis: 'agenten-faden', nurMitSuffix: true, jeEintrag: /^fd-[a-z0-9-]{1,80}$/ },
  { basis: 'agenten-skills-privat', nurMitSuffix: true },
  { basis: 'agenten-plan', nurMitSuffix: true },
  { basis: 'medien-privat', nurMitSuffix: true },

  // Anbieter-Tor (09.10.): Tiefenberichte zum Lesen gehören allein der fragenden Person — IMMER mit Suffix (Frist 30 Tage).
  { basis: 'ki-tiefenbericht', nurMitSuffix: true },
];

/** Register-Muster `…--*`, die NICHT je Person sind — mit Grund (Wächter: jedes Muster ist eingeordnet). */
export const NICHT_PERSOENLICH: Readonly<Record<string, string>> = {
  'absichten--*': 'Absichtsprotokoll je Haushalt (technisch, kurzlebig)',
  'einwand-statistik--*': 'Zählung der Einwand-Arten je Haushalt und Monat (nur Zahlen, keine Person, keine Texte)',
  'meeting-auswertung--*': 'Merker der Meeting-Automatik je Haushalt (Protokoll-Kennung, Zeit, Ergebnis-Art, Anzahl — keine Person, keine Texte)',
  'privat-index--*': 'Privat-Index je Haushalt (Rücklage, Schwellen, Verlauf — nur Zahlen des Haushalts, kein Bestand eines Kontos)',
  'planung-neustart--*': 'Lauf-Protokoll „Neu anfangen“ je Haushalt (archivierte Ziele/Meilensteine des Haushalts, kein Bestand eines Kontos)',
  'brevo-gewonnen--*': 'Karten gewonnener Brevo-Deals je Haushalt (Firma, Ansprechpartner Dritter) — Art. 15/17 der Kontakte über person-weitere, kein Bestand eines Kontos',
  'aenderungsprotokoll--*': 'Protokoll je Haushalt und Monat — im Export die eigenen Einträge, beim Löschen Kennung „[gelöscht]“',
  'leseprotokoll--*': 'Protokoll je Haushalt und Monat — im Export die eigenen Einträge, beim Löschen Kennung „[gelöscht]“',
  'ki-protokoll--*': 'KI-Protokoll je Tag (Altbestand je Monat) — im Export die eigenen Einträge, beim Löschen Kennung „[gelöscht]“',
  'lauf-spur--privat--*': 'Lauf-Spur des Privat-Bereichs je Monat (10.10., nur Metadaten) — im Export die eigenen Abschnitte, beim Löschen Kennung „[gelöscht]“',
  'lauf-spur--business--*': 'Lauf-Spur des Business-Bereichs je Monat (10.10., nur Metadaten) — im Export die eigenen Abschnitte, beim Löschen Kennung „[gelöscht]“',
  'zoe-entscheidungen--*': 'Entscheidungen je Haushalt und Monat (Rechenschaft)',
  'zoe-stapel--*--business': 'Freigabe-Stapel je Haushalt, Fach Business (18.12.) — im Export die eigenen Vorschläge, beim Löschen fallen sie weg, „wer entschieden hat“ wird „[gelöscht]“',
  'zoe-stapel--*--privat': 'Freigabe-Stapel je Haushalt, Fach Privat (18.12.) — im Export die eigenen Vorschläge, beim Löschen fallen sie weg, „wer entschieden hat“ wird „[gelöscht]“',
  'zoe-stapel--*--unklar': 'Freigabe-Stapel je Haushalt, Klärfach (18.12., Bereich noch nicht gewählt) — im Export die eigenen Vorschläge, beim Löschen fallen sie weg',
  'zoe-gedaechtnis--*--business': 'Manni-Gedächtnis je Haushalt, Fach business (18.12.)',
  'zoe-gedaechtnis--*--privat': 'Manni-Gedächtnis je Haushalt, Fach privat (18.12.)',
  'zoe-gedaechtnis--*--neutral': 'Manni-Gedächtnis je Haushalt, Fach neutral (18.12.)',
  'zoe-protokoll--*--business': 'Manni-Protokoll je Haushalt, Fach business (18.12.)',
  'zoe-protokoll--*--privat': 'Manni-Protokoll je Haushalt, Fach privat (18.12.)',
  'zoe-protokoll--*--unklar': 'Manni-Protokoll je Haushalt, Fach unklar (18.12.)',
  'ablaeufe--*--business': 'Geführte Abläufe je Haushalt, Bereich Business (18.12.) — im Export die eigenen Abläufe, beim Löschen fallen sie weg',
  'ablaeufe--*--privat': 'Geführte Abläufe je Haushalt, Bereich Privat (18.12.) — im Export die eigenen Abläufe, beim Löschen fallen sie weg',
  'zoe-auftraege--*--business': 'Warteschlange je Haushalt, Fach business (18.12.)',
  'zoe-auftraege--*--privat': 'Warteschlange je Haushalt, Fach privat (18.12.)',
  'zoe-auftraege--*--unklar': 'Warteschlange je Haushalt, Fach unklar (18.12.)',
  'zoe-empfang--*--business': 'Begrüßung der Stunde je Haushalt (Zwischenspeicher, kein Bestand eines Kontos), Fach business (18.12.)',
  'zoe-empfang--*--privat': 'Begrüßung der Stunde je Haushalt (Zwischenspeicher, kein Bestand eines Kontos), Fach privat (18.12.)',
  'zoe-empfang--*--beide': 'Begrüßung der Stunde je Haushalt (Zwischenspeicher, kein Bestand eines Kontos), Fach beide (18.12.)',
  'aufgaben-dateien--*': 'Dateien zu Aufgaben je Haushalt',
  'ki-medien--*': 'Von der KI erzeugte Medien je Haushalt (Marketing-Material des Haushalts; „nur ich“-Medien sieht nur die auslösende Person) — seit Paket 4c nur Auftragsbuch laufender Videos und Altbestand; fertige KI-Medien liegen in medien--*/medien-privat--*',
  'brain-bruecke--*': 'Einstellung je Haushalt',
  'brain-loops--*': 'Einstellung und Laufstand der Wissens-Loops je Haushalt',
  'buchung--*': 'Buchungsseiten und Buchungen Dritter',
  'kampagne-funde--*': 'Homepage-Funde je Haushalt (Betriebe aus öffentlichen Quellen — Dritte, keine Konto-Daten); am Fund steht höchstens der Speichername der Person, die ihn eingetragen bzw. entschieden hat, und die Kennung des Absender-Postfachs (wie in Protokollen); Funde laufen nach höchstens 60 Tagen ab',
  'kampagnen-post--*': 'Mail-Stapel und Druckliste der Kampagnen je Haushalt (Ziele sind Dritte) — am Eintrag steht nur der Speichername der freigebenden Person und die Kennung ihres Postfachs (wie in Protokollen); die Einträge laufen nach 12 Monaten ab',
  'followup-regeln--*': 'Follow-up-Regeln je Haushalt (Empfänger sind Kontakte — Dritte); an der Regel steht der Speichername der Person, die sie freigegeben hat — im Export ihre Regeln (Kennung, Zeit), beim Löschen des Kontos fallen ihre Regeln ganz weg (ohne sie sendet nichts mehr)',
  'angebot-formular--*': 'Formular „Angebot anfordern“ je Haushalt (Eingänge nur mit Kennungen, Links externer Vertriebler, Einstellungen) — im Export die eigenen Stempel, beim Löschen wird der Speichername „[gelöscht]“, das eigene Absender-Postfach fällt weg',
  'vertrag-vorlagen--*': 'Vertragsvorlagen je Haushalt (Wortlaut der Instanz, kein Personenbezug außer „geprüft von“/„geändert von“ als Speichername) — beim Löschen bleiben die Vorlagen',
  'vertraege--*': 'Verträge je Haushalt (Geschäftsunterlagen, § 257 HGB) — Personenbezug der Vertragspartner über Art. 17 der Kartei; der Speichername bleibt als Bearbeiter in der Unterlage',
  'crm-dateien--*': 'Dateiablage der Kartei je Haushalt',
  'crm-import-laeufe--*': 'Import-Läufe der Kartei',
  'crm-sperrliste--*': 'Sperrliste (nur Fingerabdrücke)',
  'familie--*': 'Familie je Haushalt',
  'maki-spiele--*': 'Maki-Spiele je Haushalt (28.11.) — beim Konto-Löschen fallen Antworten/Häkchen der Person weg, „von“ wird „[gelöscht]“',
  'wochen-check--*': 'Wochen-Check je Haushalt (28.11.) — beim Konto-Löschen fallen die Einträge der Person weg',
  'paar-start--*': 'Start zu zweit je Haushalt (28.11.) — nur zwei Zeitpunkte, keine Person, kein Inhalt',
  'monats-check--*': 'Monats-Check-up je Haushalt (28.11.) — beim Konto-Löschen fallen die Antworten der Person weg',
  'paar-gespraeche--*': 'Gespräche zu zweit je Haushalt (29.11.) — im Export die eigenen Einträge, beim Konto-Löschen fallen Antworten, Phasen, Wochen-Einträge und Reflexionen der Person weg, gemeinsame Vorhaben bleiben ohne Namen',
  'paar-reden--*': 'Raum „Reden“ je Haushalt (30.11.) — im Export Regeln, Anfragen, Pausen, Runden und Vereinbarungen der Person; beim Konto-Löschen fallen Anfragen, Pausen und Runden weg, Regeln und Vereinbarungen bleiben ohne Namen',
  'paar-reden-abschrift--*': 'Raum „Reden“ › „Maki hört zu“ (30.11.) — Abschrift laufender Runden, höchstens 6 Stunden und nur bis zu Makis Vorschlägen; niemand liest sie in der App nach, darum nicht im Export; beim Konto-Löschen ganz entfernt',
  'paar-zukunft--*': 'Ziele & Zukunft je Haushalt (29.11.) — im Export eigene Karten und eigene Zeilen; beim Konto-Löschen fallen persönliche Ziele, Traum-Entwürfe und eigene Fotos weg, Gemeinsames bleibt ohne Namen',
  'familienrunde--*': 'Familienrunde je Haushalt (29.11.) — im Export die mitgeschriebenen Runden; beim Konto-Löschen bleiben die Runden, „mitgeschrieben von“ wird leer',
  'paar-chat--*': 'Chat zu zweit je Haushalt (28.11.) — im Export die eigenen Nachrichten, beim Konto-Löschen fallen die Nachrichten der Person weg',
  'sparziele--*': 'Sparziele je Haushalt (28.11.) — im Export die selbst angelegten Ziele, beim Konto-Löschen bleiben sie, „angelegtVon“ wird „[gelöscht]“',
  'finanzen-plan--*': 'Finanzplan je Haushalt (Aufbewahrungspflicht)',
  'gesellschaften--*': 'Gesellschafts-Register je Haushalt — im Export die selbst angelegten Fassungen (ohne Wortlaut), beim Löschen bleiben die Einträge, der Speichername (Fassung „von“, Absender „geändert von“) wird „[gelöscht]“',
  'recht-check--*': 'Head of Recht je Haushalt (10.10., nur Business-Gesellschaften) — Wochen-Check, Risikorunden, Marken, Datei-Kennungen; keine Einträge je Person, keine Personendaten',
  'unternehmen-schild--*': 'Unternehmen › Schild je Haushalt (10.10., nur Business-Gesellschaften) — keine Einträge je Person; beim Löschen wird „wer“ (Vermerk, Bewertung, Entwurf, verantwortlich) „[gelöscht]“',
  'unternehmen-verlauf--*': 'Gesundheits-Verlauf des Schilds je Haushalt (11.10.) — je Tag Ton und vier Prozentzahlen je Business-Gesellschaft; keine Personen, keine Titel',
  'inbox-uebergaben--*': 'Übergaben je Haushalt (Inbox teilen, 08.10.) — im Export die eigenen (gegeben/erhalten), beim Konto-Löschen fallen sie ganz weg',
  'inbox-geteilt--*': 'Gemeinsamer Zustand der Team-Postfächer je Haushalt — im Export „wer kümmert sich“ der Person; beim Löschen fällt das weg, ihre eigenen Team-Postfächer verlieren den Zustand',
  'haushalt-*--*': 'Haushaltsfinanzen je Haushalt',
  'haushalt-umzug--*': 'Umzugskopie der Haushaltsfinanzen',
  'kalender-umzug-sicherung--*': 'Umzugssicherung des Kalenders (30 Tage)',
  'kapazitaet--*': 'Kapazität je Haushalt — im Export die eigenen Werte, beim Löschen weg (Morgenlauf-Regel sofort angewendet)',
  'kapazitaet-plan--*': 'Wochenpläne je Haushalt — wie Kapazität',
  'kennung-alias--*': 'Weiterleitung alter Kontakt-Kennungen',
  'konten--*': 'Konten-Register je Haushalt (08.10.) — im Export die eigenen Konten (IBAN maskiert), beim Löschen bleiben die Konten des Haushalts, die Personen-Kennung wird „[gelöscht]“',
  'buchungs-regeln--*': 'Buchungs-Regeln je Haushalt (02.11.) — Arbeitsregeln der Buchhaltung ohne Personen-Feld (wer geändert hat, steht nur im Änderungsprotokoll)',
  'buchungs-regeln-privat--*': 'Private Buchungs-Regeln je Haushalt (02.11.) — wie buchungs-regeln--*, nur der Privat-Bereich',
  'kontoauszug-laeufe--*': 'Lauf-Protokoll der Kontoauszüge je Haushalt (09.10.) — im Export die selbst ausgelösten Läufe, beim Löschen bleiben die Läufe, der Speichername wird „[gelöscht]“',
  'meilenstein-raum--*': 'Austausch je Meilenstein (Arbeit des Haushalts)',
  'netzwerken-erfassungen--*': 'Journal der Erfassungen (technisch)',
  'planung-einheiten--*': 'Einheiten der Planung je Haushalt',
  'fokus-privat--*': 'Unser Fokus · Privat je Haushalt (Freitext der Mitglieder, ohne Personen-Feld) — wer ihn geändert hat, steht nur im Änderungsprotokoll',
  'social-verbindungen--*': 'Verbindungen der Social-Kanäle je Haushalt (27.10.: Anbieter, Zustand, Token verschlüsselt, „verbunden von“ als Speichername) — nie im Export (Zugangsdaten); beim Löschen fallen die Verbindungen weg, die die Person angelegt hat (ihr Token)',
  'social-lauf--*': 'Stand der automatischen Social-Läufe je Haushalt (Zeit, Zahlen, Grund; die auslösende Person nur als Speichername) — technisch, ohne Inhalte',
  'social-community--*': 'Kommentare und DMs von Instagram je Haushalt (28.10.) — Nachrichten Dritter an den Account; eigene Antworten tragen den Speichernamen: im Export die eigenen Antworten und Kommentar-Entwürfe (31.10., ohne Texte Dritter/Gegenüber), beim Löschen wird der Name „[gelöscht]“',
  'social-werkstatt--*': 'Aufträge der Reel-Werkstatt je Haushalt (28.10.) — Arbeitsstand des Haushalts (Medien-Kennungen, Transkripte, Einblendungen); die Ergebnisse sind Medien der Ablage (dort im Export)',
  'social--*': 'Social je Haushalt (26.10.: Kanäle, Serienformate, Folgen, Messungen — Dritte stehen hier nicht; „geändert von“/„freigegeben von“ und die Person einer Personenmarke als Speichername) — im Export die eigenen Stempel und Personenmarken, beim Löschen wird der Speichername „[gelöscht]“ bzw. die Marke von der Person gelöst',
  'markttraktion-planung--*': 'Vertriebsplanung je Haushalt (Leadkanäle, Umsatzziele, Challenges — Personen als Team-Kürzel, Dritte nur als Mandat-Kennung; „geändert von“/„abgehakt von“ als Speichername) — im Export die eigenen Stempel, beim Löschen wird der Speichername „[gelöscht]“',
  // Fulfillment (10.10.): Bestände je Haushalt — keine Einträge je Person; beim Konto-Löschen wird der Speichername „[gelöscht]“ (fulfillmentKontoLoeschen).
  'fulfillment--*': 'Fulfillment je Haushalt (Vorlagen, Bausteine, Rituale, Einstellungen — Geschäftswissen, Personen nur als Speichername)',
  'fulfillment-faelle--*': 'Fälle je Haushalt (je Mandat; Dritte nur als Kontakt-Kennung — Art. 15/17 über die Kartei) — wer geändert hat nur als Speichername',
  'fulfillment-kunde--*': 'Kunden-Links, Antworten und Puls je Haushalt (Daten Dritter, Art. 15/17 über die Kartei) — keine Einträge je Konto',
  'fulfillment-dossiers--*': 'Dossiers je Haushalt (je Mandat; Firmenangaben, Läufe) — wer geändert/gestartet hat nur als Speichername',
  'fulfillment-personen--*': 'Berufliche Personenkarten je Haushalt (Dritte, Art. 15/17 über die Kartei, eigene Löschfrist) — keine Einträge je Konto',
  // Prozesse (21.10., B1): Bestände je Haushalt — beim Konto-Löschen werden Speichername und Team-Kennung des Kontos „[gelöscht]“ (prozesseKontoLoeschen).
  'prozesse--*': 'Prozesse je Haushalt (Entwürfe, Versionen, Status — Geschäftswissen, Personen nur als Speichername bzw. Team-Kennung)',
  // Prozesse · Läufe (21.10., C1): je Haushalt, nur Kennungen und Status — beim Konto-Löschen wird der Speichername „[gelöscht]“ (laeufeKontoLoeschen).
  'prozess-laeufe--*': 'Läufe der Prozesse je Haushalt (nur Kennungen, Status, Zeitpunkte; Speichername der auslösenden Person) — keine Einträge je Konto, nicht im Export',
  'prozesse-landkarte--*': 'Landkarte der Prozesse angepasst je Haushalt (nur Abweichungen von der Vorgabe, Speichername wer zuletzt geändert hat) — keine Einträge je Konto',
  'prozesse-stellschrauben--*': 'Stellschrauben der festen Prozesse je Haushalt (nur Zahlen und Schalter, nur Abweichungen von der Vorgabe, Speichername wer zuletzt geändert hat) — keine Einträge je Konto',
  'einwand-antworten--*': 'Eigene Antwortvorschläge je Einwand-Art des Haushalts (Vertriebsunterlage) — keine Einträge je Konto, keine Personendaten',
  'kampagnen-vorlagen--*': 'Playbooks der Kampagnen je Haushalt (Abweichungen und eigene Kopien, Geschäftswissen) — keine Einträge je Konto, wer geändert hat steht nur im Änderungsprotokoll',
  'event-vorlagen--*': 'Vorlagen eigener Abende je Haushalt (Abweichungen und eigene Kopien) — keine Personendaten, keine Einträge je Konto',
  'prozess-vorlagen--*':'Eigene Vorlagen der Prozesse je Haushalt (Struktur und Texte, Personen nur als Rolle, Speichername wer gespeichert hat) — keine Einträge je Konto',
  'prozesse-webhook--*': 'Webhooks je Haushalt (Adresse, Fingerabdruck des Schlüssels, Eingänge Dritter — Art. 15/17 über die Kartei, Frist „ereignisse“) — keine Einträge je Konto',
  'produkt-treppe--*': 'Leistungstreppe je Haushalt (Stufen, Kundenreise, Roadmap, Positionierung, Fortschritt je Mandat-Kennung — wer geändert/erledigt/gesendet hat nur als Speichername) — im Export die eigenen Stempel, beim Löschen wird der Speichername „[gelöscht]“',
  'fokus-business--*': 'Unser Fokus · Business je Haushalt und Gesellschaft (Freitext der Mitglieder, ohne Personen-Feld)',
  'fokus-steuerung-privat--*': 'Prioritäten · Privat je Haushalt (Themen-Namen, Rang, Gewichte, ohne Personen-Feld) — wer sie geändert hat, steht nur im Änderungsprotokoll',
  'fokus-steuerung-business--*': 'Prioritäten · Business je Haushalt (Themen-Namen, Rang, Gewichte, ohne Personen-Feld)',
  'nordstern--*': 'Nordstern je Haushalt (gemeinsames Ziel, Freitext ohne Personen-Feld — kann Vornamen nennen, wird beim Konto-Löschen nicht automatisch getilgt, ändern unter Planung › Jahr) — wer ihn geändert hat, steht nur im Änderungsprotokoll',
  'team--*': 'Team je Haushalt — der Eintrag des Kontos fällt beim Löschen weg',
  'uebergabe-journal--*': 'Übergaben an Kunden (Kartei)',
  'team-vorschlaege--*': 'Vorschläge von Team-Konten je Haushalt (Eingabe „+ Person“ zu einer vorhandenen Person der Kartei) — Art. 15/17 der Kontakte über person-bestaende, kein Bestand eines Kontos',
  'zoe-chargen--*': 'Manni-Chargen je Haushalt (nur Kennungen)',
  'ereignisse--*': 'Ereignisse für die Agenten je Haushalt (09.10., E1) — nur Kennungen, rollend 30 Tage; nicht im Export (keine Inhalte der Person), beim Konto-Löschen fallen die Ereignisse NUR dieser Person weg (Mail, „An Manni gegeben“), aus Personen-Listen wird sie gestrichen',
  // Agenten-Bereich (08.10. spät, Paket 0 „Vertrag“): Bestände je HAUSHALT — Export/Löschen der eigenen Einträge baut das jeweilige Paket.
  'agenten-skills--*': 'Werkstatt der Heads je Haushalt (Skills, eigene Mitarbeiter, Gedächtnis) — im Export die selbst angelegten/freigegebenen, beim Löschen Speichername „[gelöscht]“ (Paket 3)',
  'agenten-wissen--*': 'Wissen der Business-Heads im Brain je Haushalt (09.10., nur Business, nur Pfade) — im Export die selbst gesetzten Einträge, beim Löschen bleibt das Wissen, der Speichername wird „[gelöscht]“',
  'agenten-einstellung--*': 'Einstellungen der Heads je Haushalt — im Export der eigene Abschnitt der Privat-Heads (mit eigenen Aufträgen, 09.10.), selbst geschriebene Aufträge an Heads des Haushalts und die eigenen Vermerke; beim Löschen fällt der Abschnitt weg, der Speichername wird „[gelöscht]“ (Paket 4b)',
  'medien--*': 'Business-Medien je Haushalt — im Export (`medien`, lib/medien/export.ts) die selbst aufgenommenen, abgebildeten und bewerteten als Metadaten samt eigener Einwilligungen, Dateien nur als Download-Weg; beim Löschen bleibt das Medium mit `von` „[gelöscht]“ (Paket 5)',
};

const PERSON = /^[a-z0-9-]{1,40}$/;

/** Die Namen der persönlichen Bestände einer Person (rein): `<basis>--<p>` und, wo der Code es so liest, `<basis>` (Erstkonto). */
export function personBestandNamen(speicher: string, vorhanden: readonly string[]): { name: string; export: boolean }[] {
  if (!PERSON.test(speicher)) return [];
  const da = new Set(vorhanden);
  const raus = new Map<string, boolean>();
  for (const b of PERSON_BESTAENDE) {
    if (b.jeEintrag) {
      const vorn = `${b.basis}--${speicher}--`;
      for (const n of vorhanden) if (n.startsWith(vorn) && b.jeEintrag.test(n.slice(vorn.length))) raus.set(n, b.export !== false);
      continue;
    }
    for (const n of b.nurMitSuffix ? [`${b.basis}--${speicher}`] : [`${b.basis}--${speicher}`, speicherFuer(b.basis, speicher)]) if (da.has(n)) raus.set(n, b.export !== false);
  }
  return Array.from(raus, ([name, ex]) => ({ name, export: ex })).sort((a, b) => a.name.localeCompare(b.name));
}

async function bestandsNamen(): Promise<string[]> {
  return (await fs.readdir(datenOrdner()).catch(() => [] as string[])).filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)).sort();
}

// KI-Protokoll seit E3 (09.10.) je Tag (`ki-protokoll--JJJJ-MM-TT`), Altbestand je Monat.
// Lauf-Spur seit 10.10. je Bereich und Monat (`lauf-spur--privat|business--JJJJ-MM`, nur Metadaten) — Export die eigenen, Löschen „[gelöscht]“.
const PROTOKOLL = /^(aenderungsprotokoll|leseprotokoll|lauf-spur)--[a-z0-9-]+--\d{4}-\d{2}$|^ki-protokoll--\d{4}-\d{2}(-\d{2})?$/;
const PERSON_FELDER = ['person', 'speicher', 'betroffen', 'von'] as const;

/** Nennt ein Protokoll-Eintrag die Person (in einem der Personen-Felder)? Rein. */
export const eintragDerPerson = (e: unknown, speicher: string): boolean => !!e && typeof e === 'object' && PERSON_FELDER.some(f => (e as Record<string, unknown>)[f] === speicher);
/** Personen-Felder mit der Kennung → „[gelöscht]“ (rechtmäßige Umschreibung, Art. 17). Rein; derselbe Wert, wenn nichts zu tun war. */
export function eintragTilgen<T>(e: T, speicher: string): T {
  if (!eintragDerPerson(e, speicher)) return e;
  const o = { ...(e as Record<string, unknown>) };
  for (const f of PERSON_FELDER) if (o[f] === speicher) o[f] = GELOESCHT;
  return o as T;
}

type Obj = Record<string, unknown>;
const liste = (o: Obj | null | undefined, feld: string): unknown[] => (o && Array.isArray(o[feld]) ? (o[feld] as unknown[]) : []);

// ── Export (Art. 15 Abs. 3 / Art. 20) ─────────────────────────────────────────

export interface KontoExport {
  erstellt: string;
  konto: ReturnType<typeof oeffentlich> & { haushalt?: string };
  /** Bestände, die ganz der Person gehören (Name → Inhalt). */
  bestaende: Record<string, unknown>;
  /** Eigene Einträge aus geteilten Beständen. */
  eintraege: Record<string, unknown[]>;
  /** Eigene Einträge aus Protokollen (Anmeldungen, Änderungen, Lesezugriffe, KI-Aufrufe). */
  protokolle: Record<string, unknown[]>;
  /** Nicht in der Datei — mit Grund. */
  nichtEnthalten: { bestand: string; grund: string }[];
  /**
   * Medien unterwegs (09.10., Nachzug): eigene Fotos & Videos als Metadaten — Privat ganz, Business die eigenen bzw. abgebildeten, eigene
   * Einwilligungen; die Dateien nur als Liste mit Download-Weg (lib/medien/export.ts). Fehlt, wenn es keine gibt.
   */
  medien?: import('@/lib/medien/export').MedienKontoExport;
  /**
   * Privat-Vault (24.12.): die EIGENEN Notizen der Person aus `<MAKE_VAULT_PRIVAT_DIR>/<speicher>/` (lib/brain/privat-vault-server.ts) — „Gemeinsam/“ gehört
   * dem Haushalt und steht nicht darin. Fehlt ohne Privat-Vault bzw. ohne Notizen.
   */
  privatVault?: import('@/lib/brain/privat-vault-server').PrivatVaultExport;
}

/** Bestände, die der Export in EIGENER Form liefert (ohne Schlüssel je Medium, Objekt-Namen, Salze) — nie roh in `bestaende`. */
const EIGENE_FORM = ['medien-privat--'] as const;

/** Alles mit Bezug zur Person (Konto, eigene Bestände, eigene Einträge, Protokolle). Nie Hash, Salz, zweiter Faktor, Token. */
export async function kontoExport(speicher: string, jetzt = new Date()): Promise<KontoExport | null> {
  const { konten } = await ladeKonten();
  const k = konten.find(x => x.speicher === speicher);
  if (!k) return null;
  const namen = await bestandsNamen();
  const bestaende: Record<string, unknown> = {};
  const nichtEnthalten: KontoExport['nichtEnthalten'] = [];
  for (const b of personBestandNamen(speicher, namen)) {
    if (!b.export) { nichtEnthalten.push({ bestand: b.name, grund: PERSON_BESTAENDE.find(x => b.name.startsWith(x.basis))?.grund ?? 'Zugangsschlüssel' }); continue; }
    if (EIGENE_FORM.some(p => b.name.startsWith(p))) continue;
    bestaende[b.name] = await loadJson<unknown>(b.name);
  }
  // Medien (09.10., Nachzug Paket 5): Metadaten der eigenen Medien und Einwilligungen; die Dateien als Liste mit Download-Weg — nie im JSON.
  let medien: KontoExport['medien'];
  try { medien = (await (await import('@/lib/medien/export')).medienKontoExport(speicher)) ?? undefined; }
  catch (e) {
    console.error('[konto-export] Medien:', e instanceof Error ? e.message : e);
    nichtEnthalten.push({ bestand: 'medien', grund: 'Fotos & Videos ließen sich gerade nicht lesen — bitte den Export später erneut holen.' });
  }
  // Gesundheits-Unterlagen (09.10.): die Liste steht oben in `bestaende`; die Dateien selbst nicht in der Datei — einzeln herunterladen.
  if (bestaende[`gesundheit-unterlagen--${speicher}`]) nichtEnthalten.push({ bestand: 'gesundheit-unterlagen (Dateien)', grund: 'Die Dateien selbst stehen nicht in dieser Datei — einzeln herunterladen unter Gesundheit › Unterlagen (die Liste steht oben).' });
  const eintraege: Record<string, unknown[]> = {};
  const merke = (name: string, l: unknown[]) => { if (l.length) eintraege[name] = l; };
  const zv = await loadJson<Obj>('zoe-verlauf');
  merke('zoe-verlauf', liste(zv, 'gespraeche').filter(g => (g as Obj).person === speicher));
  const tg = await loadJson<Obj>('telegram');
  merke('telegram', liste(tg, 'kopplungen').filter(x => (x as Obj).person === speicher));
  const ge = await loadJson<Obj>('gesundheit-einwilligungen');
  merke('gesundheit-einwilligungen', liste(ge, 'ereignisse').filter(x => (x as Obj).person === speicher));
  const ki = await loadJson<{ personen?: Record<string, unknown> }>('ki-einstellungen');
  if (ki?.personen?.[speicher]) eintraege['ki-einstellungen'] = [ki.personen[speicher]];
  // WhatsApp (07.10.): selbst gesendete Nachrichten der Business-Nummer (Zeit, Art, Text, Zustellstand — ohne Nummer der Gegenseite).
  const wa = await loadJson<{ nachrichten?: Record<string, Obj> }>('whatsapp-spiegel').catch(() => null);
  merke('whatsapp-spiegel', Object.values(wa?.nachrichten ?? {}).filter(n => n.von === speicher).map(n => ({ am: n.am, art: n.art, text: n.text, status: n.status, ...(n.vorlage ? { vorlage: n.vorlage } : {}) })));
  // Inbox teilen (08.10.): eigene Übergaben (gegeben und erhalten, mit der Kopie) und Team-Gespräche, um die sich die Person kümmert.
  const th = await teamHaushalt().catch(() => null);
  if (th) {
    const ub = await loadJson<{ uebergaben?: Obj[] }>(uebergabenName(th)).catch(() => null);
    merke(uebergabenName(th), (ub?.uebergaben ?? []).filter(u => u.von === speicher || u.an === speicher));
    const tz = await loadJson<{ gespraeche?: Record<string, Obj> }>(geteiltName(th)).catch(() => null);
    merke(geteiltName(th), Object.entries(tz?.gespraeche ?? {}).filter(([, v]) => (v.kuemmert as Obj | undefined)?.person === speicher).map(([gespraech, v]) => ({ gespraech, kuemmert: v.kuemmert })));
  }
  // Agenten-Läufe je Person (08.10.): die von der Person ausgelösten Läufe (Ergebnisse) — Systemläufe ohne Person nicht.
  const al = await loadJson<Obj>('agent-log').catch(() => null);
  merke('agent-log', liste(al, 'entries').filter(e => (e as Obj).person === speicher));
  // Manni (Sicherheitsprüfung 09.10.): das Langzeit-Gedächtnis im Raum der Person, ihre Vorschläge im Freigabe-Stapel (auch die der Agenten:
  // Merksatz, Skill, Plan, KI-Bild …) und ihre Läufe in der Warteschlange — bisher weder im Export noch beim Löschen.
  // Gedächtnis, Protokoll, Aufträge (18.12.): Altbestand UND die Fächer je Haushalt/Bereich (lib/manni/ablagen.ts).
  for (const gn of namen.filter(n => GEDAECHTNIS_MUSTER.test(n))) {
    const zg = await loadJson<Obj>(gn).catch(() => null);
    merke(gn, liste(zg, 'fakten').filter(f => (f as Obj).raum === speicher && !(f as Obj).geloeschtAm));
  }
  for (const pn of namen.filter(n => PROTOKOLL_MUSTER.test(n))) {
    const zp = await loadJson<Obj>(pn).catch(() => null);
    merke(pn, liste(zp, 'eintraege').filter(e => (e as Obj).person === speicher));
  }
  // Stapel (18.12.): Altbestand `zoe-stapel` UND die Fächer je Haushalt/Bereich (`zoe-stapel--<haushalt>--business|privat|unklar`).
  for (const sn of namen.filter(n => STAPEL_MUSTER.test(n))) {
    const zs = await loadJson<Obj>(sn).catch(() => null);
    merke(sn, liste(zs, 'vorschlaege').filter(v => (v as Obj).person === speicher));
  }
  for (const an of namen.filter(n => AUFTRAEGE_MUSTER.test(n))) {
    const za = await loadJson<Obj>(an).catch(() => null);
    merke(an, liste(za, 'auftraege').filter(a => (a as Obj).person === speicher).map(a => { const { pachtToken: _t, pachtBis: _b, ...r } = a as Obj; return r; }));
  }
  // Geführte Abläufe (18.12., lib/ablauf): die eigenen Abläufe der Person, je Haushalt und Bereich.
  for (const ab of namen.filter(n => ABLAEUFE_MUSTER.test(n))) {
    const za = await loadJson<Obj>(ab).catch(() => null);
    merke(ab, liste(za, 'ablaeufe').filter(a => (a as Obj).person === speicher));
  }
  // Onboarding (08.10. spät): gemeinsame Häkchen, die die Person gesetzt hat (Schritt, Zeitpunkt).
  const ob = await loadJson<{ erledigt?: Record<string, { at?: string; von?: string }> }>('onboarding').catch(() => null);
  merke('onboarding', Object.entries(ob?.erledigt ?? {}).filter(([, h]) => h?.von === speicher).map(([schritt, h]) => ({ schritt, at: h.at })));
  const tasks = await loadJson<Obj>('tasks');
  merke('tasks', liste(tasks, 'tasks').filter(t => { const x = t as Obj; return x.assignee === speicher || x.angelegtVon === speicher || (Array.isArray(x.beteiligte) && x.beteiligte.includes(speicher)); }));
  if (k.haushalt) {
    // Konten-Register (08.10.): die Konten, die der Person gehören (IBAN maskiert).
    const eigeneKonten = await (await import('@/lib/finanzen/konten/server')).kontenDerPerson(k.haushalt, speicher).catch(() => []);
    if (eigeneKonten.length) eintraege[`konten--${k.haushalt}`] = eigeneKonten;
    // Agenten-Werkstatt des Haushalts (09.10., Paket 3): die selbst angelegten/freigegebenen Skills, Mitarbeiter und Merksätze.
    const werkstattName = `agenten-skills--${k.haushalt}`;
    const werkstatt = await loadJson<import('@/lib/agenten/typen').WerkstattBestand>(werkstattName).catch(() => null);
    if (werkstatt) merke(werkstattName, (await import('@/lib/agenten/skills-server')).werkstattEintraegeVon(werkstatt, speicher));

    // Kontoauszug einlesen (09.10.): die selbst ausgelösten Läufe (nur Kennungen und Zahlen).
    const eigeneLaeufe = await (await import('@/lib/finanzen/kontoauszug/server')).laeufeDerPerson(k.haushalt, speicher).catch(() => []);
    if (eigeneLaeufe.length) eintraege[`kontoauszug-laeufe--${k.haushalt}`] = eigeneLaeufe;

    // Agenten-Einstellungen (09.10., Paket 4b): der eigene Abschnitt der Privat-Heads, Zuständigkeiten und Not-Aus der Person.
    const einstName = `agenten-einstellung--${k.haushalt}`;
    const einst = await loadJson<import('@/lib/agenten/typen').AgentenEinstellung>(einstName).catch(() => null);
    if (einst) merke(einstName, (await import('@/lib/agenten/einstellung')).einstellungEintraegeVon(einst, speicher));
    // Wissen der Business-Heads (09.10.): selbst gesetzte Einträge (Pfade, Zeit) — Business-Bestand, getrennt von den Einstellungen.
    const wissenName = `agenten-wissen--${k.haushalt}`;
    const wissenRoh = await loadJson<import('@/lib/agenten/typen').WissenBestand>(wissenName).catch(() => null);
    if (wissenRoh) { const ws = await import('@/lib/agenten/wissen-server'); merke(wissenName, ws.wissenEintraegeVon(ws.wissenBestandLesen(wissenRoh), speicher)); }
    // Leistungstreppe, Vertriebsplanung, Gesellschafts-Register (Prüf-Fund 11.10.): die eigenen Stempel (Art, Kennung, Zeit).
    const treppeRoh = await loadJson<unknown>(`produkt-treppe--${k.haushalt}`).catch(() => null);
    if (treppeRoh) { const td = await import('@/lib/crm/treppe-daten'); merke(`produkt-treppe--${k.haushalt}`, td.treppeEintraegeVon(td.treppeAus(treppeRoh, jetzt.getUTCFullYear()), speicher)); }
    const planRoh = await loadJson<unknown>(`markttraktion-planung--${k.haushalt}`).catch(() => null);
    if (planRoh) { const pd = await import('@/lib/crm/planung-daten'); merke(`markttraktion-planung--${k.haushalt}`, pd.planungEintraegeVon(pd.planungAus(planRoh), speicher)); }
    // Social (26.10.): die eigenen Stempel (geändert, freigegeben) — nur Kennung, Art, Zeit.
    const socialRoh = await loadJson<unknown>(`social--${k.haushalt}`).catch(() => null);
    if (socialRoh) { const sd = await import('@/lib/social/daten'); merke(`social--${k.haushalt}`, sd.socialEintraegeVon(sd.socialAus(socialRoh), speicher)); }
    // Social-Community (31.10., Nachtprüfung): die eigenen Antworten (Kommentare/DMs) und Kommentar-Entwürfe — nie Texte Dritter, nie das Gegenüber.
    const comRoh = await loadJson<import('@/lib/social/community').CommunityDatei>(`social-community--${k.haushalt}`).catch(() => null);
    if (comRoh) merke(`social-community--${k.haushalt}`, (await import('@/lib/social/community')).communityEintraegeVon({ eintraege: comRoh.eintraege ?? {}, faeden: comRoh.faeden ?? {}, fremd: comRoh.fremd ?? [] }, speicher));
    // Formular „Angebot anfordern“ (25.10.): die eigenen Stempel (Anfrage, Link, Einstellungen) — nur Kennung, Art, Zeit.
    const formRoh = await loadJson<import('@/lib/crm/formulare').FormularBestand>(`angebot-formular--${k.haushalt}`).catch(() => null);
    if (formRoh) merke(`angebot-formular--${k.haushalt}`, (await import('@/lib/crm/formulare')).formularEintraegeVon({ ...(await import('@/lib/crm/formulare')).leererFormularBestand(), ...formRoh }, speicher));
    // Follow-up-Regeln (19.12.): die eigenen Regeln (Kennung, Zeit) — nie Empfänger oder Mailtext.
    const fuRegelRoh = await loadJson<import('@/lib/crm/followup-regel').RegelBestand>(`followup-regeln--${k.haushalt}`).catch(() => null);
    if (fuRegelRoh && Array.isArray(fuRegelRoh.regeln)) merke(`followup-regeln--${k.haushalt}`, (await import('@/lib/crm/followup-regel')).regelEintraegeVon(fuRegelRoh, speicher));
    const regRoh = await loadJson<import('@/lib/gesellschaften/modell').RegisterDatei>(`gesellschaften--${k.haushalt}`).catch(() => null);
    if (regRoh) merke(`gesellschaften--${k.haushalt}`, (await import('@/lib/gesellschaften/modell')).registerEintraegeVon(regRoh, speicher));
    // Maki-Spiele (28.11.): eigene Antworten/Tipps und erledigte Mutproben.
    const spRoh = await loadJson<unknown>(`maki-spiele--${k.haushalt}`).catch(() => null);
    if (spRoh) { const sp = await import('@/lib/familie/spiele'); const v = sp.spieleVonPerson(sp.spieleSaeubern(spRoh), speicher); merke(`maki-spiele--${k.haushalt}`, [...v.kennen, ...v.mutproben]); }
    // Wochen-Check (28.11.): eigene Einträge.
    const wcRoh = await loadJson<unknown>(`wochen-check--${k.haushalt}`).catch(() => null);
    if (wcRoh) { const wc = await import('@/lib/familie/wochen-check'); merke(`wochen-check--${k.haushalt}`, wc.checkVonPerson(wc.checkSaeubern(wcRoh), speicher)); }
    // Monats-Check-up (28.11.): eigene Antworten.
    const mcRoh = await loadJson<unknown>(`monats-check--${k.haushalt}`).catch(() => null);
    if (mcRoh) { const mc = await import('@/lib/familie/monats-check'); merke(`monats-check--${k.haushalt}`, mc.monatsCheckVonPerson(mc.monatsCheckSaeubern(mcRoh), speicher)); }
    // Gespräche zu zweit (29.11.): eigene Antworten, Tageswahlen, Phasen, Wochen-Einträge, Reflexionen.
    const pgRoh = await loadJson<unknown>(`paar-gespraeche--${k.haushalt}`).catch(() => null);
    if (pgRoh) { const pg = await import('@/lib/familie/gespraeche'); const v = pg.gespraecheVonPerson(pg.gespraecheSaeubern(pgRoh), speicher); if (v.length) merke(`paar-gespraeche--${k.haushalt}`, v); }
    // Raum „Reden“ (30.11.): Regeln, Anfragen, Pausen, Runden, Vereinbarungen, an denen die Person beteiligt war.
    const prRoh = await loadJson<unknown>(`paar-reden--${k.haushalt}`).catch(() => null);
    if (prRoh) { const pr = await import('@/lib/familie/reden'); const v = pr.redenVonPerson(pr.redenSaeubern(prRoh), speicher); if (v.length) merke(`paar-reden--${k.haushalt}`, v); }
    // Ziele & Zukunft (29.11., Etappe C): eigene Karten, eigene Zeilen, Zeitleiste, mitgeschriebene Briefe (versiegelt: ohne Text bis zum Datum).
    const zkRoh = await loadJson<unknown>(`paar-zukunft--${k.haushalt}`).catch(() => null);
    if (zkRoh) {
      const zk = await import('@/lib/familie/zukunft');
      const z = zk.zukunftSaeubern(zkRoh);
      const heute = (await import('@/lib/zeit')).localDay(jetzt);
      merke(`paar-zukunft--${k.haushalt}`, zk.zukunftVonPerson(z, speicher, heute));
      const fotos = zk.bilderVonPerson(z, speicher);
      if (fotos.length) nichtEnthalten.push({ bestand: 'traumkarten-bilder (Fotos)', grund: `${fotos.length === 1 ? 'Dein Foto steht' : `Deine ${fotos.length} Fotos stehen`} nicht in dieser Datei — jedes lädst du an seiner Traumkarte (Wir › Ziele & Zukunft › Träume); die Namen stehen oben bei der Karte.` });
      if (z.briefe.some(b => b.von.includes(speicher) && !zk.briefOffen(b, heute))) nichtEnthalten.push({ bestand: 'paar-zukunft (versiegelter Brief)', grund: 'Ihr habt den Brief an euch gemeinsam versiegelt — sein Text steht ab dem Öffnungsdatum in diesem Export. Für eine frühere Auskunft wendet euch an die Inhaberin bzw. den Inhaber der Instanz.' });
    }
    // Familienrunde (29.11.): selbst mitgeschriebene Runden.
    const frRoh = await loadJson<unknown>(`familienrunde--${k.haushalt}`).catch(() => null);
    if (frRoh) { const fr = await import('@/lib/familie/familienrunde'); merke(`familienrunde--${k.haushalt}`, fr.rundenVonPerson(fr.rundenSaeubern(frRoh), speicher)); }
    // Sparziele (28.11.): selbst angelegte Ziele.
    const szRoh = await loadJson<unknown>(`sparziele--${k.haushalt}`).catch(() => null);
    if (szRoh) { const sz = await import('@/lib/finanzen/sparziele'); const v = sz.sparzieleVonPerson(sz.sparzieleSaeubern(szRoh), speicher); if (v.length) merke(`sparziele--${k.haushalt}`, v); }
    // Chat zu zweit (28.11.): eigene Nachrichten.
    { const cs = await import('@/lib/familie/chat-server'); const eigene = await cs.chatVonPerson(k.haushalt, speicher).catch(() => []); if (eigene.length) merke(cs.chatKopfName(k.haushalt), eigene); }
    // Familie & Partnerschaft (29.11., Go-live privat): eigene Einträge, eigenes Profil, eigene Reflexionen, eigene Träume/Ziele, eigene
    // Stress-Checks (lib/familie/ohne-person.ts `familieVonPerson`) — nie fremde Einträge.
    const famRoh = await loadJson<import('@/lib/familie/typen').Familie>(familieName(k.haushalt)).catch(() => null);
    if (famRoh) merke(familieName(k.haushalt), (await import('@/lib/familie/ohne-person')).familieVonPerson(famRoh, speicher));
    const kapa = await loadJson<Obj>(`kapazitaet--${k.haushalt}`).catch(() => null);
    const kid = `${KONTO_PRAEFIX}${speicher}`;
    if (kapa && JSON.stringify(kapa).includes(`"${kid}"`)) eintraege[`kapazitaet--${k.haushalt}`] = [{ hinweis: 'Ihre Kapazitätswerte stehen vollständig in der Kapazitäts-Auskunft (Planung › Kapazität).', person: kid }];
  }
  // Ernährung (29.11., Go-live privat): das eigene Konto-Profil (Art.-9-nah) aus dem Haushalts-Bestand `ernaehrung` — Gäste-Profile nie.
  {
    const er = await loadJson<import('@/lib/ernaehrung/modell').ErnaehrungFile>('ernaehrung').catch(() => null);
    if (er && Array.isArray(er.profile)) merke('ernaehrung', (await import('@/lib/ernaehrung/modell')).ernaehrungVonPerson(er, speicher));
  }
  const protokolle: Record<string, unknown[]> = {};
  const anm = await loadJson<Obj>('anmeldungen');
  const eigeneAnm = liste(anm, 'eintraege').filter(e => (e as Obj).speicher === speicher).map(e => { const { h: _h, ...r } = e as Obj; return r; });
  if (eigeneAnm.length) protokolle.anmeldungen = eigeneAnm;
  for (const n of namen.filter(x => PROTOKOLL.test(x))) {
    const d = await loadJson<Obj>(n).catch(() => null);
    const l = liste(d, 'eintraege').filter(e => eintragDerPerson(e, speicher)).map(e => { const { h: _h, ...r } = e as Obj; return r; });
    if (l.length) protokolle[n] = l;
  }
  // Privat-Vault (24.12.): eigene Notizen der Person — „Gemeinsam/“ nicht (gehört dem Haushalt).
  let privatVault: KontoExport['privatVault'];
  try { privatVault = (await (await import('@/lib/brain/privat-vault-server')).privatVaultExport(speicher)) ?? undefined; }
  catch (e) {
    console.error('[konto-export] Privat-Vault:', e instanceof Error ? e.message : e);
    nichtEnthalten.push({ bestand: 'privat-vault', grund: 'Die privaten Notizen ließen sich gerade nicht lesen — bitte den Export später erneut holen.' });
  }
  if (privatVault) nichtEnthalten.push({ bestand: 'privat-vault (Gemeinsam)', grund: 'Notizen im Ordner „Gemeinsam“ gehören dem ganzen Haushalt und stehen nicht in dieser Datei.' });
  return { erstellt: jetzt.toISOString(), konto: { ...oeffentlich(k), ...(k.haushalt ? { haushalt: k.haushalt } : {}) }, bestaende, eintraege, protokolle, nichtEnthalten, ...(medien ? { medien } : {}), ...(privatVault ? { privatVault } : {}) };
}

// ── Löschen (Art. 17) ──────────────────────────────────────────────────────────

export interface KontoLoeschBericht {
  bestaende: string[];
  eintraege: Record<string, number>;
  protokolle: Record<string, number>;
  /** Aufgaben, die der Person noch als verantwortlich zugewiesen sind (bleiben als Arbeit des Haushalts — neu zuweisen). */
  aufgabenZugewiesen: number;
  google: 'widerrufen' | 'entfernt' | 'keine';
  /** WHOOP (08.10.): Zugang bei WHOOP widerrufen bzw. nur entfernt. */
  whoop?: 'widerrufen' | 'entfernt' | 'keine';
  grabstein: boolean;
}

/** Kennung des Konto-Grabsteins (nur HMAC/SHA der zufälligen Konto-Kennung — nie Name/Adresse; trifft nie einen Kontakt). */
export const kontoGrabsteinKennung = (kontoId: string, v = kennungsVersion()) => grabsteinKennung(`konto:${kontoId}`, v);

/**
 * Darf diese Person ihr Konto löschen? Rein. Der Haupt-Inhaber nur, wenn er allein ist. Ein weiterer Inhaber (09.10., R9) gibt zuerst
 * die Inhaber-Rolle ab (Konto › Inhaber) — so laufen Protokoll und Glocke an alle Inhaber, dann löscht er als Mitglied.
 */
export function loeschenErlaubt(k: Pick<Konto, 'speicher' | 'rolle'>, alle: readonly Pick<Konto, 'speicher' | 'rolle'>[], einstellungen?: Pick<ZugangEinstellungen, 'hauptInhaber'>): { ok: true } | { ok: false; fehler: string } {
  if (k.rolle !== 'inhaber' || !alle.some(x => x.speicher !== k.speicher)) return { ok: true };
  if (istHauptInhaber({ konten: alle, einstellungen }, k.speicher)) return { ok: false, fehler: 'Als Inhaber können Sie Ihr Konto erst löschen, wenn es keine anderen Konten mehr gibt — entfernen Sie zuerst die anderen Konten bzw. lassen Sie sie ihr Konto selbst löschen. Für das Ende der ganzen Instanz gibt es den Instanz-Export und das Löschskript (Einstellungen › Datenschutz).' };
  return { ok: false, fehler: 'Geben Sie zuerst die Inhaber-Rolle ab (Konto › Inhaber) — danach können Sie Ihr Konto löschen.' };
}

/**
 * Das Konto einer Person löschen — über alle Bestände laut Register. Idempotent (ein zweiter Lauf findet nichts mehr). Wirft bei
 * Schreibfehlern der Konten (dann bleibt das Konto); Fehler in einzelnen anderen Beständen landen im Log, der Rest läuft weiter.
 * `grabstein: false` nur beim erneuten Anwenden nach einem Zurückspielen.
 */
export async function kontoLoeschen(speicher: string, opt: { grabstein?: boolean; jetzt?: Date } = {}): Promise<KontoLoeschBericht | null> {
  const jetzt = opt.jetzt ?? new Date();
  const konto = (await ladeKonten()).konten.find(k => k.speicher === speicher);
  if (!konto) return null;
  const bericht: KontoLoeschBericht = { bestaende: [], eintraege: {}, protokolle: {}, aufgabenZugewiesen: 0, google: 'keine', grabstein: false };
  const zaehl = (r: Record<string, number>, n: string, x: number) => { if (x) r[n] = (r[n] ?? 0) + x; };

  // 1. Grabstein zuerst — fällt danach etwas aus, holt ein Restore das Konto trotzdem nicht zurück.
  if (opt.grabstein !== false) {
    const g: Grabstein = { k: kontoGrabsteinKennung(konto.id) ?? '', m: [], v: kennungsVersion(), am: jetzt.toISOString().slice(0, 10) };
    await grabsteinSetzen(g);
    bericht.grabstein = true;
  }
  // 2. Google: Token widerrufen (solange die Verbindung noch da ist) — ein Fehler verhindert das Löschen nie.
  try {
    const { googleTrennen } = await import('@/lib/google/verbindung');
    const r = await googleTrennen(speicher);
    if (r.war) bericht.google = r.widerrufen ? 'widerrufen' : 'entfernt';
  } catch (e) { console.error('[konto-loeschen] Google:', e instanceof Error ? e.message : e); }
  // 2a. Weitere Google-Konten (30.10.): jedes Token bei Google widerrufen, Zugang + Spiegel weg — ein Fehler verhindert das Löschen nie.
  try {
    const { zusatzAlleTrennen } = await import('@/lib/google/zusatz');
    const { zusatzSpiegelEntfernen } = await import('@/lib/kalender/google/zusatz');
    await zusatzAlleTrennen(speicher);
    await zusatzSpiegelEntfernen(speicher);
  } catch (e) { console.error('[konto-loeschen] weitere Google-Konten:', e instanceof Error ? e.message : e); }
  // 2b. WHOOP (08.10.): Zugang widerrufen, Verbindung + Spiegel weg — ein Fehler verhindert das Löschen nie.
  try {
    const { whoopTrennen } = await import('@/lib/whoop/verbindung');
    const r = await whoopTrennen(speicher);
    bericht.whoop = r.war ? (r.widerrufen ? 'widerrufen' : 'entfernt') : 'keine';
  } catch (e) { console.error('[konto-loeschen] WHOOP:', e instanceof Error ? e.message : e); }

  // 2c. Manni auf WhatsApp (08.10.): Sprachnachrichten-Dateien weg, bevor der Kanal-Bestand (Schritt 4) entfernt wird.
  try {
    const { sprachnachrichtenEntfernen } = await import('@/lib/manni-whatsapp/medien');
    await sprachnachrichtenEntfernen(speicher);
  } catch (e) { console.error('[konto-loeschen] Manni-WhatsApp:', e instanceof Error ? e.message : e); }

  // 2d. Medien unterwegs (09.10., Paket 5): private Medien samt Dateien im Medienspeicher, offene Uploads; im Business bleiben die Medien,
  //     die Stempel der Person werden „[gelöscht]“ — vor Schritt 4, der den Bestand `medien-privat--<person>` entfernt.
  try {
    const { medienKontoEntfernen } = await import('@/lib/medien/datenschutz');
    const r = await medienKontoEntfernen(speicher);
    if (r.objekte) zaehl(bericht.eintraege, 'medien-dateien', r.objekte);
    if (r.sitzungen) zaehl(bericht.eintraege, 'medien-uploads', r.sitzungen);
    if (r.business) zaehl(bericht.eintraege, 'medien--*', r.business);
  } catch (e) { console.error('[konto-loeschen] Medien:', e instanceof Error ? e.message : e); }

  // 2e. Gesundheits-Unterlagen (09.10.): die Dateien weg, bevor der Bestand `gesundheit-unterlagen--<person>` (Schritt 4) entfernt wird.
  try {
    const n = await (await import('@/lib/gesundheit/unterlagen-server')).unterlagenKontoEntfernen(speicher);
    if (n) zaehl(bericht.eintraege, 'gesundheit-unterlagen-dateien', n);
  } catch (e) { console.error('[konto-loeschen] Gesundheits-Unterlagen:', e instanceof Error ? e.message : e); }

  // 2f. Privat-Vault (24.12.): der EIGENE Ordner `<MAKE_VAULT_PRIVAT_DIR>/<speicher>/` weg — „Gemeinsam/“ bleibt. Ein Fehler verhindert das Löschen nie.
  try {
    if ((await (await import('@/lib/brain/privat-vault-server')).privatVaultLoeschen(speicher)) === 'entfernt') zaehl(bericht.eintraege, 'privat-vault', 1);
  } catch (e) { console.error('[konto-loeschen] Privat-Vault:', e instanceof Error ? e.message : e); }

  // 3. Das Konto selbst: raus aus den Konten, eigene Einladungen weg, aus „teilt Gesundheit / eigene Ziele mit“ der anderen (08.10.).
  await aendereKonten(s => ({
    ...s,
    konten: s.konten.filter(k => k.speicher !== speicher).map(k => (k.teilt?.gesundheit?.includes(speicher) || k.teilt?.ziele?.includes(speicher)
      ? { ...k, teilt: { ...k.teilt, gesundheit: (k.teilt.gesundheit ?? []).filter(x => x !== speicher), ...(k.teilt.ziele ? { ziele: k.teilt.ziele.filter(x => x !== speicher) } : {}) } }
      : k)),
    einladungen: s.einladungen.filter(e => e.von !== speicher && e.speicher !== speicher),
  }));

  // 3a. Begrüßungs-Links (03.12.): seine Links und die, die er erzeugt hat, fallen weg.
  try {
    const n = await (await import('@/lib/zugang/begruessung-server')).begruessungenOhnePerson(speicher);
    if (n) zaehl(bericht.eintraege, 'begruessungen', n);
  } catch (e) { console.error('[konto-loeschen] Begrüßungs-Links:', e instanceof Error ? e.message : e); }

  // 4. Bestände je Person: ganz entfernen (mit Tagessicherungen).
  const namen = await bestandsNamen();
  // 4a. Inbox teilen (08.10.) — VOR dem Register der Person (wir brauchen die Kennungen ihrer Team-Postfächer): Übergaben, die sie gegeben
  // oder bekommen hat, fallen ganz weg (die Kopie gehört zu ihrem Postfach bzw. war nur für sie); „wer kümmert sich“ = sie fällt weg,
  // der gemeinsame Zustand ihrer Team-Postfächer auch (es gibt sie danach nicht mehr).
  try {
    const h = await teamHaushalt();
    const ub = uebergabenName(h);
    if (namen.includes(ub)) {
      // Über die EINE Schreibstelle (Prüf-Fund 11.10.): mitgegebene Anhang-Dateien (`inbox-uebergaben/ua-….bin`) fallen mit weg.
      const { aendereUebergaben } = await import('@/lib/inbox/uebergaben-speicher');
      const n = await aendereUebergaben(l => { const r = l.filter(u => u.von !== speicher && u.an !== speicher); return { liste: r, wert: l.length - r.length }; }, jetzt);
      zaehl(bericht.eintraege, ub, n);
    }
    const teamPf = (await ladePostfaecher(speicher)).filter(p => p.geteilt).map(p => p.id);
    zaehl(bericht.eintraege, geteiltName(h), await teamOhnePerson(speicher, teamPf));
  } catch (e) { console.error('[konto-loeschen] Inbox teilen:', e instanceof Error ? e.message : e); }
  for (const b of personBestandNamen(speicher, namen)) {
    try { if (await bestandEntfernen(b.name, { tageskopien: true })) bericht.bestaende.push(b.name); }
    catch (e) { console.error(`[konto-loeschen] ${b.name}:`, e instanceof Error ? e.message : e); }
  }
  // 4b. E3 (09.10.): die Archivkopie der Threads vor der Teilung (Altbestand, sonst bis zur Frist „archiv-umzug“ im Archiv).
  try {
    const n = await (await import('@/lib/agenten/faeden-ablage')).teilungsKopienEntfernen(speicher);
    if (n) zaehl(bericht.eintraege, 'archiv/agenten-vor-teilung', n);
  } catch (e) { console.error('[konto-loeschen] Archivkopie der Threads:', e instanceof Error ? e.message : e); }

  // 5. Geteilte Bestände: eigene Einträge raus.
  const sicher = async (name: string, f: () => Promise<number>) => { try { zaehl(bericht.eintraege, name, await f()); } catch (e) { console.error(`[konto-loeschen] ${name}:`, e instanceof Error ? e.message : e); } };
  const nurWenn = async (name: string, f: () => Promise<number>) => { if (namen.includes(name)) await sicher(name, f); };
  await nurWenn('zoe-verlauf', async () => { let n = 0; await updateJson<Obj>('zoe-verlauf', cur => { const l = liste(cur, 'gespraeche'); const r = l.filter(g => (g as Obj).person !== speicher); n = l.length - r.length; return n ? { ...(cur ?? {}), gespraeche: r } : (cur as Obj); }); return n; });
  await nurWenn('telegram', async () => { let n = 0; await updateJson<Obj>('telegram', cur => {
    if (!cur) return cur as unknown as Obj;
    const l = liste(cur, 'kopplungen'); const r = l.filter(x => (x as Obj).person !== speicher);
    const codes = Object.fromEntries(Object.entries((cur.codes ?? {}) as Record<string, { person?: string }>).filter(([, v]) => v?.person !== speicher));
    n = l.length - r.length + Object.keys((cur.codes ?? {}) as object).length - Object.keys(codes).length;
    return n ? { ...cur, kopplungen: r, codes } : cur;
  }); return n; });
  await nurWenn('ki-einstellungen', async () => { let n = 0; await updateJson<{ personen?: Record<string, unknown> } & Obj>('ki-einstellungen', cur => {
    if (!cur?.personen?.[speicher]) return cur as Obj;
    const { [speicher]: _weg, ...rest } = cur.personen; n = 1;
    return { ...cur, personen: rest };
  }); return n; });
  // Brevo (13.11.): die Zuordnung „Brevo-Nutzer → Konto“ verliert dieses Konto (nur Kennungen).
  await nurWenn('brevo-einstellungen', async () => { let n = 0; await updateJson<Obj>('brevo-einstellungen', cur => {
    if (!cur) return cur as unknown as Obj;
    const r = einstellungenOhneKonto(einstellungenLesen(cur), speicher); n = r.n;
    return n ? (r.neu as unknown as Obj) : cur;
  }); return n; });
  // Einwilligungs-Nachweis (Art. 9): die Ereignisse bleiben als Nachweis (nur anhängend), die Kennung der Person wird „[gelöscht]“.
  await nurWenn('gesundheit-einwilligungen', async () => { let n = 0; await updateJson<Obj>('gesundheit-einwilligungen', cur => {
    const l = liste(cur, 'ereignisse'); const r = l.map(e => eintragTilgen(e, speicher)); n = r.filter((x, i) => x !== l[i]).length;
    return n ? { ...(cur ?? {}), ereignisse: r } : (cur as Obj);
  }); return n; });
  // Onboarding (08.10. spät): gemeinsame Häkchen bleiben (Stand des Haushalts), „wer abgehakt hat“ wird „[gelöscht]“.
  await nurWenn('onboarding', async () => { let n = 0; await updateJson<{ erledigt?: Record<string, { at: string; von: string }> }>('onboarding', cur => {
    if (!cur?.erledigt) return cur as { erledigt?: Record<string, { at: string; von: string }> };
    const erledigt = Object.fromEntries(Object.entries(cur.erledigt).map(([k, h]) => { if (h?.von === speicher) { n++; return [k, { ...h, von: GELOESCHT }]; } return [k, h]; }));
    return n ? { ...cur, erledigt } : cur;
  }); return n; });
  // Agenten-Läufe (08.10.): die Läufe der Person sind ihre Ergebnisse (sieht sonst niemand) — sie fallen ganz weg, kein Nachweis nötig.
  await nurWenn('agent-log', async () => { let n = 0; await updateJson<Obj>('agent-log', cur => { const l = liste(cur, 'entries'); const r = l.filter(e => (e as Obj).person !== speicher); n = l.length - r.length; return n ? { ...(cur ?? {}), entries: r } : (cur as Obj); }); return n; });
  // Manni (Sicherheitsprüfung 09.10.): Gedächtnis im Raum der Person, ihre Vorschläge im Stapel (offen und entschieden — die Rechenschaft steht in
  // zoe-entscheidungen--*), ihre Läufe in der Warteschlange und gemerkte Antworten (anfrageId) fallen weg. Vorher blieben sie stehen — und ein neues
  // Konto mit demselben Speichernamen (lib/zugang/konten.ts `speicherName` vergibt frei gewordene Namen neu) hätte sie im Manni-Prompt bzw. im Stapel gesehen.
  const ohneEintraege = (name: string, feld: string, gehoert: (x: Obj) => boolean) => nurWenn(name, async () => { let n = 0; await updateJson<Obj>(name, cur => { const l = liste(cur, feld); const r = l.filter(x => !gehoert(x as Obj)); n = l.length - r.length; return n ? { ...(cur ?? {}), [feld]: r } : (cur as Obj); }); return n; });
  for (const gn of namen.filter(n => GEDAECHTNIS_MUSTER.test(n))) await ohneEintraege(gn, 'fakten', f => f.raum === speicher);
  // Manni-Protokoll (18.12.): Nachweis, was Manni getan hat (Rücknahme, Frist 90 Tage) — bleibt, „wer“ wird „[gelöscht]“ (Altbestand und Fächer).
  for (const pn of namen.filter(n => PROTOKOLL_MUSTER.test(n))) {
    await nurWenn(pn, async () => { let n = 0; await updateJson<Obj>(pn, cur => {
      const r = liste(cur, 'eintraege').map(x => { const e = x as Obj; if (e.person !== speicher) return x; n++; return { ...e, person: GELOESCHT }; });
      return n ? { ...(cur ?? {}), eintraege: r } : (cur as Obj);
    }); return n; });
  }
  // Stapel (18.12.): Altbestand und jedes Fach je Haushalt/Bereich gleich behandelt.
  for (const sn of namen.filter(n => STAPEL_MUSTER.test(n))) {
    await ohneEintraege(sn, 'vorschlaege', v => v.person === speicher);
    // Vorschläge des Systems, die die Person entschieden bzw. deren Bereich sie gewählt hat (09.10. spät), bleiben (Arbeit des Haushalts) —
    // „wer“ wird „[gelöscht]“ (die Rechenschaft steht getilgt in zoe-entscheidungen--*).
    await nurWenn(sn, async () => { let n = 0; await updateJson<Obj>(sn, cur => {
      const l = liste(cur, 'vorschlaege');
      const r = l.map(x => { const v = x as Obj; if (v.entschiedenVon !== speicher && v.bereichVon !== speicher) return x; n++; return { ...v, ...(v.entschiedenVon === speicher ? { entschiedenVon: GELOESCHT } : {}), ...(v.bereichVon === speicher ? { bereichVon: GELOESCHT } : {}) }; });
      return n ? { ...(cur ?? {}), vorschlaege: r } : (cur as Obj);
    }); return n; });
  }
  for (const an of namen.filter(n => AUFTRAEGE_MUSTER.test(n))) await ohneEintraege(an, 'auftraege', a => a.person === speicher);
  // Geführte Abläufe (18.12., lib/ablauf): sah nur die Person — sie fallen ganz weg.
  for (const ab of namen.filter(n => ABLAEUFE_MUSTER.test(n))) await ohneEintraege(ab, 'ablaeufe', a => a.person === speicher);
  await nurWenn('anfragen-ergebnis', async () => (await import('@/lib/store/anfragen')).anfragenOhnePerson(speicher));
  // WhatsApp (07.10.): gesendete Nachrichten bleiben (Geschäftskorrespondenz der Instanz), „wer gesendet hat“ wird „[gelöscht]“.
  await nurWenn('whatsapp-spiegel', async () => { let n = 0; await updateJson<Obj>('whatsapp-spiegel', cur => {
    const alt = (cur?.nachrichten ?? {}) as Record<string, Obj>;
    const neu: Record<string, Obj> = {};
    for (const [id, m] of Object.entries(alt)) { const x = m.von === speicher ? { ...m, von: GELOESCHT } : m; if (x !== m) n++; neu[id] = x; }
    return n ? { ...(cur ?? {}), nachrichten: neu } : (cur as Obj);
  }); return n; });
  // Private Aufgaben der Person („nur ich“) gehen mit — sonst sähe sie niemand mehr. Alle anderen bleiben (Arbeit des Haushalts).
  await nurWenn('tasks', async () => { let weg: string[] = [], beteiligt: string[] = []; await updateJson<Obj>('tasks', cur => {
    const l = liste(cur, 'tasks') as Obj[];
    weg = l.filter(t => t.sichtbarkeit === 'nur-ich' && t.angelegtVon === speicher).map(t => String(t.id));
    bericht.aufgabenZugewiesen = l.filter(t => !weg.includes(String(t.id)) && t.assignee === speicher).length;
    // Als Beteiligte fällt die Person überall heraus (reiner Verweis); Zuständige/Anlegerin bleibt als Geschäftsunterlage stehen.
    const ohneBeteiligt = (t: Obj): Obj => (Array.isArray(t.beteiligte) && t.beteiligte.includes(speicher) ? { ...t, beteiligte: (t.beteiligte as string[]).filter(x => x !== speicher) } : t);
    const rest = l.filter(t => !weg.includes(String(t.id)));
    const neu = rest.map(ohneBeteiligt);
    beteiligt = neu.filter((t, i) => t !== rest[i]).map(t => String(t.id));
    return weg.length || beteiligt.length ? { ...(cur ?? {}), tasks: neu } : (cur as Obj);
  });
  if (weg.length || beteiligt.length) await protokolliere('tasks', [...weg.map(id => ({ op: 'geloescht' as const, id })), ...beteiligt.map(id => ({ op: 'geaendert' as const, id, felder: ['beteiligte'] }))], { art: 'system' });
  return weg.length + beteiligt.length; });
  // Ernährung (29.11., Go-live privat): nur das eigene Konto-Profil fällt weg (Bedarf, Unverträgliches, Ziel — Art.-9-nah); Einkauf, Plan,
  // Gerichte und Gäste-Profile bleiben als gemeinsames Leben des Haushalts (lib/ernaehrung/modell.ts `ernaehrungOhnePerson`).
  await nurWenn('ernaehrung', async () => {
    const { ernaehrungOhnePerson } = await import('@/lib/ernaehrung/modell');
    let n = 0;
    await updateJson<Obj>('ernaehrung', cur => {
      if (!cur || !Array.isArray(cur.profile)) return cur as unknown as Obj;
      const r = ernaehrungOhnePerson(cur as unknown as { profile: import('@/lib/ernaehrung/modell').Profil[] }, speicher);
      n = r.anzahl;
      return n ? ({ ...cur, profile: r.datei.profile } as Obj) : cur;
    });
    if (n) await protokolliere('ernaehrung', [{ liste: 'profile', op: 'geloescht', id: 'person' }], { art: 'system' });
    return n;
  });
  if (konto.haushalt) {
    const team = teamSpeicherName(konto.haushalt);
    await nurWenn(team, async () => { let n = 0; await updateJson<Obj>(team, cur => { const l = liste(cur, 'team'); const r = l.filter(e => (e as Obj).id !== `${KONTO_PRAEFIX}${speicher}`); n = l.length - r.length; return n ? { ...(cur ?? {}), team: r } : (cur as Obj); }); return n; });
    await sicher('kapazitaet', async () => { const { kapaEntfernteKontenAufraeumen } = await import('@/lib/kapazitaet/server'); return (await kapaEntfernteKontenAufraeumen(konto.haushalt!)).teile; });
    // Agenten-Werkstatt (09.10., Paket 3; Fragerunde 8): Business-Skills und eigene Mitarbeiter gehen an den Inhaber (Anleger vermerkt),
    // „freigegeben von“ und Merksätze der Person werden „[gelöscht]“. Die Werkstatt der Privat-Heads ist ein Bestand der Person (Schritt 4).
    await sicher(`agenten-skills--${konto.haushalt}`, async () => {
      const [{ werkstattKontoLoeschen }, { inhaberSpeicher }] = await Promise.all([import('@/lib/agenten/skills-server'), import('@/lib/zugang/haushalt-inhaber')]);
      return werkstattKontoLoeschen(konto.haushalt!, speicher, await inhaberSpeicher());
    });
    // Agenten-Einstellungen (09.10., Paket 4b): der eigene Abschnitt (Privat-Heads) fällt weg, Zuständigkeit entfällt, Speichername „[gelöscht]“.
    const einstName = `agenten-einstellung--${konto.haushalt}`;
    await nurWenn(einstName, async () => {
      const { einstellungOhnePerson } = await import('@/lib/agenten/einstellung');
      let n = 0;
      await updateJson<import('@/lib/agenten/typen').AgentenEinstellung>(einstName, cur => { if (!cur) return cur as unknown as import('@/lib/agenten/typen').AgentenEinstellung; const r = einstellungOhnePerson(cur, speicher); n = r.n; return n ? r.neu : cur; });
      if (n) await protokolliere(einstName, [{ liste: 'personen', op: 'geaendert', id: 'konto', felder: ['zustaendig', 'notAus', 'geaendertVon'] }], { art: 'system' });
      return n;
    });
    // Wissen der Business-Heads (09.10.): das Wissen bleibt, der Speichername wird „[gelöscht]“.
    const wissenName = `agenten-wissen--${konto.haushalt}`;
    await nurWenn(wissenName, async () => {
      const ws = await import('@/lib/agenten/wissen-server');
      let n = 0;
      await updateJson<import('@/lib/agenten/typen').WissenBestand>(wissenName, cur => { if (!cur) return cur as unknown as import('@/lib/agenten/typen').WissenBestand; const r = ws.wissenOhnePerson(ws.wissenBestandLesen(cur), speicher); n = r.n; return n ? r.neu : cur; });
      if (n) await protokolliere(wissenName, [{ liste: 'heads', op: 'geaendert', id: 'konto', felder: ['geaendertVon'] }], { art: 'system' });
      return n;
    });
    // Leistungstreppe, Vertriebsplanung, Gesellschafts-Register (Prüf-Fund 11.10.): Einträge bleiben, der Speichername in den Stempeln wird „[gelöscht]“.
    const treppeN = `produkt-treppe--${konto.haushalt}`;
    await nurWenn(treppeN, async () => {
      const { treppeAus, treppeOhnePerson } = await import('@/lib/crm/treppe-daten');
      let n = 0;
      await updateJson<Obj>(treppeN, cur => { if (!cur) return cur as unknown as Obj; const r = treppeOhnePerson(treppeAus(cur, jetzt.getUTCFullYear()), speicher); n = r.n; return n ? (r.neu as unknown as Obj) : cur; });
      if (n) await protokolliere(treppeN, [{ liste: 'stempel', op: 'geaendert', id: 'konto', felder: ['geaendertVon', 'von', 'gesendetVon'] }], { art: 'system' });
      return n;
    });
    const planN = `markttraktion-planung--${konto.haushalt}`;
    await nurWenn(planN, async () => {
      const { planungAus, planungOhnePerson } = await import('@/lib/crm/planung-daten');
      let n = 0;
      await updateJson<Obj>(planN, cur => { if (!cur) return cur as unknown as Obj; const r = planungOhnePerson(planungAus(cur), speicher); n = r.n; return n ? (r.neu as unknown as Obj) : cur; });
      if (n) await protokolliere(planN, [{ liste: 'stempel', op: 'geaendert', id: 'konto', felder: ['geaendertVon', 'von'] }], { art: 'system' });
      return n;
    });
    // Social (26.10.): Einträge bleiben, der Speichername („geändert von“, „freigegeben von“) wird „[gelöscht]“.
    const socialN = `social--${konto.haushalt}`;
    await nurWenn(socialN, async () => {
      const { socialAus, socialOhnePerson } = await import('@/lib/social/daten');
      let n = 0;
      await updateJson<Obj>(socialN, cur => { if (!cur) return cur as unknown as Obj; const r = socialOhnePerson(socialAus(cur), speicher); n = r.n; return n ? (r.neu as unknown as Obj) : cur; });
      if (n) await protokolliere(socialN, [{ liste: 'stempel', op: 'geaendert', id: 'konto', felder: ['geaendertVon', 'freigegebenVon'] }], { art: 'system' });
      return n;
    });
    // Social-Verbindungen (27.10.): die Verbindungen, die die Person angelegt hat, tragen IHREN Zugang (z. B. LinkedIn-Token) — sie fallen weg.
    const swN = `social-verbindungen--${konto.haushalt}`;
    await nurWenn(swN, async () => {
      let n = 0;
      await updateJson<Obj>(swN, cur => {
        if (!cur) return cur as unknown as Obj;
        const l = Array.isArray((cur as { eintraege?: unknown }).eintraege) ? (cur as { eintraege: { verbundenVon?: string }[] }).eintraege : [];
        const rest = l.filter(v => v.verbundenVon !== speicher);
        n = l.length - rest.length;
        return n ? ({ ...cur, eintraege: rest } as unknown as Obj) : cur;
      });
      if (n) await protokolliere(swN, [{ liste: 'verbindungen', op: 'geloescht', id: 'konto' }], { art: 'system' });
      return n;
    });
    // Formular „Angebot anfordern“ (25.10.): Einträge bleiben, der Speichername wird „[gelöscht]“; das eigene Absender-Postfach fällt weg.
    const formN = `angebot-formular--${konto.haushalt}`;
    await nurWenn(formN, async () => {
      const f = await import('@/lib/crm/formulare');
      let n = 0;
      await updateJson<Obj>(formN, cur => { if (!cur) return cur as unknown as Obj; const r = f.formularOhnePerson({ ...f.leererFormularBestand(), ...(cur as unknown as import('@/lib/crm/formulare').FormularBestand) }, speicher); n = r.n; return n ? (r.neu as unknown as Obj) : cur; });
      if (n) await protokolliere(formN, [{ liste: 'stempel', op: 'geaendert', id: 'konto', felder: ['von', 'angelegtVon', 'absender'] }], { art: 'system' });
      return n;
    });
    // Follow-up-Regeln (19.12.): die Regeln der Person fallen ganz weg (ihre Anweisungen samt Mailtext — ohne sie sendet nichts mehr).
    const frN = `followup-regeln--${konto.haushalt}`;
    await nurWenn(frN, async () => {
      const f = await import('@/lib/crm/followup-regel');
      let n = 0;
      await updateJson<Obj>(frN, cur => { if (!cur || !Array.isArray((cur as { regeln?: unknown }).regeln)) return cur as unknown as Obj; const r = f.regelnOhnePerson(cur as unknown as import('@/lib/crm/followup-regel').RegelBestand, speicher); n = r.n; return n ? (r.neu as unknown as Obj) : cur; });
      if (n) await protokolliere(frN, [{ liste: 'regeln', op: 'geloescht', id: 'konto' }], { art: 'system' });
      return n;
    });
    // Meeting-Protokolle (23.12., Meeting-Automatik): das Protokoll bleibt (Haushalt), „von“ der Person fällt weg — ohne „von“ wertet Manni es nie im Hintergrund aus.
    await nurWenn('meetings', async () => {
      let n = 0;
      await updateJson<Obj>('meetings', cur => {
        const ms = (cur as { meetings?: { von?: string }[] } | null)?.meetings;
        if (!Array.isArray(ms) || !ms.some(m => m?.von === speicher)) return cur as unknown as Obj;
        return { ...(cur as unknown as Obj), meetings: ms.map(m => { if (m?.von !== speicher) return m; n++; const { von: _v, ...rest } = m; return rest; }) } as unknown as Obj;
      });
      if (n) await protokolliere('meetings', [{ liste: 'meetings', op: 'geaendert', id: 'konto', felder: ['von'] }], { art: 'system' });
      return n;
    });
    // Social: Kommentare/DMs, Reel-Werkstatt, Stand der Läufe (30.10., Datenprüfung der Nacht — bis dahin blieb der Speichername dort stehen):
    // Einträge bleiben, „durch“/„von“/„geändert von“ der Person wird „[gelöscht]“.
    const comN = `social-community--${konto.haushalt}`;
    await nurWenn(comN, async () => {
      const { communityOhnePerson } = await import('@/lib/social/community');
      let n = 0;
      await updateJson<Obj>(comN, cur => { if (!cur) return cur as unknown as Obj; const r = communityOhnePerson(cur as unknown as import('@/lib/social/community').CommunityDatei, speicher); n = r.n; return n ? (r.neu as unknown as Obj) : cur; });
      if (n) await protokolliere(comN, [{ liste: 'stempel', op: 'geaendert', id: 'konto', felder: ['durch', 'von'] }], { art: 'system' });
      return n;
    });
    const swkN = `social-werkstatt--${konto.haushalt}`;
    await nurWenn(swkN, async () => {
      const { werkstattOhnePerson } = await import('@/lib/social/werkstatt/regeln');
      let n = 0;
      await updateJson<Obj>(swkN, cur => {
        if (!cur || !Array.isArray((cur as { auftraege?: unknown }).auftraege)) return cur as unknown as Obj;
        const r = werkstattOhnePerson((cur as { auftraege: { von: string; geaendertVon?: string }[] }).auftraege, speicher);
        n = r.n;
        return n ? ({ ...cur, auftraege: r.neu } as unknown as Obj) : cur;
      });
      if (n) await protokolliere(swkN, [{ liste: 'stempel', op: 'geaendert', id: 'konto', felder: ['von', 'geaendertVon'] }], { art: 'system' });
      return n;
    });
    const slN = `social-lauf--${konto.haushalt}`;
    await nurWenn(slN, async () => {
      let n = 0;
      await updateJson<Obj>(slN, cur => {
        if (!cur) return cur as unknown as Obj;
        const neu = Object.fromEntries(Object.entries(cur).map(([art, e]) => ((e as { von?: string })?.von === speicher ? (n++, [art, { ...(e as Obj), von: '[gelöscht]' }]) : [art, e])));
        return n ? (neu as Obj) : cur;
      });
      return n;
    });
    const regN = `gesellschaften--${konto.haushalt}`;
    await nurWenn(regN, async () => {
      const { registerOhnePerson } = await import('@/lib/gesellschaften/modell');
      let n = 0;
      await updateJson<Obj>(regN, cur => { if (!cur || !Array.isArray(cur.gesellschaften)) return cur as unknown as Obj; const r = registerOhnePerson(cur as unknown as import('@/lib/gesellschaften/modell').RegisterDatei, speicher); n = r.n; return n ? (r.neu as unknown as Obj) : cur; });
      if (n) await protokolliere(regN, [{ liste: 'fassungen', op: 'geaendert', id: 'konto', felder: ['von', 'geaendertVon'] }], { art: 'system' });
      return n;
    });
    // Buchhaltung (02.11.): Buchungen bleiben (Aufbewahrung), „geprüft von“ der Person wird „[gelöscht]“. Der Bestand liegt nicht je Haushalt.
    await nurWenn('buchungen', async () => {
      const { buchungenOhnePruefer } = await import('@/lib/finanzen/buchhaltung/pruefung');
      let n = 0;
      await updateJson<Obj>('buchungen', cur => { const l = liste(cur, 'buchungen'); const r = buchungenOhnePruefer(l, speicher); n = r.n; return n ? { ...(cur ?? {}), buchungen: r.neu } : (cur as Obj); });
      if (n) await protokolliere('buchungen', [{ liste: 'buchungen', op: 'geaendert', id: 'konto', felder: ['pruefung.geprueftVon'] }], { art: 'system' });
      return n;
    });
    // Unternehmen › Schild (10.10.): Einträge bleiben (Geschäftsunterlagen), „wer“ wird „[gelöscht]“.
    const schild = `unternehmen-schild--${konto.haushalt}`;
    await nurWenn(schild, async () => (await import('@/lib/gesellschaften/schild-server')).schildKontoLoeschen(konto.haushalt!, speicher));
    // Fulfillment (10.10.): alle fünf Bestände bleiben (Geschäftsunterlagen), der Speichername der Person wird „[gelöscht]“.
    await sicher(`fulfillment--${konto.haushalt}`, async () => (await import('@/lib/fulfillment/speicher')).fulfillmentKontoLoeschen(konto.haushalt!, speicher));
    // Prozesse (21.10., B1): Einträge bleiben (Geschäftsunterlagen), Speichername und Team-Kennung des Kontos werden „[gelöscht]“.
    await sicher(`prozesse--${konto.haushalt}`, async () => (await import('@/lib/prozesse/werkstatt-server')).prozesseKontoLoeschen(konto.haushalt!, speicher));
    await sicher(`prozess-laeufe--${konto.haushalt}`, async () => (await import('@/lib/prozesse/lauf-server')).laeufeKontoLoeschen(konto.haushalt!, speicher));
    await sicher(`prozesse-landkarte--${konto.haushalt}`, async () => (await import('@/lib/prozesse/landkarte-anpassung-server')).landkarteKontoLoeschen(konto.haushalt!, speicher));
    await sicher(`prozesse-stellschrauben--${konto.haushalt}`, async () => (await import('@/lib/prozesse/stellschrauben-werte-server')).stellschraubenKontoLoeschen(konto.haushalt!, speicher));
    await sicher(`prozess-vorlagen--${konto.haushalt}`, async () => (await import('@/lib/prozesse/eigene-vorlagen-server')).vorlagenKontoLoeschen(konto.haushalt!, speicher));
    // Bausteine bestellen (31.10.): Bestellungen bleiben (Vertrag, Rechnung — § 257 HGB), wer freigab/ablehnte wird „[gelöscht]“; ebenso der letzte Änderer der Einstellungen.
    await nurWenn('baustein-bestellungen', async () => {
      let n = 0;
      const ohne = (x: unknown) => { const o = x as Obj | undefined; if (o && o.von === speicher) { n++; return { ...o, von: GELOESCHT }; } return o; };
      await updateJson<Obj>('baustein-bestellungen', cur => {
        if (!cur || !Array.isArray(cur.bestellungen)) return cur as unknown as Obj;
        const neu = (cur.bestellungen as Obj[]).map(b => {
          const z = n;
          const r: Obj = { ...b };
          for (const f of ['inArbeit', 'versandt', 'geliefert', 'abgelehnt']) if (r[f]) r[f] = ohne(r[f]);
          return n > z ? r : b;
        });
        return n ? { ...cur, bestellungen: neu } : cur;
      });
      return n;
    });
    await nurWenn('bausteine-einstellungen', async () => {
      let n = 0;
      await updateJson<Obj>('bausteine-einstellungen', cur => (cur?.geaendertVon === speicher ? (n++, { ...cur, geaendertVon: GELOESCHT }) : cur as Obj));
      return n;
    });
    // Ereignisse (09.10., E1): Ereignisse NUR dieser Person (ihre Mail, „An Manni gegeben“) fallen weg, aus `personen` wird sie gestrichen.
    const ev = `ereignisse--${konto.haushalt}`;
    await nurWenn(ev, async () => {
      const { ereignisseOhnePerson } = await import('@/lib/ereignisse/server');
      let n = 0;
      await updateJson<import('@/lib/ereignisse/typen').EreignisBestand>(ev, cur => { if (!cur) return cur as unknown as import('@/lib/ereignisse/typen').EreignisBestand; const r = ereignisseOhnePerson(cur, speicher); n = r.n; return n ? r.neu : cur; });
      return n;
    });
    // Konten-Register (08.10.): Konten und Stände bleiben (Finanzen des Haushalts), die Personen-Kennung wird „[gelöscht]“.
    const kr = `konten--${konto.haushalt}`;
    await nurWenn(kr, async () => {
      const { registerOhnePerson } = await import('@/lib/finanzen/konten/server');
      const { registerLesen } = await import('@/lib/finanzen/konten/register');
      let n = 0;
      await updateJson<Obj>(kr, cur => { if (!cur) return cur as unknown as Obj; const r = registerOhnePerson(registerLesen(cur), speicher, GELOESCHT); n = r.anzahl; return n ? (r.register as unknown as Obj) : cur; });
      if (n) await protokolliere(kr, [{ liste: 'konten', op: 'geaendert', id: 'personen', felder: ['person', 'erfasstVon'] }], { art: 'system' });
      return n;
    });
    // Kontoauszug-Läufe (09.10.): bleiben als Nachweis des Haushalts, der Speichername wird „[gelöscht]“.
    const kl = `kontoauszug-laeufe--${konto.haushalt}`;
    await nurWenn(kl, async () => {
      const { laeufeOhnePerson } = await import('@/lib/finanzen/kontoauszug/server');
      let n = 0;
      await updateJson<Obj>(kl, cur => {
        if (!cur || !Array.isArray(cur.laeufe)) return cur as unknown as Obj;
        const r = laeufeOhnePerson(cur.laeufe as Parameters<typeof laeufeOhnePerson>[0], speicher, GELOESCHT);
        n = r.anzahl;
        return n ? { ...cur, laeufe: r.laeufe } : cur;
      });
      if (n) await protokolliere(kl, [{ liste: 'laeufe', op: 'geaendert', id: 'personen', felder: ['von'] }], { art: 'system' });
      return n;
    });
    // KI-Medien (Auftragsbuch/Altbestand, 09.10. Nahtstellen-Prüfung): laufende Aufträge und „nur ich“ der Person in den Papierkorb, sonst
    // Speichername „[gelöscht]“ — nie fällt ein Bild einem neuen Konto mit demselben Speichernamen zu (lib/ki/medien.ts `kiMedienOhnePerson`).
    const km = `ki-medien--${konto.haushalt}`;
    await nurWenn(km, async () => {
      const { kiMedienOhnePerson } = await import('@/lib/ki/medien');
      let n = 0;
      await updateJson<Obj>(km, cur => {
        if (!cur || !Array.isArray(cur.medien)) return cur as unknown as Obj;
        const r = kiMedienOhnePerson(cur.medien as Parameters<typeof kiMedienOhnePerson>[0], speicher, GELOESCHT, new Date().toISOString());
        n = r.anzahl;
        return n ? { ...cur, medien: r.medien } : cur;
      });
      if (n) await protokolliere(km, [{ liste: 'medien', op: 'geaendert', id: 'personen', felder: ['person', 'status', 'geloeschtAm'] }], { art: 'system' });
      return n;
    });
    // Familie (08.10. abends, Fragebogen Teil 3 Frage 11 — erweitert die Vision-Regel der Gegenprüfung 08.10.): Einträge der Person
    // bleiben als gemeinsames Leben des Haushalts (Dates, Vereinbarungen, Themen, Wünsche, Gespräche, Reparatur, Vision …), aber OHNE
    // ihren Namen; ihre „nur ich“-Einträge, ungeteilten Reflexionen und ihr Profil fallen weg (sah nur sie — ohne sie wären sie
    // verwaist). Regeln rein in lib/familie/ohne-person.ts (`familieOhnePerson`); das Protokoll nennt Liste, Kennung, Feldnamen.
    const fam = familieName(konto.haushalt);
    await nurWenn(fam, async () => {
      const { familieOhnePerson } = await import('@/lib/familie/ohne-person');
      let n = 0;
      let aenderungen: import('@/lib/store/aenderungsprotokoll').Aenderung[] = [];
      await updateJson<Obj>(fam, cur => {
        if (!cur) return cur as unknown as Obj;
        const r = familieOhnePerson(cur as unknown as import('@/lib/familie/typen').Familie, speicher);
        n = r.anzahl;
        aenderungen = r.aenderungen;
        return n ? (r.familie as unknown as Obj) : cur;
      });
      if (n) await protokolliere(fam, aenderungen, { art: 'system' });
      return n;
    });
    // Maki-Spiele (28.11.): Antworten, Tipps und Häkchen der Person fallen weg, „von“ wird „[gelöscht]“ (lib/familie/spiele.ts `spieleOhnePerson`).
    const sp = `maki-spiele--${konto.haushalt}`;
    await nurWenn(sp, async () => {
      const { spieleOhnePerson, spieleSaeubern } = await import('@/lib/familie/spiele');
      let n = 0;
      await updateJson<Obj>(sp, cur => {
        if (!cur) return cur as unknown as Obj;
        const r = spieleOhnePerson(spieleSaeubern(cur), speicher);
        n = r.anzahl;
        return n ? (r.spiele as unknown as Obj) : cur;
      });
      if (n) await protokolliere(sp, [{ liste: 'spiele', op: 'geaendert', id: 'person', felder: ['person', 'von'] }], { art: 'system' });
      return n;
    });
    // Wochen-Check (28.11.): Einträge der Person fallen weg (lib/familie/wochen-check.ts `checkOhnePerson`).
    const wc = `wochen-check--${konto.haushalt}`;
    await nurWenn(wc, async () => {
      const { checkOhnePerson, checkSaeubern } = await import('@/lib/familie/wochen-check');
      let n = 0;
      await updateJson<Obj>(wc, cur => {
        if (!cur) return cur as unknown as Obj;
        const r = checkOhnePerson(checkSaeubern(cur), speicher);
        n = r.anzahl;
        return n ? (r.check as unknown as Obj) : cur;
      });
      if (n) await protokolliere(wc, [{ liste: 'wochen', op: 'geaendert', id: 'person', felder: ['person'] }], { art: 'system' });
      return n;
    });
    // Monats-Check-up (28.11.): Antworten der Person fallen weg (lib/familie/monats-check.ts `monatsCheckOhnePerson`).
    const mcn = `monats-check--${konto.haushalt}`;
    await nurWenn(mcn, async () => {
      const { monatsCheckOhnePerson, monatsCheckSaeubern } = await import('@/lib/familie/monats-check');
      let n = 0;
      await updateJson<Obj>(mcn, cur => {
        if (!cur) return cur as unknown as Obj;
        const r = monatsCheckOhnePerson(monatsCheckSaeubern(cur), speicher);
        n = r.anzahl;
        return n ? (r.check as unknown as Obj) : cur;
      });
      if (n) await protokolliere(mcn, [{ liste: 'monate', op: 'geaendert', id: 'person', felder: ['person'] }], { art: 'system' });
      return n;
    });
    // Gespräche zu zweit (29.11.): Einträge der Person fallen weg, gemeinsame Vorhaben ohne Namen (lib/familie/gespraeche.ts `gespraecheOhnePerson`).
    const pgn = `paar-gespraeche--${konto.haushalt}`;
    await nurWenn(pgn, async () => {
      const { gespraecheOhnePerson, gespraecheSaeubern } = await import('@/lib/familie/gespraeche');
      let n = 0;
      await updateJson<Obj>(pgn, cur => {
        if (!cur) return cur as unknown as Obj;
        const r = gespraecheOhnePerson(gespraecheSaeubern(cur), speicher);
        n = r.anzahl;
        return n ? (r.gespraeche as unknown as Obj) : cur;
      });
      if (n) await protokolliere(pgn, [{ liste: 'gespraeche', op: 'geaendert', id: 'person', felder: ['von', 'an', 'person'] }], { art: 'system' });
      return n;
    });
    // Raum „Reden“ (30.11.): Anfragen, Pausen, Runden der Person fallen weg, Regeln/Vereinbarungen bleiben ohne Namen (`redenOhnePerson`).
    const prn = `paar-reden--${konto.haushalt}`;
    await nurWenn(prn, async () => {
      const { redenOhnePerson, redenSaeubern } = await import('@/lib/familie/reden');
      let n = 0;
      await updateJson<Obj>(prn, cur => {
        if (!cur) return cur as unknown as Obj;
        const r = redenOhnePerson(redenSaeubern(cur), speicher);
        n = r.anzahl;
        return n ? (r.reden as unknown as Obj) : cur;
      });
      if (n) await protokolliere(prn, [{ liste: 'reden', op: 'geaendert', id: 'person', felder: ['von', 'an', 'personen', 'zustimmung', 'freigabe'] }], { art: 'system' });
      return n;
    });
    // „Maki hört zu“ (30.11.): die Abschriften laufender Runden sind Gesagtes beider — beim Konto-Löschen ganz weg (Datei + Tageskopien).
    const pan = `paar-reden-abschrift--${konto.haushalt}`;
    await nurWenn(pan, async () => ((await bestandEntfernen(pan, { tageskopien: true })) ? 1 : 0));
    // Ziele & Zukunft (29.11.): persönliche Ziele, Traum-Entwürfe und eigene Fotos fallen weg, Gemeinsames bleibt ohne Namen
    // (lib/familie/zukunft.ts `zukunftOhnePerson`); die Foto-Dateien entfernt die Bild-Ablage NACH dem Schreiben.
    const zkn = `paar-zukunft--${konto.haushalt}`;
    await nurWenn(zkn, async () => {
      const { zukunftOhnePerson, zukunftSaeubern } = await import('@/lib/familie/zukunft');
      let n = 0;
      let fotos: string[] = [];
      await updateJson<Obj>(zkn, cur => {
        if (!cur) return cur as unknown as Obj;
        const r = zukunftOhnePerson(zukunftSaeubern(cur), speicher);
        n = r.anzahl; fotos = r.bilder;
        return n ? (r.zukunft as unknown as Obj) : cur;
      });
      if (fotos.length) zaehl(bericht.eintraege, 'traumkarten-bilder', await (await import('@/lib/familie/zukunft-server')).traumBilderEntfernen(fotos));
      if (n) await protokolliere(zkn, [{ liste: 'zukunft', op: 'geaendert', id: 'person', felder: ['von', 'warum', 'hilfe', 'wahrscheinlich', 'auch', 'bild'] }], { art: 'system' });
      return n;
    });
    // Familienrunde (29.11.): Runden bleiben, „mitgeschrieben von“ wird leer (lib/familie/familienrunde.ts `rundenOhnePerson`).
    const frn = `familienrunde--${konto.haushalt}`;
    await nurWenn(frn, async () => {
      const { rundenOhnePerson, rundenSaeubern } = await import('@/lib/familie/familienrunde');
      let n = 0;
      await updateJson<Obj>(frn, cur => {
        if (!cur) return cur as unknown as Obj;
        const r = rundenOhnePerson(rundenSaeubern(cur), speicher);
        n = r.anzahl;
        return n ? (r.bestand as unknown as Obj) : cur;
      });
      if (n) await protokolliere(frn, [{ liste: 'runden', op: 'geaendert', id: 'person', felder: ['von'] }], { art: 'system' });
      return n;
    });
    // Sparziele (28.11.): Ziele bleiben beim Haushalt, „angelegtVon“ → „[gelöscht]“ (lib/finanzen/sparziele.ts `sparzieleOhnePerson`).
    const szn = `sparziele--${konto.haushalt}`;
    await nurWenn(szn, async () => {
      const { sparzieleOhnePersonSchreiben } = await import('@/lib/finanzen/sparziele-server');
      const n = await sparzieleOhnePersonSchreiben(konto.haushalt!, speicher);
      if (n) await protokolliere(szn, [{ liste: 'ziele', op: 'geaendert', id: 'person', felder: ['angelegtVon'] }], { art: 'system' });
      return n;
    });
    // Chat zu zweit (28.11.): Nachrichten der Person fallen weg (lib/familie/chat-server.ts `chatOhnePerson`).
    const ch = `paar-chat--${konto.haushalt}`;
    await nurWenn(ch, async () => {
      const { chatOhnePerson } = await import('@/lib/familie/chat-server');
      const n = await chatOhnePerson(konto.haushalt!, speicher);
      if (n) await protokolliere(ch, [{ liste: 'nachrichten', op: 'geaendert', id: 'person', felder: ['von'] }], { art: 'system' });
      return n;
    });
  }

  // 6. Protokolle: Einträge bleiben (Nachweis, Art. 5 Abs. 2), die Kennung der Person wird „[gelöscht]“ — die Hash-Kette zählt solche
  // Einträge als „getilgt“ (rechtmäßige Umschreibung), nicht als Bruch.
  for (const n of ['anmeldungen', ...namen.filter(x => PROTOKOLL.test(x))]) {
    if (!namen.includes(n)) continue;
    try {
      let x = 0;
      await updateJson<Obj>(n, cur => { const l = liste(cur, 'eintraege'); const r = l.map(e => eintragTilgen(e, speicher)); x = r.filter((e, i) => e !== l[i]).length; return x ? { ...(cur ?? {}), eintraege: r } : (cur as Obj); });
      zaehl(bericht.protokolle, n, x);
    } catch (e) { console.error(`[konto-loeschen] ${n}:`, e instanceof Error ? e.message : e); }
  }
  return bericht;
}

/**
 * Nach einem Zurückspielen (Grabsteine anwenden): Konten, deren Kennung auf einem Grabstein steht, erneut löschen — ohne neuen
 * Grabstein. Liefert die Zahl. Aufgerufen aus `grabsteineAnwenden` (lib/datenschutz/grabsteine.ts).
 */
export async function kontenNachGrabstein(g: readonly Grabstein[]): Promise<number> {
  if (!g.length) return 0;
  const ks = new Set(g.map(x => x.k).filter(Boolean));
  let n = 0;
  for (const k of (await ladeKonten()).konten) {
    if (![kontoGrabsteinKennung(k.id, 'v2'), kontoGrabsteinKennung(k.id, 'v1')].some(x => x && ks.has(x))) continue;
    if (await kontoLoeschen(k.speicher, { grabstein: false })) n++;
  }
  return n;
}
