// ─── MAKE OS — Welt: ein kleines, neutrales Verzeichnis der Erde (18.12.2026 · Vision Control F3a) ─────────────────
// (19.12.: aus components/os/welt nach lib/welt verschoben — die Briefing-Rechnung in lib braucht die Orte, lib importiert nie aus components.)
// Große Städte aller Kontinente und die Mittelpunkte der Gegenden — reine Geografie als Daten, damit Ansichten Orte und Blickpunkte
// beim Namen nennen können, ohne Koordinaten zu streuen. Hier stehen NIE Personen, Firmen oder Adressen (Wächter
// tests/welt-komponente.test.ts); was eine Instanz auf der Erde zeigt, kommt zur Laufzeit aus ihren Beständen.

import type { Koordinate } from './geo';

export type Kontinent = 'europa' | 'nordamerika' | 'suedamerika' | 'afrika' | 'asien' | 'ozeanien';
export interface WeltOrt { id: string; name: string; lat: number; lon: number; kontinent: Kontinent }

const o = (id: string, name: string, lat: number, lon: number, kontinent: Kontinent): WeltOrt => ({ id, name, lat, lon, kontinent });

export const WELT_ORTE: readonly WeltOrt[] = [
  // Europa
  o('berlin', 'Berlin', 52.52, 13.4, 'europa'), o('frankfurt', 'Frankfurt', 50.11, 8.68, 'europa'), o('muenchen', 'München', 48.14, 11.58, 'europa'),
  o('hamburg', 'Hamburg', 53.55, 9.99, 'europa'), o('wien', 'Wien', 48.21, 16.37, 'europa'), o('zuerich', 'Zürich', 47.37, 8.54, 'europa'),
  o('london', 'London', 51.51, -0.13, 'europa'), o('paris', 'Paris', 48.86, 2.35, 'europa'), o('madrid', 'Madrid', 40.42, -3.7, 'europa'),
  o('rom', 'Rom', 41.9, 12.5, 'europa'), o('amsterdam', 'Amsterdam', 52.37, 4.9, 'europa'), o('bruessel', 'Brüssel', 50.85, 4.35, 'europa'),
  o('stockholm', 'Stockholm', 59.33, 18.07, 'europa'), o('kopenhagen', 'Kopenhagen', 55.68, 12.57, 'europa'), o('warschau', 'Warschau', 52.23, 21.01, 'europa'),
  o('prag', 'Prag', 50.08, 14.44, 'europa'), o('dublin', 'Dublin', 53.35, -6.26, 'europa'), o('lissabon', 'Lissabon', 38.72, -9.14, 'europa'),
  o('athen', 'Athen', 37.98, 23.73, 'europa'), o('kiew', 'Kiew', 50.45, 30.52, 'europa'), o('istanbul', 'Istanbul', 41.01, 28.98, 'europa'),
  o('moskau', 'Moskau', 55.76, 37.62, 'europa'),
  // Nordamerika
  o('new-york', 'New York', 40.71, -74.01, 'nordamerika'), o('washington', 'Washington', 38.91, -77.04, 'nordamerika'), o('boston', 'Boston', 42.36, -71.06, 'nordamerika'),
  o('chicago', 'Chicago', 41.88, -87.63, 'nordamerika'), o('san-francisco', 'San Francisco', 37.77, -122.42, 'nordamerika'), o('los-angeles', 'Los Angeles', 34.05, -118.24, 'nordamerika'),
  o('seattle', 'Seattle', 47.61, -122.33, 'nordamerika'), o('austin', 'Austin', 30.27, -97.74, 'nordamerika'), o('miami', 'Miami', 25.76, -80.19, 'nordamerika'),
  o('toronto', 'Toronto', 43.65, -79.38, 'nordamerika'), o('vancouver', 'Vancouver', 49.28, -123.12, 'nordamerika'), o('mexiko-stadt', 'Mexiko-Stadt', 19.43, -99.13, 'nordamerika'),
  // Südamerika
  o('sao-paulo', 'São Paulo', -23.55, -46.63, 'suedamerika'), o('rio', 'Rio de Janeiro', -22.91, -43.17, 'suedamerika'), o('buenos-aires', 'Buenos Aires', -34.6, -58.38, 'suedamerika'),
  o('santiago', 'Santiago de Chile', -33.45, -70.67, 'suedamerika'), o('lima', 'Lima', -12.05, -77.04, 'suedamerika'), o('bogota', 'Bogotá', 4.71, -74.07, 'suedamerika'),
  // Afrika
  o('kairo', 'Kairo', 30.04, 31.24, 'afrika'), o('casablanca', 'Casablanca', 33.57, -7.59, 'afrika'), o('lagos', 'Lagos', 6.52, 3.38, 'afrika'),
  o('addis-abeba', 'Addis Abeba', 9.03, 38.74, 'afrika'), o('nairobi', 'Nairobi', -1.29, 36.82, 'afrika'), o('johannesburg', 'Johannesburg', -26.2, 28.05, 'afrika'),
  o('kapstadt', 'Kapstadt', -33.92, 18.42, 'afrika'),
  // Asien
  o('tel-aviv', 'Tel Aviv', 32.09, 34.78, 'asien'), o('riad', 'Riad', 24.71, 46.68, 'asien'), o('dubai', 'Dubai', 25.2, 55.27, 'asien'),
  o('mumbai', 'Mumbai', 19.08, 72.88, 'asien'), o('delhi', 'Delhi', 28.61, 77.21, 'asien'), o('bengaluru', 'Bengaluru', 12.97, 77.59, 'asien'),
  o('bangkok', 'Bangkok', 13.76, 100.5, 'asien'), o('singapur', 'Singapur', 1.35, 103.82, 'asien'), o('jakarta', 'Jakarta', -6.21, 106.85, 'asien'),
  o('manila', 'Manila', 14.6, 120.98, 'asien'), o('hongkong', 'Hongkong', 22.32, 114.17, 'asien'), o('shenzhen', 'Shenzhen', 22.54, 114.06, 'asien'),
  o('shanghai', 'Shanghai', 31.23, 121.47, 'asien'), o('peking', 'Peking', 39.9, 116.41, 'asien'), o('taipeh', 'Taipeh', 25.03, 121.57, 'asien'),
  o('seoul', 'Seoul', 37.57, 126.98, 'asien'), o('tokio', 'Tokio', 35.68, 139.69, 'asien'),
  // Ozeanien
  o('sydney', 'Sydney', -33.87, 151.21, 'ozeanien'), o('melbourne', 'Melbourne', -37.81, 144.96, 'ozeanien'), o('auckland', 'Auckland', -36.85, 174.76, 'ozeanien'),
];

const NACH_ID = new Map(WELT_ORTE.map(x => [x.id, x]));
export const weltOrt = (id: string): WeltOrt | undefined => NACH_ID.get(id);
/** Koordinate eines Orts aus dem Verzeichnis ([Breite, Länge]) — wirft bei unbekannter Kennung (Tippfehler fallen sofort auf). */
export function ortKoordinate(id: string): Koordinate {
  const x = NACH_ID.get(id);
  if (!x) throw new Error(`Welt: unbekannter Ort „${id}“`);
  return [x.lat, x.lon];
}

/** Gegenden als Blickpunkt: Mittelpunkt und halber Winkel (Grad), der ins Bild passen soll — für `blickAuf` (geo.ts). */
export interface WeltGegend { id: string; name: string; lat: number; lon: number; weite: number }
export const WELT_GEGENDEN: readonly WeltGegend[] = [
  { id: 'welt', name: 'Welt', lat: 24, lon: 12, weite: 90 },
  { id: 'europa', name: 'Europa', lat: 50, lon: 12, weite: 27 },
  { id: 'dach', name: 'Deutschland, Österreich, Schweiz', lat: 49.6, lon: 11, weite: 9 },
  { id: 'nordamerika', name: 'Nordamerika', lat: 42, lon: -98, weite: 36 },
  { id: 'suedamerika', name: 'Südamerika', lat: -17, lon: -60, weite: 36 },
  { id: 'afrika', name: 'Afrika', lat: 3, lon: 19, weite: 40 },
  { id: 'nahost', name: 'Naher Osten', lat: 28, lon: 44, weite: 20 },
  { id: 'asien', name: 'Asien', lat: 30, lon: 102, weite: 42 },
  { id: 'ozeanien', name: 'Ozeanien', lat: -26, lon: 142, weite: 32 },
];
const GEGEND = new Map(WELT_GEGENDEN.map(x => [x.id, x]));
export const weltGegend = (id: string): WeltGegend | undefined => GEGEND.get(id);

/** Das leise Grundnetz: Verbindungen zwischen Weltstädten (nur Geografie — keine Aussage über irgendwen). */
export const WELT_NETZ: readonly (readonly [string, string])[] = [
  ['frankfurt', 'london'], ['london', 'new-york'], ['frankfurt', 'new-york'], ['paris', 'madrid'], ['berlin', 'warschau'], ['frankfurt', 'istanbul'],
  ['stockholm', 'berlin'], ['new-york', 'chicago'], ['chicago', 'san-francisco'], ['new-york', 'miami'], ['los-angeles', 'mexiko-stadt'], ['miami', 'bogota'],
  ['bogota', 'sao-paulo'], ['sao-paulo', 'buenos-aires'], ['lissabon', 'sao-paulo'], ['madrid', 'casablanca'], ['kairo', 'istanbul'], ['lagos', 'london'],
  ['nairobi', 'dubai'], ['johannesburg', 'nairobi'], ['dubai', 'mumbai'], ['frankfurt', 'dubai'], ['mumbai', 'singapur'], ['singapur', 'hongkong'],
  ['hongkong', 'shanghai'], ['shanghai', 'tokio'], ['seoul', 'tokio'], ['delhi', 'peking'], ['moskau', 'peking'], ['singapur', 'sydney'],
  ['tokio', 'san-francisco'], ['sydney', 'los-angeles'], ['sydney', 'auckland'],
];
/** Das Grundnetz als Koordinaten-Paare (für den Motor). */
export const weltNetzKoordinaten = (): [Koordinate, Koordinate][] => WELT_NETZ.map(([a, b]) => [ortKoordinate(a), ortKoordinate(b)]);
