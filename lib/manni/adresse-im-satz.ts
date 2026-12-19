// ─── Manni › E-Mail-Adressen, die WÖRTLICH im Satz der Person stehen (19.12., Assists) — rein ─────────────────────────────────────────────
// Für die Termin-Einladung an eine frei genannte Adresse (lib/manni/termin-werkzeug.ts): ein Modell darf nie eine Adresse erfinden oder aus
// gelesenem Text übernehmen. Darum liest der SERVER die Adressen aus der Nachricht, die die Person in DIESEM Zug selbst geschrieben hat
// (`/api/kimmi` → `WerkzeugKontext.zoe.adressen`), und das Werkzeug nimmt eine Adresse nur an, wenn sie genau so darin steht.
// Rein, ohne Abhängigkeiten. Wächter: tests/manni-assists-1912.test.ts.

/** Höchstens so viele Adressen liest der Server aus einem Satz. */
export const ADRESSEN_IM_SATZ_MAX = 8;

const FORM = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9_%+-])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const FINDEN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,24}/g;

/** Gültige Form einer Adresse (klein geschrieben, höchstens 254 Zeichen, keine doppelten Punkte) — nur ASCII; alles andere trägt die Person im Kalender ein. */
export function adresseGueltig(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 254 && !v.includes('..') && FORM.test(v);
}

/** Die Adressen eines Textes, klein geschrieben, ohne Doppelte, höchstens `ADRESSEN_IM_SATZ_MAX` — nur gültige Formen. */
export function adressenImSatz(text: unknown): string[] {
  if (typeof text !== 'string' || !text) return [];
  const aus: string[] = [];
  for (const m of text.match(FINDEN) ?? []) {
    const a = m.replace(/[.]+$/, '').toLowerCase();
    if (adresseGueltig(a) && !aus.includes(a)) aus.push(a);
    if (aus.length >= ADRESSEN_IM_SATZ_MAX) break;
  }
  return aus;
}

/** Steht diese Adresse wörtlich (ohne Groß/Klein) unter den Adressen des Satzes? Ohne Liste (kein Gespräch, Hintergrund-Lauf) nie. */
export function adresseStehtImSatz(adresse: string, imSatz: readonly string[] | null | undefined): boolean {
  return Array.isArray(imSatz) && adresseGueltig(adresse) && imSatz.includes(adresse);
}
