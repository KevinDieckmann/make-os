// ─── Warteliste der privaten App — Regeln (28.11., Landingpage `/willkommen`) ─────────────────────────────────────────────────────────
// Rein (Server UND Browser): Bestandsform, Grenzen, Eingabe prüfen, Eintrag einfügen bzw. aktualisieren (eine Adresse = EIN Eintrag),
// Löschfrist, Texte des Datenschutzhinweises. Kein Versand, kein Modellaufruf, keine Werbe-Einwilligung — nur die Anfrage selbst.
// Hinweis, keine Rechtsberatung: der Text des Datenschutzhinweises (`hinweisZeilen`) einmal anwaltlich gegenlesen.

export const BESTAND = 'warteliste';
/** Fassung des Datenschutzhinweises — hochzählen, wenn sich der Text unten ändert (steht am Eintrag als Nachweis der Kenntnisnahme). */
export const HINWEIS_FASSUNG = 'wl-2026-11-28';
/** Löschfrist: 12 Monate nach der letzten Änderung (Morgenlauf, lib/crm/loeschfristen-lauf.ts). */
export const FRIST_MONATE = 12;
/** Höchstens so viele Einträge — darüber wird abgelehnt (nie still gekürzt). */
export const EINTRAEGE_MAX = 5000;

export const GRENZEN = { namen: 120, email: 160, wer: 500, koerper: 8 * 1024 } as const;

/** Für jede Anfrage dieselbe Antwort — der Gast erfährt nie, ob die Adresse schon auf der Liste stand. */
export const DANKE_TEXT = 'Danke! Wir haben eure Anfrage erhalten und melden uns persönlich, sobald ein Platz frei wird.';
/** Honigtopf, Stempel zu früh/zu alt/gefälscht: ein Text. */
export const NICHT_ANGENOMMEN = 'Die Anfrage konnte nicht angenommen werden. Bitte die Seite neu laden und noch einmal versuchen.';

export interface WartelisteEintrag {
  id: string;
  /** Name bzw. Namen, wie eingegeben („Sam und Robin“). */
  namen: string;
  /** Kleingeschrieben — der Schlüssel gegen Doppelte. */
  email: string;
  /** Optional „Wer seid ihr?“ (≤ 500 Zeichen). */
  wer?: string;
  /** Kenntnisnahme des Datenschutzhinweises (Tag/Zeit und Fassung) — keine Einwilligung, die Rechtsgrundlage ist die Anfrage. */
  kenntnisnahme: { am: string; fassung: string };
  angelegt: string;
  geaendert: string;
}
export interface WartelisteBestand { eintraege: WartelisteEintrag[] }

export interface WartelisteEingabe { namen: string; email: string; wer: string }

const EMAIL_OK = /^[^\s@<>"',;:]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/i;
// Steuerzeichen raus (außer Zeilenumbruch im freien Text), Ränder weg — gekürzt wird nie.
const feld = (v: unknown, mehrzeilig = false): string => (typeof v === 'string' ? v : '')
  .normalize('NFC').replace(mehrzeilig ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, ' ').trim();

export type Pruefung = { ok: true; eingabe: WartelisteEingabe } | { ok: false; status: 400 | 413; fehler: string };

/** Eingabe prüfen: Namen und Adresse Pflicht, Häkchen Pflicht, Grenzen → 413 (nie kürzen). */
export function eingabePruefen(b: Record<string, unknown>): Pruefung {
  const e: WartelisteEingabe = { namen: feld(b.namen), email: feld(b.email).toLowerCase(), wer: feld(b.wer, true) };
  if (e.namen.length > GRENZEN.namen) return { ok: false, status: 413, fehler: `Der Name ist zu lang (höchstens ${GRENZEN.namen} Zeichen).` };
  if (e.email.length > GRENZEN.email) return { ok: false, status: 413, fehler: `Die E-Mail-Adresse ist zu lang (höchstens ${GRENZEN.email} Zeichen).` };
  if (e.wer.length > GRENZEN.wer) return { ok: false, status: 413, fehler: `„Wer seid ihr?“ ist zu lang (höchstens ${GRENZEN.wer} Zeichen).` };
  if (!e.namen) return { ok: false, status: 400, fehler: 'Bitte einen Namen angeben.' };
  if (!EMAIL_OK.test(e.email)) return { ok: false, status: 400, fehler: 'Bitte eine gültige E-Mail-Adresse angeben.' };
  if (b.kenntnisnahme !== true) return { ok: false, status: 400, fehler: 'Bitte den Datenschutzhinweis zur Kenntnis nehmen.' };
  return { ok: true, eingabe: e };
}

const sauber = (b: WartelisteBestand | null | undefined): WartelisteBestand => ({ eintraege: Array.isArray(b?.eintraege) ? b!.eintraege : [] });

/**
 * Eintrag einfügen — dieselbe Adresse aktualisiert den vorhandenen Eintrag (Namen, „Wer seid ihr?“, Kenntnisnahme, geändert), legt nie einen
 * zweiten an. Über `EINTRAEGE_MAX` wirft `WartelisteVoll` (nie still gekürzt).
 */
export class WartelisteVoll extends Error { constructor() { super('Die Warteliste ist voll.'); } }
export function eintragen(b: WartelisteBestand | null | undefined, e: WartelisteEingabe, jetzt: string, neueId: () => string): { bestand: WartelisteBestand; neu: boolean; id: string } {
  const cur = sauber(b);
  const kenntnisnahme = { am: jetzt, fassung: HINWEIS_FASSUNG };
  const i = cur.eintraege.findIndex(x => x.email === e.email);
  if (i >= 0) {
    const alt = cur.eintraege[i];
    const { wer: _w, ...ohneWer } = alt;
    void _w;
    const neu: WartelisteEintrag = { ...ohneWer, namen: e.namen, ...(e.wer ? { wer: e.wer } : {}), kenntnisnahme, geaendert: jetzt };
    const eintraege = cur.eintraege.slice(); eintraege[i] = neu;
    return { bestand: { eintraege }, neu: false, id: alt.id };
  }
  if (cur.eintraege.length >= EINTRAEGE_MAX) throw new WartelisteVoll();
  const id = neueId();
  const neu: WartelisteEintrag = { id, namen: e.namen, email: e.email, ...(e.wer ? { wer: e.wer } : {}), kenntnisnahme, angelegt: jetzt, geaendert: jetzt };
  return { bestand: { eintraege: [...cur.eintraege, neu] }, neu: true, id };
}

/** Einen Eintrag entfernen (Löschen durch den Inhaber bzw. Art. 17). */
export function entfernen(b: WartelisteBestand | null | undefined, id: string): { bestand: WartelisteBestand; entfernt: boolean } {
  const cur = sauber(b);
  const rest = cur.eintraege.filter(x => x.id !== id);
  return { bestand: { eintraege: rest }, entfernt: rest.length !== cur.eintraege.length };
}

/** Grenze der Löschfrist: Einträge, deren letzte Änderung vor diesem Zeitpunkt liegt, fallen weg. */
export function fristGrenze(jetzt: Date, monate = FRIST_MONATE): number {
  const d = new Date(jetzt.getTime());
  d.setUTCMonth(d.getUTCMonth() - monate);
  return d.getTime();
}
export function fristAufraeumen(b: WartelisteBestand | null | undefined, jetzt: Date): { bestand: WartelisteBestand; entfernt: number } {
  const cur = sauber(b);
  const grenze = fristGrenze(jetzt);
  const rest = cur.eintraege.filter(x => { const t = Date.parse(x.geaendert || x.angelegt); return !Number.isFinite(t) || t >= grenze; });
  return { bestand: { eintraege: rest }, entfernt: cur.eintraege.length - rest.length };
}

/** Neueste zuerst — für die Ansicht des Inhabers. */
export const neuesteZuerst = (l: readonly WartelisteEintrag[]): WartelisteEintrag[] => [...l].sort((a, b) => (b.geaendert || '').localeCompare(a.geaendert || ''));

/**
 * Der Datenschutzhinweis zur Warteliste (Art. 13) — Zeilen für die Seite. Der Verantwortliche kommt IMMER aus der Einrichtung
 * (`verantwortlicherLaden`), nie aus dem Code. Hinweis, keine Rechtsberatung.
 */
export function hinweisZeilen(verantwortlich: string, kontakt: string): string[] {
  return [
    `Verantwortlich: ${verantwortlich}.`,
    'Zweck: Wir speichern Namen, E-Mail-Adresse und — falls angegeben — eure Zeilen zu „Wer seid ihr?“, um euch persönlich zu antworten, sobald ein Platz frei wird. Kein Newsletter, keine Werbung, keine Weitergabe.',
    'Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (eure Anfrage, vorvertragliche Maßnahme).',
    `Löschung: spätestens ${FRIST_MONATE} Monate nach eurer letzten Angabe, früher auf Wunsch.`,
    `Auskunft, Berichtigung, Löschung, Widerspruch: ${kontakt}. Ihr habt außerdem das Recht, euch bei einer Datenschutz-Aufsichtsbehörde zu beschweren.`,
  ];
}
