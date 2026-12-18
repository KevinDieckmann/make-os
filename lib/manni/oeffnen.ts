// ─── Vision Control › „öffne …“ ohne Modell (13.12., MANNI_PLAN.md › 14 A6/T1) ──────────────────────────────────────────────────────
// Rein, client- und serversicher. „Öffne Kalender“, „zeig mir Pipeline und Liquidität“ — erkannt im CODE, nicht vom Modell: die Bühne geht
// sofort auf, ohne Wartezeit und ohne KI-Kosten. Vorsichtig: nur wenn JEDES genannte Ziel eindeutig einer Seite der Seitenliste entspricht, die
// zur Sicht passt (`buehnenZiel` — dieselben Schranken wie das Werkzeug `ansicht_zeigen`). Sonst `null`, und Manni beantwortet es wie bisher.

import { SEITEN_SUCHE } from '@/lib/make-one/seiten';
import { buehnenZiel, type BuehnenZiel } from './buehne';
import { BUEHNEN_ARTEN, BUEHNEN_DATENSATZ, type BuehnenArt } from './buehne-datensatz';

/** Höchstens so viele Fenster auf einmal (wie das Raster). */
export const OEFFNEN_MAX = 4;

const norm = (s: string): string => s.toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

const BEFEHL = /^(?:bitte\s+)?(?:oeffne|zeig(?:e)?(?:\s+mir)?|geh(?:e)?\s+(?:zu[rm]?|in|auf)|bring\s+mich\s+(?:zu[rm]?|in))\s+(?:mir\s+)?(.+?)(?:\s+bitte)?$/;
const ARTIKEL = /^(?:die|den|das|dem|der|meine[nm]?|unsere[nm]?)\s+/;

/** Die Abschnitte eines Seitentitels („Finanzen · Business · Liquidität“ → drei), normalisiert; der ganze Titel vorn. */
function namen(titel: string): string[] {
  const teile = titel.split('·').map(t => norm(t.split(/[(,]/)[0] ?? t)).filter(Boolean);
  return [norm(titel), ...teile];
}

/** Die Seite zu EINEM genannten Ziel — nur eindeutig, sonst null. */
function zielZu(name: string, sicht: 'privat' | 'business', nurBusiness: boolean | null): BuehnenZiel | null {
  const q = norm(name).replace(ARTIKEL, '');
  if (q.length < 3) return null;
  const moeglich = SEITEN_SUCHE.map(s => ({ s, z: buehnenZiel(s.id, '', { sicht, nurBusiness }) })).filter((x): x is { s: typeof x.s; z: BuehnenZiel } => !!x.z);
  const stufen: ((n: string[]) => boolean)[] = [
    n => n[0] === q,                                          // ganzer Titel
    n => n[1] === q && n.length === 2,                         // Hauptseite eines Bereichs („Kalender“, „Aufgaben“)
    n => n.slice(1).includes(q),                                // ein Abschnitt genau
    n => q.length >= 4 && n.slice(1).some(t => t.startsWith(q)), // Anfang eines Abschnitts
  ];
  for (const passt of stufen) {
    const treffer = moeglich.filter(x => passt(namen(x.s.titel)));
    const hrefs = new Set(treffer.map(t => t.z.href));
    if (hrefs.size === 1) return treffer[0].z;
    if (hrefs.size > 1) return null; // mehrdeutig → Manni fragt bzw. entscheidet
  }
  return null;
}

/** Die Seite zu EINEM genannten Namen (für den Server, der gemischte Befehle auflöst) — dieselbe Regel wie `oeffnenBefehl`: nur eindeutig. */
export const seitenZielZu = (name: string, sicht: 'privat' | 'business', nurBusiness: boolean | null = null): BuehnenZiel | null => zielZu(name, sicht, nurBusiness);

// ── „öffne <Art> <Name>“ (18.12., Bühne mit Kennung) ─────────────────────────────────────────────────────────────────────────────────────
// Die Oberfläche kann nur Seiten selbst auflösen. Nennt der Befehl einen DATENSATZ („öffne Kontakt Erika Beispiel“, „zeig mir den Deal Retainer“),
// zerlegt `oeffnenWunsch` ihn nur — gesucht und geprüft wird auf dem Server (lib/manni/buehne-datensatz-server.ts `oeffnenAufloesen`), mit
// denselben Prüfern wie `ansicht_zeigen`. Ein Teil ohne Art-Wort bleibt ein Seitenname.

/** Art-Wort (normalisiert) → Art, aus dem Katalog. */
const ART_WORT = new Map<string, BuehnenArt>(BUEHNEN_ARTEN.flatMap(a => BUEHNEN_DATENSATZ[a].worte.map(w => [norm(w), a] as [string, BuehnenArt])));
const FUELLWORT = /^(?:von|zu|zum|zur|mit|namens|fuer|ueber|nummer|nr)\s+/;

export interface OeffnenTeil { art?: BuehnenArt; name: string }

/**
 * Den Befehl zerlegen: je Ziel die Art (wenn ein Art-Wort davorsteht) und der Name. `null` = kein reiner Öffnen-Befehl. Der Name bleibt, wie er
 * getippt wurde (Groß-/Kleinschreibung, Umlaute, Kennungen) — verglichen wird erst beim Suchen.
 */
export function oeffnenWunsch(text: string): OeffnenTeil[] | null {
  const roh = text.replace(/[.!?]+\s*$/, '').replace(/\s+/g, ' ').trim();
  const m = /^(?:bitte\s+)?(?:öffne|oeffne|zeige?(?:\s+mir)?|gehe?\s+(?:zu[rm]?|in|auf)|bring\s+mich\s+(?:zu[rm]?|in))\s+(?:mir\s+)?(.+?)(?:\s+bitte)?$/i.exec(roh);
  if (!m) return null;
  const teile = m[1].split(/\s+(?:und|sowie|plus)\s+/i).map(t => t.trim()).filter(Boolean);
  if (!teile.length) return null;
  return teile.map(t => {
    const ohne = t.replace(/^(?:die|den|das|dem|der|meine[nm]?|unsere[nm]?)\s+/i, '');
    const leer = ohne.indexOf(' ');
    const art = leer > 0 ? ART_WORT.get(norm(ohne.slice(0, leer))) : undefined;
    if (!art) return { name: ohne };
    let name = ohne.slice(leer + 1).trim();
    const f = FUELLWORT.exec(norm(name));
    if (f) name = name.split(' ').slice(1).join(' ').trim();
    return name ? { art, name: name.replace(/^[„"'“]+|[“"'”]+$/g, '') } : { name: ohne };
  });
}

/**
 * „öffne X (und Y …)“ → die Seiten, oder `null`, wenn es kein reiner Öffnen-Befehl ist bzw. ein Ziel nicht eindeutig ist.
 * `nurBusiness` = Konto „nur Business“ (unbekannt → null, wie die Schnellsuche).
 */
export function oeffnenBefehl(text: string, sicht: 'privat' | 'business', nurBusiness: boolean | null = null): BuehnenZiel[] | null {
  const m = BEFEHL.exec(norm(text));
  if (!m) return null;
  const teile = m[1].split(/\s*(?:\bund\b|\bsowie\b|\bplus\b)\s*/).map(t => t.trim()).filter(Boolean);
  if (!teile.length || teile.length > OEFFNEN_MAX) return null;
  const ziele: BuehnenZiel[] = [];
  for (const t of teile) {
    const z = zielZu(t, sicht, nurBusiness);
    if (!z) return null;
    if (!ziele.some(x => x.href === z.href)) ziele.push(z);
  }
  return ziele;
}
