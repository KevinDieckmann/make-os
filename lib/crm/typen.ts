// ─── CRM — Chancen, Kunden & Mandate, Leistungen, Events (24.09.) ──────────
// Kevin: „Alles, was mit Kundengewinnung zu tun hat, unter das CRM“ — und
// dabei die Markttraktion aus KEMARIS Operations übernehmen (Pipeline mit
// Austrittskriterien, Warum-jetzt-Punkte, Einwilligung, Sperre statt
// Löschen), im MAKE-OS-Design. Die Kartei (Personen) bleibt im Speicher
// „kontakte“ (lib/make-one/crm.ts); alles, was an Personen hängt, liegt hier
// im Speicher „crm“. Konzept: docs/konzepte/crm-sales-marketing-events.md

/** Chancen-Stufen nach KEMARIS Operations (pipeline.ts, Version 2): jede Stufe endet mit einem Ereignis auf KUNDENseite. */
// ── Ebene 1: Lead (25.09., Kevin: „Kontakt-/Firmen-Ebene, wo wir qualifizieren und es ein SQL wird“) ──
/** Lead-Status — die Qualifizierung VOR dem Deal. Ab „sql“ gehört es in die Deal-Ebene (Pipeline). */
export type LeadStatus = 'neu' | 'kontaktiert' | 'im_gespraech' | 'qualifizierung' | 'sql' | 'kunde' | 'kein_fit' | 'ruht';
/** Die sechs Kernfragen der Qualifizierung (dieselben wie am Deal — sie wandern beim SQL mit). */
export interface Kriterien { schmerz: Qual; entscheider: Qual; budget: Qual; zeitpunkt: Qual; wirkung: Qual; alternative: Qual }
/** Qualifizierung an der Firma (Account) — ohne Firma an der Person. */
export interface Lead {
  status: LeadStatus;
  kriterien: Kriterien;
  /** Freitext je Frage (Qualifizierungsrunde 27.09.): was genau der Schmerz ist, wer entscheidet, … Seit 03.10. je Kriterium der Scoring-Einstellungen (Kennung → Text). */
  antworten?: Record<string, string>;
  /**
   * Die im Gespräch gewählte Stufe je Kriterium der Sales-Scoring-Einstellungen (03.10., lib/crm/scoring.ts): Kennung → Stufen-Kennung.
   * Neu und optional — ältere Leads tragen nur `kriterien` (ja/nein/unklar) und `fit`; der Rechenkern liest beides.
   */
  stufen?: Record<string, string>;
  /** Hauptansprechpartner dieses Leads (03.10., Qualifizierung): eine Person der Firma — die Runde öffnet sie zuerst; fehlt sie oder ist die Person nicht mehr aktiv dort, gilt die zuletzt kontaktierte. */
  hauptKontaktId?: string;
  /** Geparkt (Status „ruht“) bis zu diesem Tag (03.10.): dann kommt der Lead in die Qualifizierungsrunde zurück. */
  wiedervorlage?: string;
  /** Warum ausgeschieden (Kein Fit) oder geparkt — eine feste Art für die Auswertung (lib/crm/lead-grund.ts), `grund` bleibt der freie Satz. */
  grundArt?: string;
  /** Wann zuletzt qualifiziert wurde (Runde, Kernfrage, Antwort) — steuert die Wiedervorlage in der Qualifizierungsrunde. */
  qualifiziertAm?: string;
  /**
   * „Geprüft“ in der Runde (08.10., Woche 1 · 2.1): Berliner Tag, den NUR der Server stempelt (`/api/crm/lead` `setze` mit `geprueft`).
   * Gibt dem Lead Ruhe bis zur Wiedervorlage (`QUALI_WIEDERVORLAGE_TAGE`) — auch wenn noch Muss-Fragen offen sind.
   */
  geprueftAm?: string;
  /**
   * Deal direkt angelegt, ohne dass die SQL-Kriterien erfüllt waren (08.10., Woche 1 · 2.3): der Lead wird NICHT SQL, sondern trägt
   * diesen Vermerk (Zeitpunkt + was bis zum SQL fehlte). Nur der Server setzt ihn (lib/crm/deal-anlegen.ts).
   */
  direktAm?: string; direktOffen?: string[];
  /** Passt die Firma zu unserem Kundenprofil? */
  fit?: Qual;
  notiz?: string;
  /** Wann es ein SQL wurde und welcher Deal daraus entstand. */
  sqlAm?: string; chanceId?: string;
  /** Warum kein Fit / ruht. */
  grund?: string;
  geaendert?: string; geaendertVon?: string;
}

export type ChancenStufe = 'qualifiziert' | 'bedarf' | 'diagnose' | 'angebot' | 'abschluss' | 'gewonnen' | 'verloren' | 'geparkt';
export type ChancenArt = 'retainer' | 'projekt' | 'workshop' | 'vermittlung' | 'software';
export type WertBasis = 'monat' | 'jahr' | 'einmalig';
export type Quelle = 'empfehlung' | 'event' | 'content' | 'outreach' | 'bestand' | 'inbound' | 'kampagne';
/** Rolle einer Person im Deal (27.09., Deal-Ebene): wer entscheidet, wer wirbt für uns, wer nutzt, wer bremst. */
export type DealRolle = 'entscheider' | 'fuersprecher' | 'nutzer' | 'blocker';
export type Qual = 'ja' | 'nein' | 'unklar';
/** Lead-Temperatur aus dem Score (lib/crm/score.ts): kalt < 25 · lau < 50 · warm < 75 · heiß. */
export type Temperatur = 'kalt' | 'lau' | 'warm' | 'heiss';
/**
 * Gesellschaft eines Deals, Mandats oder Produkts: eine der drei festen, „offen“ oder (seit 04.10., offene Liste) eine
 * Gesellschaft aus dem Register (`g-…`, lib/gesellschaften). Rechnen (Finanzen, Steuern, Index) kennt nur die drei festen —
 * für `g-…` gibt es dort „nur Grunddaten“ (lib/einheiten.ts `finanzFirmaFuer`).
 */
export type Gesellschaft = 'kdv' | 'kdc' | 'ug' | 'offen' | import('@/lib/einheiten').RegisterKennung;

export interface Chance {
  id: string;
  titel: string;
  kontaktIds: string[];
  /** Anzeigename der Firma — seit 27.09. nur noch Anzeige; die Verbindung läuft über firmaId. */
  firma?: string;
  /** Die Firma per Kennung (f-…) — Umbenennen reißt die Verbindung nicht mehr (27.09.). */
  firmaId?: string;
  /** Rolle je Person im Deal (kontaktId → Rolle). */
  personenRollen?: Record<string, DealRolle>;
  art: ChancenArt;
  leistungId?: string;
  /**
   * Der Wert: `betrag` je `basis` (über `laufzeitMonate`). `einmalBetrag` (24.10., optional, additiv, netto €, nur bei laufender Basis): der Einmal-Anteil
   * eines gemischten Auftrags (z. B. 1.500 € einmalig neben 900 €/Monat) — vorher wurde er auf die Laufzeit verteilt („1.350 €/Monat“, eine erfundene Zahl).
   * Gesamtwert = laufend × Laufzeit + einmalBetrag (`gesamtwert`, lib/crm/pipeline.ts). Der alte Stand verwirft das Feld (er sieht dann nur den laufenden Teil).
   * `geplantBetrag` (25.10., Kern-Bau-Test 2, optional, additiv, netto €, nur bei Basis „monat“): der Teil von `betrag`, der aus geplanten Tages-/Stundensätzen
   * kommt (Satz × geplante Menge) — `betrag` bleibt der ganze Monatswert (Pipeline/Prognose rechnen wie bisher), das feste Honorar ist `betrag − geplantBetrag`
   * (`festerMonatswert`); `geplantSatz` sagt, welche Sätze („tag“ | „stunde“, fehlt = gemischt). Der alte Stand verwirft beide (er sieht den ganzen Monatswert).
   */
  wert: { betrag: number; basis: WertBasis; laufzeitMonate?: number; einmalBetrag?: number; geplantBetrag?: number; geplantSatz?: 'tag' | 'stunde' };
  stufe: ChancenStufe;
  historie: { stufe: ChancenStufe; am: string; von: string }[];
  naechsterSchritt?: { text: string; datum: string };
  quelle?: Quelle;
  quelleBezug?: string;
  /** Die sechs Kernfragen der Qualifizierung. */
  qualifizierung: { schmerz: Qual; entscheider: Qual; budget: Qual; zeitpunkt: Qual; wirkung: Qual; alternative: Qual };
  /** Pflicht bei verloren/geparkt. */
  grund?: string;
  wiedervorlage?: string;
  erwartetAm?: string;
  /** Das erste „Entscheidung bis“, bevor es nach hinten verschoben wurde — setzt nur der Server (dealRegeln, 28.09., K4). */
  erwartetUrsprung?: string;
  /** Wie oft „Entscheidung bis“ nach hinten verschoben wurde — setzt nur der Server; ab 2 wird die Ampel gelb. */
  erwartetVerschoben?: number;
  gesellschaft: Gesellschaft;
  besitzer: string;
  /** Selbstauskunft: „Wie sind Sie auf uns aufmerksam geworden?“ */
  selbstauskunft?: string;
  angelegt: string;
  geaendert: string;
  /** Wer zuletzt geändert hat (vom Server gesetzt) — für „Zuletzt im Team“. */
  geaendertVon?: string;
  letzteAktivitaet?: string;
  notiz?: string;
  /**
   * Gewünschter Start (02.11., Prüfung R2-3 Fund 6 — optional, additiv, Tag JJJJ-MM-TT): aus „Angebot anfordern“ bzw. dem Deal-Formular. Das Mandat, das bei der
   * Annahme von selbst entsteht, beginnt dann (frühestens heute); ohne Wunsch am Ersten des Folgemonats — dieselbe Vorgabe wie „Mandat anlegen“ von Hand.
   */
  startWunsch?: string;
}

export type MandatStatus = 'angebot' | 'verhandlung' | 'aktiv' | 'pausiert' | 'beendet';
export interface Mandat {
  id: string;
  kunde: string;
  /** Die Firma per Kennung (f-…), 27.09. — `kunde` bleibt der Anzeigename. */
  firmaId?: string;
  kontaktIds: string[];
  titel: string;
  art: ChancenArt;
  leistungId?: string;
  chanceId?: string;
  gesellschaft: Gesellschaft;
  status: MandatStatus;
  vertragUnterschrieben: boolean;
  start?: string;
  ende?: string;
  mindestlaufzeitMonate?: number;
  kuendigungsfristTage?: number;
  verlaengerung: 'auto' | 'manuell' | 'offen';
  honorar: { betrag: number; basis: 'monat' | 'einmalig' | 'tag'; netto: boolean };
  /** 19 (Inland) oder 0 (Reverse Charge, Ausland). */
  ustSatz: number;
  /** Verknüpfter Posten im Liquiditätsplan (vorhanden oder aus dem Mandat angelegt). */
  planpostenId?: string;
  rechnungsrhythmus: 'monatlich' | 'quartal' | 'einmalig';
  zahlungszielTage: number;
  naechstesReview?: string;
  ziele: { id: string; text: string; ziel?: string; ist?: string }[];
  /** DEAR, für Beratung übersetzt — je 0–100, null = noch nicht bewertet. */
  health: { beteiligung: number | null; umsetzung: number | null; wirkung: number | null; zahlung: number | null; stimmung: number | null };
  leistungen: string[];
  /** Aktuelle Phase im Ablauf des Produkts (id aus Leistung.phasen). */
  phase?: string;
  /** Widersprüche und offene Punkte — werden nicht geglättet, sondern sichtbar gemacht. */
  offen: string[];
  quelle?: string;
  notiz?: string;
  /** Wer es bearbeitet: Team-Kürzel (kevin, malin) oder „beide“ — fehlt es, gilt die/der Verantwortliche der Welt (lib/crm/team.ts). */
  zustaendig?: string;
  /** Papierkorb (04.10., optional — lib/crm/ablage.ts): gelöscht am (ISO, Server-Zeit). Archiv = Status „beendet“. */
  geloeschtAm?: string;
  /**
   * Zusatzmodule (19.10., PRODUKTE_KONZEPT.md — optional, additiv): Mandat = Hauptprodukt (`leistungId`) + Zusatzmodule. Form und
   * Säuberung in lib/crm/produkt-karte.ts (`mandatZusatzSaeubern`); Rechnung, Liquidität und Abrechnen in lib/crm/mandat-zusatz.ts (P3).
   */
  zusatz?: MandatZusatz[];
  /**
   * Zahlplan eines einmaligen Honorars (21.10., Rundgang B2 — optional, nur bei `honorar.basis` „einmalig“), z. B. 50/50 = `{ anzahlungProzent: 50 }`:
   * Anzahlung im Monat des Beginns, der Rest im Monat des Endes (ohne Ende im Folgemonat) — Rechnung und Liquidität nach derselben Regel wie ein
   * einmaliges Zusatzmodul (lib/crm/mandat-zusatz.ts). Vorgabe: der Zahlplan des Hauptpreises des Produkts.
   */
  zahlplan?: { anzahlungProzent: number };
  /**
   * Raten eines einmaligen Honorars (26.10., Kevin: Raten aus dem Angebot in die Rechnungsstellung — optional, nur bei `honorar.basis` „einmalig“, schließt
   * `zahlplan` aus): `anzahl` Raten, die erste im Monat des Beginns, dann alle `abstandMonate` Monate — Rechnung „Rate i von n“ und Liquidität nach
   * derselben Regel (`zahlplanMonate`/`zahlplanPosition`, lib/crm/mandat-zusatz.ts). Vorgabe: die Zahlungsweise des angenommenen Angebots.
   */
  raten?: { anzahl: number; abstandMonate: number };
  /**
   * Nur bei `honorar.basis` „tag“ (21.10., Rundgang B4): geplante Tage je Monat — die Liquidität plant Tagessatz × Tage monatlich (wie die Planung); die
   * Rechnung nimmt die echten Tage. Vorgabe: die geplante Menge des Produkts.
   */
  tageJeMonat?: number;
  /**
   * Jahreshonorar (02.11., Prüfung R2-3 Fund 3 — optional, additiv, Euro wie `honorar.betrag`): ein Produkt mit Jahrespreis wird EINE Rechnung je Vertragsjahr
   * über den vollen Betrag (im Monat des Beginns und alle 12 Monate danach), Liquidität ebenso jährlich. `honorar` bleibt die Kennzahl je Monat (Basis „monat“,
   * Jahr ÷ 12 auf den Cent — MRR, Business-Index) und ist zugleich der Rückweg: der alte Stand kennt das Feld nicht, verwirft es und rechnet monatlich Jahr ÷ 12.
   * Gilt nur, solange es zu `honorar` passt (`jahresHonorarVon`, lib/crm/mandat-laufzeit.ts) — wer das Monatshonorar von Hand ändert, hat wieder ein Monatshonorar.
   */
  jahresHonorar?: number;
  /**
   * Pausen (02.11., Kreislauf Runde 3 — optional, additiv): je Wechsel aktiv → pausiert ein Eintrag `{ von }` (erster pausierter Tag), beim Wechsel zurück
   * `bis` (letzter pausierter Tag, beide eingeschlossen). Setzt NUR der Server im CRM-Schreibweg (`pausenStempeln`, lib/crm/mandat-pausen.ts) — der Browser
   * nie. Leistungsmonate zählen pausierte Tage nicht (`leistungsmonat`, lib/crm/mandat-laufzeit.ts): ganz pausierte Monate bekommen keine Rechnung,
   * angebrochene anteilig. Rückweg: der alte Stand kennt das Feld nicht und verwirft es beim nächsten Speichern (nur die Pausen-Geschichte geht verloren).
   */
  pausen?: MandatPause[];
  geaendert: string;
  /** Wer zuletzt geändert hat (vom Server gesetzt) — für „Zuletzt im Team“. */
  geaendertVon?: string;
}

/** Eine Pause eines Mandats (02.11.): erster und letzter pausierter Tag (JJJJ-MM-TT, eingeschlossen); ohne `bis` läuft die Pause noch. */
export interface MandatPause { von: string; bis?: string }

/** Ein Zusatzmodul am Mandat (19.10.): ein Produkt mit Rolle „zusatz“/„beides“, optional mit eigenem Honorar (Cent) oder inklusive. */
export interface MandatZusatz {
  /** `mz-…` */
  id: string;
  leistungId: string;
  /**
   * Ein eigener Preis-Teil des Produkts (`PreisTeil.id`, „pt-…“ — 24.10., optional, additiv): `leistungId` ist dann das Hauptprodukt des Mandats selbst
   * (z. B. der Festpreis 50/50 und der Tagessatz neben dem Monatshonorar). Rechnung, Liquidität und „+ Zusatzmodul“ erkennen den Teil daran. Der alte
   * Stand kennt das Feld nicht und verwirft es — das Modul bleibt mit seinem eigenen Honorar gültig.
   */
  preisTeilId?: string;
  /** YYYY-MM-DD */
  ab?: string;
  bis?: string;
  /** Netto in Cent; `basis` = wie oft (je Einheit/Stunde: nur auf Klick „abrechnen“ mit Menge — P3). */
  honorar?: { betragCent: number; basis: MandatZusatzBasis };
  /** Im Hauptprodukt enthalten (0-€-Position mit Hinweis), z. B. „1 Event je Quartal inklusive“. */
  inklusive?: boolean;
  /** Nur bei inklusive: wie viele je Zeitraum. */
  menge?: number;
  je?: 'monat' | 'quartal' | 'jahr';
  /**
   * Zahlplan eines einmaligen Zusatzmoduls (P3, 19.10.), z. B. 50/50 = `{ anzahlungProzent: 50 }`: Anzahlung im Monat des Beginns, der Rest im
   * Monat von `bis` (ohne `bis` im Folgemonat) — Rechnung und Liquidität gleich (lib/crm/mandat-zusatz.ts). Vorgabe: der Zahlplan des Produkts.
   */
  zahlplan?: { anzahlungProzent: number };
  /** Nur Stundensatz (P3): geplante Stunden je Monat für die Liquidität — Vorgabe und Obergrenze ist der Deckel des Produkts. */
  stundenJeMonat?: number;
  /** Nur Tagessatz (21.10., B4): geplante Tage je Monat für die Liquidität — Vorgabe die geplante Menge des Produkts; abgerechnet wird nach Tagen. */
  tageJeMonat?: number;
  /**
   * Raten eines einmaligen Zusatzmoduls (02.11., Prüfung R2-3 Fund 1 — optional, additiv, schließt `zahlplan` aus): die Zahlungsweise des angenommenen Angebots
   * („in 3 Raten“) gilt auch für den Festpreis einer Kombination, den das Mandat als Zusatzmodul trägt — erste Rate im Monat des Beginns, dann alle
   * `abstandMonate` Monate (dieselbe Regel wie `Mandat.raten`). Der alte Stand verwirft das Feld: das Modul steht dann ganz im Monat des Beginns.
   */
  raten?: { anzahl: number; abstandMonate: number };
  /**
   * Beim Anlegen festgeschrieben (02.11., Prüfung R2-3 Fund 5 — optional, additiv): Deckel (Stunden je Monat) und Preise der optionalen Teile des Produkts, wie
   * sie galten, als das Modul ans Mandat kam. Rechnung und Liquidität nehmen sie statt des heutigen Produkts; ohne die Felder (Altbestand) wie bisher das Produkt.
   */
  deckelStunden?: number;
  optionPreise?: { teilId: string; betragCent: number }[];
}
export type MandatZusatzBasis = 'monat' | 'jahr' | 'einmalig' | 'einheit' | 'tag' | 'stunde';

// ── Produkt-Karte (19.10., PRODUKTE_KONZEPT.md „Ein Produkt, eine Karte“) ─────
// Alle Felder optional und additiv an `Leistung`; Regeln, Säuberung und Lesen NUR in lib/crm/produkt-karte.ts.
/**
 * Preis-Form eines Preis-Teils. Im Konzept „PreisArt“ — hier `PreisTeilArt`, weil lib/crm/treppe-daten.ts `PreisArt` schon für die
 * (gespeicherte) Treppen-Stufe exportiert und beide in derselben Datei gebraucht werden.
 */
export type PreisTeilArt = 'kostenlos' | 'fest' | 'monatlich' | 'jaehrlich' | 'je_einheit' | 'tagessatz' | 'stundensatz' | 'erfolg';
/** Ein Teil des Preises — eine Karte trägt mehrere (z. B. einmalig + je Event, monatlich + Bonus). Beträge netto in Cent. */
export interface PreisTeil {
  /** `pt-…` */
  id: string;
  art: PreisTeilArt;
  /** Netto in Cent; fehlt bei „kostenlos“ und meist bei „erfolg“ — fehlt er sonst, ist der Preis offen. „ab … bis“: `bisCent`. */
  betragCent?: number;
  bisCent?: number;
  /** Nur `je_einheit`: „je Event“, „je Seat“ … */
  einheit?: string;
  /** grund = gilt immer · option = nur, wenn gewählt (Mehrverbrauch, je Event …). */
  rolle: 'grund' | 'option';
  /** Zahlplan, z. B. 50/50 = `{ anzahlungProzent: 50 }`. */
  zahlplan?: { anzahlungProzent: number };
  /** Was enthalten ist (jährlich mit Kontingent). */
  kontingent?: string;
  /** Nur `stundensatz`: höchstens N Stunden je Monat. */
  deckel?: { stundenJeMonat?: number };
  /**
   * Nur Tages-/Stundensatz (21.10., Rundgang B4): geplante Menge je Monat (Tage bzw. Stunden) für Finanzplanung und Liquidität — Satz × Menge monatlich;
   * die Rechnung nimmt die echten Tage/Stunden. Fehlt sie: der Deckel (Stundensatz) bzw. 0 (`geplanteMenge`, lib/crm/produkt-karte.ts).
   */
  mengeJeMonat?: number;
  /** Kurze Erklärung („Bonus bei erreichten Zielen“, „Erfolgsbeteiligung ab 2. Vertrag“). */
  text?: string;
  /**
   * Artikelnummer (25.10., kleine Bauten — optional, additiv): steht in der Angebots- und Rechnungsposition aus diesem Teil (Spalte „Art.-Nr.“ im PDF,
   * nur wenn mindestens eine Position eine trägt). Form nur Buchstaben, Ziffern und - _ . / (höchstens 40). Der alte Stand verwirft das Feld beim
   * nächsten Speichern der Karte — Positionen und Belege behalten ihre Nummer.
   */
  artikelnummer?: string;
  /**
   * Artikelnummer je gewählter Laufzeit (25.10., optional, additiv — „Ein Produkt, Laufzeit wählbar“: gleicher Preis, eigene Nummer für 12 Monate), z. B.
   * `[{ monate: 12, nummer: 'XY-12' }]`. Passt die Laufzeit der Position bzw. des Mandats, gilt diese Nummer, sonst `artikelnummer`
   * (`artikelnummerFuer`, lib/crm/produkt-karte.ts). Ersetzt eine zweite Preiszeile „option, ersetzt die Grundzeile“ — die braucht es dafür nicht.
   */
  artikelnummerJeLaufzeit?: { monate: number; nummer: string }[];
}
export interface ProduktVertrag {
  mindestlaufzeitMonate?: number;
  /**
   * Wählbare Laufzeiten (25.10., kleine Bauten — optional, additiv; Kevin: „Ein Produkt, Laufzeit wählbar“), z. B. [6, 12]: Vorschläge zum Antippen in Angebot
   * und „Mandat anlegen“. Vorgabe bleibt `mindestlaufzeitMonate`. Der alte Stand verwirft das Feld beim nächsten Speichern des Vertrags.
   */
  laufzeitWahl?: number[];
  danach?: 'monatlich_kuendbar' | 'verlaengert_um_laufzeit' | 'endet';
  kuendigungsfristTage?: number;
  rechnungsrhythmus?: 'monatlich' | 'quartal' | 'einmalig';
  zahlungszielTage?: number;
  /** 19, 7 oder 0. */
  ustSatz?: number;
  reisekosten?: 'separat' | 'inklusive';
}
export interface ProduktRegeln {
  /** Wird auf diese Produkte angerechnet (Kennungen), mit diesem Anteil (z. B. Workshop voll auf das Mandat = 100). */
  anrechnung?: { auf: string[]; anteilProzent: number };
  /** Höchstens so viele Kunden gleichzeitig (Kapazitätsgrenze). */
  maxGleichzeitig?: number;
  /** Enthaltene Produkte, z. B. 1 × Zusatzmodul je Quartal. */
  inklusive?: { leistungId: string; menge: number; je: 'monat' | 'quartal' | 'jahr' }[];
}
/** haupt = trägt ein Mandat · zusatz = Zusatzmodul an einem Mandat · beides. Ohne Angabe: haupt. */
export type ProduktRolle = 'haupt' | 'zusatz' | 'beides';

export type LeistungTyp = 'diagnose' | 'workshop' | 'retainer' | 'sprint' | 'vermittlung' | 'software';
/** Ein Schritt im Ablauf eines Produkts (25.09.) — ein Mandat steht in genau einer Phase. */
export interface ProduktPhase {
  id: string; name: string; dauerTage?: number; beschreibung?: string;
  /** Leistungstreppe (10.10., alles optional): Ziel des Schritts und warum er wichtig ist, sein Ergebnis, die Kennzahl, der Aufwand in Stunden. */
  ziel?: string; ergebnis?: string; kennzahl?: string; aufwandStunden?: number;
}
export type UnterlageArt = 'angebot' | 'vertrag' | 'deck' | 'onepager' | 'sonstiges';
/** Unterlage zu einem Produkt: Link (https) oder Notiz im Brain (/os/wissen?n=…). */
export interface Unterlage { id: string; titel: string; art: UnterlageArt; url?: string }
export interface Leistung {
  id: string;
  name: string;
  typ: LeistungTyp;
  /** Accelerant Curve: Einstieg → Kern → Premium. */
  stufe: 'einstieg' | 'kern' | 'premium';
  /**
   * Preis: `einheit` bleibt Freitext („Monat netto“); `basis` ist die strukturierte Form für die
   * Finanzplanung (27.09.) — fehlt sie, leitet lib/finanzen/produkte.ts sie aus der Einheit ab.
   */
  preis: { betrag: number; bis?: number; einheit: string; basis?: 'monat' | 'jahr' | 'einmalig' };
  /** Typische Laufzeit in Monaten (Planung: Umsatzbaustein läuft so lange) — 27.09. */
  laufzeitMonate?: number;
  /** Kosten-/Aufwandsanteil am Preis (0–1) für die Marge; optional Stunden je Einheit — 27.09. */
  aufwand?: { anteil?: number; stunden?: number };
  beschreibung?: string;
  lieferumfang: string[];
  grenzen?: string;
  ergebnis?: string;
  gesellschaft: Gesellschaft;
  status: 'aktiv' | 'entwurf' | 'eingestellt';
  quelle?: string;
  /** Produktlinie (frei, z. B. „Beratung & Begleitung“) — ohne Eintrag aus dem Typ abgeleitet (lib/crm/produkte.ts). */
  linie?: string;
  /** Ablauf in Phasen — ein Mandat auf diesem Produkt steht in einer davon. */
  phasen?: ProduktPhase[];
  unterlagen?: Unterlage[];
  /**
   * Angebotstexte (28.09., Kevin: „Produkte brauchen Angebotstexte“) — daraus baut das Angebots-Tool die Position.
   * Ein Produkt geht erst mit `leistungstext` auf „aktiv“ (Server 409, lib/crm/angebote.ts `produktAngebotFehlt`).
   */
  angebot?: LeistungAngebot;
  /**
   * Papierkorb (04.10., optional — Kompatibilitätsmodus): gelöscht am (ISO, setzt der Server). 30 Tage wiederherstellbar,
   * danach entfernt der Morgenlauf es, sofern nichts mehr darauf zeigt (lib/crm/produkte.ts `produkteAbgelaufen`).
   * Archiv = Status „eingestellt“ (kein eigenes Feld).
   */
  geloeschtAm?: string;
  /** Status vor dem Archivieren (04.10., optional): Zurückholen stellt genau diesen wieder her (Kevin: „wieder aktiv“). */
  statusVorArchiv?: 'aktiv' | 'entwurf';
  // ── Produkt-Karte (19.10., alles optional — lib/crm/produkt-karte.ts liest, säubert, spiegelt) ──
  /**
   * Preis-Teile (führen): fehlen sie, gilt das alte `preis` (`preisteileVon`). Mit Preis-Teilen spiegelt der Server `preis` aus dem
   * Hauptpreis-Teil (`hauptpreis`), damit alte Leser und der alte Stand weiterarbeiten.
   */
  preise?: PreisTeil[];
  /** Vertrag; `mindestlaufzeitMonate` wird nach `laufzeitMonate` gespiegelt. */
  vertrag?: ProduktVertrag;
  regeln?: ProduktRegeln;
  rolle?: ProduktRolle;
  /** Stufe der Leistungstreppe (1 = erste; gleiche Ebene = Alternativen) — fehlt: aus der gespeicherten, verknüpften Stufe (Lesen). */
  ebene?: number;
  /** Aufgabe des Produkts — und warum es vor dem nächsten kommt (aus der Treppen-Stufe übernommen). */
  aufgabe?: string;
  /** Kennzahl, die sich beim Kunden bewegen soll. */
  kennzahl?: string;
  dauerTage?: number;
  /** EIN Aufwand → Kapazität (Stunden je Woche und Kunde); wird nach `aufwand.stunden` (je Preis-Einheit) gespiegelt. */
  aufwandStundenWoche?: number;
  /** Ziel im Zieljahr der Treppe — Umsatz in Euro (wie das Zielbild), Kunden als Anzahl. */
  ziel?: { umsatz?: number; kunden?: number };
  /**
   * Prozess der Werkstatt (22.10., Prozesse × Fulfillment — Kevin: „Prozesse für unsere Produkte bauen“): Kennung `pz-…` eines Prozesses mit Fall-Art Mandat
   * (Bestand `prozesse--<haushalt>`, nur Verweis, keine Kopie). Ein neues Mandat mit diesem Produkt — bzw. dieses Produkt als gebuchtes Zusatzmodul — startet
   * seinen Lauf über den Motor (lib/prozesse/produkt-bindung.ts, lib/prozesse/lauf-server.ts). Optional; KEIN Karten-Feld (ändert die Treppe nicht).
   * Neben einer Paket-Zuordnung des Fulfillments (`fulfillment--<h>.zuordnung`) steht immer nur eins — die Produktkarte („Ablauf“) wählt genau einen Weg.
   */
  prozessId?: string;
  /**
   * Willkommensmail je Produkt (25.10., kleine Bauten — optional, additiv): ersetzt beim Start eines Falls die Vorlage der Instanz (Bibliothek, Schlagwort
   * „willkommen“) und die eines Pakets. Platzhalter der Werkstatt (`{{kontakt.gruss}}`, `{{mandat.titel}}` …) und die des Onboardings (`{{kickoff_vorschlaege}}`,
   * `{{playbook_link}}`, `{{gruss}}` …) — lib/crm/vorlage-platzhalter.ts. Der alte Stand verwirft das Feld (dann gilt wieder die Vorlage der Instanz).
   */
  willkommen?: { betreff?: string; text?: string };
  geaendert: string;
}
/**
 * Texte eines Produkts für Angebote (28.09.) — `leistungstext` ist Pflicht, der Rest optional. Seit 25.10. (kleine Bauten): `einleitung` ersetzt im Angebot die
 * feste Einleitung (Hauptprodukt), `mail` die feste Begleit-Mail (`mailVorlage`) — beide mit Platzhaltern `{{kontakt.gruss}}` … (lib/crm/vorlage-platzhalter.ts).
 * `mail` ist optional und additiv; der alte Stand verwirft es beim nächsten Speichern der Texte (dann gilt wieder die feste Mail).
 */
export interface LeistungAngebot { titel?: string; einleitung?: string; leistungstext: string; ergebnis?: string; hinweise?: string; mail?: { betreff?: string; text?: string } }

// ── Angebote (28.09., Angebots-Tool) ─────────────────────────────────────
// Ein Angebot je Gesellschaft (kdc · kdv · ug) mit Positionen in CENT. Entwurf frei änderbar;
// „gestellt“ = festgeschrieben (Nummer lückenlos je Gesellschaft und Jahr, PDF + Prüfsumme in der
// Dateiablage, Inhalt unveränderlich); Änderung nur als neue Version mit Bezug. Regeln: lib/crm/angebote.ts
// (rein), Server: lib/crm/angebot-server.ts, Route /api/crm/angebot.
export type AngebotsStatus = 'entwurf' | 'gestellt' | 'angenommen' | 'abgelehnt' | 'abgelaufen' | 'ersetzt';
export type AngebotBasis = 'einmalig' | 'monat' | 'jahr';
export interface AngebotPosition {
  id: string;
  /** Aus welchem Produkt die Position stammt (Text und Preis wurden beim Hinzufügen übernommen). */
  leistungId?: string;
  /**
   * Aus welchem Preis-Teil des Produkts (`PreisTeil.id`, „pt-…“) — optional, additiv (21.10., Rundgang B5): so erkennt das Angebots-Tool, dass ein
   * Preis-Teil schon drinsteht, und ein zweiter Klick auf das Produkt hängt nur die neu angehakte Option an. Fehlt es (Altbestand, Produkt ohne
   * Preis-Teile), gelten Produkt, Titel, Basis und Einheit (`positionenErgaenzen`, lib/crm/angebote.ts).
   */
  preisTeilId?: string;
  titel: string;
  text: string;
  menge: number;
  /** z. B. „Stück“, „Monat“, „Tag“, „pauschal“. */
  einheit: string;
  /** Einzelpreis netto in Cent. */
  einzelpreisCent: number;
  rabattProzent?: number;
  /** 19, 7 oder 0. */
  ustSatz: number;
  basis: AngebotBasis;
  /** Nur bei monatlich/jährlich: Laufzeit, über die der Gesamtwert gerechnet wird. */
  laufzeitMonate?: number;
  /**
   * Tages- bzw. Stundensatz (24.10., Bau-Test — optional, additiv, nur mit Basis „monat“): die Menge ist die GEPLANTE Menge je Monat, abgerechnet wird
   * die echte („abrechnen“ am Mandat). Die Summen führen solche Positionen getrennt („je Tag/Stunde, geplant“), nie unter „einmalig“. Der alte Stand kennt
   * das Feld nicht: er zählt die Position als monatlich (dieselbe Menge × Satz).
   */
  satz?: 'tag' | 'stunde';
  /** Artikelnummer aus dem Preis-Teil (25.10., optional, additiv) — wandert in die Rechnungsposition; der alte Stand verwirft sie beim Speichern des Entwurfs. */
  artikelnummer?: string;
  /**
   * Was beim Erstellen der Position am Preis-Teil galt (02.11., Prüfung R2-3 Fund 5 — optional, additiv): Zahlplan (Anzahlung %) und Deckel (Stunden je Monat).
   * Vorhanden = festgeschrieben (auch leer `{}` = „ohne“); die Annahme nimmt dann das Angebot, nicht das heutige Produkt. Fehlt es (Altbestand), wie bisher das Produkt.
   */
  vereinbart?: { anzahlungProzent?: number; deckelStunden?: number };
}
/**
 * Festgehaltener Absender beim Stellen (ohne IBAN im Klartext — die steht nur im PDF). `annahme`/`agb` (25.10., optional, nur Angebote): Annahmeblock an und
 * der AGB-Link der Gesellschaft beim Stellen — so bleibt das PDF reproduzierbar. Rechnungen tragen sie nie.
 */
/**
 * Absender eines Belegs. `leiste` (02.11., optional): die Angaben der rechten Spalte im PDF als Gruppen von Zeilen (Beschriftung + Wert; ohne
 * Beschriftung = nur der Wert) — fehlt sie (alte Schnappschüsse), stehen die `fuss`-Zeilen dort. `akzent` (02.11., optional): Farbe des Bands oben.
 */
export interface AngebotAbsender { firmierung: string; zeilen: string[]; kontakt: string[]; fuss: string[]; kleinunternehmer: boolean; annahme?: true; agb?: string; leiste?: { label: string; wert: string }[][]; akzent?: string }
/** Festgehaltener Empfänger beim Stellen. `kundennummer` (25.10., optional): die der Firma beim Stellen — steht so im PDF. */
export interface AngebotEmpfaenger { name: string; firma?: string; zeilen: string[]; email?: string; kundennummer?: string }
/** Zahlungsweise eines Angebots (26.10.): Raten · Anzahlung + Rest · eigener Satz. Säuberung `zahlweiseSaeubern` (lib/crm/angebote.ts). */
export type AngebotZahlweise =
  | { art: 'raten'; /** 2–24 */ anzahl: number; /** Abstand in Monaten, 1–12 */ abstandMonate: number }
  | { art: 'anzahlung'; /** Anteil bei Auftrag in Prozent, 1–99 */ prozent: number; /** Wann der Rest fällig ist, z. B. „bei Abnahme“ */ rest: string }
  | { art: 'frei'; text: string };

export interface Angebot {
  id: string;
  /** Vergibt nur der Server beim Stellen (Nummernformat der Gesellschaft). */
  nummer?: string;
  /** Laufende Nummer je Gesellschaft und Jahr — Grundlage der lückenlosen Vergabe (nur Server). */
  lauf?: { jahr: number; nr: number };
  gesellschaft: import('@/lib/einheiten').Gesellschaftskennung;
  /** Empfänger (Person) — beim Lösen des Personenbezugs (Art. 17) fällt er weg, das gestellte Angebot bleibt. */
  kontaktId?: string;
  firmaId?: string;
  dealId?: string;
  mandatId?: string;
  titel: string;
  positionen: AngebotPosition[];
  einleitung: string;
  schluss: string;
  /** YYYY-MM-DD */
  gueltigBis: string;
  zahlungszielTage: number;
  /**
   * Zahlungsweise (26.10., Kevin: „Zahlungsmodalität anpassen, z. B. in Raten“; optional — fehlt = wie bisher: ganze Summe mit Zahlungsziel).
   * Gilt für den einmaligen Betrag des Angebots; laufende Positionen werden je Monat/Jahr bezahlt. Steht als Satz im PDF (`zahlweiseText`).
   */
  zahlweise?: AngebotZahlweise;
  status: AngebotsStatus;
  version: number;
  vorgaengerId?: string;
  /**
   * Titel von Hand geschrieben (21.10., Rundgang A1; optional) — sonst folgt er den Produkten („<Firma> · <Hauptprodukt>“, `angebotTitelAus`).
   * Fehlt das Feld an einem älteren Entwurf, erkennt `angebotTitelAutomatisch` einen automatisch entstandenen Titel.
   */
  titelVonHand?: true;
  /**
   * Wie der Deal gewählt wurde (21.10., Rundgang B9; optional): `deal` = der Deal am Angebot ist bestätigt (ausdrücklich gewählt, vom Deal aus
   * angelegt oder auf die Rückfrage „Zu diesem Deal oder neuer Deal?“), `neu` = beim Stellen entsteht ein eigener Deal — nie still der offene.
   * Fehlt es, übernimmt das Stellen einen offenen Deal nur, wenn er kein ANDERES Produkt trägt (sonst 409 mit der Rückfrage).
   */
  dealWahl?: 'deal' | 'neu';
  /** Nachfolger (neue Version), wenn es eine gibt — setzt nur der Server. */
  nachfolgerId?: string;
  gestelltAm?: string;
  gestelltVon?: string;
  /** SHA-256 des PDFs (hex) — setzt nur der Server beim Stellen. */
  pruefsumme?: string;
  pdfDateiId?: string;
  absender?: AngebotAbsender;
  empfaenger?: AngebotEmpfaenger;
  /** Grund bei „abgelehnt“ (Pflicht). */
  grund?: string;
  angenommenAm?: string;
  abgelehntAm?: string;
  abgelaufenAm?: string;
  /** Personenbezug gelöst (Art. 17) — Tag. */
  personGeloest?: string;
  angelegt: string;
  angelegtVon?: string;
  /** Archiv (04.10., optional): archiviert am (ISO, Server-Zeit) — aus der Liste ausgeblendet, jederzeit zurückholbar (jeder Status). */
  archiviertAm?: string;
  /** Papierkorb (04.10., optional): nur Entwürfe — gestellte sind Geschäftsunterlagen und werden nie gelöscht. 30 Tage, dann endgültig. */
  geloeschtAm?: string;
  /**
   * Versendet aus MAKE OS (25.10., optional, additiv — nur der Server): je Versand Tag/Zeit, über welches Postfach (Adresse maskiert) und wer
   * auslöste (Speichername bzw. `link`). Gesetzt vom Formular „Angebot anfordern“ (lib/crm/angebot-versand.ts) und von „Über <Postfach> senden“
   * in der Inbox (lib/inbox/senden-server.ts `bezug`). Der alte Stand verwirft das Feld beim nächsten Schreiben — die Mail-Aktivität am Kontakt bleibt.
   */
  versendet?: { am: string; ueber: string; von: string }[];
  /**
   * Versand über Brevo (14.11., optional, additiv — nur der Server, lib/brevo/beleg-senden.ts): zuletzt gesendet bzw. „unklar“ (Brevo antwortete
   * nicht eindeutig — ein zweiter Klick sendet erst mit „trotzdem“). Eine neue Version beginnt ohne. Der alte Stand verwirft das Feld beim Schreiben.
   */
  versand?: { brevo?: import('@/lib/brevo/beleg').BelegBrevoStand };
  /**
   * Freigabe einer Abweichung (14.11., Team-Konten — optional, additiv, NUR der Server, lib/crm/team-angebot.ts): ein Team-Konto stellt nur Katalog-
   * Positionen zum Listenpreis; Rabatt, eigener Preis, freie Position oder geänderte Basis brauchen vorher „ja“ der Inhaber bzw. eines vollen Mitglieds.
   * `fingerabdruck` = SHA-256 der Positionen + Zahlungsbedingungen zum Zeitpunkt der Anfrage — eine spätere Änderung macht die Freigabe ungültig.
   * Bleibt nach dem Stellen als Nachweis stehen. Der alte Stand verwirft das Feld beim nächsten Speichern des Entwurfs (dann: neu anfragen).
   */
  freigabe?: AngebotFreigabe;
  geaendert: string;
  geaendertVon?: string;
}

/** Freigabe einer Abweichung eines Team-Angebots (14.11.). `abweichungen` = Sätze ohne Beträge. */
export interface AngebotFreigabe {
  angefragtVon: string;
  am: string;
  abweichungen: string[];
  fingerabdruck: string;
  entschiedenVon?: string;
  entschiedenAm?: string;
  ergebnis?: 'ja' | 'nein';
  grund?: string;
}

/** Zahlungsweg eines Kunden (28.09., Reiter „Umsatz“). */
export type Zahlungsweg = 'ueberweisung' | 'sepa' | 'karte' | 'bar';
/**
 * Zahlungsmöglichkeiten eines Kunden (28.09.) — an der Firma, bei einer Person ohne Firma an der Person.
 * Säuberung und Anzeige: lib/crm/zahlung.ts. Die IBAN wird NUR maskiert gezeigt und geht nie in einen Export oder an einen Agenten.
 */
export interface Zahlungsdaten {
  weg?: Zahlungsweg;
  /** Zahlungsziel in Tagen. */
  zielTage?: number;
  /** Rechnungsempfänger, wenn abweichend (Buchhaltung, Einkauf). */
  empfaenger?: { name?: string; email?: string; anschrift?: string };
  ustId?: string;
  /** Bestellnummer / Referenz des Kunden — gehört auf jede Rechnung. */
  referenz?: string;
  /** Leitweg-ID (31.10., optional): Pflicht-Referenz für E-Rechnungen an Behörden (XRechnung, BT-10) — geht beim Anlegen in den Rechnungsentwurf. */
  leitwegId?: string;
  /** Grundform ohne Leerzeichen; nur mit gültiger Prüfziffer gespeichert. Im Browser nur maskiert (lib/crm/zahlung.ts `zahlungMaskiert`). */
  iban?: string;
  /** Nur in Antworten an den Browser (28.09.): eine IBAN ist gespeichert — `iban` ist dann maskiert. Nie gespeichert. */
  ibanGesetzt?: boolean;
  /** Nur beim Speichern (28.09.): die gespeicherte IBAN ausdrücklich entfernen. Nie gespeichert. */
  ibanEntfernen?: boolean;
  /** Nur bei SEPA-Lastschrift. */
  sepa?: { mandatsreferenz?: string; datum?: string };
  /** Zahlungslink (https), z. B. Kreditkarte/PayPal. */
  link?: string;
  notiz?: string;
  geaendert?: string;
  geaendertVon?: string;
}

export type FirmaRolle = 'zielkunde' | 'kunde' | 'ex_kunde' | 'partner' | 'dienstleister' | 'investor' | 'netzwerk' | 'wettbewerb' | 'offen';
/** Ein Unternehmen — Stammdaten an EINER Stelle, Personen zeigen per firmaId darauf. */
export interface Firma {
  id: string;
  name: string;
  domain?: string;
  webseite?: string;
  branche?: string;
  /** Mehrere Branchen (27.09.): `branche` bleibt der zusammengesetzte Anzeigetext. */
  branchen?: string[];
  mitarbeiter?: string;
  umsatz?: string;
  stadt?: string;
  gegruendet?: string;
  linkedin?: string;
  telefon?: string;
  email?: string;
  rechtsform?: string;
  rolle: FirmaRolle;
  /** Ebene 1: Qualifizierung dieser Firma als Lead (fehlt → aus den Personen abgeleitet). */
  lead?: Lead;
  /** Rolle von Hand gesetzt — der Abgleich leitet sie dann nicht mehr ab. */
  rolleVonHand?: boolean;
  marktinfo?: string;
  notiz?: string;
  /** Zahlungsmöglichkeiten (28.09., lib/crm/zahlung.ts) — gelten für alle Personen der Firma. */
  zahlung?: Zahlungsdaten;
  /** BEAN-Kundengruppe von Hand (28.09., H4, lib/crm/bean.ts) — fehlt es, gilt die Ableitung (`beanFirma`); gilt dann auch für Personen ohne eigene Wahl. */
  bean?: import('./bean').BeanId;
  /**
   * Mutterfirma (28.09., #7, lib/crm/konzern.ts) — zeigt auf eine bestehende Firma, nie auf sich selbst,
   * keine Kreise (Säuberung + `mutterPruefen` + Verbindungsprüfung). Töchter ergeben sich aus den Verweisen.
   */
  mutterId?: string;
  /**
   * Kundennummer (25.10., kleine Bauten — optional, additiv): vergibt NUR der Server beim ersten gestellten Angebot bzw. ersten Mandat der Firma
   * (lib/crm/kundennummer.ts, Format je Instanz, Vorgabe `K-{NR4}`), fortlaufend und nie doppelt; danach unveränderlich. Steht auf Angebot und Rechnung.
   * Der alte Stand verwirft das Feld beim nächsten Speichern der Firma — die PDFs behalten die gedruckte Nummer.
   */
  kundennummer?: string;
  /** Kennung der Firma in Brevo (13.11., Brevo Paket C — optional, additiv): gesetzt beim „Projekt starten“ aus einem gewonnenen Deal (lib/brevo/gewonnen-server.ts),
   *  nur die Kennung, nie weitere Brevo-Felder. Der alte Stand verwirft sie beim nächsten Speichern der Firma (nur der Rückverweis geht verloren). */
  brevoId?: string;
  // ── Betrieb als Ziel (01.11., Welle A „Firmen als Ziel“, lib/crm/betrieb.ts) — alles optional, additiv ──
  /** Anschrift des Betriebs — Teil des Dubletten-Schlüssels: gleicher Name an anderer Adresse = anderer Betrieb. */
  adresse?: import('./betrieb').FirmaAdresse;
  /** Bezirk/Gebiet (z. B. aus dem Abendlauf der Homepage-Funde). */
  bezirk?: string;
  /** OpenStreetMap-Kennung `n123`/`w123`/`r123` — stärkster Schlüssel gegen Doppelte. */
  osmId?: string;
  /** Woher jede Angabe stammt (Feld → http(s)-Adresse, Art. 14 Abs. 2 lit. f). */
  quellen?: Record<string, string>;
  /** Website-Bedarf 0–100 mit Gründen (Homepage-Funde). */
  bewertung?: import('./betrieb').FirmaBewertung;
  /** Niveau-Analyse der Website gegen unser Paket (lib/funde/analyse.ts), schlank. */
  analyse?: import('./betrieb').FirmaAnalyse;
  /** Wann und woher der Betrieb angereichert wurde. */
  anreicherung?: import('./betrieb').FirmaAnreicherung;
  oeffnungszeiten?: string;
  /** Handynummer, die der Betrieb selbst veröffentlicht. */
  mobil?: string;
  /** Instagram-Profil des Betriebs (Handle ohne @) — Nachrichten dort sind elektronische Post (Ampel rot), nur zum Ansehen. */
  instagram?: string;
  /** Inhaber/Betreiber aus einer veröffentlichten Anbieterkennzeichnung — bei Einzelunternehmen ein Personenname (Art. 15/17). */
  inhaber?: string;
  inhaberArt?: 'person' | 'firma';
  /** ICP-Bewertung (31.10., Profile Start-ups · Unternehmer · Scale-ups, lib/crm/icp-firma.ts) — Passung, Zielgruppe, Einstieg, Lead-Score. */
  icp?: import('./icp-firma').FirmaIcp;
  /** Steckbrief aus öffentlichen Quellen (Vertriebsleitung ja/nein, Stellen, Profile, Beiträge, Partner …) — Rollen statt Personen. */
  steckbrief?: import('./icp-firma').FirmaSteckbrief;
  /** Labels wie an Personen (z. B. `homepage-funnel`) — Segmente lesen sie. */
  labels?: string[];
  /** Recht am Betrieb wie am Kontakt — NUR der Server stempelt (`betriebRechtStempeln`). */
  herkunft?: import('@/lib/make-one/crm').Herkunft;
  fremddaten?: boolean;
  /** Start der Art.-14-Uhr (Tag der Erfassung fremder Daten). */
  erfasstAm?: string;
  art14InformiertAm?: string;
  /** Werbewiderspruch des Betriebs (Art. 21) — kommt auf die Sperrliste (lib/crm/betrieb-sperre.ts), Abendlauf/Import legen ihn nie wieder an. */
  werbesperre?: { seit: string; grund: string };
  geprueftAm?: string;
  geprueftVon?: string;
  /** Archiv (04.10., optional — lib/crm/ablage.ts): archiviert am (ISO, Server-Zeit) — aus der Liste ausgeblendet, zurückholbar. */
  archiviertAm?: string;
  /** Papierkorb (04.10., optional — lib/crm/ablage.ts): gelöscht am (ISO, Server-Zeit) — für alle Leser unsichtbar, 30 Tage wiederherstellbar. */
  geloeschtAm?: string;
  geaendert: string;
  /** Wer zuletzt geändert hat (vom Server gesetzt) — für „Zuletzt im Team“. */
  geaendertVon?: string;
}

export type EventFormat = 'stammtisch' | 'workshop' | 'dinner' | 'webinar' | 'messe' | 'sonstig';
export interface Event {
  id: string;
  titel: string;
  format: EventFormat;
  /** Spezifisch und strittig (Parker) — „Netzwerken“ ist kein Ziel. */
  ziel: string;
  zielgruppe?: string;
  datum: string;
  uhrzeit?: string;
  ort?: string;
  kapazitaet?: number;
  kostenEuro?: number;
  coHost?: string;
  status: 'idee' | 'geplant' | 'einladung' | 'durchgefuehrt' | 'abgesagt';
  notiz?: string;
  /** Ablauf des Abends (Uhrzeit + Punkt). */
  ablauf?: { zeit: string; punkt: string }[];
  /** Checkliste mit Vorlauf in Tagen vor dem Event; angenommen → Aufgabe (aufgabeId). */
  checkliste?: { id: string; text: string; tageVorher: number; erledigt: boolean; aufgabeId?: string; /** Wer den Punkt erledigt — wird Bearbeiter der Aufgabe. */ wer?: string }[];
  /** Kostenpositionen — Summe ersetzt kostenEuro, sobald Positionen da sind. */
  budget?: { id: string; posten: string; betrag: number }[];
  /** Soll-Mischung der Gäste in Prozent (Zielkunden inkl. Interessenten; Kunden + Multiplikatoren). */
  mixZiel?: { zielkunden: number; kunden: number };
  /** Gästeliste aus einem Segment vorgeschlagen. */
  segmentId?: string;
  vorlage?: string;
  /** Kennung des Termins im Kalender, wenn das Event dort angelegt wurde (27.09.) — verhindert einen zweiten Termin. */
  kalenderUid?: string;
  /** Wer es bearbeitet: Team-Kürzel (kevin, malin) oder „beide“ — fehlt es, gilt die/der Verantwortliche der Welt (lib/crm/team.ts). */
  zustaendig?: string;
  /** Veranstaltungsmarke, unter der das Event läuft (Kevin 27.09.: „Make.One“). Fehlt sie, gilt MARKE_EVENTS (lib/crm/events.ts) — abgeleitet, nie zurückgeschrieben. */
  marke?: string;
  /**
   * Reihe unter Make.One (03.10., Kevin: „Fokus Innovation = Event-Reihe unter Make.One“) — Kennung aus `EVENT_REIHEN`
   * (lib/crm/marke.ts), z. B. `fokus-innovation`. Fehlt sie, ist es ein gewöhnlicher Make.One-Abend. Nicht zu verwechseln mit
   * `format` (Art des Abends: Stammtisch, Dinner …). Nur bei eigenen Abenden; besuchte Events tragen keine Reihe.
   */
  reihe?: string;
  // ── Besuchte Events (Reiter „Events“, 03.10., lib/crm/besuche.ts) — alles optional, der Altbestand liest ohne Migration ──
  /** Für wen wir dort sind: MAKE selbst (Standard, fehlt = make) oder ein Kunde (Firma der Kartei, ggf. mit Mandat). */
  fuer?: EventFuer;
  /** Anmeldestand eines BESUCHTEN Events; fehlt er, gilt er abgeleitet aus `status` (`anmeldungVon`). `status` zieht beim Setzen mit. */
  anmeldung?: EventAnmeldung;
  /** Wer von uns hingeht (Team-Kürzel, lib/crm/team.ts). */
  wer?: string[];
  /** Letzter Tag einer mehrtägigen Veranstaltung (Messe) — fehlt = eintägig. Der Kalender-Spiegel reicht dann bis hierher. */
  bisDatum?: string;
  /** Link zur Veranstaltung (nur https). */
  link?: string;
  /** Wen wir treffen wollen — Personen/Firmen aus der Kartei; beim Event abhaken (getroffen). Personenbezogen (Art. 15/17: lib/crm/person-verweise.ts). */
  zielpersonen?: EventZielperson[];
  /** Protokoll „An Kunden übergeben“ (Auftragsverarbeitung): wann, wer, wie viele Kontakte — nie die Kontakte selbst. */
  uebergaben?: EventUebergabe[];
  /** Archiv (04.10., optional — lib/crm/ablage.ts): archiviert am (ISO, Server-Zeit) — aus der Liste ausgeblendet, zurückholbar. */
  archiviertAm?: string;
  /** Papierkorb (04.10., optional — lib/crm/ablage.ts): gelöscht am (ISO, Server-Zeit) — für alle Leser unsichtbar, 30 Tage wiederherstellbar. */
  geloeschtAm?: string;
  geaendert: string;
  /** Wer zuletzt geändert hat (vom Server gesetzt) — für „Zuletzt im Team“. */
  geaendertVon?: string;
}
/** Für wen ein besuchtes Event ist: wir selbst oder ein Kunde (Firma der Kartei; das Mandat ist optional). */
export type EventFuer = { art: 'make' } | { art: 'kunde'; firmaId: string; mandatId?: string };
/** Anmeldestand eines besuchten Events. */
export type EventAnmeldung = 'geplant' | 'angemeldet' | 'abgesagt' | 'besucht';
/** Ein Ziel „wen wollen wir treffen“: eine Person oder eine Firma der Kartei; `getroffen` wird beim Event abgehakt. */
export interface EventZielperson { kontaktId?: string; firmaId?: string; getroffen?: boolean }
/**
 * Ein Eintrag im Übergabe-Protokoll (An Kunden übergeben) — die Übermittlung an einen Dritten (Art. 13/15/19 DSGVO).
 * Seit 03.10. (netz-recht) optional dazu: Empfänger (Kunden-Firma), Dateiname, Kennungen der übergebenen Personen (fallen bei Art. 17
 * mit der Person weg — `personEntfernen`) und `avvBzwHinweisBestaetigt` (der Haken im Dialog: Rolle/Vertrag mit dem Kunden geklärt).
 */
export interface EventUebergabe { am: string; von: string; anzahl: number; empfaengerFirmaId?: string; dateiname?: string; kontaktIds?: string[]; avvBzwHinweisBestaetigt?: boolean }
/** Die Schritte nach dem Kennenlernen (Netzwerken — Erfassen, 02.10.). Liste, Beschriftung und Regeln: lib/crm/netzwerken.ts. */
export type NetzwerkSchritt = 'termin' | 'qualifizieren' | 'followup' | 'vermitteln' | 'andere' | 'angebot' | 'makeone' | 'nur-kontakt';
/** Was „Netzwerken“ an der Teilnahme festhält (alles optional im Altbestand; gesäubert in lib/crm/speicher.ts `zusatz`). */
export interface NetzwerkenAngabe {
  /** Kennung der Erfassung (Idempotenz — dieselbe Erfassung wirkt nur einmal). */
  erfassungId: string;
  schritt: NetzwerkSchritt;
  /** Wer die Person danach betreut (Speichername). */
  zustaendig: string;
  /** Wer sie kennengelernt hat (Speichername). */
  erfasstVon: string;
  /** ISO — wann erfasst (die Zeit der Begegnung, nicht des Sendens). */
  erfasstAm: string;
  /** Info zum Gespräch (Freitext, höchstens 1.000 Zeichen). */
  info?: string;
  /** Termin (Berliner Wandzeit), wenn der Schritt „Termin“ war. */
  terminAm?: string;
  /** Schlüssel des Termins im Kalender (Link „Termin öffnen“) — erst gesetzt, wenn der Termin wirklich angelegt ist. */
  terminId?: string;
  /**
   * Danke-Mail: gewählte Anrede, der Tag, an dem sie als „raus“ bestätigt wurde, bzw. der Tag, an dem bewusst darauf verzichtet wurde
   * („Nicht senden“, 03.10.) — beides nimmt sie aus Glocke und Heute.
   */
  danke?: { anrede?: 'Du' | 'Sie'; rausAm?: string; verzichtetAm?: string };
  /** Schritt „Zu Make.One einladen“: das Event, für das die Person vorgemerkt wurde (Teilnahme `t-nwm-<erfassungId>`) — Quelle des Links und des echten Stands im Abendbericht. */
  makeone?: { eventId: string };
  /** Frühere Begegnungen derselben Person bei demselben Event (die neuere Angabe gilt, die ältere bleibt hier nachlesbar — nie überschrieben). */
  vorher?: { erfassungId: string; schritt: NetzwerkSchritt; erfasstAm: string; info?: string; terminAm?: string; terminId?: string }[];
  /** An DIESEM Event neu angelegt (nicht vorher bekannt, nicht angehängt) — nur sie gehen ungefragt in den Kunden-Export (03.10.). */
  neuAngelegt?: true;
  /** Beim Erfassen wurde die Visitenkarte fotografiert — Herkunftsangabe im Kunden-Export (das Foto selbst fällt nach 6 Monaten). */
  kartenfoto?: true;
  /** Es gab KEIN persönliches Gespräch (Haken beim Erfassen) — dann kein Danke-Entwurf (§ 7 UWG), Datenschutzhinweis beim ersten Kontakt. */
  keinGespraech?: true;
}
/** Woher eine Make.One-Teilnahme kommt: von einer Erfassung auf einem besuchten Event (Netzwerken) — für „kam von <Event>“ in der Gästeliste. */
export interface TeilnahmeHerkunft { art: 'netzwerken'; eventId: string; erfassungId: string }
export type TeilnahmeStatus = 'vorgemerkt' | 'eingeladen' | 'zugesagt' | 'abgesagt' | 'da' | 'no_show';
export interface Teilnahme {
  id: string;
  eventId: string;
  kontaktId: string;
  status: TeilnahmeStatus;
  notiz?: string;
  followUpAm?: string;
  /** Nachfassen bewusst ausgelassen (27.09.): der Eintrag verschwindet aus Follow-up und Power Hour, zählt aber NICHT als nachgefasst — die Kennzahl bleibt ehrlich. */
  nachfassenVerzichtet?: string;
  rolle?: 'gast' | 'co_host' | 'speaker';
  /** Fotos nur mit ausdrücklicher Freigabe. */
  fotofreigabe?: boolean;
  /** Rückmeldung des Gastes nach dem Event (27.09.): Note 1–5 und ein Satz. */
  feedback?: { note?: number; text?: string; am?: string };
  eingeladenAm?: string;
  einladungsweg?: 'persoenlich' | 'telefon' | 'mail' | 'linkedin';
  /** Wer die Person einlädt und nachfasst — hält meist die Beziehung. */
  einladenDurch?: string;
  /** Wer beim Einlass „da“ oder „nicht gekommen“ gesetzt hat. */
  eingechecktVon?: string;
  /** Erfasst über „Netzwerken“ (02.10., lib/crm/netzwerken.ts): nächster Schritt, Zuständigkeit, Danke-Mail — Quelle des Abendberichts. */
  netzwerken?: NetzwerkenAngabe;
  /** Vorgemerkt/eingeladen aus „Netzwerken“ heraus: das besuchte Event und die Erfassung, aus der die Person kam (optional, alter Bestand ohne). */
  herkunft?: TeilnahmeHerkunft;
  geaendert: string;
  /** Wer zuletzt geändert hat (vom Server gesetzt) — für „Zuletzt im Team“. */
  geaendertVon?: string;
}

// ── Marketing (24.09. nachts) ────────────────────────────────────────────
/** Ein Segment = gespeicherter Filter über die Kartei (für Kampagnen, Einladungen, Newsletter). */
export interface SegmentKriterien {
  lebensphase?: string[]; kreis?: string[]; prio?: string[]; firmaRolle?: string[]; herkunft?: string[];
  /** Rollen der Person (mehrfach, 26.09.) — trifft, wenn eine der gewählten dabei ist. */
  branche?: string; stadt?: string; stichwort?: string;
  /** Nur, wer über diesen Kanal zulässig erreichbar ist (Ampel grün, bei 'persoenlich' alle). */
  kanal?: 'mail' | 'telefon' | 'linkedin' | 'newsletter' | 'einladung';
  mitChance?: boolean; ohneKontaktSeitTagen?: number;
  /** Lead-Temperatur (27.09.): z. B. nur kalte Leads zum Vernetzen. */
  temperatur?: Temperatur[];
  /** Lifecycle (28.09.): gesetzt, sonst der Vorschlag aus den Daten (lib/crm/vorschlaege.ts `lifecycleVon`). */
  lifecycle?: import('./lifecycle').LifecyclePhase[];
  /** BEAN-Kundengruppe (28.09., H4): von Hand, sonst abgeleitet (lib/crm/bean.ts `beanVon`). */
  bean?: import('./bean').BeanId[];
  /** Typ, Kategorie, Label (mehrfach, 28.09.): trifft, wenn die Person EINEN der Werte trägt (Groß-/Kleinschreibung egal). */
  typ?: string[]; kategorie?: string[]; label?: string[];
  // ── Betriebe (01.11., Welle A): wirken auf Firmen ohne Person direkt, auf Personen über ihre Firma ──
  /** Bezirk der Firma (genau einer der Werte, Groß-/Kleinschreibung egal). */
  bezirk?: string[];
  /** PLZ der Firma — Präfix genügt („10“ = alle 10xxx). */
  plz?: string[];
  /** Website-Bedarf (Bewertung 0–100) von–bis. */
  websiteScore?: { von?: number; bis?: number };
  /** Hat eine Website (true) bzw. keine (false). */
  hatWebsite?: boolean;
  /** Erreichbar über einen dieser Wege (Handy, Festnetz, Mail). */
  erreichbarkeit?: import('./betrieb').Erreichbarkeit[];
  /** Ziel einer dieser Kampagnen (Person in `kontaktIds` bzw. Firma in `firmaIds`). */
  kampagne?: string[];
  /** Quelle der Anreicherung (OpenStreetMap, von Hand, Datei). */
  quelle?: import('./betrieb').BetriebQuelle[];
}
export interface Segment { id: string; name: string; beschreibung?: string; kriterien: SegmentKriterien; geaendert: string; geaendertVon?: string; /** Archiv/Papierkorb (04.10., optional, lib/crm/ablage.ts). */ archiviertAm?: string; geloeschtAm?: string }
export type BeitragKanal = 'linkedin' | 'newsletter' | 'blog' | 'podcast' | 'vortrag' | 'sonstig';
export interface Beitrag {
  id: string; titel: string; kanal: BeitragKanal; saeule?: string;
  status: 'idee' | 'entwurf' | 'geplant' | 'veroeffentlicht';
  datum?: string; text?: string; link?: string;
  /** Wirkung: wer reagiert hat, welche Gespräche/Anfragen daraus entstanden (Attribution per Kontakt). */
  wirkung: { kontaktId: string; art: 'reaktion' | 'gespraech' | 'anfrage'; am: string; notiz?: string }[];
  /** Aus welchen Kundengesprächen das Thema stammt (Stimme der Kunden). */
  quellen: string[];
  /** Kosten des Beitrags in Euro (27.09., für Kosten je Anfrage) — Anzeigen, Produktion, Tools. */
  kostenEuro?: number;
  /** Wer es bearbeitet: Team-Kürzel (kevin, malin) oder „beide“ — fehlt es, gilt die/der Verantwortliche der Welt (lib/crm/team.ts). */
  zustaendig?: string;
  /** In wessen Namen es erscheint (LinkedIn-Profil, Absender): kevin, malin oder „marke“. */
  stimme?: string;
  /** Freigabe durch die Stimme, wenn jemand anderes schreibt. */
  freigabe?: Freigabe;
  /** Archiv (04.10., optional — lib/crm/ablage.ts): archiviert am (ISO, Server-Zeit) — aus der Liste ausgeblendet, zurückholbar. */
  archiviertAm?: string;
  /** Papierkorb (04.10., optional — lib/crm/ablage.ts): gelöscht am (ISO, Server-Zeit) — für alle Leser unsichtbar, 30 Tage wiederherstellbar. */
  geloeschtAm?: string;
  geaendert: string;
  /** Wer zuletzt geändert hat (vom Server gesetzt) — für „Zuletzt im Team“. */
  geaendertVon?: string;
}
/** Freigabe zwischen Kevin und Malin: Wer schreibt, bittet die Stimme um ihr Okay. */
export interface Freigabe { status: 'offen' | 'ok' | 'aenderung'; an: string; von?: string; am?: string; notiz?: string }
/** Kennzahlen einer in Brevo versendeten Ausgabe (14.11.) — nur Zahlen, gelesen im Takt (lib/brevo/newsletter-versand-server.ts). */
export interface NewsletterKennzahlen { zugestellt: number; geoeffnet: number; geklickt: number; abmeldungen: number; ruecklaeufer: number }
/** Brevo-Bezug einer Ausgabe — setzt NUR der Server (lib/brevo/newsletter-server.ts, newsletter-versand-server.ts). */
export interface NewsletterBrevo {
  kampagneId: number; am: string;
  /** Fingerabdruck von Betreff + Text beim letzten Übertragen (14.11.) — „Jetzt versenden“ nur, wenn er zur Ausgabe passt. */
  stand?: string;
  /** Per Klick über Brevo versendet (14.11.): wann und an wie viele (Zahl der Liste in Brevo beim Bestätigen). */
  versendetAm?: string; empfaenger?: number;
  /** Kennzahlen aus Brevo und wann zuletzt gelesen. */
  kennzahlen?: NewsletterKennzahlen; kennzahlenAm?: string;
  /** 14.11. (M5): „Jetzt versenden“ ohne klare Antwort (Zeitüberschreitung/5xx) — wann und mit welcher bestätigten Zahl. Solange gesetzt, sendet
   *  MAKE OS nie erneut; der Takt (bzw. der nächste Klick) fragt Brevo, ob die Kampagne raus ist (dann `versendetAm`) oder Entwurf blieb (dann weg). */
  unklar?: { am: string; empfaenger: number };
}
export interface NewsletterAusgabe {
  id: string; titel: string; datum?: string; status: 'entwurf' | 'bereit' | 'versendet';
  inhalt: string; beitragIds: string[];
  /** Zahlen nach dem Versand (von Hand aus dem Versandwerkzeug) — keine Öffnungsraten. */
  empfaenger?: number; antworten?: number; abmeldungen?: number;
  /** In wessen Namen die Ausgabe erscheint (27.09.): kevin, malin oder „marke“. */
  stimme?: string;
  /** Wer es bearbeitet: Team-Kürzel (kevin, malin) oder „beide“ — fehlt es, gilt die/der Verantwortliche der Welt (lib/crm/team.ts). */
  zustaendig?: string;
  freigabe?: Freigabe;
  /**
   * Als Entwurf an Brevo (13.11., optional — lib/brevo/newsletter-server.ts): Kennung der E-Mail-Kampagne, die MAKE OS dort als ENTWURF angelegt hat,
   * und wann zuletzt übertragen. Setzt NUR der Server (der Bestand-Weg übernimmt immer den gespeicherten Wert); versendet wird nur in Brevo.
   */
  brevoEntwurf?: NewsletterBrevo;
  /** Archiv (04.10., optional — lib/crm/ablage.ts): archiviert am (ISO, Server-Zeit) — aus der Liste ausgeblendet, zurückholbar. */
  archiviertAm?: string;
  /** Papierkorb (04.10., optional — lib/crm/ablage.ts): gelöscht am (ISO, Server-Zeit) — für alle Leser unsichtbar, 30 Tage wiederherstellbar. */
  geloeschtAm?: string;
  geaendert: string;
  /** Wer zuletzt geändert hat (vom Server gesetzt) — für „Zuletzt im Team“. */
  geaendertVon?: string;
}
/** Kampagne: ein geplanter Anlauf auf eine Zielgruppe nach einem bewährten Vorgehen (Playbook). Versendet wird nichts. */
export type KampagnenStatus = 'entwurf' | 'aktiv' | 'abgeschlossen' | 'abgebrochen';
export type KampagnenErgebnis = 'angesprochen' | 'reagiert' | 'gespraech' | 'chance' | 'kein_interesse';
export interface Kampagne {
  id: string; name: string; playbook: string; ziel: string;
  zielgruppe: SegmentKriterien; segmentId?: string;
  kanal: 'persoenlich' | 'telefon' | 'mail' | 'linkedin' | 'event' | 'mix';
  status: KampagnenStatus; start?: string; ende?: string;
  schritte: { id: string; text: string; tag: number; erledigt: boolean; aufgabeId?: string }[];
  /** Ausgewählte Personen (aus der Zielgruppe übernommen oder einzeln). */
  kontaktIds: string[];
  /** Betriebe ohne Ansprechpartner als Ziele (01.11., Welle A) — Ziel = { art: 'firma', id } (lib/crm/segmente.ts `segmentZiele`). */
  firmaIds?: string[];
  ergebnisse: { kontaktId: string; ergebnis: KampagnenErgebnis; am: string; /** Wer angesprochen hat. */ von?: string }[];
  /** Ergebnisse je Betrieb ohne Person (M1, 01.11.) — dieselbe Form wie `ergebnisse`, nur mit `firmaId`; die Personen-Liste bleibt unberührt. */
  firmenErgebnisse?: { firmaId: string; ergebnis: KampagnenErgebnis; am: string; von?: string }[];
  /** Wer sie angelegt hat — von Hand oder aus einem Vorschlag eines Heads. */
  von: 'hand' | 'head-sales' | 'head-marketing';
  /** Kosten der Kampagne in Euro (27.09.) — für Kosten je qualifiziertem Lead. */
  kostenEuro?: number;
  notiz?: string;
  /** Nur Playbook „vernetzen“: Texte, Thema, Folgetage und Tagesportion — modular je Kampagne (lib/crm/netzwerk.ts). */
  vernetzen?: import('./netzwerk-form').VernetzenEinstellung;
  /**
   * Sequenz je Ziel (31.10., Welle A · Kampagnen-Motor, lib/crm/sequenz.ts): Schritte mit Tag-Abstand und Kanal (Mail · Anruf · LinkedIn · Brief ·
   * Besuch) und einer Vorlage mit Platzhaltern. Fehlt sie, bleibt die Kampagne wie bisher (Schritte für die ganze Kampagne, Ergebnis von Hand).
   */
  sequenz?: SequenzSchritt[];
  /** Wie viele Ziele je Tag neu in die Sequenz starten bzw. als „Neu“ in die Power Hour kommen (Vorgabe NEU_MAX, 1–200). */
  neuJeTag?: number;
  /**
   * Stand je Ziel — schreibt NUR der Server (lib/crm/kampagnen-motor.ts über `aendereCrm`); der Browser-Weg übernimmt ihn immer aus dem
   * gespeicherten Stand (lib/crm/speicher.ts `zielStaendeVomAltstand`).
   */
  zielStaende?: ZielStand[];
  /** Wer es bearbeitet: Team-Kürzel (kevin, malin) oder „beide“ — fehlt es, gilt die/der Verantwortliche der Welt (lib/crm/team.ts). */
  zustaendig?: string;
  /** Archiv (04.10., optional — lib/crm/ablage.ts): archiviert am (ISO, Server-Zeit) — aus der Liste ausgeblendet, zurückholbar. */
  archiviertAm?: string;
  /** Papierkorb (04.10., optional — lib/crm/ablage.ts): gelöscht am (ISO, Server-Zeit) — für alle Leser unsichtbar, 30 Tage wiederherstellbar. */
  geloeschtAm?: string;
  geaendert: string;
  /** Wer zuletzt geändert hat (vom Server gesetzt) — für „Zuletzt im Team“. */
  geaendertVon?: string;
}

// ── Kampagnen-Motor (31.10., Welle A — KUNDENGEWINNUNG_PLAN.md › S3) ─────────────────────────────────────────────────────────────
// 'instagram' (19.12.): nur Follow-up „Profil öffnen und selbst schreiben/folgen“ — nie automatisch gesendet, wie LinkedIn.
export type SequenzKanal = 'mail' | 'anruf' | 'linkedin' | 'brief' | 'besuch' | 'instagram';
/** Ein Schritt der Sequenz: `tagAbstand` Tage nach dem vorigen Schritt (der erste: nach dem Start des Ziels). */
export interface SequenzSchritt { id: string; tagAbstand: number; kanal: SequenzKanal; betreff?: string; text?: string; leitfaden?: string }
export type ZielArt = 'kontakt' | 'firma';
export interface KampagnenZiel { art: ZielArt; id: string }
/** offen = der Schritt `schritt` steht an `faelligAm` an · wartet = er liegt als Entwurf/Follow-up vor · reagiert/gestoppt/fertig = Ende. */
export type ZielStatus = 'offen' | 'wartet' | 'reagiert' | 'gestoppt' | 'fertig';
export type ZielVerlaufWas = 'start' | 'entwurf' | 'freigegeben' | 'gesendet' | 'erledigt' | 'uebersprungen' | 'reagiert' | 'bounce' | 'abgemeldet' | 'gestoppt' | 'fertig';
export interface ZielVerlauf { am: string; was: ZielVerlaufWas; schritt?: string; von?: string }
/**
 * Stand je Ziel. `schritt` ist der Index in der Sequenz (Altstand bis 01.11.); seit M1 (01.11.) führt `schrittId` (die Kennung des Schritts) —
 * so verschiebt ein eingefügter oder entfernter Schritt keinen laufenden Stand. Fehlt `schrittId`, wird der Index beim Lesen übersetzt
 * (lib/crm/sequenz.ts `schrittIndex`).
 */
export interface ZielStand extends KampagnenZiel { schritt: number; schrittId?: string; faelligAm: string; status: ZielStatus; grund?: string; verlauf: ZielVerlauf[] }

export interface MarketingEinstellung { positionierung: string; icp: string; ton: string; saeulen: { id: string; name: string; beschreibung: string }[] }

export interface PowerHourKarte { kontaktId: string; kategorie: string; ergebnis?: string; notiz?: string }
export interface PowerHourSitzung {
  id: string;
  person: string;
  datum: string;
  start: string;
  ende?: string;
  ziel: { gespraeche: number; termine: number };
  karten: PowerHourKarte[];
  gelernt?: string;
}

/** Betroffenenantrag (Art. 15–21 DSGVO) — Frist ein Monat ab Eingang. */
export type AntragArt = 'auskunft' | 'berichtigung' | 'loeschung' | 'einschraenkung' | 'uebertragbarkeit' | 'widerspruch';
/** `nachricht` (02.11., Prüfung A Fund 5): der Text einer Nachricht, die eine eingeschränkte Person (Art. 18) über die Website schickte — nur zum Prüfen unter Datenschutz. */
export interface Antrag { id: string; art: AntragArt; name: string; email?: string; kontaktId?: string; eingang: string; frist: string; status: 'offen' | 'erledigt'; ergebnis?: string; erledigtAm?: string; von?: string; geaendert: string; nachricht?: string }
/** Verzeichnis der Verarbeitungstätigkeiten (Art. 30 DSGVO). */
export interface Verarbeitung {
  id: string; name: string; zweck: string; personen: string; daten: string; rechtsgrundlage: string; empfaenger: string; drittland: string; loeschfrist: string; toms: string; verantwortlich: string; stand: string;
  /** Kennungen aus dem Empfänger-/AVV-Register (System › Datenschutz, 05.10.) — der Export nennt sie mit Rolle, Drittland/Garantie und AVV-Status. Optional (Altbestand). */
  empfaengerIds?: string[];
  /**
   * Archiviert (08.10., Lücke 10): die Verarbeitung findet nicht mehr statt — der Eintrag bleibt als Nachweis (nie löschen), der
   * Export zeigt ihn als „archiviert“. `durch` = wer archiviert hat (`zulieferer-aus`: automatisch, solange der Mac-Zulieferer aus ist).
   */
  archiviert?: { am: string; grund: string; durch?: 'zulieferer-aus' | 'hand' };
}

// ── Follow-up-Ebene (27.09., Kevin: „die ganze Follow-up-Ebene sauber einpflegen“) ──
// Bisher lagen Nachfass-Termine an acht Stellen (nächster Schritt und Wiedervorlage am
// Kontakt, am Deal, Teilnahme.followUpAm, Mandat.naechstesReview, Kampagnen-Schritte,
// Aufgaben, Inbox-Wiedervorlage). Jetzt gibt es EIN Objekt mit Bezug, Art, Fälligkeit,
// Zuständigkeit, Status und Ergebnis — mehrere je Person, mit Herkunft.
export type FollowUpBezugArt = 'kontakt' | 'firma' | 'chance' | 'mandat' | 'event';
export type FollowUpArt = 'anruf' | 'mail' | 'linkedin' | 'termin' | 'nachricht' | 'sonstig';
export type FollowUpStatus = 'offen' | 'erledigt' | 'verpasst' | 'abgesagt';
export type FollowUpQuelle = 'hand' | 'regel' | 'kadenz' | 'kampagne' | 'event' | 'head' | 'zoe' | 'deal';
/**
 * Worauf ein Follow-up antwortet (02.11., Gegenprüfung R2-4 Fund 1): eine Antwort, eine Anfrage der Person, ein Vertrag, eine Rechnung oder ein Termin —
 * das ist NIE Werbung. Eine Werbesperre (Person oder Betrieb) blendet nur aus, was WIR werblich anstoßen (`istWerblich`, lib/crm/followup.ts).
 * Optional: der alte Stand kennt das Feld nicht (er verwirft es beim nächsten Speichern — dann gilt wieder die alte Regel nach Art).
 */
export type FollowUpAnlass = 'antwort' | 'anfrage' | 'vertrag' | 'rechnung' | 'termin';
export interface FollowUp {
  id: string;
  /** Woran es hängt — immer mit der Person, die man anspricht (kontaktId), wenn es eine gibt. */
  bezug: { art: FollowUpBezugArt; id: string };
  kontaktId?: string;
  art: FollowUpArt;
  text: string;
  /** Tag YYYY-MM-DD. */
  faellig: string;
  /** Uhrzeit HH:MM, wenn es einen Termin gibt. */
  uhrzeit?: string;
  zustaendig: string;
  status: FollowUpStatus;
  /** Was dabei herauskam (Gesprächsergebnis wie in erfassen.ts) — beim Erledigen. */
  ergebnis?: string;
  notiz?: string;
  quelle: FollowUpQuelle;
  /** Worauf es antwortet (nie werblich) — fehlt = nach Art/Herkunft (`istWerblich`). */
  anlass?: FollowUpAnlass;
  /** Verknüpfte Aufgabe im Board, wenn man es sich dorthin geholt hat. */
  aufgabeId?: string;
  /**
   * Termin, an dem das Follow-up hängt (K6a, 29.09.; `kalender|uid(::RID)` wie `Aktivitaet.terminUid`) — z. B. „Termin
   * vorbereiten“ einer Buchung. Verschiebt sich der Termin, zieht die Verbindungsprüfung das Datum nach (Vortag).
   */
  terminUid?: string;
  /** Wie oft verschoben — ab dem dritten Mal ist es ehrlicherweise keine Zusage mehr. */
  verschoben?: number;
  erledigtAm?: string;
  angelegt: string;
  geaendert: string;
  geaendertVon?: string;
}

/** Pflegbare Wertelisten (27.09., Stammdaten) — was frei ist, steht hier; woran Programmlogik hängt, bleibt fest im Code. */
export interface Wertelisten {
  verlustgruende?: string[];
  /** Kadenz je Kreis in Tagen (kern/aktiv/weit) — wann eine Beziehung ohne Kontakt als „fällig“ gilt. */
  kadenzTage?: Record<string, number>;
  /** Gesprächsergebnisse (frei erweiterbar; die festen bleiben). */
  ergebnisse?: string[];
  /** Ziele je Monat: Umsatz neu (€), SQL, Gespräche — für die Kennzahlen gegen Ziel. */
  ziele?: { umsatzNeuMonat?: number; sqlMonat?: number; gespraecheWoche?: number };
  /** Eigene Einträge zu den Standardlisten (27.09.): Branchen (mehrfach je Firma), Lead-Typen, Kategorien. */
  branchen?: string[]; typen?: string[]; kategorien?: string[];
  /** Labels (28.09.): frei vergebbar, keine Standardwerte — nur eigene. */
  labels?: string[];
  /** Reihen eigener Abende (14.10.: Instanz-Daten, keine im Code) — Kennung (gespeichert am Event) + Name. lib/crm/marke.ts `reihenListe`. */
  reihen?: { id: string; name: string }[];
  /**
   * Stellschrauben der festen Prozesse (22.10., lib/crm/stellschrauben.ts): Event-Nachfassfrist (Werktage), Wiedervorlage der Qualifizierung (Tage), Deal-Ampel gelb
   * ab Verschiebungen — NUR Abweichungen von der Vorgabe; ohne Feld rechnet alles wie vorher. Gelesen nur über die Funktionen dort.
   */
  stellschrauben?: import('./stellschrauben').CrmStellschrauben;
}

export interface CrmBestand {
  firmen: Firma[];
  chancen: Chance[];
  mandate: Mandat[];
  leistungen: Leistung[];
  events: Event[];
  teilnahmen: Teilnahme[];
  sitzungen: PowerHourSitzung[];
  antraege: Antrag[];
  verarbeitungen: Verarbeitung[];
  segmente: Segment[];
  beitraege: Beitrag[];
  newsletter: NewsletterAusgabe[];
  kampagnen: Kampagne[];
  /** Follow-up-Ebene (27.09.). */
  followups: FollowUp[];
  /** Angebote (28.09., Angebots-Tool) — geschrieben nur über /api/crm/angebot. */
  angebote: Angebot[];
  marketing?: MarketingEinstellung;
  /** Pflegbare Wertelisten (27.09.). */
  wertelisten?: Wertelisten;
  /**
   * Scoring-Einstellungen (03.10., lib/crm/scoring.ts) — NUR beim Lesen angehängt (`ladeCrm`, aus dem eigenen Bestand
   * `crm-scoring`), nie im Bestand `crm` gespeichert. So sehen Leads, Akte, Lifecycle, Segmente und Manni überall dieselben Werte.
   */
  scoring?: import('./scoring').ScoringEinstellungen;
  /** Wahrscheinlichkeiten je Stufe, von Hand überschreibbar (wie in KEMARIS Operations „von_hand“). */
  wahrscheinlichkeiten?: Partial<Record<ChancenStufe, number>>;
  /** Kundennummern (25.10., optional): Format der Instanz (Vorgabe `K-{NR4}`) und der höchste vergebene Zähler — schreibt nur der Server (lib/crm/kundennummer.ts). */
  kundennummern?: { format?: string; zuletzt?: number };
}

export const CRM_LISTEN = ['firmen', 'chancen', 'mandate', 'leistungen', 'events', 'teilnahmen', 'sitzungen', 'antraege', 'verarbeitungen', 'segmente', 'beitraege', 'newsletter', 'kampagnen', 'followups', 'angebote'] as const;
export type CrmListe = typeof CRM_LISTEN[number];
