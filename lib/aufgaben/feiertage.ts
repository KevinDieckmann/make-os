// ─── MAKE OS — Gesetzliche Feiertage je Bundesland + Werktage (rein, 29.09.; Länder 23.12.) ───
// Kevin 29.09.: „Feiertage NRW für Werktage/Fristen.“ Seit 23.12. (Plattform-Regel: nichts fest einbauen) rechnet die Datei
// alle 16 Länder; welches gilt, ist eine Einstellung der Instanz: Umgebungsvariable `MAKE_OS_BUNDESLAND` (Kürzel BW · BY · BE ·
// BB · HB · HH · HE · MV · NI · NW · RP · SL · SN · ST · SH · TH, auch „NRW“). **Ohne Einstellung gilt NRW** — alles rechnet
// bit-gleich wie vorher. Im Browser gilt der beim Bauen gesetzte Wert (`NEXT_PUBLIC_MAKE_OS_BUNDESLAND`, next.config.mjs).
// Reine Kalenderrechnung ohne Netz und ohne Uhr der Maschine:
//   · Ostersonntag nach Gauß (gregorianisch, mit den Ausnahmen für den 26. und 25. April).
//   · Bundesweit: Neujahr, Karfreitag, Ostermontag, Tag der Arbeit, Christi Himmelfahrt, Pfingstmontag,
//     Tag der Deutschen Einheit, 1. und 2. Weihnachtstag (Heiligabend/Silvester sind keine gesetzlichen).
//   · Je Land (`LAND_TAGE`): Heilige Drei Könige, Frauentag, Ostersonntag/Pfingstsonntag (BB), Fronleichnam, Mariä Himmelfahrt,
//     Weltkindertag, Reformationstag, Allerheiligen, Buß- und Bettag — mit dem Jahr, ab dem sie gelten. Nur landesweite Feiertage
//     (keine, die nur in einzelnen Gemeinden gelten, z. B. Fronleichnam in Teilen von SN/TH, Mariä Himmelfahrt in Teilen von BY).
//   · Werktag = Montag bis Freitag und kein gesetzlicher Feiertag im Land.
// Das Kürzel „NRW“ als Argument (und gespeichert in `Wiederholung.feiertage`) heißt aus alter Zeit „Feiertage beachten“ — es meint
// das Land der Instanz (`LAND_DER_INSTANZ`). Ein ausdrückliches Kürzel (z. B. 'BB') rechnet genau dieses Land.
// Tage als „YYYY-MM-DD“, gerechnet über UTC-Mittag (wie lib/aufgaben/wiederholung.ts). Tests: tests/feiertage-laender.test.ts.

export const BUNDESLAENDER = ['BW', 'BY', 'BE', 'BB', 'HB', 'HH', 'HE', 'MV', 'NI', 'NW', 'RP', 'SL', 'SN', 'ST', 'SH', 'TH'] as const;
export type Bundesland = typeof BUNDESLAENDER[number];
/** Ein Land — oder 'NRW' = das Land der Instanz (alter Name, gespeichert in Wiederholungen). */
export type FeiertagLand = Bundesland | 'NRW';
export interface Feiertag { tag: string; name: string }

export const BUNDESLAND_NAME: Readonly<Record<Bundesland, string>> = {
  BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg', HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz', SL: 'Saarland',
  SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen',
};
/** Vorgabe ohne Einstellung — NRW, damit bestehende Instanzen bit-gleich rechnen. */
export const BUNDESLAND_VORGABE: Bundesland = 'NW';

/** Kürzel aus einem Text („bb“, „NRW“, „Brandenburg“) — oder null. */
export function bundeslandAus(wert: unknown): Bundesland | null {
  const t = String(wert ?? '').trim();
  if (!t) return null;
  const gross = t.toUpperCase();
  if (gross === 'NRW') return 'NW';
  if ((BUNDESLAENDER as readonly string[]).includes(gross)) return gross as Bundesland;
  const name = (Object.keys(BUNDESLAND_NAME) as Bundesland[]).find(k => BUNDESLAND_NAME[k].toLowerCase() === t.toLowerCase());
  return name ?? null;
}

/** Das Land der Instanz: `MAKE_OS_BUNDESLAND` (Server), sonst der beim Bauen gesetzte Wert (Browser), sonst NRW. */
export function landDerInstanz(): Bundesland {
  const server = typeof process !== 'undefined' ? process.env?.MAKE_OS_BUNDESLAND : undefined;
  // Wörtlich `process.env.NEXT_PUBLIC_MAKE_OS_BUNDESLAND`: nur so setzt Next (next.config.mjs › env) den Wert beim Bauen in den Browser-Code ein.
  let gebaut: string | undefined;
  try { gebaut = process.env.NEXT_PUBLIC_MAKE_OS_BUNDESLAND; } catch { gebaut = undefined; }
  return bundeslandAus(server) ?? bundeslandAus(gebaut) ?? BUNDESLAND_VORGABE;
}

/** 'NRW' (= „Feiertage beachten“) → Land der Instanz, sonst das Kürzel selbst. */
export const landAufloesen = (land: FeiertagLand): Bundesland => (land === 'NRW' ? landDerInstanz() : land);

/** Kurzer Name für Texte: „NRW“ für Nordrhein-Westfalen (wie bisher), sonst der Landesname. */
export const landKurzname = (land: FeiertagLand = 'NRW'): string => { const l = landAufloesen(land); return l === 'NW' ? 'NRW' : BUNDESLAND_NAME[l]; };

const zwei = (n: number) => String(n).padStart(2, '0');
const tagAus = (j: number, m: number, t: number) => `${String(j).padStart(4, '0')}-${zwei(m)}-${zwei(t)}`;
const plus = (tag: string, n: number): string => { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Ostersonntag eines Jahres (Gaußsche Osterformel, gregorianisch). */
export function ostersonntag(jahr: number): string {
  const a = jahr % 19;
  const k = Math.floor(jahr / 100);
  const m = 15 + Math.floor((3 * k + 3) / 4) - Math.floor((8 * k + 13) / 25);
  const s = 2 - Math.floor((3 * k + 3) / 4);
  const d = (19 * a + m) % 30;
  const r = Math.floor((d + Math.floor(a / 11)) / 29);
  const og = 21 + d - r;
  const sz = 7 - ((jahr + Math.floor(jahr / 4) + s) % 7);
  const oe = 7 - ((og - sz) % 7);
  const os = og + oe; // Tag im März (32 = 1. April)
  return os <= 31 ? tagAus(jahr, 3, os) : tagAus(jahr, 4, os - 31);
}

/** Buß- und Bettag: der Mittwoch vor dem 23. November (zwischen 16. und 22.11.). */
function bussUndBettag(jahr: number): string {
  let d = tagAus(jahr, 11, 22);
  while (new Date(`${d}T12:00:00Z`).getUTCDay() !== 3) d = plus(d, -1);
  return d;
}

interface LandTag { name: string; laender: readonly Bundesland[]; tag: (jahr: number, ostern: string) => string; ab?: number; nur?: readonly number[] }

/** Landesfeiertage als Daten — neue Regel = eine Zeile (mit Test). `ab` = gilt ab diesem Jahr, `nur` = nur in diesen Jahren. */
const LAND_TAGE: readonly LandTag[] = [
  { name: 'Heilige Drei Könige', laender: ['BW', 'BY', 'ST'], tag: j => tagAus(j, 1, 6) },
  { name: 'Internationaler Frauentag', laender: ['BE'], tag: j => tagAus(j, 3, 8), ab: 2019 },
  { name: 'Internationaler Frauentag', laender: ['MV'], tag: j => tagAus(j, 3, 8), ab: 2023 },
  { name: 'Ostersonntag', laender: ['BB'], tag: (_j, o) => o },
  { name: 'Tag der Befreiung', laender: ['BE'], tag: j => tagAus(j, 5, 8), nur: [2020, 2025] },
  { name: 'Pfingstsonntag', laender: ['BB'], tag: (_j, o) => plus(o, 49) },
  { name: 'Fronleichnam', laender: ['BW', 'BY', 'HE', 'NW', 'RP', 'SL'], tag: (_j, o) => plus(o, 60) },
  { name: 'Mariä Himmelfahrt', laender: ['SL'], tag: j => tagAus(j, 8, 15) },
  { name: 'Weltkindertag', laender: ['TH'], tag: j => tagAus(j, 9, 20), ab: 2019 },
  { name: 'Reformationstag', laender: ['BB', 'MV', 'SN', 'ST', 'TH'], tag: j => tagAus(j, 10, 31) },
  { name: 'Reformationstag', laender: ['HB', 'HH', 'NI', 'SH'], tag: j => tagAus(j, 10, 31), ab: 2018 },
  // 2017 (500 Jahre Reformation) einmalig bundesweit.
  { name: 'Reformationstag', laender: ['BW', 'BY', 'BE', 'HB', 'HH', 'HE', 'NI', 'NW', 'RP', 'SL', 'SH'], tag: j => tagAus(j, 10, 31), nur: [2017] },
  { name: 'Allerheiligen', laender: ['BW', 'BY', 'NW', 'RP', 'SL'], tag: j => tagAus(j, 11, 1) },
  { name: 'Buß- und Bettag', laender: ['SN'], tag: j => bussUndBettag(j) },
];

const zwischenspeicher = new Map<string, Feiertag[]>();

/** Die gesetzlichen Feiertage eines Landes in einem Jahr, nach Datum. */
export function feiertageFuer(jahr: number, land: FeiertagLand = 'NRW'): Feiertag[] {
  const l = landAufloesen(land);
  const schluessel = `${l}:${jahr}`;
  const da = zwischenspeicher.get(schluessel);
  if (da) return da;
  const o = ostersonntag(jahr);
  const liste: Feiertag[] = [
    { tag: tagAus(jahr, 1, 1), name: 'Neujahr' },
    { tag: plus(o, -2), name: 'Karfreitag' },
    { tag: plus(o, 1), name: 'Ostermontag' },
    { tag: tagAus(jahr, 5, 1), name: 'Tag der Arbeit' },
    { tag: plus(o, 39), name: 'Christi Himmelfahrt' },
    { tag: plus(o, 50), name: 'Pfingstmontag' },
    { tag: tagAus(jahr, 10, 3), name: 'Tag der Deutschen Einheit' },
    { tag: tagAus(jahr, 12, 25), name: '1. Weihnachtstag' },
    { tag: tagAus(jahr, 12, 26), name: '2. Weihnachtstag' },
  ];
  for (const r of LAND_TAGE) {
    if (!r.laender.includes(l)) continue;
    if (r.ab !== undefined && jahr < r.ab) continue;
    if (r.nur && !r.nur.includes(jahr)) continue;
    const tag = r.tag(jahr, o);
    if (!liste.some(f => f.tag === tag)) liste.push({ tag, name: r.name });
  }
  liste.sort((a, b) => a.tag.localeCompare(b.tag));
  zwischenspeicher.set(schluessel, liste);
  return liste;
}

/** Die Feiertage im Land der Instanz (alter Name, Vorgabe NRW). */
export const feiertageNRW = (jahr: number): Feiertag[] => feiertageFuer(jahr, 'NRW');

/** Name des Feiertags an diesem Tag (Land der Instanz bzw. das genannte Land) — oder undefined. */
export function feiertag(tag: string, land: FeiertagLand = 'NRW'): string | undefined {
  const j = Number(tag.slice(0, 4));
  if (!Number.isInteger(j) || j < 1583) return undefined;
  return feiertageFuer(j, land).find(f => f.tag === tag)?.name;
}

export const istFeiertag = (tag: string, land: FeiertagLand = 'NRW'): boolean => feiertag(tag, land) !== undefined;

const wochentag = (tag: string): number => new Date(`${tag}T12:00:00Z`).getUTCDay();
/** Wochenende (Samstag/Sonntag)? */
export const istWochenende = (tag: string): boolean => { const w = wochentag(tag); return w === 0 || w === 6; };

/** Werktag: Montag bis Freitag und (mit Land) kein gesetzlicher Feiertag. */
export function istWerktag(tag: string, land: FeiertagLand | null = 'NRW'): boolean {
  if (istWochenende(tag)) return false;
  return !land || !istFeiertag(tag, land);
}

/** Der Tag selbst, wenn er ein Werktag ist — sonst der nächste Werktag danach. */
export function werktagAbOder(tag: string, land: FeiertagLand | null = 'NRW'): string {
  let d = tag;
  for (let i = 0; i < 30 && !istWerktag(d, land); i++) d = plus(d, 1);
  return d;
}

/** `n` Werktage weiter (n < 0: zurück); 0 = der Tag selbst (auch wenn er keiner ist). */
export function werktagePlus(tag: string, n: number, land: FeiertagLand | null = 'NRW'): string {
  let d = tag;
  const r = n < 0 ? -1 : 1;
  for (let i = 0; i < Math.abs(n); i++) { do { d = plus(d, r); } while (!istWerktag(d, land)); }
  return d;
}
