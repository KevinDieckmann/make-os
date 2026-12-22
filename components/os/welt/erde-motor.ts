// ─── MAKE OS — Welt: der Motor der Erde (eigenes WebGL, 18.12.2026 · Vision Control F3a) ──────────────────────────
// Zwei Leinwände übereinander: unten die Erde (WebGL 2, Rückfall WebGL 1 — dieselben Shader), darüber eine 2D-Ebene für Netz, Bögen
// und Orte. Beide rechnen mit DERSELBEN flachen Kamera (geo.ts), deshalb sitzen Orte und Bögen genau auf der Kugel.
// Bild je Durchlauf: Kamerafahrt einen Schritt (Feder) → Wolkenbild auffrischen (selten, s. WOLKEN_TAKT) → Lichthof → Kugel →
// 2D-Ebene → `beiOrt` (Bildschirmorte für Lichtfäden und Beschriftungen von außen) → `nachBild`.
// Leistung und Ruhe (Vorbild components/os/kugel/motor.ts):
//   · Puffer nach der Layout-Box (ResizeObserver), Pixeldichte ≤ `dprMax` (Vorgabe `DPR_MAX` aus kugel/geometrie: 2,4 am Rechner, 2 am Handy).
//   · Bildrate gedeckelt (`fps`); die Schleife PAUSIERT außerhalb des Bildes (IntersectionObserver) und im verborgenen Tab.
//   · Ist das Gerät zu langsam (Mittel der Bildabstände deutlich über dem Soll), wird der Puffer stufenweise kleiner gerechnet.
//   · „Bewegung reduzieren“: keine Schleife, keine Fahrt — ein Standbild, neu gezeichnet nur bei Änderung (Blick, Orte, Bild geladen).
//   · Bilder: erst die kleine Stufe, dann scharf nach (`stufeWaehlen`); wächst der Bedarf (näher heran, größere Fläche), wird die
//     nächste Stufe nachgeladen — nie zurück. Geladen wird NUR von den eigenen Adressen (`opt.bild`).
//   · Kontextverlust wird abgefangen und alles neu aufgebaut; beim Abbauen wird der Kontext erst freigegeben, wenn die Leinwand weg ist.
// Farben der Ebene kommen als Token herein (`opt.farben`) — hier steht kein Farbwert. Die Naturfarben der Erde stehen im Shader.
// Messpunkt (außerhalb der Produktion oder mit `data-messen`): data-bilder, data-mittel-ms, data-puffer, data-stufe, data-webgl.

import {
  aufSchirm, blickVoll, bogenHoehe, bogenHub, bogenStuecke, drehMatrix, fahrtSchritt, fahrtStart, grosskreis, projektion, stufeWaehlen, winkel,
  STUFE_BREITE, type Blick, type Fahrt, type Koordinate, type Projektion, type Qualitaet, type SchirmPunkt, type Stufe, type Vec3,
} from '@/lib/welt/geo';
import { bewegtGerade, DROSSEL_FAKTOR } from '@/lib/make-one/bewegungs-takt';
import { istHandyGeraet } from '../kugel/dichte';
import { HOF_FLAECHEN, HOF_UNIFORMS, HOF_WEITE, KUGEL_ECKEN, KUGEL_FLAECHEN, KUGEL_UNIFORMS, RECHTECK_ECKEN, WOLKEN_ECKEN, WOLKEN_FLAECHEN, WOLKEN_UNIFORMS } from './erde-shader';

export type Ton = 'ruhig' | 'achtung';
export type WeltBildArt = 'tag' | 'nacht' | 'gelaende' | 'wolken';
export interface ErdeOrt { id: string; lat: number; lon: number; ton?: Ton; puls?: boolean }
export interface ErdeBogen { von: Koordinate; nach: Koordinate; ton?: Ton }
export type OrtAmSchirm = { x: number; y: number; vorne: boolean };

export interface ErdeOptionen {
  /** Höchstens so viele Bilder je Sekunde. */
  fps: number;
  /** „Bewegung reduzieren“: Standbild, keine Fahrt. */
  ruhig: boolean;
  /** Deckel der Pixeldichte (4K-Schirme: 2,4). */
  dprMax: number;
  qualitaet: Qualitaet;
  /** Adresse eines Bildes — nur eigene Dateien (public/welt). `gelaende` = Normalkarte + Wassermaske, `wolken` = Wolkendecke (grau). */
  bild: (art: WeltBildArt, stufe: Stufe) => string;
  /** Farben der 2D-Ebene als #RRGGBB aus den Token (WELT). */
  farben: { ruhig: string; achtung: string; netz: string; kern: string; /** Dunkler Grund unter Punkten und Bögen — hält sie über Schnee, Wüste und Wolken lesbar. */ grund: string };
  /** Das leise Grundnetz (Koordinaten-Paare) — leer = keins. */
  netz: readonly (readonly [Koordinate, Koordinate])[];
  /** Richtung zur Sonne im Blickraum (x rechts, y oben, z zum Betrachter) — Vorgabe: Licht von links oben vorn. */
  sonne?: Vec3;
  /** Berechnete Wolken (Vorgabe an). */
  wolken?: boolean;
  /** Bildschirmorte der Orte nach jedem Bild (dasselbe Objekt wird wiederverwendet — nicht aufbewahren). */
  beiOrt?: (orte: Record<string, OrtAmSchirm>) => void;
  nachBild?: () => void;
}

export interface ErdeMessung { bilder: number; mittelMs: number; puffer: string; stufe: Stufe | null; webgl: 1 | 2 }

export interface ErdeMotor {
  /** Neuer Blickpunkt — die Kamera fährt weich hin (`sofort`: springen). */
  setzeBlick(b: Blick, sofort?: boolean): void;
  setzeOrte(o: readonly ErdeOrt[]): void;
  setzeBoegen(b: readonly ErdeBogen[]): void;
  setzeNetz(n: ErdeOptionen['netz']): void;
  setzeSonne(s: Vec3 | undefined): void;
  /** Andere Farben der Ebene (Orte, Bögen, Netz) — z. B. beim bewussten Wechsel des Modus von Vision Control; ohne Neustart des Motors. */
  setzeFarben(f: ErdeOptionen['farben']): void;
  /** Ein beliebiger Ort der Erde auf der Fläche — im Stand der laufenden Fahrt. */
  ort(lat: number, lon: number, hoch?: number): SchirmPunkt;
  /** Wo die Kamera gerade steht. */
  blick(): Required<Blick>;
  messung(): ErdeMessung;
  zerstoere(): void;
}

export const SONNE_VORGABE: Vec3 = [-0.72, 0.34, 0.6];
/** Netz der Kugel: Längen × Breiten (Ecken < 65 536, damit kurze Kennzahlen reichen). */
const NETZ_LAENGEN = 192, NETZ_BREITEN = 96;
const MESS_FENSTER = 90;
/** Kleinste Rechengröße des Puffers, wenn das Gerät nicht mitkommt. */
const SKALA_MIN = 0.5;
/** Erst unter rund 22 Bildern je Sekunde gilt ein Gerät als zu langsam — ein Browser, der selbst auf 30 drosselt (Stromsparen), zählt nicht. */
const LANGSAM_MS = 45;
/**
 * Die Wolken wandern (Umlauf je Sekunde im Bogenmaß) und ändern ihre Form sehr langsam; das Rundbild wird nur alle 20 s neu gerechnet
 * (die Form ändert sich so langsam, dass man den Wechsel nicht sieht — das Wandern übernimmt die Verschiebung beim Lesen).
 */
const WOLKEN_LAUF = 0.012, WOLKEN_TAKT = 20000;
const WOLKEN_BREITE: Record<Stufe, number> = { '2k': 2048, '4k': 4096, '8k': 4096 };
/** Anisotrope Filterung bis 16 (scharf auch am flachen Rand der Kugel). */
const ANISOTROPIE_MAX = 16;
/** 2D-Ebene: Einblenden eines Orts, Aufbau eines Bogens, Umlauf des Lichts auf dem Bogen, Ring-Puls (ms). */
const ORT_EIN = 500, BOGEN_EIN = 1400, BOGEN_UMLAUF = 3400, PULS_DAUER = 1400;
const norm3 = (v: Vec3): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

type GL = WebGLRenderingContext | WebGL2RenderingContext;
interface Programm { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }

function baueProgramm(gl: GL, ecken: string, flaechen: string, uniforms: readonly string[], attribute: readonly string[]): Programm | null {
  const shader = (art: number, quelle: string) => {
    const s = gl.createShader(art);
    if (!s) return null;
    gl.shaderSource(s, quelle); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('Erde: Shader', gl.getShaderInfoLog(s)); gl.deleteShader(s); return null; }
    return s;
  };
  const v = shader(gl.VERTEX_SHADER, ecken), f = shader(gl.FRAGMENT_SHADER, flaechen);
  if (!v || !f) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, v); gl.attachShader(p, f);
  attribute.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  gl.deleteShader(v); gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('Erde: Programm', gl.getProgramInfoLog(p)); gl.deleteProgram(p); return null; }
  const u: Programm['u'] = {};
  for (const n of uniforms) u[n] = gl.getUniformLocation(p, n);
  return { p, u };
}

/** Das Kugelnetz: Orte im Erd-Rahmen (x = 90° Ost, y = Nord, z = Nullmeridian), Bildkoordinaten, Dreiecke gegen den Uhrzeigersinn. */
export function kugelNetz(laengen = NETZ_LAENGEN, breiten = NETZ_BREITEN): { ort: Float32Array; uv: Float32Array; index: Uint16Array } {
  const n = (laengen + 1) * (breiten + 1);
  const ort = new Float32Array(n * 3), uv = new Float32Array(n * 2), index = new Uint16Array(laengen * breiten * 6);
  let k = 0;
  for (let j = 0; j <= breiten; j++) for (let i = 0; i <= laengen; i++, k++) {
    const lat = Math.PI / 2 - (j / breiten) * Math.PI, lon = -Math.PI + (i / laengen) * 2 * Math.PI, c = Math.cos(lat);
    ort[k * 3] = c * Math.sin(lon); ort[k * 3 + 1] = Math.sin(lat); ort[k * 3 + 2] = c * Math.cos(lon);
    uv[k * 2] = i / laengen; uv[k * 2 + 1] = j / breiten;
  }
  let m = 0;
  for (let j = 0; j < breiten; j++) for (let i = 0; i < laengen; i++) {
    const a = j * (laengen + 1) + i, b = a + 1, c = a + laengen + 1, d = c + 1;
    index[m++] = a; index[m++] = c; index[m++] = b; index[m++] = b; index[m++] = c; index[m++] = d;
  }
  return { ort, uv, index };
}

/**
 * Startet die Erde. `leinwand` trägt das WebGL-Bild, `ebene` (darüber, gleich groß) Netz, Bögen und Orte.
 * Liefert null, wenn es kein WebGL gibt — dann zeigt die Komponente ihren Rückfall.
 */
export function starteErde(leinwand: HTMLCanvasElement, ebene: HTMLCanvasElement | null, opt: ErdeOptionen, start: { blick: Blick; orte?: readonly ErdeOrt[]; boegen?: readonly ErdeBogen[] }): ErdeMotor | null {
  const attribute: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
  let webgl: 1 | 2 = 2;
  const kontext = (): GL | null => {
    const zwei = leinwand.getContext('webgl2', attribute) as WebGL2RenderingContext | null;
    if (zwei) { webgl = 2; return zwei; }
    webgl = 1;
    return leinwand.getContext('webgl', attribute) as WebGLRenderingContext | null;
  };
  let gl = kontext();
  if (!gl) return null;
  const stift = ebene ? ebene.getContext('2d') : null;

  let kugel: Programm | null = null, hof: Programm | null = null, wolkenP: Programm | null = null;
  let gelaendeAn = 0, wolkenFotoAn = 0;
  let puffer: { ort: WebGLBuffer | null; uv: WebGLBuffer | null; index: WebGLBuffer | null; ecke: WebGLBuffer | null } = { ort: null, uv: null, index: null, ecke: null };
  let tex: { tag: WebGLTexture | null; nacht: WebGLTexture | null; wolken: WebGLTexture | null; gelaende: WebGLTexture | null; wolkenFoto: WebGLTexture | null } = { tag: null, nacht: null, wolken: null, gelaende: null, wolkenFoto: null };
  let wolkenFb: WebGLFramebuffer | null = null, wolkenBreite = 0, wolkenZuletzt = -1e9;
  let dreiecke = 0, maxTextur = 2048, anisotropie: { ext: EXT_texture_filter_anisotropic; max: number } | null = null;
  let stufe: Stufe | null = null, ladeNr = 0, ladend: Stufe | null = null, zerstoert = false;
  const wolkenAn = opt.wolken !== false;

  let ziel = blickVoll(start.blick);
  let fahrt: Fahrt = fahrtStart(ziel);
  let P: Projektion = projektion(fahrt.ist);
  let sonne = norm3(opt.sonne ?? SONNE_VORGABE);
  let netz = opt.netz;
  let orte: (ErdeOrt & { seit: number })[] = [];
  let boegen: (ErdeBogen & { seit: number; w: number; schluessel: string })[] = [];
  const amSchirm: Record<string, OrtAmSchirm> = {};

  const messen = process.env.NODE_ENV !== 'production' || leinwand.hasAttribute('data-messen');
  let skala = 1;
  const dpr = () => Math.min(opt.dprMax, window.devicePixelRatio || 1) * skala;
  let breiteCss = 1, hoeheCss = 1, dichte = 1;

  function textur(g: GL, mip: boolean): WebGLTexture | null {
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    return t;
  }
  /** Ein Bildpunkt als Platzhalter, bis das Foto da ist (Tag: tiefes Meer · Nacht: dunkel) — Naturfarbe, kein Token. */
  function platzhalter(g: GL, t: WebGLTexture | null, wert: [number, number, number]) {
    g.bindTexture(g.TEXTURE_2D, t);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGB, 1, 1, 0, g.RGB, g.UNSIGNED_BYTE, new Uint8Array(wert));
  }

  function aufbauen(): boolean {
    const g = gl;
    if (!g) return false;
    kugel = baueProgramm(g, KUGEL_ECKEN, KUGEL_FLAECHEN, KUGEL_UNIFORMS, ['aOrt', 'aUv']);
    hof = baueProgramm(g, RECHTECK_ECKEN, HOF_FLAECHEN, HOF_UNIFORMS, ['aEcke']);
    wolkenP = wolkenAn ? baueProgramm(g, WOLKEN_ECKEN, WOLKEN_FLAECHEN, WOLKEN_UNIFORMS, ['aEcke']) : null;
    if (!kugel || !hof || (wolkenAn && !wolkenP)) return false;
    const n = kugelNetz();
    dreiecke = n.index.length;
    puffer = { ort: g.createBuffer(), uv: g.createBuffer(), index: g.createBuffer(), ecke: g.createBuffer() };
    g.bindBuffer(g.ARRAY_BUFFER, puffer.ort); g.bufferData(g.ARRAY_BUFFER, n.ort, g.STATIC_DRAW);
    g.bindBuffer(g.ARRAY_BUFFER, puffer.uv); g.bufferData(g.ARRAY_BUFFER, n.uv, g.STATIC_DRAW);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, puffer.index); g.bufferData(g.ELEMENT_ARRAY_BUFFER, n.index, g.STATIC_DRAW);
    g.bindBuffer(g.ARRAY_BUFFER, puffer.ecke); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
    maxTextur = g.getParameter(g.MAX_TEXTURE_SIZE) as number;
    const ext = g.getExtension('EXT_texture_filter_anisotropic');
    anisotropie = ext ? { ext, max: Math.min(ANISOTROPIE_MAX, g.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) } : null;
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, 0);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    tex = { tag: textur(g, false), nacht: textur(g, false), wolken: textur(g, true), gelaende: textur(g, false), wolkenFoto: textur(g, false) };
    platzhalter(g, tex.tag, [9, 22, 46]);
    platzhalter(g, tex.nacht, [0, 0, 0]);
    platzhalter(g, tex.wolken, [0, 0, 0]);
    // Gelände: eben (0,5/0,5) und Land — bis das Bild da ist, rät der Shader das Wasser aus der Farbe (uGelaendeAn = 0).
    platzhalter(g, tex.gelaende, [128, 128, 0]);
    platzhalter(g, tex.wolkenFoto, [0, 0, 0]);
    gelaendeAn = 0; wolkenFotoAn = 0;
    wolkenFb = wolkenAn ? g.createFramebuffer() : null;
    wolkenBreite = 0; wolkenZuletzt = -1e9; stufe = null; ladend = null;
    g.disable(g.DEPTH_TEST);
    g.enable(g.CULL_FACE); g.cullFace(g.BACK); g.frontFace(g.CCW);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.clearColor(0, 0, 0, 0);
    return true;
  }
  if (!aufbauen()) return null;

  // ── Bilder: erst klein, dann scharf ──
  const handy = istHandyGeraet;
  function wunschStufe(): Stufe {
    const speicher = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    // Der Bedarf folgt dem ZIEL der Fahrt (und der vollen Pixeldichte) — so ist das scharfe Bild schon unterwegs, wenn die Kamera ankommt.
    const radiusPx = Math.max(ziel.radius, fahrt.ist.radius) * Math.min(opt.dprMax, window.devicePixelRatio || 1);
    return stufeWaehlen(opt.qualitaet, { radiusPx, maxTextur, handy: handy(), ...(typeof speicher === 'number' ? { speicherGb: speicher } : {}) });
  }
  function ladeBild(adresse: string): Promise<HTMLImageElement> {
    return new Promise((ok, nein) => {
      const b = new Image();
      b.decoding = 'async';
      b.onload = () => ok(b); b.onerror = () => nein(new Error(`Erde: Bild fehlt (${adresse})`));
      b.src = adresse;
    });
  }
  function hochladen(g: GL, t: WebGLTexture | null, b: HTMLImageElement, format: number) {
    g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, format, format, g.UNSIGNED_BYTE, b);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    if (anisotropie) g.texParameterf(g.TEXTURE_2D, anisotropie.ext.TEXTURE_MAX_ANISOTROPY_EXT, anisotropie.max);
    g.generateMipmap(g.TEXTURE_2D);
  }
  async function lade(s: Stufe) {
    if (ladend === s) return;
    ladend = s;
    const nr = ++ladeNr, kontextBeiStart = gl;
    try {
      // Das Wolkenfoto gibt es nur in einer Stufe — es kommt einmal mit (auch nach Kontextverlust), Fehlen ist kein Abbruch.
      const [tag, nacht, gelaende, wolkenFoto] = await Promise.all([ladeBild(opt.bild('tag', s)), ladeBild(opt.bild('nacht', s)),
        ladeBild(opt.bild('gelaende', s)).catch(() => null), wolkenAn && !wolkenFotoAn ? ladeBild(opt.bild('wolken', s)).catch(() => null) : Promise.resolve(null)]);
      const g = gl;
      if (zerstoert || nr !== ladeNr || !g || g !== kontextBeiStart || g.isContextLost()) return;
      hochladen(g, tex.tag, tag, g.RGB);
      // Nachtlichter (grau) und Wolkenfoto: nur die Helligkeit zählt — ein Kanal spart drei Viertel des Speichers. Warm getönt wird im Shader.
      hochladen(g, tex.nacht, nacht, g.LUMINANCE);
      if (gelaende) { hochladen(g, tex.gelaende, gelaende, g.RGB); gelaendeAn = 1; }
      if (wolkenFoto) { hochladen(g, tex.wolkenFoto, wolkenFoto, g.LUMINANCE); wolkenFotoAn = 1; }
      stufe = s;
      wolkenZuletzt = -1e9;
      ladend = null;
      pruefeStufe();
      zeichneJetzt();
    } catch (e) {
      if (nr === ladeNr) ladend = null;
      console.warn(String((e as Error)?.message ?? e));
    }
  }
  /** Fehlt noch die passende Stufe? Ohne Bild erst die kleine (schnell da), sonst gleich die nötige. Nie zurück auf kleiner. */
  function pruefeStufe() {
    if (zerstoert || ladend) return;
    const w = wunschStufe();
    if (!stufe) { void lade('2k'); return; }
    if (STUFE_BREITE[w] > STUFE_BREITE[stufe]) void lade(w);
  }

  function groesse() {
    const r = leinwand.getBoundingClientRect();
    breiteCss = Math.max(1, r.width); hoeheCss = Math.max(1, r.height);
    dichte = dpr();
    const w = Math.max(1, Math.round(breiteCss * dichte)), h = Math.max(1, Math.round(hoeheCss * dichte));
    if (leinwand.width !== w || leinwand.height !== h) { leinwand.width = w; leinwand.height = h; }
    if (ebene && (ebene.width !== w || ebene.height !== h)) { ebene.width = w; ebene.height = h; }
  }

  // ── Wolken: das Rundbild auffrischen ──
  function wolkenRechnen(g: GL, zeit: number) {
    if (!wolkenP || !wolkenFb) return;
    const breite = Math.min(WOLKEN_BREITE[stufe ?? '2k'], maxTextur);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, tex.wolken);
    if (breite !== wolkenBreite) {
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, breite, breite / 2, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      wolkenBreite = breite;
    }
    g.bindFramebuffer(g.FRAMEBUFFER, wolkenFb);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex.wolken, 0);
    g.viewport(0, 0, breite, breite / 2);
    g.disable(g.BLEND); g.disable(g.CULL_FACE);
    g.useProgram(wolkenP.p);
    g.uniform1f(wolkenP.u.uZeit, zeit);
    g.uniform1f(wolkenP.u.uFotoAn, wolkenFotoAn);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex.wolkenFoto); g.uniform1i(wolkenP.u.uFoto, 0);
    g.bindBuffer(g.ARRAY_BUFFER, puffer.ecke);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.disableVertexAttribArray(1);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.bindTexture(g.TEXTURE_2D, tex.wolken);
    g.generateMipmap(g.TEXTURE_2D);
    g.enable(g.BLEND); g.enable(g.CULL_FACE);
  }

  // ── Die 2D-Ebene: Netz, Bögen, Orte ──
  /** Zieht den Großkreis a → b bis zur Stelle `bis`. `grenze` > 0: nur die Vorderseite, zum Rand hin abgeschnitten (Netz); 0: auch, was über den Rand ragt (Bögen). */
  function linie(c: CanvasRenderingContext2D, a: Koordinate, b: Koordinate, hub: number, bis: number, stuecke: number, grenze: number): SchirmPunkt | null {
    let erst = true, kopf: SchirmPunkt | null = null;
    c.beginPath();
    for (let i = 0; i <= stuecke; i++) {
      const s = Math.min(i / stuecke, bis), g = grosskreis(a, b, s), q = aufSchirm(P, g[0], g[1], bogenHoehe(hub, s));
      if (grenze > 0 ? q.z < grenze : !q.vorne) { erst = true; kopf = null; } else { if (erst) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y); erst = false; kopf = q; }
      if (i / stuecke >= bis) break;
    }
    c.stroke();
    return kopf;
  }
  function ebeneZeichnen(jetzt: number) {
    const c = stift;
    for (const k in amSchirm) delete amSchirm[k];
    for (const o of orte) { const q = aufSchirm(P, o.lat, o.lon, 1.012); amSchirm[o.id] = { x: q.x, y: q.y, vorne: q.vorne && q.z > 0.02 }; }
    if (!c || !ebene) return;
    c.setTransform(dichte, 0, 0, dichte, 0, 0);
    c.clearRect(0, 0, breiteCss, hoeheCss);
    if (P.a <= 0.01 || P.R < 1) return;
    const F = opt.farben, zeit = opt.ruhig ? 0 : jetzt;
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round'; c.lineJoin = 'round';
    // Leises Grundnetz
    if (netz.length) {
      c.lineWidth = 1; c.strokeStyle = F.netz;
      netz.forEach(([a, b], n) => {
        const w = winkel(a, b);
        c.globalAlpha = P.a * (0.2 + 0.08 * Math.sin(zeit / 1700 + n));
        linie(c, a, b, 0.05, 1, bogenStuecke(w), 0.08);
      });
    }
    // Bögen: bauen sich auf, dann läuft ein Licht darüber
    for (const b of boegen) {
      const farbe = b.ton === 'achtung' ? F.achtung : F.ruhig, alter = jetzt - b.seit;
      const fort = opt.ruhig ? 1 : Math.min(1, alter / BOGEN_EIN), weich = fort * fort * (3 - 2 * fort);
      const hub = bogenHub(b.w), stuecke = bogenStuecke(b.w);
      // Dunkler Grund, weicher Schein (breiter, leiser Strich statt Weichzeichner — der kostet auf großen Flächen zu viel), dann die Linie.
      c.globalCompositeOperation = 'source-over'; c.strokeStyle = F.grund; c.lineWidth = 4.5; c.globalAlpha = P.a * 0.28;
      linie(c, b.von, b.nach, hub, weich, stuecke, 0);
      c.globalCompositeOperation = 'lighter'; c.strokeStyle = farbe;
      c.lineWidth = 7; c.globalAlpha = P.a * 0.1; linie(c, b.von, b.nach, hub, weich, stuecke, 0);
      c.lineWidth = 3.6; c.globalAlpha = P.a * 0.16; linie(c, b.von, b.nach, hub, weich, stuecke, 0);
      c.lineWidth = 1.7; c.globalAlpha = P.a * 0.72;
      const kopf = linie(c, b.von, b.nach, hub, weich, stuecke, 0);
      let licht: SchirmPunkt | null = null;
      if (weich < 1) licht = kopf;
      else if (!opt.ruhig) {
        const t = ((alter - BOGEN_EIN) % BOGEN_UMLAUF) / BOGEN_UMLAUF, s = t * t * (3 - 2 * t), g = grosskreis(b.von, b.nach, s);
        const q = aufSchirm(P, g[0], g[1], bogenHoehe(hub, s));
        if (q.vorne) {
          licht = q;
          // kurzer heller Schweif hinter dem Licht
          c.globalAlpha = P.a * 0.9; c.lineWidth = 2.2;
          c.beginPath(); let erst = true;
          for (let i = 0; i <= 8; i++) { const u = Math.max(0, s - 0.09 * (1 - i / 8)), h = grosskreis(b.von, b.nach, u), r = aufSchirm(P, h[0], h[1], bogenHoehe(hub, u)); if (!r.vorne) { erst = true; continue; } if (erst) c.moveTo(r.x, r.y); else c.lineTo(r.x, r.y); erst = false; }
          c.stroke();
        }
      }
      if (licht) {
        c.fillStyle = farbe; c.globalAlpha = P.a * 0.22; c.beginPath(); c.arc(licht.x, licht.y, 8, 0, 6.2832); c.fill();
        c.globalAlpha = P.a; c.fillStyle = F.kern; c.beginPath(); c.arc(licht.x, licht.y, 3, 0, 6.2832); c.fill();
      }
    }
    // Orte: Punkt mit hellem Kern, auf Wunsch mit Ring-Puls
    orte.forEach((o, n) => {
      const q = amSchirm[o.id];
      if (!q.vorne) return;
      const farbe = o.ton === 'achtung' ? F.achtung : F.ruhig, an = opt.ruhig ? 1 : Math.min(1, (jetzt - o.seit) / ORT_EIN);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = P.a * an * 0.4; c.fillStyle = F.grund;
      c.beginPath(); c.arc(q.x, q.y, 11, 0, 6.2832); c.fill();
      c.globalCompositeOperation = 'lighter'; c.fillStyle = farbe;
      c.globalAlpha = P.a * an * 0.14; c.beginPath(); c.arc(q.x, q.y, 10, 0, 6.2832); c.fill();
      c.globalAlpha = P.a * an * 0.2; c.beginPath(); c.arc(q.x, q.y, 6.5, 0, 6.2832); c.fill();
      if (o.puls) {
        const ph = opt.ruhig ? 0.35 : ((zeit / PULS_DAUER) + n * 0.37) % 1;
        c.globalAlpha = P.a * (1 - ph) * 0.9 * an; c.strokeStyle = farbe; c.lineWidth = 1.5;
        c.beginPath(); c.arc(q.x, q.y, 5 + ph * 26, 0, 6.2832); c.stroke();
      }
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = P.a * an; c.fillStyle = farbe; c.beginPath(); c.arc(q.x, q.y, 4.2, 0, 6.2832); c.fill();
      c.fillStyle = F.kern; c.beginPath(); c.arc(q.x, q.y, 1.8, 0, 6.2832); c.fill();
    });
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  // ── Ein Bild ──
  let bilder = 0, summeMs = 0, mittelMs = 0;
  const startZeit = performance.now();
  function zeichne(jetzt: number) {
    const g = gl;
    if (!g || g.isContextLost() || !kugel || !hof) return;
    const t0 = messen ? performance.now() : 0;
    const zeit = opt.ruhig ? 0 : (jetzt - startZeit) / 1000;
    P = projektion(fahrt.ist);
    // Wolkenbild: beim ersten Bild und nach jedem neuen Foto, sonst im Takt (im Standbild nie von selbst).
    if (wolkenAn && (wolkenBreite === 0 || wolkenZuletzt < -1e8 || (!opt.ruhig && jetzt - wolkenZuletzt >= WOLKEN_TAKT))) { wolkenRechnen(g, zeit); wolkenZuletzt = jetzt; }
    g.viewport(0, 0, leinwand.width, leinwand.height);
    g.clear(g.COLOR_BUFFER_BIT);
    if (P.a > 0.003 && P.R >= 1) {
      const mx = P.gx * dichte, my = P.gy * dichte, R = P.R * dichte;
      // Lichthof
      g.useProgram(hof.p);
      g.uniform2f(hof.u.uMitte, mx, my); g.uniform2f(hof.u.uFlaeche, leinwand.width, leinwand.height);
      g.uniform1f(hof.u.uHalb, R * HOF_WEITE); g.uniform1f(hof.u.uRadius, R); g.uniform1f(hof.u.uAlpha, P.a);
      g.uniform3f(hof.u.uSonne, sonne[0], sonne[1], sonne[2]);
      g.disable(g.CULL_FACE);
      g.bindBuffer(g.ARRAY_BUFFER, puffer.ecke);
      g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      g.disableVertexAttribArray(1);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      // Kugel
      g.enable(g.CULL_FACE);
      g.useProgram(kugel.p);
      g.uniformMatrix3fv(kugel.u.uDreh, false, drehMatrix(P));
      g.uniform2f(kugel.u.uMitte, mx, my); g.uniform2f(kugel.u.uFlaeche, leinwand.width, leinwand.height);
      g.uniform1f(kugel.u.uRadius, R); g.uniform1f(kugel.u.uAlpha, P.a);
      g.uniform3f(kugel.u.uSonne, sonne[0], sonne[1], sonne[2]);
      g.uniform1f(kugel.u.uWolkenDreh, -(zeit * WOLKEN_LAUF) / (2 * Math.PI));
      g.uniform1f(kugel.u.uWolkenAn, wolkenAn ? 1 : 0);
      g.uniform1f(kugel.u.uGelaendeAn, gelaendeAn);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex.tag); g.uniform1i(kugel.u.uTag, 0);
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, tex.nacht); g.uniform1i(kugel.u.uNacht, 1);
      g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, tex.wolken); g.uniform1i(kugel.u.uWolken, 2);
      g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, tex.gelaende); g.uniform1i(kugel.u.uGelaende, 3);
      g.activeTexture(g.TEXTURE0);
      g.bindBuffer(g.ARRAY_BUFFER, puffer.ort); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);
      g.bindBuffer(g.ARRAY_BUFFER, puffer.uv); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 2, g.FLOAT, false, 0, 0);
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, puffer.index);
      g.drawElements(g.TRIANGLES, dreiecke, g.UNSIGNED_SHORT, 0);
    }
    ebeneZeichnen(jetzt);
    opt.beiOrt?.(amSchirm);
    opt.nachBild?.();
    bilder++;
    if (messen) {
      summeMs += performance.now() - t0;
      const d = leinwand.dataset;
      if (bilder % 30 === 0) { mittelMs = summeMs / 30; summeMs = 0; d.mittelMs = mittelMs.toFixed(2); }
      if (bilder % 30 === 0 || bilder === 1 || (stufe ?? '') !== d.stufe) { d.bilder = String(bilder); d.puffer = `${leinwand.width}x${leinwand.height}`; d.stufe = stufe ?? ''; d.webgl = String(webgl); }
    }
  }

  // ── Schleife: gedeckelt, pausiert außer Sicht ──
  let bild = 0, laeuft = false, imBild = true, letztes = 0, naechstes = 0;
  let abstandSumme = 0, abstandZahl = 0;
  const soll = 1000 / Math.max(1, opt.fps);
  function schritt(jetzt: number) {
    if (!laeuft) return;
    bild = requestAnimationFrame(schritt);
    // Gleitet gerade etwas über die Bühne (Fenster, Raster, Manni — lib/make-one/bewegungs-takt.ts), zeichnet die Erde gedrosselt; zu späte
    // Bilder in dieser Zeit zählen nicht für die Verkleinerung (sonst machte jedes Öffnen die Erde dauerhaft unschärfer).
    const bewegt = bewegtGerade(jetzt);
    if (jetzt < naechstes - 1) return;
    const dt = letztes ? Math.min(0.1, (jetzt - letztes) / 1000) : 0;
    if (bewegt) { abstandSumme = 0; abstandZahl = 0; }
    else if (letztes) {
      abstandSumme += jetzt - letztes; abstandZahl++;
      if (abstandZahl >= MESS_FENSTER) {
        // Kommt das Gerät nicht mit, wird kleiner gerechnet (und vom Browser hochgezogen) — lieber etwas weicher als ruckelnd.
        if (abstandSumme / abstandZahl > Math.max(soll * 1.7, LANGSAM_MS) && skala > SKALA_MIN) { skala = Math.max(SKALA_MIN, skala * 0.8); groesse(); }
        abstandSumme = 0; abstandZahl = 0;
      }
    }
    letztes = jetzt; naechstes = Math.max(naechstes + (bewegt ? soll * DROSSEL_FAKTOR : soll), jetzt);
    if (dt > 0) fahrt = fahrtSchritt(fahrt, ziel, dt);
    zeichne(jetzt);
  }
  function anwerfen() {
    if (zerstoert) return;
    if (opt.ruhig) { fahrt = fahrtStart(ziel); zeichne(performance.now()); return; }
    if (laeuft || !imBild || document.hidden || (gl && gl.isContextLost())) return;
    laeuft = true; letztes = 0; naechstes = 0; abstandSumme = 0; abstandZahl = 0;
    bild = requestAnimationFrame(schritt);
  }
  function anhalten() { laeuft = false; if (bild) cancelAnimationFrame(bild); bild = 0; }
  /** Im Standbild (oder pausiert im Bild) nach einer Änderung einmal neu zeichnen. */
  function zeichneJetzt() { if (zerstoert) return; if (opt.ruhig) { fahrt = fahrtStart(ziel); zeichne(performance.now()); } else if (!laeuft && imBild && !document.hidden) zeichne(performance.now()); }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { groesse(); pruefeStufe(); zeichneJetzt(); }) : null;
  ro?.observe(leinwand);
  const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(e => {
    imBild = e.some(x => x.isIntersecting);
    if (imBild) anwerfen(); else anhalten();
  }) : null;
  io?.observe(leinwand);
  const sichtbarkeit = () => { if (document.hidden) anhalten(); else anwerfen(); };
  document.addEventListener('visibilitychange', sichtbarkeit);
  const verloren = (e: Event) => { e.preventDefault(); anhalten(); ladeNr++; ladend = null; };
  const zurueck = () => {
    gl = kontext();
    if (gl && aufbauen()) { groesse(); pruefeStufe(); anwerfen(); }
  };
  leinwand.addEventListener('webglcontextlost', verloren);
  leinwand.addEventListener('webglcontextrestored', zurueck);

  const jetzt0 = performance.now();
  orte = (start.orte ?? []).map(o => ({ ...o, seit: jetzt0 }));
  boegen = (start.boegen ?? []).map(b => ({ ...b, seit: jetzt0, w: winkel(b.von, b.nach), schluessel: bogenSchluessel(b) }));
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
      const jetzt = performance.now(), alt = new Map(orte.map(x => [x.id, x.seit]));
      orte = o.map(x => ({ ...x, seit: alt.get(x.id) ?? jetzt }));
      zeichneJetzt();
    },
    setzeBoegen(b) {
      const jetzt = performance.now(), alt = new Map(boegen.map(x => [x.schluessel, x.seit]));
      boegen = b.map(x => { const k = bogenSchluessel(x); return { ...x, seit: alt.get(k) ?? jetzt, w: winkel(x.von, x.nach), schluessel: k }; });
      zeichneJetzt();
    },
    setzeNetz(n) { netz = n; zeichneJetzt(); },
    setzeSonne(s) { sonne = norm3(s ?? SONNE_VORGABE); zeichneJetzt(); },
    setzeFarben(f) { opt.farben = f; zeichneJetzt(); },
    ort: (lat, lon, hoch = 1) => aufSchirm(P, lat, lon, hoch),
    blick: () => ({ ...fahrt.ist }),
    messung: () => ({ bilder, mittelMs, puffer: `${leinwand.width}x${leinwand.height}`, stufe, webgl }),
    zerstoere() {
      zerstoert = true; ladeNr++;
      anhalten();
      ro?.disconnect(); io?.disconnect();
      document.removeEventListener('visibilitychange', sichtbarkeit);
      leinwand.removeEventListener('webglcontextlost', verloren);
      leinwand.removeEventListener('webglcontextrestored', zurueck);
      const g = gl;
      if (g && !g.isContextLost()) {
        g.deleteBuffer(puffer.ort); g.deleteBuffer(puffer.uv); g.deleteBuffer(puffer.index); g.deleteBuffer(puffer.ecke);
        for (const p of [kugel, hof, wolkenP]) if (p) g.deleteProgram(p.p);
        for (const t of Object.values(tex)) g.deleteTexture(t);
        if (wolkenFb) g.deleteFramebuffer(wolkenFb);
        // Kontext erst freigeben, wenn die Leinwand wirklich weg ist (React startet im Strict Mode auf DERSELBEN Leinwand neu).
        setTimeout(() => { if (!leinwand.isConnected && !g.isContextLost()) g.getExtension('WEBGL_lose_context')?.loseContext(); }, 0);
      }
      gl = null;
    },
  };
}

const bogenSchluessel = (b: ErdeBogen) => `${b.von[0]},${b.von[1]}>${b.nach[0]},${b.nach[1]}`;
