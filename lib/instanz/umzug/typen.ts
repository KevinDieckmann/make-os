// ─── Privat-Umzug (Etappe 2, 27.11.): gemeinsame Typen ─────────────────────────────────────────────────────────────────────
// Rein. Ein Bestand der vollen Instanz wird entweder ganz übernommen (privat), bleibt (business/system), fällt weg, oder eine Teilregel
// (`Regel`) teilt ihn in einen Privat- und einen Business-Teil. Jede Regel nennt ihre Einträge (`eintraege`) — Wächter: jeder Eintrag des
// Altbestands landet in Privat, Business oder ausdrücklich in `weg` (nichts geht still verloren).

export type Seite = 'privat' | 'business';
export type Klasse = 'privat' | 'business' | 'gemischt' | 'system' | 'weg' | 'unbekannt';

export interface Einteilung { klasse: Klasse; regel?: string; grund: string }

/** Ergebnis einer Teilregel. Fehlt `privat`, bekommt die private Instanz den Bestand nicht; fehlt `business`, fällt er dort weg. */
export interface Teilung {
  privat?: unknown;
  business?: unknown;
  /** Einträge (Kennungen wie in `eintraege`), die bewusst auf keine Seite gehen. */
  weg?: string[];
  /** Nur Zähler (nie Werte, nie Namen). */
  zahlen?: Record<string, number>;
  /** Kurze Sätze ohne Namen/Werte. */
  hinweise?: string[];
}

export interface Regel {
  id: string;
  /** Rein: Altbestand → Teile. `name` = Bestandsname (für Bestände je Person/Haushalt). */
  teilen(roh: unknown, ctx: Kontext, name: string): Teilung;
  /** Kennungen der Einträge eines Bestandswerts (für den Wächter „nichts geht verloren“ und die Zähler). */
  eintraege(wert: unknown): string[];
}

/** Was eine Teilregel über ANDERE Bestände wissen muss — einmal vor dem Teilen aus dem Altbestand gerechnet (kontext.ts). */
export interface Kontext {
  /** Mandate der Selbstständigkeit bzw. der übrigen Gesellschaften. */
  kdcMandate: Set<string>;
  bizMandate: Set<string>;
  kdcChancen: Set<string>;
  kdcAngebote: Set<string>;
  kdcLeistungen: Set<string>;
  /** Rechnungen der Selbstständigkeit (finanzplan.rechnungen mit firmaId kdc). */
  kdcRechnungen: Set<string>;
  /** Kundenfirmen: nur mit Selbstständigkeit verbunden → ganz privat; mit beiden Seiten → schlanke Rechnungsdaten privat. */
  firmenNurKdc: Set<string>;
  firmenBeide: Set<string>;
  /** Personen: nur mit der Selbstständigkeit verbunden → ganz privat; mit beiden → schlanke Kopie privat. */
  kontakteNurKdc: Set<string>;
  kontakteBeide: Set<string>;
  /** Firmen-Kennung → Arten der Mandate ('kdc' | 'biz'). */
  mandatFirma: Map<string, string>;
  /** Seite je Aufgabe / Projekt (kann beide) / Liste. */
  aufgabeSeite: Map<string, Seite>;
  projektSeiten: Map<string, Set<Seite>>;
  listeSeiten: Map<string, Set<Seite>>;
  meilensteinSeite: Map<string, Seite>;
  zielSeite: Map<string, Seite>;
  /** Die Kartei des Altbestands (nur für die Sperrliste: Merkmale umgezogener Personen). */
  kartei: Record<string, unknown>[];
  /** Für die Sperrliste: Fingerabdrücke im Ziel neu rechnen (Pepper der privaten Instanz). */
  zielPepper: string | null;
  quellPepper: string | null;
  zielFormat: 'v2' | 'kompatibel';
}

export const istObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const liste = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(istObj) : []);
export const text = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
