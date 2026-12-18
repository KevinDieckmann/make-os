// ─── Kalender: Kopf „Antwort zuerst“ in der linken Spalte (18.12., Vision-Stil; Form lib/make-one/antwort-kopf.ts) ─────────────────────────
// Rein. Das Raster bleibt, wie es ist (DESIGN_STANDARD › Kalender: volle Höhe, EINE Kopfzeile) — die Antwort steht oben in der linken Spalte:
// was als Nächstes kommt (Uhrzeit + Titel), wie viele Termine heute, wie viel Zeit heute noch frei ist. Gerechnet wird nur aus dem, was die Seite
// schon geladen hat (Termine der Sicht — andere Bereiche kommen höchstens als „Belegt“ an, der Server filtert), Aufgaben aus dem Aufgaben-Stand.

import { antwortKopf, anzahl, type AntwortKopfDaten, type Handgriff } from '@/lib/make-one/antwort-kopf';
import { WEG } from '@/lib/wege';

export interface KopfTermin { titel: string; start: string; ende: string; ganztags: boolean; vorlaeufig?: boolean }
export type KalenderKopfId = 'kal.naechster' | 'kal.heute' | 'kal.frei';

/** Tagesfenster für „frei“: 8–18 Uhr (Wandzeit). */
export const FREI_VON = 8 * 60;
export const FREI_BIS = 18 * 60;

const minuten = (wand: string) => Number(wand.slice(11, 13)) * 60 + Number(wand.slice(14, 16));
const uhr = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Freie Minuten heute zwischen max(jetzt, 8 Uhr) und 18 Uhr — belegte Zeiten zusammengelegt (überlappende zählen einmal). */
export function freieMinuten(termine: readonly KopfTermin[], heute: string, jetztMin: number): number {
  const von = Math.max(FREI_VON, jetztMin);
  if (von >= FREI_BIS) return 0;
  const belegt = termine
    .filter(t => !t.ganztags && t.start.slice(0, 10) <= heute && t.ende.slice(0, 10) >= heute)
    .map(t => [t.start.slice(0, 10) < heute ? 0 : minuten(t.start), t.ende.slice(0, 10) > heute ? 24 * 60 : minuten(t.ende)] as const)
    .map(([a, b]) => [Math.max(a, von), Math.min(b, FREI_BIS)] as const)
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  let summe = 0, ende = von;
  for (const [a, b] of belegt) { if (a > ende) summe += a - ende; ende = Math.max(ende, b); }
  return summe + Math.max(0, FREI_BIS - ende);
}

/** „2 h 30“ bzw. „45 Min.“ */
export const dauerText = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${m} Min.`);

export function kalenderKopf(e: {
  termine: readonly KopfTermin[]; heute: string; jetzt: string;
  /** Offene Aufgaben mit Deadline heute bzw. überfällig (aus dem Aufgaben-Stand der Sicht). */
  aufgabenHeute: number; aufgabenUeber: number;
  /** Offene Aufgaben ohne Termin (Planen). */
  ohneTermin: number;
}): AntwortKopfDaten {
  const jetztMin = minuten(e.jetzt);
  const heutige = e.termine.filter(t => !t.ganztags && t.start.slice(0, 10) === e.heute).sort((a, b) => a.start.localeCompare(b.start));
  const laufend = heutige.find(t => minuten(t.start) <= jetztMin && t.ende > e.jetzt);
  const kommend = heutige.filter(t => minuten(t.start) > jetztMin);
  const naechster = laufend ?? kommend[0];
  const rest = kommend.length - (laufend ? 0 : 1);
  const frei = freieMinuten(e.termine, e.heute, jetztMin);
  const vorlaeufig = e.termine.filter(t => t.vorlaeufig && t.start.slice(0, 10) >= e.heute).length;

  const griffe: Handgriff[] = [];
  if (e.aufgabenUeber > 0) griffe.push({ id: 'ueber', text: `${anzahl(e.aufgabenUeber, 'Aufgabe ist', 'Aufgaben sind')} überfällig`, href: WEG.aufgaben(), ton: 'kritisch' });
  if (e.aufgabenHeute > 0) griffe.push({ id: 'heute', text: `${anzahl(e.aufgabenHeute, 'Aufgabe ist', 'Aufgaben sind')} heute fällig`, href: WEG.aufgaben(), ton: 'achtung' });
  if (vorlaeufig > 0) griffe.push({ id: 'vorlaeufig', text: `${anzahl(vorlaeufig, 'Anfrage wartet', 'Anfragen warten')} auf Bestätigung`, href: WEG.kalender(e.heute) });
  if (e.ohneTermin > 0 && frei >= 30) griffe.push({ id: 'planen', text: `${anzahl(e.ohneTermin, 'Aufgabe', 'Aufgaben')} ohne Termin — in die freie Zeit legen`, href: WEG.woche(e.heute) });

  return antwortKopf(
    naechster
      ? { id: 'kal.naechster', wort: laufend ? 'Gerade' : 'Als Nächstes', wert: laufend ? 'jetzt' : uhr(minuten(naechster.start)), unter: `${naechster.titel}${laufend ? ` · bis ${naechster.ende.slice(11, 16)}` : ''}` }
      : { id: 'kal.naechster', wort: 'Als Nächstes', wert: 'frei', unter: heutige.length ? 'Heute steht kein Termin mehr an.' : 'Heute steht kein Termin an.', ton: 'gut' },
    [
      { id: 'kal.heute', wort: 'Termine heute', wert: String(heutige.length), unter: rest > 0 ? `danach noch ${rest}` : heutige.length ? 'keiner mehr danach' : 'ein freier Tag' },
      { id: 'kal.frei', wort: 'Frei bis 18 Uhr', wert: frei ? dauerText(frei) : '—', unter: frei ? 'ohne Termine, ab jetzt' : 'heute keine Lücke mehr' },
    ],
    griffe,
  );
}
