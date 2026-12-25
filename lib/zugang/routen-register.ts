// ─── MAKE OS — Routen-Register (05.10., Paket „Routen-Register + Zugangs-Wächter“) ─────────────────────
// JEDE Schnittstelle `app/api/**/route.ts` steht hier — mit ihren Methoden, der Zugangsklasse je Methode und einem
// Satz, warum. Der Wächter tests/routen-register.test.ts findet alle route.ts und prüft:
//   (a) jede Route und jede exportierte Methode steht im Register (und nichts steht hier, was es nicht mehr gibt),
//   (b) der Rumpf der Methode ruft die zur Klasse passende Tor-Funktion (`TORE`, statisch über lib/zugang/routen-analyse.ts;
//       eine eigene Prüfung nur ausdrücklich über `tor`), dazu Laufzeit-Stichproben je Klasse,
//   (c) eine neue Route ohne Eintrag lässt den Wächter rot werden.
// Kevin (04.10.): „alle Standards der DSGVO, damit wir Kundendaten aufnehmen können“ — Trennung serverseitig, nie nur
// versteckt (Plattform-Regel in CLAUDE.md). Neue Route → Eintrag hier + Tor-Zeile am Anfang (Vorlagen: lib/zugang/tor.ts).
//
// Klassen:
//   offen            öffentlich bzw. ohne eigene Prüfung, weil die Route nichts liest/schreibt oder sich selbst schützt
//                    (Anmeldung, Buchung, Webhooks mit eigener Signatur, 308-Weiterleitung, fester Leerstand, 405)
//   dienst           nur der interne Dienstweg (Arbeiter, Bote, Takt, Zulieferer, HOI-Schlüssel)
//   person           nur die eigenen Daten der angemeldeten (ausdrücklich benannten) Person — kein Rückfall auf „kevin“
//   haushalt         Haushalt des Inhabers (Kalender, Kartei, Aufgaben, Planung, Brain …); Dienstweg nur mit Person
//                    aus dem Haushalt bzw. als Systemlauf, wo die Route das trägt
//   inhaber          nur ein Inhaber — seit 09.10. (R9) JEDER Inhaber (oder der Systemlauf ohne Person, wo `nurInhaber` das
//                    zulässt); Persönliches am Gerät des Haupt-Inhabers (Mac-Adressbuch) nur er: `nurHauptInhaber`
//   finanz-privat    private Haushaltsfinanzen: Haushaltsmitglied OHNE `finanzRecht: 'business'`
//   finanz-business  Finanzplanung mit serverseitiger Sicht (privat/business aus dem Konto, `planZugangFuer`)
//   modul:<name>     gehört zu einem einzeln verkaufbaren Modul (z. B. markttraktion). Bis es Modul-Lizenzen gibt, gilt
//                    das Tor der Klasse `haushalt`; später kommt hier die Lizenz-Prüfung je Instanz dazu.

import type { Methode } from './routen-analyse';
import type { InstanzArt } from '../instanz/art';
import { artenAusPfad, NUR_PRIVAT_ARTEN } from '../instanz/routen-arten';

export type BasisKlasse = 'offen' | 'dienst' | 'person' | 'haushalt' | 'inhaber' | 'finanz-privat' | 'finanz-business';
export type RoutenKlasse = BasisKlasse | `modul:${string}`;

export interface RoutenEintrag {
  /** Jede exportierte Methode mit ihrer Klasse. */
  methoden: Partial<Record<Methode, RoutenKlasse>>;
  /** Ein Satz: was die Route hütet und warum diese Klasse. */
  warum: string;
  /**
   * Eine eigene Prüfung statt (zusätzlich zu) den Standard-Toren — Name der Funktion, die der Rumpf aufruft. Nur mit
   * Begründung im `warum` (z. B. Bestand je Haushalt über `haushaltVon`, Konto-Wege über `personDerSitzung`).
   */
  tor?: string;
  /**
   * Schreibt der lesende GET (Cache, idempotenter Tagespunkt, Erststart)? Dann hier begründen — der Wächter verlangt
   * es für jeden GET, der selbst `updateJson`/`saveJson`/… ruft (Regel: Lesen schreibt nicht, sonst begründet).
   */
  getSchreibt?: string;
  /**
   * In welchen Instanz-Arten es die Route gibt (27.11., Private App, lib/instanz/art.ts). Fehlt es, gilt die Ableitung aus Pfad und Klasse
   * (`artenAusPfad` in lib/instanz/routen-arten.ts: Business-Module/-Präfixe → voll + business, Privat-Präfixe → voll + privat, sonst alle).
   * Passt die Art nicht, antwortet die Middleware 404.
   */
  arten?: readonly InstanzArt[];
}

/** Welche Tor-Funktionen eine Klasse erfüllen (mindestens eine muss im Rumpf der Methode aufgerufen werden). */
export const TORE: Record<Exclude<BasisKlasse, 'offen'>, readonly string[]> = {
  dienst: ['istDienst', 'istZulieferer', 'istBruecke'],
  person: ['personStreng', 'personDerSitzung', 'eigenePerson', 'darfGesundheitSehen'],
  haushalt: ['imHaushaltDesInhabers', 'imHaushaltOderSystemlauf', 'karteiZugang', 'kalenderZugang', 'kalenderLesen', 'personImHaushaltDesInhabers', 'steuernOderSystemlauf'],
  inhaber: ['nurInhaber', 'istInhaber', 'nurHauptInhaber'],
  'finanz-privat': ['haushaltVon', 'haushaltFuer', 'privatFinanzZugang'],
  'finanz-business': ['planZugangVon', 'planZugangFuer'],
};

/** Die Basis einer Klasse — Module laufen bis zur Lizenz-Prüfung über das Haushalts-Tor. */
export function basisVon(k: RoutenKlasse): BasisKlasse {
  return k.startsWith('modul:') ? 'haushalt' : k as BasisKlasse;
}

const ALLE: Methode[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
/** Eintrag mit EINER Klasse für die genannten Methoden („GET,POST“). */
function r(methoden: string, klasse: RoutenKlasse, warum: string, tor?: string, getSchreibt?: string): RoutenEintrag {
  const m: Partial<Record<Methode, RoutenKlasse>> = {};
  for (const x of methoden.split(',').map(s => s.trim())) {
    if (!ALLE.includes(x as Methode)) throw new Error(`Routen-Register: unbekannte Methode ${x}`);
    m[x as Methode] = klasse;
  }
  return { methoden: m, warum, ...(tor ? { tor } : {}), ...(getSchreibt ? { getSchreibt } : {}) };
}
/** Eintrag mit Klassen je Methode. */
function rm(methoden: Partial<Record<Methode, RoutenKlasse>>, warum: string, tor?: string, getSchreibt?: string): RoutenEintrag {
  return { methoden, warum, ...(tor ? { tor } : {}), ...(getSchreibt ? { getSchreibt } : {}) };
}

const MT = 'modul:markttraktion' as const;
/** Fulfillment (10.10.): eigenes Modul — einzeln verkaufbar (Plattform-Regel); bis zur Lizenz-Prüfung das Haushalts-Tor über `fulfillmentZugang`. */
const FF = 'modul:fulfillment' as const;

/** Schlüssel = Pfad unter app/api ohne `/route.ts` (z. B. `state/kompass`, `buchung/[slug]`). */
export const ROUTEN_REGISTER: Record<string, RoutenEintrag> = {
  // ── Kalender, Mail, Mac-Zulieferer ──────────────────────────────────────────────────────────────────────────
  'apple-calendar': r('GET', 'haushalt', 'Kalender des Inhabers: Personen bekommen ihn maskiert, roh nur der Systemlauf (Mac-Zulieferer) — kalenderLesen.', undefined, 'Zwischenspeicher: `?refresh=1` legt den frisch gelesenen Kalender als Cache ab.'),
  'apple-contacts': r('GET', 'inhaber', 'Adressbuch des Haupt-Inhabers (Mac, auch Privates) — nur er selbst, weitere Inhaber nicht (09.10.: Inhaber heißt Verwaltung, nicht Einsicht).'),
  'apple-reminders': r('GET', 'haushalt', 'Erinnerungen vom Mac des Haupt-Inhabers — nur er selbst (andere Personen 403); Systemlauf (Zulieferer) erlaubt.'),
  'kalender': r('GET,POST', 'haushalt', 'Kalender des Haushalts; Apple-Erinnerungen nur für den Inhaber, private Fristen nur mit Haushalt (S1).'),
  'kalender/analyse': r('POST', 'haushalt', 'Kalender-Agent über den Kalender des Haushalts.'),
  'kalender/auswertung': r('GET', 'haushalt', 'Auswertung des Haushalts-Kalenders.'),
  'kalender/bezug': r('GET', 'haushalt', 'Termin-Bezüge (CRM/Aufgaben) des Haushalts-Kalenders.'),
  'kalender/buchung': r('GET,POST', 'haushalt', 'Buchungsseiten verwalten — Haushalt; Seiten/Freigaben nur von Hand (Dienstweg 403, S1).'),
  'kalender/frei': r('GET', 'haushalt', 'Freie Zeiten einer Person im Haushalt.'),
  'kalender/gaeste': r('GET', 'haushalt', 'Gäste-Vorschläge aus dem Haushalts-Kalender.'),
  'kalender/google': r('GET,POST', 'person', 'Eigene Google-Verbindung (Kalender) — nur die Person selbst im Haushalt (eigenePerson).'),
  'abmelden/[token]': r('GET,POST', 'offen', 'Newsletter-Abmeldung ohne Login: signiertes Token (Fingerabdruck, keine Adresse/Kennung), wirkt nur als Werbesperre, Antwort verrät nie, ob die Adresse existiert.'),
  'kalender/icloud': r('GET,POST', 'person', 'Eigene iCloud-Verbindung (Apple-ID + App-Passwort, Kalender zeigen/ausblenden, trennen) — nur die Person selbst im Haushalt (eigenePerson); nie Zugangsdaten in der Antwort.'),
  'kalender/google/meldung': r('POST', 'offen', 'Google-Push (events.watch): ohne Sitzung, prüft Kanal-Kennung + Token + Ressourcen-ID selbst, liefert nie Daten.'),
  'kalender/google/umzug': r('GET,POST', 'person', 'Umzug der eigenen Google-Termine — nur die Person selbst (eigenePerson).'),
  'kalender/google/zusatz': r('GET,POST', 'person', 'Weitere Google-Konten der eigenen Person (nur Kalender, nur lesen): Status, Kalender wählen, Bezeichnung, Abgleich, Trennen, Überschneidungs-Hinweis — nur die Person selbst (eigenePerson), Dienstweg 403, nie Tokens oder volle Adressen.'),
  'kalender/jahr': r('GET', 'haushalt', 'Jahresansicht des Haushalts-Kalenders.'),
  'kalender/quellen': r('GET', 'haushalt', 'Kalenderquellen des Haushalts.'),
  'kalender/sicherung': r('GET,POST', 'haushalt', 'Sicherung/Wiederherstellung des Haushalts-Kalenders (Grabsteine, S1).'),
  'kalender/spiegel': r('GET,POST', 'haushalt', 'Spiegel-Termine des Haushalts; Löschen nur von Hand (S1).'),
  'kalender/termin': r('POST,PATCH,DELETE', 'haushalt', 'Termine im Haushalts-Kalender schreiben (der einzige Schreibweg).'),
  'planung/bloecke': r('GET', 'haushalt', 'Planungsblöcke = Termine im Haushalts-Kalender.'),
  'planung/uebernahme': r('GET,POST', 'haushalt', 'Übernahme des alten Wochenplans in den Kalender; Ausführen nur von Hand (S1).'),
  'state/kalender-einstellungen': r('GET,PUT', 'haushalt', 'Kalender-Zuordnung des Haushalts.'),
  'zulieferung': rm({ POST: 'dienst', GET: 'haushalt' }, 'POST: nur der Mac-Zulieferer (eigener Schlüssel) bzw. Dienstweg — abgeschaltet 410 (08.10., Lücke 10); GET: Stand der Zulieferungen für den Haushalt.'),
  // Brücke „Belegt“ (27.11., Private App Etappe 4): die PRIVATE Instanz zeigt der Business-Instanz nur Zeitfenster (nie Titel/Ort/Art).
  'bruecke/belegt': { ...r('GET', 'dienst', 'Brücke „Belegt“ (nur privat/voll): Zeitfenster „belegt“ einer Person für die Business-Instanz — nur mit dem eigenen eingeschränkten Schlüssel MAKE_OS_BRUECKE_KEY (Middleware setzt die Marke; öffnet nie den Dienstweg oder eine andere Route), ohne Schlüssel 404, unbekannte Person 404, gedrosselt, ≤ 62 Tage; Antwort nur von/bis/ganztags, Lese-Protokoll nur Zähler.'), arten: NUR_PRIVAT_ARTEN },
  'zulieferer': r('GET,POST', 'inhaber', 'Mac-Zulieferer abschalten (08.10., Lücke 10): Apple-Erinnerungen als Aufgaben übernehmen, Schalter, Spiegel löschen — nur der Haupt-Inhaber per Sitzung (sein Mac; seit 09.10. mit mehreren Inhabern; Dienstweg 403).', 'personDerSitzung'),
  'gmail': r('GET,POST', 'person', 'Eigenes Gmail — nur die Person selbst (eigenePerson).'),
  // Inbox 2 (06.10.): EIN Strom aller eigenen Postfächer (Gmail + IMAP; WhatsApp vorbereitet) — nur die Person selbst, nie der Dienstweg.
  'inbox': r('GET,POST', 'person', 'Strom der EIGENEN Postfächer, serverseitig nach Bereich gefiltert; Aktionen gehen an die eigenen Postfächer zurück (eigenePerson).'),
  'inbox/gespraech': r('GET', 'person', 'Ein Gespräch aus den eigenen Spiegeln (eigenePerson).'),
  'inbox/senden': r('POST', 'person', 'Senden NUR per Einzelklick der Person über das Postfach des Gesprächs (eigenePerson; Dienstweg 403).'),
  'inbox/entwurf': r('POST', 'person', 'Manni-Entwurf (Vorschlag) zu einem eigenen Gespräch (eigenePerson).'),
  'inbox/postfaecher': r('GET,POST', 'person', 'Eigene Postfächer verbinden/einstellen/erneuern/trennen; Passwörter nie in der Antwort (eigenePerson).'),
  'inbox/ablegen': r('POST', 'person', 'Anhang bzw. Mail als Text aus einem EIGENEN Gespräch per Klick in die CRM-Ablage oder die Projekt-Dateien (Bytes nur aus dem eigenen Spiegel; Art. 18/Werbesperre, Bereich, Typ am Inhalt; eigenePerson, Dienstweg 403).'),
  'inbox/anhang': r('GET', 'person', 'Anhang aus dem eigenen IMAP-Postfach bzw. einem sichtbaren Team-Postfach (Zugang des Besitzers), nur als Download (eigenePerson).'),
  'inbox/uebergaben': r('GET,POST', 'person', 'Übergaben (freigegebene Kopien) an bzw. von der Person — Sicht serverseitig (uebergabeSichtbar, Privat nie an finanzRecht business), Schreiben nur Beteiligte, Zurückziehen nur die übergebende Person; mitgegebene Anhänge (verschlüsselt) nur für die Beteiligten (eigenePerson; Dienstweg 403).'),
  'inbox/vorschlaege': r('GET,POST', 'person', 'Aufgaben-Vorschläge aus den EIGENEN Gesprächen (Regelwerk ohne Modell) in den EIGENEN Freigabe-Stapel; Schalter „automatisch“ nur für sich selbst (eigenePerson, nur Haushalt des Inhabers; Dienstweg 403).'),
  'inbox/suche': r('GET', 'person', 'Suche nur in dem, was die Person sieht (eigene Spiegel, sichtbare Team-Postfächer, eigene Übergaben); Suchbegriff nie im Protokoll (eigenePerson).'),
  'gmail/anhang': r('GET', 'person', 'Anhang aus dem eigenen Gmail (eigenePerson).'),
  'google/gmail/meldung': r('POST', 'offen', 'Gmail-Pub/Sub-Push: ohne Sitzung, prüft das OIDC-Token von Google selbst, liefert nie Daten.'),
  // WhatsApp Business (07.10., lib/whatsapp/*): die Business-Nummer der Instanz.
  'whatsapp/webhook': r('GET,POST', 'offen', 'Webhook der WhatsApp Cloud API — offen, aber selbst geprüft: GET nur mit dem Verify-Token (zeitkonstant, gedrosselt), POST nur mit gültiger X-Hub-Signature-256 über den Rohkörper (App-Geheimnis), Körper ≤ 512 KB, idempotent; ohne Einrichtung 404; liefert nie Daten.'),
  'whatsapp/senden': r('POST', 'person', 'Senden NUR per Einzelklick der Person mit Zugang zur Business-Nummer, an EIN Gespräch (eigenePerson; Dienstweg 403).'),
  'whatsapp/vorlagen': r('GET', 'person', 'Vorlagen des Business-Kontos lesen (Cache) — nur die Person mit Zugang (eigenePerson).'),
  'whatsapp/status': r('GET,POST', 'person', 'Zustand der WhatsApp-Verbindung (nie Schlüssel) — angemeldete Person im Haushalt (eigenePerson), Einzelheiten nur mit Zugang.'),
  'whatsapp/medien': r('GET', 'person', 'Medium einer WhatsApp-Nachricht als Download — nur die Person mit Zugang (eigenePerson).'),
  'google/rueckruf': r('GET', 'person', 'Rückruf der eigenen Google-Anmeldung (eigenePerson) — auch eines weiteren Kalender-Kontos (state im eigenen Bestand, nur lesen).'),
  'google/status': r('GET', 'person', 'Stand der eigenen Google-Verbindung (eigenePerson).'),
  'google/trennen': r('POST', 'person', 'Eigene Google-Verbindung trennen (eigenePerson).'),
  'google/verbinden': r('POST', 'person', 'Eigene Google-Verbindung herstellen (eigenePerson).'),
  'oauth/callback': r('GET', 'inhaber', 'M365-Anmeldung des Inhabers (WHOOP seit 08.10. je Person unter whoop/*).'),
  'oauth/start': r('GET', 'inhaber', 'M365-Anmeldung des Inhabers.'),
  'oauth/status': r('GET,POST', 'inhaber', 'M365-Verbindung des Inhabers.'),

  // ── Aufgaben, Planung, Ziele ────────────────────────────────────────────────────────────────────────────────
  'aufgaben/crm': r('GET', 'haushalt', 'Aufgaben mit CRM-Bezug des Haushalts; Systemlauf erlaubt.'),
  'aufgaben/dateien': r('GET,POST,PATCH,DELETE', 'haushalt', 'Dateiablage der Aufgaben des Haushalts.'),
  'aufgaben/export': r('GET', 'haushalt', 'Export der Aufgaben des Haushalts.'),
  'aufgaben/zeit': r('GET', 'haushalt', 'Zeiten an Aufgaben des Haushalts.'),
  'aufgaben/manni': r('GET,POST', 'haushalt', 'Manni an Aufgaben des Haushalts.'),
  'state/tasks': r('GET,PUT,PATCH', 'haushalt', 'Aufgaben-Bestand des Haushalts; lesen auch als Systemlauf.'),
  'tasks/create': r('POST', 'haushalt', 'Aufgabe anlegen; Systemlauf nur mit owner (S1).'),
  'state/ziele': r('GET,PUT,PATCH', 'haushalt', 'Gemeinsame Ziele („wir“) und persönliche Ziele des Haushalts — fremde eigene nur, wenn geteilt (teilt.ziele, 08.10.), nie schreiben.'),
  'state/meilensteine': r('GET,PUT,PATCH', 'haushalt', 'Gemeinsamer Meilenstein-Bestand des Haushalts.'),
  'state/meilensteine-eigen': r('GET,PATCH', 'haushalt', 'Eigene Meilensteine an eigenen Zielen (10.10., `meilensteine-eigen--<person>`, immer Privat): lesen die Person selbst, eine andere Person des Haushalts nur, was sie über ihre eigenen Ziele teilt (Server-Filter lib/planung/eigene-ziele-sicht.ts); Konto „nur Business“ und fremder Haushalt nichts. Schreiben nur der eigene Bestand per Sitzung (Dienstweg 403), Stand/409, Grenzen 413.'),
  // 08.10. abends (Fragebogen Teil 3): keine Startroutinen mehr (das waren die Routinen einer echten Person) — eine leere Instanz
  // startet ohne Routinen, der GET liest nur noch.
  'state/routinen': r('GET,PUT,PATCH', 'haushalt', 'Gemeinsamer Routinen-Bestand des Haushalts (Blöcke je Person); lesen auch als Systemlauf.'),
  'planung/nordstern': r('GET,PUT', 'haushalt', 'Nordstern je Haushalt (`nordstern--<haushalt>`, 08.10. abends): jedes Konto mit Haushalt liest den SEINES Haushalts — auch Business-Konten, der Nordstern ist das gemeinsame Business-Ziel (planZugangVon entscheidet aus dem Konto); schreiben nur volle Mitglieder per Sitzung mit Stand/409, Dienstweg 403. Ein anderer Haushalt bekommt nie etwas.', 'planZugangVon'),
  'fokus/steuerung': r('GET,PUT', 'haushalt', 'Fokus-Steuerung je Bereich (10.10.): Prioritäten-Themen des Haushalts (`fokus-steuerung-privat--<haushalt>`, `fokus-steuerung-business--<haushalt>`) und eigenes Soll (`fokus-soll-privat--<person>`, `fokus-soll-business--<person>`) — Privat und Business getrennt; Ist-Zeit nur aus dem eigenen Bereich, Konto „nur Business“ nie Privat (lib/fokus/steuerung-server.ts). Themen mit Stand/409 nur volle Mitglieder, Soll jede Person für sich.', 'planZugangVon'),
  'planung/fokus': r('GET,PUT', 'haushalt', 'Fokus je Bereich und Horizont (09.10.): Unser Fokus (`fokus-privat--<haushalt>`, `fokus-business--<haushalt>` je Gesellschaft) und Mein Fokus (`fokus-eigen--<person>`, `fokus-eigen-business--<person>`) — Privat und Business getrennt; Partner bekommen NUR einzeln Geteiltes, Konto „nur Business“ nie Privat (lib/planung/fokus-server.ts). Schreiben mit Stand/409, Unser nur volle Mitglieder, Mein nur für sich; Dienstweg nur mit Person (Manni nach Freigabe).', 'planZugangVon'),
  'planung/einheiten': r('GET,POST', 'haushalt', 'Planungs-Einheiten je Haushalt (`planung-einheiten--<haushalt>`, ohne Haushalt je Person).', 'haushaltFuer'),
  'planung/meilenstein': r('GET,POST', 'haushalt', 'Meilenstein-Detail und Austausch des Haushalts.'),
  'planung/bezuege': r('POST', 'haushalt', 'Seil (07.10.): Bezüge auf ein zurückgeholtes Ziel wieder setzen (Unterziele, Meilensteine, Aufgaben, Projekte) — nur Sitzung, nur wo das Feld leer ist, dieselben Prüfungen.'),
  'planung/vorschlag': r('POST', 'haushalt', 'Wochenvorschlag (KI) aus Kalender und Aufgaben des Haushalts.'),
  'planung/wochenvorschlag': r('GET,POST', 'person', 'Planung mit Manni (31.10.): Wochenvorschlag als Regelwerk (Fokus-Blöcke in freie Zeit, Top 3, Kapazität), bereitlegen und per Klick übernehmen über `blockAnlegen` — nur die Person selbst (eigenePerson), Dienstweg 403, Bestand `wochenvorschlag--<person>`.'),
  'neustart': r('GET,POST', 'haushalt', '„Neu anfangen“ für Ziele und Aufgaben des Haushalts — nur volle Mitglieder (ein Konto mit finanzRecht „business“ bekommt Vorschau, Archiv, Neustart und Zurückholen mit 403, nurVolleMitglieder).'),
  'lichtfaeden': r('GET', 'haushalt', 'Lichtfäden aus allen Beständen des Haushalts (Privat der anderen nur „Belegt“).'),
  'seil': r('GET', 'haushalt', 'Seil (07.10.): Stränge → Ziele, Abhängigkeiten, kritischer Pfad — Aufgaben in der Sicht der Person, Bereich serverseitig (finanzRecht „business“ nur Business), Dienstweg 403.'),
  'fluss': r('GET', 'haushalt', 'Überblick „Für dich“ aus den Beständen des Haushalts.'),
  'state/zeit': r('GET,POST', 'person', 'Eigene Zeitmessung der Person.'),
  'state/zeit/einheiten': r('GET', 'person', 'Einheiten für die eigene Zeitmessung.'),
  'state/zeit/mandate': r('GET', 'haushalt', 'Mandate (aus dem CRM des Haushalts) für die Zeitmessung.'),
  'state/fokus': r('GET,POST', 'person', 'Laufender Fokus der Person.'),
  'state/fokus-regler': r('GET,PUT', 'haushalt', 'Fokus-Regler des Haushalts (gewichten Vorschläge).'),
  'state/backlog': r('GET,PUT,POST', 'haushalt', 'Alter Bauplan-Bestand des Haushalts; POST auch als Systemlauf (Eingang). Startbestand nur beim Schreiben.'),
  'bauplan': r('GET,POST', 'haushalt', 'Bauplan-Board der Instanz (Kevin, Malin, Claude).'),
  'bauplan/bild': r('GET,POST', 'haushalt', 'Bildschirmfotos am Bauplan — können Personenbezug tragen.'),
  'state/bauzeit': r('GET,PUT', 'haushalt', 'Bauzeit-Schalter des Haushalts.'),
  'state/arbeitsmodus': r('GET,POST', 'haushalt', 'Arbeits- und Gesundheits-Schalter je Person (seit 08.10. spät): nur die eigenen Zähler, Altbestand nur beim Inhaber.'),
  'state/arbeitsplatz': r('GET,PUT', 'haushalt', 'Arbeitsplatz-Wahl des Haushalts.'),
  'state/anwesenheit': r('GET,POST', 'haushalt', 'Wer gerade wo arbeitet — nur im Haushalt sichtbar.'),
  'state/nutzung': r('GET,POST,PUT', 'haushalt', 'Nutzungs-Loop des Haushalts.'),
  'state/ordnung': r('GET,PUT', 'haushalt', 'Themen-Reihenfolge und Zuordnungen des Haushalts.'),
  'state/filter': r('GET,PUT', 'haushalt', 'Gespeicherte Filter und Stichworte des Haushalts.'),
  'state/labels': r('GET,PUT', 'haushalt', 'Eigene Bezeichnungen des Haushalts.'),
  'state/dashboard': r('GET,PUT', 'haushalt', 'Widget-Board des Haushalts.'),
  'state/willkommen': r('GET,POST,DELETE', 'haushalt', 'Willkommens-Haken des Haushalts.'),
  'state/meetings': r('GET,POST,DELETE', 'haushalt', 'Meeting-Verlauf (Wortlaut Dritter) des Haushalts.'),
  'onboarding': r('GET,POST', 'haushalt', 'Einrichtung (Onboarding): gemeinsame Häkchen und Befunde für den Haushalt, persönliche nur für die Person der Sitzung; abhaken nur die Person selbst (Dienstweg 403, ohne Person 401), Inhaber-Schritte nur der Inhaber.'),
  'startflaeche': r('GET', 'haushalt', 'Kennzahlen aus den Beständen des Haushalts — seit 21.10. ohne Score (die zwei Scores nur über `scores`, nur die Person selbst).'),
  'risk': r('GET', 'haushalt', 'Warnungen aus Finanz-, Aufgaben- und Kalenderbeständen des Haushalts.'),
  'performance': r('POST', 'haushalt', 'Score-Agent und Tagespunkt (21.10.: auf den zwei Scores — Privat-Score der Person, Business-Score; kein gemischter Score mehr, kein GET); POST auch als Systemlauf (Tagesstart, rechnet für den Inhaber).'),
  // Die zwei Scores (21.10., Kevin): Privat-Score je Person (eigene Gesundheit nur mit Einwilligung, Finanzen privat, Planung, Familie) und Business-Score
  // (= Business-Index, Gesamtsicht). Nur die Person selbst (eigenePerson: Sitzung, Haushalt des Inhabers, Dienstweg 403), kein Parameter für eine andere
  // Person; welcher Score, entscheidet EINE reine Stelle (lib/scores/sicht.ts): Privat nie für „nur Business“.
  'scores': r('GET,POST', 'person', 'Die zwei Scores der Person selbst (Privat-Score mit eigener Gesundheit, Business-Score = Business-Index); Privat nie für Konten „nur Business“; POST nur eigene Schwellen des Privat-Scores. (Wie Gesundheits- und Privat-Index hält das Rechnen einmal am Tag den Tagespunkt im EIGENEN Verlauf `privat-score--<person>` fest — in lib/scores/server.ts, nicht im Rumpf.)'),
  'state/flaeche': r('GET,PUT', 'person', 'Flächen-Layout je Person (speicherFuer).'),
  'state/rituale': r('GET,PUT', 'person', 'Rituale-Log je Person.'),
  'heute/anstehend': r('GET', 'haushalt', '„Heute“ aus Kalender, Fristen, Follow-ups des Haushalts.'),
  // Heute › Top 3 und Tages-Briefing (10.10.): nur die Person selbst (Dienstweg 403), ein Bereich je Antwort — Business bekommt nichts aus Privat.
  'push': r('GET,POST', 'person', 'Web-Push aufs Handy (18.12.): GET ob die Instanz Push kann, der öffentliche VAPID-Schlüssel und die EIGENEN Geräte (nie Adresse/Schlüssel eines Abos, Lesen schreibt nie); POST dieses Gerät ein-/ausschalten bzw. neutraler Test-Push an die eigenen Geräte im Bestand `push-abos--<person>` — nur die Person selbst (`eigenePerson`: Sitzung, Haushalt des Inhabers), Dienstweg 403, bauPruefen; ohne Schlüssel 409.'),
  'neuigkeiten': r('GET,POST', 'person', 'Was ist neu: die Updates, die das Konto sehen darf (ein Konto „nur Business“ ohne Privat-Punkte), und welche davon für die Person neu sind; POST merkt das zuletzt gesehene im eigenen Bestand `neuigkeiten--<person>` — nur die Person selbst, Dienstweg 403.'),
  'heute/top3': r('GET,PUT', 'person', 'Top 3 des Tages: Mannis Vorschlag (Regelwerk) und die eigene Festlegung — Bestand `heute-top3--<person>`, nur die Person selbst, Privat und Business getrennt.'),
  'heute/briefing': r('GET', 'person', 'Tages-Briefing als kurzer Text aus den Zahlen der Person für EINEN Bereich — kein Modell, nichts aus dem anderen Bereich.'),
  'meldungen': r('GET,POST', 'haushalt', 'Glocke je Person im Haushalt.'),

  // ── Manni, Agenten, Brain ────────────────────────────────────────────────────────────────────────────────────
  'kimmi': r('POST', 'haushalt', 'Manni-Gespräch: liest Brain und Bestände des Haushalts — nur Personen im Haushalt (400 ohne Person, S1). Telegram/WhatsApp kommen seit 18.12. mit dem eingeschränkten Kanal-Schlüssel (lib/zugang/kanal.ts: nur POST hierher, nur von innen, Person Pflicht — nie Dienstweg).'),
  'manni/stapel': r('GET,POST', 'haushalt', 'Vorschlags-Stapel des Haushalts (S1).'),
  'manni/autonomie': r('GET,POST', 'haushalt', 'Autonomie-Stufen (24.12.): NUR die Person der Sitzung liest/setzt ihre eigenen Stufen und sieht ihre selbst erledigten Karten; Dienstweg 403, Stand → 409.'),
  'manni/takt': r('GET,POST', 'haushalt', 'Takt: Dienstweg oder Haushalt (S1).'),
  'manni/auftraege': r('GET,POST', 'haushalt', 'Auftrags-Warteschlange des Haushalts; lesen und einreihen auch als Systemlauf.'),
  'manni/auftraege/lauf': r('POST', 'dienst', 'Arbeiter führt Aufträge aus.'),
  'manni/auftraege/nimm': r('POST', 'dienst', 'Arbeiter holt Aufträge.'),
  'manni/empfang': r('GET', 'haushalt', 'Begrüßung aus Brain und Lage des Haushalts.', undefined, 'Zwischenspeicher der Begrüßung je Stunde und Person (spart Modell-Aufrufe), nur aktueller und vorheriger Schlüssel.'),
  'manni/morgen': r('POST', 'haushalt', 'Morgen-/Abendbericht aus der Lage des Haushalts; auch als Systemlauf.'),
  'manni/gedaechtnis': r('GET,DELETE,PATCH', 'haushalt', 'Manni-Gedächtnis (eigener und gemeinsamer Raum) des Haushalts; PATCH korrigiert einen eigenen Merksatz.'),
  'manni/wissen': r('GET,POST', 'haushalt', 'Vault/Brain des Haushalts lesen und fragen.'),
  'manni/protokoll': r('GET,POST', 'haushalt', 'Manni-Protokoll des Haushalts; zurücknehmen nur eigene bzw. Systemeinträge.'),
  'manni/selbstbild': r('GET,POST', 'haushalt', 'Selbstbild-Blätter: ansehen im Haushalt; in den Vault schreiben Inhaber, volle Mitglieder des Haushalts (02.11., `steuernOderSystemlauf`) bzw. Systemlauf.'),
  'manni/verbrauch': r('GET', 'haushalt', 'KI-Kosten der Instanz.'),
  'manni/bereit': r('GET', 'haushalt', 'Ist Manni erreichbar (18.12., ausfallsicher): bereit/Grund (Guthaben, Störung, kein Zugang, Budget) und welcher Zugang antworten würde — Haushalt des Inhabers, nur Zustände, nie Schlüssel oder Beträge, schreibt nichts.'),
  // Manni auf WhatsApp (08.10., lib/manni-whatsapp/*): die eigene Manni-Nummer der Instanz — Kanal JE PERSON.
  'manni/whatsapp': r('GET,POST', 'person', 'Der eigene Manni-Kanal auf WhatsApp: verbinden (Code), Einwilligung/Ausnahme, Test, trennen — NUR die Person selbst (eigenePerson; Dienstweg 403, keine Personen-Parameter); Nummer nur maskiert, Code nur einmal in der Antwort.'),
  'manni/whatsapp/webhook': r('GET,POST', 'offen', 'Webhook der Manni-Nummer — offen, aber selbst geprüft: GET nur mit dem Verify-Token der Manni-Nummer (zeitkonstant, gedrosselt), POST nur mit gültiger X-Hub-Signature-256 über den Rohkörper (App-Geheimnis der Manni-Nummer), ≤ 512 KB, idempotent; fremde Nummern nur gezählt; ohne Einrichtung 404; liefert nie Daten.'),
  'manni/whatsapp/sprachnachricht': r('GET', 'person', 'Eigene Sprachnachricht an Manni anhören (Download aus der verschlüsselten Ablage) — nur die Person selbst (eigenePerson), gesucht nur in ihrem Kanal.'),
  'delegation': r('GET,POST', 'haushalt', 'Delegations-Runde über Aufgaben des Haushalts; POST auch als Systemlauf.'),
  'okr': r('POST', 'haushalt', 'OKR-Agent über Finanzen und Aufgaben des Haushalts; auch als Systemlauf.'),
  'board': r('POST', 'haushalt', 'Board-Pack aus Controlling, Prospecting, Aufgaben des Haushalts; auch als Systemlauf.'),
  'research': r('POST', 'haushalt', 'Recherche-Agent (kostet Modell-Zeit) — nur der Haushalt bzw. Systemlauf.'),
  'meeting': r('POST', 'haushalt', 'Meeting-Agent → Aufgaben im Haushalt; auch als Systemlauf.'),
  'fokus': r('POST', 'haushalt', 'Tagesform-Agent aus Brain des Haushalts und eigenen Werten.'),
  'loop': r('POST', 'haushalt', 'Loops des Haushalts (S1).'),
  'loop/verbesserung': r('POST', 'haushalt', 'Verbesserungs-Loop (Software) — Inhaber, volle Mitglieder des Haushalts (02.11., `steuernOderSystemlauf`) bzw. Systemlauf.'),
  'tageslauf': r('GET,POST', 'haushalt', 'Tageslauf: Auslösen im Haushalt bzw. als Systemlauf (rechnet dann als Inhaber); Läufe je Person (seit 08.10. spät) — GET nur die eigenen; Post liest der Lauf nur für die eigene Person (Inbox 2).'),
  'tagesstart': r('GET,POST', 'haushalt', 'Tagesstart des Haushalts; Systemlauf erlaubt.'),
  'heads/[head]': r('GET,POST', 'haushalt', 'Heads (Agenten-Leitungen) des Haushalts. POST trägt den Systemlauf des Takts (Dienstweg ohne Person, `imHaushaltOderSystemlauf`) — nur `lauf` mit `ausgeloest: takt` und einem Modus ohne Person (08.10., Sofort-Paket 6.1); alles andere braucht eine Person im Haushalt.'),
  'heads/eval': r('GET,POST', 'haushalt', 'Bewertung der Heads: ansehen im Haushalt, auslösen Inhaber oder volle Mitglieder des Haushalts (02.11., `darfSteuern`) bzw. der Systemlauf.'),
  'state/agent-log': r('GET,POST', 'haushalt', 'Agenten-Läufe (Ergebnisse mit Inhalten) — lesen im Haushalt nur eigene + Systemläufe (08.10.), schreiben Inhaber, volle Mitglieder (02.11., `steuernOderSystemlauf`) bzw. Systemlauf.'),
  'state/agents': r('GET,PUT', 'haushalt', 'Agenten-Schalter: ansehen im Haushalt; ändern Inhaber oder volle Mitglieder des Haushalts (02.11., Kevin: „voller Zugriff“, `steuernOderSystemlauf`) bzw. der Systemlauf.'),
  'state/manni-verlauf': r('GET,PUT,DELETE', 'person', 'Eigene Manni-Gespräche der Person.'),
  'state/kompass': r('GET,PUT', 'haushalt', 'Kompass (System-Einstellung) des Haushalts; lesen auch als Systemlauf.'),
  'brain/app': r('GET,POST', 'haushalt', 'Brücke App → Brain des Haushalts.'),
  'brain/inbox': r('GET,POST', 'haushalt', 'Brain-Eingang des Haushalts.'),
  'brain/index': r('GET,POST', 'haushalt', 'Brain-Index des Haushalts.'),
  'brain/konsolidierung': r('GET,POST', 'haushalt', 'Nächtliche Konsolidierung des Brain.'),
  'brain/loops': rm({ GET: 'haushalt', POST: 'inhaber' }, 'Wissens-Loops des Brains (22.12.): GET Stand je Loop, nach `?space=` und Instanz-Art serverseitig gefiltert; POST Einstellung mit Fassung/409 bzw. `jetzt` — nur Inhaber (`nurInhaber` + Person), Ergebnis nur Vorschläge in `_inbox`.'),
  'brain/punkte': r('GET', 'haushalt', 'Brain-Kugel; Privates nur mit Privatzugang (planZugangFuer).'),
  'brain/regeln': r('GET,POST', 'haushalt', 'Regelregister des Brain.'),
  'telegram/eingang': r('GET,POST', 'dienst', 'Bote (Telegram) — nur der Dienstweg.'),
  'telegram/koppeln': r('GET,POST,DELETE', 'person', 'Eigene Telegram-Kopplung der Person.'),
  'jarvis/[...pfad]': r('GET,POST,PUT,PATCH,DELETE', 'offen', 'Nur 308-Weiterleitung von /api/jarvis/* nach /api/manni/* — das Ziel prüft selbst; liest/schreibt nichts.'),
  // Agenten-Bereich (08.10. spät, Paket 0 „Vertrag“, AGENTEN_KONZEPT.md C11): Threads, Skills, Läufe gehören der PERSON; welche Heads sie
  // sieht, filtert der Server (lib/agenten/sicht.ts: Business nur im Haushalt des Inhabers, Privat nur eigene bzw. Familie für volle
  // Mitglieder, „nur Business“ nie Privat, Gesundheit nur mit Einwilligung). Methoden stehen fest — die Pakete 1/3/5 ändern hier nichts.
  'agenten': r('GET,POST', 'person', 'Heads und Überblick der Person, serverseitig gefiltert (Privat-Heads nur mit dem eigenen Einstellungs-Abschnitt); POST Einstellungen je Head (Haushalts-Heads nur volle Mitglieder, Privat-Heads nur die Person selbst) und Not-Aus (für alle nur volle Mitglieder, je Head wer ihn sieht), Wissen eines Business-Heads im Brain (09.10., Business-Bestand, nur volle Mitglieder) — nur die Person selbst (eigenePerson, Dienstweg 403), keine Personen-Parameter (Paket 1, Paket 4b).'),
  'agenten/chat': r('GET,POST', 'person', 'Chat je Bereich (10.10.): die Heads DIESER Sicht, mit denen die Person im Chat unten sprechen darf (EINE Filterstelle lib/agenten/sicht.ts, Not-Aus/aus, nur die eigene Gesundheits-Einwilligung als „fehlt“), und die eigene Wahl „passender Head“/„immer Manni“ im eigenen Index der Threads — nur die Person selbst (eigenePerson, Dienstweg 403), keine Personen-Parameter; gesprochen wird über agenten/faden bzw. kimmi.'),
  'agenten/faden': r('GET,POST', 'person', 'Eigene Threads mit Manni, Heads und Mitarbeitern lesen und schreiben; Verlauf nur aus dem Bestand der Person — nur die Person selbst (eigenePerson, Dienstweg 403; Paket 1).'),
  'agenten/faden/lauf': r('POST', 'dienst', 'Arbeiter führt einen Thread-Lauf (Mitarbeiter, Skill, geplante Hintergrundaufgabe) aus — nur Dienstweg MIT Person aus dem Haushalt des Inhabers (sonst 401/403), gerechnet für die auslösende Person (Paket 1).'),
  'agenten/skills': r('GET,POST', 'person', 'Skills, eigene Mitarbeiter und Gedächtnis der sichtbaren Heads lesen und pflegen (Testlauf, aktivieren, SKILL.md) — nur die Person selbst (eigenePerson, Dienstweg 403); Agenten-Vorschläge nur über den Stapel (Paket 3).'),
  'agenten/brain': r('GET,POST', 'person', '„Aus dem Brain übernehmen“ (09.10.): Vorschau der Agenten-Notizen des Vaults (Agenten-Sicht, nie privat) und Übernahme in Heads, Mitarbeiter und Wissen je Head über die vorhandenen Schreibwege (Stand/409) — nur wer steuern darf (Inhaber oder volles Mitglied, 02.11.) mit eigener Sitzung (eigenePerson + darfSteuern, Dienstweg 403); Inhalte liest der Server neu aus dem Vault, der Browser schickt nur die Auswahl.'),
  'agenten/kosten': r('GET', 'person', 'Kosten je Auftrag aus der Lauf-Spur (10.10., Paket V1): eigene Ketten (Dauer, Kosten, Werkzeuge, Cache-Quote, Ausgang), Summen 7/30 Tage, erstes Wort von Manni; Inhaber zusätzlich Summen der Instanz ohne fremde Einzelheiten — nur Metadaten, Bereiche serverseitig nach Konto-Sicht und `space` (ein Konto „nur Business“ bekommt den Privat-Bestand nie geladen); nur die Person selbst (eigenePerson, Dienstweg 403).'),
  'manni/ticker': r('GET', 'haushalt', 'Vision Control › Live-Ticker (13.12.; seit 18.12. je Modus, `?space=` Pflicht): die Ereignisse GENAU des Modus (Business bzw. Privat) der letzten 72 Stunden, die die Person sehen darf (Sichtregel der Ereignisstelle) — nur Art, Stufe, Zeit und Link, keine Namen oder Inhalte; Privat nie für ein Konto „nur Business“ (403).'),
  'sprache/hoeren': r('GET,POST', 'haushalt', 'Diktat über unseren Server (14.12.): ersetzt die Spracherkennung des Browsers in allen Mikrofonen — Ton → Text über whisper.cpp auf DIESEM Server, Ton sofort gelöscht, nichts gespeichert, kein Bestand gelesen (deshalb beide Sichten); ohne Weckwort. Haushalt des Inhabers mit Person, POST nie Dienstweg.'),
  'sprache/vorlesen': r('GET,POST', 'haushalt', 'Mannis Stimme aus der Wolke (21.12., „Conrad“): ein Satz → MP3 über den Sprachdienst, nur Business (ROUTEN_BEREICH + Pflicht `?space=business`), POST nie Dienstweg, Drossel je Person; ohne Schlüssel liest das Gerät vor.'),
  'manni/ablauf': r('GET,POST', 'haushalt', 'Vision Control › Abläufe (18.12., Paket F1): geführte Abläufe mit Zustand auf dem Server — GET die laufenden und die letzten zehn beendeten Abläufe DER PERSON im Bereich von ?space= (ohne Bereich 400, Bestände je Bereich getrennt), POST starten · weiter · abbrechen mit Stand/409; nur eigene Abläufe, Konto „nur Business“ nie Privat, Team-Konto nie; Wirkungen der Schritte über die bestehenden Routen bzw. als Karte im Stapel.'),
  'manni/laufend': r('GET', 'haushalt', 'Vision Control › Laufende Aufträge (18.12.; je Modus, `?space=` Pflicht): die Aufträge, die Manni für die Person an Heads GENAU des Modus gegeben hat — Plan in Schritten mit Stand je Schritt (aus Head-Thread, Plan-Freigaben, Brettern) und im Business die Zahl ihrer eigenen Regeln; nur eigene Threads, Heads nach der Sicht des Kontos, Privat nie für ein Konto „nur Business“ (403), rein lesend, ohne KI.'),
  'manni/tagesbilanz': r('GET', 'haushalt', 'Vision Control › Tagesbilanz am Abend (19.12.; je Modus, `?space=` Pflicht): ab 17 Uhr Berliner Zeit „Heute erledigt · offen · morgen“ NUR für die Person der Sitzung — erledigte Aufgaben, eigene CRM-Aktivitäten (nur Business, über die CRM-Sicht ohne Art.-18-Kontakte), abgeschlossene Abläufe mit Zahlen ihrer Bilanz, Offenes und die ersten drei Fälligkeiten von morgen; Privat ohne jede CRM-Quelle und nie für ein Konto „nur Business“ (403); rein lesend, ohne KI, Lese-Protokoll nur mit Zahl, wenn Follow-ups der Kartei unter „morgen“ stehen.'),
  'manni/runde': r('GET', 'haushalt', 'Vision Control › Manni von selbst (14.12.; seit 18.12. je Modus, `?space=` Pflicht): „Was hängt“ als höchstens fünf Punkte — Business: überfällige Business-Aufgaben der Person, Deals ohne aktuellen nächsten Schritt, fällige Follow-ups, nahe Fristen · Privat: private Aufgaben, Routinen heute (nur Zahl), private Fristen des Haushalts, fällige Vereinbarungen der Familie; nie Inhalte des anderen Modus, Privat nie für ein Konto „nur Business“ (403); rein lesend, ohne KI.'),
  'manni/instrumente': r('GET', 'haushalt', 'Vision Control › Instrumente je Modus (18.12., `?space=` Pflicht): im Modus Privat die fünf Instrumente der Person selbst (Privat-Score, Routinen heute, Erholung nur mit eigener Art.-9-Einwilligung, Haushalt nur mit privatem Finanzzugang, Familie) aus den vorhandenen Rechenstellen — nur Zahlen, kein Parameter für eine andere Person, nie für ein Konto „nur Business“ (403); im Modus Business leer (die Business-Instrumente kommen aus dem Business-Index). Rein lesend im Rumpf, ohne KI; der Privat-Score hält wie /api/scores seinen Tagespunkt in lib/scores/server.ts fest.'),
  'welt/stadt': r('GET', 'haushalt', 'Vision Control › Stadt-Blick (19.12.): öffentliche Luftbilder und reine Geografie aus lib/welt/staedte.json (Orte, Fakten, Lizenzen) — kein Personenbezug, nichts aus Beständen. Ohne `bild` das Verzeichnis der Städte, deren Bilder auf dieser Instanz liegen; mit `bild` genau eine JPEG-Datei aus dem Bilder-Ordner, der Pfad nur aus Kennungen des Verzeichnisses (`bildPfad`), unbekannt 404. Rein lesend.'),
  'manni/welt-briefing': rm({ GET: 'haushalt', POST: 'haushalt' }, 'Vision Control › Morgen-Briefing über der Welt (18.12., Paket B1): GET liest nur den zuletzt im Morgenlauf geholten Stand öffentlicher Feeds (Titel, Link, Zeit, Quelle, Ort — kein Personenbezug, kein Netz im Seitenpfad), `?space=` über `modusDerAnfrage`; POST `gesehen` (eigener Tag der Person, Dienstweg 403), `holen` (Klick, frühestens nach 10 Min.), `quellen` (nur Inhaber über `istInhaber`).'),
  'manni/hoeren': r('GET,POST', 'haushalt', 'Vision Control › Manni hört zu (14.12.): Ton → Text über whisper.cpp auf DIESEM Server, Ton sofort gelöscht, nichts gespeichert oder protokolliert; mit Weckwort ohne Namen vorne keine Antwort mit Text. Haushalt des Inhabers mit Person, POST nie Dienstweg.'),
  'manni/cockpit': r('POST', 'haushalt', 'Cockpit-Übernahme (13.12.): einen Reiter der Steuer-Tabelle als CSV prüfen (Vorschau) und einmal in die Business-Aufgaben übernehmen — Haushalt des Inhabers, nie Dienstweg, nie Konto „operativ“; schreibt nur über aufgabenAendern.'),
  'agenten/laeufe': r('GET,POST', 'person', 'Hintergrundaufgaben (Läuft/Fertig/Fehler, nur eigene und Systemläufe), „Als Nächstes“ und geplante Aufgaben anlegen, abbrechen, neu starten — nur die Person selbst (eigenePerson, Dienstweg 403; Paket 3).'),
  'medien': r('GET,POST', 'person', 'Medien unterwegs (Bilder/Videos): Business des Haushalts, Privat nur eigene; hochladen, ordnen, fürs Marketing freigeben nur per Klick — nur die Person selbst (eigenePerson, Dienstweg 403; Paket 5).'),
  // Medien unterwegs (09.10., Paket 5 V1 — Vertragsänderung: drei Unterrouten): Upload in Stücken, Inhalt mit Range, Belege. Sicht an EINER
  // Stelle (lib/medien/regeln.ts `medienFuerBetrachter`); fremde Upload-Sitzungen „gibt es nicht“ (404); nie der Dienstweg.
  'medien/upload': r('POST', 'person', 'Upload-Sitzung für ein eigenes Foto/Video anlegen (idempotent je UUID und Person, Grenzen 413) — nur die Person selbst (eigenePerson, Dienstweg 403).'),
  'medien/upload/[id]': r('GET,PUT,POST,DELETE', 'person', 'Eigene Upload-Sitzung: Stand, Stücke (8 MiB, SHA-256, Typ aus dem Inhalt) und Vorschauen verschlüsselt weiterreichen, abschließen, abbrechen — fremde Sitzungen 404 (eigenePerson, Dienstweg 403).'),
  'medien/inhalt': r('GET', 'person', 'Inhalt eines Mediums, das die Person sieht (Range 206, Strom, Vorschau privat zwischengespeichert, Original mit Personen im Lese-Protokoll; Video mit nicht freigegebenem Ton nie) — eigenePerson, Dienstweg 403.'),
  'medien/beleg': r('GET,POST', 'person', 'Lizenz-Nachweis fremder Fotografen ablegen/lesen, Unterschrift einer Einwilligung ansehen (nur wer freigeben darf) — eigenePerson, Dienstweg 403.'),

  // ── Gesundheit, Familie, Persönliches ──────────────────────────────────────────────────────────────────────
  'gesundheit/index': r('GET,POST', 'person', 'Gesundheits-Index je Person; fremde nur mit Freigabe (darfGesundheitSehen).'),
  'gesundheit/stand': r('GET', 'person', 'Gesundheits-Stand je Person; fremde nur mit Freigabe.'),
  'gesundheit/unterlagen': r('GET,POST,DELETE', 'person', 'Gesundheits-Unterlagen (Art. 9) NUR der Person selbst (personStreng, kein ?fuer, Dienstweg 403) — auch bei geteilter Gesundheit nie für andere, nie der Inhaber; Ablegen nur mit Einwilligung (a), Typ am Inhalt, ≤ 15 MB; Entfernen immer (09.10.).'),
  'gesundheit/einrichtung': r('GET', 'person', 'Gesundheit einrichten (25.12.): nur ja/nein + Zähler je Einstellung, NUR der Person selbst (personStreng, kein ?fuer, Dienstweg 403) + Lese-Protokoll.'),
  'gesundheit/erholung': r('GET,PATCH', 'person', 'Erholung (Art. 9) je Person: schreiben NUR die Person selbst (personStreng, Dienstweg 403, Einwilligung (a) zuerst, Stand/409); lesen eine andere Person nur bei geteilter Gesundheit und beiden vollen Mitgliedern des Haushalts — ohne Unterlagen-/Kalender-Verweise, mit Lese-Protokoll (10.10.).'),
  'gesundheit/koerper': r('GET,PATCH', 'person', 'Körper-Profil (Art. 9) NUR der Person selbst (personStreng, kein ?fuer, Dienstweg 403) — auch bei geteilter Gesundheit nie für andere; Schreiben nur mit Einwilligung (a), Stand/409 (08.10., Fragebogen Teil 3).'),
  'state/haut': r('GET,PUT', 'person', 'Haut-Log je Person (Art. 9); fremde nur mit Freigabe.'),
  'gesundheit/alltag': r('GET,PATCH', 'person', 'Schlaf-Hilfe, Tages-Check, Essen & Trinken (Art. 9) NUR der Person selbst (personStreng, kein ?fuer, Dienstweg 403) — Einstellungen + Rechnung aus den EIGENEN Werten; Rechnung und Einstellen nur mit Einwilligung (a), Ausschalten immer, Stand/409 (09.10.).'),
  // Ankommen (29.11., private App): die eigene Spur des geführten ersten Starts (`ankommen--<person>`, nur Kennungen + Zeitpunkte).
  'ankommen': { ...r('GET,POST', 'person', 'Ankommen (29.11.): die EIGENE Spur des geführten ersten Starts der privaten App (`ankommen--<person>`, nur Kennung + Zeitpunkt; Schritt „instanz“ nur Inhaber) — nur die Person selbst (personStreng, kein ?fuer, Dienstweg 403).'), arten: ['voll', 'privat'] },
  'planung/routinen-person': r('GET,PATCH,POST', 'person', 'Routinen 2 (10.10.): die EIGENE Einstellung „Erinnerungen auch aufs Handy“ (`routinen-person--<person>`, einschalten nur mit Einwilligung (a)) und der Abgleich der eigenen Routinen-Blöcke im Kalender — nur die Person selbst (personStreng, kein ?fuer, Dienstweg 403).'),
  'state/health': r('GET,PUT,PATCH', 'person','Gesundheits-Log je Person (Art. 9); fremde nur mit Freigabe. PATCH = eine Routine an einem Tag abhaken (nur die eigene Person, in einer Sperre, 09.10.).'),
  'state/journal': r('GET,PUT,PATCH', 'person', 'Journal je Person (Art. 9); fremde nur mit Freigabe.'),
  'state/streak': r('GET,PUT', 'person', 'Serien je Person; fremde nur mit Freigabe.'),
  'state/vitals': r('GET,PUT', 'person', 'Vitalwerte je Person (Art. 9); fremde nur mit Freigabe.'),
  'sport': r('GET,PUT', 'person', 'Sport je Person (personStreng, 401).'),
  'sport/kalender': r('POST', 'person', 'Eine geplante Einheit der EIGENEN Person als Block in den eigenen Kalender — nur per Klick (Dienstweg 403), über blockAnlegen (personStreng).'),
  'import/whoop': r('GET,POST', 'inhaber', 'Whoop-Export des Inhabers.'),
  // WHOOP je Person (08.10., lib/whoop/*): Verbindung verwaltet nur die Person selbst (eigenePerson; Dienstweg 403), nie Tokens in Antworten.
  'whoop/status': r('GET', 'person', 'Stand der EIGENEN WHOOP-Verbindung (maskiert, nie Token/Kennung) + eigene letzte Werte mit Lese-Protokoll (eigenePerson).'),
  'whoop/verbinden': r('POST', 'person', 'Eigene WHOOP-Anmeldung starten (state je Person) — nur mit Einwilligung (a) Gesundheit (eigenePerson).'),
  'whoop/rueckruf': r('GET', 'person', 'Rückruf der eigenen WHOOP-Anmeldung — state gehört der Person der Sitzung (eigenePerson).'),
  'whoop/trennen': r('POST', 'person', 'Eigene WHOOP-Verbindung trennen: Widerruf bei WHOOP, Bestand + Spiegel weg (eigenePerson).'),
  'whoop/abgleich': r('POST', 'person', 'Eigene Werte jetzt abgleichen — nur mit Einwilligung (a) (eigenePerson).'),
  'whoop/webhook': r('POST', 'offen', 'Webhook von WHOOP — offen, aber selbst geprüft: nur mit gültiger X-WHOOP-Signature (HMAC-SHA256 über Zeitstempel + Rohkörper, Client Secret, zeitkonstant), Körper ≤ 64 KB, gedrosselt, idempotent (trace_id), nur bekannte WHOOP-Kennungen; ohne Einrichtung 404; liefert nie Daten.'),
  'brevo/webhook': r('POST', 'offen', 'Webhook „Deal geändert“ von Brevo (Paket C, 13.11.) — offen, aber selbst geprüft: nur mit Authorization: Bearer <BREVO_WEBHOOK_TOKEN> (≥ 24 Zeichen, zeitkonstant), Körper ≤ 64 KB, gedrosselt; aus dem Körper zählt nur die Deal-Kennung (Pull-Back aus der API); ohne Einrichtung 404; liefert nie Daten.'),
  'brevo/rueckmeldung': r('POST', 'offen', 'Rückmeldungen von Brevo zu versendeten Mails (13.11.: zugestellt, geöffnet, geklickt, Rückläufer, Spam, Abmeldung) — offen, aber selbst geprüft: nur mit Authorization: Bearer bzw. X-Make-Brevo-Token = BREVO_WEBHOOK_TOKEN (≥ 24 Zeichen, zeitkonstant), Körper ≤ 1 MB (Bündel bis 1.000), gedrosselt; ohne Einrichtung 404; handelt für niemanden, liefert nie Daten.'),
  'ernaehrung/bild': r('GET,POST,DELETE', 'haushalt', 'Gerichte-Fotos des Haushalts.'),
  'ernaehrung/rezept': r('POST', 'haushalt', 'Rezept-Agent für den Haushalt.'),
  'ernaehrung/vorschlag': r('GET,POST', 'haushalt', 'Wochen-Essensvorschlag des Haushalts.'),
  'state/ernaehrung': r('GET,PUT,PATCH', 'haushalt', 'Ernährungs-Bestand des Haushalts.'),
  'familie': r('GET,PATCH', 'haushalt', 'Familie & Partnerschaft — Bestand je Haushalt (`familie--<haushalt>`), streng über haushaltVon.', 'haushaltVon'),
  'familie/chat': r('GET,POST', 'haushalt', 'Chat zu zweit (28.11.) — `paar-chat--<haushalt>`, streng über haushaltVon, Dienstweg 403; nur eigene Nachrichten ändern/entfernen (`chatAnwenden`); GET `?warte=` wartet höchstens 25 s auf Neues (lesen, schreibt nie).', 'haushaltVon'),
  'familie/start': r('GET,POST', 'haushalt', '„Euer Start“ (28.11., nur Instanz-Art privat, sonst 404) — `paar-start--<haushalt>` (nur Zeitpunkte), streng über haushaltVon; Stand aus der Sicht der Person (`familieFuerPerson`), Rituale/Date/Funktionen schreibt die Karte über PATCH /api/familie.', 'haushaltVon'),
  // paar-rhythmus (28.11.)
  'familie/monats-check': r('GET,POST', 'haushalt', 'Monats-Check-up zu zweit (28.11.) — `monats-check--<haushalt>`, streng über haushaltVon; Antworten der anderen Person erst nach den eigenen (`monatFuerPerson`).', 'haushaltVon'),
  // Ziele & Zukunft (29.11., Private App Etappe C)
  'familie/zukunft': r('GET,PATCH', 'haushalt', 'Ziele & Zukunft zu zweit (29.11.) — `paar-zukunft--<haushalt>` (Zielkarten, Traumkarten, Grenzkarte, Woher wir kommen, Briefe), streng über haushaltVon; EINE Filterstelle `zukunftFuerPerson` (persönliche Ziele anderer nur geteilt, Traum-Entwürfe anderer nie, versiegelte Briefe ohne Text), Stand/409, 413, bauPruefen.', 'haushaltVon'),
  'familie/zukunft/bild': r('GET,POST,DELETE', 'haushalt', 'Eigene Fotos der Traumkarten (29.11.) — verschlüsselt in der Bild-Ablage (`traumkarten-bilder`), streng über haushaltVon; lesen nur an einer Karte, die die Person sieht (sonst 404), ≤ 2 MB (413), Typ an den ersten Bytes.', 'haushaltVon'),
  'familie/runde': r('GET,PATCH', 'haushalt', 'Familienrunde (29.11.) — `familienrunde--<haushalt>` (Highlight + Wunsch je Person am Tisch, als Praxis gekennzeichnet), streng über haushaltVon; Stand/409, 413; keine Zahlen, nie in Paarfragen/Index/KI.', 'haushaltVon'),
  'familie/rhythmus': r('GET', 'haushalt', 'Unser Rhythmus + Unser Jahr (28.11.) — nur lesen, abgeleitet aus der Sicht `familieFuerPerson` (nur geteilte Einträge im Rückblick), streng über haushaltVon.', 'haushaltVon'),
  'familie/wochen-check': r('GET,POST', 'haushalt', 'Wochen-Check zu zweit (28.11.) — `wochen-check--<haushalt>`, streng über haushaltVon; Eintrag der anderen Person erst nach dem eigenen, Gesundheit/Sport nur geteilt (`wocheFuerPerson`), schreiben Gesundheit nur mit Einwilligung (a).', 'haushaltVon'),
  'familie/reden': r('GET,POST', 'haushalt', 'Raum „Reden“ (30.11.) — `paar-reden--<haushalt>`, streng über haushaltVon, Dienstweg 403; EINE Filterstelle `redenFuerPerson` (Anfragen/Runden nur für Beteiligte), Regeln/Redezeit gelten erst mit Zustimmung aller, Änderungen mit Stand/409, Grenzen 413, bauPruefen; Glocke ohne Inhalt.', 'haushaltVon'),
  'familie/reden/aufnahme': r('POST,DELETE', 'haushalt', 'Raum „Reden“ › „Maki hört zu“ (30.11.) — streng über haushaltVon, Dienstweg 403; Ton nur, wenn BEIDE der Runde zugestimmt haben, die Runde läuft, keine Pause und genau dieses Gerät aufnimmt; Abschrift auf dem Server (whisper.cpp), Ton sofort gelöscht, Text nur bis zu Makis Vorschlägen (`paar-reden-abschrift--<haushalt>`); Antwort ohne Text.', 'haushaltVon'),
  'familie/reden/maki': r('POST', 'haushalt', 'Raum „Reden“ › Maki (30.11.) — streng über haushaltVon, Dienstweg 403, modellSchranke; sanfter Einstieg wird nicht gespeichert; Zusammenfassung nur mit Zustimmung beider, pseudonymisiert, Vorschläge brauchen die Freigabe beider, Abschrift danach gelöscht.', 'haushaltVon'),
  'familie/gespraeche': r('GET,POST', 'haushalt', 'Gespräche zu zweit (29.11.) — `paar-gespraeche--<haushalt>`, streng über haushaltVon, Dienstweg 403; liest die Familie nur (Sicht `familieFuerPerson`); Antwort-Schritt erst nach dem eigenen Aufdecken, fremde Reaktionen/ungeteilte Phasen und Reflexionen nie (`gespraecheFuerPerson`); Änderungen mit Stand/409, Grenzen 413.', 'haushaltVon'),
  'familie/spiele': r('GET,POST', 'haushalt', 'Maki spielt mit uns (28.11.) — Spiele je Haushalt (`maki-spiele--<haushalt>`), streng über haushaltVon; Wahl der anderen Person erst nach dem eigenen Eintrag (spieleFuerPerson); Inhalte erfindet Maki über das KI-Tor ohne Daten des Haushalts.', 'haushaltVon'),
  'kapazitaet': r('GET,PATCH', 'haushalt', 'Kapazität des Haushalts; Gesundheit nur mit Einwilligung (S2).'),
  // Business-frei (08.10., Lücke 7): eigener Arbeitsrahmen — nur die Person selbst; über andere nur ja/nein (volle Mitglieder „bis“).
  'arbeitsrahmen': r('GET,PUT', 'person', 'Eigene Business-freie Zeiten (Familie + eigene Ergänzung `arbeitsrahmen--<person>`) — nur die Person selbst im Haushalt (eigenePerson, Dienstweg 403), keine Personen-Parameter; über andere Konten nur ja/nein, Konten mit finanzRecht „business“ nie Zeiten.'),

  // ── Finanzen ────────────────────────────────────────────────────────────────────────────────────────────────
  'beleg': r('POST', 'finanz-privat', 'Beleg lesen (KI) mit Kategorien aus den Buchungen der Instanz — Privatzugang im Inhaber-Haushalt.'),
  'beleg/uebernehmen': r('POST', 'finanz-privat', 'Schreibt Buchung bzw. Rechnung in die gemeinsamen Finanzbestände — Privatzugang im Inhaber-Haushalt.'),
  // 02.11. (Buchhaltung, L5): Business-Konten sehen und ändern die Buchungen der Business-Gesellschaften (serverseitig gefiltert, Schreiben außerhalb → 403);
  // der Voll-Ersatz (PUT) bleibt dem vollen Privatzugang.
  'state/buchungen': rm({ GET: 'finanz-business', PATCH: 'finanz-business', PUT: 'finanz-privat' }, 'Bank-Buchungen (Bestand `buchungen`, inkl. alter privater Zeilen) im Haushalt des Inhabers; Sicht aus dem Konto (planZugangVon): „nur Business“ bekommt/ändert nur Buchungen der Business-Gesellschaften, nie eine private; Einzeländerungen (Op `teil`) mit Stand (409); PUT (ganze Liste) nur voller Privatzugang.'),
  'finanzen/buchhaltung': r('GET,POST', 'finanz-business', 'Buchhaltung der Business-Buchungen: Regeln „Empfänger/Zweck → Kategorie“ je Gesellschaft (`buchungs-regeln--<haushalt>`), rückwirkend nur mit Vorschau + Klick (Hand gewinnt), Vorschläge Entnahme/Einlage statt Umbuchung und Zahlung ↔ Rechnung; Sicht aus dem Konto (Business nur Business-Gesellschaften, Privat-Seiten nur voller Zugang), Dienstweg 403.'),
  'finanzen/buchhaltung/export': r('GET', 'finanz-business', 'CSV der Buchungen einer Gesellschaft und eines Zeitraums (IBAN maskiert, Formel-Anfänge neutralisiert) — nur Gesellschaften der Sicht aus dem Konto, Dienstweg 403, Lese-Protokoll.'),
  'state/liquiplan': r('GET,PUT,PATCH', 'finanz-privat', 'Liquiditätsplan inkl. privater Posten — nur Haushaltsmitglieder ohne finanzRecht business.'),
  'state/finanzplan': r('GET,PUT,PATCH', 'finanz-privat', 'Finanzplan-Altweg (Firmen inkl. Privatkonto, Rechnungen) — Business-Sicht gibt es über /api/finanzplan.', undefined, 'Erststart (leerer Bestand → Startgerüst) und einmaliger Nachzug neuer Abschnitte (Produkte, Uhrwerk) — idempotent.'),
  'state/finance': r('GET,PUT,PATCH', 'haushalt', 'Controlling (Business-Ist) des Haushalts.'),
  'state/grundlage': r('GET,PUT', 'haushalt', 'Finanz-Grundlage — Privates wird beim Lesen herausgenommen.'),
  // Rechnungen schreiben mit PDF (08.10.): Konto mit Haushalt des Inhabers; `finanzRecht: 'business'` sieht/schreibt nur Business-Gesellschaften.
  'rechnung': r('GET,POST', 'finanz-business', 'Rechnungen mit Positionen und PDF (Entwurf, Stellen mit lückenloser Nummer, Stornorechnung, Mahnvorschläge, PDF-Download) im Finanzplan des Haushalts des Inhabers; Sicht aus dem Konto (planZugangVon) — Business-Konten nur Business-Gesellschaften (serverseitig gefiltert, fremde → 403/404); Stellen/Storno/Mahnung nie über den Dienstweg (403).'),
  'finanzplan': r('GET,PATCH', 'finanz-business', 'Finanzplanung je Haushalt mit Sicht aus dem Konto (Privat für business-Konten serverseitig gefiltert); Business-Sicht schreibt nur Business-Pfade und nie den privaten Teil (403, lib/finanzen/plan/business-schreiben.ts), Kennzahlen je Bereich mit dessen Arbeitsplan.'),
  'finanzplan/import': r('POST', 'finanz-privat', 'Import in die Finanzplanung des eigenen Haushalts — nur voller Zugang.'),
  'finanzplan/vorschlaege': r('GET', 'finanz-business', 'Vorschläge aus dem CRM (Produktkatalog, Ist-Basis, Szenarien je Produkt) für die Finanzplanung des eigenen Haushalts — Sicht aus dem Konto wie /api/finanzplan (19.10., Rundgang A5): „nur Business“ bzw. ?sicht=business bekommt nur, was die Business-Planung trägt (keine Produkte/Mandate/Deals der Selbstständigkeit, Szenarien aus dem gefilterten Dokument).'),
  // Konten-Register (08.10.): EIN Ort für Konten und Kontostände. Sicht aus dem Konto wie die Finanzplanung (`wirksameSicht`): „nur Business“ und der
  // Business-Bereich bekommen nur Konten der Business-Gesellschaften, schreiben auf andere → 403; Dienstweg → 403 (ein Mensch trägt ein).
  'finanzen/konten': r('GET,POST', 'finanz-business', 'Konten-Register je Haushalt (Konto → Gesellschaft/privat/gemeinsam, Stände mit Datum, IBAN nur maskiert) mit Sicht aus dem Konto; Privat/gemeinsam nur volle Mitglieder, Schreiben außerhalb der Sicht 403, Dienstweg 403, Stand je Konto (409), Übernahme nur mit Vorschau-Kennung.'),
  'finanzen/konten/auszug': r('GET,POST', 'finanz-business', 'Kontoauszug (CAMT.053/CSV) einem Konto des Registers zuordnen: Saldo als Stand (quelle bank), Umsätze als Buchungen (Haushalt bzw. Business mit ort) — Vorschau schreibt nichts, Übernehmen nur mit der Vorschau-Kennung (409), Rückgängig nur Unverändertes; Sicht aus dem Konto (Business nur Business-Konten, sonst 403), Dienstweg 403; die Datei wird nie gespeichert.'),
  'finanzchef': r('GET,POST', 'haushalt', 'Head of Finance: Business der Instanz für den Haushalt; Haushaltsteil zusätzlich über haushaltVon.'),
  'haushalt': r('GET,PATCH', 'finanz-privat', 'Haushaltsfinanzen je Haushalt.'),
  'haushalt/aktion': r('POST', 'finanz-privat', 'Aktionen in den Haushaltsfinanzen je Haushalt.'),
  'haushalt/pruefliste': r('GET,POST', 'finanz-privat', 'Entflechtung Business ↔ Haushalt — vergleicht mit den gemeinsamen Beständen, darum nur der Inhaber-Haushalt.'),
  'haushalt/sparziele': r('GET,PATCH', 'finanz-privat', 'Sparziele zu zweit (28.11.) — `sparziele--<haushalt>`, nur private Haushaltsfinanzen (privatFinanzZugang: Konto „nur Business“ und fremder Haushalt 403); PATCH mit Stand je Eintrag (409), Grenzen 413, Bau-Kennung.'),
  'haushalt/sicherung': r('GET', 'finanz-privat', 'Sicherung der Haushaltsfinanzen je Haushalt.'),
  'haushalt/umzug': r('GET,POST', 'finanz-privat', 'Umzug der Haushaltsfinanzen je Haushalt.'),
  'privat': r('GET,POST', 'finanz-privat', 'Privat-Finanzen je Haushalt.'),
  'privat/abschluss': r('GET,POST', 'finanz-privat', 'Monatsabschluss der Privat-Einheiten (Selbstständigkeit) im gemeinsamen Bestand business-abschluesse — Privatzugang im Inhaber-Haushalt; nur Firmen des Privat-Bereichs (Business-Gesellschaft → 400), der Business-Index umgekehrt; Einfügen aus Excel/BWA (tabelle_*) nur von Hand, Dienstweg 403.'),
  'steuern': r('GET,POST', 'haushalt', 'Steuerfristen der Firmen des Haushalts; seit 05.10. mit Bereichs-Sicht: ?space=business oder finanzRecht business → nur die Business-Gesellschaften (Selbstständigkeit und Privat serverseitig gefiltert, Schreiben darauf 403).'),
  'business/eroeffnung': r('GET,POST', 'haushalt', '0-Punkt (Eröffnung) je Business-Gesellschaft (Bestand business-eroeffnung, Historie) — Haushalt des Inhabers wie der Business-Index; schreiben nur Personen mit Finanzrecht (Inhaber/Konto mit Haushalt), nie Dienstweg/Manni; Privat-Einheit → 400; offene Posten einfügen und „bezahlt am“ = neue Fassung (Stand/409).'),
  'business': r('GET,POST', 'haushalt', 'Business-Index des Haushalts — Monatsabschlüsse/Einstellungen nur der Business-Gesellschaften (eine Privat-Einheit → 400; deren Abschluss: /api/privat/abschluss); Einfügen aus Excel/BWA (tabelle_*) nur von Hand, Dienstweg 403.'),
  'controlling/analyse': r('POST', 'haushalt', 'Controlling-Agent über das Business des Haushalts.'),
  'gesellschaften': r('GET,POST,PATCH', 'haushalt', 'Gesellschafts-Register des Haushalts.'),
  'gesellschaften/unterlagen': r('GET,POST', 'haushalt', 'Unterlagen im Gesellschafts-Register.'),
  'gesellschaften/schild': r('GET,PATCH', 'haushalt', 'Unternehmen › Schild: Pflichtdokumente, Pflichten, Risiken, Marken/Domains/Versicherungen der Business-Gesellschaften des Haushalts.'),
  'gesellschaften/beschluesse': r('GET,POST', 'haushalt', 'Unternehmen › Beschlüsse & Satzung: Beschluss-Buch als PDF, Vorschlag aus einer Unterlage (Regelwerk ohne Modell), Folgen eines Beschlusses lesen bzw. (POST, nur per Sitzung) als Vorschläge in den Stapel; geschrieben wird das Buch über das Register. Zugang wie das Register.'),
  'gesellschaften/recht': r('GET,POST', 'haushalt', 'Head of Recht: letzter Wochen-Check, vorbereitete Risikorunden, Recht-Check jetzt (nur lesen) und Anwalts-Mappe auf Knopfdruck (POST, nur per Sitzung, PDF in die verschlüsselte Ablage — verschickt nichts); Zugang wie das Schild (Haushalt des Inhabers, voller Haushaltszugang).'),
  'crm/gesellschaften': r('GET,POST,PATCH,DELETE', 'haushalt', 'Gesellschaften-Register (CRM-Sicht) des Haushalts.'),

  // ── Kartei, Netzwerk, Markttraktion ────────────────────────────────────────────────────────────────────────
  'state/kontakte': r('GET,PATCH', 'haushalt', 'Kartei des Haushalts (K1).'),
  'state/netzwerk': r('GET,PUT,PATCH', 'haushalt', 'Netzwerk-Bestand des Haushalts (K1).'),
  'state/stammdaten': r('GET,PATCH', 'haushalt', 'Stammdaten der Kartei (K1); seit 08.10. spät Steuer-ID/SV-Nummer/IBAN nur für die Person selbst (Server), Schreiben nur als Einzeländerung mit Stand (PATCH, Person nötig).'),
  'state/aenderungen': rm({ GET: 'haushalt', POST: 'offen' }, 'Änderungsprotokoll der Kartei; POST antwortet nur noch 405 (schreibt nichts).'),
  'team': r('GET,PATCH', 'haushalt', 'Team aus den Daten des Haushalts.'),
  'team/crm': r('GET,POST', 'haushalt', 'Kontakte & Deals für Team-Konten (13.11. spät): nur operative Konten mit Modul „crm“ per Sitzung (sonst 403), gefiltert auf die freigegebenen Gesellschaften (lib/crm/team-sicht.ts); POST schreibt über die vorhandenen Wege, Unsichtbares → 403, kein Löschen.'),
  'team/angebot': r('GET,POST', 'haushalt', 'Angebote & Verträge für Team-Konten (14.11.): nur operative Konten mit Modul „crm“ per Sitzung (sonst 403), Sicht lib/crm/team-angebot.ts (Gesellschaft + Kontakt/Firma der Freigabe); Katalog zum Listenpreis stellen/senden, Abweichung → 409 bis zur Freigabe; Freigaben entscheiden nur /api/crm/angebot; P5: Vertrag fertigstellen nur aus einem angenommenen Angebot ohne Abweichung bzw. mit gültiger Freigabe (sonst 409 + Glocke an die Inhaber, Art. 18 → 409), Unterschrift hochladen (multipart, ≤ 15 MB) nur in der Sicht; Dienstweg 403, bauPruefen.'),
  'team/vorschlaege': r('GET,POST', 'inhaber', 'Team-Vorschläge (14.11., M8): „+ Person“ eines Team-Kontos traf eine vorhandene Person außerhalb seiner Freigabe — die Eingabe liegt als Vorschlag (team-vorschlaege--<haushalt>); lesen und entscheiden (anhängen · Person dem Team-Konto zuordnen · verwerfen) nur ein Inhaber per eigener Sitzung (istInhaber + personDerSitzung, Dienstweg/Team-Konten 403), bauPruefen.'),
  'netzwerken': r('GET,POST', 'haushalt', 'Netzwerken (Events, Karten) des Haushalts.'),
  'netzwerken/karten': r('GET,PATCH', 'haushalt', 'Visitenkarten je Haushalt (streng über haushaltVon; für andere nur der Inhaber).', 'haushaltVon'),
  'state/kunden': r('GET,PUT,PATCH', MT, 'Kunden der Markttraktion (Kartei-Tor).'),
  'state/prospects': r('GET,PUT,PATCH', MT, 'Prospects der Markttraktion (Kartei-Tor); PATCH = Einzeländerungen mit Stand (Browser), PUT nur der Prospect-Agent.'),
  'prospecting/score': r('POST', MT, 'KI-Qualifizierung eines Prospects; auch als Systemlauf (Manni-Agent).'),
  'outreach': r('POST', MT, 'Erstansprache-Entwurf (KI); auch als Systemlauf.'),
  'content': r('GET,POST,DELETE', MT, 'Content-Entwürfe (Marketing); POST auch als Systemlauf.'),
  'crm/aktivitaet': r('POST', MT, 'Aktivität an einem Kontakt.'),
  'crm/anfrage': r('GET,POST', MT, 'Anfragen.'),
  'crm/angebot': r('GET,POST', MT, 'Angebote: entstehen hier (stellen = Nummer, PDF, SHA-256), versendet über Brevo per Klick (brevo-senden, Absender MAKE Innovation, genau das PDF; Dienstweg 403, Werbesperre Rückfrage, Art. 18 409).'),
  // Vertrieb › Verträge (01.11.): Bestände je Haushalt (`businessHaushaltVon`); Dienstweg stellt nie fertig, vermerkt nie „versendet“/„unterschrieben“.
  'vertraege': r('GET,POST', 'haushalt', 'Vertrieb › Verträge: Entwürfe aus Vorlagen, fertigstellen (Nummer, PDF als Beleg), Version, Status, per Mail aus einem eigenen Business-Postfach oder über Brevo (brevo-senden, Absender MAKE Innovation, genau das PDF) senden, Darlehen in die Finanzen übernehmen (Rechte der Finanzplanung, private Seite nur mit Privatzugang), Karte „Darlehen“ (?darlehen=) — Haushalt des Inhabers; „nur Business“ nur Entwürfe; Dienstweg nie fertigstellen/senden/Brevo/Status/Finanzen (403).'),
  'vertraege/vorlagen': r('GET,POST', 'haushalt', 'Unternehmen › Verträge › Vorlagen: lesen im Haushalt, schreiben nur volle Mitglieder per Sitzung (Dienstweg 403).'),
  'vertraege/vorlagen/sammel': r('POST', 'person', 'Sammel-Import von Vorlagen aus einer JSON-Datei: Vorschau schreibt nichts, Übernahme legt nur neue an (nie überschreiben, ungeprüft) — nur Inhaber oder volle Mitglieder per Sitzung (02.11., personDerSitzung + darfSteuern; Dienstweg 403).'),
  'vertraege/import': r('POST', 'haushalt', 'Import-Vorschau einer Vorlage aus DOCX/PDF/Text — liest nur, schreibt nichts; volle Mitglieder per Sitzung.'),
  'vertraege/unterschrift': r('POST', 'haushalt', 'Unterschriebenes PDF hochladen → Beleg, Mandat, Register-Eintrag mit Fristen; nur per Sitzung (Dienstweg 403).'),
  'crm/formulare': r('GET,POST', MT, 'Formulare › „Angebot anfordern“ (25.10.): Anfordern jede Person im Haushalt (auch „nur Business“), nur per Sitzung; Links, Einstellungen, Freigabe und alle Eingänge: wer Vertrieb steuern darf (Inhaber oder volles Mitglied des Haushalts, 02.11., `darfSteuern`), sonst nur die eigenen Eingänge (serverseitig).'),
  'crm/funde': r('GET,POST', MT, 'Kampagne „Homepage“ (30.10., lib/funde): Funde, Einstellungen, Fund von Hand, verwerfen, nachsenden — nur per Sitzung (Dienstweg 403); Einrichten, Einstellungen, „eigenes Risiko“ und Lauf: Inhaber oder volles Mitglied des Haushalts (02.11., `darfSteuern`). Übernommen wird über den Manni-Stapel (Art `fund`).'),
  'crm/funde/vorschau': r('GET', MT, 'Interne Vorschau eines Funds als HTML (ohne Skripte, maskiert, noindex) — der öffentliche Link /vorschau/<token> entsteht erst bei der Freigabe.'),
  'crm/ansprechen': r('GET', MT, 'Wen heute ansprechen.'),
  'crm/bestand': r('GET,PATCH', MT, 'CRM-Bestand.'),
  'crm/dateien': r('GET,POST,PATCH,DELETE', MT, 'Dateien an Kontakten/Firmen.'),
  'crm/datenschutz': r('GET,POST', MT, 'Art. 15/17 für CRM-Personen.'),
  'crm/deal': r('POST', MT, 'Deals.'),
  'crm/dubletten': r('GET,POST', MT, 'Dubletten.'),
  'crm/entwurf': r('POST', MT, 'Entwurf (KI) für einen Kontakt.'),
  'crm/events': r('GET,POST', MT, 'Events.'),
  'crm/export': r('GET', MT, 'Export.'),
  'crm/firma-archiv': r('POST', MT, 'Firmen-Zusammenführung zurücknehmen — Inhaber oder volles Mitglied des Haushalts (02.11., `darfSteuern`).'),
  'crm/followup': r('GET,POST', MT, 'Follow-ups.'),
  'crm/heute': r('GET', MT, 'CRM heute.'),
  'crm/import': r('GET,POST', MT, 'Import.'),
  'crm/kampagnen': r('GET,POST', MT, 'Kampagnen.'),
  'crm/kampagnen/motor': r('GET,POST', MT, 'Kampagnen-Motor (31.10., lib/crm/kampagnen-motor.ts): Sequenz je Ziel, Mail-Stapel, Druckliste — lesen im Haushalt; Freigabe (EIN Klick je Stapel), Bearbeiten, Verwerfen nur per Sitzung (Dienstweg/Manni 403, Bau-Kennung); Versand-Einstellungen, seit 23.12. auch Reihe setzen (`sequenz`, mit optionalem Stand → 409) und Ziel stoppen: Inhaber oder volles Mitglied des Haushalts (02.11., `darfSteuern`; „nur Business“ 403). Gesendet wird im Takt im Namen der freigebenden Person.'),
  // Restpunkte (24.10.): Playbooks und Event-Vorlagen je Haushalt bearbeiten — nur Abweichungen und eigene Kopien; Rechtshinweise bleiben fest im Code.
  'crm/vorlagen': r('GET,POST', MT, 'Playbooks und Event-Vorlagen (24.10.): GET die wirksamen Vorlagen des Haushalts mit Vorgabe, Stand und UWG-Hinweisen (Lesen schreibt nie); POST speichern/kopieren/zurück auf Standard/löschen eigener — nur eine angemeldete Person des Haushalts mit Bau-Kennung (Dienstweg 403), Stand/409, ungültig 400, zu groß 413.'),
  'crm/kennungen-umzug': r('POST', MT, 'Kennungen umziehen — Inhaber oder volles Mitglied des Haushalts (02.11., `darfSteuern`).'),
  'crm/kontakt-frage': r('GET,POST', MT, 'Frage an einen Kontakt (KI).'),
  'crm/lead': r('GET,POST', MT, 'Leads.'),
  'crm/liquiplan': r('GET,POST', MT, 'Mandat → Liquiditätsplan (Schnittstelle Markttraktion ↔ Finanzen). POST mit Bau-Kennung; `mandat-beenden` nur von Hand (Dienstweg 403) und mit dem Stand des Mandats (409).'),
  'crm/mandat-wahl': r('GET', MT, 'Mandatswahl.'),
  'crm/marketing': r('GET,POST', MT, 'Marketing.'),
  'crm/netzwerk': r('GET,POST', MT, 'Netzwerk im CRM.'),
  // Daten-Assistent B9 c (09.10.): Vorschau schreibt nichts, Übernehmen nur mit der Vorschau-Kennung (409), Rückgängig nur Unverändertes;
  // GET liefert nur Kennungen/Anzahlen der Einfügungen. Schreiben nur von Hand (Dienstweg 403).
  'crm/mandate-tabelle': r('GET,POST', MT, 'Mandate aus Excel/CSV einfügen: Firmen über den EINEN Weg (firmaSichern), Mandate über den CRM-Schreibweg; Vorschau → Übernehmen (Vorschau-Kennung, 409) → Rückgängig (nur Unverändertes); nur von Hand.'),
  'crm/person': r('POST', MT, 'EIN Weg „Person anlegen“ (Kartei, Firmenkarte, + Aktivität, Prospecting, Make.One-Abend; Woche 2 · 1.8) — nur von Hand.'),
  // Produkte & Mandate · Produkt-Import (P4, 19.10.): Vorschau schreibt nie; Übernehmen über den CRM-Schreibweg (Stand, Prüfen, Regeln) in EINER Sperre,
  // Abläufe über den Fulfillment-Weg. Dienstweg nur MIT Person des Haushalts (Import im Namen einer Person), Konto „nur Business“ darf (Business).
  'crm/produkte/import': r('POST', 'haushalt', 'Produkt-Import (Karten als JSON oder Tabelle): Vorschau neu/ändert/gleich/Fehler, dann anlegen bzw. Teil-Merge — nur Haushalt des Inhabers, Grenzen 413.'),
  'crm/scoring': r('GET,PATCH', MT, 'Lead-Scoring.'),
  'crm/followup-regel': r('GET,POST', MT, 'Follow-up-Regeln (19.12.): GET = die EIGENEN Regeln der Person (Kennungen, Daten, Zustände, eigener Betreff — nie Mailtext, nie Regeln anderer) und der Stand des Instanz-Schalters; POST `abbrechen` nur die eigene Regel, `schalter` („Automatische Follow-ups“, Vorgabe AUS) nur ein Inhaber aus seiner Sitzung (Dienstweg 403). Angelegt wird eine Regel NUR über die Karte im Freigabe-Stapel, gesendet nur vom Takt.'),
  'crm/einwaende': r('GET,PATCH', MT, 'Eigene Einwand-Antworten der Vertriebsunterlage (nur eigene Sätze, Stand/409, 413).'),
  'social': r('GET,PATCH,POST', MT, 'Markttraktion › Social (26.10.): Kanäle, Serienformate, Folgen, Messungen, Prüfung + Leitplanken-Entscheidung, Analyse, Automatik; POST = Kennzahlen-Import (erst Vorschau), Entwürfe auf Knopfdruck, Verbinden/Trennen. Business; Schreiben nur per Sitzung (Dienstweg 403). Veröffentlicht selbst nichts — das macht der Takt nach den Leitplanken. GET `?nur=zaehler` (02.11.): nur die Zahl der Folgen zur Freigabe in den Kanälen der Person.'),
  'social/community': r('GET,POST', MT, 'Kommentare und DMs von Instagram (28.10.): Fäden der sichtbaren Kanäle; Antworten nur per Klick (Not-Aus, Tageslimits, Personenmarke nur die Person, DM nur im 24-h-Fenster), Manni-Vorschlag mit gekapseltem Text Dritter. Schreiben nur per Sitzung (Dienstweg 403). Lese-Protokoll „social“ (31.10.).'),
  'social/werkstatt': r('GET,POST', MT, 'Reel-Werkstatt (28.10.): Aufträge aus Medien der Business-Ablage schneiden, Untertitel (lokal, whisper.cpp), KI-Schnittvorschlag, Rendern (ffmpeg) — Ergebnis = neues Medium, raus erst nach Freigabe eines Menschen. Sicht wie Social; Schreiben nur per Sitzung (Dienstweg 403), Stand/409.'),
  'social/medien/[token]': r('GET', 'offen', 'Instagram holt ein Bild/Video eines Beitrags selbst ab (Content Publishing verlangt eine öffentliche Adresse) — offen, aber eng: 128-Bit-Token je Versuch (nur Fingerabdruck gespeichert), gilt 60 Min., liefert nur EIN Medium, solange es für „Social Media“ freigegeben ist; gleiche 404 für jede Fehlerart, gedrosselt; handelt für niemanden, nie Metadaten.'),
  'social/instagram/rueckruf': r('GET', 'person', 'Rückruf der eigenen Instagram-Anmeldung (Professional-Konto) für einen Social-Kanal — state gehört der Person der Sitzung (eigenePerson), Personenmarke nur die Person selbst.'),
  'social/linkedin/rueckruf': r('GET', 'person', 'Rückruf der eigenen LinkedIn-Anmeldung für einen Social-Kanal — state gehört der Person der Sitzung (eigenePerson), Personenmarke nur die Person selbst.'),
  'crm/planung': r('GET,PATCH', MT, 'Markttraktion-Planung (10.10., seit 22.10. Hub-Punkt „Planung“ unter Steuerung): Leadkanäle, Kreislauf, Umsatzziele, Challenges — Business; Schreiben nur per Sitzung (Dienstweg 403).'),
  // Produkte & Mandate · Leistungstreppe (10.10.): Treppe, Kundenreise, Zielbild, Roadmap, Positionierung, Fortschritt je Mandat — Business; Schreiben nur per Sitzung.
  'crm/treppe': r('GET,PATCH', MT, 'Leistungstreppe (Produkte & Mandate, 10.10.): Stufen, Kundenreise, Zielbild, Roadmap, Positionierung, Fortschritt je Mandat — Business; Schreiben nur per Sitzung (Dienstweg 403), Stand/409.'),
  'crm/treppe/dokument': r('POST', MT, '„Aus Dokument übernehmen“ (10.10.): der Head of Sales liest ein Dokument (KI über askText, Text als fremd()) und legt einen Vorschlag in den Freigabe-Stapel — die Datei wird nicht gespeichert; nur per Sitzung.'),
  'crm/treppe/report': r('GET,POST', MT, 'Fortschritts-Report (10.10.): PDF am Mandat ablegen + Mail-Vorlage/KI-Entwurf (kein Versand — gesendet wird über /api/inbox/senden per Klick); GET nur das Report-PDF; nur per Sitzung.'),
  'crm/signale': r('GET,POST', MT, 'Signale.'),
  'crm/stammdaten': r('GET,POST', MT, 'CRM-Stammdaten.', undefined, 'Idempotenter Nachtrag fehlender Verarbeitungen ins Verzeichnis (Art. 30) — schreibt nur, wenn ein Eintrag fehlt, nie Personendaten.'),
  'crm/suche': r('GET', MT, 'Suche.'),
  'suche': r('GET', 'haushalt', 'Schnellsuche ⌘K, weitere Quellen (25.12.): Termine der Person, Rechnungen (nur Business, Finanz-Recht wie /api/rechnung), Produkte, Brain-Titel — nur Treffer der Sicht `?space=` (ohne 400), nur Titel/Untertitel/Weg, keine Beträge; „nur Business“ in Privat und operative Konten bekommen nichts.'),
  'brevo': r('GET,POST', MT, 'Brevo-Kennzahlen (nur Summen je Tag, nie der Schlüssel) im Haushalt des Inhabers; Abgleich nur mit Person, Einstellungen und `?nur=auswahl` (Listen/Felder aus Brevo, Konten nur Speichername + Vorname) zusätzlich nur ein Inhaber per Sitzung (nurInhaber + personDerSitzung); „ausgang-erneut“ (14.11.) nur ein volles Mitglied per Sitzung (Dienstweg 403); P5: `?nur=probelauf` nur volle Mitglieder per Sitzung, „probelauf-leeren“ und die Schalter der Brevo-Änderungen nur ein Inhaber per Sitzung (Dienstweg 403).'),
  'brevo/gewonnen': r('GET,POST', MT, '„Neuer Kunde: Projekt starten“ (Brevo Paket C, 13.11.): Karten gewonnener Brevo-Deals — serverseitig gefiltert (Inhaber/volle Mitglieder alle, „nur Business“ nur die eigenen); starten/verwerfen nur per Sitzung (Dienstweg 403), bauPruefen, Stand/409.'),
  'brevo/vorlagen': r('GET,POST', MT, 'Mail-Vorlagen (13.11. spät): Angaben zu den transaktionalen Brevo-Vorlagen (nie Text) lesen, „Aus Brevo holen“ (Bestand brevo-vorlagen), Vorschau auf Klick als reiner Text (nie gespeichert) — nur ein volles Mitglied per Sitzung (Dienstweg 403), bauPruefen; seit 14.11. darf ein operatives Team-Konto mit Modul „crm“ die Liste LESEN (GET, für den Senden-Knopf), nie abholen/ansehen.'),
  'brevo/senden': r('POST', MT, 'EINE Mail aus einer Brevo-Vorlage an EINEN Kontakt (13.11. spät): nur per Klick eines vollen Mitglieds per Sitzung (Dienstweg 403) bzw. seit 14.11. eines operativen Team-Kontos mit Modul „crm“ NUR an Kontakte seiner Team-CRM-Sicht (lib/brevo/team-senden.ts, fremd → 403 vor jedem Brevo-Aufruf), bauPruefen, einmalig (anfrageId); vorher Art. 18, Werbesperre, Mail-Ampel, Vorlage aktiv, „Anwalt“-Bestätigung, Stundenbudget; danach Aktivität mit Betreff + messageId (nie Text).'),
  'brevo/newsletter/empfaenger': r('GET,POST', MT, 'Brevo als Versand (14.11.): Newsletter-Empfänger abgleichen — GET Vorschau nur in Zahlen (nie Adressen), POST legt Aufträge hinzu/herunter im Ausgang ab (gesendet im Takt); nur ein volles Mitglied im Haushalt des Inhabers per Sitzung (Dienstweg und operative Konten 403), bauPruefen.'),
  'brevo/newsletter': r('POST', MT, 'Newsletter „Als Entwurf an Brevo“ (13.11.): legt eine Ausgabe als ENTWURF einer E-Mail-Kampagne in Brevo an bzw. aktualisiert den Entwurf; seit 14.11. mit dem Schalter „Newsletter über Brevo versenden“ auch Test-Mail (nur an die eigene Konto-Adresse), Versand-Lage (nur Zahlen) und „Jetzt versenden“ per Klick (sendNow nur Entwurf, Abgleich ≤ 24 h, bestätigte Empfängerzahl, einmalig/anfrageId) — nur ein volles Mitglied im Haushalt des Inhabers per Sitzung (Dienstweg und Konten „nur Business“/operativ 403), bauPruefen, nur mit Brevo + BREVO_SCHREIBEN + Newsletter-Liste (sonst 409).'),
  'brevo/unzugeordnet': r('GET,POST', MT, 'Brevo-Rückmeldungen ohne Kontakt (14.11., N1): GET Haushalt des Inhabers — Adressen NUR maskiert, Zähler je Art; POST ignorieren/zuordnen (Adresse an einen Kontakt hängen, Art. 18 → 409)/anlegen (EIN Anlege-Weg) nur ein volles Mitglied per Sitzung (Dienstweg 403), bauPruefen; Lese-Protokoll „kontakte“ (nur Anzahl).'),
  'brevo/rueckmeldung/kontakt': r('GET', MT, 'Mail-Stand eines Kontakts aus den Brevo-Rückmeldungen (13.11.) für die Akte — nur Tage und Stufen je Mail (zugestellt/geöffnet/geklickt/Rückläufer), nie Adressen, Betreff oder Links; Haushalt des Inhabers, Lese-Protokoll „kontakte“.'),
  'crm/traktion': r('GET,POST', MT, 'Kennzahlen der Traktion.', undefined, 'Idempotenter Tages-Schnappschuss der Kennzahlen (nur bei geändertem Stand).'),
  'crm/uebergabe': r('POST', MT, 'Übergabe.'),
  'crm/umzug': r('POST', MT, 'Umzug.'),
  'crm/verbindungen': r('GET,POST', MT, 'Verbindungsprüfung.'),
  'crm/visitenkarte': r('POST', MT, 'Visitenkarte lesen (KI).'),

  // ── Fulfillment (10.10., FULFILLMENT_KONZEPT.md Abschnitt 9) — Modul `fulfillment`, Tor `fulfillmentZugang` (Haushalt des Inhabers, Sicht Privat 403,
  //    Schreiben nur per Sitzung + Bau-Kennung, Kunden-Link-Schalter nur Inhaber). C0 legt jede Route als Stub an (Tor + 501), die Pakete füllen sie.
  'fulfillment': r('GET,PATCH', FF, 'Fulfillment (C1): Vorlagen, Bibliothek, Rituale, Zuordnung, Einstellungen, Onboarding-Kandidaten, Kennzahlen; PATCH Einzel-Ops mit Stand (409) — Business; Kunden-Link-Schalter Inhaber oder volle Mitglieder (02.11., `darfSteuern`); Dienstweg schreibt nie.', 'fulfillmentZugang'),
  'fulfillment/editor': r('GET,PATCH,POST', FF, 'Prozess-Editor (17.10.): eine Paket-Vorlage lesen (Stand der ganzen Vorlage), Editor-Ops mit Stand (409 mit aktueller Fassung, Kreis 409, 413 Grenzen), „Neuer Ablauf“ (anfrageId) — bearbeiten nur volle Mitglieder (Rolle „nur Business“ 403), nur per Sitzung; Dienstweg schreibt nie.', 'vorlagenZugang'),
  'fulfillment/import': r('POST', FF, 'Import der Bausteine, Abläufe und Pakete (C1; Pakete 17.10.): Vorschau, Übernehmen mit vorschauId, Rückgängig mit laufId; ≤ 4 MB — nur volle Mitglieder (Rolle „nur Business“ 403), nur per Sitzung.', 'vorlagenZugang'),
  'fulfillment/fall': r('GET,POST,PATCH', FF, 'Ein Fall je Mandat (C1): lesen (Lese-Protokoll „fulfillment“), starten (anfrageId), Ops am Fall mit Stand — nur Mandate von Business-Gesellschaften; Dienstweg schreibt nie.', 'fulfillmentZugang'),
  'fulfillment/cockpit': r('GET', FF, 'Mandats-Cockpit (C1): Zusammenfassung je Fall, „was hängt“ — nur lesen.', 'fulfillmentZugang'),
  'fulfillment/wirkung': r('GET,POST', FF, 'Wirkungsbericht (C1): PDF erzeugen (verschlüsselt in der Ablage), GET liefert es als Anhang — versendet wird nur per Klick in der Inbox.', 'fulfillmentZugang'),
  'fulfillment/kunde': r('GET,POST', FF, 'Kunden-Link intern (C2): Stand (nie das Token), Link anlegen (Token genau einmal), widerrufen, Rechte, Puls, Unterlagen-Status — nur per Sitzung; Lese-Protokoll.', 'fulfillmentZugang'),
  'fulfillment/kunde/datei': r('GET,POST,DELETE', FF, 'Interne Unterlagen (C2): hochladen (Typ am Inhalt), Download nur als Anhang, entfernen (nicht bei Beleg) — nur per Sitzung.', 'fulfillmentZugang'),
  'fulfillment/kunde/vorschau': r('GET', FF, '„So sieht der Kunde es“ (C2): genau die serverseitig gefilterte Kunden-Sicht — nur lesen.', 'fulfillmentZugang'),
  'fulfillment/dossier': r('GET,POST', FF, 'Dossier je Mandat (C3) ohne Personenteil: anlegen, Eingaben, F1/F2, Interessenabwägung, Übernehmen/Verwerfen, Prüfen — Lese-Protokoll; Dienstweg schreibt nie.', 'fulfillmentZugang'),
  'fulfillment/analyse': r('GET,POST', FF, 'Analyse-Läufe (C3): Stand und Kostenschätzung je Lauf; Start NUR per Klick auf genau diesen Lauf mit bestätigtem Betrag (kein Autostart), Abbruch, Tiefenbericht — nur per Sitzung.', 'fulfillmentZugang'),
  'fulfillment/personen': r('GET,POST', FF, 'Personenteil der Dossiers (C3): berufliche Personenkarten, Art.-14-Stand, Verknüpfen, Löschen — nur Inhaber oder Mitglied ohne finanzRecht „business“ (personenteilZugang, 02.11. über `darfSteuern`); Lese-Protokoll „personenrecherche“.', 'personenteilZugang'),
  // ── Prozesse (21.10., Etappe A „Sehen“) — Modul `prozesse`, Tor `prozesseZugang` (Haushalt des Inhabers, Sicht Privat 403; „nur Business“ liest).
  'prozesse/landkarte': r('GET,POST', 'modul:prozesse', 'Landkarte der Prozesse (Fliege): System-Prozesse aus dem Register, Fulfillment-Vorlagen und Zahl der Fälle aus den vorhandenen Lesewegen — nur Business, nur Zahlen und Titel, GET schreibt nie; POST (22.10.) „Landkarte anpassen“ (Bereiche benennen/färben/anlegen, Kacheln zuordnen/beschriften/ausblenden, Reihenfolge, zurück auf die Vorgabe) nur per Sitzung mit Bau-Kennung und Recht „Entwurf“, Stand/409, Grenzen 413, gespeichert nur Abweichungen.', 'prozesseZugang'),
  'fulfillment/dossier/leseteil': r('GET', 'person', 'Leseteil „Tiefenbericht — nur für dich“ (C3): nur die Person der Sitzung, die ihn ausgelöst hat (andere 404); nie Dienstweg.'),
  // ── Kunden-Link (öffentlich, C2) — kommt AUSGESCHALTET: enge Regex in der Middleware (KUNDE_OFFEN), handelt für niemanden, gleiche 404 für jede Fehlerart.
  'angebot/[slug]': r('GET,POST', 'offen', 'Formular „Angebot anfordern“ für externe Vertriebler (25.10.): Link-Token nur als Fingerabdruck, enge Regex in der Middleware, Drossel je Netz und Link, Honigtopf, Stempel, Größe — gleiche 404 je Fehlerart, nie Bestandsdaten, handelt nie als Person.'),
  'kunde/[link]': r('GET', 'offen', 'Kunden-Sicht über den Kunden-Link (C2): Token im Kopf, nie als Person; Umgebung UND Instanz-Schalter müssen an sein, sonst dieselbe 404.'),
  'kunde/[link]/formular': r('POST', 'offen', 'Formular-Antworten eines Abschnitts über den Kunden-Link (C2): Stempel, Honigtopf, ≤ 64 KB, Drossel — sonst dieselbe 404.'),
  'kunde/[link]/upload': r('POST', 'offen', 'Eine Unterlage über den Kunden-Link (C2): nur mit Recht „upload“ (je neuem Link an, je Link abschaltbar — Entscheidung 10.10. 23:25), Typ am Inhalt, Größen, Drossel — sonst dieselbe 404.'),
  'kunde/[link]/puls': r('POST', 'offen', 'Kunden-Puls (C2): Wert 0–10 + ein Satz mit dem Puls-Token (öffnet nur den Puls) — sonst dieselbe 404.'),
  // Stellschrauben der festen Prozesse (22.10.): eigener Bestand `prozesse-stellschrauben--<h>`, nur Abweichungen; Werte der Markttraktion gehen über die Wertelisten.
  'prozesse/stellschrauben': r('GET,POST', 'modul:prozesse', 'Stellschrauben der festen System-Prozesse (Head-Modi, Fenster des Monatsabschlusses, Buchung, Kapazität, Report-Abstand): GET gespeicherte Abweichungen, wirksame Werte und Stand (nur Business, schreibt nie); POST nur per Sitzung mit Bau-Kennung und nur volle Mitglieder, Stand/409, unbekannt 404, ungültig 400, zu viele 413 — alles oder nichts, gespeichert nur Abweichungen.', 'prozesseZugang'),
  // Restpunkte (24.10.): drei Masken des Steckbriefs (Scoring-Schwellen/Temperatur, Felder einer Buchungsseite, Regler der Business-Heads) — leitet an DIESELBE Schreibstelle wie die Fachseite weiter.
  'prozesse/stellschrauben/weiter': r('POST', 'modul:prozesse', 'Stellschrauben-Masken im Steckbrief (24.10.): EIN Feld der Scoring-Einstellungen, einer Buchungsseite oder eines Business-Heads — der Server liest den aktuellen Stand (409), prüft die Grenzen (400) und schreibt über dieselbe Stelle wie die Fachseite (scoringSchreiben, seiteSpeichern, einstellungAendern); nur per Sitzung mit Bau-Kennung, Heads wie unter /os/agenten: volle Mitglieder des Haushalts (02.11., `einstellungDarf`; sonst 403), Dienstweg 403.', 'prozesseZugang'),
  // ── Prozesse · Werkstatt (21.10., Etappe B1 „Modell & Bausteine“) — Modul `prozesse`, Tor `werkstattZugang` (Haushalt des Inhabers, Sicht Privat 403; schreiben nur
  //    per Sitzung + Bau-Kennung; veröffentlichen/Status/Webhook nur volle Mitglieder, Konto „nur Business“ baut Entwürfe).
  'prozesse/werkstatt': r('GET,POST', 'modul:prozesse', 'Werkstatt (B1): Prozesse aller Business-Bereiche — Liste (mit Paket-Vorlagen des Fulfillments, nur lesend), Entwurf mit Stand/409, Befunde, Versionen, Vergleich; anlegen (anfrageId), Steckbrief, Entwurf, veröffentlichen, Version übernehmen, Status, Webhook-Schlüssel (genau einmal in der Antwort); seit 22.10. kopieren, als eigene Vorlage speichern (ohne Personen und Fall-Daten), eigene Vorlage übernehmen bzw. löschen (nur volle Mitglieder); Überführung (Paket Ü, 22.10.): überführen (anfrageId, höchstens einer je System-Prozess, sonst 409), umschalten (erst ab N gleichen Läufen / M Tagen im Schatten, Stand/409), zurück in den Schatten — nur volle Mitglieder — Dienstweg schreibt nie.', 'werkstattZugang'),
  // ── Prozesse · Läufe (21.10., Etappe C1 „Laufen intern“) — Modul `prozesse`, Tor `werkstattZugang`; POST nur per Sitzung mit Bau-Kennung, Steuern nur volle Mitglieder.
  'prozesse/laeufe': r('GET,POST', 'modul:prozesse', 'Läufe der Prozesse (C1): lesen (Liste je Prozess, ein Lauf mit Status je Knoten, Heute-Zeile — nur Kennungen, Zahlen, Status) und steuern (von Hand starten mit anfrageId, abbrechen mit Grund, „erneut ab hier“, zurückgehaltene starten/verwerfen, scharf schalten mit Budget und Rückfrage „bestehende Fälle“, Einstellungen, Versions-Umzug mit Vorschau); seit 22.10. die Inhalte eines Laufs LIVE mit den Rechten der Person (Fall ohne Art. 18, Aufgaben in ihrer Sicht, nur eigene Vorschläge — Lese-Protokoll) und Testfälle (anlegen aus einem Lauf bzw. mit Fall, löschen, alle prüfen = Probelauf je Testfall, schreibt nichts) — Dienstweg schreibt nie, Lesen schreibt nie.', 'werkstattZugang'),
  'prozesse/probelauf': r('POST', 'modul:prozesse', 'Probelauf (C1, Vertrag der Werkstatt): derselbe Motor im Schatten — spielt Entwurf bzw. Version mit einem Fall oder dem Beispiel (Testdaten des Prozesses, nur erfunden) durch und zeigt je Schritt „würde …“; seit 22.10. (Werkstatt bau-fertig) mit „Weg annehmen“, „nur diesen Schritt“ / „bis hier“ und der Ausgabe als Tabelle (JSON nur Kennungen); schreibt nichts, sendet nie, ruft kein Modell — außer „Modell wirklich fragen“ (modell: fragen, nur an einem Agenten-Schritt, eigener Klick, modellSchranke, KI-Tor, Budget je Prozess; Ergebnis nur an die Ansicht, gebucht nur die Kosten); nur eine angemeldete Person.', 'werkstattZugang'),
  // Kundengewinnung (22.10.): „Head fragen“ — Vorschlag nur in den Manni-Stapel (Stapel-Art `prozess-entwurf`), Übernahme nur die eigene Person per Sitzung.
  'prozesse/head': r('GET,POST', 'modul:prozesse', '„Head fragen“ in der Werkstatt (22.10.): KI da? Modell, Kostenschätzung vor dem Klick, eigene offene Vorschläge mit Unterschied zum Entwurf (lesen schreibt nie); fragen (ganzer Prozess-Entwurf oder Bausteine — nur Struktur ans Modell, Kategorie „allgemein“, `modellSchranke` vorher, ohne KI das Regelwerk) legt NUR einen Vorschlag in den Stapel; übernehmen = dieselbe Freigabe wie im Stapel (nur die anfragende Person, aus der Sitzung, über `werkstattAnwenden`, nie überschrieben) — Dienstweg schreibt nie.', 'werkstattZugang'),
  'prozesse/katalog': r('GET', 'modul:prozesse', 'Baustein-Katalog (B1) mit aufgelöster Klasse und KI-Kategorien; mit ?auswahl=1 die Werte der Auswahlquellen (nur Business, nur Kennung + Name) — schreibt nie.', 'werkstattZugang'),
  'prozesse/webhook/[kennung]': r('POST', 'offen', 'Webhook eines Prozesses von außen (B1, Entscheidung 21.10.: „abgesichert“) — enge Regex in der Middleware, eigener Schlüssel je Adresse (nur Fingerabdruck gespeichert, zeitkonstant), erst nach Klick scharf, gedrosselt je Netz und Adresse, ≤ 64 KB, nur Felder des Schemas, schreibt nur Eingang + Ereignis `webhook`; jede Ablehnung dieselbe 404, handelt für niemanden, nie der Dienstschlüssel.'),

  // ── Buchung (öffentlich) ───────────────────────────────────────────────────────────────────────────────────
  'buchung/[slug]': r('GET,POST', 'offen', 'Öffentliche Buchungsseite (K4): enge Regex in der Middleware, Drossel, Honigtopf, Stempel, Größe — handelt nie als Person.'),
  'buchung/[slug]/status': r('POST', 'offen', 'Status einer Buchung (K4) — wie oben, mit Token.'),

  // ── Innovations-Check (öffentlich, 24.10.) ─────────────────────────────────────────────────────────────────
  'check': r('POST', 'offen', 'Öffentliche Strecke des Innovations-Checks: enge Regex in der Middleware, kommt AUS (404), Token je Sitzung (nur SHA-256), Drossel, Honigtopf, Mindestzeit, Größe — handelt nie als Person.'),
  'check/intern': r('GET,POST', 'haushalt', 'Eingegangene Checks, Beleg-Bewertung, Lead nachholen, Löschen — Haushalt des Inhabers mit Person; Einstellungen (an/aus, Buchungsseite, Gastgeber): Inhaber oder volles Mitglied des Haushalts (02.11., `darfSteuern`).'),
  // Newsletter-Anmeldung über die Website (30.10., lib/newsletter/*).
  'newsletter': r('GET,POST', 'offen', 'Öffentliche Newsletter-Anmeldung mit Double-Opt-in (GET nur an/aus + Stempel, Fassung, Wortlaut für das Formular der Website — gedrosselt, schreibt nichts): enge Regex in der Middleware, kommt AUS (404), immer dieselbe Antwort (Arbeit nach der Antwort), Token nur im Fragment und nur als SHA-256, Drossel, Honigtopf, Stempel, ≤ 4 KB — handelt nie als Person.'),
  // Kontaktformular der Website (31.10., Website-Anbau, lib/kontaktformular/*).
  'warteliste': { ...rm({ POST: 'offen', GET: 'inhaber', DELETE: 'inhaber' }, 'Warteliste der privaten Landingpage (/willkommen): POST öffentlich über die enge Regex der Middleware — Landing aus bzw. ohne Verantwortlichen 404, immer dieselbe Antwort, Drossel, Honigtopf, signierter Stempel, ≤ 8 KB, keine Mail, handelt nie als Person; GET/DELETE nur Inhaber per Sitzung (Liste lesen, Eintrag löschen).'), arten: NUR_PRIVAT_ARTEN },
  'anfrage': r('GET,POST', 'offen', 'Öffentliches Kontaktformular der Website: enge Regex in der Middleware; GET nur „aktiv: ja/nein“ + signierter Formular-Stempel (keine Daten, gedrosselt, schreibt nichts); POST kommt AUS (404), immer dieselbe Antwort, Drossel, Honigtopf, signierter Stempel, ≤ 8 KB — Eingang nur über den Anfrage-Weg, keine Mail, handelt nie als Person.'),
  'kontaktformular/intern': r('GET,POST', 'haushalt', 'Schalter des Kontaktformulars: lesen im Haushalt, umschalten Inhaber oder volles Mitglied des Haushalts per Sitzung (02.11., `darfSteuern`; Dienstweg 403).'),
  // Unterlagen per E-Mail anfordern (31.10., lib/unterlagen/*): große Vorlagen der Website gibt es nur per Mail.
  'unterlage': r('GET,POST', 'offen', 'Öffentliches Anfordern einer großen Vorlage der Website: enge Regex in der Middleware; GET nur Titel, Newsletter-Wortlaut und Datenschutzhinweis; POST immer dieselbe Antwort (Mail, Anfrage im CRM, Newsletter nach der Antwort), ohne Website-Absender 404, Drossel je Netz, Grenze je Adresse, Honigtopf, ≤ 8 KB — handelt nie als Person.'),
  'unterlage/laden': r('GET', 'offen', 'Download-Link aus der Mail: signiertes Token (Kennung + Ablauf 7 Tage, nie die Adresse), nur Dateien aus dem Katalog im Ordner unterlagen/, attachment + nosniff + CSP sandbox, Drossel je Netz, schreibt nichts — handelt nie als Person.'),
  // Bausteine bestellen (31.10., lib/bausteine/*): bezahlte Arbeitspakete der Website auf Rechnung — Lieferung nur nach dem Klick „Freigeben und senden“.
  'bestellung': r('GET,POST', 'offen', 'Öffentliches Bestellformular der Website: enge Regex in der Middleware; GET nur Titel, Preis, Stempel, Bestellbedingungen und Datenschutzhinweis (schreibt nichts, nie die Gesellschaft); POST kommt AUS (404), Pflicht-Haken Unternehmer + Bedingungen mit Fassung (409), immer dieselbe Antwort, Bestellung fest gespeichert, Anfrage/Entwurf/Bestätigung nach der Antwort, Drossel, Honigtopf, signierter Stempel, ≤ 8 KB — handelt nie als Person; Rechnung und Download-Links gehen erst nach der Freigabe einer Person.'),
  'baustein/laden': r('GET', 'offen', 'Download-Link der Liefer-Mail: signiertes Token (Bestell-Kennung + Ablauf 30 Tage, nie die Adresse, eigener Zweck), nur solange die Bestellung geliefert und ihre Rechnung nicht storniert ist, nur Bausteine dieser Bestellung aus dem Katalog im Ordner unterlagen/bausteine/, attachment + nosniff + CSP sandbox, Drossel je Netz, schreibt keinen Bestand (nur das Lese-Protokoll) — handelt nie als Person.'),
  // Website-Inhalte (31.10., lib/website/*): der Vertrag mit der statischen Website (WEBSITE_VERTRAG_INHALT.md) und die Pflege unter Markttraktion › Website.
  'website/inhalt': r('GET', 'offen', 'Öffentliche Inhalte der Website: enge Regex in der Middleware, nur GET/HEAD, nur sichtbare Einträge und öffentliche Felder (keine Personen, keine Gäste, keine internen Kennungen), ETag + 304, fünf Minuten zwischenspeicherbar, Drossel je Netz — schreibt nichts, handelt nie als Person.'),
  'website/bild/[id]': r('GET', 'offen', 'Ein Bild der Website: nur ein in MAKE OS sichtbares Bild mit Alt-Text UND ein für den Kanal „Website“ freigegebenes Medium (Einwilligungen geprüft), Ansichts-Größe, nur JPEG/PNG/WebP, nosniff + CSP sandbox, Größe begrenzt, gleiche 404 je Fehlerart, Drossel je Netz — schreibt nichts, handelt nie als Person.'),
  'website/intern': r('GET,PATCH,POST', 'haushalt', 'Website-Inhalte pflegen (Angebote, Bausteine, Events, FAQ, Fakten, Texte, Bilder): lesen im Haushalt (Eingänge mit Lese-Protokoll); schreiben nur eine Person per Sitzung (Dienstweg 403, Bau-Kennung, Stand je Eintrag → 409); Startwerte übernehmen Inhaber oder volles Mitglied des Haushalts (02.11., `darfSteuern`; Vorschau zuerst, nur Fehlendes).'),
  'website/eingang': r('GET,POST', 'haushalt', 'Website-Eingänge, die nicht ankamen (02.11., R2-4 Fund 3): lesen im Haushalt (Business-Bestand, Lese-Protokoll); erneut versuchen, als Anfrage übernehmen oder verwerfen nur eine Person per Sitzung (Dienstweg 403, Bau-Kennung).'),
  'bausteine/intern': r('GET,POST', 'haushalt', 'Bestellungen und Einstellungen der Bausteine: lesen im Haushalt (Lese-Protokoll); Freigeben/Ablehnen/neue Links nur eine Person per Sitzung (Dienstweg 403, Bau-Kennung), Einstellungen: Inhaber oder volles Mitglied des Haushalts (02.11., `darfSteuern`).'),
  'newsletter/intern': r('GET,POST', 'haushalt', 'Anmeldungen über die Website (Adressen maskiert) im Haushalt; Einstellungen (an/aus, Absender-Postfach = Freigabe der Bestätigungsmails, Text, Website), Löschen und CRM-Nachholen: Inhaber oder volles Mitglied des Haushalts per Sitzung (02.11., `darfSteuern`; Dienstweg 403).'),

  // ── Konto, Anmeldung, System ───────────────────────────────────────────────────────────────────────────────
  // ── Datenschutz (05.10., DSGVO-Pakete) ────────────────────────────────────────────────────────────────────
  'datenschutz/einrichtung': rm({ GET: 'haushalt', POST: 'inhaber' }, 'Verantwortlicher, Empfänger/AVV der Instanz: ansehen im Haushalt, pflegen nur der Inhaber von Hand.'),
  'datenschutz/gesundheit': r('GET,POST', 'person', 'Art.-9-Einwilligung — nur die Person selbst per Sitzung (Dienstweg und Inhaber → 403).'),
  'datenschutz/ki': r('GET,PUT', 'person', 'KI-Schalter: eigene Schalter nur selbst; Instanz-Schalter prüft die Route zusätzlich auf den Inhaber.'),
  'datenschutz/ki-protokoll': r('GET', 'person', 'Eigene Zeilen des KI-Protokolls (Art. 15); Systemläufe zusätzlich nur für den Inhaber.'),
  'datenschutz/instanz-export': r('GET,POST', 'inhaber', 'Instanz-Export bei Vertragsende — nur der HAUPT-Inhaber mit eigener Sitzung + Passwort/zweitem Faktor (09.10.: ein weiterer Inhaber bekäme sonst die persönlichen Bestände der anderen Person — Verwaltung, nicht Einsicht), Eintrag im Lese- und Anmeldeprotokoll.'),
  'datenschutz/nachweise': r('GET,POST', 'inhaber', 'Lese-Protokoll und Kettenprüfung — nur der Inhaber selbst.'),
  'datenschutz/pannen': r('GET,POST', 'inhaber', 'Pannen-Register (Art. 33 Abs. 5) — nur der Inhaber, nur von Hand.'),
  'datenschutz/pruefung': r('GET', 'haushalt', 'Datenschutz-Selbstprüfung der Instanz.'),
  'datenschutz/verzeichnis': r('GET', 'haushalt', 'Verzeichnis der Verarbeitungstätigkeiten (Art. 30) als Dokument.', undefined, 'Vervollständigt das Verzeichnis vorher idempotent (in der Sperre des CRM, nie Personendaten).'),

  'konto/status': r('GET', 'offen', 'Ob es schon Konten gibt (für /anmelden) — nur ein Ja/Nein.'),
  'konto/anmelden': r('POST', 'offen', 'Anmeldung: eigene Drossel, Passwort, 2FA, Protokoll.'),
  'konto/einrichten': r('POST', 'offen', 'Erstes Konto nur mit Einmal-Code (S3).'),
  'konto/beitreten': r('POST', 'offen', 'Beitritt mit Einladungscode (48 h, einmalig).'),
  'konto/abmelden': r('POST', 'person', 'Abmelden: widerruft den Zettel der eigenen Sitzung (prüft das Cookie selbst).', 'sitzungPruefen'),
  'konto/adressen': r('POST', 'person', 'Eigene Anmelde-Adressen — nur die Person der Sitzung, nie der Dienstweg.'),
  'konto/geraete': r('GET,POST', 'person', 'Gemerkte Geräte des zweiten Faktors (16.10.): eigene Liste ohne Hash, ein/alle vergessen — nur die Person der Sitzung, nie der Dienstweg.'),
  'konto/daten': r('GET,POST', 'person', 'Eigene Daten herunterladen (Art. 15/20) und eigenes Konto löschen (Art. 17) — nur die Person der Sitzung, nie Dienstweg; Löschen mit Passwort + zweitem Faktor.'),
  'konto/ich': r('GET,PUT', 'person', 'Eigenes Konto (Name, Passwort).'),
  'konto/teilen': r('PUT', 'person', 'Wem ich meine Gesundheitsdaten bzw. meine eigenen Ziele (08.10.) zeige — nur die eigene Einstellung.'),
  'konto/zwei-faktor': r('POST', 'person', 'Eigener zweiter Faktor.'),
  'konto/begruessung': r('POST', 'inhaber', 'Persönlicher Begrüßungs-Link — nur ein Inhaber per Sitzung (Rolle in der Route geprüft; Dienstweg → 401), nur für ein Konto im Haushalt der Inhaber.', 'personDerSitzung'),
  'konto/einladen': r('POST', 'inhaber', 'Einladungscode — nur der Inhaber per Sitzung (Person der Sitzung, Rolle wird in der Route geprüft; Dienstweg → 401).', 'personDerSitzung'),
  'konto/einstellungen': r('GET,PUT', 'inhaber', 'Zugangs-Einstellungen der Instanz — nur der Inhaber per Sitzung (Rolle wird in der Route geprüft).', 'personDerSitzung'),
  'konto/haushalt': r('GET,PUT,POST', 'inhaber', 'Haushalt und finanzRecht der Konten, Inhaber-Rolle ernennen/abgeben (09.10., R9) — jeder Inhaber; POST nur per Sitzung (Dienstweg 403) nach Passwort + zweitem Faktor.'),
  'konto/stand': r('GET,POST', 'dienst', 'Passwort-Stand für die Middleware — nur Dienstweg.'),
  'client-fehler': rm({ GET: 'inhaber', POST: 'person', DELETE: 'inhaber' }, 'Browser-Fehler: melden jede angemeldete Person, lesen/leeren nur der Inhaber (Meldungen können Inhalte tragen).'),
  'demo': r('GET,POST', 'inhaber', 'Demo-Instanz zurücksetzen — nur der Inhaber.'),
  'hoi/aussen': rm({ GET: 'haushalt', POST: 'dienst' }, 'Außenblick des Head of IT: melden nur mit HOI-Schlüssel bzw. Dienstweg, ansehen nur volle Mitglieder im Haushalt des Inhabers (`hoiSehen`, 15.10.: nie „nur Business“).', 'hoiSehen'),
  'hoi/csp': rm({ POST: 'offen', GET: 'haushalt' }, 'CSP-Meldungen: der Browser meldet ohne Sitzung (nur Zähler, eigene Rate); ansehen nur volle Mitglieder im Haushalt des Inhabers (`hoiSehen`, 15.10.).', 'hoiSehen'),
  'hoi/lage': r('GET', 'haushalt', 'Lage des Systems (Head of IT) — Sicherheitslage für volle Mitglieder im Haushalt des Inhabers, nie „nur Business“ (`hoiSehen`, 15.10., Abnahme 2 B8).', 'hoiSehen'),
  'system/update': r('GET', 'person', 'Update-Hinweis im Kopf (08.10.): jede angemeldete Person per Sitzung — nur { laeuft, seit, bau }, keine Inhalte, keine Personen (Dienstweg braucht ihn nicht).'),
  'intern/absichten': r('GET,POST', 'inhaber', 'Interne Absichten — Inhaber bzw. Systemlauf.'),
  'intern/schreibpause': r('POST', 'dienst', 'Schreibpause (Sicherung) — nur Dienstweg.'),
  'intern/umschluesseln': r('POST', 'dienst', 'Datenschlüssel rotieren — nur Dienstweg.'),
  'intern/wiederherstellen': r('GET,POST', 'inhaber', 'Einzel-Wiederherstellung — Inhaber bzw. Systemlauf; persönliche Bestände einer ANDEREN Person nie (09.10.: Inhaber heißt Verwaltung, nicht Einsicht); per Sitzung Inhalte und Übernahme nur eigener persönlicher Bestände — gemeinsame (mit „nur ich“, privaten Notizen, `konten`-Geheimnissen) nur das Skript (Systemlauf).'),
};

/** Entfernte Routen (05.10.): alte 410-Wege, auf die nichts mehr zeigt — dürfen nicht wiederkommen. */
export const ENTFERNTE_ROUTEN = ['apple-calendar/create', 'apple-calendar/termin', 'state/wochenplan',
  // Inbox 2 (06.10.): Apple-Mail per osascript, Microsoft-365-Bestand, iCloud-Eingangsdatei, alte Inbox-Status/-Triage/-Entwurf und die
  // Gmail-Einzelwege für Nachricht/Senden/Entwurf (jetzt unter /api/inbox).
  'apple-mail', 'apple-mail/body', 'apple-mail/draft', 'apple-mail/inhalt', 'microsoft', 'eingang', 'inbox/draft', 'inbox/triage', 'state/inbox', 'state/inbox-absender',
  'gmail/nachricht', 'gmail/senden', 'gmail/entwurf',
  // Kontakt-Vorschläge aus dem M365-Bestand (ohne Aufrufer; die Inbox schlägt „Kontakt anlegen“ je Gespräch vor).
  'netzwerk/vorschlaege',
  // Postfach → Space-Zuordnung der alten Inbox (jetzt: Bereich je Postfach im Register `postfaecher--<person>`).
  'state/spaces',
  // WHOOP (08.10.): der gemeinsame Abgleich des Inhabers (API v1) — ersetzt durch die whoop-Wege je Person.
  'whoop/sync',
  // Plattform neutral (09.10.): fester Leerstand einer M365-Quelle einer Beteiligung (seit K5 ohne Daten, ohne Aufrufer).
  'kemaris-calendar'] as const;

/**
 * Firmenfinanzen und Management (05.11., Rolle „operativ“): Routen, die ein Konto „operativ“ (lib/zugang/operativ.ts) NIE bekommt — jede
 * Methode beginnt mit `firmenFinanzenGesperrt(req)` → `nurOperativ()` (403). Die Klasse `finanz-business` ist schon über `planZugangFuer`
 * zu und steht hier nicht. Neue Route mit Firmenfinanzen, Steuern, Index/Cockpit, Gesellschafts-Register oder Management ohne eigene
 * Finanz-Klasse → hier eintragen (Wächter tests/team-operativ.test.ts). Bewusst NICHT hier: Preise/Angebote, Deals, Mandate,
 * Fulfillment, Kundenverträge, Angebots-Absender (`crm/gesellschaften`) — das ist Vertrieb (Kevin 05.11.).
 */
export const FIRMENFINANZ_ROUTEN = [
  'manni/cockpit', 'state/finance', 'state/grundlage', 'finanzchef', 'steuern', 'business/eroeffnung', 'business', 'controlling/analyse', 'okr', 'board', 'risk',
  'crm/liquiplan', 'gesellschaften', 'gesellschaften/unterlagen', 'gesellschaften/schild', 'gesellschaften/beschluesse', 'gesellschaften/recht',
  'manni/verbrauch',
] as const;

/**
 * Inhalte (13.11., Kevin: „Das Team hat mit Inhalten nichts zu tun“): Social, Redaktion (Beiträge im CRM-Bestand), Positionierung, Newsletter-
 * Texte. Jede Methode beginnt mit `inhalteGesperrt(req)` → `nurOhneInhalte()` (403 für operative Konten, lib/zugang/operativ.ts) — zweite
 * Schicht hinter der Middleware-Whitelist; dafür gibt es bewusst keine Team-Freigabe. Neue Inhalts-Route → hier eintragen (Wächter
 * tests/team-inhalte.test.ts). Nicht hier: `social/medien/[token]` (offen, handelt für niemanden), `newsletter` (öffentliche Anmeldung).
 */
export const INHALTE_ROUTEN = [
  'social', 'social/community', 'social/werkstatt', 'social/instagram/rueckruf', 'social/linkedin/rueckruf',
  'crm/marketing', 'crm/bestand', 'newsletter/intern', 'brevo/newsletter', 'brevo/newsletter/empfaenger',
] as const;

/**
 * Team-Freigaben (13.11., Kevin): die Whitelist der Routen für OPERATIVE Konten — „Standard = verboten“. Steht hier nur zur Übersicht neben dem
 * Register; die eine Wahrheit ist `OPERATIV_ROUTEN` in lib/zugang/freigabe.ts (die Middleware liest sie dort). Jeder Schlüssel muss im Register
 * stehen, jede Methode dort vorkommen (Wächter tests/team-freigabe.test.ts). Eine neue Route ist für operative Konten automatisch gesperrt.
 */
export { OPERATIV_ROUTEN, OPERATIV_SEITEN } from './freigabe';

// ─── Instanz-Art je Route (27.11., Private App Etappe 1) ─────────────────────────────────────────────────────────────────────────────
/** Pfad `/api/a/b` gegen einen Register-Schlüssel (`[id]` = ein Abschnitt, `[...x]` = der Rest). */
function schluesselPasst(muster: string, teile: string[]): boolean {
  const m = muster.split('/');
  for (let i = 0; i < m.length; i++) {
    const x = m[i];
    if (x.startsWith('[...') && x.endsWith(']')) return teile.length > i;
    if (i >= teile.length) return false;
    if (x.startsWith('[') && x.endsWith(']')) { if (!teile[i]) return false; continue; }
    if (x !== teile[i]) return false;
  }
  return m.length === teile.length;
}
/** Der Register-Schlüssel zu einem API-Pfad (`/api/...` oder `a/b`) — feste Abschnitte vor Platzhaltern; oder null. */
export function registerSchluesselFuer(pfad: string): string | null {
  const teile = pfad.replace(/^\/?api\//, '').replace(/^\/+|\/+$/g, '').split('/');
  if (ROUTEN_REGISTER[teile.join('/')]) return teile.join('/');
  for (const k of Object.keys(ROUTEN_REGISTER)) if (k.includes('[') && schluesselPasst(k, teile)) return k;
  return null;
}
/** Die Arten einer Route (Register-Schlüssel): eigener Eintrag `arten`, sonst abgeleitet aus Pfad und Klassen. */
export function artenDerRoute(schluessel: string): readonly InstanzArt[] {
  const e = ROUTEN_REGISTER[schluessel];
  if (e?.arten) return e.arten;
  return artenAusPfad(schluessel, e ? Object.values(e.methoden) as string[] : []);
}
/** Gibt es den API-Pfad in dieser Art? Unbekannte Pfade nach der Pfad-Regel (die Route selbst antwortet dann 404). */
export function apiInArt(pfad: string, art: InstanzArt): boolean {
  if (art === 'voll') return true;
  const k = registerSchluesselFuer(pfad);
  return (k ? artenDerRoute(k) : artenAusPfad(pfad)).includes(art);
}
