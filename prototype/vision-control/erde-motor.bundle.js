//#region components/os/welt/geo.ts
const RAD = Math.PI / 180;
/** Höchste Neigung der Kamera — die Pole bleiben erreichbar, ohne dass die Kugel überkippt. */
const BREITE_MAX = 85;
const klemme = (v, a, b) => Math.min(b, Math.max(a, v));
/** Länge in [−180, 180). */
const lonNorm = (l) => ((l + 180) % 360 + 360) % 360 - 180;
/** Der kurze Weg von einer Länge zur anderen (−180 … 180 Grad, über die Datumsgrenze, wenn das kürzer ist). */
const kurzerWeg = (von, nach) => lonNorm(nach - von);
const blickVoll = (b) => ({
	lon: lonNorm(b.lon),
	lat: klemme(b.lat, -85, 85),
	radius: Math.max(0, b.radius),
	x: b.x,
	y: b.y,
	alpha: klemme(b.alpha ?? 1, 0, 1)
});
function projektion(b) {
	const v = blickVoll(b), lon0 = v.lon * RAD, lat0 = v.lat * RAD;
	return {
		lon0,
		lat0,
		sl: Math.sin(lat0),
		cl: Math.cos(lat0),
		R: v.radius,
		gx: v.x,
		gy: v.y,
		a: v.alpha
	};
}
/**
* Breite/Länge → Ort auf der Fläche. `hoch` hebt den Punkt über die Oberfläche (1 = auf der Kugel; Bögen > 1).
* Ein angehobener Punkt hinter dem Horizont bleibt sichtbar, sobald er über den Rand der Scheibe ragt.
*/
function aufSchirm(P, lat, lon, hoch = 1) {
	const c = Math.cos(lat * RAD), s = Math.sin(lat * RAD), d = lon * RAD - P.lon0;
	const x = c * Math.sin(d), z0 = c * Math.cos(d);
	const y = s * P.cl - z0 * P.sl, z = s * P.sl + z0 * P.cl;
	return {
		x: P.gx + x * P.R * hoch,
		y: P.gy - y * P.R * hoch,
		z,
		vorne: z > 0 || (x * x + y * y) * hoch * hoch > 1
	};
}
/**
* Die Drehung Erd-Rahmen → Blickraum als 3 × 3 (Spalten zuerst, wie WebGL) — dieselbe Rechnung wie `aufSchirm`, damit Bild und
* Orte deckungsgleich sind. Erd-Rahmen: x = 90° Ost, y = Nordpol, z = Nullmeridian am Äquator.
*/
function drehMatrix(P) {
	const c0 = Math.cos(P.lon0), s0 = Math.sin(P.lon0);
	return new Float32Array([
		c0,
		-s0 * P.sl,
		s0 * P.cl,
		0,
		P.cl,
		P.sl,
		-s0,
		-c0 * P.sl,
		c0 * P.cl
	]);
}
function einheit(lat, lon) {
	const c = Math.cos(lat * RAD);
	return [
		c * Math.sin(lon * RAD),
		Math.sin(lat * RAD),
		c * Math.cos(lon * RAD)
	];
}
function vonEinheit(v) {
	const l = Math.hypot(v[0], v[1], v[2]) || 1;
	return [Math.asin(klemme(v[1] / l, -1, 1)) / RAD, Math.atan2(v[0], v[2]) / RAD];
}
/** Winkel zwischen zwei Orten (Bogenmaß, 0 … π). */
function winkel(a, b) {
	const p = einheit(a[0], a[1]), q = einheit(b[0], b[1]);
	return Math.acos(klemme(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1));
}
/** Punkt t (0 … 1) auf dem kürzesten Weg über die Kugel von a nach b. */
function grosskreis(a, b, t) {
	const p = einheit(a[0], a[1]), q = einheit(b[0], b[1]);
	const w = Math.acos(klemme(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1)), s = Math.sin(w);
	if (s < 1e-6) {
		if (w < 1) return [a[0], a[1]];
		const pol = [
			0,
			1,
			0
		], u = Math.PI * t, k = Math.sin(u);
		return vonEinheit([
			p[0] * Math.cos(u) + (pol[0] - p[0] * p[1]) * k,
			p[1] * Math.cos(u) + (pol[1] - p[1] * p[1]) * k,
			p[2] * Math.cos(u) + (pol[2] - p[2] * p[1]) * k
		]);
	}
	const f = Math.sin((1 - t) * w) / s, g = Math.sin(t * w) / s;
	return vonEinheit([
		p[0] * f + q[0] * g,
		p[1] * f + q[1] * g,
		p[2] * f + q[2] * g
	]);
}
/** Wie hoch ein Bogen in der Mitte abhebt (Anteil des Radius) — kurze Wege flach, weite höher. */
const bogenHub = (w) => .035 + .2 * klemme(w / Math.PI, 0, 1);
/** Höhe des Bogens an der Stelle t (1 = auf der Oberfläche). */
const bogenHoehe = (hub, t) => 1 + hub * Math.sin(Math.PI * klemme(t, 0, 1));
/** Wie viele Stücke ein Bogen braucht, damit er rund bleibt. */
const bogenStuecke = (w) => Math.round(klemme(12 + w / Math.PI * 84, 12, 96));
/** Eigenfrequenz der Feder (1/s): die Fahrt steht nach rund zwei Sekunden. */
const FAHRT_OMEGA = 3.1;
const GROESSEN = [
	"lon",
	"lat",
	"radius",
	"x",
	"y",
	"alpha"
];
const NULL_TEMPO = {
	lon: 0,
	lat: 0,
	radius: 0,
	x: 0,
	y: 0,
	alpha: 0
};
const fahrtStart = (b) => ({
	ist: blickVoll(b),
	tempo: { ...NULL_TEMPO }
});
/** Ein Schritt der Fahrt (dt in Sekunden) — exakte Lösung der kritisch gedämpften Feder, also unabhängig von der Bildrate. */
function fahrtSchritt(f, ziel, dt, omega = FAHRT_OMEGA) {
	const z = blickVoll(ziel), e = Math.exp(-omega * dt);
	const ist = { ...f.ist }, tempo = { ...f.tempo };
	for (const g of GROESSEN) {
		const d = g === "lon" ? -kurzerWeg(f.ist.lon, z.lon) : f.ist[g] - z[g];
		const hilf = (f.tempo[g] + omega * d) * dt;
		tempo[g] = (f.tempo[g] - omega * hilf) * e;
		ist[g] = (g === "lon" ? f.ist.lon - d : z[g]) + (d + hilf) * e;
	}
	ist.lon = lonNorm(ist.lon);
	ist.lat = klemme(ist.lat, -85, 85);
	ist.radius = Math.max(0, ist.radius);
	ist.alpha = klemme(ist.alpha, 0, 1);
	return {
		ist,
		tempo
	};
}
/** Ist die Fahrt angekommen? (unter einem Zehntel Pixel bzw. einem Hundertstel Grad, und ohne Schwung) */
function fahrtRuht(f, ziel) {
	const z = blickVoll(ziel);
	const grad = Math.abs(kurzerWeg(f.ist.lon, z.lon)) + Math.abs(f.ist.lat - z.lat), px = Math.abs(f.ist.radius - z.radius) + Math.abs(f.ist.x - z.x) + Math.abs(f.ist.y - z.y);
	const schwung = Math.abs(f.tempo.lon) + Math.abs(f.tempo.lat) + Math.abs(f.tempo.radius) + Math.abs(f.tempo.x) + Math.abs(f.tempo.y) + Math.abs(f.tempo.alpha) * 100;
	return grad < .01 && px < .1 && Math.abs(f.ist.alpha - z.alpha) < .002 && schwung < .05;
}
/**
* Blick auf eine Gegend: `weite` = halber Winkel (Grad), der auf die kurze Seite der Fläche passen soll (90 = ganze Kugel).
* `fuellung` = Anteil der kurzen Seite, den dieser Winkel einnimmt.
*/
function blickAuf(mitte, flaeche, weite = 90, fuellung = .9) {
	const radius = Math.min(flaeche.breite, flaeche.hoehe) / 2 * fuellung / Math.sin(klemme(weite, 4, 90) * RAD);
	return {
		lat: mitte[0],
		lon: mitte[1],
		radius,
		x: flaeche.breite / 2,
		y: flaeche.hoehe / 2,
		alpha: 1
	};
}
const STUFEN = [
	"2k",
	"4k",
	"8k"
];
const STUFE_BREITE = {
	"2k": 2048,
	"4k": 4096,
	"8k": 8192
};
/** Ab wie viel Vergrößerung über die Bildbreite die nächste Stufe geladen wird. */
const STUFE_SPIEL = 1.25;
/**
* Welche Bildstufe braucht dieses Gerät? `auto`: so scharf wie nötig — rund um die Kugel liegen 2π · Radius Gerätepixel; reicht die
* Bildbreite dafür (mit etwas Spiel), wird nicht größer geladen. Eine feste Wahl gilt, soweit die Grafikkarte sie fassen kann.
*/
function stufeWaehlen(q, g) {
	const passt = (s) => STUFE_BREITE[s] <= g.maxTextur;
	const hoechstens = (s) => [...STUFEN].reverse().find((k) => STUFE_BREITE[k] <= STUFE_BREITE[s] && passt(k)) ?? "2k";
	if (q !== "auto") return hoechstens(q);
	const bedarf = 2 * Math.PI * g.radiusPx;
	const wunsch = bedarf <= STUFE_BREITE["2k"] * 1.25 ? "2k" : bedarf <= STUFE_BREITE["4k"] * 1.25 ? "4k" : "8k";
	const deckel = g.handy || g.speicherGb !== void 0 && g.speicherGb < 8 ? "4k" : "8k";
	return hoechstens(STUFE_BREITE[wunsch] <= STUFE_BREITE[deckel] ? wunsch : deckel);
}
//#endregion
//#region components/os/welt/erde-shader.ts
/** Rauschen auf der Kugel (Wert-Rauschen aus einem Streuwert) — für das Wolkenbild und die feine Körnung. */
const RAUSCHEN = `
float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float rau(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`;
/** Kugel: Ort im Erd-Rahmen (Einheitsvektor) + Bildkoordinate; die Kamera ist flach (Mittelpunkt und Radius in Gerätepixeln). */
const KUGEL_ECKEN = `
attribute vec3 aOrt; attribute vec2 aUv;
uniform mat3 uDreh; uniform vec2 uMitte; uniform float uRadius; uniform vec2 uFlaeche;
varying vec2 vUv; varying vec3 vP;
void main(){
  vec3 n = uDreh * aOrt; vUv = aUv; vP = aOrt;
  vec2 px = uMitte + vec2(n.x, -n.y) * (uRadius + 1.5);
  gl_Position = vec4(px.x / uFlaeche.x * 2.0 - 1.0, 1.0 - px.y / uFlaeche.y * 2.0, 0.0, 1.0);
}`;
const KUGEL_FLAECHEN = `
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
const RECHTECK_ECKEN = `
attribute vec2 aEcke;
uniform vec2 uMitte, uFlaeche; uniform float uHalb;
varying vec2 vEcke;
void main(){
  vEcke = aEcke;
  vec2 px = uMitte + (aEcke * 2.0 - 1.0) * uHalb;
  gl_Position = vec4(px.x / uFlaeche.x * 2.0 - 1.0, 1.0 - px.y / uFlaeche.y * 2.0, 0.0, 1.0);
}`;
/** Lichthof: das Leuchten der Lufthülle um die Kugel, zur Sonne hin heller. */
const HOF_WEITE = 1.7;
const HOF_FLAECHEN = `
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
  a *= 1.0 - smoothstep(${1.45.toFixed(2)}, ${HOF_WEITE.toFixed(2)}, d);
  float seite = 0.42 + 0.58 * smoothstep(-0.5, 0.9, dot(normalize(p), uSonne));
  float s = a * seite * uAlpha * aussen;
  gl_FragColor = vec4(mix(vec3(0.20, 0.42, 1.0), vec3(0.50, 0.82, 1.0), exp(-h * 14.0)) * s, s * 0.6);
}`;
const WOLKEN_ECKEN = `
attribute vec2 aEcke; varying vec2 vEcke;
void main(){ vEcke = aEcke; gl_Position = vec4(aEcke * 2.0 - 1.0, 0.0, 1.0); }`;
/** Das Rundbild der Wolken (Länge × Breite): Rauschen auf der Kugel gerechnet — keine Naht, keine Verzerrung an den Polen. */
const WOLKEN_FLAECHEN = `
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
const KUGEL_UNIFORMS = [
	"uDreh",
	"uMitte",
	"uRadius",
	"uFlaeche",
	"uTag",
	"uNacht",
	"uWolken",
	"uAlpha",
	"uWolkenDreh",
	"uWolkenAn",
	"uSchritt",
	"uSonne"
];
const HOF_UNIFORMS = [
	"uMitte",
	"uFlaeche",
	"uHalb",
	"uAlpha",
	"uRadius",
	"uSonne"
];
//#endregion
//#region components/os/welt/erde-motor.ts
const SONNE_VORGABE = [
	-.72,
	.34,
	.6
];
/** Netz der Kugel: Längen × Breiten (Ecken < 65 536, damit kurze Kennzahlen reichen). */
const NETZ_LAENGEN = 192;
const NETZ_BREITEN = 96;
const MESS_FENSTER = 90;
/** Kleinste Rechengröße des Puffers, wenn das Gerät nicht mitkommt. */
const SKALA_MIN = .5;
/** Erst unter rund 22 Bildern je Sekunde gilt ein Gerät als zu langsam — ein Browser, der selbst auf 30 drosselt (Stromsparen), zählt nicht. */
const LANGSAM_MS = 45;
/** Die Wolken wandern (Umlauf je Sekunde im Bogenmaß) und ändern ihre Form sehr langsam; das Rundbild wird so oft aufgefrischt (ms). */
const WOLKEN_LAUF = .012;
const WOLKEN_TAKT = 1e3;
const WOLKEN_BREITE = {
	"2k": 2048,
	"4k": 4096,
	"8k": 4096
};
/** 2D-Ebene: Einblenden eines Orts, Aufbau eines Bogens, Umlauf des Lichts auf dem Bogen, Ring-Puls (ms). */
const ORT_EIN = 500;
const BOGEN_EIN = 1400;
const BOGEN_UMLAUF = 3400;
const PULS_DAUER = 1400;
const norm3 = (v) => {
	const l = Math.hypot(v[0], v[1], v[2]) || 1;
	return [
		v[0] / l,
		v[1] / l,
		v[2] / l
	];
};
function baueProgramm(gl, ecken, flaechen, uniforms, attribute) {
	const shader = (art, quelle) => {
		const s = gl.createShader(art);
		if (!s) return null;
		gl.shaderSource(s, quelle);
		gl.compileShader(s);
		if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
			console.warn("Erde: Shader", gl.getShaderInfoLog(s));
			gl.deleteShader(s);
			return null;
		}
		return s;
	};
	const v = shader(gl.VERTEX_SHADER, ecken), f = shader(gl.FRAGMENT_SHADER, flaechen);
	if (!v || !f) return null;
	const p = gl.createProgram();
	if (!p) return null;
	gl.attachShader(p, v);
	gl.attachShader(p, f);
	attribute.forEach((a, i) => gl.bindAttribLocation(p, i, a));
	gl.linkProgram(p);
	gl.deleteShader(v);
	gl.deleteShader(f);
	if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
		console.warn("Erde: Programm", gl.getProgramInfoLog(p));
		gl.deleteProgram(p);
		return null;
	}
	const u = {};
	for (const n of uniforms) u[n] = gl.getUniformLocation(p, n);
	return {
		p,
		u
	};
}
/** Das Kugelnetz: Orte im Erd-Rahmen (x = 90° Ost, y = Nord, z = Nullmeridian), Bildkoordinaten, Dreiecke gegen den Uhrzeigersinn. */
function kugelNetz(laengen = NETZ_LAENGEN, breiten = NETZ_BREITEN) {
	const n = (laengen + 1) * (breiten + 1);
	const ort = new Float32Array(n * 3), uv = new Float32Array(n * 2), index = new Uint16Array(laengen * breiten * 6);
	let k = 0;
	for (let j = 0; j <= breiten; j++) for (let i = 0; i <= laengen; i++, k++) {
		const lat = Math.PI / 2 - j / breiten * Math.PI, lon = -Math.PI + i / laengen * 2 * Math.PI, c = Math.cos(lat);
		ort[k * 3] = c * Math.sin(lon);
		ort[k * 3 + 1] = Math.sin(lat);
		ort[k * 3 + 2] = c * Math.cos(lon);
		uv[k * 2] = i / laengen;
		uv[k * 2 + 1] = j / breiten;
	}
	let m = 0;
	for (let j = 0; j < breiten; j++) for (let i = 0; i < laengen; i++) {
		const a = j * (laengen + 1) + i, b = a + 1, c = a + laengen + 1, d = c + 1;
		index[m++] = a;
		index[m++] = c;
		index[m++] = b;
		index[m++] = b;
		index[m++] = c;
		index[m++] = d;
	}
	return {
		ort,
		uv,
		index
	};
}
/**
* Startet die Erde. `leinwand` trägt das WebGL-Bild, `ebene` (darüber, gleich groß) Netz, Bögen und Orte.
* Liefert null, wenn es kein WebGL gibt — dann zeigt die Komponente ihren Rückfall.
*/
function starteErde(leinwand, ebene, opt, start) {
	const attribute = {
		alpha: true,
		premultipliedAlpha: true,
		antialias: false,
		depth: false,
		stencil: false,
		preserveDrawingBuffer: false,
		powerPreference: "high-performance"
	};
	let webgl = 2;
	const kontext = () => {
		const zwei = leinwand.getContext("webgl2", attribute);
		if (zwei) {
			webgl = 2;
			return zwei;
		}
		webgl = 1;
		return leinwand.getContext("webgl", attribute);
	};
	let gl = kontext();
	if (!gl) return null;
	const stift = ebene ? ebene.getContext("2d") : null;
	let kugel = null, hof = null, wolkenP = null;
	let puffer = {
		ort: null,
		uv: null,
		index: null,
		ecke: null
	};
	let tex = {
		tag: null,
		nacht: null,
		wolken: null
	};
	let wolkenFb = null, wolkenBreite = 0, wolkenZuletzt = -1e9;
	let dreiecke = 0, maxTextur = 2048, anisotropie = null;
	let stufe = null, ladeNr = 0, ladend = null, zerstoert = false;
	const wolkenAn = opt.wolken !== false;
	let ziel = blickVoll(start.blick);
	let fahrt = fahrtStart(ziel);
	let P = projektion(fahrt.ist);
	let sonne = norm3(opt.sonne ?? SONNE_VORGABE);
	let netz = opt.netz;
	let orte = [];
	let boegen = [];
	const amSchirm = {};
	let skala = 1;
	const dpr = () => Math.min(opt.dprMax, window.devicePixelRatio || 1) * skala;
	let breiteCss = 1, hoeheCss = 1, dichte = 1;
	function textur(g, mip) {
		const t = g.createTexture();
		g.bindTexture(g.TEXTURE_2D, t);
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT);
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
		return t;
	}
	/** Ein Bildpunkt als Platzhalter, bis das Foto da ist (Tag: tiefes Meer · Nacht: dunkel) — Naturfarbe, kein Token. */
	function platzhalter(g, t, wert) {
		g.bindTexture(g.TEXTURE_2D, t);
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
		g.texImage2D(g.TEXTURE_2D, 0, g.RGB, 1, 1, 0, g.RGB, g.UNSIGNED_BYTE, new Uint8Array(wert));
	}
	function aufbauen() {
		const g = gl;
		if (!g) return false;
		kugel = baueProgramm(g, KUGEL_ECKEN, KUGEL_FLAECHEN, KUGEL_UNIFORMS, ["aOrt", "aUv"]);
		hof = baueProgramm(g, RECHTECK_ECKEN, HOF_FLAECHEN, HOF_UNIFORMS, ["aEcke"]);
		wolkenP = wolkenAn ? baueProgramm(g, WOLKEN_ECKEN, WOLKEN_FLAECHEN, ["uZeit"], ["aEcke"]) : null;
		if (!kugel || !hof || wolkenAn && !wolkenP) return false;
		const n = kugelNetz();
		dreiecke = n.index.length;
		puffer = {
			ort: g.createBuffer(),
			uv: g.createBuffer(),
			index: g.createBuffer(),
			ecke: g.createBuffer()
		};
		g.bindBuffer(g.ARRAY_BUFFER, puffer.ort);
		g.bufferData(g.ARRAY_BUFFER, n.ort, g.STATIC_DRAW);
		g.bindBuffer(g.ARRAY_BUFFER, puffer.uv);
		g.bufferData(g.ARRAY_BUFFER, n.uv, g.STATIC_DRAW);
		g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, puffer.index);
		g.bufferData(g.ELEMENT_ARRAY_BUFFER, n.index, g.STATIC_DRAW);
		g.bindBuffer(g.ARRAY_BUFFER, puffer.ecke);
		g.bufferData(g.ARRAY_BUFFER, new Float32Array([
			0,
			0,
			1,
			0,
			0,
			1,
			1,
			1
		]), g.STATIC_DRAW);
		maxTextur = g.getParameter(g.MAX_TEXTURE_SIZE);
		const ext = g.getExtension("EXT_texture_filter_anisotropic");
		anisotropie = ext ? {
			ext,
			max: Math.min(8, g.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT))
		} : null;
		g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, 0);
		g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
		g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
		g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
		tex = {
			tag: textur(g, false),
			nacht: textur(g, false),
			wolken: textur(g, true)
		};
		platzhalter(g, tex.tag, [
			9,
			22,
			46
		]);
		platzhalter(g, tex.nacht, [
			0,
			0,
			0
		]);
		platzhalter(g, tex.wolken, [
			0,
			0,
			0
		]);
		wolkenFb = wolkenAn ? g.createFramebuffer() : null;
		wolkenBreite = 0;
		wolkenZuletzt = -1e9;
		stufe = null;
		ladend = null;
		g.disable(g.DEPTH_TEST);
		g.enable(g.CULL_FACE);
		g.cullFace(g.BACK);
		g.frontFace(g.CCW);
		g.enable(g.BLEND);
		g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
		g.clearColor(0, 0, 0, 0);
		return true;
	}
	if (!aufbauen()) return null;
	const handy = () => typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches && Math.min(window.innerWidth, window.innerHeight) < 900;
	function wunschStufe() {
		const speicher = navigator.deviceMemory;
		const radiusPx = Math.max(ziel.radius, fahrt.ist.radius) * Math.min(opt.dprMax, window.devicePixelRatio || 1);
		return stufeWaehlen(opt.qualitaet, {
			radiusPx,
			maxTextur,
			handy: handy(),
			...typeof speicher === "number" ? { speicherGb: speicher } : {}
		});
	}
	function ladeBild(adresse) {
		return new Promise((ok, nein) => {
			const b = new Image();
			b.decoding = "async";
			b.onload = () => ok(b);
			b.onerror = () => nein(/* @__PURE__ */ new Error(`Erde: Bild fehlt (${adresse})`));
			b.src = adresse;
		});
	}
	function hochladen(g, t, b, format) {
		g.bindTexture(g.TEXTURE_2D, t);
		g.texImage2D(g.TEXTURE_2D, 0, format, format, g.UNSIGNED_BYTE, b);
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
		if (anisotropie) g.texParameterf(g.TEXTURE_2D, anisotropie.ext.TEXTURE_MAX_ANISOTROPY_EXT, anisotropie.max);
		g.generateMipmap(g.TEXTURE_2D);
	}
	async function lade(s) {
		if (ladend === s) return;
		ladend = s;
		const nr = ++ladeNr, kontextBeiStart = gl;
		try {
			const [tag, nacht] = await Promise.all([ladeBild(opt.bild("tag", s)), ladeBild(opt.bild("nacht", s))]);
			const g = gl;
			if (zerstoert || nr !== ladeNr || !g || g !== kontextBeiStart || g.isContextLost()) return;
			hochladen(g, tex.tag, tag, g.RGB);
			hochladen(g, tex.nacht, nacht, g.LUMINANCE);
			stufe = s;
			wolkenZuletzt = -1e9;
			ladend = null;
			pruefeStufe();
			zeichneJetzt();
		} catch (e) {
			if (nr === ladeNr) ladend = null;
			console.warn(String(e?.message ?? e));
		}
	}
	/** Fehlt noch die passende Stufe? Ohne Bild erst die kleine (schnell da), sonst gleich die nötige. Nie zurück auf kleiner. */
	function pruefeStufe() {
		if (zerstoert || ladend) return;
		const w = wunschStufe();
		if (!stufe) {
			lade("2k");
			return;
		}
		if (STUFE_BREITE[w] > STUFE_BREITE[stufe]) lade(w);
	}
	function groesse() {
		const r = leinwand.getBoundingClientRect();
		breiteCss = Math.max(1, r.width);
		hoeheCss = Math.max(1, r.height);
		dichte = dpr();
		const w = Math.max(1, Math.round(breiteCss * dichte)), h = Math.max(1, Math.round(hoeheCss * dichte));
		if (leinwand.width !== w || leinwand.height !== h) {
			leinwand.width = w;
			leinwand.height = h;
		}
		if (ebene && (ebene.width !== w || ebene.height !== h)) {
			ebene.width = w;
			ebene.height = h;
		}
	}
	function wolkenRechnen(g, zeit) {
		if (!wolkenP || !wolkenFb) return;
		const breite = Math.min(WOLKEN_BREITE[stufe ?? "2k"], maxTextur);
		g.bindTexture(g.TEXTURE_2D, tex.wolken);
		if (breite !== wolkenBreite) {
			g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, breite, breite / 2, 0, g.RGBA, g.UNSIGNED_BYTE, null);
			g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
			wolkenBreite = breite;
		}
		g.bindFramebuffer(g.FRAMEBUFFER, wolkenFb);
		g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex.wolken, 0);
		g.viewport(0, 0, breite, breite / 2);
		g.disable(g.BLEND);
		g.disable(g.CULL_FACE);
		g.useProgram(wolkenP.p);
		g.uniform1f(wolkenP.u.uZeit, zeit);
		g.bindBuffer(g.ARRAY_BUFFER, puffer.ecke);
		g.enableVertexAttribArray(0);
		g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
		g.disableVertexAttribArray(1);
		g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
		g.bindFramebuffer(g.FRAMEBUFFER, null);
		g.generateMipmap(g.TEXTURE_2D);
		g.enable(g.BLEND);
		g.enable(g.CULL_FACE);
	}
	/** Zieht den Großkreis a → b bis zur Stelle `bis`. `grenze` > 0: nur die Vorderseite, zum Rand hin abgeschnitten (Netz); 0: auch, was über den Rand ragt (Bögen). */
	function linie(c, a, b, hub, bis, stuecke, grenze) {
		let erst = true, kopf = null;
		c.beginPath();
		for (let i = 0; i <= stuecke; i++) {
			const s = Math.min(i / stuecke, bis), g = grosskreis(a, b, s), q = aufSchirm(P, g[0], g[1], bogenHoehe(hub, s));
			if (grenze > 0 ? q.z < grenze : !q.vorne) {
				erst = true;
				kopf = null;
			} else {
				if (erst) c.moveTo(q.x, q.y);
				else c.lineTo(q.x, q.y);
				erst = false;
				kopf = q;
			}
			if (i / stuecke >= bis) break;
		}
		c.stroke();
		return kopf;
	}
	function ebeneZeichnen(jetzt) {
		const c = stift;
		for (const k in amSchirm) delete amSchirm[k];
		for (const o of orte) {
			const q = aufSchirm(P, o.lat, o.lon, 1.012);
			amSchirm[o.id] = {
				x: q.x,
				y: q.y,
				vorne: q.vorne && q.z > .02
			};
		}
		if (!c || !ebene) return;
		c.setTransform(dichte, 0, 0, dichte, 0, 0);
		c.clearRect(0, 0, breiteCss, hoeheCss);
		if (P.a <= .01 || P.R < 1) return;
		const F = opt.farben, zeit = opt.ruhig ? 0 : jetzt;
		c.globalCompositeOperation = "lighter";
		c.lineCap = "round";
		c.lineJoin = "round";
		if (netz.length) {
			c.lineWidth = 1;
			c.strokeStyle = F.netz;
			netz.forEach(([a, b], n) => {
				const w = winkel(a, b);
				c.globalAlpha = P.a * (.2 + .08 * Math.sin(zeit / 1700 + n));
				linie(c, a, b, .05, 1, bogenStuecke(w), .08);
			});
		}
		for (const b of boegen) {
			const farbe = b.ton === "achtung" ? F.achtung : F.ruhig, alter = jetzt - b.seit;
			const fort = opt.ruhig ? 1 : Math.min(1, alter / BOGEN_EIN), weich = fort * fort * (3 - 2 * fort);
			const hub = bogenHub(b.w), stuecke = bogenStuecke(b.w);
			c.globalCompositeOperation = "source-over";
			c.strokeStyle = F.grund;
			c.lineWidth = 4.5;
			c.globalAlpha = P.a * .28;
			linie(c, b.von, b.nach, hub, weich, stuecke, 0);
			c.globalCompositeOperation = "lighter";
			c.strokeStyle = farbe;
			c.lineWidth = 7;
			c.globalAlpha = P.a * .1;
			linie(c, b.von, b.nach, hub, weich, stuecke, 0);
			c.lineWidth = 3.6;
			c.globalAlpha = P.a * .16;
			linie(c, b.von, b.nach, hub, weich, stuecke, 0);
			c.lineWidth = 1.7;
			c.globalAlpha = P.a * .72;
			const kopf = linie(c, b.von, b.nach, hub, weich, stuecke, 0);
			let licht = null;
			if (weich < 1) licht = kopf;
			else if (!opt.ruhig) {
				const t = (alter - BOGEN_EIN) % BOGEN_UMLAUF / BOGEN_UMLAUF, s = t * t * (3 - 2 * t), g = grosskreis(b.von, b.nach, s);
				const q = aufSchirm(P, g[0], g[1], bogenHoehe(hub, s));
				if (q.vorne) {
					licht = q;
					c.globalAlpha = P.a * .9;
					c.lineWidth = 2.2;
					c.beginPath();
					let erst = true;
					for (let i = 0; i <= 8; i++) {
						const u = Math.max(0, s - .09 * (1 - i / 8)), h = grosskreis(b.von, b.nach, u), r = aufSchirm(P, h[0], h[1], bogenHoehe(hub, u));
						if (!r.vorne) {
							erst = true;
							continue;
						}
						if (erst) c.moveTo(r.x, r.y);
						else c.lineTo(r.x, r.y);
						erst = false;
					}
					c.stroke();
				}
			}
			if (licht) {
				c.fillStyle = farbe;
				c.globalAlpha = P.a * .22;
				c.beginPath();
				c.arc(licht.x, licht.y, 8, 0, 6.2832);
				c.fill();
				c.globalAlpha = P.a;
				c.fillStyle = F.kern;
				c.beginPath();
				c.arc(licht.x, licht.y, 3, 0, 6.2832);
				c.fill();
			}
		}
		orte.forEach((o, n) => {
			const q = amSchirm[o.id];
			if (!q.vorne) return;
			const farbe = o.ton === "achtung" ? F.achtung : F.ruhig, an = opt.ruhig ? 1 : Math.min(1, (jetzt - o.seit) / ORT_EIN);
			c.globalCompositeOperation = "source-over";
			c.globalAlpha = P.a * an * .4;
			c.fillStyle = F.grund;
			c.beginPath();
			c.arc(q.x, q.y, 11, 0, 6.2832);
			c.fill();
			c.globalCompositeOperation = "lighter";
			c.fillStyle = farbe;
			c.globalAlpha = P.a * an * .14;
			c.beginPath();
			c.arc(q.x, q.y, 10, 0, 6.2832);
			c.fill();
			c.globalAlpha = P.a * an * .2;
			c.beginPath();
			c.arc(q.x, q.y, 6.5, 0, 6.2832);
			c.fill();
			if (o.puls) {
				const ph = opt.ruhig ? .35 : (zeit / PULS_DAUER + n * .37) % 1;
				c.globalAlpha = P.a * (1 - ph) * .9 * an;
				c.strokeStyle = farbe;
				c.lineWidth = 1.5;
				c.beginPath();
				c.arc(q.x, q.y, 5 + ph * 26, 0, 6.2832);
				c.stroke();
			}
			c.globalCompositeOperation = "source-over";
			c.globalAlpha = P.a * an;
			c.fillStyle = farbe;
			c.beginPath();
			c.arc(q.x, q.y, 4.2, 0, 6.2832);
			c.fill();
			c.fillStyle = F.kern;
			c.beginPath();
			c.arc(q.x, q.y, 1.8, 0, 6.2832);
			c.fill();
		});
		c.globalAlpha = 1;
		c.globalCompositeOperation = "source-over";
	}
	let bilder = 0, summeMs = 0, mittelMs = 0;
	const startZeit = performance.now();
	function zeichne(jetzt) {
		const g = gl;
		if (!g || g.isContextLost() || !kugel || !hof) return;
		const t0 = performance.now();
		const zeit = opt.ruhig ? 0 : (jetzt - startZeit) / 1e3;
		P = projektion(fahrt.ist);
		if (wolkenAn && (wolkenBreite === 0 || wolkenZuletzt < -1e8 || !opt.ruhig && jetzt - wolkenZuletzt >= WOLKEN_TAKT)) {
			wolkenRechnen(g, zeit);
			wolkenZuletzt = jetzt;
		}
		g.viewport(0, 0, leinwand.width, leinwand.height);
		g.clear(g.COLOR_BUFFER_BIT);
		if (P.a > .003 && P.R >= 1) {
			const mx = P.gx * dichte, my = P.gy * dichte, R = P.R * dichte;
			g.useProgram(hof.p);
			g.uniform2f(hof.u.uMitte, mx, my);
			g.uniform2f(hof.u.uFlaeche, leinwand.width, leinwand.height);
			g.uniform1f(hof.u.uHalb, R * HOF_WEITE);
			g.uniform1f(hof.u.uRadius, R);
			g.uniform1f(hof.u.uAlpha, P.a);
			const sl = Math.hypot(sonne[0], sonne[1]) || 1;
			g.uniform2f(hof.u.uSonne, sonne[0] / sl, sonne[1] / sl);
			g.disable(g.CULL_FACE);
			g.bindBuffer(g.ARRAY_BUFFER, puffer.ecke);
			g.enableVertexAttribArray(0);
			g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
			g.disableVertexAttribArray(1);
			g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
			g.enable(g.CULL_FACE);
			g.useProgram(kugel.p);
			g.uniformMatrix3fv(kugel.u.uDreh, false, drehMatrix(P));
			g.uniform2f(kugel.u.uMitte, mx, my);
			g.uniform2f(kugel.u.uFlaeche, leinwand.width, leinwand.height);
			g.uniform1f(kugel.u.uRadius, R);
			g.uniform1f(kugel.u.uAlpha, P.a);
			g.uniform3f(kugel.u.uSonne, sonne[0], sonne[1], sonne[2]);
			g.uniform1f(kugel.u.uWolkenDreh, -(zeit * WOLKEN_LAUF) / (2 * Math.PI));
			g.uniform1f(kugel.u.uWolkenAn, wolkenAn ? 1 : 0);
			g.uniform1f(kugel.u.uSchritt, Math.max(1 / STUFE_BREITE[stufe ?? "2k"], 1 / Math.max(1, 2 * Math.PI * R)) * 1.5);
			g.activeTexture(g.TEXTURE0);
			g.bindTexture(g.TEXTURE_2D, tex.tag);
			g.uniform1i(kugel.u.uTag, 0);
			g.activeTexture(g.TEXTURE1);
			g.bindTexture(g.TEXTURE_2D, tex.nacht);
			g.uniform1i(kugel.u.uNacht, 1);
			g.activeTexture(g.TEXTURE2);
			g.bindTexture(g.TEXTURE_2D, tex.wolken);
			g.uniform1i(kugel.u.uWolken, 2);
			g.activeTexture(g.TEXTURE0);
			g.bindBuffer(g.ARRAY_BUFFER, puffer.ort);
			g.enableVertexAttribArray(0);
			g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);
			g.bindBuffer(g.ARRAY_BUFFER, puffer.uv);
			g.enableVertexAttribArray(1);
			g.vertexAttribPointer(1, 2, g.FLOAT, false, 0, 0);
			g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, puffer.index);
			g.drawElements(g.TRIANGLES, dreiecke, g.UNSIGNED_SHORT, 0);
		}
		ebeneZeichnen(jetzt);
		opt.beiOrt?.(amSchirm);
		opt.nachBild?.();
		bilder++;
		{
			summeMs += performance.now() - t0;
			const d = leinwand.dataset;
			if (bilder % 30 === 0) {
				mittelMs = summeMs / 30;
				summeMs = 0;
				d.mittelMs = mittelMs.toFixed(2);
			}
			if (bilder % 30 === 0 || bilder === 1 || (stufe ?? "") !== d.stufe) {
				d.bilder = String(bilder);
				d.puffer = `${leinwand.width}x${leinwand.height}`;
				d.stufe = stufe ?? "";
				d.webgl = String(webgl);
			}
		}
	}
	let bild = 0, laeuft = false, imBild = true, letztes = 0, naechstes = 0;
	let abstandSumme = 0, abstandZahl = 0;
	const soll = 1e3 / Math.max(1, opt.fps);
	function schritt(jetzt) {
		if (!laeuft) return;
		bild = requestAnimationFrame(schritt);
		if (jetzt < naechstes - 1) return;
		const dt = letztes ? Math.min(.1, (jetzt - letztes) / 1e3) : 0;
		if (letztes) {
			abstandSumme += jetzt - letztes;
			abstandZahl++;
			if (abstandZahl >= MESS_FENSTER) {
				if (abstandSumme / abstandZahl > Math.max(soll * 1.7, LANGSAM_MS) && skala > SKALA_MIN) {
					skala = Math.max(SKALA_MIN, skala * .8);
					groesse();
				}
				abstandSumme = 0;
				abstandZahl = 0;
			}
		}
		letztes = jetzt;
		naechstes = Math.max(naechstes + soll, jetzt);
		if (dt > 0) fahrt = fahrtSchritt(fahrt, ziel, dt);
		zeichne(jetzt);
	}
	function anwerfen() {
		if (zerstoert) return;
		if (opt.ruhig) {
			fahrt = fahrtStart(ziel);
			zeichne(performance.now());
			return;
		}
		if (laeuft || !imBild || document.hidden || gl && gl.isContextLost()) return;
		laeuft = true;
		letztes = 0;
		naechstes = 0;
		abstandSumme = 0;
		abstandZahl = 0;
		bild = requestAnimationFrame(schritt);
	}
	function anhalten() {
		laeuft = false;
		if (bild) cancelAnimationFrame(bild);
		bild = 0;
	}
	/** Im Standbild (oder pausiert im Bild) nach einer Änderung einmal neu zeichnen. */
	function zeichneJetzt() {
		if (zerstoert) return;
		if (opt.ruhig) {
			fahrt = fahrtStart(ziel);
			zeichne(performance.now());
		} else if (!laeuft && imBild && !document.hidden) zeichne(performance.now());
	}
	const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
		groesse();
		pruefeStufe();
		zeichneJetzt();
	}) : null;
	ro?.observe(leinwand);
	const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((e) => {
		imBild = e.some((x) => x.isIntersecting);
		if (imBild) anwerfen();
		else anhalten();
	}) : null;
	io?.observe(leinwand);
	const sichtbarkeit = () => {
		if (document.hidden) anhalten();
		else anwerfen();
	};
	document.addEventListener("visibilitychange", sichtbarkeit);
	const verloren = (e) => {
		e.preventDefault();
		anhalten();
		ladeNr++;
		ladend = null;
	};
	const zurueck = () => {
		gl = kontext();
		if (gl && aufbauen()) {
			groesse();
			pruefeStufe();
			anwerfen();
		}
	};
	leinwand.addEventListener("webglcontextlost", verloren);
	leinwand.addEventListener("webglcontextrestored", zurueck);
	const jetzt0 = performance.now();
	orte = (start.orte ?? []).map((o) => ({
		...o,
		seit: jetzt0
	}));
	boegen = (start.boegen ?? []).map((b) => ({
		...b,
		seit: jetzt0,
		w: winkel(b.von, b.nach),
		schluessel: bogenSchluessel(b)
	}));
	groesse();
	pruefeStufe();
	anwerfen();
	return {
		setzeBlick(b, sofort) {
			ziel = blickVoll(b);
			if (sofort || opt.ruhig) fahrt = fahrtStart(ziel);
			pruefeStufe();
			zeichneJetzt();
		},
		setzeOrte(o) {
			const jetzt = performance.now(), alt = new Map(orte.map((x) => [x.id, x.seit]));
			orte = o.map((x) => ({
				...x,
				seit: alt.get(x.id) ?? jetzt
			}));
			zeichneJetzt();
		},
		setzeBoegen(b) {
			const jetzt = performance.now(), alt = new Map(boegen.map((x) => [x.schluessel, x.seit]));
			boegen = b.map((x) => {
				const k = bogenSchluessel(x);
				return {
					...x,
					seit: alt.get(k) ?? jetzt,
					w: winkel(x.von, x.nach),
					schluessel: k
				};
			});
			zeichneJetzt();
		},
		setzeNetz(n) {
			netz = n;
			zeichneJetzt();
		},
		setzeSonne(s) {
			sonne = norm3(s ?? SONNE_VORGABE);
			zeichneJetzt();
		},
		ort: (lat, lon, hoch = 1) => aufSchirm(P, lat, lon, hoch),
		blick: () => ({ ...fahrt.ist }),
		messung: () => ({
			bilder,
			mittelMs,
			puffer: `${leinwand.width}x${leinwand.height}`,
			stufe,
			webgl
		}),
		zerstoere() {
			zerstoert = true;
			ladeNr++;
			anhalten();
			ro?.disconnect();
			io?.disconnect();
			document.removeEventListener("visibilitychange", sichtbarkeit);
			leinwand.removeEventListener("webglcontextlost", verloren);
			leinwand.removeEventListener("webglcontextrestored", zurueck);
			const g = gl;
			if (g && !g.isContextLost()) {
				g.deleteBuffer(puffer.ort);
				g.deleteBuffer(puffer.uv);
				g.deleteBuffer(puffer.index);
				g.deleteBuffer(puffer.ecke);
				for (const p of [
					kugel,
					hof,
					wolkenP
				]) if (p) g.deleteProgram(p.p);
				g.deleteTexture(tex.tag);
				g.deleteTexture(tex.nacht);
				g.deleteTexture(tex.wolken);
				if (wolkenFb) g.deleteFramebuffer(wolkenFb);
				setTimeout(() => {
					if (!leinwand.isConnected && !g.isContextLost()) g.getExtension("WEBGL_lose_context")?.loseContext();
				}, 0);
			}
			gl = null;
		}
	};
}
const bogenSchluessel = (b) => `${b.von[0]},${b.von[1]}>${b.nach[0]},${b.nach[1]}`;
//#endregion
//#region components/os/welt/orte.ts
const o = (id, name, lat, lon, kontinent) => ({
	id,
	name,
	lat,
	lon,
	kontinent
});
const WELT_ORTE = [
	o("berlin", "Berlin", 52.52, 13.4, "europa"),
	o("frankfurt", "Frankfurt", 50.11, 8.68, "europa"),
	o("muenchen", "München", 48.14, 11.58, "europa"),
	o("hamburg", "Hamburg", 53.55, 9.99, "europa"),
	o("wien", "Wien", 48.21, 16.37, "europa"),
	o("zuerich", "Zürich", 47.37, 8.54, "europa"),
	o("london", "London", 51.51, -.13, "europa"),
	o("paris", "Paris", 48.86, 2.35, "europa"),
	o("madrid", "Madrid", 40.42, -3.7, "europa"),
	o("rom", "Rom", 41.9, 12.5, "europa"),
	o("amsterdam", "Amsterdam", 52.37, 4.9, "europa"),
	o("bruessel", "Brüssel", 50.85, 4.35, "europa"),
	o("stockholm", "Stockholm", 59.33, 18.07, "europa"),
	o("kopenhagen", "Kopenhagen", 55.68, 12.57, "europa"),
	o("warschau", "Warschau", 52.23, 21.01, "europa"),
	o("prag", "Prag", 50.08, 14.44, "europa"),
	o("dublin", "Dublin", 53.35, -6.26, "europa"),
	o("lissabon", "Lissabon", 38.72, -9.14, "europa"),
	o("athen", "Athen", 37.98, 23.73, "europa"),
	o("kiew", "Kiew", 50.45, 30.52, "europa"),
	o("istanbul", "Istanbul", 41.01, 28.98, "europa"),
	o("moskau", "Moskau", 55.76, 37.62, "europa"),
	o("new-york", "New York", 40.71, -74.01, "nordamerika"),
	o("washington", "Washington", 38.91, -77.04, "nordamerika"),
	o("boston", "Boston", 42.36, -71.06, "nordamerika"),
	o("chicago", "Chicago", 41.88, -87.63, "nordamerika"),
	o("san-francisco", "San Francisco", 37.77, -122.42, "nordamerika"),
	o("los-angeles", "Los Angeles", 34.05, -118.24, "nordamerika"),
	o("seattle", "Seattle", 47.61, -122.33, "nordamerika"),
	o("austin", "Austin", 30.27, -97.74, "nordamerika"),
	o("miami", "Miami", 25.76, -80.19, "nordamerika"),
	o("toronto", "Toronto", 43.65, -79.38, "nordamerika"),
	o("vancouver", "Vancouver", 49.28, -123.12, "nordamerika"),
	o("mexiko-stadt", "Mexiko-Stadt", 19.43, -99.13, "nordamerika"),
	o("sao-paulo", "São Paulo", -23.55, -46.63, "suedamerika"),
	o("rio", "Rio de Janeiro", -22.91, -43.17, "suedamerika"),
	o("buenos-aires", "Buenos Aires", -34.6, -58.38, "suedamerika"),
	o("santiago", "Santiago de Chile", -33.45, -70.67, "suedamerika"),
	o("lima", "Lima", -12.05, -77.04, "suedamerika"),
	o("bogota", "Bogotá", 4.71, -74.07, "suedamerika"),
	o("kairo", "Kairo", 30.04, 31.24, "afrika"),
	o("casablanca", "Casablanca", 33.57, -7.59, "afrika"),
	o("lagos", "Lagos", 6.52, 3.38, "afrika"),
	o("addis-abeba", "Addis Abeba", 9.03, 38.74, "afrika"),
	o("nairobi", "Nairobi", -1.29, 36.82, "afrika"),
	o("johannesburg", "Johannesburg", -26.2, 28.05, "afrika"),
	o("kapstadt", "Kapstadt", -33.92, 18.42, "afrika"),
	o("tel-aviv", "Tel Aviv", 32.09, 34.78, "asien"),
	o("riad", "Riad", 24.71, 46.68, "asien"),
	o("dubai", "Dubai", 25.2, 55.27, "asien"),
	o("mumbai", "Mumbai", 19.08, 72.88, "asien"),
	o("delhi", "Delhi", 28.61, 77.21, "asien"),
	o("bengaluru", "Bengaluru", 12.97, 77.59, "asien"),
	o("bangkok", "Bangkok", 13.76, 100.5, "asien"),
	o("singapur", "Singapur", 1.35, 103.82, "asien"),
	o("jakarta", "Jakarta", -6.21, 106.85, "asien"),
	o("manila", "Manila", 14.6, 120.98, "asien"),
	o("hongkong", "Hongkong", 22.32, 114.17, "asien"),
	o("shenzhen", "Shenzhen", 22.54, 114.06, "asien"),
	o("shanghai", "Shanghai", 31.23, 121.47, "asien"),
	o("peking", "Peking", 39.9, 116.41, "asien"),
	o("taipeh", "Taipeh", 25.03, 121.57, "asien"),
	o("seoul", "Seoul", 37.57, 126.98, "asien"),
	o("tokio", "Tokio", 35.68, 139.69, "asien"),
	o("sydney", "Sydney", -33.87, 151.21, "ozeanien"),
	o("melbourne", "Melbourne", -37.81, 144.96, "ozeanien"),
	o("auckland", "Auckland", -36.85, 174.76, "ozeanien")
];
const NACH_ID = new Map(WELT_ORTE.map((x) => [x.id, x]));
const weltOrt = (id) => NACH_ID.get(id);
/** Koordinate eines Orts aus dem Verzeichnis ([Breite, Länge]) — wirft bei unbekannter Kennung (Tippfehler fallen sofort auf). */
function ortKoordinate(id) {
	const x = NACH_ID.get(id);
	if (!x) throw new Error(`Welt: unbekannter Ort „${id}“`);
	return [x.lat, x.lon];
}
const WELT_GEGENDEN = [
	{
		id: "welt",
		name: "Welt",
		lat: 24,
		lon: 12,
		weite: 90
	},
	{
		id: "europa",
		name: "Europa",
		lat: 50,
		lon: 12,
		weite: 27
	},
	{
		id: "dach",
		name: "Deutschland, Österreich, Schweiz",
		lat: 49.6,
		lon: 11,
		weite: 9
	},
	{
		id: "nordamerika",
		name: "Nordamerika",
		lat: 42,
		lon: -98,
		weite: 36
	},
	{
		id: "suedamerika",
		name: "Südamerika",
		lat: -17,
		lon: -60,
		weite: 36
	},
	{
		id: "afrika",
		name: "Afrika",
		lat: 3,
		lon: 19,
		weite: 40
	},
	{
		id: "nahost",
		name: "Naher Osten",
		lat: 28,
		lon: 44,
		weite: 20
	},
	{
		id: "asien",
		name: "Asien",
		lat: 30,
		lon: 102,
		weite: 42
	},
	{
		id: "ozeanien",
		name: "Ozeanien",
		lat: -26,
		lon: 142,
		weite: 32
	}
];
const GEGEND = new Map(WELT_GEGENDEN.map((x) => [x.id, x]));
const weltGegend = (id) => GEGEND.get(id);
/** Das leise Grundnetz: Verbindungen zwischen Weltstädten (nur Geografie — keine Aussage über irgendwen). */
const WELT_NETZ = [
	["frankfurt", "london"],
	["london", "new-york"],
	["frankfurt", "new-york"],
	["paris", "madrid"],
	["berlin", "warschau"],
	["frankfurt", "istanbul"],
	["stockholm", "berlin"],
	["new-york", "chicago"],
	["chicago", "san-francisco"],
	["new-york", "miami"],
	["los-angeles", "mexiko-stadt"],
	["miami", "bogota"],
	["bogota", "sao-paulo"],
	["sao-paulo", "buenos-aires"],
	["lissabon", "sao-paulo"],
	["madrid", "casablanca"],
	["kairo", "istanbul"],
	["lagos", "london"],
	["nairobi", "dubai"],
	["johannesburg", "nairobi"],
	["dubai", "mumbai"],
	["frankfurt", "dubai"],
	["mumbai", "singapur"],
	["singapur", "hongkong"],
	["hongkong", "shanghai"],
	["shanghai", "tokio"],
	["seoul", "tokio"],
	["delhi", "peking"],
	["moskau", "peking"],
	["singapur", "sydney"],
	["tokio", "san-francisco"],
	["sydney", "los-angeles"],
	["sydney", "auckland"]
];
/** Das Grundnetz als Koordinaten-Paare (für den Motor). */
const weltNetzKoordinaten = () => WELT_NETZ.map(([a, b]) => [ortKoordinate(a), ortKoordinate(b)]);
//#endregion
export { BREITE_MAX, FAHRT_OMEGA, RAD, SONNE_VORGABE, STUFEN, STUFE_BREITE, STUFE_SPIEL, WELT_GEGENDEN, WELT_NETZ, WELT_ORTE, aufSchirm, blickAuf, blickVoll, bogenHoehe, bogenHub, bogenStuecke, drehMatrix, einheit, fahrtRuht, fahrtSchritt, fahrtStart, grosskreis, klemme, kugelNetz, kurzerWeg, lonNorm, ortKoordinate, projektion, starteErde, stufeWaehlen, vonEinheit, weltGegend, weltNetzKoordinaten, weltOrt, winkel };
