// ─── MAKE OS — Welt: Städte zum Hineinsehen (19.12.2026, Vision Control › Stadt-Blick) — rein, Browser UND Server ──────────────────────
// Eine Stadt mit ihren Orten (Plätze, Bauwerke, Parks) als DATEN aus lib/welt/staedte.json: Lage, Ausschnitt des Luftbilds und kurze,
// öffentlich bekannte Fakten. Hier stehen NIE Personen, Firmen oder Wohnadressen — nur Geografie (Wächter tests/welt-stadt.test.ts).
// Welche Stadt eine Instanz zeigt, entscheidet allein, ob ihre Luftbilder geladen sind (scripts/welt-bilder-laden.mjs) — nichts ist fest
// „unsere“ Stadt. Die Bilder liefert GET /api/welt/stadt (lib/welt/stadt-bilder.ts).

import daten from './staedte.json';

export interface StadtOrt {
  id: string; name: string; lat: number; lon: number;
  /** Ausschnitt des Luftbilds in Metern (Breite × Höhe) um den Mittelpunkt. */
  breiteM: number; hoeheM: number;
  fakten: string[];
}
export interface StadtKarte { lat: number; lon: number; breiteM: number; hoeheM: number; px: [number, number] }
export interface Stadt { id: string; name: string; lat: number; lon: number; karte: StadtKarte; fakten: string[]; orte: StadtOrt[]; nachweise: string[] }

type RohDienst = { lizenz: string; nachweis: string };
type RohOrt = StadtOrt & { dienst?: string; px?: [number, number] };
type RohStadt = { id: string; name: string; lat: number; lon: number; karte: StadtKarte & { dienst: string }; fakten: string[]; orte: RohOrt[] };
const roh = daten as unknown as { dienste: Record<string, RohDienst>; staedte: RohStadt[] };

export const STAEDTE: readonly Stadt[] = roh.staedte.map(s => {
  const dienste = new Set([s.karte.dienst, ...s.orte.map(o => o.dienst ?? s.karte.dienst)]);
  return {
    id: s.id, name: s.name, lat: s.lat, lon: s.lon, fakten: s.fakten,
    karte: { lat: s.karte.lat, lon: s.karte.lon, breiteM: s.karte.breiteM, hoeheM: s.karte.hoeheM, px: s.karte.px },
    orte: s.orte.map(o => ({ id: o.id, name: o.name, lat: o.lat, lon: o.lon, breiteM: o.breiteM, hoeheM: o.hoeheM, fakten: o.fakten })),
    nachweise: [...dienste].map(d => `${roh.dienste[d].nachweis} · ${roh.dienste[d].lizenz}`),
  };
});

/** Kennungen: Kleinbuchstaben, Ziffern, Bindestrich — dasselbe Muster prüft die Bild-Route, bevor sie einen Pfad baut. */
export const KENNUNG = /^[a-z0-9-]{1,40}$/;
export const BILD_STUFEN = ['2k', '8k'] as const;
export type BildStufe = typeof BILD_STUFEN[number];
/** Das Übersichtsbild der ganzen Stadt heißt wie ein Ort „karte“. */
export const KARTE = 'karte';

export const stadtVon = (id: string): Stadt | null => STAEDTE.find(s => s.id === id) ?? null;
export const ortVon = (s: Stadt, id: string): StadtOrt | null => s.orte.find(o => o.id === id) ?? null;
/** Gibt es dieses Bild laut Verzeichnis? (Die Bild-Route nimmt nur, was hier `true` ist.) */
export const bildBekannt = (stadt: string, ort: string, stufe: string): boolean => {
  const s = stadtVon(stadt);
  return !!s && (BILD_STUFEN as readonly string[]).includes(stufe) && (ort === KARTE || !!ortVon(s, ort));
};

/** Adresse eines Bildes — nur über diese Funktion, nie zusammengesetzt im Baustein. */
export const bildAdresse = (stadt: string, ort: string, stufe: BildStufe): string =>
  `/api/welt/stadt?stadt=${encodeURIComponent(stadt)}&bild=${encodeURIComponent(ort)}&stufe=${stufe}`;

// ── Lage im Bild ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const R = 6378137;
const merc = (lat: number, lon: number): [number, number] => [R * lon * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];

/**
 * Wo ein Punkt (lat/lon) im Luftbild eines Ausschnitts liegt — 0…1 von links oben. Die Bilder sind in Web-Mercator geschnitten
 * (EPSG:3857, Maßstab am Mittelpunkt), genau wie das Ladeskript sie anfordert.
 */
export function imBild(a: { lat: number; lon: number; breiteM: number; hoeheM: number }, lat: number, lon: number): { x: number; y: number } {
  const k = 1 / Math.cos(a.lat * Math.PI / 180);
  const [mx, my] = merc(a.lat, a.lon), [px, py] = merc(lat, lon);
  return { x: 0.5 + (px - mx) / (a.breiteM * k), y: 0.5 - (py - my) / (a.hoeheM * k) };
}
/** Umkehrung: Stelle im Bild (0…1) → lat/lon. */
export function ausBild(a: { lat: number; lon: number; breiteM: number; hoeheM: number }, x: number, y: number): { lat: number; lon: number } {
  const k = 1 / Math.cos(a.lat * Math.PI / 180);
  const [mx, my] = merc(a.lat, a.lon);
  const px = mx + (x - 0.5) * a.breiteM * k, py = my - (y - 0.5) * a.hoeheM * k;
  return { lat: (2 * Math.atan(Math.exp(py / R)) - Math.PI / 2) * 180 / Math.PI, lon: px / R * 180 / Math.PI };
}

// ── Fakt des Tages ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Tag (JJJJ-MM-TT) → stabile Zahl, damit jeder Tag einen anderen Ort zeigt und derselbe Tag immer denselben. */
function tagZahl(tag: string): number {
  let h = 2166136261;
  for (const c of tag) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
/** Ein Ort mit einem Fakt für diesen Tag — reihum über alle Orte, die Fakten tragen. */
export function faktDesTages(s: Stadt, tag: string): { ort: StadtOrt; fakt: string } | null {
  const paare = s.orte.flatMap(o => o.fakten.map(f => ({ ort: o, fakt: f })));
  if (!paare.length) return null;
  return paare[tagZahl(tag) % paare.length];
}

/** Ein Ort, der im Text genannt wird (Überschrift einer Meldung) — längster Name zuerst, am Wortanfang. Sonst null. */
export function ortImText(s: Stadt, text: string): StadtOrt | null {
  const t = ` ${text.toLowerCase()} `;
  const namen = s.orte.flatMap(o => o.name.toLowerCase().split(/\s*[·&]\s*/).filter(n => n.length >= 4).map(n => ({ o, n })));
  namen.sort((a, b) => b.n.length - a.n.length);
  for (const { o, n } of namen) { const i = t.indexOf(n); if (i > 0 && !/[\p{L}]/u.test(t[i - 1])) return o; }
  return null;
}
