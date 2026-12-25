// ─── Ablauf: die Züge an der Schritt-Leiste (19.12., Vision Control „Tempo“) — rein, Server UND Browser ─────────────────────────────────
// Die Bewertung von Vision Control nannte das Arbeitstempo in geführten Abläufen als größte Schwäche: jedes Ergebnis lief über einen Satz an
// Manni (Modell, Wartezeit, Kosten). Hier steht je Ablauf-Art, welche ZÜGE des aktuellen Schritts als Knopf an der Leiste hängen — ein Klick
// geht über die vorhandene Route (`POST /api/manni/ablauf`, Aktion `weiter`, Stand/409, Person aus der Sitzung), ohne Modell.
//
// Regeln (Wächter tests/vision-tempo-ablauf.test.ts):
//   • Nichts Neues: jeder Zug nimmt eine Aktion, die die Art schon kennt (`AblaufArt.aktionen`), und Ergebnisse aus `ERGEBNISSE` (lib/make-one/crm.ts).
//     Was eine Art neu kann, bekommt hier eine Zeile — je Art EIN Eintrag (auch die Privat-Fassungen), keiner verwaist.
//   • `weg: 'zug'` + `wirkung: 'direkt'` nur für interne Handgriffe (Ergebnis festhalten, erledigen, verschieben, abhaken, überspringen,
//     abschließen) — genau das, was der Knopf der Seite auch tut. `wirkung: 'karte'`: die Art legt IMMER eine Karte in den Freigabe-Stapel
//     (Geld: mahnen · bezahlt · stellen; Kalender-Block; Ziel-Fortschritt; Fokus der Woche) — der Klick führt nichts aus.
//   • `weg: 'manni'`: alles, was nach außen geht, kaum umkehrbar ist oder einen Text braucht, den Manni schreibt (Werbesperre, Entwurf einer
//     Nachricht, Antwort auf eine Mail, Lieferung/Prozess starten, Lead raus, Deal-Stufe) — der Knopf füllt nur das Eingabefeld von Manni vor;
//     im Gespräch wird daraus eine Karte zum Ja. Nie ein direkter Zug: der Klick in der eigenen Sitzung würde dort wie der Knopf der Seite wirken.
//   • Pflichtangaben (nächster Schritt mit Datum, Tag der Wiedervorlage, Notiz) als kleines Feld an der Leiste (`felder`); geprüft wird hier
//     nur, was der Server ohnehin prüft (er bleibt die Wahrheit — über einer Grenze lehnt er ab, nie gekürzt).
// Keine Abhängigkeiten außer den Typen — diese Datei darf in den Browser.

import type { Ablauf, AblaufEingabe } from './typen';

/** Kennung des Abschluss-Schritts, wie ihn die Arten führen (`PH.abschluss`, `FR.abschluss` …). */
export const ABSCHLUSS_SCHRITT = 'abschluss';

/** `wahl` = eine von mehreren Antworten (19.12., Qualifizierung) · `haken` = ja/nein, geht als `true` in die Eingabe (leer: fehlt ganz). */
export type ZugFeldArt = 'text' | 'tag' | 'zahl' | 'wahl' | 'haken';
export interface ZugWahl { wert: string; wort: string }
export interface ZugFeld {
  /** Wohin der Wert in der Eingabe geht — `notiz` oder eine Ebene tiefer (`naechster.text`). */
  pfad: string;
  wort: string;
  art: ZugFeldArt;
  pflicht?: true;
  /** Text: höchstens so viele Zeichen · Zahl: größter Wert. */
  max?: number;
  /** Zahl: kleinster Wert. */
  min?: number;
  /** Tag: frühestens. */
  ab?: 'heute' | 'morgen';
  /** Tag: spätestens. */
  bis?: 'heute';
  /** Wahl: die möglichen Antworten (Kennung + eigene Bezeichnung der Instanz). */
  optionen?: readonly ZugWahl[];
  /** Was schon festgehalten ist (Wahl) — vorbelegt; unverändert geht es nicht noch einmal mit. */
  vorgabe?: string;
}

interface ZugBasis {
  /** Fest je Art (steht in keinem Bestand — nur für Tasten, Tests, Zustand der Oberfläche). */
  id: string;
  wort: string;
  /** `eintrag` = jeder Schritt vor dem Abschluss · `abschluss` = der Abschluss-Schritt bzw. „alle Schritte durch“. */
  wo: 'eintrag' | 'abschluss';
  /** Nur an diesen Schritten (Kennung). */
  nur?: readonly string[];
  /** An diesen Schritten nicht. */
  ausser?: readonly string[];
  /** Nur an Schritten, deren Kennung so beginnt (z. B. `r-` = Routine). */
  praefix?: string;
  /**
   * Auch, solange der Schritt auf ein Ja wartet: die Karte gehört dort einem ANDEREN Werkzeug (Geld-Karte, Antwort-Entwurf, die gezeigte Freigabe) —
   * ihr Ja rückt den Ablauf nicht selbst weiter; „Erledigt“ prüft dann auf dem Server, ob es geschehen ist, „Später“ stellt zurück.
   */
  wartend?: true;
}
/** Ein Zug über die Route — `eingabe` ist der feste Teil, `felder` kommen dazu. */
export interface ZugDirekt extends ZugBasis {
  weg: 'zug';
  eingabe: Readonly<{ aktion: string } & Record<string, string | number | boolean>>;
  felder?: readonly ZugFeld[];
  /** `direkt` = interner Handgriff · `karte` = die Art legt immer eine Karte zum Ja. */
  wirkung: 'direkt' | 'karte';
  /**
   * Die Felder dieses Zugs hängen am aktuellen Datensatz und an den Einstellungen der Instanz (19.12.: die Fragen der Qualifizierung) — die Leiste holt
   * sie vom Server (`GET /api/manni/ablauf?space=&id=&felder=<Kennung des Zugs>`, `AblaufArt.felder`), `felder` hier kommen dahinter dazu.
   */
  felderVomServer?: true;
  /** Mindestens eine Angabe muss ausgefüllt bzw. geändert sein (sonst gäbe es nichts festzuhalten). */
  mindestensEins?: true;
}
/** Kein Zug: der Satz kommt ins Eingabefeld von Manni (die Person ergänzt und sendet) — im Gespräch wird daraus eine Karte. */
export interface ZugUeberManni extends ZugBasis { weg: 'manni'; satz: string }
export type ZugKnopf = ZugDirekt | ZugUeberManni;

// ── Bausteine ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const zug = (id: string, wort: string, eingabe: ZugDirekt['eingabe'], mehr: Partial<Omit<ZugDirekt, 'id' | 'wort' | 'eingabe' | 'weg'>> = {}): ZugDirekt =>
  ({ id, wort, weg: 'zug', wo: 'eintrag', eingabe, wirkung: 'direkt', ...mehr });
const manni = (id: string, wort: string, satz: string, mehr: Partial<Pick<ZugUeberManni, 'nur' | 'ausser' | 'praefix' | 'wo'>> = {}): ZugUeberManni =>
  ({ id, wort, weg: 'manni', wo: 'eintrag', satz, ...mehr });
const ueberspringen = (wort = 'Überspringen', wartend = false) => zug('ueberspringen', wort, { aktion: 'ueberspringen' }, wartend ? { wartend: true } : {});
/** „Erledigt“, das auch an einem wartenden Schritt hängt (siehe `wartend`). */
const erledigtAuchWartend = (wort = 'Erledigt', mehr: Partial<Pick<ZugDirekt, 'nur' | 'ausser'>> = {}) => zug('erledigt', wort, { aktion: 'erledigt' }, { wartend: true, ...mehr });
const abschliessen = (wort: string) => zug('abschliessen', wort, { aktion: 'abschliessen' }, { wo: 'abschluss' });

/** Nach Gespräch · Termin · Rückruf gehört der nächste Schritt dazu (`MIT_NAECHSTEM`, arten/power-hour.ts) — Pflicht. */
const NAECHSTER: readonly ZugFeld[] = [
  { pfad: 'naechster.text', wort: 'Nächster Schritt', art: 'text', pflicht: true, max: 300 },
  { pfad: 'naechster.datum', wort: 'Bis wann', art: 'tag', pflicht: true, ab: 'heute' },
];
const NOTIZ: ZugFeld = { pfad: 'notiz', wort: 'Notiz (optional)', art: 'text', max: 600 };
const TAG_AB_HEUTE = (pfad: string, wort: string): ZugFeld => ({ pfad, wort, art: 'tag', pflicht: true, ab: 'heute' });

/** Die Ergebnisse eines Kontakts (Power Hour, Netzwerk-Runde) — dieselben wie auf der Seite; „Sperre“ nie als direkter Zug. */
const KONTAKT_ERGEBNISSE: readonly ZugKnopf[] = [
  zug('nicht_erreicht', 'Nicht erreicht', { aktion: 'ergebnis', ergebnis: 'nicht_erreicht' }),
  zug('mailbox', 'Mailbox', { aktion: 'ergebnis', ergebnis: 'mailbox' }),
  zug('gespraech', 'Gespräch', { aktion: 'ergebnis', ergebnis: 'gespraech' }, { felder: [...NAECHSTER, NOTIZ] }),
  zug('termin', 'Termin', { aktion: 'ergebnis', ergebnis: 'termin' }, { felder: [...NAECHSTER, NOTIZ] }),
  zug('rueckruf', 'Rückruf', { aktion: 'ergebnis', ergebnis: 'rueckruf' }, { felder: [...NAECHSTER, NOTIZ] }),
  zug('kein_bedarf', 'Kein Bedarf', { aktion: 'ergebnis', ergebnis: 'kein_bedarf' }),
];
const SPERRE = manni('sperre', 'Sperre', 'Ergebnis für den aktuellen Schritt: Sperre — die Person möchte nicht mehr angesprochen werden.');

const FREIGABEN_DURCHGANG: readonly ZugKnopf[] = [
  zug('zeigen', 'Karte zeigen', { aktion: 'zeigen' }),
  erledigtAuchWartend('Entschieden'),
  ueberspringen('Später', true),
  abschliessen('Durchgang abschließen'),
];
const INBOX_DURCHGANG: readonly ZugKnopf[] = [
  erledigtAuchWartend(),
  zug('spaeter', 'Später', { aktion: 'spaeter' }, { felder: [{ pfad: 'bis', wort: 'Wieder vorlegen am', art: 'tag', pflicht: true, ab: 'morgen' }] }),
  zug('aufgabe', 'Aufgabe', { aktion: 'aufgabe' }),
  ueberspringen('Überspringen', true),
  manni('antworten', 'Antworten', 'Bereite eine Antwort auf das aktuelle Gespräch vor: '),
  abschliessen('Durchgang abschließen'),
];
const TAG_STARTEN: readonly ZugKnopf[] = [
  zug('erledigt', 'Angesehen', { aktion: 'erledigt' }, { ausser: ['top3'] }),
  zug('uebernehmen', 'Vorschlag übernehmen', { aktion: 'uebernehmen' }, { nur: ['top3'] }),
  zug('steht', 'Steht schon', { aktion: 'erledigt' }, { nur: ['top3'] }),
  ueberspringen(),
  abschliessen('Tag starten'),
];
/** Morgen mit Manni (22.12., A4): nur ansehen — die Freigaben klickt die Person; Karte für Karte über den Durchgang (Satz an Manni startet ihn). */
const MORGEN: readonly ZugKnopf[] = [
  zug('erledigt', 'Angesehen', { aktion: 'erledigt' }),
  ueberspringen(),
  manni('durchgehen', 'Karte für Karte', 'Freigaben durchgehen', { nur: ['freigaben'] }),
  abschliessen('Morgen abschließen'),
];
const WOCHE_PLANEN: readonly ZugKnopf[] = [
  zug('angesehen', 'Angesehen', { aktion: 'ergebnis' }, { nur: ['bilanz'] }),
  // 23.12.: der Plan-Check (Zeit · Geld · Umsatz, lib/manni/plan-pruefen.ts) legt seine Karten selbst — eigener Knopf, nie „Als Termin vorschlagen“.
  zug('plancheck', 'Plan prüfen', { aktion: 'ergebnis' }, { nur: ['plancheck'], wirkung: 'karte' }),
  zug('block', 'Als Termin vorschlagen', { aktion: 'ergebnis' }, { ausser: ['bilanz', 'plancheck', 'top3'], wirkung: 'karte' }),
  zug('ohne-fokus', 'Weiter ohne Fokus-Satz', { aktion: 'ergebnis' }, { nur: ['top3'] }),
  zug('fokus', 'Fokus der Woche', { aktion: 'ergebnis' }, { nur: ['top3'], wirkung: 'karte', felder: [{ pfad: 'notiz', wort: 'Fokus der Woche in einem Satz', art: 'text', pflicht: true, max: 300 }] }),
  ueberspringen(),
  abschliessen('Woche abschließen'),
];
const ZIELE_REVIEW: readonly ZugKnopf[] = [
  zug('angesehen', 'Angesehen', { aktion: 'ergebnis' }, { ausser: ['plancheck'] }),
  zug('fortschritt', 'Fortschritt', { aktion: 'ergebnis' }, { ausser: ['plancheck'], wirkung: 'karte', felder: [{ pfad: 'fortschritt', wort: 'Fortschritt in Prozent', art: 'zahl', pflicht: true, min: 0, max: 100 }] }),
  zug('plancheck', 'Plan prüfen', { aktion: 'ergebnis' }, { nur: ['plancheck'], wirkung: 'karte' }),
  ueberspringen(),
  abschliessen('Review abschließen'),
];

// ── Der Katalog: je Art EIN Eintrag ────────────────────────────────────────────────────────────────────────────────────────────────────

export const ABLAUF_ZUEGE: Readonly<Record<string, readonly ZugKnopf[]>> = {
  'power-hour': [
    ...KONTAKT_ERGEBNISSE, ueberspringen(), SPERRE,
    // 22.12. (Sales führen): Angebot und Deal direkt aus der Karte — über Manni (Vorlage zuerst: `crm_vorschlag` angebot_entwurf / deal_anlegen als Karte,
    // Bezug = Kontakt und Deal des aktuellen Schritts aus `ablaufBezugFuer`). Nie direkt: Preis/Produkte und Deal-Wert gehören in die Karte zum Prüfen.
    manni('angebot', 'Angebot', 'Mach für den aktuellen Kontakt ein Angebot über: '),
    manni('deal', 'Deal anlegen', 'Leg für den aktuellen Kontakt einen Deal an: '),
    // 23.12. (B4): nach einem guten Gespräch das Diktat auswerten — `gespraech_auswerten` mit text, Kontakt = aktueller Schritt (`ablaufBezugFuer`); daraus
    // entstehen dieselben Karten wie nach einem Termin (Fit, Segment, Notiz, Follow-up, Deal) — nichts direkt.
    manni('diktat', 'Diktat auswerten', 'Werte das Gespräch mit dem aktuellen Kontakt aus: '),
    // 23.12.: vor dem Wählen das Blatt (anruf_vorbereiten): letzter Kontakt, Deal, letzter Einwand, Ziel, Eröffnung, zwei Fragen — nur lesen.
    manni('vorbereiten', 'Anruf vorbereiten', 'Bereite mich auf den Anruf mit dem aktuellen Kontakt vor'),
    abschliessen('Power Hour abschließen'),
  ],
  'followup-runde': [
    zug('erledigt', 'Erledigt', { aktion: 'erledigen' }),
    zug('gespraech', 'Erledigt · Gespräch', { aktion: 'erledigen', ergebnis: 'gespraech' }, { felder: [...NAECHSTER, NOTIZ] }),
    zug('verschieben', 'Verschieben', { aktion: 'verschieben' }, { felder: [TAG_AB_HEUTE('faellig', 'Neu fällig am')] }),
    ueberspringen(),
    manni('entwurf', 'Nachfass-Text', 'Entwirf den Nachfass-Text für das aktuelle Follow-up: '),
    // 19.12. spät (Mehrkanal-Touchpoints): Schritte einer Mehrkanal-Kampagne (LinkedIn vernetzen/Nachricht, Anruf) — Manni legt NUR den Öffnen-Knopf
    // (`extern_oeffnen` ohne kontakt = Kontakt des aktuellen Schritts); geklickt wird dort von der Person selbst, danach „Erledigt“ hier.
    manni('oeffnen', 'Extern öffnen', 'Für den aktuellen Schritt: LinkedIn, Instagram oder Anruf des Kontakts als Knopf (je nach Follow-up)'),
    SPERRE,
    abschliessen('Runde abschließen'),
  ],
  'pipeline-review': [
    zug('naechster', 'Nächster Schritt', { aktion: 'naechster' }, { felder: NAECHSTER }),
    zug('parken', 'Parken', { aktion: 'parken' }, { felder: [{ pfad: 'grund', wort: 'Grund', art: 'text', pflicht: true, max: 300 }, TAG_AB_HEUTE('wiedervorlage', 'Wiedervorlage am')] }),
    ueberspringen(),
    manni('stufe', 'Stufe ändern', 'Setz den aktuellen Deal auf die Stufe: '),
    manni('haengt', 'Was hängt?', 'Welche Deals hängen?'),
    abschliessen('Review abschließen'),
  ],
  'qualifizierung-runde': [
    zug('geprueft', 'Geprüft', { aktion: 'setze', geprueft: true }),
    zug('uebernehmen', 'Übernehmen', { aktion: 'uebernehmen' }),
    zug('parken', 'Parken', { aktion: 'parken' }, { felder: [TAG_AB_HEUTE('wiedervorlage', 'Wiedervorlage am'), { pfad: 'grund', wort: 'Grund (optional)', art: 'text', max: 300 }] }),
    ueberspringen(),
    // 19.12. (Assists): die Antworten direkt als kleines Formular — die Fragen und Stufen kommen vom Server (eigene Sales-Einstellungen der Instanz),
    // festgehalten wird über dieselbe Aktion `setze` wie im Gespräch (interner Handgriff, wie der Knopf der Runde). Vorher nur über einen Satz an Manni.
    zug('antworten', 'Antworten festhalten', { aktion: 'setze' }, { felderVomServer: true, mindestensEins: true, felder: [{ pfad: 'geprueft', wort: 'Damit ist der Lead geprüft', art: 'haken' }] }),
    manni('raus', 'Raus (kein Fit)', 'Der aktuelle Lead ist raus (kein Fit). Grund: '),
    abschliessen('Runde abschließen'),
  ],
  'netzwerk-runde': [
    ...KONTAKT_ERGEBNISSE,
    zug('verschieben', 'Später melden', { aktion: 'verschieben' }, { felder: [TAG_AB_HEUTE('faellig', 'Melden am'), { pfad: 'notiz', wort: 'Woran erinnern (optional)', art: 'text', max: 300 }] }),
    ueberspringen(),
    manni('entwurf', 'Nachricht', 'Entwirf eine Nachricht an die aktuelle Person der Netzwerk-Runde: '),
    SPERRE,
    abschliessen('Runde abschließen'),
  ],
  'event-vorbereiten': [
    zug('erledigt', 'Erledigt', { aktion: 'erledigt' }),
    ueberspringen(),
    manni('entwurf', 'Einladung', 'Entwirf eine Einladung zum Event an: '),
    abschliessen('Vorbereitung abschließen'),
  ],
  'event-nachbereiten': [
    zug('nachgefasst', 'Nachgefasst', { aktion: 'ergebnis' }),
    zug('gespraech', 'Gespräch', { aktion: 'ergebnis', ergebnis: 'gespraech' }),
    zug('termin', 'Termin', { aktion: 'ergebnis', ergebnis: 'termin' }),
    zug('verschieben', 'Später nachfassen', { aktion: 'verschieben' }, { felder: [TAG_AB_HEUTE('faellig', 'Nachfassen am')] }),
    ueberspringen(),
    manni('entwurf', 'Danke', 'Entwirf ein Danke an den aktuellen Gast: '),
    abschliessen('Nachbereitung abschließen'),
  ],
  'termin-vorbereiten': [
    zug('aufgabe', 'Aufgabe anlegen', { aktion: 'ergebnis' }),
    ueberspringen(),
    abschliessen('Vorbereitung abschließen'),
  ],
  'forderungs-lauf': [
    zug('mahnen', 'Mahnen', { aktion: 'mahnen' }, { wirkung: 'karte' }),
    zug('bezahlt', 'Bezahlt', { aktion: 'bezahlt' }, { wirkung: 'karte' }),
    erledigtAuchWartend(),
    ueberspringen('Später', true),
    abschliessen('Lauf abschließen'),
  ],
  'rechnungs-lauf': [
    zug('stellen', 'Stellen', { aktion: 'stellen' }, { wirkung: 'karte' }),
    erledigtAuchWartend(),
    ueberspringen('Später', true),
    abschliessen('Lauf abschließen'),
  ],
  monatsabschluss: [zug('erledigt', 'Erledigt', { aktion: 'erledigt' }), ueberspringen('Später'), abschliessen('Monat abschließen')],
  'fristen-durchgang': [zug('erledigt', 'Erledigt', { aktion: 'erledigt' }), ueberspringen('Später'), abschliessen('Durchgang abschließen')],
  'freigaben-durchgang': FREIGABEN_DURCHGANG,
  'freigaben-durchgang-privat': FREIGABEN_DURCHGANG,
  lieferwoche: [erledigtAuchWartend(), ueberspringen('Später', true), abschliessen('Woche abschließen')],
  'mandat-start': [
    erledigtAuchWartend(),
    ueberspringen('Später', true),
    manni('starten', 'Lieferung starten', 'Starte die Lieferung für das Mandat dieses Ablaufs.', { nur: ['start'] }),
    abschliessen('Start abschließen'),
  ],
  'prozess-vorbereiten': [
    zug('erledigt', 'Vorbereitet', { aktion: 'erledigt' }, { ausser: ['start'] }),
    zug('notiz', 'Mit Notiz', { aktion: 'ergebnis' }, { ausser: ['start'], felder: [{ pfad: 'notiz', wort: 'Notiz zum Schritt', art: 'text', pflicht: true, max: 200 }] }),
    zug('laeuft', 'Läuft schon', { aktion: 'erledigt' }, { nur: ['start'], wartend: true }),
    ueberspringen('Später', true),
    manni('starten', 'Prozess starten', 'Starte den Prozess dieses Ablaufs.', { nur: ['start'] }),
    abschliessen('Vorbereitung abschließen'),
  ],
  'tag-starten': TAG_STARTEN,
  'tag-starten-privat': TAG_STARTEN,
  morgen: MORGEN,
  'morgen-privat': MORGEN,
  'inbox-durchgang': INBOX_DURCHGANG,
  'inbox-durchgang-privat': INBOX_DURCHGANG,
  'woche-planen': WOCHE_PLANEN,
  'woche-privat': WOCHE_PLANEN,
  'ziele-review': ZIELE_REVIEW,
  'ziele-review-privat': ZIELE_REVIEW,
  'tages-check-in': [
    zug('abhaken', 'Erledigt', { aktion: 'erledigt' }, { praefix: 'r-' }),
    zug('befinden', 'Eintragen', { aktion: 'ergebnis' }, { nur: ['befinden'], felder: [
      { pfad: 'stimmung', wort: 'Stimmung (1–5)', art: 'zahl', pflicht: true, min: 1, max: 5 },
      { pfad: 'energie', wort: 'Energie (1–5, optional)', art: 'zahl', min: 1, max: 5 },
    ] }),
    zug('dankbar', 'Festhalten', { aktion: 'ergebnis' }, { nur: ['dankbar'], felder: [{ pfad: 'notiz', wort: 'Wofür bist du heute dankbar?', art: 'text', pflicht: true, max: 300 }] }),
    ueberspringen('Später'),
    abschliessen('Check-in abschließen'),
  ],
  // 25.12. Gesundheit einrichten: „Steht“ liest neu und hakt erst ab, wenn es wirklich steht; eingerichtet wird über Manni (Karte) oder die Seite.
  'gesundheit-einrichten': [
    zug('pruefen', 'Steht — prüfen', { aktion: 'pruefen' }, { praefix: 'g-', wartend: true }),
    manni('mitmanni', 'Mit Manni einrichten', 'Lass uns den aktuellen Schritt der Gesundheits-Einrichtung zusammen einstellen. ', { praefix: 'g-' }),
    ueberspringen('Später', true),
    abschliessen('Einrichtung abschließen'),
  ],
  'wochen-rueckblick-privat': [
    zug('angesehen', 'Angesehen', { aktion: 'erledigt' }, { ausser: ['gut', 'vorsatz'] }),
    zug('satz', 'Festhalten', { aktion: 'ergebnis' }, { nur: ['gut', 'vorsatz'], felder: [{ pfad: 'notiz', wort: 'Ein Satz in deinen Worten', art: 'text', pflicht: true, max: 300 }] }),
    ueberspringen('Später'),
    abschliessen('Rückblick abschließen'),
  ],
  // 23.12. Wochenabschluss (Business): ansehen · Top 3 und Lernsatz nur als Karten.
  wochenabschluss: [
    zug('angesehen', 'Angesehen', { aktion: 'erledigt' }, { ausser: ['top3', 'lernen'] }),
    zug('top3', 'Als Karten vorschlagen', { aktion: 'ergebnis' }, { nur: ['top3'], wirkung: 'karte' }),
    zug('lernsatz', 'Lernsatz merken', { aktion: 'ergebnis' }, { nur: ['lernen'], wirkung: 'karte', felder: [{ pfad: 'notiz', wort: 'Was nehmen wir mit? (ein Satz)', art: 'text', pflicht: true, max: 300 }] }),
    // 23.12. (B5): Ausblick — Power Hour Di/Do als Kalender-Karten (die Art legt IMMER Karten, eingetragen erst auf das Ja).
    zug('powerhour', 'Power Hour Di/Do blocken', { aktion: 'ergebnis' }, { nur: ['ausblick'], wirkung: 'karte' }),
    ueberspringen('Später'),
    abschliessen('Woche abschließen'),
  ],
  // 22.12. (Vertrieb geschärft): fünf weitere Runden. Direkt nur interne Handgriffe; Entwürfe, Deal, Version, Verloren, Parken über Manni (Karte).
  'termine-nachbereiten': [
    zug('gespraech', 'Gespräch', { aktion: 'ergebnis', ergebnis: 'gespraech' }, { felder: [...NAECHSTER, NOTIZ] }),
    zug('termin', 'Folgetermin', { aktion: 'ergebnis', ergebnis: 'termin' }, { felder: [...NAECHSTER, NOTIZ] }),
    zug('kein_bedarf', 'Kein Bedarf', { aktion: 'ergebnis', ergebnis: 'kein_bedarf' }, { felder: [NOTIZ] }),
    ueberspringen(),
    manni('auswerten', 'Protokoll auswerten', 'Werte das Gespräch zum aktuellen Termin aus (Deal-Stufe, nächster Schritt): '),
    manni('folgetermin', 'Termin vorschlagen', 'Schlag für den aktuellen Kontakt einen Folgetermin vor am: '),
    abschliessen('Nachbereitung abschließen'),
  ],
  'angebote-runde': [
    zug('verschieben', 'Nachfassen am', { aktion: 'verschieben' }, { felder: [TAG_AB_HEUTE('faellig', 'Nachfassen am'), { pfad: 'notiz', wort: 'Woran erinnern (optional)', art: 'text', max: 300 }] }),
    ueberspringen(),
    manni('entwurf', 'Nachfass-Mail', 'Entwirf eine Nachfass-Mail zum aktuellen Angebot: '),
    manni('regel', 'Follow-up-Regel', 'Bereite für das aktuelle Angebot eine Follow-up-Regel vor (Mail, wenn bis dahin keine Antwort): '),
    manni('version', 'Neue Version', 'Lege vom aktuellen Angebot eine neue Version an.'),
    manni('raus', 'Verloren', 'Das aktuelle Angebot ist verloren. Grund: '),
    abschliessen('Runde abschließen'),
  ],
  'empfehlung-runde': [
    zug('erledigt', 'Gefragt', { aktion: 'erledigt' }),
    ueberspringen(),
    manni('entwurf', 'Empfehlungs-Mail', 'Entwirf eine kurze Bitte um eine Empfehlung an den aktuellen Kunden: '),
    abschliessen('Runde abschließen'),
  ],
  'wiedervorlage-runde': [
    zug('reaktivieren', 'Reaktivieren', { aktion: 'setze' }),
    ueberspringen(),
    manni('entwurf', 'Nachfassen', 'Entwirf eine Nachricht zum Wiederanknüpfen an den aktuellen Lead: '),
    manni('parken', 'Weiter parken', 'Park den aktuellen Lead weiter bis: '),
    abschliessen('Runde abschließen'),
  ],
  'linkedin-runde': [
    zug('erledigt', 'Erledigt', { aktion: 'erledigen' }),
    ueberspringen(),
    manni('oeffnen', 'LinkedIn öffnen', 'Öffne LinkedIn für den aktuellen Schritt.'),
    abschliessen('Runde abschließen'),
  ],
};

// ── Lesen ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Wo der Ablauf steht:
 *   eintrag    ein Schritt läuft — seine Züge
 *   abschluss  nur noch der Abschluss fehlt
 *   wartet     der Schritt wartet auf ein Ja — die Karte entscheidet; an der Leiste hängen nur Züge mit `wartend` (bestätigen, zurückstellen)
 *   keine      der Ablauf läuft nicht (oder die Art hat keine Züge)
 */
export type ZugLage = 'eintrag' | 'abschluss' | 'wartet' | 'keine';
export interface ZuegeJetzt { lage: ZugLage; schritt: string | null; knoepfe: readonly ZugKnopf[] }

const passt = (k: ZugKnopf, schritt: string): boolean =>
  (!k.nur || k.nur.includes(schritt)) && (!k.ausser || !k.ausser.includes(schritt)) && (!k.praefix || schritt.startsWith(k.praefix));

/** Die Züge, die JETZT an der Leiste hängen — aus dem, was der Server über den Ablauf sagt. */
export function zuegeFuer(a: Pick<Ablauf, 'art' | 'schritte' | 'stelle' | 'zustand'> | null | undefined): ZuegeJetzt {
  const leer: ZuegeJetzt = { lage: 'keine', schritt: null, knoepfe: [] };
  if (!a || (a.zustand !== 'laeuft' && a.zustand !== 'wartet')) return leer;
  const alle = ABLAUF_ZUEGE[a.art];
  if (!alle) return leer;
  const s = a.schritte[a.stelle];
  if (s?.zustand === 'wartet_ja') return { lage: 'wartet', schritt: s.id, knoepfe: alle.filter(k => k.wo === 'eintrag' && !!k.wartend && passt(k, s.id)) };
  if (!s || s.id === ABSCHLUSS_SCHRITT) return { lage: 'abschluss', schritt: s?.id ?? null, knoepfe: alle.filter(k => k.wo === 'abschluss') };
  return { lage: 'eintrag', schritt: s.id, knoepfe: alle.filter(k => k.wo === 'eintrag' && passt(k, s.id)) };
}

/** Braucht dieser Zug erst ein Feld (dann klappt das kleine Formular auf) — sonst geht er mit einem Klick. */
export const zugMitFeld = (k: ZugKnopf): k is ZugDirekt & { felder: readonly ZugFeld[] } => k.weg === 'zug' && (!!k.felder?.length || !!k.felderVomServer);

/** Die Felder vom Server vor die festen Felder des Zugs setzen (rein) — damit prüfen und senden `zugPruefen`/`zugEingabe` wie bei jedem Zug. */
export const zugMitServerFeldern = (k: ZugDirekt, vomServer: readonly ZugFeld[]): ZugDirekt & { felder: readonly ZugFeld[] } => ({ ...k, felder: [...vomServer, ...(k.felder ?? [])] });

// ── Schnellwahl für Tage (19.12.) ───────────────────────────────────────────────────────────────────────────────────────────────────────
const tagPlus = (tag: string, n: number): string => { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/**
 * „Morgen“ und „In einer Woche“ für ein Tag-Feld, das ab heute bzw. ab morgen gilt (Verschieben, Wiedervorlage, Später) — ein Klick statt Datumswahl.
 * Felder mit `bis: 'heute'` (Vergangenes) bekommen keine.
 */
export function schnellTage(f: ZugFeld, heute: string): readonly { wort: string; tag: string }[] {
  if (f.art !== 'tag' || !f.ab || f.bis) return [];
  return [{ wort: 'Morgen', tag: tagPlus(heute, 1) }, { wort: 'In einer Woche', tag: tagPlus(heute, 7) }];
}
/** Hat der Zug genau EIN Feld, sendet die Schnellwahl sofort — sonst füllt sie nur das Feld (die Person ergänzt den Rest). */
export const schnellSendet = (k: ZugDirekt): boolean => (k.felder?.length ?? 0) === 1 && !k.felderVomServer;

// ── Tasten 1–9 (19.12.) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Welche Knöpfe eine Ziffer tragen: NUR direkte interne Züge (`weg: 'zug'` + `wirkung: 'direkt'`) eines laufenden Schritts, in der Reihenfolge der
 * Leiste, höchstens neun. Nie: Züge, die eine Karte legen (Geld, Kalender, Ziel), Züge über Manni (Werbesperre, Entwürfe, Starten — alles nach außen
 * oder kaum Umkehrbare), ein wartender Schritt, der Abschluss (einen Ablauf beendet man bewusst mit dem Knopf).
 */
export function zugTasten(jetzt: Pick<ZuegeJetzt, 'lage' | 'knoepfe'>): ReadonlyMap<string, string> {
  const aus = new Map<string, string>();
  if (jetzt.lage !== 'eintrag') return aus;
  for (const k of jetzt.knoepfe) {
    if (aus.size >= 9) break;
    if (k.weg === 'zug' && k.wirkung === 'direkt') aus.set(k.id, String(aus.size + 1));
  }
  return aus;
}
export interface TastenLage {
  /** `KeyboardEvent.key`. */
  key: string;
  /** Eine Zusatztaste ist gehalten (⌘, Strg, Alt, Umschalt) oder die Taste wiederholt sich. */
  zusatz: boolean;
  /** Der Fokus steht in einem Eingabefeld (input, textarea, select, editierbarer Bereich) — dann tippt die Person. */
  imFeld: boolean;
  /** Ein Dialog liegt über der Seite. */
  dialog: boolean;
  /** Ein Zug läuft gerade. */
  laeuft: boolean;
}
/** Der Zug zur gedrückten Ziffer — oder null. Dieselbe Wirkung wie der Klick auf den Knopf (ein Zug mit Feldern öffnet erst sein Formular). */
export function zugFuerTaste(t: TastenLage, jetzt: Pick<ZuegeJetzt, 'lage' | 'knoepfe'>): ZugDirekt | null {
  if (t.zusatz || t.imFeld || t.dialog || t.laeuft || !/^[1-9]$/.test(t.key)) return null;
  const tasten = zugTasten(jetzt);
  const k = jetzt.knoepfe.find(x => tasten.get(x.id) === t.key);
  return k && k.weg === 'zug' && k.wirkung === 'direkt' ? k : null;
}

const TAG = /^\d{4}-\d{2}-\d{2}$/;
const wert = (werte: Readonly<Record<string, string>>, pfad: string): string => (werte[pfad] ?? '').replace(/\s+/g, ' ').trim();

/**
 * Prüft die Felder eines Zugs — ein Satz, was fehlt, oder null. Nur, was der Server ohnehin prüft (Pflicht, Tag, Länge, Bereich einer Zahl):
 * über einer Grenze wird hier schon abgelehnt, nie gekürzt.
 */
export function zugPruefen(k: ZugDirekt, werte: Readonly<Record<string, string>>, heute: string): string | null {
  if (k.mindestensEins && !Object.keys(zugEingabe(k, werte)).some(x => !(x in k.eingabe))) return 'Noch nichts gewählt — mindestens eine Angabe.';
  for (const f of k.felder ?? []) {
    const v = wert(werte, f.pfad);
    if (!v) { if (f.pflicht) return `„${f.wort}“ fehlt noch.`; continue; }
    if (f.art === 'haken') continue;
    if (f.art === 'wahl') {
      if (!(f.optionen ?? []).some(o => o.wert === v)) return `„${f.wort}“: diese Antwort gibt es nicht.`;
    } else if (f.art === 'tag') {
      if (!TAG.test(v)) return `„${f.wort}“ braucht einen Tag.`;
      if (f.ab === 'heute' && v < heute) return `„${f.wort}“ liegt in der Vergangenheit.`;
      if (f.ab === 'morgen' && v <= heute) return `„${f.wort}“ braucht einen Tag ab morgen.`;
      if (f.bis === 'heute' && v > heute) return `„${f.wort}“ liegt in der Zukunft.`;
    } else if (f.art === 'zahl') {
      const n = Number(v);
      if (!/^\d{1,3}$/.test(v) || !Number.isInteger(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) {
        return `„${f.wort}“ ist eine ganze Zahl${f.min !== undefined && f.max !== undefined ? ` von ${f.min} bis ${f.max}` : ''}.`;
      }
    } else if (f.max !== undefined && v.length > f.max) {
      return `„${f.wort}“ ist zu lang (${v.length} von höchstens ${f.max} Zeichen) — bitte kürzer, es wird nichts abgeschnitten.`;
    }
  }
  return null;
}

/** Die Eingabe des Zugs, wie sie an die Route geht (`schritt: { aktion, … }`): fester Teil + ausgefüllte Felder (leere fehlen ganz). */
export function zugEingabe(k: ZugDirekt, werte: Readonly<Record<string, string>> = {}): AblaufEingabe {
  const e: Record<string, unknown> = { ...k.eingabe };
  for (const f of k.felder ?? []) {
    const v = wert(werte, f.pfad);
    if (!v) continue;
    // Eine Wahl, die schon so festgehalten ist, geht nicht noch einmal mit (nur Geändertes).
    if (f.art === 'wahl' && f.vorgabe !== undefined && v === f.vorgabe) continue;
    const w: string | number | boolean = f.art === 'zahl' ? Number(v) : f.art === 'haken' ? true : v;
    const [kopf, unter] = f.pfad.split('.');
    if (unter) e[kopf] = { ...((e[kopf] as Record<string, unknown> | undefined) ?? {}), [unter]: w };
    else e[kopf] = w;
  }
  return e as AblaufEingabe;
}
