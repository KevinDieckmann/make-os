#!/usr/bin/env node
// ─── MAKE OS — Bilder der Erde aufbereiten (22.12.2026, Welt in 4K) ─────────────────────────────────────────────────────────────────
// Reproduzierbar aus LOKALEN Eingaben (NASA, gemeinfrei — Quellen und Adressen in public/welt/QUELLE.md); das Skript lädt NICHTS aus dem
// Netz und schreibt nur nach public/welt (bzw. --ziel). Eingaben in einem Ordner (--roh, Vorgabe ./nasa-roh):
//   elev.jpg   GEBCO-Höhen der Blue Marble NG, 21600 × 10800, grau (0 = Meeresspiegel, 255 ≈ 6400 m)
//   bath.jpg   GEBCO-Meerestiefen der Blue Marble NG, 21600 × 10800, grau (255 = Land, darunter Wasser)
//   bm-gray.jpg Black Marble 2016, 3 km, grau, 13500 × 6750 (Nachtlichter)
//   wolken.jpg Blue Marble „cloud_combined“, 2048 × 1024 (Wolkendecke)
// Ausgabe je Stufe (2k · 4k · 8k):
//   gelaende-<stufe>.jpg  R/G = Neigung der Oberfläche nach Ost/Nord (Normalkarte, 0,5 = eben) · B = Wasser (255) / Land (0), weiche Küste
//   nacht-<stufe>.jpg     Nachtlichter grau (ein Kanal) — warm getönt wird erst im Shader
// und einmal wolken-2k.jpg (grau; feiner wird es im Shader mit Rauschen).
//   node scripts/welt-texturen.mjs --roh <ordner> [--ziel public/welt] [--nur 2k,4k]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(path.join(WURZEL, 'package.json'))('sharp');
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const ROH = path.resolve(arg('--roh') ?? 'nasa-roh');
const ZIEL = path.resolve(arg('--ziel') ?? path.join(WURZEL, 'public/welt'));
const STUFEN = { '2k': 2048, '4k': 4096, '8k': 8192 };
const nur = arg('--nur')?.split(',') ?? Object.keys(STUFEN);

/** Höhe in Metern je Grauwert der GEBCO-Höhenkarte. */
const METER_JE_WERT = 6400 / 255;
const ERDRADIUS = 6371000;
/** Überhöhung des Reliefs: im Original sind selbst Gebirge aus dem All flach; je feiner die Stufe, desto steiler die echten Hänge — darum sinkt sie mit der Breite. */
const ueberhoehung = breite => 26 * Math.sqrt(2048 / breite);

const eingabe = n => {
  const p = path.join(ROH, n);
  if (!fs.existsSync(p)) { console.error(`Fehlt: ${p}`); process.exit(1); }
  return p;
};
const gross = p => sharp(p, { limitInputPixels: false });

async function gelaende(breite) {
  const hoehe = breite / 2;
  const h = (await gross(eingabe('elev.jpg')).greyscale().resize(breite, hoehe, { kernel: 'lanczos3' }).blur(0.6).raw().toBuffer());
  // Wasser: in der Tiefenkarte ist nur Land genau 255 — erst scharf trennen, dann verkleinern (die Küste wird dabei weich).
  const wasser = await gross(eingabe('bath.jpg')).greyscale().threshold(255).negate().resize(breite, hoehe, { kernel: 'cubic' }).raw().toBuffer();
  const aus = Buffer.alloc(breite * hoehe * 3);
  const k = ueberhoehung(breite), dy = (Math.PI * ERDRADIUS) / hoehe;
  for (let y = 0; y < hoehe; y++) {
    const lat = Math.PI / 2 - ((y + 0.5) / hoehe) * Math.PI;
    const dx = Math.max(dy * 0.05, (2 * Math.PI * ERDRADIUS * Math.cos(lat)) / breite);
    const yo = Math.max(0, y - 1), yu = Math.min(hoehe - 1, y + 1);
    for (let x = 0; x < breite; x++) {
      const xl = (x - 1 + breite) % breite, xr = (x + 1) % breite;
      // Neigung (Meter je Meter): nach Ost über die Spalten, nach Nord gegen die Zeilen (Zeile 0 = Norden).
      const ost = ((h[y * breite + xr] - h[y * breite + xl]) * METER_JE_WERT) / (2 * dx);
      const nord = ((h[yo * breite + x] - h[yu * breite + x]) * METER_JE_WERT) / ((yu - yo) * dy);
      let nx = -ost * k, ny = -nord * k;
      const l = Math.hypot(nx, ny, 1);
      nx /= l; ny /= l;
      const i = (y * breite + x) * 3;
      aus[i] = Math.round(127.5 + nx * 127.5); aus[i + 1] = Math.round(127.5 + ny * 127.5); aus[i + 2] = wasser[y * breite + x];
    }
  }
  // 4:4:4 — die drei Kanäle sind unabhängige Daten, keine Farbe (Farbunterabtastung würde Wasser und Neigung verschmieren).
  await sharp(aus, { raw: { width: breite, height: hoehe, channels: 3 } }).jpeg({ quality: 88, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(path.join(ZIEL, `gelaende-${breite === 2048 ? '2k' : breite === 4096 ? '4k' : '8k'}.jpg`));
}

async function nacht(stufe, breite) {
  await gross(eingabe('bm-gray.jpg')).greyscale().resize(breite, breite / 2, { kernel: 'lanczos3' }).toColourspace('b-w')
    .jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(ZIEL, `nacht-${stufe}.jpg`));
}

async function wolken() {
  await gross(eingabe('wolken.jpg')).greyscale().resize(2048, 1024).toColourspace('b-w').jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(ZIEL, 'wolken-2k.jpg'));
}

fs.mkdirSync(ZIEL, { recursive: true });
for (const s of nur) {
  const b = STUFEN[s];
  if (!b) { console.error(`Unbekannte Stufe: ${s}`); process.exit(1); }
  await gelaende(b);
  await nacht(s, b);
  for (const n of [`gelaende-${s}.jpg`, `nacht-${s}.jpg`]) console.log(n, (fs.statSync(path.join(ZIEL, n)).size / 1e6).toFixed(2), 'MB');
}
await wolken();
console.log('wolken-2k.jpg', (fs.statSync(path.join(ZIEL, 'wolken-2k.jpg')).size / 1e6).toFixed(2), 'MB');
