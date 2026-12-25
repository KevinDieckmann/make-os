// ─── Antwort-Bild „Ausblick“ (25.12., 12/10) — rein, Server UND Browser ─────────────────────────────────────────────────────────
// Geliefert NUR von `ausblick_lesen` (lib/manni/ausblick-werkzeug.ts): 14 Tage als Säulen — Termin-Stunden, Zahl fälliger Punkte und Ton je Tag.
// Regeln wie lib/manni/antwort-bild.ts: EINE Prüfstelle `ausblickBildAus`, im Bild NUR Tage, Zahlen und Töne aus der festen Liste — nie ein Titel.

import { WEG } from '@/lib/wege';
import { wochentag, type Ausblick, type AusblickTon } from '@/lib/heute/ausblick';

export const AUSBLICK_TONE: readonly AusblickTon[] = ['ruhig', 'voll', 'eng', 'brennt'];
export interface AusblickBildTag { tag: string; stunden: number; punkte: number; ton: AusblickTon }
export interface AusblickBild { art: 'ausblick'; von: string; tage: AusblickBildTag[]; ueberfaellig: number }

const TAG = /^\d{4}-\d{2}-\d{2}$/;
const istObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const zahl = (x: unknown, max: number): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max ? x : null);

/** Rein: das Bild aus dem Ausblick — nur Zahlen. */
export function ausblickBild(a: Ausblick): AusblickBild {
  return { art: 'ausblick', von: a.von, ueberfaellig: a.ueberfaellig, tage: a.tage.map(t => ({ tag: t.tag, stunden: t.stunden, punkte: t.fristen + t.aufgaben, ton: t.ton })) };
}

/** DIE Prüfstelle (Route UND Browser): 7–21 Tage, fortlaufend, nur bekannte Töne. */
export function ausblickBildAus(x: unknown): AusblickBild | null {
  if (!istObj(x) || x.art !== 'ausblick' || typeof x.von !== 'string' || !TAG.test(x.von) || !Array.isArray(x.tage) || x.tage.length < 7 || x.tage.length > 21) return null;
  const ueberfaellig = zahl(x.ueberfaellig ?? 0, 10_000);
  if (ueberfaellig === null) return null;
  const tage: AusblickBildTag[] = [];
  for (const t of x.tage) {
    if (!istObj(t) || typeof t.tag !== 'string' || !TAG.test(t.tag)) return null;
    const stunden = zahl(t.stunden, 24), punkte = zahl(t.punkte, 500);
    const ton = AUSBLICK_TONE.includes(t.ton as AusblickTon) ? t.ton as AusblickTon : null;
    if (stunden === null || punkte === null || !ton) return null;
    tage.push({ tag: t.tag, stunden, punkte: Math.round(punkte), ton });
  }
  if (tage[0].tag !== x.von) return null;
  return { art: 'ausblick', von: x.von, tage, ueberfaellig: Math.round(ueberfaellig) };
}

export const ausblickBildZiel = (b: AusblickBild): { href: string; titel: string } => ({ href: WEG.kalender(b.von), titel: 'Kalender' });
export const ausblickBildTitel = (b: AusblickBild): string => `Die nächsten ${b.tage.length} Tage`;
export function ausblickBildSatz(b: AusblickBild): string {
  const brennen = b.tage.filter(t => t.ton === 'brennt').length, eng = b.tage.filter(t => t.ton === 'eng').length;
  const h = Math.round(b.tage.reduce((s, t) => s + t.stunden, 0));
  return `${h} Stunden Termine über ${b.tage.length} Tage; ${brennen} ${brennen === 1 ? 'Tag brennt' : 'Tage brennen'}, ${eng} ${eng === 1 ? 'ist' : 'sind'} eng${b.ueberfaellig ? `, dazu ${b.ueberfaellig} überfällig` : ''}. Jede Säule ist ein Tag (Höhe = Stunden in Terminen), der Punkt darunter ihr Ton — rot nur bei einer Frist mit Folge oder einer kritischen Aufgabe.`;
}
/** Für den Zeichner: Kurzname je Tag. */
export const ausblickWt = (tag: string): string => wochentag(tag);
