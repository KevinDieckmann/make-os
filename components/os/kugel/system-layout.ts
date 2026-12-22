// ─── MAKE OS — Brain als Sonnensystem: Anordnung für den Kugel-Motor (rein, 22.12.2026) ─────────────────────────────────────────────
// Eine flache Scheibe in der x-z-Ebene (der Motor dreht um die Hochachse — so kreist alles von selbst um die Mitte, wo die echte Erde steht):
//   · Datenpunkte als helle Sterne auf ihrer Bahn (`lib/brain/system.ts` › `bahnenBilden`), gleichmäßig verteilt mit leichtem Zittern, Größe nach
//     Verbindungen und Aktualität (dieselbe Rechnung wie die Kugel: `bedeutung`, `frische`), Helligkeit nach Aktualität;
//   · je Bahn ein leiser Staubring in ihrer Farbe (nur Form, nie zeigbar);
//   · außen ein breites, dunkles Sternenband (die Galaxie) und ein paar ferne Sterne rundum — seit 22.12. in echten Sternfarben (Temperatur →
//     Farbe, `STERN_FARBEN`) und mit einer Helligkeit nach Potenzgesetz (`sternHelligkeit`: viele schwache, wenige helle).
// Deterministisch (feste Saat): dieselben Daten ergeben dasselbe Bild. Farben kommen als Hex von außen (Token), hier steht keine.

import { KUGEL, STERN_FARBEN } from '@/lib/make-one/design';
import type { BrainPunkt } from '@/lib/brain/kugel';
import type { Bahn } from '@/lib/brain/system';
import { alsRgb, hashZahl, klemme, zufall, type Vec3 } from './geometrie';
import { bedeutung, frische } from './brain-layout';
import type { KugelDaten } from './motor';

export interface SystemMengen { staub: number; band: number; sterne: number }
/** Formpunkte: Rechner und Handy (Staub je Bahn höchstens, Galaxie-Band, ferne Sterne). */
export const SYSTEM_MENGEN: SystemMengen = { staub: 2400, band: 14000, sterne: 1600 };
export const SYSTEM_MENGEN_HANDY: SystemMengen = { staub: 900, band: 5000, sterne: 600 };
/** Galaxie-Band (Einheiten der Szene) und ferne Sterne. */
export const BAND_INNEN = 1.1, BAND_AUSSEN = 1.55, STERNE_RADIUS = 2.6;

export interface SystemLayout {
  daten: KugelDaten;
  index: Map<string, number>;
  ids: string[];
}

/** Sternfarbe (rgb 0…1) nach Spektralklasse, gewählt mit dem Anteil der Klasse am Himmel. */
const STERN_RGB = STERN_FARBEN.map(s => ({ rgb: alsRgb(s.farbe), anteil: s.anteil }));
export function sternFarbe(u: number): Vec3 {
  let summe = 0;
  for (const s of STERN_RGB) { summe += s.anteil; if (u < summe) return s.rgb; }
  return STERN_RGB[STERN_RGB.length - 1].rgb;
}
/**
 * Helligkeit 0…1 nach Potenzgesetz (wie die Zahl der Sterne je Größenklasse): die meisten schwach, wenige hell — Median ~0,05,
 * 90 % unter 0,2, nur rund 2–3 % über 0,7.
 */
export const sternHelligkeit = (u: number) => Math.min(1, 0.025 / Math.pow(Math.max(1e-4, 1 - u), 0.9));

/** Grob normalverteilt (Summe aus drei Zufallszahlen), Mittel 0, Streuung ~ s. */
const gauss = (z: () => number, s: number) => (z() + z() + z() - 1.5) * s * 1.4;

export function systemLayout(punkte: readonly BrainPunkt[], bahnen: readonly Bahn[], heute: string, mengen: SystemMengen = SYSTEM_MENGEN,
  farbeVon: (b: Bahn) => string = () => KUGEL.huelle): SystemLayout {
  const nachId = new Map(punkte.map(p => [p.id, p]));
  const grad = new Map<string, number>();
  for (const p of punkte) for (const l of p.links) { grad.set(p.id, (grad.get(p.id) ?? 0) + 1); grad.set(l, (grad.get(l) ?? 0) + 1); }
  const staubJe = bahnen.map(b => Math.round(klemme(500 + 30 * b.ids.length, 500, mengen.staub)));
  const gesamt = punkte.length + staubJe.reduce((a, b) => a + b, 0) + mengen.band + mengen.sterne;
  const pos = new Float32Array(gesamt * 3), farbe = new Float32Array(gesamt * 3), wert = new Float32Array(gesamt * 4);
  const index = new Map<string, number>();
  const ids: string[] = [];
  let i = 0;

  // 1. Datenpunkte (zeigbar, immer zuerst im Puffer).
  for (const b of bahnen) {
    const f = alsRgb(farbeVon(b));
    const n = b.ids.length;
    const versatz = (hashZahl(b.key) % 1000) / 1000 * Math.PI * 2;
    b.ids.forEach((id, k) => {
      const p = nachId.get(id);
      if (!p || index.has(id)) return;
      const h = (hashZahl(id) % 1000) / 1000, h2 = (hashZahl(`${id}#r`) % 1000) / 1000, h3 = (hashZahl(`${id}#y`) % 1000) / 1000;
      const w = versatz + ((k + h * 0.7) / Math.max(1, n)) * Math.PI * 2;
      const r = b.radius + (h2 - 0.5) * 0.03;
      pos.set([Math.cos(w) * r, (h3 - 0.5) * 0.024, Math.sin(w) * r], i * 3);
      farbe.set(f, i * 3);
      const fr = frische(p.datum, heute), be = bedeutung(grad.get(id) ?? 0);
      wert.set([0.75 + fr * 0.45 + be * 0.85, 0.85 + fr * 0.7, h, 1], i * 4);
      index.set(id, i); ids.push(id); i++;
    });
  }
  const pickbar = i;
  const z = zufall(31);
  const grau = alsRgb(KUGEL.huelle);
  const misch = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // 2. Staubring je Bahn: dicht an der Bahn, leise in ihrer Farbe.
  bahnen.forEach((b, j) => {
    const f = misch(grau, alsRgb(farbeVon(b)), 0.75);
    for (let k = 0; k < staubJe[j]; k++, i++) {
      const w = z() * Math.PI * 2, r = b.radius + gauss(z, 0.022);
      pos.set([Math.cos(w) * r, gauss(z, 0.006), Math.sin(w) * r], i * 3);
      farbe.set(f, i * 3);
      wert.set([0.35 + z() * 0.4, 0.18 + z() * 0.22, z(), 0], i * 4);
    }
  });

  // 3. Galaxie-Band außen: zur Mitte des Bands dichter, ganz leise.
  for (let k = 0; k < mengen.band; k++, i++) {
    const w = z() * Math.PI * 2;
    const t = (z() + z()) / 2;
    const r = BAND_INNEN + (BAND_AUSSEN - BAND_INNEN) * t;
    pos.set([Math.cos(w) * r, gauss(z, 0.018 + 0.03 * t), Math.sin(w) * r], i * 3);
    // Das Band bleibt leise (Staub der Galaxie), mit einem Hauch Sternfarbe.
    farbe.set(misch(misch(grau, alsRgb(KUGEL.glut), z() * 0.5), sternFarbe(z()), 0.35), i * 3);
    wert.set([0.3 + z() * 0.45, 0.12 + z() * 0.2, z(), 0], i * 4);
  }

  // 4. Ferne Sterne rundum (gleichmäßig auf einer großen Kugel).
  for (let k = 0; k < mengen.sterne; k++, i++) {
    const zz = z() * 2 - 1, w = z() * Math.PI * 2, rr = Math.sqrt(1 - zz * zz);
    pos.set([Math.cos(w) * rr * STERNE_RADIUS, zz * STERNE_RADIUS, Math.sin(w) * rr * STERNE_RADIUS], i * 3);
    const hell = sternHelligkeit(z());
    farbe.set(sternFarbe(z()), i * 3);
    wert.set([0.3 + hell * 1.5, 0.08 + hell * 0.92, z(), 0], i * 4);
  }

  return { daten: { pos: pos.subarray(0, i * 3), farbe: farbe.subarray(0, i * 3), wert: wert.subarray(0, i * 4), pickbar }, index, ids };
}
