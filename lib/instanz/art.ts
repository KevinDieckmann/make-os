// ─── MAKE OS — Instanz-Art (27.11., Private App Etappe 1; Plan PRIVAT_APP_PLAN.md) ──────────────────────────────────────────────
// Kevin 27.11.: „den privaten Bereich von dem kompletten Business-Bereich trennen … eine eigene App für den privaten Bereich.“
// EIN Code, mehrere Instanzen. Die Art einer Instanz steht an genau DIESER Stelle und wird überall hierüber gelesen:
//   voll      (ohne Variable) — alles wie bisher: Privat UND Business, Schalter Alles · Privat · Business. Bit-gleich zum Stand vor dem 27.11.
//   business  nur Business — nie Familie, Gesundheit, private Finanzen; kein Schalter.
//   privat    nur Privat (mit dem kleinen Bereich „Unternehmen“ der Selbstständigkeit) — nie CRM, Markttraktion, Heads, Inbox; kein Schalter.
// Gesetzt über `NEXT_PUBLIC_MAKE_OS_INSTANZ` (Oberfläche UND Server, Next setzt den Wert beim Bauen ein) und auf dem Server zusätzlich
// `MAKE_OS_INSTANZ` (zur Laufzeit). Beide MÜSSEN übereinstimmen — sonst warnt der Start-Riegel (lib/zugang/start-riegel.ts). Auf dem Server
// gilt `MAKE_OS_INSTANZ` zuerst: er entscheidet, welche Routen antworten (Trennung serverseitig, nie nur versteckt).
// Rein, ohne Abhängigkeiten, Server UND Browser (auch Middleware/Edge). Gelesen wird bei jedem Aufruf (Tests setzen die Umgebung um).

export type InstanzArt = 'voll' | 'business' | 'privat';
export const INSTANZ_ARTEN: readonly InstanzArt[] = ['voll', 'business', 'privat'];
/** Die zwei Bereiche, die eine Instanz zeigen kann (gleiche Namen wie `Bereich` in lib/einheiten.ts). */
export type InstanzBereich = 'privat' | 'business';

export const istInstanzArt = (v: unknown): v is InstanzArt => INSTANZ_ARTEN.includes(v as InstanzArt);

/** Rohwert → Art; leer → `voll`; Unbekanntes → null (der Start-Riegel meldet es, wirksam ist dann `voll`). */
export function artAus(roh: string | null | undefined): InstanzArt | null {
  const w = String(roh ?? '').trim().toLowerCase();
  if (!w) return 'voll';
  return istInstanzArt(w) ? w : null;
}

/** Läuft der Code gerade auf dem Server (Node oder Edge)? */
const amServer = (): boolean => typeof window === 'undefined';

/**
 * Die Art dieser Instanz. Server: `MAKE_OS_INSTANZ`, sonst `NEXT_PUBLIC_MAKE_OS_INSTANZ`; Browser: `NEXT_PUBLIC_MAKE_OS_INSTANZ`.
 * Ohne Variable (und bei einem ungültigen Wert) `voll` = heutiges Verhalten.
 */
export function instanzArt(): InstanzArt {
  // Wörtlich `process.env.NEXT_PUBLIC_…`, damit Next den Wert im Browser-Bündel einsetzt.
  const oeffentlich = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MAKE_OS_INSTANZ : undefined;
  const server = amServer() && typeof process !== 'undefined' ? process.env.MAKE_OS_INSTANZ : undefined;
  // Browser ohne eingebauten Wert (27.11., Etappe 3 — EIN Bild für Business UND private Instanz): die Art steht dann am <html> als
  // `data-make-instanz`, gesetzt vom Server aus `MAKE_OS_INSTANZ` (app/layout.tsx). Ein beim Bauen gesetzter Wert gewinnt (bit-gleich).
  const imDokument = !amServer() && !(oeffentlich && oeffentlich.trim()) && typeof document !== 'undefined'
    ? document.documentElement?.getAttribute(INSTANZ_ATTRIBUT) ?? undefined : undefined;
  const roh = server && server.trim() ? server : imDokument ?? oeffentlich;
  return artAus(roh) ?? 'voll';
}

/** Attribut am <html>, mit dem der Server die Art an den Browser gibt (nur wenn die Art nicht `voll` ist). */
export const INSTANZ_ATTRIBUT = 'data-make-instanz';

/** Zeigt diese Instanz den Privat-Bereich (Familie, Gesundheit, Haushalt …)? */
export const zeigtPrivat = (art: InstanzArt = instanzArt()): boolean => art !== 'business';
/** Zeigt diese Instanz den Business-Bereich (Markttraktion, Mandate, Gesellschaften …)? */
export const zeigtBusiness = (art: InstanzArt = instanzArt()): boolean => art !== 'privat';
/** Gehört ein Bereich zu dieser Instanz? */
export function bereichErlaubt(bereich: InstanzBereich, art: InstanzArt = instanzArt()): boolean {
  return bereich === 'privat' ? zeigtPrivat(art) : zeigtBusiness(art);
}
/** Eine Instanz mit nur EINEM Bereich (kein Schalter Alles · Privat · Business)? */
export const einBereich = (art: InstanzArt = instanzArt()): InstanzBereich | null => (art === 'privat' ? 'privat' : art === 'business' ? 'business' : null);

/**
 * Stimmen die beiden Variablen überein? Ein Satz für Start-Riegel und HOI — ohne Werte außer den Art-Namen; null = alles in Ordnung.
 * Ein ungültiger Wert zählt auch als Mangel.
 */
export function instanzArtAbweichung(env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}): string | null {
  const o = artAus(env.NEXT_PUBLIC_MAKE_OS_INSTANZ);
  const s = artAus(env.MAKE_OS_INSTANZ);
  if (o === null) return 'NEXT_PUBLIC_MAKE_OS_INSTANZ hat einen unbekannten Wert (erlaubt: voll, business, privat)';
  if (s === null) return 'MAKE_OS_INSTANZ hat einen unbekannten Wert (erlaubt: voll, business, privat)';
  if (o !== s) return `Instanz-Art weicht ab: MAKE_OS_INSTANZ = ${s}, NEXT_PUBLIC_MAKE_OS_INSTANZ = ${o} — beide gleich setzen (Server entscheidet nach MAKE_OS_INSTANZ)`;
  return null;
}
