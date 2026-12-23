// ─── Vision Control › „Klarer Bildschirm“ — wann ist was sichtbar? (19.12. spät; rein, ohne React, ohne DOM) ───────────────────────────
// Inhaber 19.12.: „die ganzen Elemente müssen eher frei sein und immer wieder eingeblendet werden, aber der reine Bildschirm sollte mega klar sein.“
// Grundzustand am Rechner: Manni/Erde in der Mitte, Gruß, EINE schwebende Eingabe, oben kleine Symbole — keine festen Spalten. Gespräch, Freigaben,
// „Läuft“, „Heute wichtig“ und der laufende Ablauf sind schwebende Tafeln, die erscheinen, wenn sie gebraucht werden, und nach Ruhe ausblenden.
// Diese Datei entscheidet NUR, was sichtbar ist (getestet in tests/vision-klar.test.ts); gesetzt wird es als Merkmale am <html> (klar-buehne.ts),
// gezeichnet in app/globals.css › „Vision Control · Klarer Bildschirm“. „Alles offen“ = die frühere Spaltenansicht, unverändert.

/** Ansicht je Gerät: „klar“ (Vorgabe) oder „alles“ (feste Spalten wie bis 19.12.). */
export type VisionAnsicht = 'klar' | 'alles';
export const ANSICHT_VORGABE: VisionAnsicht = 'klar';
export const istAnsicht = (x: unknown): x is VisionAnsicht => x === 'klar' || x === 'alles';

/** Nach so viel Ruhe (keine Eingabe, keine Maus, keine neue Antwort) blenden Tafeln wieder aus. */
export const RUHE_MS = 10_000;

/** Tafeln, die die Person über die Symbole oben öffnen kann. */
export type KlarTafel = 'gespraech' | 'freigaben' | 'laeuft' | 'heute';
export const KLAR_TAFELN: readonly KlarTafel[] = ['gespraech', 'freigaben', 'laeuft', 'heute'];

export interface KlarEingang {
  ansicht: VisionAnsicht;
  /** Rechnerbreite (≥ 1024 px) und nicht das Vollbild-Gespräch am Handy — sonst bleibt alles, wie es ist. */
  rechner: boolean;
  /** Zeit jetzt und der letzten Regung (Maus, Taste, Rad, neue Antwort) in ms. */
  jetzt: number;
  letzteRegung: number;
  /** Fokus im Eingabefeld oder Text darin. */
  tippt: boolean;
  /** Das Mikrofon ist offen (Manni hört zu). */
  hoert: boolean;
  /** Manni denkt oder spricht gerade (Antwort läuft, Vorlesen läuft). */
  antwortet: boolean;
  /** In den letzten Zügen DIESER Sitzung steht eine offene Karte (Freigabe wartet im Gespräch). */
  offeneKarte: boolean;
  /** In dieser Sitzung kam ein Wechsel dazu (sonst zeigt die Ruhe nie die Blase eines alten Gesprächs). */
  gespraechFrisch: boolean;
  /** Von der Person geöffnete Tafel (Symbol oben, Taste G) — oder keine. */
  tafel: KlarTafel | null;
  /** Ein geführter Ablauf läuft (Power Hour …) — und ob die Person ihn ausgeklappt hat. */
  ablauf: boolean;
  ablaufOffen: boolean;
  /** Offene Freigaben mit Geld oder Löschen (kritisch). */
  kritisch: number;
  /** Gesprächsmodus (Stimme) läuft: die Mitte ist die Bühne, keine Tafeln außer Karte und Ansichten. */
  gespraechsModus?: boolean;
  /** Die jüngste Antwort DIESER Sitzung trägt ein Bild (23.12.): die Blase bleibt dann stehen, bis etwas Neues kommt — das Bild ist die Antwort.
   *  Im Gesprächsmodus steht das Bild unter dem Untertitel (ManniDock), nicht in der Blase. */
  bild?: boolean;
}

export interface KlarBild {
  /** Klare Ansicht wirksam (sonst die Spalten wie bisher). */
  klar: boolean;
  /** Feste Spalten links/rechts. */
  spalten: boolean;
  /** Die letzten 1–2 Wechsel als schwebende Blase bei Manni. */
  blase: boolean;
  /** Geöffnete Tafel (Gespräch als Blatt von links, die anderen als Blatt von rechts). */
  tafel: KlarTafel | null;
  /** Der laufende Ablauf: aus · kompakte Leiste über der Eingabe · ausgeklappt. */
  ablauf: 'aus' | 'leiste' | 'offen';
  /** Roter, pulsierender Punkt am Symbol „Freigaben“ — nie eine Tafel von selbst. */
  kritischPunkt: boolean;
  /** Nichts schwebt außer Eingabe und Symbolen. */
  ruht: boolean;
}

/** Was hält eine Tafel offen, auch ohne Regung? Manni antwortet, das Mikrofon hört, es wird getippt, eine Karte wartet im Gespräch. */
export const haelt = (e: Pick<KlarEingang, 'antwortet' | 'hoert' | 'tippt' | 'offeneKarte'>): boolean => e.antwortet || e.hoert || e.tippt || e.offeneKarte;

export function klarBild(e: KlarEingang): KlarBild {
  if (e.ansicht !== 'klar' || !e.rechner) {
    // „Alles offen“ (bzw. Handy/schmal): bit-gleich wie bisher — Spalten, Ablauf als feste Leiste.
    return { klar: false, spalten: true, blase: false, tafel: null, ablauf: e.ablauf ? 'offen' : 'aus', kritischPunkt: false, ruht: false };
  }
  const frisch = e.jetzt - e.letzteRegung < RUHE_MS;
  const offenHalten = haelt(e) || frisch;
  // Im Gesprächsmodus ist die Mitte die Bühne: keine Tafeln — die Karte steht in der Blase, Ansichten gehen ohnehin auf.
  const tafel = e.gespraechsModus ? null : e.tafel && offenHalten ? e.tafel : null;
  const blase = tafel !== 'gespraech' && e.gespraechFrisch && (e.offeneKarte || (!e.gespraechsModus && (offenHalten || !!e.bild)));
  const ablauf: KlarBild['ablauf'] = !e.ablauf ? 'aus' : e.ablaufOffen && offenHalten && !e.gespraechsModus ? 'offen' : 'leiste';
  return { klar: true, spalten: false, blase, tafel, ablauf, kritischPunkt: e.kritisch > 0, ruht: !blase && !tafel && ablauf !== 'offen' };
}

/** Wann frühestens neu entschieden werden muss (ms ab jetzt) — der Zeitpunkt, an dem die Ruhe eintritt; `null` = kein Zeitgeber nötig. */
export function naechsterBlick(e: KlarEingang): number | null {
  if (e.ansicht !== 'klar' || !e.rechner) return null;
  const rest = e.letzteRegung + RUHE_MS - e.jetzt;
  return rest > 0 ? rest + 30 : null;
}

/** Tastatur: „/“ ins Feld, G = Gespräch-Blatt, Esc = Tafel zu. Nie im Eingabefeld, nie mit Zusatztaste, nie über einem Dialog. */
export function klarTaste(k: { key: string; meta: boolean; ctrl: boolean; alt: boolean; imFeld: boolean; dialog: boolean; tafelOffen: boolean }): 'feld' | 'gespraech' | 'zu' | null {
  if (k.key === 'Escape') return k.tafelOffen && !k.dialog ? 'zu' : null;
  if (k.meta || k.ctrl || k.alt || k.imFeld || k.dialog) return null;
  if (k.key === '/') return 'feld';
  if (k.key === 'g' || k.key === 'G') return 'gespraech';
  return null;
}
