// ─── Aktions-Katalog: die Typen (19.12., aus lib/manni/aktionen.ts herausgezogen) ──────────────────────────────────────────
// Eigene Datei, damit die Teil-Listen je Bereich (lib/manni/aktionen/<bereich>.ts) sie ohne Kreis-Import nutzen. Rein, client-sicher.

export type AktionWirkung = 'intern' | 'aussen' | 'geld';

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
   * Woher der Stand des Eintrags kommt: GET derselben Route (mit `abfrage`, z. B. `space=business` — so findet Manni nur Einträge der Sicht),
   * Liste `liste` (Pfad mit Punkt, z. B. `a.b`), Eintrag mit `id === felder[idFeld]`, Feld `feld`.
   */
  stand?: { liste: string; feld: 'stand' | 'fassung'; idFeld: string; abfrage?: string };
  /**
   * 19.12. (Abdeckung Finanzen): Stand des GANZEN Bestands statt eines Eintrags — für Routen, die einen Dokument-Stand prüfen (Finanzplanung
   * `basisStand`, Buchungs-Regeln `stand`). GET derselben Route (mit `abfrage` der Aktion), `pfad` mit Punkt (z. B. `dokument.stand`). Wie bei
   * `stand`: beim Vorbereiten festgehalten, beim Ja mitgeschickt (geändert → 409), ohne festgehaltenen Stand wird nichts ausgeführt.
   */
  standDokument?: { pfad: string };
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
