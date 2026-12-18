// ─── MAKE OS — Welt: die Rechnung (rein, 18.12.2026 · Vision Control F3a) ─────────────────────────────────────────
// Alles, was die Erde ohne Leinwand ausrechnen kann — damit Motor, Ansichten und Tests dieselbe Rechnung lesen:
//   · Projektion: Breite/Länge → Ort auf der Fläche (flache Kamera wie im Entwurf `aufSchirm`: Mittelpunkt und Radius in Pixeln).
//   · Großkreis: der kürzeste Weg über die Kugel (Bögen), mit sanftem Abheben in der Mitte.
//   · Kamerafahrt: eine kritisch gedämpfte Feder je Größe — weich an, weich aus, jederzeit umlenkbar, unabhängig von der Bildrate;
//     die Länge nimmt immer den kurzen Weg (auch über die Datumsgrenze).
// Winkel außen in Grad (Breite Nord +, Länge Ost +), innen im Bogenmaß.

export const RAD = Math.PI / 180;

/** Blickpunkt der Kamera: welcher Ort in der Mitte der Kugel liegt, und wo/wie groß die Kugel auf der Fläche steht (CSS-Pixel). */
export interface Blick { lon: number; lat: number; radius: number; x: number; y: number; alpha?: number }
export type BlickVoll = Required<Blick>;

/** Ein Ort auf der Erde als [Breite, Länge] in Grad. */
export type Koordinate = readonly [number, number];
export type Vec3 = [number, number, number];

/** Höchste Neigung der Kamera — die Pole bleiben erreichbar, ohne dass die Kugel überkippt. */
export const BREITE_MAX = 85;

export const klemme = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Länge in [−180, 180). */
export const lonNorm = (l: number) => ((((l + 180) % 360) + 360) % 360) - 180;
/** Der kurze Weg von einer Länge zur anderen (−180 … 180 Grad, über die Datumsgrenze, wenn das kürzer ist). */
export const kurzerWeg = (von: number, nach: number) => lonNorm(nach - von);

export const blickVoll = (b: Blick): BlickVoll => ({ lon: lonNorm(b.lon), lat: klemme(b.lat, -BREITE_MAX, BREITE_MAX), radius: Math.max(0, b.radius), x: b.x, y: b.y, alpha: klemme(b.alpha ?? 1, 0, 1) });

/** Die vorgerechnete Kamera eines Bildes. */
export interface Projektion { lon0: number; lat0: number; sl: number; cl: number; R: number; gx: number; gy: number; a: number }

export function projektion(b: Blick): Projektion {
  const v = blickVoll(b), lon0 = v.lon * RAD, lat0 = v.lat * RAD;
  return { lon0, lat0, sl: Math.sin(lat0), cl: Math.cos(lat0), R: v.radius, gx: v.x, gy: v.y, a: v.alpha };
}

export interface SchirmPunkt { x: number; y: number; /** Tiefe: 1 = genau zum Betrachter, 0 = am Rand, < 0 = Rückseite. */ z: number; /** Sichtbar (nicht von der Kugel verdeckt). */ vorne: boolean }

/**
 * Breite/Länge → Ort auf der Fläche. `hoch` hebt den Punkt über die Oberfläche (1 = auf der Kugel; Bögen > 1).
 * Ein angehobener Punkt hinter dem Horizont bleibt sichtbar, sobald er über den Rand der Scheibe ragt.
 */
export function aufSchirm(P: Projektion, lat: number, lon: number, hoch = 1): SchirmPunkt {
  const c = Math.cos(lat * RAD), s = Math.sin(lat * RAD), d = lon * RAD - P.lon0;
  const x = c * Math.sin(d), z0 = c * Math.cos(d);
  const y = s * P.cl - z0 * P.sl, z = s * P.sl + z0 * P.cl;
  return { x: P.gx + x * P.R * hoch, y: P.gy - y * P.R * hoch, z, vorne: z > 0 || (x * x + y * y) * hoch * hoch > 1 };
}

/**
 * Die Drehung Erd-Rahmen → Blickraum als 3 × 3 (Spalten zuerst, wie WebGL) — dieselbe Rechnung wie `aufSchirm`, damit Bild und
 * Orte deckungsgleich sind. Erd-Rahmen: x = 90° Ost, y = Nordpol, z = Nullmeridian am Äquator.
 */
export function drehMatrix(P: Projektion): Float32Array {
  const c0 = Math.cos(P.lon0), s0 = Math.sin(P.lon0);
  return new Float32Array([c0, -s0 * P.sl, s0 * P.cl, 0, P.cl, P.sl, -s0, -c0 * P.sl, c0 * P.cl]);
}

// ── Großkreis ──
export function einheit(lat: number, lon: number): Vec3 {
  const c = Math.cos(lat * RAD);
  return [c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD)];
}
export function vonEinheit(v: Vec3): [number, number] {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [Math.asin(klemme(v[1] / l, -1, 1)) / RAD, Math.atan2(v[0], v[2]) / RAD];
}
/** Winkel zwischen zwei Orten (Bogenmaß, 0 … π). */
export function winkel(a: Koordinate, b: Koordinate): number {
  const p = einheit(a[0], a[1]), q = einheit(b[0], b[1]);
  return Math.acos(klemme(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1));
}
/** Punkt t (0 … 1) auf dem kürzesten Weg über die Kugel von a nach b. */
export function grosskreis(a: Koordinate, b: Koordinate, t: number): [number, number] {
  const p = einheit(a[0], a[1]), q = einheit(b[0], b[1]);
  const w = Math.acos(klemme(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1)), s = Math.sin(w);
  if (s < 1e-6) {
    // Gleicher Ort — oder genau gegenüber (dann ist jeder Weg gleich lang: über den Pol).
    if (w < 1) return [a[0], a[1]];
    const pol: Vec3 = [0, 1, 0], u = Math.PI * t, k = Math.sin(u);
    return vonEinheit([p[0] * Math.cos(u) + (pol[0] - p[0] * p[1]) * k, p[1] * Math.cos(u) + (pol[1] - p[1] * p[1]) * k, p[2] * Math.cos(u) + (pol[2] - p[2] * p[1]) * k]);
  }
  const f = Math.sin((1 - t) * w) / s, g = Math.sin(t * w) / s;
  return vonEinheit([p[0] * f + q[0] * g, p[1] * f + q[1] * g, p[2] * f + q[2] * g]);
}
/** Wie hoch ein Bogen in der Mitte abhebt (Anteil des Radius) — kurze Wege flach, weite höher. */
export const bogenHub = (w: number) => 0.035 + 0.2 * klemme(w / Math.PI, 0, 1);
/** Höhe des Bogens an der Stelle t (1 = auf der Oberfläche). */
export const bogenHoehe = (hub: number, t: number) => 1 + hub * Math.sin(Math.PI * klemme(t, 0, 1));
/** Wie viele Stücke ein Bogen braucht, damit er rund bleibt. */
export const bogenStuecke = (w: number) => Math.round(klemme(12 + (w / Math.PI) * 84, 12, 96));

// ── Kamerafahrt ──
/** Eigenfrequenz der Feder (1/s): die Fahrt steht nach rund zwei Sekunden. */
export const FAHRT_OMEGA = 3.1;
export interface Fahrt { ist: BlickVoll; tempo: BlickVoll }
const GROESSEN = ['lon', 'lat', 'radius', 'x', 'y', 'alpha'] as const;
const NULL_TEMPO: BlickVoll = { lon: 0, lat: 0, radius: 0, x: 0, y: 0, alpha: 0 };

export const fahrtStart = (b: Blick): Fahrt => ({ ist: blickVoll(b), tempo: { ...NULL_TEMPO } });

/** Ein Schritt der Fahrt (dt in Sekunden) — exakte Lösung der kritisch gedämpften Feder, also unabhängig von der Bildrate. */
export function fahrtSchritt(f: Fahrt, ziel: Blick, dt: number, omega = FAHRT_OMEGA): Fahrt {
  const z = blickVoll(ziel), e = Math.exp(-omega * dt);
  const ist = { ...f.ist }, tempo = { ...f.tempo };
  for (const g of GROESSEN) {
    const d = g === 'lon' ? -kurzerWeg(f.ist.lon, z.lon) : f.ist[g] - z[g];
    const hilf = (f.tempo[g] + omega * d) * dt;
    tempo[g] = (f.tempo[g] - omega * hilf) * e;
    ist[g] = (g === 'lon' ? f.ist.lon - d : z[g]) + (d + hilf) * e;
  }
  ist.lon = lonNorm(ist.lon); ist.lat = klemme(ist.lat, -BREITE_MAX, BREITE_MAX); ist.radius = Math.max(0, ist.radius); ist.alpha = klemme(ist.alpha, 0, 1);
  return { ist, tempo };
}

/** Ist die Fahrt angekommen? (unter einem Zehntel Pixel bzw. einem Hundertstel Grad, und ohne Schwung) */
export function fahrtRuht(f: Fahrt, ziel: Blick): boolean {
  const z = blickVoll(ziel);
  const grad = Math.abs(kurzerWeg(f.ist.lon, z.lon)) + Math.abs(f.ist.lat - z.lat), px = Math.abs(f.ist.radius - z.radius) + Math.abs(f.ist.x - z.x) + Math.abs(f.ist.y - z.y);
  const schwung = Math.abs(f.tempo.lon) + Math.abs(f.tempo.lat) + Math.abs(f.tempo.radius) + Math.abs(f.tempo.x) + Math.abs(f.tempo.y) + Math.abs(f.tempo.alpha) * 100;
  return grad < 0.01 && px < 0.1 && Math.abs(f.ist.alpha - z.alpha) < 0.002 && schwung < 0.05;
}

/**
 * Blick auf eine Gegend: `weite` = halber Winkel (Grad), der auf die kurze Seite der Fläche passen soll (90 = ganze Kugel).
 * `fuellung` = Anteil der kurzen Seite, den dieser Winkel einnimmt.
 */
export function blickAuf(mitte: Koordinate, flaeche: { breite: number; hoehe: number }, weite = 90, fuellung = 0.9): Blick {
  const kurz = Math.min(flaeche.breite, flaeche.hoehe);
  const radius = (kurz / 2) * fuellung / Math.sin(klemme(weite, 4, 90) * RAD);
  return { lat: mitte[0], lon: mitte[1], radius, x: flaeche.breite / 2, y: flaeche.hoehe / 2, alpha: 1 };
}

// ── Schärfe ──
export type Qualitaet = 'auto' | '2k' | '4k' | '8k';
export type Stufe = '2k' | '4k' | '8k';
export const STUFEN: readonly Stufe[] = ['2k', '4k', '8k'];
export const STUFE_BREITE: Record<Stufe, number> = { '2k': 2048, '4k': 4096, '8k': 8192 };
/** Ab wie viel Vergrößerung über die Bildbreite die nächste Stufe geladen wird. */
export const STUFE_SPIEL = 1.25;

export interface Geraet {
  /** Radius der Kugel in Gerätepixeln (CSS-Radius × Pixeldichte). */
  radiusPx: number;
  /** `gl.MAX_TEXTURE_SIZE`. */
  maxTextur: number;
  /** Handy/Tablet (grober Zeiger, kleine Fläche): höchstens 4k. */
  handy?: boolean;
  /** `navigator.deviceMemory` (GB), wenn der Browser es sagt: unter 8 höchstens 4k. */
  speicherGb?: number;
}

/**
 * Welche Bildstufe braucht dieses Gerät? `auto`: so scharf wie nötig — rund um die Kugel liegen 2π · Radius Gerätepixel; reicht die
 * Bildbreite dafür (mit etwas Spiel), wird nicht größer geladen. Eine feste Wahl gilt, soweit die Grafikkarte sie fassen kann.
 */
export function stufeWaehlen(q: Qualitaet, g: Geraet): Stufe {
  const passt = (s: Stufe) => STUFE_BREITE[s] <= g.maxTextur;
  const hoechstens = (s: Stufe): Stufe => [...STUFEN].reverse().find(k => STUFE_BREITE[k] <= STUFE_BREITE[s] && passt(k)) ?? '2k';
  if (q !== 'auto') return hoechstens(q);
  const bedarf = 2 * Math.PI * g.radiusPx;
  const wunsch: Stufe = bedarf <= STUFE_BREITE['2k'] * STUFE_SPIEL ? '2k' : bedarf <= STUFE_BREITE['4k'] * STUFE_SPIEL ? '4k' : '8k';
  const deckel: Stufe = g.handy || (g.speicherGb !== undefined && g.speicherGb < 8) ? '4k' : '8k';
  return hoechstens(STUFE_BREITE[wunsch] <= STUFE_BREITE[deckel] ? wunsch : deckel);
}
