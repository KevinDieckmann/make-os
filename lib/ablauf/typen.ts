// ─── Ablauf-Kern: Typen (18.12., Vision Control, Paket F1 — VISION_CONTROL_BAU.md › 1.1) — rein, Server UND Browser ──────────────────────────
// Ein Ablauf ist eine Liste von Schritten mit Zustand AUF DEM SERVER. Die Oberfläche zeichnet nur, was der Server sagt.
// Bestand je Haushalt UND Bereich: `ablaeufe--<haushalt>--business` bzw. `ablaeufe--<haushalt>--privat` (nie gemischt), EINE Schreibstelle
// lib/ablauf/server.ts. Regeln rein in ./regeln.ts, Arten als Daten in ./arten/<art>.ts (eine Zeile in ./arten/index.ts).
// Keine Abhängigkeiten — diese Datei darf in den Browser.

export type AblaufBereich = 'business' | 'privat';
export const ABLAUF_BEREICHE: readonly AblaufBereich[] = ['business', 'privat'];

export type AblaufZustand = 'laeuft' | 'wartet' | 'fertig' | 'abgebrochen';
export type SchrittZustand = 'offen' | 'laeuft' | 'wartet_ja' | 'fertig' | 'uebersprungen' | 'fehler';
export const ABLAUF_ZUSTAENDE: readonly AblaufZustand[] = ['laeuft', 'wartet', 'fertig', 'abgebrochen'];
export const SCHRITT_ZUSTAENDE: readonly SchrittZustand[] = ['offen', 'laeuft', 'wartet_ja', 'fertig', 'uebersprungen', 'fehler'];

/** Ziel eines Schritts auf der Bühne: Art des Datensatzes (Katalog der Bühne, Paket F2) + Kennung — nie eine Adresse, nie ein Name. */
export interface AblaufZiel { seite: string; kennung?: string }

export interface AblaufSchritt {
  id: string;
  titel: string;
  zusatz?: string;
  zustand: SchrittZustand;
  ziel?: AblaufZiel;
  /** Kennung der Karte im Freigabe-Stapel, auf deren Ja der Schritt wartet (`wartet_ja`). */
  vorschlagId?: string;
  /** Was in diesem Schritt zu erreichen ist (eigene Worte, z. B. das Gesprächsziel der Power Hour) — entsteht NUR beim Lesen (`anzeige`), wird nie gespeichert (19.12.). */
  auftrag?: string;
}

export interface Ablauf {
  /** `ab-<uuid>` */
  id: string;
  art: string;
  bereich: AblaufBereich;
  /** Speichername der Person, der der Ablauf gehört — nur sie sieht und führt ihn. */
  person: string;
  titel: string;
  zustand: AblaufZustand;
  schritte: AblaufSchritt[];
  /** Index des aktuellen Schritts; `schritte.length`, wenn keiner mehr offen ist. */
  stelle: number;
  /** Nur Kennungen, Zahlen, kurze eigene Angaben — nie Text Dritter. */
  daten: Record<string, unknown>;
  start: string;
  geaendert: string;
  ende?: string;
  /**
   * Der zuletzt aus dem Gespräch direkt gewirkte Zug (Gegenprüfung 18.12., Befund 4): Fingerabdruck der Eingabe + Schritt, an dem er wirkte.
   * Kommt dieselbe Eingabe ohne Gegenprobe gleich noch einmal, lehnt der Kern ab (409) — eine Wiederholung trifft nie den nächsten Eintrag.
   * Nur Kennungen/Fingerabdruck, additiv.
   */
  letzterZug?: { fp: string; schritt: string; at: string };
}

/** So geht ein Ablauf an die Oberfläche bzw. an Manni: mit `stand` (Fingerabdruck) für Stand/409. Nie so speichern. */
export type AblaufMitStand = Ablauf & { stand: string };

/** Form des Bestands. */
export interface AblaufDatei { ablaeufe: Ablauf[] }

export const ABLAUF_GRENZEN = {
  /** Höchstens so viele laufende (laeuft · wartet) Abläufe je Person und Bereich. */
  laufendJePerson: 3,
  schritte: 60,
  titel: 120,
  zusatz: 200,
  /** Größe von `daten` als JSON — darüber lehnt der Kern ab (nie still gekürzt). */
  datenZeichen: 20_000,
  /** So viele beendete zeigt die Liste (die Zahl der weiteren steht daneben). */
  beendetZeigen: 10,
  /** Beendete Abläufe fallen nach so vielen Tagen weg (Morgenlauf, Löschklasse „zoe-arbeitslisten“ trägt die wirksame Frist). */
  fristTage: 90,
  /** Körper der Route (POST) in Bytes. */
  koerper: 16_000,
} as const;

export const ABLAUF_ID = /^ab-[a-z0-9-]{8,60}$/;
export const ABLAUF_ART = /^[a-z][a-z0-9-]{1,39}$/;
export const ABLAEUFE_PRAEFIX = 'ablaeufe';
/** Muster der Bestände (Datenschutz-Läufe, Löschfrist, Konto-Export/-Löschen). */
export const ABLAEUFE_MUSTER = /^ablaeufe--[a-z0-9-]+--(business|privat)$/;

/** Haushalt-Kennung säubern (gleich gebaut wie lib/manni/stapel-ablage.ts `haushaltTeil`). */
export function ablaufHaushaltTeil(haushalt: string | null | undefined): string {
  return String(haushalt ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+/, '').replace(/-+$/, '') || 'ohne-haushalt';
}
/** Name des Bestands eines Haushalts und Bereichs. */
export const ablaeufeName = (haushalt: string | null | undefined, bereich: AblaufBereich): string => `${ABLAEUFE_PRAEFIX}--${ablaufHaushaltTeil(haushalt)}--${bereich}`;
/** Bereich aus einem Bestandsnamen — oder null. */
export function ablaeufeBereich(name: string): AblaufBereich | null {
  const m = /^ablaeufe--[a-z0-9-]+--(business|privat)$/.exec(name);
  return m ? (m[1] as AblaufBereich) : null;
}

// ── Arten (Daten) ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Ein Ergebnis der Art bzw. des Kerns: ok mit Wert — oder ein Satz mit Status (400 Eingabe · 403 Rechte · 404 · 409 Konflikt · 413 Grenze · 5xx). */
export type AblaufErgebnis<T> = ({ ok: true } & T) | { ok: false; status: number; fehler: string; ablauf?: AblaufMitStand; leer?: true };

/** „Nichts zu tun“ beim Start (20.12.): die Runde ist leer (nichts fällig, niemand dran). Kein Fehler, sondern eine gültige Auskunft —
 *  Status bleibt 409 (die Oberfläche zeigt den Satz wie bisher), `leer` sagt Manni, dass er das als Ergebnis nimmt, nicht als Fehlschlag. */
export const nichtsZuTun = (fehler: string) => ({ ok: false as const, status: 409, fehler, leer: true as const });

/** Was die Art beim Start bekommt. `eingabe` ist die Eingabe des Aufrufers (Modell oder Oberfläche) — die Art prüft sie selbst. */
export interface AblaufStart { person: string; haushalt: string; bereich: AblaufBereich; heute: string; jetzt: string; eingabe: Record<string, unknown> }
/** Was die Art beim Start liefert: Schritte (alle `offen`), die eingefrorenen Daten, optional ein eigener Titel. */
export interface AblaufAnfang { titel?: string; schritte: Omit<AblaufSchritt, 'zustand' | 'vorschlagId'>[]; daten: Record<string, unknown> }

/**
 * Woher ein Zug kommt — entscheidet, ob eine Wirkung direkt eintritt oder nur als Karte vorgeschlagen wird:
 *   sitzung         Klick der Person in ihrer eigenen Sitzung (Route, nicht Dienstweg) — wie ein Knopf der Seite.
 *   fremdGelesen    das Gespräch hat Text Dritter gelesen (Rule of Two) — jede Wirkung nur als Karte.
 *   freigegebenVon  die Freigabe aus dem Stapel (setzt allein `fuehreAus`) — die Wirkung tritt ein; `vorschlagId` = die Karte.
 */
export interface AblaufKontext {
  person: string; haushalt: string; heute: string; jetzt: string; sitzung?: boolean; fremdGelesen?: boolean; freigegebenVon?: string; vorschlagId?: string;
  /** Kennung des aktuellen Schritts (setzt der Kern) — jede Karte trägt sie als Gegenprobe `schritt` (Gegenprüfung 18.12., Befund 2). */
  schritt?: string;
}

/** Eingabe eines Zugs: die Aktion und, je Art, weitere Felder. */
export type AblaufEingabe = { aktion: string } & Record<string, unknown>;

/** Was ein Zug am Ablauf ändert — der Kern wendet es an (Übergänge, Weiterrücken, Stand). */
export interface AblaufZug {
  /** Neuer Zustand des AKTUELLEN Schritts (fehlt: er bleibt). */
  schritt?: SchrittZustand;
  /** Zusatz des aktuellen Schritts (kurz, eigene Worte bzw. Kennwort — nie Text Dritter). */
  zusatz?: string;
  /** Karte im Stapel, auf deren Ja der Schritt wartet (nur mit `schritt: 'wartet_ja'`). */
  vorschlagId?: string;
  /** Neue Daten (ersetzen `daten` ganz). */
  daten?: Record<string, unknown>;
  /** Der Ablauf ist damit fertig. */
  fertig?: boolean;
  /** Nur mit `fertig`: Kennung des Schritts, der dabei als erledigt gilt (der Abschluss-Schritt der Art) — alle anderen offenen gelten als übersprungen. */
  abschlussSchritt?: string;
  /** Ein Satz in eigenen Worten (Kennungen, Zahlen) — geht an Manni bzw. die Oberfläche. Nie Text Dritter. */
  meldung: string;
  /**
   * Der Zug hat direkt auf einen Fach-Bestand gewirkt (Aktivität, Aufgabe, Vermerk, Haken …). Dann merkt sich der Kern ihn (`letzterZug`) — dieselbe
   * Eingabe ohne Gegenprobe gleich noch einmal trifft nie den nächsten Eintrag (Gegenprüfung 18.12., Befund 4). Ansichts-Schritte setzen es nicht.
   */
  wirkt?: true;
}

/**
 * Eine Ablauf-Art — je Art EINE Datei lib/ablauf/arten/<art>.ts, eingetragen mit EINER Zeile in lib/ablauf/arten/index.ts.
 * `aktionen` sind die Aktionen, die `weiter` versteht (`abbrechen` macht immer der Kern, ohne die Art).
 */
export interface AblaufArt {
  art: string;
  bereich: AblaufBereich;
  titel: string;
  /** Ein Satz für die Auswahl (Oberfläche, Werkzeug-Beschreibung) — ohne Namen, Firmen, Beträge. */
  beschreibung: string;
  aktionen: readonly string[];
  /** KI-Kategorien dessen, was `lage` an ein Modell gibt (lib/datenschutz/ki-einstellungen.ts) — die Art prüft den Schalter selbst. */
  kategorien: readonly string[];
  schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>>;
  weiter(ablauf: Ablauf, eingabe: AblaufEingabe, kontext: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>>;
  /**
   * Anzeige beim Lesen (optional): Titel/Zusatz der Schritte aus dem heutigen Bestand — über die Sicht-Stelle des Bereichs (Art. 18, Rechte).
   * Gespeichert bleiben nur Kennungen; Namen entstehen hier, bei jedem Lesen neu.
   */
  anzeige?(ablauf: Ablauf, kontext: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]>;
  /**
   * Der aktuelle Schritt als Text für Manni (optional): Kopfzeile in eigenen Worten + alles Fremde gekapselt (`fremd()`). `kopf` geht ins Protokoll.
   */
  lage?(ablauf: Ablauf, kontext: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>, teil?: number): Promise<AblaufErgebnis<{ text: string }>>;
  /**
   * Felder eines Zugs der Schritt-Leiste, die am AKTUELLEN Datensatz hängen (optional; 19.12.: die Fragen der Qualifizierung mit dem, was schon
   * beantwortet ist) — `zug` ist die Kennung aus dem Katalog lib/ablauf/zuege.ts (`felderVomServer`). Gelesen über die Sicht-Stelle des Bereichs;
   * die Antwort geht NUR an die Oberfläche der Person (Route), nie an ein Modell.
   */
  felder?(ablauf: Ablauf, zug: string, kontext: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ felder: import('./zuege').ZugFeld[] }>>;
}

/** Kurzform einer Art für Auswahl und Antwort (ohne Funktionen). */
export interface AblaufArtKurz { art: string; bereich: AblaufBereich; titel: string; beschreibung: string; aktionen: readonly string[] }
