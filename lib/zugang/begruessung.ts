// ─── Persönlicher Begrüßungs-Link (03.12., Kevin: „schick ihr einen personalisierten Link … es soll sich ja nicht einfach einer anmelden können“) ──
// Ein Inhaber erzeugt für ein BESTEHENDES Konto seines Haushalts einen Link `/anmelden/h1-<32 hex>`. Wer ihn öffnet, sieht „Hallo <Vorname>“
// und gibt NUR sein Passwort ein (ggf. den zweiten Faktor) — die Adresse kommt vom Server aus dem Link. Der Link ist KEIN Zugang ohne Passwort,
// legt kein Konto an, gilt nur für dieses eine Konto und höchstens `HALLO_TAGE`. Gespeichert wird nur der Fingerabdruck (SHA-256) des Tokens.
// Rein (client- und serversicher): Form, Fristen, Suche.

export const HALLO_TOKEN = /^h1-[0-9a-f]{32}$/;
export const HALLO_TAGE = 14;
/** Höchstens so viele offene Links je Instanz — ein neuer Link für dieselbe Person ersetzt den alten. */
export const HALLO_MAX = 50;

export interface Begruessung { id: string; fp: string; speicher: string; von: string; am: string; bis: string; benutztAm?: string }
export interface BegruessungenDatei { links: Begruessung[] }

export const istHalloToken = (t: unknown): t is string => typeof t === 'string' && HALLO_TOKEN.test(t);

/** Gültige (nicht abgelaufene) Links — abgelaufene fallen beim nächsten Schreiben weg. */
export function begruessungenOffen(d: BegruessungenDatei | null, jetzt: number): Begruessung[] {
  return (d?.links ?? []).filter(l => Date.parse(l.bis) > jetzt);
}

export function begruessungFinden(d: BegruessungenDatei | null, fp: string, jetzt: number): Begruessung | null {
  return begruessungenOffen(d, jetzt).find(l => l.fp === fp) ?? null;
}
