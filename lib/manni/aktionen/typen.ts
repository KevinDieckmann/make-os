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
  /** Der Körper der Anfrage — genau wie die Oberfläche ihn schickt. `kennung` ist bei der Vorbereitung fest vergeben (wiederholbar). */
  anfrage: (f: Readonly<Record<string, unknown>>, kennung: string, stand?: string) => Record<string, unknown>;
  vorschau: (f: Readonly<Record<string, unknown>>) => string;
  /** Wohin die Bühne danach zeigt — nur über `WEG` (lib/wege.ts), optional. */
  zeigen?: (f: Readonly<Record<string, unknown>>, kennung: string) => string;
  /** Fachliche Prüfung der gesäuberten Felder (rein, optional): ein Satz lehnt ab — beim Vorbereiten UND beim Ja (`aktionPruefen`). */
  pruefen?: (f: Readonly<Record<string, unknown>>) => string | null;
}
