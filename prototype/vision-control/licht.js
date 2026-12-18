// licht.js — „Manni“ als Lichtwesen in klarem Glas. Reines WebGL (WebGL2, Rückfall WebGL1), keine Bibliothek.
// Alles wird rein aus `zeit` gerechnet (kein Zustand, kein Zufall zur Laufzeit) — Bild für Bild aufnehmbar.
//
//   const licht = erzeugeLicht(canvas)
//   licht.zeichne({ x, y, r, zeit, sprech, denkt, alpha })   // logisches Koordinatensystem immer 1600×900, y nach unten
//
// Ausgabe: transparenter Canvas mit vormultipliziertem Alpha; gezeichnet wird nur ein Quadrat um die Figur.

const LOGISCH_B = 1600, LOGISCH_H = 900;
const AUSDEHNUNG = 2.6; // halbe Kantenlänge des Quadrats in Radien (Platz für den Lichthof)

const VS = `
attribute vec2 a_ecke;
uniform vec2 u_mitte;   // Clip-Koordinaten des Mittelpunkts
uniform vec2 u_halb;    // halbe Ausdehnung in Clip-Koordinaten
varying vec2 v_p;
void main() {
  v_p = a_ecke * ${AUSDEHNUNG.toFixed(2)};
  gl_Position = vec4(u_mitte + a_ecke * u_halb, 0.0, 1.0);
}`;

const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_p;
uniform float u_t;      // Sekunden
uniform float u_sp;     // spricht 0..1
uniform float u_dk;     // denkt 0..1
uniform float u_alpha;  // Gesamtdeckkraft
uniform float u_px;     // Größe eines Bildpunkts in Radien

const float TAU = 6.28318530718;

// ── Rauschen ────────────────────────────────────────────────────────────────
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy) * 2.0 - 1.0;
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// Gradientenrauschen, etwa −0.7..0.7
float rausch(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash22(i), f);
  float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * rausch(p);
    p = mat2(1.62, 1.18, -1.18, 1.62) * p + vec2(11.7, 5.3);
    a *= 0.5;
  }
  return s; // etwa −0.6..0.6
}
float fbm2(vec2 p) {
  return 0.62 * rausch(p) + 0.38 * rausch(mat2(1.62, 1.18, -1.18, 1.62) * p + vec2(11.7, 5.3));
}
mat2 dreh(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// ── Ein Seidenschleier ──────────────────────────────────────────────────────
// q: Ort in der Blase, w: Drehwinkel, saat: eigene Gegend im Rauschen, dichte: Faltenzahl,
// schaerfe: vordere Lagen scharf (hoch), hintere weich (niedrig), drall: Verwirbelung zur Mitte
float schleier(vec2 q, float w, float saat, float dichte, float schaerfe, float drall, float fluss) {
  float l = length(q);
  q = dreh(w + drall * (1.0 - l) * (1.0 - l)) * q;
  // Gebietsverzerrung: grosse, langsame Wogen
  vec2 v = vec2(fbm2(q * 1.15 + vec2(saat, fluss)), fbm2(q * 1.15 + vec2(-fluss * 0.8, saat * 1.7 + 3.1)));
  vec2 qq = q + v * 0.95;
  float f = fbm(vec2(qq.x * 0.85, qq.y * 1.55) * dichte * 0.62 + saat * 2.3);
  // Falten: Isolinien des Feldes werden zu Bändern
  float s = 0.5 + 0.5 * sin(f * TAU * 2.1 + saat + fluss * 0.6);
  float band = pow(s, schaerfe);
  // Seidenglanz: eine Seite der Falte läuft weich aus, dazu langsame Wolkigkeit
  float wolke = smoothstep(-0.22, 0.34, v.x + 0.35 * v.y);
  float grund = pow(s, 1.4) * 0.16;
  return (band + grund) * wolke;
}

// ── Ein Seidenband: glatte, sich verdrehende Bahn mit scharfer Faltkante und weichem Auslauf ──
// q: Ort (schon gedreht), breite: Grundbreite, ph: Phase (Zeit), amp: Schwung, freq: Wellen je Radius, kante: Schärfe der Faltkante
float seide(vec2 q, float breite, float ph, float amp, float freq, float kante) {
  float c = amp * sin(q.x * freq + ph) + 0.42 * amp * sin(q.x * freq * 1.83 - ph * 1.31 + 1.0);
  float dreh2 = sin(q.x * freq * 0.62 + ph * 0.71 + 0.5);          // Verdrehung: das Band zeigt mal Fläche, mal Kante
  float w = breite * (0.16 + 0.84 * dreh2 * dreh2);
  float dd = (q.y - c) / w;
  float prof = dd > 0.0 ? exp(-dd * dd * kante) : exp(-dd * dd * 0.9);
  float falz = exp(-pow((dd - 0.04) * (3.0 + kante), 2.0));          // helle Faltkante
  float laengs = 0.62 + 0.38 * sin(q.x * freq * 1.4 - ph * 0.9 + 2.0); // Helligkeit wandert das Band entlang
  return (prof * 0.78 + falz * 0.5 * (0.3 + 0.7 * dreh2 * dreh2)) * laengs;
}

void main() {
  vec2 p = v_p;                      // Blasenradius = 1, y nach oben
  float len = length(p);
  float ang = atan(p.y, p.x);
  float t = u_t;

  // Sprachrhythmus (Silben), rein aus der Zeit
  float silbe = 0.5 + 0.5 * sin(t * 9.4 + 1.3 * sin(t * 2.7));
  float phrase = 0.55 + 0.45 * sin(t * 3.1 + 0.6) * sin(t * 1.3 + 2.0);
  float stimme = u_sp * clamp(0.25 + 0.75 * silbe * phrase + 0.12 * sin(t * 17.0), 0.0, 1.0);
  float atem = 0.5 + 0.5 * sin(t * 1.05);

  // ── Form der Blase: Kreis + träge, niederfrequente Verformung ─────────────
  float wab = 0.013 * sin(2.0 * ang + t * 0.43)
            + 0.009 * sin(3.0 * ang - t * 0.31 + 1.7)
            + 0.005 * sin(5.0 * ang + t * 0.57 + 4.1);
  wab += u_sp * (0.003 + 0.007 * stimme) * sin(4.0 * ang - t * 6.5) + u_sp * 0.004 * stimme * sin(7.0 * ang + t * 9.0);
  wab *= 1.0 - 0.45 * u_dk;
  float R = 1.0 + wab + 0.008 * (atem - 0.5);
  float d = len - R;                 // < 0 innen
  float rr = len / R;
  float innen = 1.0 - smoothstep(-u_px, u_px, d);
  float z = sqrt(max(0.0, 1.0 - rr * rr)); // Kugelhöhe
  vec2 n = p / max(len, 1e-4);

  vec3 PETROL = vec3(0.129, 0.710, 0.667);
  vec3 TUERKIS = vec3(0.310, 0.878, 0.784);
  vec3 VIOLETT = vec3(0.608, 0.549, 1.000);
  vec3 VIOLETT_T = vec3(0.56, 0.36, 1.0);  // etwas tiefer für die Lichtmischung
  vec3 GOLD = vec3(0.949, 0.784, 0.475);
  vec3 GOLD_T = vec3(1.0, 0.70, 0.30);
  vec3 BLAU = vec3(0.20, 0.45, 0.95);
  vec3 WARM = vec3(1.0, 0.955, 0.86);

  vec3 licht = vec3(0.0);

  if (rr < 1.02) {
    // Lichtbrechung: die Kugel vergrössert die Mitte und staucht den Rand
    float linse = 0.62 + 0.38 * z;
    float eng = 1.0 + 0.20 * u_dk;                  // denkt: Bänder ziehen sich zusammen
    vec2 qv = p / R / linse * eng;                  // vorne (stark gebrochen)
    vec2 qh = p / R * (0.78 + 0.1 * z) * eng;       // hinten (flacher)
    float raum = smoothstep(0.97, 0.50, rr * (1.0 + 0.3 * u_dk)); // Luft zwischen Licht und Glas
    float raumH = smoothstep(1.02, 0.25, rr * (1.0 + 0.3 * u_dk));

    float ruhe = 1.0 - 0.25 * u_dk;
    float hell = 1.0 + 0.55 * u_sp * (0.45 + 0.55 * stimme) + 0.08 * (atem - 0.5);

    // langsame, grosse Woge verzerrt den ganzen Innenraum leicht (organisch, nie geometrisch)
    vec2 woge = vec2(fbm2(qh * 1.3 + vec2(t * 0.045, 3.0)), fbm2(qh * 1.3 + vec2(7.0, -t * 0.04)));
    vec2 qw = qv + woge * 0.34;
    vec2 qz = qh + woge * 0.22;
    float l2 = dot(qw, qw);

    // hinten: zwei weiche Nebelschleier (Tiefe)
    float h1 = schleier(qh, t * 0.07, 1.7, 1.0, 1.3, 1.2, t * 0.040);
    float h2 = schleier(qh * 1.08, -t * 0.06 + 2.0, 6.3, 1.15, 1.5, -1.5, t * 0.035 + 9.0);
    licht += PETROL * 0.42 * h1 * raumH * ruhe;
    licht += mix(VIOLETT, BLAU, 0.3) * 0.40 * h2 * raumH * ruhe;

    // hinten: breite, weiche Bänder
    float b1 = seide(dreh(t * 0.10 + 0.4) * qz, 0.50, t * 0.23, 0.30, 2.1, 1.6);
    float b2 = seide(dreh(-t * 0.08 + 2.3) * qz, 0.46, -t * 0.19 + 2.0, 0.34, 1.8, 1.8);
    licht += PETROL * 0.70 * b1 * raumH * ruhe;
    licht += VIOLETT_T * 0.62 * b2 * raumH * ruhe;

    // Mitte
    float m1 = seide(dreh(t * 0.15 + 1.2 + 0.5 * l2) * qw, 0.30, t * 0.31 + 1.0, 0.36, 2.6, 5.0);
    float m2 = seide(dreh(-t * 0.13 + 3.6 - 0.6 * l2) * qw, 0.27, -t * 0.27 + 4.0, 0.33, 2.9, 6.0);
    float m3 = seide(dreh(t * 0.11 + 5.0 + 0.4 * l2) * qw, 0.24, t * 0.25 + 7.0, 0.40, 2.3, 5.0);
    licht += TUERKIS * 0.80 * m1 * raum * ruhe;
    licht += VIOLETT_T * 0.85 * m2 * raum * ruhe;
    licht += mix(PETROL, BLAU, 0.45) * 0.70 * m3 * raum * ruhe;

    // vorne: schmale, scharfe Bänder
    float v1 = seide(dreh(t * 0.21 + 2.4 + 0.8 * l2) * qw, 0.15, t * 0.42 + 3.0, 0.40, 3.3, 22.0);
    float v2 = seide(dreh(-t * 0.18 + 0.8 - 0.9 * l2) * qw, 0.13, -t * 0.38 + 5.5, 0.37, 3.6, 28.0);
    float g1 = seide(dreh(t * 0.16 + 4.2 + 0.6 * l2) * qw, 0.16, t * 0.33 + 0.5, 0.44, 2.8, 14.0);
    licht += mix(TUERKIS, vec3(1.0), 0.12) * 0.95 * v1 * raum;
    licht += mix(VIOLETT_T, vec3(1.0), 0.10) * 0.90 * v2 * raum;
    licht += GOLD_T * 0.85 * g1 * raum;

    // spricht: ein zusätzliches, lebhaftes Schimmern
    if (u_sp > 0.001) {
      float s1 = seide(dreh(t * 0.55 + 1.0 * l2) * qw, 0.16, t * 1.6, 0.42 + 0.1 * stimme, 3.4, 16.0);
      float s2 = seide(dreh(-t * 0.47 + 2.0 - 1.0 * l2) * qw, 0.14, -t * 1.3 + 3.0, 0.40, 3.0, 20.0);
      licht += mix(TUERKIS, WARM, 0.45) * 0.46 * s1 * raum * u_sp * (0.4 + 0.6 * stimme);
      licht += mix(GOLD, WARM, 0.3) * 0.30 * s2 * raum * u_sp * (0.4 + 0.6 * stimme);
    }
    // denkt: schnell drehende, eng gewickelte Bänder (überblendet, keine Sprünge)
    if (u_dk > 0.001) {
      float k1 = seide(dreh(t * 1.25 + 2.6 * l2) * qw, 0.15, t * 0.9, 0.30, 3.6, 18.0);
      float k2 = seide(dreh(t * 1.7 + 2.0 + 3.2 * l2) * qw, 0.12, t * 1.1 + 2.0, 0.26, 4.2, 26.0);
      float k3 = seide(dreh(-t * 0.95 + 4.0 - 2.4 * l2) * qw, 0.14, -t * 0.8 + 5.0, 0.28, 3.2, 20.0);
      licht += TUERKIS * 0.85 * k1 * raum * u_dk;
      licht += mix(VIOLETT, vec3(1.0), 0.15) * 0.72 * k2 * raum * u_dk;
      licht += mix(PETROL, BLAU, 0.4) * 0.60 * k3 * raum * u_dk;
    }
    licht *= hell;

    // ── Kern: warmweisse Glocke, die atmet ───────────────────────────────────
    float kr = length(p / R / (0.75 + 0.25 * z));
    float kg = 0.135 * (1.0 + 0.07 * (atem - 0.5) * 2.0 + 0.30 * stimme - 0.12 * u_dk);
    float kern = exp(-kr * kr / (kg * kg));
    float hof = exp(-kr * kr / (kg * kg * 9.0));
    float kstark = 0.80 + 0.10 * atem + 0.55 * stimme + 0.2 * u_dk;
    licht += WARM * kern * 2.3 * kstark;
    licht += mix(TUERKIS, WARM, 0.45) * hof * 0.30 * kstark;
    // sanfte Grundfüllung, damit die Blase nie leer wirkt
    licht += mix(PETROL, VIOLETT, 0.5 + 0.5 * sin(ang + t * 0.2)) * 0.05 * raumH;
  }

  // weiche Tonwertkurve: nichts brennt aus, nur der innerste Kern wird fast weiss
  licht = 1.0 - exp(-licht * 1.25);
  float grau = dot(licht, vec3(0.30, 0.55, 0.15));
  licht = max(mix(vec3(grau), licht, 1.32), 0.0);   // Sättigung zurückholen, die die Kurve nimmt
  licht *= innen;

  // ── Glas ───────────────────────────────────────────────────────────────────
  vec3 glas = vec3(0.0);
  float kante = 0.0;
  if (rr < 1.05) {
    float fres = pow(1.0 - z, 3.2);
    // Seifenfilm-Farbsaum entlang der Kante
    vec3 saum = 0.5 + 0.5 * cos(TAU * (vec3(0.0, 0.33, 0.67) + ang / TAU + rr * 1.6 + t * 0.03));
    saum = mix(vec3(0.70, 0.95, 1.0), saum, 0.34);
    glas += saum * fres * 0.34;
    // feine helle Kante (zwei Linien: aussen hell, innen zart)
    float lb = max(0.0055, u_px * 1.2);
    float lin = exp(-pow((d + lb * 1.3) / lb, 2.0));
    float lin2 = exp(-pow((d + 0.05) / 0.028, 2.0));
    float seite = 0.55 + 0.45 * dot(n, normalize(vec2(-0.6, 0.8)));       // oben links heller
    float gegen = pow(max(0.0, dot(n, normalize(vec2(0.62, -0.78)))), 3.0); // Gegenlicht unten rechts
    glas += vec3(0.86, 0.98, 1.0) * lin * (0.22 + 0.62 * seite * seite);
    glas += saum * lin2 * (0.08 + 0.3 * gegen);
    kante = lin * (0.4 + 0.6 * seite);
    // Spiegelung oben links: weiches, gebogenes Fenster + feiner Glanzpunkt
    float zuLicht = dot(n, normalize(vec2(-0.62, 0.78)));
    float bog = exp(-pow((len - 0.80 * R) / 0.055, 2.0)) * smoothstep(0.80, 0.985, zuLicht);
    glas += vec3(0.92, 0.985, 1.0) * bog * 0.30;
    vec2 gp = p - vec2(-0.40, 0.48);
    float glanz = exp(-dot(gp, gp) / 0.0011);
    float glanzW = exp(-dot(gp, gp) / 0.012);
    glas += vec3(1.0) * glanz * 0.85 + vec3(0.85, 0.97, 1.0) * glanzW * 0.10;
    // kleiner zweiter Reflex unten rechts
    vec2 gp2 = p - vec2(0.50, -0.60);
    glas += vec3(0.8, 0.9, 1.0) * exp(-dot(gp2, gp2) / 0.012) * 0.10;
    glas *= innen;
  }

  // ── denkt: feiner umlaufender Lichtpunkt mit Schweif ───────────────────────
  vec3 punkt = vec3(0.0);
  if (u_dk > 0.001) {
    float pw = t * 2.3;
    float da = mod(pw - ang, TAU);           // Winkel hinter dem Punkt
    float schweif = exp(-da * 1.9);
    float bahn = exp(-pow((len - (R + 0.085)) / 0.016, 2.0));
    vec2 pp = (R + 0.085) * vec2(cos(pw), sin(pw));
    float kopf = exp(-dot(p - pp, p - pp) / 0.0012);
    float kopfW = exp(-dot(p - pp, p - pp) / 0.014);
    punkt = (mix(TUERKIS, vec3(1.0), 0.3) * bahn * schweif * 0.55 + vec3(1.0, 0.99, 0.95) * kopf * 0.95 + TUERKIS * kopfW * 0.3) * u_dk;
  }

  // ── Lichthof ausserhalb ────────────────────────────────────────────────────
  float aussen = max(d, 0.0);
  float hofA = exp(-aussen * 3.4), hofB = exp(-aussen * 1.25);
  float rand = smoothstep(${AUSDEHNUNG.toFixed(2)}, 1.55, len); // sauber auf null bis zum Quadratrand
  float hofStark = (0.80 + 0.14 * atem + 0.5 * stimme + 0.2 * u_dk);
  vec3 hofF = (mix(TUERKIS, PETROL, 0.5) * hofA * 0.24 + mix(PETROL, BLAU, 0.6) * hofB * 0.12) * hofStark * rand * rand;
  hofF *= (1.0 - innen);
  // direkt an der Kante ein schmaler Schein
  hofF += TUERKIS * exp(-aussen * 22.0) * 0.14 * (1.0 - innen);

  // ── Zusammensetzen (vormultipliziert) ──────────────────────────────────────
  // Die Blase dunkelt den Hintergrund leicht ab (klares, getöntes Glas) — so steht das Licht auch vor Hellem.
  float tonA = innen * (0.32 + 0.28 * pow(1.0 - z, 1.5));
  vec3 tonF = vec3(0.012, 0.045, 0.062);
  vec3 farbe = tonF * tonA + licht + glas + punkt + hofF;
  float lum = dot(licht + glas, vec3(0.30, 0.55, 0.15));
  float a = 1.0 - (1.0 - tonA) * (1.0 - clamp(lum * 0.85, 0.0, 1.0));
  a = max(a, dot(hofF + punkt, vec3(0.333)) * 0.55);

  // feines Dreiecks-Rauschen gegen Banding (deterministisch je Bildpunkt und Zeit)
  vec2 fc = gl_FragCoord.xy + fract(t * 7.31) * vec2(37.0, 17.0);
  float r1 = hash12(fc), r2 = hash12(fc + 71.7);
  float dith = (r1 + r2 - 1.0) / 255.0;
  float sichtbar = step(0.0005, a + farbe.r + farbe.g + farbe.b);
  farbe = max(farbe + dith * sichtbar, 0.0);
  a = clamp(a + dith * 0.5 * sichtbar, 0.0, 1.0);

  gl_FragColor = vec4(min(farbe, vec3(1.0)), a) * u_alpha;
}`;

const LEER = Object.freeze({ bereit: false, zeichne() {} });

export function erzeugeLicht(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return LEER;
  const wahl = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' };
  let gl = null;
  try { gl = canvas.getContext('webgl2', wahl) || canvas.getContext('webgl', wahl) || canvas.getContext('experimental-webgl', wahl); } catch { gl = null; }
  if (!gl) return LEER;

  const baue = (art, quelle) => {
    const s = gl.createShader(art);
    gl.shaderSource(s, quelle); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { grund = String(gl.getShaderInfoLog(s) || 'Shader'); gl.deleteShader(s); return null; }
    return s;
  };
  let prog = null, ort = null, puffer = null, grund = '';
  const einrichten = () => {
    const vs = baue(gl.VERTEX_SHADER, VS), fs = baue(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'a_ecke');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    ort = {};
    for (const n of ['u_mitte', 'u_halb', 'u_t', 'u_sp', 'u_dk', 'u_alpha', 'u_px']) ort[n] = gl.getUniformLocation(prog, n);
    puffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, puffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    return true;
  };
  let ok = false;
  try { ok = einrichten(); } catch { ok = false; }
  if (!ok) return { bereit: false, zeichne() {}, grund };

  const ergebnis = { bereit: true, zeichne };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ergebnis.bereit = false; });
  canvas.addEventListener('webglcontextrestored', () => { try { ergebnis.bereit = einrichten(); } catch { ergebnis.bereit = false; } });

  const kl = v => (v > 1 ? 1 : v > 0 ? v : 0);

  function zeichne({ x = 800, y = 450, r = 100, zeit = 0, sprech = 0, denkt = 0, alpha = 1 } = {}) {
    if (!ergebnis.bereit || gl.isContextLost()) return;
    const B = canvas.width, H = canvas.height;
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, B, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    alpha = kl(alpha);
    if (!(alpha > 0) || !(r > 0) || !B || !H) return;
    const sx = B / LOGISCH_B, sy = H / LOGISCH_H;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, puffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    // nur im Quadrat um die Figur zeichnen
    const hx = r * AUSDEHNUNG * sx, hy = r * AUSDEHNUNG * sy;
    const px = x * sx, py = H - y * sy;
    const x0 = Math.max(0, Math.floor(px - hx)), y0 = Math.max(0, Math.floor(py - hy));
    const x1 = Math.min(B, Math.ceil(px + hx)), y1 = Math.min(H, Math.ceil(py + hy));
    if (x1 <= x0 || y1 <= y0) return;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x0, y0, x1 - x0, y1 - y0);
    gl.uniform2f(ort.u_mitte, (px / B) * 2 - 1, (py / H) * 2 - 1);
    gl.uniform2f(ort.u_halb, (hx / B) * 2, (hy / H) * 2);
    // Zeit in einem Bereich halten, in dem float32 genau bleibt (Periode gross genug, um nicht aufzufallen)
    gl.uniform1f(ort.u_t, zeit % 3600);
    gl.uniform1f(ort.u_sp, kl(sprech));
    gl.uniform1f(ort.u_dk, kl(denkt));
    gl.uniform1f(ort.u_alpha, alpha);
    gl.uniform1f(ort.u_px, 1 / (r * Math.min(sx, sy)));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.SCISSOR_TEST);
  }
  return ergebnis;
}
