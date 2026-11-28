// ─── Familie & Partnerschaft — Datenmodell (24.09.) ─────────────────────────
// Kevin: „Man muss eine Familie darüber managen. Wichtig ist mir, dass ein
// klarer Fokus auf den Ehepartner gelegt wird, ansonsten geht das Fundament
// kaputt.“ Recherche 24.09. (Gottman, Berger „Marriage Meetings“, Aron,
// National Marriage Project, Fair Play, Feiler, Covey, EPL): das Paar vor der
// Familie · kleine Dinge oft · ein fester Wochentermin mit Agenda · Neues
// erleben · volle Verantwortung statt Mithelfen · Konflikte begleiten ·
// Ehe ≠ Business · gemeinsam und transparent, nie eine Person gegen die andere.
//
// Ein Speicher je Haushalt (familie--<haushalt>), Zugriff wie bei den
// Haushaltsfinanzen. Jeder Eintrag hat eine Kennung — zu zweit werden nur
// Einzeländerungen geschrieben (lib/sync.ts).

export type Sichtbarkeit = 'paar' | 'nur-ich';
export interface Basis { id: string; von: string; am: string; sichtbarkeit?: Sichtbarkeit; /** Archiv (04.10., optional): aus der Liste ausgeblendet, Erinnerungen/Agenda rechnen ohne; zurückholbar. */ archiviertAm?: string }

export interface Einstellungen {
  gespraech: { wochentag: number; uhrzeit: string; dauerMin: number };
  /** Business-freie Zeiten (Ehe ≠ Business). */
  businessFrei: { tage: number[]; von: string; bis: string }[];
  kinder: boolean;
  /** Urlaub, Krankheit, Geburt — der Rhythmus pausiert. */
  ausnahmeBis: string | null;
  /** Paar-Gespräche im gemeinsamen iCloud-Kalender: Datum → Termin-Uid (26.09.). */
  kalenderTermine?: Record<string, string>;
  /** Paar-Funktionen „Stufe 1“ (27.11., optional — fehlt im Altbestand: alle an, ohne Erinnerung/Slot). Regeln: lib/familie/paar.ts. */
  paar?: PaarEinstellungen;
}

/** Die sieben Paar-Funktionen (Stufe 1) — jede einzeln ausschaltbar (Einstellung des Haushalts). */
export type PaarFunktion = 'tagesfrage' | 'wertschaetzung' | 'gute-nachrichten' | 'neues' | 'date-slot' | 'stress' | 'fairness';
export interface PaarEinstellungen {
  /** Ausgeschaltete Funktionen; fehlt = alle an. */
  aus?: PaarFunktion[];
  /** Wertschätzungs-Erinnerung je Person („HH:MM“) — jede Person setzt nur ihre eigene. */
  erinnerung?: Record<string, string>;
  /** Fester Date-Slot: 1× (erster) oder 2× (erster und dritter) Wochentag im Monat. */
  dateSlot?: { proMonat: 1 | 2; wochentag: number; uhrzeit: string } | null;
  /** Handyfreies Fenster am Abend („HH:MM“–„HH:MM“). */
  handyfrei?: { von: string; bis: string } | null;
}

export interface Gespraech extends Basis {
  datum: string; status: 'geplant' | 'gehalten' | 'ausgefallen';
  wertschaetzungen: { von: string; text: string }[];
  lief_gut: string[]; orga: string[]; themenIds: string[];
  wuensche: { von: string; text: string }[];
  schoeneZeit: string; businessGrenzeGehalten: boolean | null; notiz: string;
}
export interface Thema extends Basis { titel: string; art: 'loesbar' | 'dauerhaft' | 'unklar'; status: 'offen' | 'besprochen' | 'vereinbart' | 'geparkt'; hut: 'privat' | 'business' }
export interface Vereinbarung extends Basis { text: string; wer: string; faellig: string | null; status: 'offen' | 'erledigt' | 'verworfen'; taskId?: string }
/**
 * Wertschätzung. Seit 27.11. (Paar-Funktion „Wertschätzung, die ankommt“, optional): `warum` = „warum es mir wichtig war“, `gesehenAm` setzt NUR
 * der Server, wenn die Empfängerin (`an`) „gesehen“ antippt. Text/Warum ändert nur die Anlegerin.
 */
export interface Wertschaetzung extends Basis { an: string; text: string; datum: string; warum?: string; gesehenAm?: string }

/** Tagesfrage (27.11.): eine Antwort je Person und Tag. Die Antwort der anderen sieht man erst nach der eigenen (Server, `paarFuerPerson`). */
export interface TagesAntwort extends Basis { datum: string; frageId: string; antwort: string }
/** Gute Nachricht (27.11.): eigener Erfolg; die andere Person kann „nachgefragt“ antippen (Server setzt Zeit + Person). */
export interface GuteNachricht extends Basis { datum: string; text: string; nachgefragtAm?: string; nachgefragtVon?: string }
/** Stress-Check (27.11.): Belastung + Wunsch. „nur ich“ = nicht geteilt. `rueckmeldung` gibt NUR die Anlegerin („unterstützt gefühlt?“). */
export interface StressCheck extends Basis { datum: string; belastung: 1 | 2 | 3; wunsch: 'zuhoeren' | 'helfen' | 'raum'; notiz?: string; rueckmeldung?: 'ja' | 'teils' | 'nein'; rueckmeldungAm?: string }
/** Fairness-Einschätzung (27.11.): eine je Person und Monat, 1–5; die der anderen erst nach der eigenen. */
export interface FairnessEinschaetzung extends Basis { monat: string; wert: 1 | 2 | 3 | 4 | 5; notiz?: string }
export interface Ritualtag { datum: string; erledigt: string[] }   // Ritual-Kennungen, gemeinsam
export interface DateIdee extends Basis { titel: string; tags: string[]; aufwand: 1 | 2 | 3; kosten: 0 | 1 | 2 | 3; dauer: 'abend' | 'halbtag' | 'tag' | 'wochenende'; neu: boolean }
export interface Date extends Basis { titel: string; ideeId: string | null; datum: string; planer: string; status: 'geplant' | 'stattgefunden' | 'abgesagt'; neuesErlebnis: boolean; nachklang: { von: string; text: string }[]; /** Termin im gemeinsamen iCloud-Kalender (26.09.). */ kalenderUid?: string }
export interface LoveMapAntwort extends Basis { frageId: string; person: string; antwort: string }
export interface Wunsch extends Basis { text: string; kategorie: 'alltag' | 'zeit' | 'naehe' | 'erlebnis' | 'geschenk'; status: 'offen' | 'erfuellt' | 'zurueckgezogen' }
export interface Profil { person: string; stress: string; traeume: string; wasMirGuttut: string; stand: string }
export interface Reparatur extends Basis { datum: string; pauseBis: string | null; reflexionen: { person: string; gefuehle: string; meineSicht: string; meinAnteil: string; wunsch: string; geteilt: boolean }[]; abgeschlossen: string | null; vereinbarung: string }
// ── paar-rhythmus (28.11.): Konflikt-Pause mit Uhrzeit (optional, Altbestand ohne Feld) ──
/** `pauseBisAm` = ISO-Zeitpunkt „wir reden um … weiter“ — höchstens 24 h voraus, gesetzt/geprüft im Schreibweg (lib/familie/speicher.ts). */
export interface Reparatur { pauseBisAm?: string }
// ── /paar-rhythmus ──
/**
 * Vision eines Jahres. `ziele[].von` (08.10., Kevin): wer den Eintrag angelegt hat — setzt nur der Server; nur sie ändert/löscht ihn
 * (lib/familie/vision.ts). Fehlt `von` (Altbestand), bleibt der Eintrag für alle änderbar. `traeume[].person` = wessen Traum.
 */
export interface Vision { jahr: number; leitbild: string; ziele: { id: string; text: string; erreicht: boolean; von?: string }[]; traeume: { person: string; text: string }[] }

/**
 * Ein wichtiger Tag mit Vorlauf und Aktion. Geburtstage (29.09., K2): der MENSCH führt das Datum — ein Geburtstag mit
 * `menschId` trägt nur den Verweis (datum leer), Tag und Alter kommen von `Mensch.geburtstag` (`tagDatum`). Alte
 * Einträge ohne Verweis bleiben gültig (eigenes `datum`).
 */
export interface WichtigerTag extends Basis { titel: string; art: 'geburtstag' | 'jahrestag' | 'gedenktag' | 'sonstig'; datum: string /* MM-TT oder JJJJ-MM-TT; leer bei menschId */; vorlaufTage: number; wer: string; aktion: 'geschenk' | 'karte' | 'anruf' | 'feier'; erledigt: number[]; menschId?: string }
export interface Karte extends Basis { titel: string; bereich: 'zuhause' | 'unterwegs' | 'fuersorge' | 'magie' | 'wild'; inhaber: string | null; mindeststandard: string; rhythmus: string; aufwandMinWoche: number | null; geprueft: string | null; aktiv: boolean }
export interface Ritual extends Basis { titel: string; ebene: 'paar' | 'familie'; rhythmus: 'taeglich' | 'woechentlich' | 'monatlich' | 'jaehrlich' }
/**
 * Ein Mensch der Familie. `geburtstag` (29.09., K2): „TT.MM.“ oder „JJJJ-MM-TT“ (lib/kalender/geburtstag.ts, gesäubert im
 * Schreibweg). Dieselbe Person im CRM erkennt die Geburtstags-Quelle am gleichen Namen — dann erscheint der Geburtstag
 * EINMAL, Vorrang hat die Familie (lib/kalender/quellen-geburtstage.ts). Das frühere Feld `kontaktId` (ausdrückliche
 * CRM-Verknüpfung) ist seit F2 N4 (29.09.) entfernt: es hatte keinen Schreibweg in der Oberfläche und keine Pflege bei
 * Art. 17, Kennungs-Umzug oder in der Verbindungsprüfung — ein totes Ende. Der Schreibweg verwirft es.
 */
export interface Mensch extends Basis { name: string; rolle: 'kind' | 'eltern' | 'geschwister' | 'freund' | 'sonstig'; geburtstag: string | null; kontaktAlleTage: number | null; letzterKontakt: string | null; notiz: string }

export interface Familie {
  einstellungen: Einstellungen;
  gespraeche: Gespraech[]; themen: Thema[]; vereinbarungen: Vereinbarung[]; wertschaetzungen: Wertschaetzung[];
  rituale: Ritual[]; ritualtage: Ritualtag[];
  ideen: DateIdee[]; dates: Date[];
  lovemap: LoveMapAntwort[]; wuensche: Wunsch[]; profile: Profil[]; reparaturen: Reparatur[];
  visionen: Vision[]; tage: WichtigerTag[]; karten: Karte[]; menschen: Mensch[];
  /** Paar-Funktionen „Stufe 1“ (27.11., optional — fehlt im Altbestand). Geschrieben NUR über `wendePaarAn` (lib/familie/paar.ts, mit Stand). */
  tagesfragen?: TagesAntwort[]; guteNachrichten?: GuteNachricht[]; stresschecks?: StressCheck[]; fairness?: FairnessEinschaetzung[];
}

/** Listen der Paar-Funktionen — eigener Schreibweg mit Stand (409), Grenzen (413) und Reveal. */
export const PAAR_LISTEN = ['tagesfragen', 'guteNachrichten', 'stresschecks', 'fairness'] as const;
export type PaarListe = typeof PAAR_LISTEN[number];

/** Listen mit Kennung — zu zweit einzeln änderbar. */
export const LISTEN = ['gespraeche', 'themen', 'vereinbarungen', 'wertschaetzungen', 'rituale', 'ideen', 'dates', 'lovemap', 'wuensche', 'reparaturen', 'tage', 'karten', 'menschen'] as const;
export type Liste = typeof LISTEN[number];
