// ─── MAKE OS — Welt: die Shader der Erde (GLSL ES 1.00 — läuft in WebGL 2 und WebGL 1; 18.12.2026 · Vision Control F3a) ───
// Vorlage ist der Entwurf (prototype/vision-control/index.html, „Die echte Erde“): Tagseite, Nachtlichter, Sonnenglanz auf dem Meer,
// berechnete Wolken mit Schatten, Dämmerung, Lufthülle am Rand, Lichthof um die Kugel. Anders als dort:
//   · Die Wolken werden nicht je Bildpunkt gerechnet, sondern einmal je Sekunde in ein kleines Rundbild (WOLKEN_*) und dann nur noch
//     gelesen — das Wandern übernimmt eine Verschiebung. So bleibt die Erde auch auf einem 4K-Schirm flüssig. Gespeichert wird der
//     rohe Rauschwert; die Kante der Wolke entsteht erst je Bildpunkt (bleibt scharf, auch stark vergrößert).
//   · Der Rand der Kugel wird je Bildpunkt geglättet (Abstand zum Mittelpunkt) — keine Treppen, kein teures Kantenglätten der Leinwand.
// Die Zahlen hier sind NATURFARBEN (Meer, Himmel, Sonnenlicht, Stadtlicht) — keine Farben der Oberfläche; Design-Token gelten für
// Orte und Bögen (WELT in lib/make-one/design.ts), nicht für das Bild der Erde.

/** Rauschen auf der Kugel (Wert-Rauschen aus einem Streuwert) — für das Wolkenbild und die feine Körnung. */
const RAUSCHEN = `
float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float rau(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`;

/** Kugel: Ort im Erd-Rahmen (Einheitsvektor) + Bildkoordinate; die Kamera ist flach (Mittelpunkt und Radius in Gerätepixeln). */
export const KUGEL_ECKEN = `
attribute vec3 aOrt; attribute vec2 aUv;
uniform mat3 uDreh; uniform vec2 uMitte; uniform float uRadius; uniform vec2 uFlaeche;
varying vec2 vUv; varying vec3 vP;
void main(){
  vec3 n = uDreh * aOrt; vUv = aUv; vP = aOrt;
  vec2 px = uMitte + vec2(n.x, -n.y) * (uRadius + 1.5);
  gl_Position = vec4(px.x / uFlaeche.x * 2.0 - 1.0, 1.0 - px.y / uFlaeche.y * 2.0, 0.0, 1.0);
}`;

export const KUGEL_FLAECHEN = `
precision highp float;
uniform sampler2D uTag, uNacht, uWolken;
uniform float uAlpha, uWolkenDreh, uWolkenAn, uRadius, uSchritt; uniform vec3 uSonne; uniform vec2 uMitte, uFlaeche;
varying vec2 vUv; varying vec3 vP;
${RAUSCHEN}
void main(){
  // Normale aus dem Bildpunkt (flache Kamera): genau, auch am Rand.
  vec2 p = (vec2(gl_FragCoord.x, uFlaeche.y - gl_FragCoord.y) - uMitte) / uRadius; p.y = -p.y;
  float rr = dot(p, p);
  vec3 N = vec3(p, sqrt(max(1.0 - rr, 0.0)));
  if (rr > 1.0) N = vec3(normalize(p), 0.0);
  float kante = clamp((1.0 - sqrt(rr)) * uRadius + 0.5, 0.0, 1.0);
  float ndl = dot(N, uSonne); float hell = smoothstep(-0.16, 0.30, ndl);
  vec3 t = texture2D(uTag, vUv).rgb;
  float wasser = smoothstep(0.0, 0.07, t.b - max(t.r, t.g));
  // Gelände: Helligkeit als Höhe, daraus eine leichte Schattierung
  vec2 e = vec2(uSchritt, 0.0);
  float hx = dot(texture2D(uTag, vUv + e).rgb - texture2D(uTag, vUv - e).rgb, vec3(0.33));
  float relief = 1.0 + clamp(-hx * 5.0, -0.22, 0.28) * (1.0 - wasser) * hell;
  vec3 tagF = pow(t, vec3(0.92)) * (0.30 + 1.05 * max(ndl, 0.0)) * relief;
  tagF = mix(tagF, tagF * vec3(0.78, 0.95, 1.18), wasser * 0.5);
  // Sonnenglanz auf dem Meer
  vec3 H = normalize(uSonne + vec3(0.0, 0.0, 1.0)); float nh = max(dot(N, H), 0.0);
  tagF += vec3(1.0, 0.95, 0.85) * (pow(nh, 70.0) * 0.55 + pow(nh, 14.0) * 0.06) * wasser;
  // Wolken (vorgerechnet, ziehen langsam) und ihr Schatten
  vec2 wu = vec2(vUv.x + uWolkenDreh, vUv.y);
  float wo = texture2D(uWolken, wu).r;
  // Feine Körnung je Bildpunkt (wandert mit): hält die Wolkenränder auch nah heran lebendig; aus der Ferne ausgeblendet (kein Flimmern).
  float wd = -uWolkenDreh * 6.28318530718; vec3 qd = vec3(vP.x * cos(wd) - vP.z * sin(wd), vP.y, vP.x * sin(wd) + vP.z * cos(wd));
  float nah = smoothstep(180.0, 520.0, uRadius);
  if (nah > 0.0) wo += ((rau(qd * 41.0) - 0.5) * 0.085 + (rau(qd * 97.0 + 3.1) - 0.5) * 0.05 * smoothstep(420.0, 1100.0, uRadius)) * nah * smoothstep(0.36, 0.52, wo);
  float guertel = 0.55 + 0.45 * smoothstep(0.2, 0.9, abs(vP.y) + 0.35);
  float wolke = smoothstep(0.50, 0.74, wo) * guertel * uWolkenAn;
  float schatten = smoothstep(0.50, 0.74, texture2D(uWolken, wu + vec2(-0.0022, 0.0014)).r) * uWolkenAn;
  tagF *= 1.0 - 0.30 * schatten * (1.0 - wolke);
  tagF = mix(tagF, vec3(1.0) * (0.22 + 0.95 * max(ndl, 0.0)), wolke * 0.86);
  // Nachtseite: Stadtlichter, unter Wolken gedämpft
  // (das Nachtbild trägt einen schwachen Grundton des Landes — abgezogen, damit nur die Lichter leuchten; das Land bleibt als Mondlicht-Ahnung)
  float lichter = max(texture2D(uNacht, vUv).r - 0.075, 0.0) * 1.08;
  vec3 nachtF = t * vec3(0.030, 0.040, 0.058) + vec3(1.0, 0.80, 0.52) * pow(lichter, 1.2) * 2.9 * (1.0 - wolke * 0.75) + vec3(0.02, 0.03, 0.05) * wolke;
  vec3 f = mix(nachtF, tagF, hell);
  // Dämmerung und Lufthülle am Rand
  float daemmer = smoothstep(-0.16, 0.05, ndl) * (1.0 - smoothstep(0.05, 0.34, ndl)); f += vec3(0.85, 0.42, 0.20) * daemmer * 0.10;
  float rand = pow(1.0 - N.z, 3.2); f = mix(f, vec3(0.42, 0.72, 1.0), rand * (0.22 + 0.62 * hell)); f += vec3(0.10, 0.32, 0.95) * pow(1.0 - N.z, 6.0) * 0.55;
  float a = uAlpha * kante;
  gl_FragColor = vec4(f * a, a);
}`;

/** Ein Rechteck in Gerätepixeln (Lichthof) bzw. über die ganze Fläche (Wolkenbild): Ecken 0 … 1. */
export const RECHTECK_ECKEN = `
attribute vec2 aEcke;
uniform vec2 uMitte, uFlaeche; uniform float uHalb;
varying vec2 vEcke;
void main(){
  vEcke = aEcke;
  vec2 px = uMitte + (aEcke * 2.0 - 1.0) * uHalb;
  gl_Position = vec4(px.x / uFlaeche.x * 2.0 - 1.0, 1.0 - px.y / uFlaeche.y * 2.0, 0.0, 1.0);
}`;

/** Lichthof: das Leuchten der Lufthülle um die Kugel, zur Sonne hin heller. */
export const HOF_WEITE = 1.7;
export const HOF_FLAECHEN = `
precision highp float;
uniform float uAlpha, uRadius; uniform vec2 uSonne, uMitte, uFlaeche;
void main(){
  vec2 p = (vec2(gl_FragCoord.x, uFlaeche.y - gl_FragCoord.y) - uMitte) / uRadius; p.y = -p.y;
  float d = length(p);
  // Der Hof reicht einen Bildpunkt unter den geglätteten Rand der Kugel — sonst bliebe dort eine dunkle Naht.
  float aussen = clamp((d - 1.0) * uRadius + 1.5, 0.0, 1.0);
  if (aussen <= 0.0) discard;
  float h = max(d - 1.0, 0.0);
  float a = exp(-h * 9.0) * 0.85 + exp(-h * 2.6) * 0.16;
  a *= 1.0 - smoothstep(${(HOF_WEITE - 0.25).toFixed(2)}, ${HOF_WEITE.toFixed(2)}, d);
  float seite = 0.42 + 0.58 * smoothstep(-0.5, 0.9, dot(normalize(p), uSonne));
  float s = a * seite * uAlpha * aussen;
  gl_FragColor = vec4(mix(vec3(0.20, 0.42, 1.0), vec3(0.50, 0.82, 1.0), exp(-h * 14.0)) * s, s * 0.6);
}`;

export const WOLKEN_ECKEN = `
attribute vec2 aEcke; varying vec2 vEcke;
void main(){ vEcke = aEcke; gl_Position = vec4(aEcke * 2.0 - 1.0, 0.0, 1.0); }`;

/** Das Rundbild der Wolken (Länge × Breite): Rauschen auf der Kugel gerechnet — keine Naht, keine Verzerrung an den Polen. */
export const WOLKEN_FLAECHEN = `
precision highp float;
uniform float uZeit; varying vec2 vEcke;
${RAUSCHEN}
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 7; i++) { s += a * rau(p); p = p * 2.03 + vec3(11.3, 7.1, 3.7); a *= 0.5; } return s; }
void main(){
  // Unten im Puffer = Zeile 0 des Bildes = Norden (so liest die Kugel mit derselben Bildkoordinate wie die Fotos).
  float lon = (vEcke.x - 0.5) * 6.28318530718, lat = (0.5 - vEcke.y) * 3.14159265359;
  vec3 q = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
  float wo = fbm(q * 3.2 + vec3(0.0, uZeit * 0.004, 0.0)); wo = mix(wo, fbm(q * 7.5 + 4.0), 0.35);
  gl_FragColor = vec4(wo, wo, wo, 1.0);
}`;

export const KUGEL_UNIFORMS = ['uDreh', 'uMitte', 'uRadius', 'uFlaeche', 'uTag', 'uNacht', 'uWolken', 'uAlpha', 'uWolkenDreh', 'uWolkenAn', 'uSchritt', 'uSonne'] as const;
export const HOF_UNIFORMS = ['uMitte', 'uFlaeche', 'uHalb', 'uAlpha', 'uRadius', 'uSonne'] as const;
