// ─── MAKE OS — Welt: die Shader der Erde (GLSL ES 1.00 — läuft in WebGL 2 und WebGL 1; 18.12.2026 · Vision Control F3a, 22.12. „4K“) ───
// Ein kleines physikalisch gedachtes Bild (Vorlage: der Entwurf in prototype/vision-control, seit 22.12. deutlich näher an echten Aufnahmen):
//   · Gerechnet wird im LINEAREN Licht: Fotos werden beim Lesen aus sRGB umgerechnet, am Ende ACES-Tonemapping und zurück nach sRGB
//     (plus ein Hauch Rauschen gegen Stufen im Verlauf). So brennen Sonnenglanz und Wolken nicht aus, und die Nacht bleibt tief.
//   · Gelände aus Daten statt aus der Farbe: Normalkarte (Neigung nach Ost/Nord aus den GEBCO-Höhen) und Wassermaske (GEBCO-Tiefen) im
//     Bild `gelaende` (R/G/B, scripts/welt-texturen.mjs). Bis es geladen ist, raten wir das Wasser wie früher aus der Farbe.
//   · Meer: Fresnel nach Schlick — Glanz der Sonne und Spiegelung des Himmels NUR über Wasser, am Rand stärker.
//   · Sonnenlicht durch die Lufthülle: je flacher die Sonne, desto länger der Weg — rotes Licht kommt durch, blaues nicht (rötlicher
//     Terminator). Lufthülle als einfache Rayleigh/Mie-Näherung: blauer Rand, warmer Saum an der Dämmerung, Vorwärtsschein bei Gegenlicht.
//   · Wolken: das NASA-Wolkenbild als Grobstruktur + Rauschen als Feinkorn, vorgerechnet in ein Rundbild (selten aufgefrischt, s. Motor);
//     ihr Schatten fällt entlang der Sonnenrichtung (lang an der Dämmerung, kurz mittags).
//   · Nachtlichter kommen grau (Black Marble) und werden hier warm getönt — Natrium-Orange, im hellen Kern weißer.
//   · Der Rand der Kugel wird je Bildpunkt geglättet (Abstand zum Mittelpunkt) — keine Treppen, kein teures Kantenglätten der Leinwand.
// Die Zahlen hier sind NATURFARBEN (Meer, Himmel, Sonnenlicht, Stadtlicht) — keine Farben der Oberfläche; Design-Token gelten für
// Orte und Bögen (WELT in lib/make-one/design.ts), nicht für das Bild der Erde.

/** Rauschen auf der Kugel (Wert-Rauschen aus einem Streuwert) — für das Wolkenbild und die feine Körnung. */
const RAUSCHEN = `
float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float rau(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`;

/** Licht: sRGB ↔ linear, ACES-Tonemapping (Narkowicz), Durchlass der Lufthülle, Streuung (Rayleigh-Farbe, Henyey-Greenstein für Mie). */
const LICHT = `
vec3 linear(vec3 c){ return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 ausgabe(vec3 c, vec2 px){
  c = sqrt(aces(c * 1.08));
  // Ein Hauch Rauschen (± ½ Stufe) gegen Bänder in den weichen Verläufen der Lufthülle.
  return c + (fract(sin(dot(px, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
}
// Weg durch die Lufthülle bei Sonnenhöhe mu (cos des Zenitwinkels): flach = lang. Rot kommt durch, Blau wird gestreut.
const vec3 RAYLEIGH = vec3(0.16, 0.42, 1.10);
vec3 durchlass(float mu){ float m = 1.0 / max(mu + 0.12, 0.035); return exp(-RAYLEIGH * max(m - 0.893, 0.0) * 0.22); }
float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5)); }
const vec3 HIMMEL = vec3(0.20, 0.45, 1.0);
const vec3 ABENDROT = vec3(1.0, 0.42, 0.13);
// Licht, das die Luft an einer Stelle mit Sonnenhöhe mu zum Betrachter streut: blauer Tag (Rayleigh), ein schmaler warmer Saum an der
// Dämmerung (dort, wo nur noch das rote, flach durchgehende Licht ankommt), Vorwärtsschein im Gegenlicht (Mie, gS = -Sonne.z).
vec3 luftStreu(float mu, float gS, float mie, float saumK){
  float tag = smoothstep(-0.06, 0.35, mu);
  float saum = exp(-pow((mu - 0.01) / 0.11, 2.0));
  vec3 warm = ABENDROT * saum * saumK;
  return HIMMEL * tag * 1.6 + warm + mix(vec3(1.0, 0.92, 0.82), ABENDROT, 1.0 - tag) * hg(gS, 0.74) * mie * smoothstep(-0.25, 0.10, mu);
}`;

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
uniform sampler2D uTag, uNacht, uWolken, uGelaende;
uniform mat3 uDreh;
uniform float uAlpha, uWolkenDreh, uWolkenAn, uRadius, uGelaendeAn; uniform vec3 uSonne; uniform vec2 uMitte, uFlaeche;
varying vec2 vUv; varying vec3 vP;
${RAUSCHEN}
${LICHT}
void main(){
  // Normale aus dem Bildpunkt (flache Kamera): genau, auch am Rand.
  vec2 p = (vec2(gl_FragCoord.x, uFlaeche.y - gl_FragCoord.y) - uMitte) / uRadius; p.y = -p.y;
  float rr = dot(p, p);
  vec3 N = vec3(p, sqrt(max(1.0 - rr, 0.0)));
  if (rr > 1.0) N = vec3(normalize(p), 0.0);
  float kante = clamp((1.0 - sqrt(rr)) * uRadius + 0.5, 0.0, 1.0);
  vec3 S = uSonne;
  float ndl = dot(N, S);
  float tag = smoothstep(-0.14, 0.10, ndl);
  // Rahmen der Oberfläche im Erd-Rahmen: Ost und Nord am Punkt (für Normalkarte und Wolkenschatten).
  vec3 Pe = normalize(vP);
  vec3 ostE = normalize(vec3(Pe.z, 0.0, -Pe.x) + vec3(1e-6, 0.0, 0.0));
  vec3 nordE = cross(Pe, ostE);
  // Sonne im Erd-Rahmen (uDreh ist eine Drehung: zurück = transponiert).
  vec3 Se = vec3(dot(uDreh[0], S), dot(uDreh[1], S), dot(uDreh[2], S));

  vec3 roh = texture2D(uTag, vUv).rgb;
  vec3 albedo = linear(roh);
  vec3 gel = texture2D(uGelaende, vUv).rgb;
  float geraten = smoothstep(0.0, 0.07, roh.b - max(roh.r, roh.g));
  float wasser = mix(geraten, smoothstep(0.2, 0.8, gel.b), uGelaendeAn);
  // Normalkarte nur an Land: Neigung nach Ost/Nord, z aus der Länge.
  vec2 neig = (gel.rg * 2.0 - 1.0) * uGelaendeAn * (1.0 - wasser);
  vec3 Nl = normalize(N * sqrt(max(1.0 - dot(neig, neig), 0.0)) + (uDreh * ostE) * neig.x + (uDreh * nordE) * neig.y);

  // Sonnenlicht, das hier ankommt (durch die Lufthülle gefärbt).
  vec3 sonne = durchlass(ndl) * 3.1;
  float schattenGrenze = smoothstep(-0.10, 0.06, ndl);
  vec3 himmelLicht = HIMMEL * 0.05 * smoothstep(-0.25, 0.35, ndl);
  vec3 f = albedo * (sonne * max(dot(Nl, S), 0.0) * schattenGrenze + himmelLicht);
  // Meer: Fresnel (Schlick, F0 = 0,02) — Sonnenglanz (scharf + breit) und gespiegelter Himmel, nur über Wasser.
  vec3 V = vec3(0.0, 0.0, 1.0), H = normalize(S + V);
  float nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
  float Fh = 0.02 + 0.98 * pow(1.0 - vh, 5.0), Fv = 0.02 + 0.98 * pow(1.0 - max(N.z, 0.0), 5.0);
  vec3 glanz = sonne * (Fh * (pow(nh, 1400.0) * 60.0 + pow(nh, 160.0) * 2.4 + pow(nh, 24.0) * 0.10)) * max(ndl, 0.0);
  f += wasser * (glanz + Fv * HIMMEL * 0.35 * tag * durchlass(max(ndl, 0.0)));

  // Wolken (vorgerechnet, ziehen langsam) und ihr Schatten entlang der Sonnenrichtung.
  vec2 wu = vec2(vUv.x + uWolkenDreh, vUv.y);
  float wo = texture2D(uWolken, wu).r;
  // Feine Körnung je Bildpunkt (wandert mit): hält die Wolkenränder auch nah heran lebendig; aus der Ferne ausgeblendet (kein Flimmern).
  float wd = -uWolkenDreh * 6.28318530718; vec3 qd = vec3(Pe.x * cos(wd) - Pe.z * sin(wd), Pe.y, Pe.x * sin(wd) + Pe.z * cos(wd));
  float nah = smoothstep(180.0, 520.0, uRadius);
  if (nah > 0.0) wo += ((rau(qd * 61.0) - 0.5) * 0.16 + (rau(qd * 151.0 + 3.1) - 0.5) * 0.10 * smoothstep(420.0, 1100.0, uRadius)) * nah * 4.0 * wo * (1.0 - wo);
  float wolke = smoothstep(0.06, 0.82, wo) * uWolkenAn;
  vec3 sonneTan = Se - Pe * dot(Se, Pe);
  float hoch = 0.0045 / max(dot(Se, Pe), 0.22);
  // (am Pol wird ein Schritt nach Ost im Rundbild beliebig groß — dort läuft der Versatz aus, sonst gäbe es einen Strahlenkranz)
  float breiteCos = max(length(Pe.xz), 0.2);
  vec2 versatz = vec2(dot(sonneTan, ostE) / (6.28318530718 * breiteCos), -dot(sonneTan, nordE) / 3.14159265359) * hoch * (1.0 - smoothstep(0.88, 0.97, abs(Pe.y)));
  float schatten = smoothstep(0.06, 0.82, texture2D(uWolken, wu + versatz).r) * uWolkenAn;
  f *= 1.0 - 0.55 * schatten * (1.0 - wolke) * schattenGrenze;
  // Wolken streuen das Licht weich (leicht „umgewickelt“ bis hinter den Terminator).
  vec3 wolkeF = vec3(0.92) * (sonne * clamp(ndl * 0.85 + 0.15, 0.0, 1.0) * smoothstep(-0.16, 0.04, ndl) + HIMMEL * 0.06 * tag);
  f = mix(f, wolkeF, wolke);

  // Nachtseite: Stadtlichter warm, im hellen Kern weißer; unter Wolken gedämpft. Land als Ahnung im Mondlicht.
  float L = max(texture2D(uNacht, vUv).r - 0.035, 0.0) / 0.965;
  vec3 stadt = mix(vec3(1.0, 0.50, 0.17), vec3(1.0, 0.82, 0.58), smoothstep(0.35, 0.95, L)) * (linear(vec3(L)) * 3.2 + L * 0.10);
  float nacht = 1.0 - smoothstep(-0.18, 0.06, ndl);
  f += (stadt * (1.0 - wolke * 0.8) + albedo * vec3(0.010, 0.014, 0.022) + vec3(0.002, 0.003, 0.005) * wolke) * nacht;

  // Lufthülle über der Scheibe: Weg durch die Luft wächst zum Rand; beleuchtet, wo die Luft Sonne hat (dort mit dem Durchlass gefärbt).
  float weg = 1.0 / max(N.z, 0.035);
  float dichte = 1.0 - exp(-0.055 * weg);
  f = f * exp(-dichte * RAYLEIGH * 0.35) + luftStreu(ndl, -S.z, 3.0, 0.10) * dichte * 1.4;

  float a = uAlpha * kante;
  gl_FragColor = vec4(ausgabe(f, gl_FragCoord.xy) * a, a);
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

/** Lichthof: die Lufthülle über dem Rand — blau, wo die Luft Sonne hat, warm am Terminator, hell im Gegenlicht (Mie-Vorwärtsschein). */
export const HOF_WEITE = 1.7;
export const HOF_FLAECHEN = `
precision highp float;
uniform float uAlpha, uRadius; uniform vec3 uSonne; uniform vec2 uMitte, uFlaeche;
${LICHT}
void main(){
  vec2 p = (vec2(gl_FragCoord.x, uFlaeche.y - gl_FragCoord.y) - uMitte) / uRadius; p.y = -p.y;
  float d = length(p);
  // Der Hof reicht einen Bildpunkt unter den geglätteten Rand der Kugel — sonst bliebe dort eine dunkle Naht.
  float aussen = clamp((d - 1.0) * uRadius + 1.5, 0.0, 1.0);
  if (aussen <= 0.0) discard;
  float h = max(d - 1.0, 0.0);
  // Dichte nimmt mit der Höhe rasch ab (dünne Schicht) + ein leiser weiter Schein.
  float dichte = exp(-h * 38.0) * 1.0 + exp(-h * 9.0) * 0.07;
  dichte *= 1.0 - smoothstep(${(HOF_WEITE - 0.25).toFixed(2)}, ${HOF_WEITE.toFixed(2)}, d);
  vec3 n = vec3(p / max(d, 1e-4), 0.0);
  float mu = dot(n, uSonne);
  vec3 c = ausgabe(luftStreu(mu, -uSonne.z, 4.5, 0.35) * dichte * 1.1, gl_FragCoord.xy);
  float s = uAlpha * aussen * clamp(max(c.r, max(c.g, c.b)) * 1.4, 0.0, 1.0);
  gl_FragColor = vec4(c * uAlpha * aussen, s * 0.6);
}`;

export const WOLKEN_ECKEN = `
attribute vec2 aEcke; varying vec2 vEcke;
void main(){ vEcke = aEcke; gl_Position = vec4(aEcke * 2.0 - 1.0, 0.0, 1.0); }`;

/**
 * Das Rundbild der Wolken (Länge × Breite): das NASA-Wolkenbild (`uFoto`, Grobstruktur) leicht verwirbelt und mit Rauschen auf der Kugel
 * verfeinert — keine Naht, keine Verzerrung an den Polen. Ohne Foto (noch nicht geladen) bleibt es beim reinen Rauschen wie früher.
 * Gespeichert wird die Bedeckung 0 … 1; die Kante entsteht erst je Bildpunkt der Kugel (bleibt scharf, auch stark vergrößert).
 */
export const WOLKEN_FLAECHEN = `
precision highp float;
uniform sampler2D uFoto; uniform float uZeit, uFotoAn; varying vec2 vEcke;
${RAUSCHEN}
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * rau(p); p = p * 2.03 + vec3(11.3, 7.1, 3.7); a *= 0.5; } return s; }
void main(){
  // Unten im Puffer = Zeile 0 des Bildes = Norden (so liest die Kugel mit derselben Bildkoordinate wie die Fotos).
  float lon = (vEcke.x - 0.5) * 6.28318530718, lat = (0.5 - vEcke.y) * 3.14159265359;
  vec3 q = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
  vec3 t = vec3(0.0, uZeit * 0.002, 0.0);
  float fein = fbm(q * 14.0 + t);
  float rauschen = smoothstep(0.50, 0.74, mix(fbm(q * 3.2 + t), fbm(q * 7.5 + 4.0), 0.35));
  // Foto: leicht verwirbelt gelesen (bricht die weiche Vergrößerung), dann mit Feinkorn moduliert — dünne Wolken bekommen Struktur.
  // (zu den Polen hin auslaufend — dort drängen sich die Spalten des Rundbilds, ein Wirbel gäbe einen Stern)
  vec2 wirbel = (vec2(rau(q * 9.0 + t), rau(q * 9.0 + 17.0 - t)) - 0.5) * vec2(0.0045, 0.009) * cos(lat) * cos(lat);
  float foto = texture2D(uFoto, vEcke + wirbel).r;
  // An den Polen drängen sich die Spalten des Fotos zu einem Stern — dort wird quer über die Länge gemittelt (Wolken bleiben, der Stern nicht).
  float pol = smoothstep(1.10, 1.40, abs(lat));
  if (pol > 0.0) {
    float summe = 0.0;
    for (int i = 0; i < 8; i++) summe += texture2D(uFoto, vec2(vEcke.x + (float(i) - 3.5) * 0.045 * pol, vEcke.y)).r;
    foto = mix(foto, summe / 8.0, pol);
    // Ganz oben hat das Foto keine Daten (schwarz) — die Kappe bekommt das Mittel des Rings bei 72° (vom Feinkorn gleich strukturiert).
    float ring = 0.0, yRing = 0.5 - sign(lat) * 0.4;
    for (int i = 0; i < 16; i++) ring += texture2D(uFoto, vec2((float(i) + 0.5) / 16.0, yRing)).r;
    foto = mix(foto, ring / 16.0 * 1.15, smoothstep(1.28, 1.45, abs(lat)));
  }
  foto = foto * foto * (3.0 - 2.0 * foto);
  float mitFoto = clamp(foto * (0.72 + 0.62 * fein) + (fein - 0.5) * 0.18 * foto, 0.0, 1.0);
  float wo = mix(rauschen, mitFoto, uFotoAn);
  gl_FragColor = vec4(wo, wo, wo, 1.0);
}`;

export const KUGEL_UNIFORMS = ['uDreh', 'uMitte', 'uRadius', 'uFlaeche', 'uTag', 'uNacht', 'uWolken', 'uGelaende', 'uGelaendeAn', 'uAlpha', 'uWolkenDreh', 'uWolkenAn', 'uSonne'] as const;
export const HOF_UNIFORMS = ['uMitte', 'uFlaeche', 'uHalb', 'uAlpha', 'uRadius', 'uSonne'] as const;
export const WOLKEN_UNIFORMS = ['uZeit', 'uFoto', 'uFotoAn'] as const;
