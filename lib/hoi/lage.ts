// ─── Head of IT — die Lage bewerten (rein, getestet, 27.09.) ─────────────────
// Kevin: „Der HOI muss das ganze System immer überwachen, auf Sicherheit
// achten … auch von außen.“ Drei Quellen fließen hier zusammen:
//   innen   — was die App selbst weiß (Prozess, Bestände, Warteschlange, Fehler, Anmeldungen)
//   host    — was deploy/lage-sammeln.sh alle 5 Minuten nach .data/system/lage.json schreibt
//             (Platte, Speicher, Container, fail2ban, Zertifikat, Sicherung)
//   außen   — was die GitHub-Aktion hoi-aussenblick.yml alle 6 Stunden meldet
//             (Status, Antwortzeit, Kopfzeilen, TLS-Rest)
// Jede Zahl bekommt eine Ampel mit Schwelle und Satz; daraus entsteht die Gesamt-
// ampel. Keine Inhalte, keine Adressen, keine Personen — nur Zähler und Zustände.

import { medienBefunde } from '@/lib/medien/hoi';
import { BETREIBER_WISSEN, betreiberNeutralKurz, ohneBetreiberTeile } from '@/lib/betrieb/betreiber';

export type Ampel = 'gruen' | 'gelb' | 'rot' | 'grau';
export interface Befund { id: string; bereich: 'server' | 'app' | 'sicherheit' | 'aussen' | 'sicherung'; label: string; ampel: Ampel; wert: string; satz: string; seit?: string }

/** Was das Host-Skript liefert (alles optional — ohne Skript bleibt der Teil grau). */
export interface HostLage {
  zeit?: string;
  platte?: { frei_gb?: number; belegt_prozent?: number };
  speicher?: { frei_mb?: number; gesamt_mb?: number; swap_belegt_mb?: number };
  last?: { m1?: number; m5?: number; m15?: number; kerne?: number };
  container?: { name: string; status: string; gesund?: string; neustarts?: number }[];
  fail2ban?: { gesperrt?: number; versuche_24h?: number };
  ssh?: { fehlversuche_24h?: number };
  zertifikat?: { tage?: number; bis?: string };
  sicherung?: { alter_stunden?: number; groesse_mb?: number; datei?: string };
  /**
   * Vault-Abgleich (29.09., Paket D-B #97): `letzter_push_stunden` aus der Marke, die deploy/vault-abgleich.sh nach
   * jedem erfolgreichen Push schreibt (lokale Commits zählen nicht); `konflikt` = Rebase abgebrochen (Markerdatei),
   * `push_fehler` = Push gescheitert (Markerdatei). Ohne Marke (altes Skript) gilt `letzter_commit_stunden`.
   */
  vault?: { letzter_commit_stunden?: number; letzter_push_stunden?: number; konflikt?: boolean; push_fehler?: boolean };
  /** Letzte bestätigte Abholung durch den Mac (deploy/sicherung-ausgeben.sh → daten/system/abholung.json, 29.09.). */
  abholung?: { alter_stunden?: number | null; datei?: string | null };
  /** Private Instanz (27.11., deploy/lage-sammeln.sh): nur Zähler und Zustände; null/fehlt = auf dem Server nicht eingerichtet (kein Befund). */
  privat?: { container_laeuft?: boolean; platte_belegt_prozent?: number | null; daten_mb?: number | null; sicherung_alter_stunden?: number | null; abholung_alter_stunden?: number | null } | null;
  kernel_neustart_noetig?: boolean;
  updates?: { sicherheit?: number };
}

export interface AussenLage {
  zeit?: string;
  status?: number;
  ms?: number;
  tlsTage?: number;
  /** Sicherheits-Kopfzeilen, die die Aktion gesehen hat (Name → vorhanden). */
  kopfzeilen?: Record<string, boolean>;
  observatory?: { note?: string; punkte?: number };
}

export interface InnenLage {
  zeit: string;
  prozess: { laufzeitStunden: number; heapMb: number; rssMb: number; node: string };
  bestaende: { anzahl: number; gesamtMb: number; groesste: { name: string; mb: number }[]; beschaedigt?: { anzahl: number; bestaende: string[] } };
  takt: { letzterLaufMinuten: number | null; fehlerquote24h: number | null; wartend: number; laufend: number };
  fehler: { client24h: number; letzter?: string };
  anmeldungen: { fehl24h: number; neueNetze7d: number };
  csp: { meldungen7d: number; top?: string };
  verschluesselt: boolean;
  /** KI-Schlüssel da? Guthaben leer (seit)? — aus lib/anthropic.ts, dem einen Weg für alle Modellaufrufe. */
  ki: { schluessel: boolean; guthabenLeerSeit: string | null;
    /** Ein erlaubter Ersatz-Zugang für Text ist eingerichtet (18.12., lib/ki/tor.ts `textErsatz`) — übernimmt bei leerem Guthaben/Störung. */
    ersatz?: boolean;
    /** Erreichte Warnstufe des Instanz-Budgets (Monat oder gesamt, die strengere): 0 · 80 · 95 · 100 — nur mit gesetztem Budget. */
    budgetStufe?: number;
    /** KI-Prüfendpunkt (09.10., lib/ki/pruefendpunkt.ts): gesetzt? wirksam? Produktion ohne Demo? — nur Zustände, nie die Adresse. */
    pruef?: { gesetzt: boolean; aktiv: boolean; produktion: boolean } };
  /** Datenschicht (29.09., Paket D-A): Messwerte, Sicherungsfehler, Klartext, .tmp-Reste, zweiter Schreiber, Schlüsselquelle. */
  datenschicht?: DatenschichtLage;
  /** Ergebnis der letzten nächtlichen Sicherung (deploy/sicherung.sh → daten/system/sicherung.json). */
  sicherungLauf?: SicherungLauf | null;
  /** Letzte Durchsicht der Bestände (lib/store/durchsicht.ts, Bestand hoi-durchsicht). */
  durchsicht?: DurchsichtKurz | null;
  /**
   * Datenschutz (29.09., Paket D-B): Pepper für HMAC-Fingerabdrücke gesetzt (sonst v1, ungesalzen)? Grabsteine in einem
   * ausdrücklich konfigurierten Ordner (Server: eigenes Volume, sonst gehen sie mit dem Container verloren)?
   */
  datenschutz?: { pepper: boolean; grabsteinOrdner: boolean; produktion: boolean };
  /** Absichtsprotokoll (29.09., Paket D-C #17): offene und gescheiterte Vorgänge über mehrere Bestände. */
  absichten?: { offen: number; faellig: number; gescheitert: number; arten: string[]; aeltesteMinuten: number | null };
  /**
   * iCloud-Kalender (29.09., R-K1 #51/#K5): Alter des letzten GELUNGENEN Abgleichs, veraltet ab 30 Min., abgelehnte
   * Anmeldung, übersprungene Kalender (403/gekürzt), tz-Version der Laufzeit, Alter der Tagessicherung. null = nicht verbunden.
   */
  kalender?: KalenderLage | null;
  /** Google Kalender (03.10.): je verbundener Person Alter/Fehler des Abgleichs — nur Zähler und Zustände, nie Adressen oder Titel. null = niemand verbunden. */
  kalenderGoogle?: GoogleKalenderLage | null;
  /** 07.10.: iCloud-Verbindungen je Person (nicht der Haushalts-Kalender) — nur Zähler und Alter, nie Namen/Titel. */
  kalenderIcloudPersonen?: IcloudPersonenLage | null;
  /** Gmail in der Inbox (03.10.): je verbundener Person Alter/Fehler des Abgleichs und Push — nur Zähler und Zustände, nie Adressen oder Betreffs. null = niemand verbunden. */
  gmail?: GmailLage | null;
  /** Inbox 2 (06.10.): IMAP-Postfächer aller Personen — nur Zähler. */
  postfaecher?: PostfachLage | null;
  /** WhatsApp Business (07.10.): Zustand der Business-Nummer — nur Zahlen und Zustände, nie Nummern oder Namen. null = nicht eingerichtet. */
  whatsapp?: WhatsappLage | null;
  /** Brücke „Belegt“ zur privaten Instanz (27.11.): nur Zähler und Zustände, nie Adressen/Schlüssel. null = nicht eingerichtet (kein Befund). */
  bruecke?: BrueckeLageHoi | null;
  /** Kampagnen-Motor (02.11., B-Prüfung): Herzschlag, Fehler je Teil, offene Freigaben/Fehler — nur Zahlen. null = nie gelaufen und nichts zu tun. */
  kampagnenMotor?: KampagnenMotorLageHoi | null;
  /** Manni auf WhatsApp (08.10.): die eigene Manni-Nummer — nur Zähler und Zustände, nie Nummern/Texte. null = nicht eingerichtet. */
  zoeWhatsapp?: ManniWhatsappLage | null;
  /** WHOOP je Person (08.10.): Verbindungen, Alter des Abgleichs, Webhooks — nur Zähler, nie Adressen/Kennungen/Werte. null = nicht eingerichtet. */
  whoop?: WhoopLage | null;
  /** Brevo (13.11.): Zustand des Kennzahlen-Abgleichs — null/fehlt: nicht eingerichtet. */
  brevo?: BrevoLage | null;
  /** Medien unterwegs (09.10., Paket 5): Speicher (Ordner/Object Storage), Belegung, alte Schlüssel, unfertige Uploads — nur Zahlen. */
  medien?: import('@/lib/medien/hoi').MedienLage | null;
  /** Einrichtung der Verbindungen (08.10. spät, Onboarding L23): ist der Anschluss am Server überhaupt eingerichtet? Nur ja/nein. */
  einrichtung?: EinrichtungLage | null;
  /** Brain-Index (05.10., Verschlüsselung lückenlos): wo er liegt (tmpfs/Arbeitsspeicher/Platte), Größe, Neubau nach dem Start. */
  brainIndex?: BrainIndexLage | null;
  /** Protokolle (05.10.): Hash-Kette über Änderungs-, Lese- und Anmeldeprotokoll — Ergebnis der letzten Prüfung. */
  protokollKette?: KettenLage | null;
  /** Zugang & Schlüssel (05.10.): Zulieferer-Schlüssel, Übergang, Start-Riegel — nur Zustände, nie Werte. */
  zugang?: ZugangLage;
  /** Agenten-Bestände (09.10., Agenten-Datenschicht): Größe und Schreibdauer der Threads, des KI-Protokolls usw. — nur Zahlen. */
  agentenBestaende?: AgentenBestandLage | null;
  /** Takt robust (09.10.): Warteschlange voll, Agenten-Sperre unlesbar, Morgenlauf hakt, Freigabe-Listen der Heads voll — nur Zahlen. */
  taktRobust?: TaktRobustLage | null;
  /** Ereignisse (09.10., E1 Ereignisstelle): letzte 24 h, wartend/gestaut (letzter Takt), heute abgelehnt — nur Zahlen. */
  ereignisse?: EreignisLageHoi | null;
  /** Lauf-Spur (10.10., Paket V1): Agenten-Läufe der letzten 7 Tage — Fehlerquote, Tempo und Cache-Anteil von Manni; nur Zahlen. */
  laufSpur?: LaufSpurLage | null;
  /** Prozesse (21.10., C1 „Laufen intern“, Punkt 88): Läufe im Motor — nur Zähler (Fehler, hängende, überfällige Freigaben, Flutschutz, Pausen). null = keine Läufe. */
  prozesse?: ProzesseLageHoi | null;
  /** Herzschlag des Lauf-Motors (02.11., R2-2 Fund 4) — nur Zeiten und Zähler (lib/prozesse/lauf-server.ts `prozesseMotorLage`). null = nie gelaufen. */
  prozesseMotor?: ProzesseMotorLageHoi | null;
  /** Website-Eingänge (02.11., Prüfung A): ohne CRM (Check-Leads, Bestellungen), wartende und gescheiterte Eingangszeilen — nur Zahlen. */
  websiteEingang?: WebsiteEingangLageHoi | null;
}

/** Website-Eingänge (02.11.) — dieselbe Form wie lib/oeffentlich/eingang-server.ts `websiteEingangLage` (nur Zahlen, nie Adressen oder Namen). */
export interface WebsiteEingangLageHoi { ohneCrm: number; wartend: number; gescheitert: number }

/**
 * „Website-Eingänge ohne CRM“ (02.11., Prüfung A „Eingänge und Datenbasis“): rot, wenn ein Eingang alle Versuche verbraucht hat oder ein Check-Lead bzw.
 * eine Bestellung nicht im CRM steht; gelb, wenn Eingänge länger als 10 Minuten warten (Takt/Morgenlauf holen nach). Nichts da → kein Befund. Rein.
 */
export function websiteEingangBefunde(w: WebsiteEingangLageHoi | null | undefined): Befund[] {
  if (!w || (!w.ohneCrm && !w.wartend && !w.gescheitert)) return [];
  const rot = w.ohneCrm > 0 || w.gescheitert > 0;
  return [{
    id: 'website-eingang', bereich: 'app', label: 'Website-Eingänge ohne CRM', ampel: rot ? 'rot' : 'gelb',
    wert: [w.ohneCrm ? `${w.ohneCrm} ohne CRM` : '', w.gescheitert ? `${w.gescheitert} gescheitert` : '', w.wartend ? `${w.wartend} wartend` : ''].filter(Boolean).join(' · '),
    satz: rot ? 'Anfragen von der Website stehen nicht in der Markttraktion — Marketing › Anfragen prüfen; der Morgenlauf versucht es noch einmal'
      : 'Eingänge der Website warten auf die Verarbeitung — Takt und Morgenlauf holen sie nach',
  }];
}

/** Prozesse (21.10., C1) — dieselbe Form wie lib/prozesse/lauf-regeln.ts `laufLage` (nur Zahlen, nie Kennungen oder Namen). */
export interface ProzesseLageHoi { laeufe: number; offen: number; wartend: number; fehler: number; haengend: number; freigabenUeberfaellig: number; zurueckgehalten: number; abgelehnt: number; laeufe7d: number; fehler7d: number; pausiertNotbremse: number; pausiertBudget: number }
/** Schwelle der Fehlerquote (7 Tage) für Rot — darunter gelb, sobald ein Lauf angehalten ist. */
export const PROZESSE_FEHLER_ROT = 0.25;

/**
 * Prozess-Gesundheit (Punkt 88): rot bei Notbremse, abgelehnten Starts (Bestand voll) oder Fehlerquote ≥ 25 % (7 Tage, ab 4 Läufen); gelb bei angehaltenen
 * Läufen, hängenden (≥ 7 Tage ohne Bewegung), überfälligen Freigaben, zurückgehaltenen Starts oder Budget-Pause. Rein, getestet.
 */
export function prozesseBefunde(p: ProzesseLageHoi | null | undefined): Befund[] {
  if (!p) return [];
  const quote = p.laeufe7d >= 4 ? p.fehler7d / p.laeufe7d : 0;
  const rot = p.pausiertNotbremse > 0 || p.abgelehnt > 0 || quote >= PROZESSE_FEHLER_ROT;
  const gelb = p.fehler > 0 || p.haengend > 0 || p.freigabenUeberfaellig > 0 || p.zurueckgehalten > 0 || p.pausiertBudget > 0;
  const teile = [`${p.offen} offen`, `${p.wartend} wartend`, p.fehler ? `${p.fehler} angehalten` : '', p.haengend ? `${p.haengend} hängen` : '', p.freigabenUeberfaellig ? `${p.freigabenUeberfaellig} Freigaben überfällig` : '',
    p.zurueckgehalten ? `${p.zurueckgehalten} zurückgehalten` : '', p.laeufe7d ? `Fehlerquote 7 Tage ${Math.round(quote * 100)} %` : ''].filter(Boolean);
  return [{
    id: 'prozesse', bereich: 'app', label: 'Prozesse', ampel: rot ? 'rot' : gelb ? 'gelb' : 'gruen', wert: teile.join(' · '),
    satz: rot ? (p.pausiertNotbremse ? 'Ein Prozess hat die Notbremse gezogen (zu viele Wirkungen je Stunde) — Prozess prüfen, dann fortsetzen (Prozesse)' : p.abgelehnt ? 'Der Bestand der Läufe ist voll — neue Starts werden abgelehnt (nichts gekürzt); beendete Läufe räumt die Frist' : 'Viele Läufe enden im Fehler — Prozesse › Läufe ansehen')
      : gelb ? 'Läufe warten bzw. sind angehalten — Freigaben im Stapel, Aufgaben oder „erneut ab hier“ (Prozesse)'
        : 'Prozesse laufen — Menschen-Schritte als Aufgaben, Außenwirkung nur nach Freigabe',
  }];
}

/** Herzschlag des Lauf-Motors — dieselbe Form wie lib/prozesse/lauf-server.ts `prozesseMotorLage` (nur Zahlen). */
export interface ProzesseMotorLageHoi { zuletzt: string | null; minutenSeit: number | null; fehlerInFolge: number; ereignisFehler: number; laufFehler: number; verworfenHeute: number; beschaedigt?: true }

/**
 * Prozess-Motor (02.11., R2-2 Fund 4; Vorbild `kampagnenMotorBefunde`): läuft der Takt, scheitert er, gingen Ereignisse verloren?
 * Rot: Bestand nicht lesbar; seit über 30 Minuten kein Takt, obwohl Läufe offen sind; der Takt scheitert ≥ 3-mal in Folge.
 * Gelb: Takt scheiterte zuletzt, Fehler an einzelnen Ereignissen bzw. Läufen, heute wegen Alter übersprungene Ereignisse. Rein, getestet.
 */
export function prozesseMotorBefunde(m: ProzesseMotorLageHoi | null | undefined, p?: ProzesseLageHoi | null): Befund[] {
  if (!m) return [];
  if (m.beschaedigt) return [{ id: 'prozesse-motor', bereich: 'app', label: 'Prozess-Motor', ampel: 'rot', wert: 'Herzschlag nicht lesbar', satz: 'Der Bestand „prozesse-motor-lauf“ ist nicht lesbar — Sicherung prüfen bzw. den Bestand beiseitelegen; der Takt legt ihn neu an' }];
  const arbeit = (p?.offen ?? 0) > 0;
  const steht = arbeit && (m.minutenSeit === null || m.minutenSeit > 30);
  const hart = m.fehlerInFolge >= 3;
  const ampel: Ampel = steht || hart ? 'rot' : m.fehlerInFolge || m.ereignisFehler || m.laufFehler || m.verworfenHeute ? 'gelb' : 'gruen';
  const teile = [
    m.minutenSeit === null ? 'noch nie gelaufen' : `letzter Takt vor ${m.minutenSeit} Min.`,
    ...(m.fehlerInFolge ? [`${m.fehlerInFolge}× in Folge gescheitert`] : []), ...(m.ereignisFehler ? [`${m.ereignisFehler} Meldung${m.ereignisFehler === 1 ? '' : 'en'} mit Fehler`] : []),
    ...(m.laufFehler ? [`${m.laufFehler} Lauf${m.laufFehler === 1 ? '' : 'e'} mit Fehler`] : []), ...(m.verworfenHeute ? [`${m.verworfenHeute} heute wegen Alter übersprungen`] : []),
  ];
  const satz = steht ? 'der Motor läuft nicht — Läufe warten, Uhren schlagen nicht an; Takt/Arbeiter prüfen (Logs „[prozesse/takt]“)'
    : hart ? 'der Takt der Prozesse scheitert wiederholt — Logs „[prozesse/takt]“ prüfen'
    : m.verworfenHeute ? 'Meldungen waren älter als drei Tage und lösten nichts mehr aus — lief der Takt? Betroffene Läufe von Hand prüfen'
    : m.fehlerInFolge || m.ereignisFehler || m.laufFehler ? 'Einzelne Meldungen bzw. Läufe scheiterten — die übrigen liefen weiter; nächster Takt versucht es erneut'
    : 'läuft — Meldungen, Uhren und Läufe im Takt';
  return [{ id: 'prozesse-motor', bereich: 'app', label: 'Prozess-Motor', ampel, wert: teile.join(' · '), satz }];
}

/** Lauf-Spur (10.10., Paket V1 „Messen & sparen“) — gerechnet aus lib/agenten/spur.ts (`summeVon`, `zoeTempo`), nur Zahlen, nie Personen/Kennungen. */
export interface LaufSpurLage { laeufe7d: number; fehlerQuote7d: number | null; zoeZuege7d: number; zoeTtftP95Ms: number | null; zoeDauerP95Ms: number | null; zoeCacheQuote: number | null;
  /** Werkzeug-Ausgänge der 7 Tage (10.10., Paket V3 „Werkzeug-Verträge“) — `rueckfall` = ein Werkzeug meldete einen Fehlschlag nur als Satz (Ziel 0). */
  werkzeuge7d?: { erfolg: number; abgelehnt: number; fehler: number; freigabe: number; rueckfall: number } }
/** Schwellen aus AGENTEN_KONZEPT_V2.md Teil F (Vorschläge — „erster Monat messen, dann festlegen“): deshalb nur gelb, nie rot. */
export const LAUF_SPUR_SCHWELLEN = { fehlerQuote: 0.03, ttftP95Ms: 5_000, zugP95Ms: 30_000, cacheQuote: 0.6, mindestLaeufe: 10 } as const;
/** Agenten-Läufe (Fehlerquote) und Manni (erstes Wort, Zug-Dauer, Cache-Anteil) der letzten 7 Tage. Rein, getestet (tests/agenten-spur.test.ts). */
export function laufSpurBefunde(l: LaufSpurLage | null | undefined): Befund[] {
  if (!l || !l.laeufe7d) return [];
  const S = LAUF_SPUR_SCHWELLEN;
  const pz = (q: number | null) => (q == null ? '—' : `${Math.round(q * 100)} %`);
  const s = (ms: number | null) => (ms == null ? '—' : `${(ms / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} s`);
  const genug = l.laeufe7d >= S.mindestLaeufe, manniGenug = l.zoeZuege7d >= S.mindestLaeufe;
  const fehler = genug && (l.fehlerQuote7d ?? 0) > S.fehlerQuote;
  const langsam = manniGenug && ((l.zoeTtftP95Ms ?? 0) > S.ttftP95Ms || (l.zoeDauerP95Ms ?? 0) > S.zugP95Ms);
  const cache = manniGenug && l.zoeCacheQuote != null && l.zoeCacheQuote < S.cacheQuote;
  return [
    {
      id: 'lauf-spur-fehler', bereich: 'app', label: 'Agenten-Läufe · 7 Tage', ampel: fehler ? 'gelb' : 'gruen',
      wert: `${l.laeufe7d} Läufe · Fehler ${pz(l.fehlerQuote7d)}`,
      satz: fehler ? `mehr als ${Math.round(S.fehlerQuote * 100)} % der Läufe endeten mit Fehler (Sperren zählen nicht) — Agenten › ⋯ › Kosten je Auftrag zeigt, welche Kette` : 'Läufe enden ohne Fehler (Sperren durch Schalter/Budget zählen nicht)',
    },
    ...(l.zoeZuege7d ? [{
      id: 'lauf-spur-zoe', bereich: 'app' as const, label: 'Manni · Tempo und Zwischenspeicher', ampel: (langsam || cache ? 'gelb' : 'gruen') as Ampel,
      wert: `${l.zoeZuege7d} Züge · erstes Wort p95 ${s(l.zoeTtftP95Ms)} · Zug p95 ${s(l.zoeDauerP95Ms)} · Zwischenspeicher ${pz(l.zoeCacheQuote)}`,
      satz: langsam ? `langsamer als das Ziel (erstes Wort ≤ ${s(S.ttftP95Ms)}, Zug ≤ ${s(S.zugP95Ms)} bei 95 %)` : cache ? `weniger als ${Math.round(S.cacheQuote * 100)} % der Eingabe kam aus dem Zwischenspeicher — wechselt die Werkzeug-Auswahl ständig?` : 'im Ziel',
    }] : []),
    // Werkzeug-Verträge (V3): Rückfall = ein Werkzeug meldete einen Fehlschlag nur als Satz (der Ausgang wurde am Text geraten) — Ziel 0, deshalb gelb.
    ...(l.werkzeuge7d && (l.werkzeuge7d.erfolg + l.werkzeuge7d.abgelehnt + l.werkzeuge7d.fehler + l.werkzeuge7d.freigabe) ? [{
      id: 'werkzeug-vertraege', bereich: 'app' as const, label: 'Werkzeuge · Verträge (7 Tage)', ampel: (l.werkzeuge7d.rueckfall > 0 ? 'gelb' : 'gruen') as Ampel,
      wert: `${l.werkzeuge7d.erfolg + l.werkzeuge7d.abgelehnt + l.werkzeuge7d.fehler + l.werkzeuge7d.freigabe} Aufrufe · Vorschlag ${l.werkzeuge7d.freigabe} · abgelehnt ${l.werkzeuge7d.abgelehnt} · Fehler ${l.werkzeuge7d.fehler} · Rückfall ${l.werkzeuge7d.rueckfall}`,
      satz: l.werkzeuge7d.rueckfall > 0 ? 'ein Werkzeug meldete einen Fehlschlag nur als Satz (Server-Log „[werkzeug-vertrag]“ nennt es) — es soll fehlschlag(klasse, …) melden' : 'jedes Werkzeug meldet seinen Ausgang typisiert',
    }] : []),
  ];
}

/** Ereignisse (09.10., E1) — dieselbe Form wie lib/ereignisse/server.ts `ereignisLage` (nur Zahlen, nie Kennungen). */
export interface EreignisLageHoi { letzte24h: number; wartend: number; gestaut: number; abgelehntHeute: number; stand?: string }

/**
 * Ereignisse (09.10., E1): wie viele in 24 h kamen, ob welche länger als 1 h ohne zeitlichen Grund warten (Arbeiter steht, Sperre nicht lesbar,
 * Tageshöchstzahl, Head-Budget — Nachtruhe, Business-frei und Entprellen zählen nicht) und ob der Bestand voll war. Rein, getestet.
 */
export function ereignisBefunde(e: EreignisLageHoi | null | undefined): Befund[] {
  if (!e) return [];
  const rot = e.abgelehntHeute > 0, gelb = e.gestaut > 0;
  return [{
    id: 'ereignisse', bereich: 'app', label: 'Ereignisse für die Agenten', ampel: rot ? 'rot' : gelb ? 'gelb' : 'gruen',
    wert: `${e.letzte24h} in 24 h · ${e.wartend} wartend${e.gestaut ? ` · ${e.gestaut} länger als 1 h unverarbeitet` : ''}${e.abgelehntHeute ? ` · heute ${e.abgelehntHeute} abgelehnt` : ''}`,
    satz: rot ? 'Bestand voll — neue Ereignisse werden abgelehnt (nichts gekürzt); Quelle prüfen (läuft ein Abgleich Amok?)'
      : gelb ? 'Ereignisse warten ohne zeitlichen Grund — Arbeiter, Agenten-Einstellungen, Tageshöchstzahl oder Budget prüfen (Agenten › Läuft)'
        : 'Agenten reagieren auf Mail, Zahlung, Deal-Stufe, Anfrage, Absage und „An Manni geben“ — nur Kennungen, rollend 30 Tage',
  }];
}

/**
 * Agenten-Bestände (09.10., Agenten-Datenschicht): jede Nachricht/jeder Modellaufruf schreibt einen GANZEN Bestand — seit E3 (09.10.) nur noch den
 * Index der Person (Köpfe) und den einen Thread (`agenten-faden--<person>--<id>`), das KI-Protokoll je Tag. Wird einer trotzdem groß (Index
 * mit sehr vielen Threads, ein voller Thread), wird jedes Schreiben teuer. Der HOI meldet das, bevor es hängt: Befund ab 5 MB oder 200 ms.
 * Nur Zahlen, nie Bestandsnamen (sie tragen den Speichernamen einer Person). Muster an EINER Stelle (innen.ts zählt, hier wird bewertet).
 */
export interface AgentenBestandLage { anzahl: number; groesstesMb: number; ueberGrenze: number; schreibenMaxMs: number | null }
export const AGENTEN_BESTAND = /^(agenten-(faeden|faden|skills|skills-privat|plan|einstellung)--[a-z0-9-]+|ki-protokoll--\d{4}-\d{2}(-\d{2})?|ki-verbrauch|head-(sales|marketing|event)|heads-replay-[a-z]+|finanzchef|haushalt-chef--[a-z0-9-]+|zoe-auftraege(--[a-z0-9-]+--(business|privat|unklar))?|zoe-stapel(--[a-z0-9-]+--(business|privat|unklar))?|zoe-gedaechtnis(--[a-z0-9-]+--(business|privat|neutral))?|agent-log)$/;
export const AGENTEN_BESTAND_MB = 5;
export const AGENTEN_SCHREIBEN_MS = 200;
export function agentenBestandBefunde(a: AgentenBestandLage | null | undefined): Befund[] {
  if (!a || !a.anzahl) return [];
  const gross = a.ueberGrenze > 0, langsam = (a.schreibenMaxMs ?? 0) > AGENTEN_SCHREIBEN_MS;
  const ms0 = (x: number) => (x >= 1000 ? `${(x / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} s` : `${Math.round(x)} ms`);
  const was = [gross ? `${a.ueberGrenze} über ${AGENTEN_BESTAND_MB} MB` : '', langsam ? `Schreiben über ${AGENTEN_SCHREIBEN_MS} ms` : ''].filter(Boolean).join(' · ');
  return [{
    id: 'agenten-bestaende', bereich: 'app', label: 'Agenten-Bestände', ampel: gross || langsam ? 'gelb' : 'gruen',
    wert: `${a.anzahl} Dateien · größte ${a.groesstesMb.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB${a.schreibenMaxMs != null ? ` · Schreiben max ${ms0(a.schreibenMaxMs)}` : ''}`,
    satz: gross || langsam ? `${was} — jede Nachricht schreibt Index und Thread ganz (seit E3 geteilt): alte Threads löschen bzw. die Frist „zoe-verlauf“ prüfen; trägt das nicht, SQLite für reine Protokolle (UPDATES.md 09.10.)` : 'klein genug — jede Nachricht schreibt nur Index und ihren Thread',
  }];
}

/** Takt robust (09.10.): was die Läufe still behindern könnte — nur Zahlen und Zustände, nie Inhalte. */
export interface TaktRobustLage {
  /** Warteschlange der Läufe: Einträge, offen/laufend, harte Grenze, heute abgelehnt (voll). */
  warteschlange: { gesamt: number; aktiv: number; grenze: number; abgelehntHeute: number };
  /** Agenten-Einstellungen lesbar? false = fail-closed angehalten (wie Not-Aus). */
  sperreLesbar: boolean;
  /** Morgenlauf heute (ab 7 Uhr, solange er nicht durch ist): Fehlversuche, läuft gerade, übrige Läufe laufen ohne ihn. null = durch/zu früh. */
  tagesstart: { fehlversuche: number; laeuft: boolean; umgangen: boolean } | null;
  /** Heads, deren Freigabe-Liste in den letzten 7 Tagen voll war (neue Vorschläge abgelehnt). */
  headsVoll: { head: string; abgelehnt: number }[];
  /** Letzter Morgenlauf (heute oder gestern) mit gescheiterten Schritten (02.11., Prüfung C) — nur Tag und Zahl. Fehlt/null = keiner gescheitert. */
  schritteGescheitert?: { tag: string; anzahl: number } | null;
}

/** Befunde zu Takt und Warteschlange (09.10., Takt robust) — rein, getestet (tests/takt-robust.test.ts). */
export function taktRobustBefunde(t: TaktRobustLage | null | undefined): Befund[] {
  if (!t) return [];
  const b: Befund[] = [];
  const w = t.warteschlange;
  b.push({ id: 'warteschlange', bereich: 'app', label: 'Warteschlange der Läufe', ampel: w.abgelehntHeute ? 'rot' : w.gesamt >= w.grenze * 0.8 ? 'gelb' : 'gruen',
    wert: `${w.gesamt} von ${w.grenze} · ${w.aktiv} offen${w.abgelehntHeute ? ` · heute ${w.abgelehntHeute} abgelehnt` : ''}`,
    satz: w.abgelehntHeute ? 'voll — neue Läufe werden abgelehnt (nichts gekürzt); hängende Läufe prüfen (Agenten › Läuft), Arbeiter-Container ansehen' : w.gesamt >= w.grenze * 0.8 ? 'fast voll — erledigte räumen sich nach 7 Tagen weg; staut sich etwas?' : 'aufgeräumt — erledigte nach 7 Tagen, nie gekürzt' });
  if (!t.sperreLesbar) b.push({ id: 'agenten-sperre', bereich: 'app', label: 'Agenten-Einstellungen', ampel: 'rot', wert: 'nicht lesbar — alle Agenten angehalten', satz: 'der Bestand agenten-einstellung--<haushalt> ist beschädigt oder mit falschem Schlüssel — zur Sicherheit gilt Not-Aus; aus der Sicherung wiederherstellen (NOTFALL.md)' });
  const s = t.tagesstart;
  if (s && s.fehlversuche > 0) b.push({ id: 'morgenlauf', bereich: 'app', label: 'Morgenlauf', ampel: s.umgangen ? 'rot' : 'gelb', wert: `${s.fehlversuche} Fehlversuch${s.fehlversuche === 1 ? '' : 'e'} heute${s.laeuft ? ' · läuft gerade' : ''}`, satz: s.umgangen ? 'hakt — die übrigen Läufe (Heads, Head of Finance, Morgen-/Abendlauf, Tageslauf) laufen ohne ihn; Logs von /api/tagesstart prüfen' : 'scheitert — wird mit Pause erneut versucht; ab 3 Fehlversuchen bzw. ab Mittag laufen die übrigen Läufe ohne ihn' });
  if (t.schritteGescheitert?.anzahl) {
    const g = t.schritteGescheitert;
    b.push({ id: 'morgenlauf-schritte', bereich: 'app', label: 'Morgenlauf · Schritte', ampel: 'gelb', wert: `${g.anzahl} Schritt${g.anzahl === 1 ? '' : 'e'} gescheitert (${g.tag.slice(8, 10)}.${g.tag.slice(5, 7)}.)`, satz: 'der Lauf ist durch, aber einzelne Schritte (z. B. Mahnvorschläge, Rechnungen vorbereiten) liefen nicht — die Antwort von /api/tagesstart bzw. die Logs nennen sie; der nächste Morgenlauf versucht es wieder' });
  }
  for (const h of t.headsVoll) b.push({ id: `heads-voll:${h.head}`, bereich: 'app', label: `Freigabe-Liste ${h.head}`, ampel: 'rot', wert: `voll — ${h.abgelehnt} neue Vorschläge abgelehnt`, satz: 'zu viele offene Vorschläge — entscheiden (annehmen/ablehnen), dann nimmt der Head wieder neue auf; gekürzt wird nichts' });
  return b;
}

/** Zugang & Schlüssel (05.10., Paket „Zugang & Schlüssel härten“). */
export interface ZugangLage {
  /** Eigener Zulieferer-Schlüssel (MAKE_OS_ZULIEFERER_KEY) auf dem Server gesetzt? */
  zuliefererSchluessel: boolean;
  /** Letzter Übergangs-Aufruf: der Mac lieferte noch mit MAKE_OS_KEY von außen — null = nie. */
  zuliefererAltZuletzt: string | null;
  /** 2FA-Pflicht der Instanz und wie viele Konten ohne zweiten Faktor sind (nur Zahlen). */
  zweiFaktor?: { pflicht: boolean; ohne: number; konten: number };
  /**
   * Mac-Zulieferer an/aus (08.10., Lücke 10 — lib/zulieferer/schalter.ts). Aus → kein gelber Übergangs-Befund mehr; hatte die Instanz
   * einen Zulieferer (Altbestand, Übernahme), steht er grau „abgeschaltet“ da, sonst gar nicht.
   */
  zulieferer?: { aktiv: boolean; altbestand: boolean; uebernommen: boolean };
  /**
   * Kanal-Schlüssel (18.12., lib/zugang/kanal.ts): `schluessel` = MAKE_OS_KANAL_KEY gesetzt, `aktiv` = Telegram oder die Manni-Nummer auf
   * WhatsApp ist eingerichtet. Aktiv ohne Schlüssel → gelb (die Kanäle rufen Manni noch mit dem Dienstschlüssel).
   */
  kanal?: { schluessel: boolean; aktiv: boolean };
  /** Start-Riegel (lib/zugang/start-riegel.ts): Modus und Mängel (nur Namen, nie Werte). */
  riegel?: { modus: 'entwicklung' | 'aus' | 'lokal' | 'scharf' | 'streng'; maengel: { was: string; art: 'fehlt' | 'zu-kurz' | 'gesetzt' | 'abweichend'; satz?: string; hart: boolean }[] };
}

/**
 * Zugang & Schlüssel (05.10.): Zulieferer im Übergang → gelb, mit eigenem Schlüssel → grün; nie benutzt → kein Befund.
 * Seit 08.10. (Lücke 10): Zulieferer aus → der Befund entfällt (grau „abgeschaltet“, wenn es je einen gab).
 */
export function zugangBefunde(z: ZugangLage | undefined, jetzt: string): Befund[] {
  if (!z) return [];
  const b: Befund[] = [];
  const altTage = z.zuliefererAltZuletzt ? (Date.parse(jetzt) - Date.parse(z.zuliefererAltZuletzt)) / 864e5 : null;
  const zl = z.zulieferer;
  if (zl && !zl.aktiv) {
    if (zl.altbestand || zl.uebernommen || z.zuliefererAltZuletzt) b.push({ id: 'zulieferer', bereich: 'sicherheit', label: 'Mac-Zulieferer', ampel: 'grau', wert: 'abgeschaltet', satz: zl.uebernommen ? 'Erinnerungen sind als Aufgaben übernommen — alles läuft auf dem Server; am Mac den Dienst entfernen (scripts/mac-zulieferer-entfernen.sh)' : 'alles läuft auf dem Server; am Mac den Dienst entfernen (scripts/mac-zulieferer-entfernen.sh)' });
  } else if (z.zuliefererSchluessel) b.push({ id: 'zulieferer', bereich: 'sicherheit', label: 'Mac-Zulieferer', ampel: 'gruen', wert: 'eigener Schlüssel', satz: 'öffnet nur die Zulieferung — der Dienstschlüssel gilt nur noch von innen' });
  else if (altTage !== null && altTage <= 7) b.push({ id: 'zulieferer', bereich: 'sicherheit', label: 'Mac-Zulieferer', ampel: 'gelb', wert: 'liefert noch mit dem Dienstschlüssel', satz: 'Übergang: MAKE_OS_KEY reist noch übers Internet — Apple-Erinnerungen übernehmen und den Zulieferer ausschalten (Einstellungen › Verbindungen › Mac-Zulieferer, UPDATES.md 08.10. „Zulieferer aus“)' });
  const kn = z.kanal;
  if (kn?.aktiv && !kn.schluessel) b.push({ id: 'kanal-schluessel', bereich: 'sicherheit', label: 'Telegram/WhatsApp an Manni', ampel: 'gelb', wert: 'noch mit dem Dienstschlüssel', satz: 'Übergang: Telegram/WhatsApp sprechen Manni noch über den Dienstweg an — MAKE_OS_KANAL_KEY (≥ 32 Zeichen, openssl rand -hex 32) in die .env setzen und neu starten (UPDATES.md 18.12. „Kanal-Schlüssel“)' });
  else if (kn?.aktiv) b.push({ id: 'kanal-schluessel', bereich: 'sicherheit', label: 'Telegram/WhatsApp an Manni', ampel: 'gruen', wert: 'eigener Schlüssel', satz: 'öffnet nur das Manni-Gespräch — Geld, Außenwirkung und Löschen gibt nur der Klick in der Sitzung frei' });
  const zf = z.zweiFaktor;
  if (zf && zf.konten > 0) {
    if (zf.pflicht) b.push({ id: 'zwei-faktor', bereich: 'sicherheit', label: 'Zweiter Faktor', ampel: zf.ohne ? 'gelb' : 'gruen', wert: zf.ohne ? `Pflicht an · ${zf.ohne} noch ohne` : 'Pflicht an · alle Konten', satz: zf.ohne ? 'wer noch keinen hat, richtet ihn beim nächsten Anmelden ein' : 'jedes Konto meldet sich mit Passwort und Code an' });
    else b.push({ id: 'zwei-faktor', bereich: 'sicherheit', label: 'Zweiter Faktor', ampel: zf.ohne ? 'gelb' : 'gruen', wert: zf.ohne ? `keine Pflicht · ${zf.ohne} von ${zf.konten} ohne` : 'keine Pflicht · alle haben ihn', satz: zf.ohne ? 'für Kundendaten: Konto › Zugang der Instanz › „Zweiter Faktor für alle Pflicht“' : 'Pflicht einschalten, damit es so bleibt (Konto › Zugang der Instanz)' });
  }
  const r = z.riegel;
  if (r && r.modus !== 'entwicklung' && r.modus !== 'lokal') {
    const liste = r.maengel.map(m => `${m.was} ${m.art === 'fehlt' ? 'fehlt' : m.art === 'gesetzt' ? 'gesetzt' : m.art === 'abweichend' ? 'weicht ab' : 'zu kurz'}`).join(', ');
    if (r.modus === 'aus') b.push({ id: 'start-riegel', bereich: 'sicherheit', label: 'Start-Riegel', ampel: 'rot', wert: 'ausgeschaltet', satz: 'MAKE_OS_START_RIEGEL=aus — nur für Sandbox/Prüfbau; auf dieser Instanz die Zeile aus der .env nehmen' });
    else if (r.maengel.length) b.push({ id: 'start-riegel', bereich: 'sicherheit', label: 'Start-Riegel', ampel: 'gelb', wert: `${r.modus}: ${liste}`, satz: 'fehlende oder kurze Geheimnisse setzen (openssl rand -hex 32), dann MAKE_OS_START_RIEGEL=streng (UPDATES.md › „Zugang & Schlüssel härten“)' });
    else if (r.modus === 'scharf') b.push({ id: 'start-riegel', bereich: 'sicherheit', label: 'Start-Riegel', ampel: 'gruen', wert: 'scharf — alle Geheimnisse gesetzt', satz: 'bereit für MAKE_OS_START_RIEGEL=streng (dann bricht auch ein kurzer Schlüssel oder fehlender Pepper den Start ab)' });
    else b.push({ id: 'start-riegel', bereich: 'sicherheit', label: 'Start-Riegel', ampel: 'gruen', wert: 'streng', satz: 'ohne Datenschlüssel, Pepper oder SESSION_SECRET (je ≥ 32 Zeichen) startet MAKE OS nicht' });
  }
  return b;
}

/**
 * KI-Prüfendpunkt (09.10., lib/ki/pruefendpunkt.ts): in Produktion ohne Demo gesetzt → ROT (wird ignoriert, gehört nicht in die .env); wirksam
 * (Demo/Entwicklung, loopback) → gelb „Antworten sind erfunden“; gesetzt, aber ignoriert (kein loopback) → gelb. Nicht gesetzt → kein Befund.
 */
/**
 * KI-Guthaben und -Budget (18.12., „ausfallsicher“; rein): Guthaben leer OHNE Ersatz-Zugang → rot, MIT Ersatz → gelb (ein anderer Zugang
 * antwortet); kein Schlüssel ohne Ersatz → grau. Budget ≥ 80 % → gelb, erreicht (100 %) → rot (es geht kein Modellaufruf mehr hinaus).
 */
export function kiBefunde(ki: InnenLage['ki']): Befund[] {
  const ersatz = !!ki.ersatz;
  const b: Befund[] = [];
  if (!ki.schluessel && !ersatz) b.push({ id: 'ki', bereich: 'app', label: 'KI-Guthaben', ampel: 'grau', wert: 'kein Schlüssel', satz: 'ANTHROPIC_API_KEY fehlt und kein Ersatz-Zugang eingerichtet — Agenten mit KI stehen, Regel-Läufe laufen' });
  else if (!ki.schluessel) b.push({ id: 'ki', bereich: 'app', label: 'KI-Guthaben', ampel: 'gruen', wert: 'über den Ersatz-Zugang', satz: 'kein Schlüssel für die erste Wahl — der eingerichtete Ersatz-Zugang (mindestens gleich geschützt) antwortet' });
  else if (ki.guthabenLeerSeit) b.push({ id: 'ki', bereich: 'app', label: 'KI-Guthaben', ampel: ersatz ? 'gelb' : 'rot', wert: `leer seit ${ki.guthabenLeerSeit.slice(11, 16)} Uhr${ersatz ? ' · Ersatz übernimmt' : ''}`,
    satz: ersatz ? 'beim Anbieter aufladen — bis dahin antwortet der Ersatz-Zugang (mindestens gleich geschützt)' : 'console.anthropic.com aufladen — bis dahin pausieren alle KI-Aufrufe (halbstündlich ein Versuch), Regel-Läufe laufen weiter; ein Ersatz-Zugang ist nicht eingerichtet' });
  else b.push({ id: 'ki', bereich: 'app', label: 'KI-Guthaben', ampel: 'gruen', wert: 'verfügbar', satz: 'Modellaufrufe gehen durch' });
  const st = ki.budgetStufe ?? 0;
  if (st >= 80) b.push({ id: 'ki-budget', bereich: 'app', label: 'KI-Budget', ampel: st >= 100 ? 'rot' : 'gelb', wert: st >= 100 ? 'erreicht' : `über ${st} %`,
    satz: st >= 100 ? 'kein Modellaufruf mehr — automatische Läufe nutzen ihr Regelwerk; Budget unter Einstellungen › Datenschutz › KI anheben' : 'bald erreicht — Budget unter Einstellungen › Datenschutz › KI prüfen' });
  return b;
}

export function kiPruefBefunde(p: { gesetzt: boolean; aktiv: boolean; produktion: boolean } | undefined): Befund[] {
  if (!p?.gesetzt) return [];
  if (p.produktion && !p.aktiv) return [{ id: 'ki-pruefendpunkt', bereich: 'sicherheit', label: 'KI-Prüfendpunkt', ampel: 'rot', wert: 'gesetzt in Produktion', satz: 'MAKE_OS_KI_PRUEFENDPUNKT ist nur für lokale Prüfungen — wird hier ignoriert; die Zeile aus der .env nehmen und neu starten' }];
  if (p.aktiv) return [{ id: 'ki-pruefendpunkt', bereich: 'app', label: 'KI-Prüfendpunkt', ampel: 'gelb', wert: 'Prüfmodell aktiv', satz: 'alle Modell-Antworten kommen vom nachgebauten Prüfmodell (lokal) — erfunden, kein echter KI-Aufruf' }];
  return [{ id: 'ki-pruefendpunkt', bereich: 'app', label: 'KI-Prüfendpunkt', ampel: 'gelb', wert: 'gesetzt, aber ignoriert', satz: 'Ziel ist nicht 127.0.0.1/localhost/[::1] — die Variable entfernen' }];
}

/** Protokoll-Kette (HOI): Ergebnis der letzten Prüfung (lib/store/protokoll-kette.ts) — nur Zahlen und Dateinamen. */
export interface KettenLage { zeit: string; ok: boolean; dateien: number; eintraege: number; fehler: number; warnungen: number; getilgt: number; namen: string[] }

/** Befund zur Protokoll-Kette (rein): Bruch = rot, ungesiegelt/alt = gelb, sonst „Protokoll unverändert ✓“. */
export function kettenBefunde(k: KettenLage | null | undefined, jetzt?: string): Befund[] {
  if (k === undefined) return [];
  if (k === null) return [{ id: 'protokoll-kette', bereich: 'sicherheit', label: 'Protokolle (Hash-Kette)', ampel: 'grau', wert: 'noch nicht geprüft', satz: 'die nächtliche Durchsicht prüft Änderungs-, Lese- und Anmeldeprotokoll ab 4 Uhr — oder Einstellungen › Datenschutz › Nachweise › „Jetzt prüfen“' }];
  const alt = jetzt ? (Date.parse(jetzt) - Date.parse(k.zeit)) / 3_600_000 : 0;
  const ampel: Ampel = !k.ok ? 'rot' : k.warnungen || alt > 30 ? 'gelb' : 'gruen';
  return [{
    id: 'protokoll-kette', bereich: 'sicherheit', label: 'Protokolle (Hash-Kette)', ampel,
    wert: k.ok ? `Protokoll unverändert ✓ · ${k.dateien} Dateien · ${k.eintraege} Einträge${k.getilgt ? ` · ${k.getilgt} nach Art. 17 getilgt` : ''}` : `${k.fehler} Datei${k.fehler === 1 ? '' : 'en'} mit Bruch: ${k.namen.slice(0, 3).join(', ')}${k.namen.length > 3 ? ' …' : ''}`,
    satz: !k.ok ? 'ein Protokoll wurde verändert, gekürzt, vertauscht oder zurückgespielt — Einstellungen › Datenschutz › Nachweise zeigt wo; mit den Sicherungen vom Vortag vergleichen und als mögliche Datenpanne prüfen (datenschutz/DATENPANNEN.md)'
      : k.warnungen ? `${k.warnungen} Datei${k.warnungen === 1 ? '' : 'en'} noch ohne vollständiges Siegel — wird beim nächsten Anhängen bzw. nachts nachgeholt`
      : alt > 30 ? 'letzte Prüfung älter als 30 Stunden — läuft die nächtliche Durchsicht?' : 'Änderungs-, Lese- und Anmeldeprotokoll lückenlos verkettet und gesiegelt',
  }];
}

/** Brain-Index (HOI): nur Zustände und Zahlen, nie Inhalte. */
export interface BrainIndexLage {
  ort: 'tmpfs' | 'arbeitsspeicher' | 'platte';
  grund: string;
  klartextAufPlatte: boolean;
  /** Liegt noch ein alter Klartext-Index im Datenordner? */
  altDateiDa: boolean;
  groesseMb: number;
  /** Größenlimit des tmpfs (MB) — null ohne tmpfs. */
  grenzeMb: number | null;
  notizen: number;
  bereit: boolean;
  neubau: { fertig: string | null; dauerMs: number | null; fehler: string | null };
}

/** Befund zum Brain-Index (rein): Klartext auf der Platte = rot, Altdatei/voll/Neubau gescheitert = gelb. */
export function brainIndexBefunde(b: BrainIndexLage | null | undefined, verschluesselt: boolean, laufzeitStunden: number): Befund[] {
  if (!b) return [];
  const voll = b.grenzeMb ? b.groesseMb / b.grenzeMb : 0;
  const rot = verschluesselt && b.klartextAufPlatte;
  const nichtGebaut = !b.bereit && laufzeitStunden > 0.5;
  const gelb = b.altDateiDa || voll > 0.8 || !!b.neubau.fehler || nichtGebaut;
  const ortText = b.ort === 'tmpfs' ? 'tmpfs (nur Arbeitsspeicher)' : b.ort === 'arbeitsspeicher' ? 'Arbeitsspeicher des Prozesses' : 'Datei auf der Platte';
  return [{
    id: 'brain-index', bereich: 'sicherheit', label: 'Brain-Index (Suche)', ampel: rot ? 'rot' : gelb ? 'gelb' : 'gruen',
    wert: `${ortText} · ${dez(b.groesseMb)} MB${b.grenzeMb ? ` von ${b.grenzeMb} MB` : ''} · ${b.notizen} Notizen${b.neubau.dauerMs != null ? ` · Neubau ${dez(b.neubau.dauerMs / 1000)} s` : ''}`,
    satz: rot ? 'Index im Klartext auf der Platte (Notweg MAKE_OS_BRAIN_INDEX_PLATTE=1) — Variable entfernen, docker compose up -d'
      : b.altDateiDa ? 'alter Klartext-Index liegt noch im Datenordner — wird beim nächsten Start überschrieben und gelöscht (oder: App neu starten)'
      : b.neubau.fehler ? `Neubau nach dem Start gescheitert: ${b.neubau.fehler.slice(0, 100)} — Manni sucht bis dahin über die Dateien`
      : nichtGebaut ? 'Index noch nicht gebaut — Manni sucht über die Dateien (langsamer); Takt und Vault prüfen'
      : voll > 0.8 ? 'tmpfs fast voll — Größenlimit in compose.yml (/brain-index size=…) erhöhen'
      : b.ort === 'platte' ? 'ohne Datenschlüssel (lokal): Datei im Datenordner wie die Bestände' : 'nie im Klartext auf der Platte — nach jedem Start aus Vault und verschlüsselten Beständen neu gebaut',
  }];
}

/** Zustand von Gmail (HOI): worst case über alle Personen mit Gmail. */
export interface GmailLage {
  personen: number;
  vorMin: number | null;
  veraltet: boolean;
  /** Verbindungen, die Google nicht mehr akzeptiert. */
  getrennt: number;
  fehler?: string;
  push: { aktiv: number; von: number; moeglich: boolean };
}

/** Zustand der WHOOP-Verbindungen je Person (08.10.) — nur Zähler, nie Adressen, WHOOP-Kennungen oder Werte. */
export interface WhoopLage {
  personen: number;
  /** Verbindungen, deren Erneuern WHOOP abgelehnt hat. */
  getrennt: number;
  /** Ältester gelungener Abgleich (Minuten) über die verbundenen Personen — null: eine Person noch nie. */
  vorMin: number | null;
  veraltet: number;
  fehler: number;
  /** Personen, für die in den letzten 48 h ein Webhook ankam. */
  webhook: number;
  /** Verbunden, aber ohne Einwilligung (a) — es wird nichts abgeglichen. */
  ohneEinwilligung: number;
  /** Öffentliche HTTPS-Adresse da (sonst keine Webhooks möglich). */
  webhookMoeglich: boolean;
}

/** Befund zu WHOOP (rein): getrennt = rot, kein Abgleich seit 26 h = gelb (seit 3 Tagen rot), sonst grün. */
export function whoopBefunde(w: WhoopLage | null | undefined): Befund[] {
  if (!w || !w.personen) return [];
  const alt = w.vorMin;
  const aktiv = w.personen - w.getrennt - w.ohneEinwilligung;
  const ampel: Ampel = w.getrennt ? 'rot' : aktiv > 0 && (alt === null || alt >= 3 * 24 * 60) ? 'rot' : w.veraltet || w.fehler ? 'gelb' : 'gruen';
  return [{
    id: 'whoop', bereich: 'app', label: 'WHOOP je Person', ampel,
    wert: `${w.personen} ${w.personen === 1 ? 'Person' : 'Personen'} · ${aktiv <= 0 ? 'kein aktiver Abgleich' : alt === null ? 'noch nie abgeglichen' : `ältester Abgleich vor ${alt < 120 ? `${alt} min` : `${Math.round(alt / 60)} h`}`} · Webhook ${w.webhookMoeglich ? `${w.webhook}/${Math.max(0, aktiv)}` : 'aus'}`,
    satz: w.getrennt ? `${w.getrennt} WHOOP-Verbindung${w.getrennt === 1 ? '' : 'en'} getrennt — die Person selbst: Gesundheit › WHOOP „neu verbinden“ (sie hat eine Glocke)`
      : w.veraltet || w.fehler ? 'Abgleich steht bei mindestens einer Person — ihre Körperwerte sind alt'
      : w.ohneEinwilligung ? `${w.ohneEinwilligung} verbunden, aber ohne Einwilligung — es wird nichts abgeglichen`
      : w.webhookMoeglich && w.webhook ? 'Abgleich läuft (Webhooks von WHOOP, Rückfall alle 6 Stunden)' : 'Abgleich läuft stündlich (keine Webhooks angekommen)',
  }];
}

/** Zustand des Brevo-Abgleichs (13.11.) — nur Zustände und Zeiten, nie der Schlüssel, nie Werte. */
export interface BrevoLage {
  /** Schlüssel am Server hinterlegt (sonst kein Befund). */
  eingerichtet: boolean;
  zustand: 'nie' | 'ok' | 'fehler' | 'abgelehnt' | 'pause';
  /** Minuten seit dem letzten gelungenen Abgleich — null: noch nie. */
  erfolgVorMin: number | null;
  /** Anfragen des letzten Laufs (Grenze bei Brevo: 100 je Stunde im General-Tarif). */
  anfragen: number | null;
  /** Paket C „Deal gewonnen“ (13.11.) — nur Zähler: offene Karten, übergangene (Grenze), Fehlversuche des Abgleichs, Webhook abgelehnt (seit Start). */
  gewonnen?: { an: boolean; offen: number; uebergangen: number; fehlversuche: number; webhookAbgelehnt: number; pingVorMin: number | null } | null;
  /** Paket E „Ausgang MAKE OS → Brevo“ (13.11.) — nur Zähler: offene und gescheiterte Aufträge, ältester offener (Minuten). Nie Inhalte. */
  ausgang?: { an: boolean; offen: number; gescheitert: number; aeltesterOffenMin: number | null } | null;
  /** Schalter „CRM in Brevo“ steht an, aber Brevo ist nicht eingerichtet (Prüfung 13.11.) — die Markttraktion läuft dann wie ohne Brevo. */
  quelleOhneEinrichtung?: boolean;
  /** Prüfung 13.11. (B5): gemeinsames Stundenfenster aller schreibenden Aufrufe — nur Zahlen. */
  schreibBudget?: { grenze: number; genutzt: number; abgewiesen: number } | null;
  /** Rückmeldungen zu versendeten Mails (13.11.) — nur Zahlen: Token gesetzt, Minuten seit dem letzten angenommenen Aufruf bzw. der letzten
   *  verarbeiteten Rückmeldung (null: noch nie), wartende in der Schlange, abgelehnte Aufrufe (401) seit dem Start. */
  rueckmeldung?: { eingerichtet: boolean; letzteVorMin: number | null; wartend: number; abgelehnt: number;
    /** 14.11. (M1): Nacharbeit nach dem Lauf (Sperrliste, Firmen, Liste „ohne Kontakt“), die noch nicht gelungen ist — nur Zahlen. */
    nacharbeit?: { offen: number; versuche: number; seitMin: number } | null } | null;
}

/** Befund zu Brevo (rein): nicht eingerichtet → keiner (Schalter trotzdem an → gelb); Schlüssel abgelehnt → rot; letzter Erfolg > 3 h (oder noch nie, nach einem Fehlversuch) → gelb; sonst grün. */
export function brevoBefunde(l: BrevoLage | null | undefined): Befund[] {
  if (l && !l.eingerichtet && l.quelleOhneEinrichtung) {
    return [{ id: 'brevo', bereich: 'app', label: 'Brevo (Kennzahlen)', ampel: 'gelb', wert: 'Schalter „CRM in Brevo“ an · nicht eingerichtet',
      satz: 'Brevo als Quelle gewählt, aber nicht eingerichtet — Schlüssel am Server hinterlegen (deploy/brevo-verbinden.sh) oder den Schalter in der Brevo-Karte ausschalten; bis dahin läuft die Markttraktion wie ohne Brevo' }];
  }
  if (!l || !l.eingerichtet) return [];
  const alt = l.erfolgVorMin;
  const steht = l.zustand !== 'nie' && (alt === null || alt > 180);
  const ampel: Ampel = l.zustand === 'abgelehnt' ? 'rot' : steht ? 'gelb' : 'gruen';
  return [{
    id: 'brevo', bereich: 'app', label: 'Brevo (Kennzahlen)', ampel,
    wert: `${alt === null ? 'noch nie abgeglichen' : `letzter Abgleich vor ${alt < 120 ? `${alt} min` : `${Math.round(alt / 60)} h`}`}${l.anfragen !== null ? ` · ${l.anfragen} Anfragen im letzten Lauf` : ''}`,
    satz: l.zustand === 'abgelehnt' ? 'Brevo lehnt den API-Schlüssel ab — am Server neu hinterlegen (deploy/brevo-verbinden.sh)'
      : steht ? `Abgleich steht${l.zustand === 'pause' ? ' (Brevo bittet um Pause)' : ''} — die Markttraktion zeigt alte Brevo-Zahlen`
      : l.zustand === 'nie' ? 'Eingerichtet — der erste Abgleich läuft mit dem nächsten Takt' : 'Abgleich läuft stündlich (nur Summen je Tag)',
  }, ...brevoGewonnenBefund(l.gewonnen), ...brevoAusgangBefund(l.ausgang), ...brevoBudgetBefund(l.schreibBudget), ...brevoRueckmeldungBefund(l.rueckmeldung)];
}

/** Ab so vielen abgelehnten Aufrufen (401) seit dem Start ist es rot — jemand probiert Tokens oder das Token in Brevo ist veraltet. */
export const RM_ABGELEHNT_ROT = 20;

/**
 * Befund „Rückmeldungen“ (13.11., rein): kein Token → keiner; ≥ 20 abgelehnte Aufrufe → rot; eingerichtet, aber noch nie bzw. seit 7 Tagen nichts
 * gekommen → gelb („Webhook in Brevo prüfen“); Schlange staut sich (> 500) → gelb; sonst grün. Nur Zahlen.
 */
export function brevoRueckmeldungBefund(r: BrevoLage['rueckmeldung']): Befund[] {
  if (!r || !r.eingerichtet) return [];
  const still = r.letzteVorMin === null || r.letzteVorMin > 7 * 24 * 60;
  const stau = r.wartend > 500;
  const ampel: Ampel = r.abgelehnt >= RM_ABGELEHNT_ROT ? 'rot' : still || stau ? 'gelb' : 'gruen';
  const vor = r.letzteVorMin === null ? 'noch nie etwas angekommen' : `letzte vor ${r.letzteVorMin < 120 ? `${r.letzteVorMin} min` : r.letzteVorMin < 2880 ? `${Math.round(r.letzteVorMin / 60)} h` : `${Math.round(r.letzteVorMin / 1440)} Tagen`}`;
  return [{
    id: 'brevo-rueckmeldung', bereich: 'app', label: 'Brevo (Mail-Rückmeldungen)', ampel,
    wert: `${vor}${r.wartend ? ` · ${r.wartend} wartend` : ''}${r.abgelehnt ? ` · ${r.abgelehnt} abgelehnt seit Start` : ''}`,
    satz: ampel === 'rot' ? 'Viele Aufrufe mit falschem Token — Token in Brevo und am Server abgleichen (deploy/brevo-verbinden.sh); bleibt es, versucht jemand von außen'
      : still ? 'Token gesetzt, aber seit 7 Tagen keine Rückmeldung von Brevo — Webhook in Brevo prüfen (Adresse, Ereignisse, Token)'
      : stau ? 'Rückmeldungen stauen sich — der Takt arbeitet sie ab; bleibt es, Kartei/Bestand prüfen'
      : 'Rückmeldungen kommen an (zugestellt, geöffnet, Rückläufer, Abmeldungen)',
  }, ...brevoNacharbeitBefund(r.nacharbeit)];
}

/**
 * Befund „Nacharbeit der Rückmeldungen“ (14.11., M1, rein): nichts offen → keiner; offen seit > 60 min oder ≥ 3 Fehlversuche → gelb; ≥ 10 Fehlversuche
 * → rot (Sperrliste/Firmen-Sperre bleiben aus — eine Abmeldung wirkt dann nur am Kontakt). Nur Zahlen.
 */
export function brevoNacharbeitBefund(n: { offen: number; versuche: number; seitMin: number } | null | undefined): Befund[] {
  if (!n || n.offen <= 0) return [];
  const ampel: Ampel = n.versuche >= 10 ? 'rot' : n.versuche >= 3 || n.seitMin > 60 ? 'gelb' : 'gruen';
  if (ampel === 'gruen') return [];
  return [{
    id: 'brevo-rueckmeldung-nacharbeit', bereich: 'app', label: 'Brevo (Nacharbeit der Rückmeldungen)', ampel,
    wert: `${n.offen} offen · ${n.versuche} Fehlversuche · seit ${n.seitMin < 120 ? `${n.seitMin} min` : `${Math.round(n.seitMin / 60)} h`}`,
    satz: 'Sperrliste, Firmen-Sperre oder die Liste „ohne Kontakt“ ließen sich nach einer Rückmeldung nicht schreiben — der Takt versucht es weiter; bleibt es, Bestände (Sperrliste, CRM) prüfen',
  }];
}

/** Befund „Schreib-Budget“ (Prüfung 13.11., B5, rein): nur wenn in diesem Fenster ein Schreibaufruf zurückgehalten wurde → gelb. */
export function brevoBudgetBefund(b: BrevoLage['schreibBudget']): Befund[] {
  if (!b || b.abgewiesen <= 0) return [];
  return [{ id: 'brevo-budget', bereich: 'app', label: 'Brevo (Schreib-Budget)', ampel: 'gelb', wert: `${b.genutzt} von ${b.grenze} diese Stunde · ${b.abgewiesen} zurückgehalten`,
    satz: 'Das Stundenbudget für Schreibaufrufe an Brevo ist aufgebraucht — zurückgehaltene Aufträge gehen im nächsten Fenster raus' }];
}

/** Befund „Ausgang“ (Paket E, rein): aus und leer → keiner; gescheiterte Aufträge oder ein offener älter als 6 h → gelb; sonst grün. Nur Zähler. */
function brevoAusgangBefund(a: BrevoLage['ausgang']): Befund[] {
  if (!a || (!a.an && !a.offen && !a.gescheitert)) return [];
  const steht = a.aeltesterOffenMin !== null && a.aeltesterOffenMin > 360;
  const gelb = a.gescheitert > 0 || steht;
  return [{
    id: 'brevo-ausgang', bereich: 'app', label: 'Brevo (Automatik)', ampel: gelb ? 'gelb' : 'gruen',
    wert: `${a.offen} offen${a.gescheitert ? ` · ${a.gescheitert} gescheitert` : ''}${a.aeltesterOffenMin !== null ? ` · ältester offen seit ${a.aeltesterOffenMin < 120 ? `${a.aeltesterOffenMin} min` : `${Math.round(a.aeltesterOffenMin / 60)} h`}` : ''}`,
    satz: a.gescheitert > 0 ? 'Brevo hat Aufträge abgelehnt (z. B. Liste oder Attribut fehlt) — Zuordnung in der Brevo-Karte prüfen'
      : steht ? 'Aufträge an Brevo warten lange — Verbindung oder Pause prüfen'
      : a.an ? 'Formulare, Ergebnisse und Abschlüsse gehen gebündelt an Brevo' : 'Automatik aus — es liegen noch Aufträge',
  }];
}

/** Befund „Deal gewonnen“ (Paket C, rein): aus → keiner; Abgleich scheitert ≥ 3× oder Karten übergangen → gelb; viele Webhook-Ablehnungen → gelb. */
function brevoGewonnenBefund(g: BrevoLage['gewonnen']): Befund[] {
  if (!g || !g.an) return [];
  const gelb = g.fehlversuche >= 3 || g.uebergangen > 0 || g.webhookAbgelehnt >= 20;
  return [{
    id: 'brevo-gewonnen', bereich: 'app', label: 'Brevo (Deal gewonnen)', ampel: gelb ? 'gelb' : 'gruen',
    wert: `${g.offen} offen${g.uebergangen ? ` · ${g.uebergangen} übergangen` : ''}${g.fehlversuche ? ` · ${g.fehlversuche} Fehlversuche` : ''}${g.webhookAbgelehnt ? ` · ${g.webhookAbgelehnt} Webhook abgelehnt` : ''} · ${g.pingVorMin === null ? 'kein Webhook bisher' : `letzter Webhook vor ${g.pingVorMin < 120 ? `${g.pingVorMin} min` : `${Math.round(g.pingVorMin / 60)} h`}`}`,
    satz: g.fehlversuche >= 3 ? 'Der Abgleich „Deal gewonnen“ scheitert wiederholt — Brevo-Verbindung prüfen'
      : g.uebergangen > 0 ? 'Karten-Grenze erreicht — gewonnene Deals wurden übergangen; offene Karten starten oder verwerfen'
      : g.webhookAbgelehnt >= 20 ? 'Viele Webhook-Aufrufe ohne gültigen Token — Token in Brevo und am Server vergleichen'
      : 'Gewonnene Deals werden erkannt (Webhook + Abgleich alle 15 Min.)',
  }];
}

/** Befund zu Gmail (rein): getrennt = rot, steht still = gelb/rot, sonst grün. */
export function gmailBefunde(g: GmailLage | null | undefined): Befund[] {
  if (!g || !g.personen) return [];
  const alt = g.vorMin;
  const ampel: Ampel = g.getrennt ? 'rot' : alt === null || alt >= 180 ? 'rot' : g.veraltet || g.fehler ? 'gelb' : 'gruen';
  return [{
    id: 'gmail', bereich: 'app', label: 'Gmail (Inbox)', ampel,
    wert: `${g.personen} ${g.personen === 1 ? 'Person' : 'Personen'} · ${alt === null ? 'noch nie abgeglichen' : `letzter Abgleich vor ${alt < 120 ? `${alt} min` : `${Math.round(alt / 60)} h`}`} · Push ${g.push.moeglich ? `${g.push.aktiv}/${g.push.von}` : 'aus'}`,
    satz: g.getrennt ? `${g.getrennt} Google-Verbindung${g.getrennt === 1 ? '' : 'en'} getrennt — in der Inbox („Gmail verbinden“) neu verbinden`
      : g.veraltet || g.fehler ? `Abgleich steht${g.fehler ? `: ${g.fehler.slice(0, 100)}` : ''} — die Inbox zeigt einen alten Stand`
      : g.push.moeglich ? 'Abgleich läuft (Push von Google, Rückfall alle 15 Minuten)' : 'Abgleich läuft alle 2 Minuten (kein Push: Pub/Sub nicht eingerichtet oder keine öffentliche HTTPS-Adresse)',
  }];
}

/** Zustand der IMAP-Postfächer (Inbox 2, 06.10.) — nur Zähler, nie Adressen oder Anbieter. */
export interface PostfachLage { postfaecher: number; anmeldung: number; fehler: number; veraltet: number; idle: number }

/** Befund zu den IMAP-Postfächern (rein): abgelehnte Anmeldung = rot (Person muss erneuern), Fehler/verzögert = gelb. */
export function postfachBefunde(p: PostfachLage | null | undefined): Befund[] {
  if (!p || !p.postfaecher) return [];
  const ampel: Ampel = p.anmeldung ? 'rot' : p.fehler || p.veraltet ? 'gelb' : 'gruen';
  return [{
    id: 'postfaecher', bereich: 'app', label: 'Postfächer (IMAP)', ampel,
    wert: `${p.postfaecher} ${p.postfaecher === 1 ? 'Postfach' : 'Postfächer'} · ${p.idle} mit IDLE${p.anmeldung ? ` · ${p.anmeldung} Anmeldung abgelehnt` : ''}${p.fehler ? ` · ${p.fehler} Fehler` : ''}`,
    satz: p.anmeldung ? `${p.anmeldung} Postfach${p.anmeldung === 1 ? '' : 'fächer'} braucht eine neue Anmeldung — die Person trägt in der Inbox › Postfächer „Verbindung erneuern“ ein (MAKE OS fragt bis dahin nicht weiter an)`
      : p.fehler || p.veraltet ? 'Ein Abgleich steht oder ist verzögert — der Takt versucht es mit Pause weiter' : 'Abgleich läuft (IDLE sofort, sonst alle 2 Minuten)',
  }];
}

/**
 * Brücke „Belegt“ (27.11., lib/bruecke/leser.ts): die Business-Instanz liest die Belegt-Fenster der privaten Instanz. Ausgefallen heißt: die Belegung
 * ist unsicher (Buchungsseiten bieten nichts an, nie still „frei“) → gelb. Nur Zähler und Zustände; nicht eingerichtet → kein Befund.
 */
/** Private Instanz auf dem Server (27.11.): eingerichtet, aber Container tot, Sicherung zu alt/fehlt, Platte voll → gelb. Nicht eingerichtet → nichts. */
export function privatHostBefunde(p: HostLage['privat']): Befund[] {
  if (!p) return [];
  const probleme: string[] = [];
  if (p.container_laeuft === false) probleme.push('Container läuft nicht');
  const sa = p.sicherung_alter_stunden;
  if (sa == null) probleme.push('noch keine Sicherung');
  else if (sa > 30) probleme.push(`Sicherung ${Math.round(sa)} h alt`);
  if ((p.platte_belegt_prozent ?? 0) >= 85) probleme.push(`Platte ${p.platte_belegt_prozent} % belegt`);
  const aa = p.abholung_alter_stunden;
  if (aa != null && aa > 48) probleme.push(`Mac-Abholung ${Math.round(aa)} h her`);
  return [{ id: 'privat-instanz', bereich: 'server', label: 'Private Instanz', ampel: probleme.length ? 'gelb' : 'gruen', wert: probleme.length ? probleme.join(' · ') : `läuft · Sicherung vor ${Math.round(sa ?? 0)} h`, satz: probleme.length ? 'zweite Instanz /srv/make-os/privat: Container (docker compose ps), Nachtsicherung 03:35 (privat/sicherungen/protokoll.txt) und Platz prüfen' : 'Container läuft, Nachtsicherung frisch' }];
}
export interface BrueckeLageHoi {
  letzterErfolgVorMin: number | null;
  letzterFehlerVorMin: number | null;
  grund: 'netz' | 'zeit' | 'abgelehnt' | 'ungueltig' | 'fehler' | null;
  fehlerFolge: number;
  erfolge: number;
  fehler: number;
}
export function brueckeBefunde(l: BrueckeLageHoi | null | undefined): Befund[] {
  if (!l) return [];
  const ursache = l.grund === 'abgelehnt' ? 'die private Instanz lehnt den Schlüssel ab (MAKE_OS_BRUECKE_KEY auf beiden Seiten gleich?)'
    : l.grund === 'zeit' ? 'die private Instanz antwortet nicht rechtzeitig' : l.grund === 'ungueltig' ? 'die Antwort der privaten Instanz ist ungültig' : l.grund === 'netz' ? 'die private Instanz ist nicht erreichbar' : 'die private Instanz meldet einen Fehler';
  if (l.fehlerFolge > 0) return [{ id: 'bruecke', bereich: 'app', label: 'Brücke zur privaten Instanz', ampel: 'gelb', wert: 'nicht erreichbar', satz: `${ursache} — bis dahin gelten die Privat-Zeiten der Personen als unsicher: Buchungsseiten bieten für sie nichts an, Kapazität und freie Zeit rechnen nicht mit „frei“` }];
  if (l.letzterErfolgVorMin === null) return [{ id: 'bruecke', bereich: 'app', label: 'Brücke zur privaten Instanz', ampel: 'grau', wert: 'noch keine Anfrage', satz: 'eingerichtet; die erste Anfrage kommt mit der ersten Verfügbarkeitsrechnung (Kapazität, Buchungsseite, freie Zeit)' }];
  return [{ id: 'bruecke', bereich: 'app', label: 'Brücke zur privaten Instanz', ampel: 'gruen', wert: `zuletzt vor ${l.letzterErfolgVorMin} Min. erreicht`, satz: 'liefert nur „Belegt“-Zeitfenster — nie Titel, Ort oder Art' }];
}

/**
 * Zustand der WhatsApp-Business-Nummer (07.10. abends, lib/whatsapp/lage.ts) — NUR aus dem eigenen Zustand (kein Aufruf bei Meta): Alter
 * der letzten Meldung von Meta, abgelehnte Aufrufe ohne gültige Signatur, Schlüssel abgelehnt, Qualität/Durchsatz laut Meta (Cache),
 * Medien und Zustellung. Nie Nummern, nie Profilnamen, nie Texte.
 */
export interface WhatsappLage {
  /** Minuten seit der letzten Meldung von Meta (Webhook) — null: noch nie eine. */
  webhookVorMin: number | null;
  /** Aufrufe ohne gültige Signatur — gesamt und ob der letzte jünger als 24 Stunden ist. */
  abgelehnt: number;
  abgelehntFrisch: boolean;
  /** Meta hat den Zugriffsschlüssel abgelehnt (seit dem letzten Erfolg) → „Verbindung erneuern“. */
  token: boolean;
  /** Qualität laut Meta (GREEN · YELLOW · RED · UNKNOWN) — nur, wenn bekannt. */
  qualitaet?: string;
  /** Durchsatz laut Meta (z. B. STANDARD) — nur, wenn bekannt. */
  durchsatz?: string;
  /** Gespräche im Spiegel (Zahl). */
  gespraeche: number;
  /** Medien, die noch geladen werden bzw. endgültig scheiterten. */
  medienOffen: number;
  medienFehler: number;
  /** Ausgehende Nachrichten der letzten 7 Tage, die Meta als „nicht zugestellt“ meldete. */
  fehlgeschlagen7d: number;
}

/** Befund zur WhatsApp-Business-Nummer (rein): Schlüssel abgelehnt oder Qualität niedrig = rot; Auffälliges gelb; sonst grün. */
/** Kampagnen-Motor (lib/crm/kampagnen-motor.ts `kampagnenMotorLage`) — nur Zähler und Zeiten, nie Namen, Adressen oder Texte. */
export interface KampagnenMotorLageHoi { zuletzt: string | null; minutenSeit: number | null; fehlerTeile: { teil: string; n: number }[]; freigegeben: number; fehler: number; unklar: number; sequenzen: number; willkommenGescheitert?: number }

/**
 * Kampagnen-Motor (02.11., B-Prüfung Fund 5): läuft er (Herzschlag alle 2 Minuten aus dem Takt), scheitert ein Teil wiederholt, warten Mails?
 * Rot: seit über 30 Minuten kein Lauf, obwohl Sequenzen laufen bzw. Mails freigegeben sind — oder ein Teil scheitert ≥ 3-mal in Folge.
 * Gelb: ein Teil scheiterte zuletzt, Fehler bzw. „unklar“ im Stapel. Rein, getestet (tests/kg-versand.test.ts).
 */
export function kampagnenMotorBefunde(m: KampagnenMotorLageHoi | null | undefined): Befund[] {
  if (!m) return [];
  const arbeit = m.sequenzen > 0 || m.freigegeben > 0;
  const steht = arbeit && (m.minutenSeit === null || m.minutenSeit > 30);
  const hart = m.fehlerTeile.filter(t => t.n >= 3);
  const wg = m.willkommenGescheitert ?? 0;
  const ampel: Ampel = steht || hart.length ? 'rot' : m.fehlerTeile.length || m.fehler || m.unklar || wg ? 'gelb' : 'gruen';
  const teile = [
    m.minutenSeit === null ? 'noch nie gelaufen' : `letzter Lauf vor ${m.minutenSeit} Min.`,
    `${m.sequenzen} aktive Sequenz${m.sequenzen === 1 ? '' : 'en'}`, `${m.freigegeben} freigegeben`,
    ...(m.fehler ? [`${m.fehler} mit Fehler`] : []), ...(m.unklar ? [`${m.unklar} unklar`] : []),
    ...(m.fehlerTeile.length ? [`scheitert: ${m.fehlerTeile.map(t => `${t.teil} (${t.n}×)`).join(', ')}`] : []),
    ...(wg ? [`Willkommens-Strecke wartet bei ${wg} ${wg === 1 ? 'Person' : 'Personen'} (Mail gescheitert)`] : []),
  ];
  const satz = steht ? 'der Motor läuft nicht — es wird nichts vorbereitet, gesendet oder zurückgemeldet; Takt/Arbeiter prüfen (Logs „[kampagnen] Motor“)'
    : hart.length ? 'ein Teil des Motors scheitert wiederholt — die übrigen laufen weiter; Logs „[kampagnen] Motor ›“ prüfen'
    : m.fehlerTeile.length ? 'ein Teil scheiterte im letzten Lauf — wird im nächsten Takt erneut versucht'
    : m.fehler || m.unklar ? 'Mails mit Fehler bzw. „unklar“ warten im Mail-Stapel der Kampagnen auf einen Blick'
    : wg ? 'eine Willkommens-Mail scheiterte — die Strecke dieser Person steht, bis in der Karte „erneut“ oder „überspringen“ gewählt ist'
    : 'läuft — Sequenzen, Versand und Rückfluss im Takt';
  return [{ id: 'kampagnen-motor', bereich: 'app', label: 'Kampagnen-Motor', ampel, wert: teile.join(' · '), satz }];
}

export function whatsappBefunde(w: WhatsappLage | null | undefined): Befund[] {
  if (!w) return [];
  const alt = w.webhookVorMin;
  const q = (w.qualitaet ?? '').toUpperCase();
  const qText = q === 'GREEN' ? 'Qualität hoch' : q === 'YELLOW' ? 'Qualität mittel' : q === 'RED' ? 'Qualität niedrig' : null;
  const ampel: Ampel = w.token || q === 'RED' ? 'rot'
    : alt === null || w.abgelehntFrisch || q === 'YELLOW' || w.medienFehler > 0 || w.fehlgeschlagen7d > 0 ? 'gelb' : 'gruen';
  const teile = [
    `${w.gespraeche} ${w.gespraeche === 1 ? 'Gespräch' : 'Gespräche'}`,
    alt === null ? 'noch keine Meldung von Meta' : `letzte Meldung vor ${alt < 120 ? `${alt} min` : alt < 48 * 60 ? `${Math.round(alt / 60)} h` : `${Math.round(alt / 1440)} Tagen`}`,
    ...(qText ? [qText] : []), ...(w.durchsatz ? [`Durchsatz ${w.durchsatz}`] : []),
    ...(w.medienOffen ? [`${w.medienOffen} Medien offen`] : []), ...(w.medienFehler ? [`${w.medienFehler} Medien gescheitert`] : []),
    ...(w.fehlgeschlagen7d ? [`${w.fehlgeschlagen7d} nicht zugestellt (7 Tage)`] : []),
  ];
  const satz = w.token ? 'Meta lehnt den Zugriffsschlüssel ab — „Verbindung erneuern“: neuen dauerhaften Schlüssel des System-Users erzeugen und deploy/whatsapp-verbinden.sh erneut ausführen (Verify-Token behalten); bis dahin geht nichts raus'
    : q === 'RED' ? 'Meta stuft die Qualität der Nummer niedrig ein — Vorlagen und Ansprache prüfen, sonst drosselt Meta die Nummer'
    : alt === null ? 'Noch keine Meldung von Meta angekommen — Webhook bei Meta gespeichert und „messages“ abonniert? Eine Test-Nachricht an die Nummer zeigt es'
    : w.abgelehntFrisch ? `${w.abgelehnt} Aufruf${w.abgelehnt === 1 ? '' : 'e'} ohne gültige Signatur abgelehnt (zuletzt in den letzten 24 h) — stimmt das App-Geheimnis auf dem Server? Sonst klopft jemand an`
    : w.fehlgeschlagen7d ? 'Meta hat gesendete Nachrichten als nicht zugestellt gemeldet — Grund steht im Gespräch'
    : w.medienFehler ? 'Medien ließen sich nicht laden (Meta hält sie 7 Tage) — in WhatsApp ansehen'
    : q === 'YELLOW' ? 'Meta stuft die Qualität der Nummer mittel ein — im Auge behalten'
    : 'Webhook kommt an, Senden möglich (ruhige Zeiten ohne Meldung sind normal)';
  return [{ id: 'whatsapp', bereich: 'app', label: 'WhatsApp Business', ampel, wert: teile.join(' · '), satz }];
}

/**
 * Zustand der Manni-Nummer (08.10., lib/manni-whatsapp/lage.ts) — NUR aus dem eigenen Zustand (kein Aufruf bei Meta): Konflikt mit der
 * Business-Nummer, Schlüssel, Webhook, Signatur-Ablehnungen, Vorlage „Briefing bereit“, verbundene Personen (Zahl), Nachrichten fremder
 * Nummern (Zahl), Eingang, Zustellung. Nie Nummern, nie Namen, nie Texte.
 */
export interface ManniWhatsappLage {
  /** Manni-Nummer = Business-Nummer → Manni-Nummer aus. */
  konflikt: boolean;
  webhookVorMin: number | null;
  abgelehnt: number;
  abgelehntFrisch: boolean;
  token: boolean;
  /** Vorlage „Briefing bereit“: genehmigt (ok), fehlt/nicht genehmigt, oder noch nicht geprüft. */
  vorlage: 'ok' | 'fehlt' | 'ungeprueft';
  verbunden: number;
  mitInhalten: number;
  fremd: number;
  verworfen: number;
  eingangOffen: number;
  fehlgeschlagen7d: number;
}

/** Befund zur Manni-Nummer (rein): Konflikt oder Schlüssel abgelehnt = rot; Auffälliges gelb; sonst grün. */
export function manniWhatsappBefunde(w: ManniWhatsappLage | null | undefined): Befund[] {
  if (!w) return [];
  const label = 'Manni auf WhatsApp';
  if (w.konflikt) return [{ id: 'zoe-whatsapp', bereich: 'app', label, ampel: 'rot', wert: 'Manni-Nummer = Business-Nummer',
    satz: 'Die Manni-Nummer gleicht der Business-Nummer — sie bleibt aus (Hinweise an euch dürfen nie im Business-Postfach landen). Eine eigene Nummer eintragen: deploy/zoe-whatsapp-verbinden.sh' }];
  const alt = w.webhookVorMin;
  const ampel: Ampel = w.token ? 'rot'
    : w.abgelehntFrisch || (w.verbunden > 0 && w.vorlage === 'fehlt') || w.fehlgeschlagen7d > 0 || w.verworfen > 0 || w.eingangOffen > 5 ? 'gelb' : 'gruen';
  const teile = [
    `${w.verbunden} ${w.verbunden === 1 ? 'Person' : 'Personen'} verbunden${w.mitInhalten ? ` (${w.mitInhalten} mit Inhalten)` : ''}`,
    alt === null ? 'noch keine Meldung von Meta' : `letzte Meldung vor ${alt < 120 ? `${alt} min` : alt < 48 * 60 ? `${Math.round(alt / 60)} h` : `${Math.round(alt / 1440)} Tagen`}`,
    w.vorlage === 'ok' ? 'Vorlage genehmigt' : w.vorlage === 'fehlt' ? 'Vorlage fehlt/nicht genehmigt' : 'Vorlage ungeprüft',
    ...(w.fremd ? [`${w.fremd} von fremden Nummern (ignoriert)`] : []),
    ...(w.eingangOffen ? [`${w.eingangOffen} in Arbeit`] : []), ...(w.verworfen ? [`${w.verworfen} verworfen`] : []),
    ...(w.fehlgeschlagen7d ? [`${w.fehlgeschlagen7d} nicht zugestellt (7 Tage)`] : []),
  ];
  const satz = w.token ? 'Meta lehnt den Zugriffsschlüssel der Manni-Nummer ab — neuen dauerhaften Schlüssel erzeugen und deploy/zoe-whatsapp-verbinden.sh erneut ausführen (Verify-Token behalten); bis dahin laufen Hinweise über Telegram bzw. gar nicht'
    : w.abgelehntFrisch ? `${w.abgelehnt} Aufruf${w.abgelehnt === 1 ? '' : 'e'} ohne gültige Signatur abgelehnt (zuletzt in den letzten 24 h) — stimmt das App-Geheimnis der Manni-Nummer? Sonst klopft jemand an`
    : w.verbunden > 0 && w.vorlage === 'fehlt' ? 'Die Vorlage „Briefing bereit“ ist bei Meta nicht (oder nicht als UTILITY) genehmigt — außerhalb des 24-Stunden-Fensters erreicht Manni niemanden'
    : w.fehlgeschlagen7d ? 'Meta hat Nachrichten von Manni als nicht zugestellt gemeldet — Nummer der Person noch aktiv in WhatsApp?'
    : w.verworfen ? 'Nachrichten an Manni wurden verworfen (Eingang voll oder dreimal gescheitert) — Log prüfen'
    : w.eingangOffen > 5 ? 'Nachrichten an Manni warten auf Verarbeitung — läuft der Takt?'
    : w.verbunden === 0 ? 'Eingerichtet — noch niemand verbunden (Konto › Manni auf WhatsApp)'
    : 'Webhook kommt an, Manni erreicht die verbundenen Personen';
  return [{ id: 'zoe-whatsapp', bereich: 'app', label, ampel, wert: teile.join(' · '), satz }];
}

/**
 * Einrichtung der Verbindungen (08.10. spät, ONBOARDING_PLAN.md L23). Ist ein Anschluss am Server nicht eingerichtet, liefern die
 * Befunde oben gar nichts (`personen = 0` bzw. `null`) — man sähe nicht, dass etwas fehlt. Hier: je Anschluss EIN grauer Befund
 * „erwartet, noch nicht eingerichtet“ bzw. „eingerichtet, noch niemand verbunden“, mit dem Weg. Grau zählt nicht in die Gesamtampel.
 * Nur ja/nein — nie Werte, Adressen oder Namen.
 */
export interface EinrichtungLage {
  /** Google-Anwendung am Server eingerichtet (GOOGLE_CLIENT_ID/SECRET …). */
  google: boolean;
  /** WhatsApp-Business-Nummer am Server eingerichtet. */
  whatsapp: boolean;
  /** WHOOP-Anwendung am Server eingerichtet. */
  whoop: boolean;
  /** Manni-Nummer am Server eingerichtet (08.10.) — optional (ältere Lagen kennen das Feld nicht). */
  zoeWhatsapp?: boolean;
}

export function einrichtungBefunde(e: EinrichtungLage | null | undefined, innen?: Pick<InnenLage, 'kalenderGoogle' | 'gmail' | 'whoop'>): Befund[] {
  if (!e) return [];
  const b: Befund[] = [];
  const googleVerbunden = (innen?.kalenderGoogle?.personen ?? 0) + (innen?.gmail?.personen ?? 0) > 0;
  if (!e.google) b.push({ id: 'einrichtung-google', bereich: 'app', label: 'Google Workspace (Kalender, Gmail)', ampel: 'grau', wert: 'noch nicht eingerichtet',
    satz: 'Erwartet für Business-Kalender und Gmail — am Server deploy/google-verbinden.sh (Anleitungen GOOGLE_KALENDER_EINRICHTEN.md, GOOGLE_GMAIL_EINRICHTEN.md); danach verbindet jede Person selbst' });
  else if (!googleVerbunden) b.push({ id: 'einrichtung-google', bereich: 'app', label: 'Google Workspace (Kalender, Gmail)', ampel: 'grau', wert: 'eingerichtet · noch niemand verbunden',
    satz: 'Jede Person verbindet ihr Konto selbst: Kalender › Business „verbinden“ bzw. Inbox „Gmail verbinden“' });
  if (!e.whoop) b.push({ id: 'einrichtung-whoop', bereich: 'app', label: 'WHOOP', ampel: 'grau', wert: 'noch nicht eingerichtet',
    satz: 'Erwartet für Gesundheitswerte — WHOOP-Anwendung auf developer.whoop.com anlegen, dann am Server deploy/whoop-verbinden.sh; danach Gesundheit › WHOOP je Person' });
  else if (!(innen?.whoop?.personen)) b.push({ id: 'einrichtung-whoop', bereich: 'app', label: 'WHOOP', ampel: 'grau', wert: 'eingerichtet · noch niemand verbunden',
    satz: 'Jede Person verbindet ihr WHOOP-Konto selbst unter Gesundheit › WHOOP (vorher Einwilligung Gesundheit)' });
  if (!e.whatsapp) b.push({ id: 'einrichtung-whatsapp', bereich: 'app', label: 'WhatsApp Business', ampel: 'grau', wert: 'noch nicht eingerichtet',
    satz: 'Eigene Business-Nummer bei Meta (Cloud API) anlegen, dann am Server deploy/whatsapp-verbinden.sh — Schritte in UPDATES.md (07.10.)' });
  if (e.zoeWhatsapp === false) b.push({ id: 'einrichtung-zoe-whatsapp', bereich: 'app', label: 'Manni auf WhatsApp', ampel: 'grau', wert: 'noch nicht eingerichtet',
    satz: 'Erwartet als Weg aufs Handy (Briefing, Erinnerungen) — eigene Manni-Nummer bei Meta (eigene App), Vorlage „Briefing bereit“ einreichen, dann am Server deploy/zoe-whatsapp-verbinden.sh — Schritte in UPDATES.md (08.10.)' });
  return b;
}

/** Zustand der Google-Kalender (HOI): worst case über alle verbundenen Personen. */
export interface GoogleKalenderLage {
  personen: number;
  /** Älteste Frische (Minuten seit dem letzten gelungenen Abgleich) — null: einer noch nie. */
  vorMin: number | null;
  veraltet: boolean;
  /** Verbindungen, die Google nicht mehr akzeptiert (widerrufen/abgelaufen). */
  getrennt: number;
  fehler?: string;
  /** Push-Kanäle: wie viele laufen / von wie vielen Personen. */
  push: { aktiv: number; von: number; moeglich: boolean };
}

/** Befund zu den Google-Kalendern (rein): getrennt = rot, steht still = gelb/rot, sonst grün. */
export function googleKalenderBefunde(g: GoogleKalenderLage | null | undefined): Befund[] {
  if (!g || !g.personen) return [];
  const alt = g.vorMin;
  const ampel: Ampel = g.getrennt ? 'rot' : alt === null || alt >= 180 ? 'rot' : g.veraltet || g.fehler ? 'gelb' : 'gruen';
  return [{
    id: 'kalender-google', bereich: 'app', label: 'Google Kalender', ampel,
    wert: `${g.personen} ${g.personen === 1 ? 'Person' : 'Personen'} · ${alt === null ? 'noch nie abgeglichen' : `letzter Abgleich vor ${alt < 120 ? `${alt} min` : `${Math.round(alt / 60)} h`}`} · Push ${g.push.moeglich ? `${g.push.aktiv}/${g.push.von}` : 'aus'}`,
    satz: g.getrennt ? `${g.getrennt} Google-Verbindung${g.getrennt === 1 ? '' : 'en'} getrennt — in MAKE OS (Kalender › Einstellungen) neu verbinden`
      : g.veraltet || g.fehler ? `Abgleich steht${g.fehler ? `: ${g.fehler.slice(0, 100)}` : ''} — Kalender, Heute und Manni rechnen mit einem alten Stand`
      : g.push.moeglich ? 'Abgleich läuft (Push von Google, Rückfall alle 5–30 Minuten)' : 'Abgleich läuft alle 5 Minuten (kein Push: keine öffentliche HTTPS-Adresse)',
  }];
}

/** Zustand der iCloud-Verbindungen je Person (HOI, 07.10.): worst case über alle Personen — nie Namen, Titel oder Apple-IDs. */
export interface IcloudPersonenLage {
  personen: number;
  /** Älteste Frische (Minuten seit dem letzten gelungenen Abgleich) — null: eine Person noch nie. */
  vorMin: number | null;
  veraltet: number;
  /** Personen, deren App-Passwort Apple ablehnt. */
  anmeldung: number;
}

/** Befund zu den iCloud-Verbindungen je Person (rein): App-Passwort abgelehnt = rot, steht still = gelb/rot, sonst grün. */
export function icloudPersonenBefunde(g: IcloudPersonenLage | null | undefined): Befund[] {
  if (!g || !g.personen) return [];
  const alt = g.vorMin;
  const ampel: Ampel = g.anmeldung ? 'rot' : alt === null || alt >= 180 ? 'rot' : g.veraltet ? 'gelb' : 'gruen';
  return [{
    id: 'kalender-icloud-personen', bereich: 'app', label: 'iCloud-Kalender je Person', ampel,
    wert: `${g.personen} ${g.personen === 1 ? 'Person' : 'Personen'} · ${alt === null ? 'noch nie abgeglichen' : `ältester Abgleich vor ${alt < 120 ? `${alt} min` : `${Math.round(alt / 60)} h`}`}`,
    satz: g.anmeldung ? `${g.anmeldung} ${g.anmeldung === 1 ? 'Person' : 'Personen'}: Apple lehnt das App-Passwort ab — die Person selbst: Kalender › Einstellungen › iCloud „Verbindung erneuern“ (sie hat eine Glocke)`
      : alt === null || g.veraltet ? 'Abgleich steht bei mindestens einer Person — ihre Termine (und „Belegt“ für andere) sind alt'
      : 'Abgleich läuft je Person (alle 5 Minuten)',
  }];
}

export interface KalenderLage {
  vorMin: number | null; veraltet: boolean; fehler?: string; anmeldung?: boolean; hinweise: number; tz?: string;
  sicherung?: { letzter: string | null; kalender: number; fehler: number };
}

/** Befunde zum iCloud-Kalender (rein) — „still ausgefallener Abgleich“ soll auffallen (KALENDER_FEHLER_ABGLEICH #51). */
export function kalenderBefunde(k: KalenderLage | null | undefined, jetzt: string): Befund[] {
  if (!k) return [];
  const b: Befund[] = [];
  const alt = k.vorMin;
  const ampel: Ampel = k.anmeldung ? 'rot' : alt === null || alt >= 180 ? 'rot' : k.veraltet ? 'gelb' : k.hinweise ? 'gelb' : 'gruen';
  b.push({
    id: 'kalender', bereich: 'app', label: 'iCloud-Kalender', ampel,
    wert: `${alt === null ? 'noch nie abgeglichen' : `letzter Abgleich vor ${alt < 120 ? `${alt} min` : `${Math.round(alt / 60)} h`}`}${k.hinweise ? ` · ${k.hinweise} Kalender übersprungen` : ''}${k.tz ? ` · tz ${k.tz}` : ''}`,
    satz: k.anmeldung ? 'iCloud lehnt die Anmeldung ab (App-Passwort ungültig) — Kalender › Einstellungen › iCloud: Verbindung erneuern (oder deploy/icloud-verbinden.sh)'
      : k.veraltet ? `Abgleich steht${k.fehler ? `: ${k.fehler.slice(0, 100)}` : ''} — Heute, Buchungsseite und Manni rechnen mit einem alten Stand`
      : k.hinweise ? 'ein Kalender ist gesperrt (403) oder kam gekürzt — sein letzter Stand bleibt; Freigabe in Apple prüfen'
      : 'Abgleich läuft (alle 5 Minuten)',
  });
  if (k.sicherung) {
    const std = k.sicherung.letzter ? (Date.parse(jetzt) - Date.parse(k.sicherung.letzter)) / 3_600_000 : null;
    b.push({
      id: 'kalender-sicherung', bereich: 'sicherung', label: 'Kalender-Sicherung (ICS je Kalender)',
      ampel: std === null ? 'gelb' : k.sicherung.fehler ? 'gelb' : std <= 30 ? 'gruen' : std <= 54 ? 'gelb' : 'rot',
      wert: std === null ? 'noch keine' : `vor ${uhr(std)} · ${k.sicherung.kalender} Kalender${k.sicherung.fehler ? ` · ${k.sicherung.fehler} gescheitert` : ''}`,
      satz: std === null ? 'läuft nachts ab 03:00 im Takt — verschlüsselt ins Archiv, 14 Tage' : k.sicherung.fehler ? 'ein Kalender ließ sich nicht sichern — Stand kalender-sicherung ansehen' : std <= 30 ? 'täglich, verschlüsselt, 14 Tage' : 'Tagessicherung ausgefallen — Takt und iCloud prüfen',
    });
  }
  return b;
}

export interface Quantile { p50: number | null; p99: number | null; n: number }
export interface DatenschichtLage {
  sperrWarten: Quantile; sperrHalten: Quantile; schreiben: Quantile;
  zaehler: { '409': number; '413': number; sperrZeitlimit: number; sicherungFehler: number; klartextAbgelehnt: number };
  parseLangsam: { bestand: string; maxMs: number; mb: number }[];
  sicherungFehler: { anzahl: number; letzter?: string; zeit?: string };
  klartext: string[];
  tmpReste: number;
  fremderSchreiber: { pid: number; host: string } | null;
  schluesselQuelle: 'datei' | 'umgebung' | 'keiner';
  /**
   * Schreibformat der Hüllen (29.09. abends, MAKE_OS_FORMAT): kompatibel (Standard) = v1 wie der alte Online-Stand aeb4964,
   * Rückweg offen; v2 = Schlüssel-ID + AAD. `formatUnbekannt`: in der Variable steht ein Wert, den es nicht gibt.
   */
  format?: 'kompatibel' | 'v2';
  formatUnbekannt?: boolean;
}
/**
 * Ergebnis der Nachtsicherung (deploy/sicherung.sh). Seit 29.09. (Go-Live-Prüfung): `stufe` warnung = Archiv liegt
 * (`archiv: true`), aber nur mit Übergangs-Verschlüsselung (`verfahren: 'openssl'`) oder nicht vollständig geprüft
 * (Dateinamen in `pruefung.*FehlerNamen`) — `ok` ist dann false, der HOI zeigt rot.
 */
export interface SicherungLauf {
  zeit?: string; ok?: boolean; stufe?: 'ok' | 'warnung' | 'fehler'; archiv?: boolean; verfahren?: 'age' | 'openssl';
  grund?: string; datei?: string; groesse_mb?: number; dateien?: number; dauer_s?: number; schnappschuss?: string; ping?: string;
  pruefung?: { ok?: boolean; bestaende?: number; datensaetze?: number; fehler?: number; archivFehler?: number; ablageFehler?: number; fehlerNamen?: string[]; archivFehlerNamen?: string[]; ablageFehlerNamen?: string[] } | null;
}
export interface DurchsichtKurz { zeit: string; bestaende: number; zeilen: number; fehler: number; klartext: number; alteHuellen: number; alteForm: number; spruenge: { name: string; vorher: number; nachher: number }[]; tmpReste: number; verbindungen: { fehler: number; warnung: number; hinweis: number } | { nichtGeprueft: string } }

/** Eine Nachkommastelle in deutscher Form („0,4 MB“, nie „0.4“) — Textprüfung 09.10. */
const dez = (x: number) => x.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const uhr = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} Tage`);

export function befundeAus(innen: InnenLage, host: HostLage | null, aussen: AussenLage | null, jetzt: string): Befund[] {
  const b: Befund[] = [];
  const alterMin = (zeit?: string) => (zeit ? Math.round((Date.parse(jetzt) - Date.parse(zeit)) / 60_000) : null);

  // ── Server (Host-Skript) ──
  const hostAlter = alterMin(host?.zeit);
  if (!host || hostAlter === null) b.push({ id: 'host', bereich: 'server', label: 'Lage-Sammler', ampel: 'grau', wert: 'keine Daten', satz: 'deploy/lage-sammeln.sh läuft noch nicht (Cron alle 5 min) — Platte, Container, fail2ban und Sicherung bleiben unsichtbar.' });
  else {
    b.push({ id: 'host', bereich: 'server', label: 'Lage-Sammler', ampel: hostAlter <= 15 ? 'gruen' : hostAlter <= 60 ? 'gelb' : 'rot', wert: `vor ${hostAlter} min`, satz: hostAlter <= 15 ? 'meldet regelmäßig' : 'meldet nicht mehr — Cron oder Server prüfen' });
    const p = host.platte;
    if (p?.belegt_prozent != null) b.push({ id: 'platte', bereich: 'server', label: 'Platte', ampel: p.belegt_prozent < 80 ? 'gruen' : p.belegt_prozent < 90 ? 'gelb' : 'rot', wert: `${p.belegt_prozent} % belegt${p.frei_gb != null ? ` · ${p.frei_gb} GB frei` : ''}`, satz: p.belegt_prozent < 80 ? 'genug Platz' : 'aufräumen: Docker-Bilder, Logs, alte Sicherungen' });
    const s = host.speicher;
    if (s?.frei_mb != null && s.gesamt_mb) { const anteil = Math.round((s.frei_mb / s.gesamt_mb) * 100); b.push({ id: 'speicher', bereich: 'server', label: 'Arbeitsspeicher', ampel: anteil >= 15 ? 'gruen' : anteil >= 7 ? 'gelb' : 'rot', wert: `${s.frei_mb} MB frei${s.swap_belegt_mb ? ` · Swap ${s.swap_belegt_mb} MB` : ''}`, satz: anteil >= 15 ? 'Luft vorhanden' : 'knapp — Speichergrenzen der Container prüfen, Upgrade auf 4 GB erwägen' }); }
    const l = host.last;
    if (l?.m5 != null && l.kerne) { const q = l.m5 / l.kerne; b.push({ id: 'last', bereich: 'server', label: 'Auslastung (5 min)', ampel: q < 0.8 ? 'gruen' : q < 1.5 ? 'gelb' : 'rot', wert: `${l.m5.toFixed(2)} auf ${l.kerne} Kern${l.kerne > 1 ? 'en' : ''}`, satz: q < 0.8 ? 'ruhig' : 'dauerhaft ausgelastet — Läufe verteilen oder Kern dazu' }); }
    for (const c of host.container ?? []) {
      const tot = !/up/i.test(c.status); const krank = c.gesund && c.gesund !== 'healthy' && c.gesund !== 'none' && c.gesund !== '';
      b.push({ id: `container:${c.name}`, bereich: 'server', label: `Container ${c.name}`, ampel: tot ? 'rot' : krank ? 'rot' : (c.neustarts ?? 0) >= 3 ? 'gelb' : 'gruen', wert: `${c.status}${c.gesund ? ` · ${c.gesund}` : ''}${c.neustarts ? ` · ${c.neustarts} Neustarts` : ''}`, satz: tot ? 'läuft nicht' : krank ? 'Healthcheck schlägt fehl' : (c.neustarts ?? 0) >= 3 ? 'startet auffällig oft neu — Logs lesen' : 'läuft' });
    }
    if (host.zertifikat?.tage != null) b.push({ id: 'zertifikat', bereich: 'sicherheit', label: 'TLS-Zertifikat', ampel: host.zertifikat.tage > 14 ? 'gruen' : host.zertifikat.tage > 5 ? 'gelb' : 'rot', wert: `${host.zertifikat.tage} Tage gültig`, satz: host.zertifikat.tage > 14 ? 'Caddy erneuert von allein' : 'Erneuerung stockt — Caddy-Logs und Port 80 prüfen' });
    if (host.fail2ban) b.push({ id: 'fail2ban', bereich: 'sicherheit', label: 'SSH-Abwehr', ampel: (host.fail2ban.versuche_24h ?? 0) < 200 ? 'gruen' : 'gelb', wert: `${host.fail2ban.versuche_24h ?? 0} Versuche · ${host.fail2ban.gesperrt ?? 0} gesperrt`, satz: 'fail2ban arbeitet — Passwort-Login ist aus, nur Schlüssel' });
    if (host.sicherung?.alter_stunden != null) b.push({ id: 'sicherung', bereich: 'sicherung', label: 'Letzte Sicherung', ampel: host.sicherung.alter_stunden <= 30 ? 'gruen' : host.sicherung.alter_stunden <= 54 ? 'gelb' : 'rot', wert: `vor ${uhr(host.sicherung.alter_stunden)}${host.sicherung.groesse_mb != null ? ` · ${host.sicherung.groesse_mb} MB` : ''}`, satz: host.sicherung.alter_stunden <= 30 ? 'nächtlich, verschlüsselt' : 'Sicherung ausgefallen — Cron 03:15 und Platz prüfen' });
    else b.push({ id: 'sicherung', bereich: 'sicherung', label: 'Letzte Sicherung', ampel: 'rot', wert: 'keine gefunden', satz: 'in /srv/make-os/sicherungen liegt nichts — sicherung.sh prüfen' });
    const v = host.vault;
    const vStunden = v?.letzter_push_stunden ?? v?.letzter_commit_stunden;
    if (v && (vStunden != null || v.konflikt || v.push_fehler)) {
      const rot = !!v.konflikt || !!v.push_fehler;
      const mitPush = v.letzter_push_stunden != null;
      b.push({ id: 'vault', bereich: 'sicherung', label: 'Vault-Abgleich', ampel: rot ? 'rot' : vStunden! <= 48 ? 'gruen' : 'gelb',
        wert: v.konflikt ? 'Konflikt' : v.push_fehler ? 'Push fehlgeschlagen' : `${mitPush ? 'letzter erfolgreicher Push' : 'letzter Stand'} vor ${uhr(vStunden!)}`,
        satz: v.konflikt ? 'Git-Konflikt im Vault (Rebase abgebrochen) — von Hand lösen: git status im Vault' : v.push_fehler ? 'Push zum Vault-Repo scheitert — Zugang/Netz prüfen, lokale Änderungen stauen sich' : 'läuft alle 10 Minuten' });
    }
    if (host.kernel_neustart_noetig) b.push({ id: 'neustart', bereich: 'server', label: 'Neustart nötig', ampel: 'gelb', wert: 'Kernel-Update wartet', satz: 'beim nächsten ruhigen Moment neu starten' });
    if ((host.updates?.sicherheit ?? 0) > 0) b.push({ id: 'updates', bereich: 'sicherheit', label: 'Sicherheitsupdates', ampel: (host.updates!.sicherheit ?? 0) > 10 ? 'rot' : 'gelb', wert: `${host.updates!.sicherheit} offen`, satz: 'unattended-upgrades prüfen bzw. apt upgrade' });
  }

  // ── App (innen) ──
  b.push({ id: 'verschluesselt', bereich: 'sicherheit', label: 'Bestände im Ruhezustand', ampel: innen.verschluesselt ? 'gruen' : 'rot', wert: innen.verschluesselt ? 'verschlüsselt' : 'Klartext', satz: innen.verschluesselt ? 'AES-256-GCM je Datei' : 'MAKE_OS_DATEN_SCHLUESSEL fehlt in der .env' });
  const dsch = innen.datenschutz;
  if (dsch) {
    b.push({ id: 'pepper', bereich: 'sicherheit', label: 'Fingerabdrücke gelöschter Personen', ampel: dsch.pepper ? 'gruen' : 'gelb', wert: dsch.pepper ? 'HMAC mit Pepper (v2)' : 'ohne Pepper (v1)',
      satz: dsch.pepper ? 'Sperrliste, Protokoll-Kennungen und Grabsteine gesalzen' : 'MAKE_OS_PEPPER fehlt — Sperrliste und Protokoll-Kennungen nur ungesalzen (v1): wer eine Mail-Liste hat, erkennt Gelöschte wieder. Erzeugen: openssl rand -hex 32, in die .env (nie wechseln).' });
    if (dsch.produktion && !dsch.grabsteinOrdner) b.push({ id: 'grabsteine', bereich: 'sicherung', label: 'Grabsteine (Art. 17 nach Restore)', ampel: 'gelb', wert: 'kein eigener Ordner', satz: 'MAKE_OS_GRABSTEINE_DIR fehlt — die Grabsteine liegen im Container und gehen beim Neubau verloren; eigenes Volume /srv/make-os/grabsteine einbinden (DEPLOY.md).' });
  }
  const ki = innen.ki;
  b.push(...kiPruefBefunde(innen.ki.pruef));
  b.push(...kiBefunde(ki));
  const t = innen.takt;
  b.push({ id: 'takt', bereich: 'app', label: 'Arbeiter (Takt)', ampel: t.letzterLaufMinuten === null ? 'grau' : t.letzterLaufMinuten <= 5 ? 'gruen' : t.letzterLaufMinuten <= 30 ? 'gelb' : 'rot', wert: t.letzterLaufMinuten === null ? 'noch kein Lauf' : `vor ${t.letzterLaufMinuten} min · ${t.laufend} laufend · ${t.wartend} wartend`, satz: t.letzterLaufMinuten === null ? 'Arbeiter hat noch nichts gemeldet' : t.letzterLaufMinuten <= 5 ? 'holt fällige Läufe' : 'holt nichts mehr — Container arbeiter prüfen' });
  if (t.fehlerquote24h !== null) b.push({ id: 'fehlerquote', bereich: 'app', label: 'Fehlerquote der Läufe · 24 h', ampel: t.fehlerquote24h < 10 ? 'gruen' : t.fehlerquote24h < 30 ? 'gelb' : 'rot', wert: `${t.fehlerquote24h} %`, satz: t.fehlerquote24h < 10 ? 'Läufe laufen durch' : 'viele Fehlschläge — Guthaben, Schlüssel oder eine defekte Route' });
  b.push({ id: 'clientfehler', bereich: 'app', label: 'Fehler in der Oberfläche · 24 h', ampel: innen.fehler.client24h === 0 ? 'gruen' : innen.fehler.client24h < 10 ? 'gelb' : 'rot', wert: String(innen.fehler.client24h), satz: innen.fehler.client24h ? `zuletzt: ${(innen.fehler.letzter ?? '').slice(0, 80)}` : 'keine Meldungen' });
  b.push({ id: 'anmeldungen', bereich: 'sicherheit', label: 'Fehlanmeldungen · 24 h', ampel: innen.anmeldungen.fehl24h < 5 ? 'gruen' : innen.anmeldungen.fehl24h < 20 ? 'gelb' : 'rot', wert: `${innen.anmeldungen.fehl24h}${innen.anmeldungen.neueNetze7d ? ` · ${innen.anmeldungen.neueNetze7d} neue Netze in 7 Tagen` : ''}`, satz: innen.anmeldungen.fehl24h < 5 ? 'unauffällig' : 'jemand probiert Passwörter — Bremse und Zweiter Faktor greifen' });
  b.push({ id: 'csp', bereich: 'sicherheit', label: 'CSP-Meldungen · 7 Tage', ampel: innen.csp.meldungen7d === 0 ? 'gruen' : innen.csp.meldungen7d < 20 ? 'gelb' : 'rot', wert: String(innen.csp.meldungen7d), satz: innen.csp.meldungen7d ? `häufigste: ${innen.csp.top ?? '—'}` : 'nichts blockiert' });
  b.push({ id: 'heap', bereich: 'app', label: 'App-Speicher', ampel: innen.prozess.rssMb < 900 ? 'gruen' : innen.prozess.rssMb < 1150 ? 'gelb' : 'rot', wert: `${innen.prozess.rssMb} MB · seit ${uhr(innen.prozess.laufzeitStunden)}`, satz: innen.prozess.rssMb < 900 ? 'unter der Grenze (1280 MB)' : 'nah an der Speichergrenze — Neustart droht' });
  // Beschädigte Bestände (28.09., K1 #39): local-db legt kaputtes JSON als <name>.json.corrupt-<zeit> beiseite und
  // verweigert danach jedes Schreiben (BestandBeschaedigt) — ohne diesen Befund merkt das niemand, bis etwas fehlt.
  const kaputt = innen.bestaende.beschaedigt;
  if (kaputt?.anzahl) b.push({ id: 'beschaedigt', bereich: 'app', label: 'Bestand beschädigt beiseitegelegt', ampel: 'rot', wert: `${kaputt.anzahl} Datei${kaputt.anzahl === 1 ? '' : 'en'}: ${kaputt.bestaende.slice(0, 5).join(', ')}${kaputt.bestaende.length > 5 ? ' …' : ''}`, satz: 'liegt als .corrupt-… im Datenordner; der Bestand wird bis zur Prüfung nicht beschrieben — Kopie prüfen, aus backup/ oder der Sicherung wiederherstellen' });
  b.push({ id: 'bestaende', bereich: 'app', label: 'Bestände', ampel: innen.bestaende.gesamtMb < 50 ? 'gruen' : innen.bestaende.gesamtMb < 200 ? 'gelb' : 'rot', wert: `${innen.bestaende.anzahl} Dateien · ${dez(innen.bestaende.gesamtMb)} MB`, satz: `größte: ${innen.bestaende.groesste.slice(0, 3).map(x => `${x.name} ${dez(x.mb)} MB`).join(', ')}` });

  // ── Datenschicht, Sicherung, Durchsicht (29.09., Paket D-A) ──
  b.push(...datenschichtBefunde(innen, host, jetzt));
  b.push(...agentenBestandBefunde(innen.agentenBestaende));
  // ── iCloud-Kalender (R-K1 #51/#K5) ──
  b.push(...kalenderBefunde(innen.kalender, jetzt));
  b.push(...googleKalenderBefunde(innen.kalenderGoogle));
  b.push(...icloudPersonenBefunde(innen.kalenderIcloudPersonen));
  b.push(...gmailBefunde(innen.gmail));
  b.push(...postfachBefunde(innen.postfaecher));
  b.push(...whatsappBefunde(innen.whatsapp));
  b.push(...brueckeBefunde(innen.bruecke));
  b.push(...kampagnenMotorBefunde(innen.kampagnenMotor));
  b.push(...manniWhatsappBefunde(innen.zoeWhatsapp));
  b.push(...whoopBefunde(innen.whoop));
  b.push(...brevoBefunde(innen.brevo));
  b.push(...medienBefunde(innen.medien));
  b.push(...einrichtungBefunde(innen.einrichtung, innen));
  b.push(...zugangBefunde(innen.zugang, jetzt));
  b.push(...taktRobustBefunde(innen.taktRobust));
  b.push(...ereignisBefunde(innen.ereignisse));
  b.push(...laufSpurBefunde(innen.laufSpur));
  b.push(...prozesseBefunde(innen.prozesse));
  b.push(...prozesseMotorBefunde(innen.prozesseMotor, innen.prozesse));
  b.push(...websiteEingangBefunde(innen.websiteEingang));
  // ── Brain-Index und Protokoll-Kette (05.10., Verschlüsselung lückenlos) ──
  b.push(...brainIndexBefunde(innen.brainIndex, innen.verschluesselt, innen.prozess.laufzeitStunden));
  b.push(...kettenBefunde(innen.protokollKette, jetzt));

  // ── Außen ──
  const aAlter = alterMin(aussen?.zeit);
  if (!aussen || aAlter === null) b.push({ id: 'aussen', bereich: 'aussen', label: 'Außenblick', ampel: 'grau', wert: 'keine Meldung', satz: 'GitHub-Aktion hoi-aussenblick.yml meldet alle 6 Stunden — braucht MAKE_OS_KEY_HOI und MAKE_OS_ADRESSE in den Repo-Einstellungen.' });
  else {
    const frisch = aAlter <= 8 * 60;
    b.push({ id: 'aussen', bereich: 'aussen', label: 'Erreichbar von außen', ampel: !frisch ? 'gelb' : aussen.status === 200 ? (aussen.ms != null && aussen.ms > 3000 ? 'gelb' : 'gruen') : 'rot', wert: `Status ${aussen.status ?? '—'} · ${aussen.ms ?? '—'} ms · vor ${uhr(aAlter / 60)}`, satz: !frisch ? 'letzte Meldung ist alt — läuft die Aktion?' : aussen.status === 200 ? 'antwortet' : 'antwortet nicht wie erwartet' });
    if (aussen.tlsTage != null) b.push({ id: 'tls-aussen', bereich: 'aussen', label: 'Zertifikat (von außen)', ampel: aussen.tlsTage > 14 ? 'gruen' : aussen.tlsTage > 5 ? 'gelb' : 'rot', wert: `${aussen.tlsTage} Tage`, satz: 'gesehen vom GitHub-Läufer' });
    const k = aussen.kopfzeilen ?? {};
    const fehlen = ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'referrer-policy', 'x-frame-options', 'permissions-policy'].filter(h => !k[h]);
    b.push({ id: 'kopfzeilen', bereich: 'aussen', label: 'Sicherheits-Kopfzeilen', ampel: !fehlen.length ? 'gruen' : fehlen.length <= 2 ? 'gelb' : 'rot', wert: fehlen.length ? `fehlt: ${fehlen.join(', ')}` : 'alle sechs gesetzt', satz: fehlen.length ? 'next.config.mjs bzw. Caddyfile prüfen' : 'HSTS, CSP, nosniff, Referrer, Frame, Permissions' });
    if (aussen.observatory?.note) b.push({ id: 'observatory', bereich: 'aussen', label: 'Mozilla Observatory', ampel: /^A/.test(aussen.observatory.note) ? 'gruen' : /^B/.test(aussen.observatory.note) ? 'gelb' : 'rot', wert: `${aussen.observatory.note}${aussen.observatory.punkte != null ? ` · ${aussen.observatory.punkte}` : ''}`, satz: 'wöchentlicher Scan' });
  }
  return b;
}

const ms = (x: number | null) => (x === null ? '—' : x >= 1000 ? `${dez(x / 1000)} s` : `${Math.round(x)} ms`);

/** Befunde zur Datenschicht und zur Sicherung — rein, getestet (tests/hoi-datenschicht.test.ts). */
export function datenschichtBefunde(innen: InnenLage, host: HostLage | null, jetzt: string): Befund[] {
  const b: Befund[] = [];
  const stunden = (zeit?: string) => (zeit ? (Date.parse(jetzt) - Date.parse(zeit)) / 3_600_000 : null);

  // Nächtliche Sicherung: geprüft? Schreibpause? Dead-Man-Ping?
  const s = innen.sicherungLauf;
  if (s === null) b.push({ id: 'sicherung-geprueft', bereich: 'sicherung', label: 'Sicherung geprüft', ampel: 'grau', wert: 'noch kein Prüfergebnis', satz: 'deploy/sicherung.sh schreibt ab dem nächsten Lauf daten/system/sicherung.json' });
  else if (s) {
    const alt = stunden(s.zeit);
    if (!s.ok && s.archiv) {
      // Archiv liegt, aber nicht so, wie es soll: nur openssl statt age, oder einzelne Dateien nicht lesbar/ungeprüft.
      const p = s.pruefung;
      const namen = [...(p?.fehlerNamen ?? []), ...(p?.archivFehlerNamen ?? []), ...(p?.ablageFehlerNamen ?? [])];
      const teile = [
        ...(s.verfahren === 'openssl' ? ['age fehlt — Sicherung nur mit Übergangs-Verschlüsselung'] : []),
        ...(namen.length ? [`teilweise: ${namen.length} Datei${namen.length === 1 ? '' : 'en'} nicht lesbar`] : []),
        ...(p == null ? ['Archiv ungeprüft'] : []),
      ];
      b.push({ id: 'sicherung-geprueft', bereich: 'sicherung', label: 'Sicherung geprüft', ampel: 'rot', wert: teile.join(' · ') || 'Archiv liegt, mit Warnung', satz: (namen.length ? `nicht lesbar: ${namen.slice(0, 5).join(', ')}${namen.length > 5 ? ' …' : ''} — Archiv trotzdem geschrieben` : s.grund || 'Grund im Protokoll /srv/make-os/sicherungen/protokoll.txt').slice(0, 160) });
    } else if (!s.ok) b.push({ id: 'sicherung-geprueft', bereich: 'sicherung', label: 'Sicherung geprüft', ampel: 'rot', wert: 'letzter Lauf gescheitert', satz: (s.grund || 'Grund im Protokoll /srv/make-os/sicherungen/protokoll.txt').slice(0, 160) });
    else {
      const p = s.pruefung;
      const ohnePause = s.schnappschuss === 'ohne-pause';
      b.push({ id: 'sicherung-geprueft', bereich: 'sicherung', label: 'Sicherung geprüft', ampel: alt !== null && alt > 30 ? 'gelb' : ohnePause ? 'gelb' : 'gruen', wert: `${p?.bestaende ?? '?'} Bestände · ${p?.datensaetze ?? '?'} Datensätze · ${s.dateien ?? '?'} Dateien${s.dauer_s != null ? ` · ${s.dauer_s} s` : ''}`, satz: ohnePause ? 'ohne Schreibpause gesichert — die App war nicht erreichbar oder nicht still' : 'entschlüsselt, geparst und gezählt, Archiv mit age-Kopf' });
    }
    b.push({ id: 'sicherung-ping', bereich: 'sicherung', label: 'Dead-Man-Ping der Sicherung', ampel: s.ping === 'ok' ? 'gruen' : 'gelb', wert: s.ping === 'ok' ? (s.ok ? 'meldet' : 'meldet Fehler') : s.ping === 'fehler' ? 'Ping gescheitert' : 'nicht eingerichtet', satz: s.ping === 'ok' ? 'Healthchecks schlägt Alarm, wenn die Sicherung ausbleibt' : 'Pflicht: Ping-Adresse (Healthchecks.io) nach /srv/make-os/.healthchecks-sicherung — sonst merkt niemand, wenn die Sicherung ausfällt' });
  }
  // Abholung durch den Mac (Offsite)
  if (host) {
    const a = host.abholung?.alter_stunden;
    if (a == null) b.push({ id: 'abholung', bereich: 'sicherung', label: 'Sicherung am Mac', ampel: 'gelb', wert: 'noch nie abgeholt', satz: 'zweiter Ort fehlt: am Mac deploy/sicherung-abholen.sh --einrichten + launchd (NOTFALL.md)' });
    else b.push({ id: 'abholung', bereich: 'sicherung', label: 'Sicherung am Mac', ampel: a <= 30 ? 'gruen' : a <= 48 ? 'gelb' : 'rot', wert: `zuletzt vor ${Math.round(a)} h`, satz: a <= 30 ? 'der Mac hat die letzte Sicherung abgeholt und bestätigt' : 'der Mac holt nicht mehr ab — Mac an? launchd de.makeos.sicherung geladen?' });
  }

  if (host) b.push(...privatHostBefunde(host.privat));

  const d = innen.datenschicht;
  if (d) {
    if (d.sicherungFehler.anzahl) b.push({ id: 'tagessicherung', bereich: 'sicherung', label: 'Tagessicherung der Bestände', ampel: 'rot', wert: `${d.sicherungFehler.anzahl}× gescheitert`, satz: `zuletzt ${d.sicherungFehler.letzter ?? '?'} — Platz und Rechte von daten/backup prüfen` });
    if (d.klartext.length) b.push({ id: 'klartext', bereich: 'sicherheit', label: 'Klartext-Bestand abgelehnt', ampel: 'rot', wert: `${d.klartext.length}: ${d.klartext.slice(0, 4).join(', ')}${d.klartext.length > 4 ? ' …' : ''}`, satz: 'liegt unverschlüsselt da, obwohl ein Schlüssel gesetzt ist — untergeschoben oder alte Sicherung? prüfen, dann scripts/daten-verschluesselung.mjs --verschluesseln' });
    if (d.tmpReste) b.push({ id: 'tmp-reste', bereich: 'app', label: 'Liegengebliebene .tmp-Dateien', ampel: 'gelb', wert: String(d.tmpReste), satz: 'abgebrochene Schreibungen — nach Prüfung löschen, sie füllen sonst die Platte' });
    if (d.fremderSchreiber) b.push({ id: 'schreiber', bereich: 'app', label: 'Zweiter Schreiber im Datenordner', ampel: 'gelb', wert: `PID ${d.fremderSchreiber.pid} auf ${d.fremderSchreiber.host}`, satz: 'zwei Prozesse schreiben in dieselben Bestände (lokal: Dev-Server und Prüfbau) — einen anhalten' });
    if (d.schluesselQuelle === 'umgebung') b.push({ id: 'schluessel-quelle', bereich: 'sicherheit', label: 'Datenschlüssel', ampel: 'gelb', wert: 'aus der Umgebung (.env)', satz: 'Empfehlung: als Datei 0400 unter /srv/make-os/schluessel/daten und aus der .env nehmen (NOTFALL.md) — dann nicht mehr in docker inspect sichtbar' });
    if (d.format === 'kompatibel') b.push({ id: 'format', bereich: 'sicherheit', label: 'Schreibformat der Daten', ampel: 'gelb', wert: `Kompatibilitätsmodus${d.formatUnbekannt ? ' (MAKE_OS_FORMAT unbekannt → kompatibel)' : ''}`, satz: 'Kompatibilitätsmodus — Rückweg zum alten Stand möglich; nach stabilen Tagen auf v2 umstellen (.env MAKE_OS_FORMAT=v2, DEPLOY.md)' });
    else if (d.format === 'v2') b.push({ id: 'format', bereich: 'sicherheit', label: 'Schreibformat der Daten', ampel: 'gruen', wert: 'v2 (Schlüssel-ID + AAD)', satz: 'vertauschte oder umbenannte Dateien fallen beim Lesen auf — zurück zum alten Stand nur per Sicherung' });
    const w = d.sperrWarten, sc = d.schreiben;
    const wartenRot = d.zaehler.sperrZeitlimit > 0;
    const wartenGelb = (w.p99 ?? 0) > 5000 || (sc.p99 ?? 0) > 2000;
    b.push({ id: 'sperren', bereich: 'app', label: 'Schreibsperren und Schreibdauer', ampel: wartenRot ? 'rot' : wartenGelb ? 'gelb' : 'gruen', wert: `Warten p50 ${ms(w.p50)} · p99 ${ms(w.p99)} · Schreiben p99 ${ms(sc.p99)} · 409: ${d.zaehler['409']} · 413: ${d.zaehler['413']}`, satz: wartenRot ? `${d.zaehler.sperrZeitlimit}× Zeitlimit (30 s) — ein Vorgang hält eine Sperre zu lange` : wartenGelb ? 'Schreibungen stauen sich — großer Import, PDF in der Sperre oder volle Platte?' : 'kein Stau' });
    const langsam = d.parseLangsam[0];
    if (langsam && langsam.maxMs >= 200) b.push({ id: 'parse', bereich: 'app', label: 'Parse-Zeit größter Bestand', ampel: langsam.maxMs >= 1000 ? 'rot' : 'gelb', wert: `${langsam.bestand} ${ms(langsam.maxMs)} · ${langsam.mb} MB`, satz: 'wird der Bestand zu groß? SQLite-Auslöser 1 (DATENARCHITEKTUR.md) prüfen' });
  }

  const ab = innen.absichten;
  if (ab) {
    if (ab.gescheitert) b.push({ id: 'absichten', bereich: 'app', label: 'Abgebrochene Vorgänge', ampel: 'rot', wert: `${ab.gescheitert} gescheitert (${ab.arten.join(', ') || '?'})${ab.offen ? ` · ${ab.offen} offen` : ''}`, satz: 'nach 3 Versuchen nicht fertig — halber Stand über mehrere Bestände: Ursache im Log (docker compose logs app | grep absichten), beheben, dann im Head of IT erneut anstoßen (NOTFALL.md „Absichten“)' });
    else if (ab.offen) b.push({ id: 'absichten', bereich: 'app', label: 'Abgebrochene Vorgänge', ampel: (ab.aeltesteMinuten ?? 0) > 60 ? 'gelb' : 'gruen', wert: `${ab.offen} offen${ab.aeltesteMinuten != null ? ` · älteste ${ab.aeltesteMinuten} min` : ''}`, satz: (ab.aeltesteMinuten ?? 0) > 60 ? 'wartet auf Wiederaufnahme (Takt, Start, Durchsicht) — länger als eine Stunde: Log prüfen' : 'wird gleich fertiggestellt' });
    else b.push({ id: 'absichten', bereich: 'app', label: 'Abgebrochene Vorgänge', ampel: 'gruen', wert: 'keine', satz: 'alle Vorgänge über mehrere Bestände abgeschlossen (Absichtsprotokoll)' });
  }

  const ds = innen.durchsicht;
  if (ds === null) b.push({ id: 'durchsicht', bereich: 'app', label: 'Durchsicht der Bestände', ampel: 'grau', wert: 'noch nicht gelaufen', satz: 'der Takt stößt sie täglich ab 4 Uhr an' });
  else if (ds) {
    const alt = stunden(ds.zeit) ?? 0;
    const v = 'fehler' in ds.verbindungen ? ds.verbindungen : null;
    const rot = ds.fehler > 0 || ds.klartext > 0;
    const gelb = alt > 30 || ds.spruenge.length > 0 || (v?.fehler ?? 0) > 0 || ds.tmpReste > 0;
    const teile = [`${ds.bestaende} Bestände · ${ds.zeilen} Zeilen`];
    if (ds.fehler) teile.push(`${ds.fehler} unlesbar`);
    if (ds.spruenge.length) teile.push(`Sprung: ${ds.spruenge.slice(0, 3).map(x => `${x.name} ${x.vorher}→${x.nachher}`).join(', ')}`);
    if (v) teile.push(`Verbindungen: ${v.fehler} Fehler, ${v.warnung} Warnungen`);
    if (ds.alteHuellen || ds.alteForm) teile.push(`alt: ${ds.alteHuellen} Hüllen im anderen Format, ${ds.alteForm} Form`);
    b.push({ id: 'durchsicht', bereich: 'app', label: 'Durchsicht der Bestände', ampel: rot ? 'rot' : gelb ? 'gelb' : 'gruen', wert: teile.join(' · '), satz: rot ? 'ein Bestand ist nicht lesbar oder liegt im Klartext — sofort prüfen' : ds.spruenge.length ? 'ein Bestand ist über Nacht deutlich geschrumpft — gewollt? sonst aus backup/ zurückholen (Einzel-Restore)' : alt > 30 ? 'die Durchsicht ist nicht gelaufen — Takt/Arbeiter prüfen' : 'alles entschlüsselt, geparst und gezählt' });
  }
  return b;
}

const RANG: Record<Ampel, number> = { rot: 3, gelb: 2, gruen: 1, grau: 0 };
/** Gesamtampel: rot schlägt gelb schlägt grün; grau zählt nicht (nur, wenn alles grau ist). */
export function gesamt(befunde: Befund[]): { ampel: Ampel; rot: number; gelb: number; gruen: number; grau: number } {
  const z = { rot: 0, gelb: 0, gruen: 0, grau: 0 };
  for (const b of befunde) z[b.ampel]++;
  const ampel: Ampel = z.rot ? 'rot' : z.gelb ? 'gelb' : z.gruen ? 'gruen' : 'grau';
  return { ampel, ...z };
}
export const nachRang = (l: Befund[]) => [...l].sort((a, b) => RANG[b.ampel] - RANG[a.ampel]);

// ── Lagebild für eine fremde Instanz (15.10., Abnahme 2 A2 — Kevin: „Betreiber-Inhalte nur in der eigenen Instanz“) ───────────────
// Die Befunde nennen für den Betreiber den Weg am Server (Skripte, .env, Umgebungswerte, Repo-Dokumente, GitHub). Außerhalb der
// Betreiber-Instanz (lib/betrieb/betreiber.ts `istBetreiberInstanz`) zeigt der Head of IT nur, was die Inhaberin selbst tun kann:
//   · Teile eines Satzes mit Betreiber-Wissen (Klammern, Abschnitte an „ — “, „; “, Satzenden) fallen weg;
//   · bleibt ein Weg in der App (ein Pfad mit „›“), steht der Befund mit diesem Rest da;
//   · sonst ist es ein Befund für den Betreiber: rot bleibt mit einem neutralen Satz (die Inhaberin muss es wissen), grün bleibt als
//     „in Ordnung“, gelb und grau fallen weg (sie kann dort nichts tun — der Betreiber sieht sie mit dem HOI-Schlüssel).
// Gesamtampel und Kurzbericht rechnet der Aufrufer danach aus der gefilterten Liste. Rein.
export const BETREIBER_HANDELT = 'Hier muss der Betreiber eurer Instanz am Server handeln.';
export const BETREIBER_IN_ORDNUNG = 'In Ordnung — betreut vom Betreiber eurer Instanz.';

/** Die Befunde für diese Instanz: unverändert für den Betreiber, sonst nach der Regel oben. Rein. */
export function befundeFuerInstanz(befunde: Befund[], betreiber: boolean): Befund[] {
  if (betreiber) return befunde;
  const aus: Befund[] = [];
  for (const b of befunde) {
    if (![b.label, b.wert, b.satz].some(t => BETREIBER_WISSEN.test(t))) { aus.push(b); continue; }
    const label = betreiberNeutralKurz(b.label);
    const wert = betreiberNeutralKurz(b.wert);
    const rest = ohneBetreiberTeile(b.satz);
    if (rest.includes('›')) { aus.push({ ...b, label, wert, satz: rest }); continue; }
    if (b.ampel === 'rot') aus.push({ ...b, label, wert, satz: BETREIBER_HANDELT });
    else if (b.ampel === 'gruen') aus.push({ ...b, label, wert, satz: BETREIBER_IN_ORDNUNG });
  }
  return aus;
}

/** Kurztext für Telegram / Wochenbericht. */
export function kurzbericht(befunde: Befund[], jetzt: string): string {
  const g = gesamt(befunde);
  const kopf = `🛠 Head of IT · ${jetzt.slice(8, 10)}.${jetzt.slice(5, 7)}.${jetzt.slice(0, 4)} · ${g.ampel === 'gruen' ? 'alles grün' : g.ampel === 'gelb' ? `${g.gelb} gelb` : `${g.rot} ROT, ${g.gelb} gelb`}`;
  const zeilen = nachRang(befunde).filter(b => b.ampel === 'rot' || b.ampel === 'gelb').slice(0, 8).map(b => `${b.ampel === 'rot' ? '🔴' : '🟡'} ${b.label}: ${b.wert} — ${b.satz}`);
  return [kopf, ...zeilen].join('\n');
}
