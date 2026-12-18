// ─── Vision Control › Licht-Manni: der Motor (18.12., Paket F3b) ──────────────────────────────────────────────────────────────────────
// Manni als lebendiges Licht in klarem Glas — übernommen aus dem Entwurf `prototype/vision-control/licht.js`, in TypeScript und mit eigenem
// WebGL (WebGL2, Rückfall WebGL1), keine Bibliothek. Die Leinwand ist ein Quadrat um die Figur; gezeichnet wird alles aus `zeit` (kein Zufall
// zur Laufzeit). Verbessert gegenüber dem Entwurf:
//   · Farben kommen als Uniforms aus den Token (VISION in lib/make-one/design.ts) — je Modus eine Stimmung, weich überblendet.
//   · Das Violett ist tiefer (kein Lavendel), „denkt“ wird heller statt dunkler (Kern und Bänder legen zu), und „spricht“ wäscht vor hellem
//     Grund nicht mehr aus (weichere Belichtung beim Sprechen, das Glas tönt dabei etwas stärker ab).
//   · `fehler` tönt das Licht warm, statt es zu verdunkeln.
// Ohne WebGL liefert `starteLicht` null — dann zeichnet die Komponente die vorhandene Figur (Rückfall).

export const LICHT_HOF = 2.3; // halbe Kantenlänge der Leinwand in Radien der Blase (Platz für den Lichthof)

const VS = `
attribute vec2 a_ecke;
varying vec2 v_p;
void main() {
  v_p = a_ecke * ${LICHT_HOF.toFixed(2)};
  gl_Position = vec4(a_ecke, 0.0, 1.0);
}`;

const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_p;
uniform float u_t, u_sp, u_dk, u_fe, u_alpha, u_px;
uniform vec3 u_c0, u_c1, u_c2, u_c3, u_c4; // Grund · Mitte · Gegenton · Glanz · Tiefe
const float TAU = 6.28318530718;

vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy) * 2.0 - 1.0; }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float rausch(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash22(i), f), b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * rausch(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + vec2(11.7, 5.3); a *= 0.5; } return s; }
float fbm2(vec2 p) { return 0.62 * rausch(p) + 0.38 * rausch(mat2(1.62, 1.18, -1.18, 1.62) * p + vec2(11.7, 5.3)); }
mat2 dreh(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float schleier(vec2 q, float w, float saat, float dichte, float schaerfe, float drall, float fluss) {
  float l = length(q);
  q = dreh(w + drall * (1.0 - l) * (1.0 - l)) * q;
  vec2 v = vec2(fbm2(q * 1.15 + vec2(saat, fluss)), fbm2(q * 1.15 + vec2(-fluss * 0.8, saat * 1.7 + 3.1)));
  vec2 qq = q + v * 0.95;
  float f = fbm(vec2(qq.x * 0.85, qq.y * 1.55) * dichte * 0.62 + saat * 2.3);
  float s = 0.5 + 0.5 * sin(f * TAU * 2.1 + saat + fluss * 0.6);
  return (pow(s, schaerfe) + pow(s, 1.4) * 0.16) * smoothstep(-0.22, 0.34, v.x + 0.35 * v.y);
}
float seide(vec2 q, float breite, float ph, float amp, float freq, float kante) {
  float c = amp * sin(q.x * freq + ph) + 0.42 * amp * sin(q.x * freq * 1.83 - ph * 1.31 + 1.0);
  float d2 = sin(q.x * freq * 0.62 + ph * 0.71 + 0.5);
  float w = breite * (0.16 + 0.84 * d2 * d2);
  float dd = (q.y - c) / w;
  float prof = dd > 0.0 ? exp(-dd * dd * kante) : exp(-dd * dd * 0.9);
  float falz = exp(-pow((dd - 0.04) * (3.0 + kante), 2.0));
  float laengs = 0.62 + 0.38 * sin(q.x * freq * 1.4 - ph * 0.9 + 2.0);
  return (prof * 0.78 + falz * 0.5 * (0.3 + 0.7 * d2 * d2)) * laengs;
}

void main() {
  vec2 p = v_p;
  float len = length(p), ang = atan(p.y, p.x), t = u_t;
  float silbe = 0.5 + 0.5 * sin(t * 9.4 + 1.3 * sin(t * 2.7));
  float phrase = 0.55 + 0.45 * sin(t * 3.1 + 0.6) * sin(t * 1.3 + 2.0);
  float stimme = u_sp * clamp(0.25 + 0.75 * silbe * phrase + 0.12 * sin(t * 17.0), 0.0, 1.0);
  float atem = 0.5 + 0.5 * sin(t * 1.05);

  float wab = 0.013 * sin(2.0 * ang + t * 0.43) + 0.009 * sin(3.0 * ang - t * 0.31 + 1.7) + 0.005 * sin(5.0 * ang + t * 0.57 + 4.1);
  wab += u_sp * (0.003 + 0.007 * stimme) * sin(4.0 * ang - t * 6.5) + u_sp * 0.004 * stimme * sin(7.0 * ang + t * 9.0);
  wab *= 1.0 - 0.45 * u_dk;
  float R = 1.0 + wab + 0.008 * (atem - 0.5);
  float d = len - R, rr = len / R;
  float innen = 1.0 - smoothstep(-u_px, u_px, d);
  float z = sqrt(max(0.0, 1.0 - rr * rr));
  vec2 n = p / max(len, 1e-4);

  vec3 GRUND = u_c0, MITTE = u_c1, GEGEN = u_c2, GLANZ = u_c3, TIEFE = u_c4;
  vec3 WARM = vec3(1.0, 0.955, 0.86);
  vec3 licht = vec3(0.0);

  if (rr < 1.02) {
    float linse = 0.62 + 0.38 * z;
    float eng = 1.0 + 0.20 * u_dk;
    vec2 qv = p / R / linse * eng, qh = p / R * (0.78 + 0.1 * z) * eng;
    float raum = smoothstep(0.97, 0.50, rr * (1.0 + 0.3 * u_dk));
    float raumH = smoothstep(1.02, 0.25, rr * (1.0 + 0.3 * u_dk));
    // denkt: heller und dichter (im Entwurf wurde es dunkel)
    float ruhe = 1.0 + 0.12 * u_dk;
    float hell = 1.0 + 0.42 * u_sp * (0.45 + 0.55 * stimme) + 0.08 * (atem - 0.5) + 0.18 * u_dk;
    vec2 woge = vec2(fbm2(qh * 1.3 + vec2(t * 0.045, 3.0)), fbm2(qh * 1.3 + vec2(7.0, -t * 0.04)));
    vec2 qw = qv + woge * 0.34, qz = qh + woge * 0.22;
    float l2 = dot(qw, qw);

    float h1 = schleier(qh, t * 0.07, 1.7, 1.0, 1.3, 1.2, t * 0.040);
    float h2 = schleier(qh * 1.08, -t * 0.06 + 2.0, 6.3, 1.15, 1.5, -1.5, t * 0.035 + 9.0);
    licht += GRUND * 0.42 * h1 * raumH * ruhe;
    licht += mix(GEGEN, TIEFE, 0.3) * 0.40 * h2 * raumH * ruhe;
    float b1 = seide(dreh(t * 0.10 + 0.4) * qz, 0.50, t * 0.23, 0.30, 2.1, 1.6);
    float b2 = seide(dreh(-t * 0.08 + 2.3) * qz, 0.46, -t * 0.19 + 2.0, 0.34, 1.8, 1.8);
    licht += GRUND * 0.70 * b1 * raumH * ruhe;
    licht += GEGEN * 0.62 * b2 * raumH * ruhe;
    float m1 = seide(dreh(t * 0.15 + 1.2 + 0.5 * l2) * qw, 0.30, t * 0.31 + 1.0, 0.36, 2.6, 5.0);
    float m2 = seide(dreh(-t * 0.13 + 3.6 - 0.6 * l2) * qw, 0.27, -t * 0.27 + 4.0, 0.33, 2.9, 6.0);
    float m3 = seide(dreh(t * 0.11 + 5.0 + 0.4 * l2) * qw, 0.24, t * 0.25 + 7.0, 0.40, 2.3, 5.0);
    licht += MITTE * 0.80 * m1 * raum * ruhe;
    licht += GEGEN * 0.85 * m2 * raum * ruhe;
    licht += mix(GRUND, TIEFE, 0.45) * 0.70 * m3 * raum * ruhe;
    float v1 = seide(dreh(t * 0.21 + 2.4 + 0.8 * l2) * qw, 0.15, t * 0.42 + 3.0, 0.40, 3.3, 22.0);
    float v2 = seide(dreh(-t * 0.18 + 0.8 - 0.9 * l2) * qw, 0.13, -t * 0.38 + 5.5, 0.37, 3.6, 28.0);
    float g1 = seide(dreh(t * 0.16 + 4.2 + 0.6 * l2) * qw, 0.16, t * 0.33 + 0.5, 0.44, 2.8, 14.0);
    licht += mix(MITTE, vec3(1.0), 0.12) * 0.95 * v1 * raum;
    licht += mix(GEGEN, vec3(1.0), 0.10) * 0.90 * v2 * raum;
    licht += GLANZ * 0.85 * g1 * raum;
    if (u_sp > 0.001) {
      float s1 = seide(dreh(t * 0.55 + 1.0 * l2) * qw, 0.16, t * 1.6, 0.42 + 0.1 * stimme, 3.4, 16.0);
      float s2 = seide(dreh(-t * 0.47 + 2.0 - 1.0 * l2) * qw, 0.14, -t * 1.3 + 3.0, 0.40, 3.0, 20.0);
      licht += mix(MITTE, WARM, 0.35) * 0.42 * s1 * raum * u_sp * (0.4 + 0.6 * stimme);
      licht += mix(GLANZ, WARM, 0.3) * 0.28 * s2 * raum * u_sp * (0.4 + 0.6 * stimme);
    }
    if (u_dk > 0.001) {
      float k1 = seide(dreh(t * 1.25 + 2.6 * l2) * qw, 0.15, t * 0.9, 0.30, 3.6, 18.0);
      float k2 = seide(dreh(t * 1.7 + 2.0 + 3.2 * l2) * qw, 0.12, t * 1.1 + 2.0, 0.26, 4.2, 26.0);
      float k3 = seide(dreh(-t * 0.95 + 4.0 - 2.4 * l2) * qw, 0.14, -t * 0.8 + 5.0, 0.28, 3.2, 20.0);
      licht += MITTE * 0.95 * k1 * raum * u_dk;
      licht += mix(GEGEN, vec3(1.0), 0.2) * 0.80 * k2 * raum * u_dk;
      licht += mix(GRUND, TIEFE, 0.4) * 0.70 * k3 * raum * u_dk;
    }
    licht *= hell;
    float kr = length(p / R / (0.75 + 0.25 * z));
    float kg = 0.135 * (1.0 + 0.07 * (atem - 0.5) * 2.0 + 0.22 * stimme + 0.10 * u_dk);
    float kern = exp(-kr * kr / (kg * kg)), hof = exp(-kr * kr / (kg * kg * 9.0));
    float kstark = 0.80 + 0.10 * atem + 0.35 * stimme + 0.35 * u_dk;
    licht += WARM * kern * 2.3 * kstark;
    licht += mix(MITTE, WARM, 0.45) * hof * 0.30 * kstark;
    licht += mix(GRUND, GEGEN, 0.5 + 0.5 * sin(ang + t * 0.2)) * 0.05 * raumH;
    // fehler: warme Tönung, nie dunkel
    licht = mix(licht, licht * vec3(1.15, 0.78, 0.62), 0.55 * u_fe);
  }

  // weiche Belichtung — beim Sprechen weicher, damit nichts ausbrennt
  licht = 1.0 - exp(-licht * (1.25 - 0.3 * u_sp));
  float grau = dot(licht, vec3(0.30, 0.55, 0.15));
  licht = max(mix(vec3(grau), licht, 1.32), 0.0) * innen;

  vec3 glas = vec3(0.0);
  if (rr < 1.05) {
    float fres = pow(1.0 - z, 3.2);
    vec3 saum = 0.5 + 0.5 * cos(TAU * (vec3(0.0, 0.33, 0.67) + ang / TAU + rr * 1.6 + t * 0.03));
    saum = mix(vec3(0.70, 0.95, 1.0), saum, 0.34);
    glas += saum * fres * 0.34;
    float lb = max(0.0055, u_px * 1.2);
    float lin = exp(-pow((d + lb * 1.3) / lb, 2.0));
    float lin2 = exp(-pow((d + 0.05) / 0.028, 2.0));
    float seite = 0.55 + 0.45 * dot(n, normalize(vec2(-0.6, 0.8)));
    float gegen = pow(max(0.0, dot(n, normalize(vec2(0.62, -0.78)))), 3.0);
    glas += vec3(0.86, 0.98, 1.0) * lin * (0.22 + 0.62 * seite * seite);
    glas += saum * lin2 * (0.08 + 0.3 * gegen);
    float zuLicht = dot(n, normalize(vec2(-0.62, 0.78)));
    glas += vec3(0.92, 0.985, 1.0) * exp(-pow((len - 0.80 * R) / 0.055, 2.0)) * smoothstep(0.80, 0.985, zuLicht) * 0.30;
    vec2 gp = p - vec2(-0.40, 0.48);
    glas += vec3(1.0) * exp(-dot(gp, gp) / 0.0011) * 0.85 + vec3(0.85, 0.97, 1.0) * exp(-dot(gp, gp) / 0.012) * 0.10;
    vec2 gp2 = p - vec2(0.50, -0.60);
    glas += vec3(0.8, 0.9, 1.0) * exp(-dot(gp2, gp2) / 0.012) * 0.10;
    glas *= innen;
  }

  vec3 punkt = vec3(0.0);
  if (u_dk > 0.001) {
    float pw = t * 2.3;
    float da = mod(pw - ang, TAU);
    float bahn = exp(-pow((len - (R + 0.085)) / 0.016, 2.0));
    vec2 pp = (R + 0.085) * vec2(cos(pw), sin(pw));
    float kopf = exp(-dot(p - pp, p - pp) / 0.0012), kopfW = exp(-dot(p - pp, p - pp) / 0.014);
    punkt = (mix(MITTE, vec3(1.0), 0.3) * bahn * exp(-da * 1.9) * 0.55 + vec3(1.0, 0.99, 0.95) * kopf * 0.95 + MITTE * kopfW * 0.3) * u_dk;
  }

  float aussen = max(d, 0.0);
  float hofA = exp(-aussen * 3.4), hofB = exp(-aussen * 1.25);
  float rand = smoothstep(${LICHT_HOF.toFixed(2)}, 1.45, len);
  float hofStark = 0.80 + 0.14 * atem + 0.45 * stimme + 0.3 * u_dk;
  vec3 hofF = (mix(MITTE, GRUND, 0.5) * hofA * 0.24 + mix(GRUND, TIEFE, 0.6) * hofB * 0.12) * hofStark * rand * rand * (1.0 - innen);
  hofF += MITTE * exp(-aussen * 22.0) * 0.14 * (1.0 - innen);

  // Glas tönt den Grund leicht ab — beim Sprechen etwas mehr, damit das Licht auch vor Hellem steht
  float tonA = innen * (0.32 + 0.12 * u_sp + 0.28 * pow(1.0 - z, 1.5));
  vec3 farbe = vec3(0.012, 0.045, 0.062) * tonA + licht + glas + punkt + hofF;
  float lum = dot(licht + glas, vec3(0.30, 0.55, 0.15));
  float a = 1.0 - (1.0 - tonA) * (1.0 - clamp(lum * 0.85, 0.0, 1.0));
  a = max(a, dot(hofF + punkt, vec3(0.333)) * 0.55);
  vec2 fc = gl_FragCoord.xy + fract(t * 7.31) * vec2(37.0, 17.0);
  float dith = (hash12(fc) + hash12(fc + 71.7) - 1.0) / 255.0;
  float sichtbar = step(0.0005, a + farbe.r + farbe.g + farbe.b);
  farbe = max(farbe + dith * sichtbar, 0.0);
  a = clamp(a + dith * 0.5 * sichtbar, 0.0, 1.0);
  gl_FragColor = vec4(min(farbe, vec3(1.0)), a) * u_alpha;
}`;

export type Rgb = [number, number, number];
export type LichtPalette = readonly [Rgb, Rgb, Rgb, Rgb, Rgb];

/** „#21B5AA“ → [0.129, 0.710, 0.667]. Unlesbares wird Weiß (nie ein Fehler im Zeichnen). */
export function hexZuRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [1, 1, 1];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const paletteAus = (farben: readonly string[]): LichtPalette => {
  const f = [0, 1, 2, 3, 4].map(i => hexZuRgb(farben[i] ?? farben[0] ?? '#ffffff'));
  return [f[0], f[1], f[2], f[3], f[4]];
};
/** Zwei Paletten mischen (t = 0 … 1) — für den weichen Stimmungswechsel. */
export const paletteMischen = (a: LichtPalette, b: LichtPalette, t: number): LichtPalette =>
  a.map((c, i) => c.map((v, k) => v + (b[i][k] - v) * t) as Rgb) as unknown as LichtPalette;

export interface LichtBild { zeit: number; sprech: number; denkt: number; fehler: number; alpha: number; palette: LichtPalette }
export interface LichtMotor { zeichne(b: LichtBild): void; bereit(): boolean; zerstoere(): void }

const kl = (v: number) => (v > 1 ? 1 : v > 0 ? v : 0);
const UNIFORMS = ['u_t', 'u_sp', 'u_dk', 'u_fe', 'u_alpha', 'u_px', 'u_c0', 'u_c1', 'u_c2', 'u_c3', 'u_c4'] as const;

/** WebGL einrichten — oder null (kein WebGL, Shader scheitert): dann zeichnet die Komponente die vorhandene Figur. */
export function starteLicht(canvas: HTMLCanvasElement): LichtMotor | null {
  const wahl: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'default' };
  let gl: WebGLRenderingContext | null = null;
  try { gl = (canvas.getContext('webgl2', wahl) as WebGLRenderingContext | null) ?? (canvas.getContext('webgl', wahl) as WebGLRenderingContext | null); } catch { gl = null; }
  if (!gl) return null;
  const g = gl;
  let prog: WebGLProgram | null = null, puffer: WebGLBuffer | null = null;
  let ort: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null> | null = null;
  let ok = false, zu = false;

  const baue = (art: number, quelle: string) => {
    const s = g.createShader(art);
    if (!s) return null;
    g.shaderSource(s, quelle); g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) { g.deleteShader(s); return null; }
    return s;
  };
  const einrichten = (): boolean => {
    const vs = baue(g.VERTEX_SHADER, VS), fs = baue(g.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    const p = g.createProgram();
    if (!p) return false;
    g.attachShader(p, vs); g.attachShader(p, fs);
    g.bindAttribLocation(p, 0, 'a_ecke');
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) return false;
    prog = p;
    ort = Object.fromEntries(UNIFORMS.map(n => [n, g.getUniformLocation(p, n)])) as typeof ort;
    puffer = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, puffer);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    return true;
  };
  try { ok = einrichten(); } catch { ok = false; }
  if (!ok) return null;
  const verloren = (e: Event) => { e.preventDefault(); ok = false; };
  const zurueck = () => { try { ok = einrichten(); } catch { ok = false; } };
  canvas.addEventListener('webglcontextlost', verloren);
  canvas.addEventListener('webglcontextrestored', zurueck);

  return {
    bereit: () => ok && !zu,
    zeichne(b: LichtBild) {
      if (!ok || zu || !prog || !ort || g.isContextLost()) return;
      const B = canvas.width, H = canvas.height;
      g.viewport(0, 0, B, H);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      if (!(b.alpha > 0) || !B || !H) return;
      g.useProgram(prog);
      g.bindBuffer(g.ARRAY_BUFFER, puffer);
      g.enableVertexAttribArray(0);
      g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      g.disable(g.DEPTH_TEST); g.disable(g.BLEND);
      g.uniform1f(ort.u_t, b.zeit % 3600);
      g.uniform1f(ort.u_sp, kl(b.sprech));
      g.uniform1f(ort.u_dk, kl(b.denkt));
      g.uniform1f(ort.u_fe, kl(b.fehler));
      g.uniform1f(ort.u_alpha, kl(b.alpha));
      // Größe eines Bildpunkts in Radien: die Leinwand ist 2 · LICHT_HOF Radien breit
      g.uniform1f(ort.u_px, (2 * LICHT_HOF) / Math.max(1, Math.min(B, H)));
      const c = [ort.u_c0, ort.u_c1, ort.u_c2, ort.u_c3, ort.u_c4];
      for (let i = 0; i < 5; i++) g.uniform3f(c[i], b.palette[i][0], b.palette[i][1], b.palette[i][2]);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    },
    zerstoere() {
      zu = true;
      canvas.removeEventListener('webglcontextlost', verloren);
      canvas.removeEventListener('webglcontextrestored', zurueck);
      try { if (puffer) g.deleteBuffer(puffer); if (prog) g.deleteProgram(prog); } catch { /* egal */ }
    },
  };
}
