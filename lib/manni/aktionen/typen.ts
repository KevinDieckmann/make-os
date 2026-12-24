// ─── Aktions-Katalog: die Typen (19.12., aus lib/manni/aktionen.ts herausgezogen) ──────────────────────────────────────────
// Eigene Datei, damit die Teil-Listen je Bereich (lib/manni/aktionen/<bereich>.ts) sie ohne Kreis-Import nutzen. Rein, client-sicher.

/**
 * `intern` (bleibt in MAKE OS) · `aussen` (geht an Dritte) · `geld` · `loeschen` (19.12., Runde 2 „Schärfen“: nimmt etwas weg, das sich nicht still
 * zurückholen lässt — Teilnahme löschen, Link/Zugang widerrufen). Alles außer `intern` gibt nur der Klick aus der eigenen Sitzung frei
 * (lib/manni/freigabe-schutz.ts: nie Dienstweg, nie Kanal, nie ein Ja per Wort).
 */
export type AktionWirkung = 'intern' | 'aussen' | 'geld' | 'loeschen';

export interface AktionFeld {
  typ: 'text' | 'zahl' | 'datum' | 'bool' | 'wahl';
  beschreibung: string;
  max?: number;
  werte?: readonly string[];
}

export interface AktionDef {
  id: string;
  bereich: 'planung' | 'finanzen' | 'vertrieb' | 'aufgaben' | 'unternehmen' | 'prozesse' | 'kalender' | 'postfach' | 'marketing' | 'privat';
  titel: string;
  /** Für das Modell: wann diese Aktion passt. */
  beschreibung: string;
  route: string;
  methode: 'POST' | 'PATCH' | 'PUT';
  felder: Readonly<Record<string, AktionFeld>>;
  pflicht: readonly string[];
  wirkung: AktionWirkung;
  /**
   * 19.12. (Runde 2 „Schärfen“): strengerer Weg des Ja für eine Aktion, die `intern` bleibt, aber Gewicht hat.
   * `klick` = wie außen/Geld/Löschen: nur der Klick aus der eigenen Sitzung (nie Dienstweg, nie Kanal, nie ein Ja per Wort oder Taste).
   * `sitzung` = nie über den Dienstweg oder einen Kanal (Telegram, WhatsApp) — in der eigenen Sitzung wie jede interne Karte.
   * Ohne Angabe gilt allein die `wirkung`.
   */
  freigabe?: 'klick' | 'sitzung';
  /**
   * 19.12. (Runde 2 „Schärfen“): das Lese-Werkzeug, das die Kennungen für diese Aktion liefert (Name aus `werkzeugDefs()`). Es steht in der Katalog-Zeile
   * („Kennungen: …“) und kommt in der Werkzeug-Wahl sicher mit, sobald sein Bereich trifft (lib/manni/werkzeug-wahl.ts). Für den Bestand steht die
   * Zuordnung in lib/manni/aktionen/liest-aus.ts; neue Aktionen tragen das Feld selbst. Wächter: tests/manni-abdeckung2-schaerfen.test.ts.
   */
  liestAus?: string;
  /**
   * Woher der Stand des Eintrags kommt: GET derselben Route (mit `abfrage`, z. B. `space=business` — so findet Manni nur Einträge der Sicht),
   * Liste `liste` (Pfad mit Punkt, z. B. `a.b`), Eintrag mit `id === felder[idFeld]`, Feld `feld`.
   */
  stand?: { liste: string; feld: 'stand' | 'fassung'; idFeld: string; abfrage?: string };
  /**
   * 19.12. (Abdeckung Finanzen): Stand des GANZEN Bestands statt eines Eintrags — für Routen, die einen Dokument-Stand prüfen (Finanzplanung
   * `basisStand`, Buchungs-Regeln `stand`). GET derselben Route (mit `abfrage` der Aktion), `pfad` mit Punkt (z. B. `dokument.stand`). Wie bei
   * `stand`: beim Vorbereiten festgehalten, beim Ja mitgeschickt (geändert → 409), ohne festgehaltenen Stand wird nichts ausgeführt.
   */
  standDokument?: {
    pfad: string;
    /**
     * 24.12. (Ausbau Kalender & Planung): die Route trägt keinen Stand (z. B. eigene Bezeichnungen) — dann zählt ein Fingerabdruck des Werts am Pfad.
     * Beim Ja liest der Katalog ihn neu und vergleicht selbst (geändert → 409, nichts ausgeführt), weil die Route ihn nicht prüft.
     */
    fingerabdruck?: true;
    /** 24.12.: „vorher“ an der Karte aus dem gelesenen Wert (nur Anzeige, rein, mit den Feldern der Aktion). */
    vorher?: (wert: unknown, f: Record<string, unknown>) => string;
  };
  /**
   * 19.12. (Abdeckung Finanzen): Abfrage-Teil der Adresse — beim SCHREIBEN und beim Lesen des Stands (z. B. `sicht=business`: die Route filtert
   * dann serverseitig auf den Business-Teil, Privates → 403/404). Ein `stand.abfrage` geht für das Lesen vor.
   */
  abfrage?: string;
  /** Der Körper der Anfrage — genau wie die Oberfläche ihn schickt. `kennung` ist bei der Vorbereitung fest vergeben (wiederholbar). */
  anfrage: (f: Readonly<Record<string, unknown>>, kennung: string, stand?: string) => Record<string, unknown>;
  vorschau: (f: Readonly<Record<string, unknown>>) => string;
  /** Wohin die Bühne danach zeigt — nur über `WEG` (lib/wege.ts), optional. */
  zeigen?: (f: Readonly<Record<string, unknown>>, kennung: string) => string;
  /** Fachliche Prüfung der gesäuberten Felder (rein, optional): ein Satz lehnt ab — beim Vorbereiten UND beim Ja (`aktionPruefen`). */
  pruefen?: (f: Readonly<Record<string, unknown>>) => string | null;
}
