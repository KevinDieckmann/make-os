#!/usr/bin/env node
// ─── MAKE OS — Luftbilder der Stadt-Ansicht laden (19.12.2026, Vision Control › Stadt-Blick) ─────────────────────────────────────────
// Jede Instanz lädt ihre Bilder selbst aus offenen Diensten (Lizenzen in lib/welt/staedte.json) — die Bilder liegen NICHT im Repo
// und nicht in public/ (zu groß; Next liefert public nur, was beim Bauen da war). Ziel: MAKE_OS_WELT_BILDER, sonst <Repo>/.welt-bilder
// (dieselbe Regel wie lib/welt/stadt-bilder.ts). Je Ort zwei Fassungen: <ort>-8k.jpg (bis 8192 px, ~0,2–0,3 m je Pixel) und <ort>-2k.jpg (Vorschau, schnell).
// Ruft nur die Dienste aus der Datei auf; schreibt nur unter <Ziel>/<stadt>/. Ohne --neu bleiben vorhandene Bilder liegen.
//   node scripts/welt-bilder-laden.mjs [--stadt berlin] [--nur savignyplatz,kudamm] [--neu]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(path.join(WURZEL, 'package.json'))('sharp');
const daten = JSON.parse(fs.readFileSync(path.join(WURZEL, 'lib/welt/staedte.json'), 'utf8'));
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const neu = process.argv.includes('--neu');
const nur = arg('--nur')?.split(',');
const stadtId = arg('--stadt');

const R = 6378137;
function bbox(lat, lon, breiteM, hoeheM) {
  const k = 1 / Math.cos((lat * Math.PI) / 180);
  const x = (R * lon * Math.PI) / 180, y = R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const w = (breiteM * k) / 2, h = (hoeheM * k) / 2;
  return [x - w, y - h, x + w, y + h].map(v => v.toFixed(1)).join(',');
}
const groesse = o => o.px ?? [8192, Math.round((8192 * o.hoeheM) / o.breiteM)];

// Ein Abruf mit bis zu vier Versuchen — der Dienst antwortet unter Last gelegentlich 502.
async function abrufen(url) {
  let fehler = '';
  for (let versuch = 1; versuch <= 4; versuch++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(300_000) });
      if (r.ok && (r.headers.get('content-type') ?? '').startsWith('image/jpeg')) return Buffer.from(await r.arrayBuffer());
      fehler = `Dienst antwortet ${r.status} ${r.headers.get('content-type')}`;
    } catch (e) { fehler = String(e?.message ?? e); }
    if (versuch < 4) await new Promise(f => setTimeout(f, 15_000 * versuch));
  }
  throw new Error(fehler);
}

async function hole(dienst, o, ziel, aussen) {
  const [w, h] = groesse(o);
  const [x0, y0, x1, y1] = bbox(o.lat, o.lon, o.breiteM, o.hoeheM).split(',').map(Number);
  const karte = (bx, bw, bh) => `${dienst.url}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${dienst.ebene}&STYLES=&CRS=EPSG:3857&BBOX=${bx.map(v => v.toFixed(1)).join(',')}&WIDTH=${bw}&HEIGHT=${bh}&FORMAT=image/jpeg`;
  // Manche Dienste liefern nur bis `maxPx` je Seite (Brandenburg 4096) — dann in Kacheln holen und zusammensetzen.
  const max = dienst.maxPx ?? 8192, sx = Math.ceil(w / max), sy = Math.ceil(h / max);
  let roh;
  try {
    if (sx === 1 && sy === 1) roh = await abrufen(karte([x0, y0, x1, y1], w, h));
    else {
      const teile = [];
      for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
        const px0 = Math.round((w * i) / sx), px1 = Math.round((w * (i + 1)) / sx);
        const py0 = Math.round((h * j) / sy), py1 = Math.round((h * (j + 1)) / sy);
        // Bildzeilen laufen von oben (Norden) nach unten, Mercator-y von unten nach oben.
        const bx = [x0 + ((x1 - x0) * px0) / w, y1 - ((y1 - y0) * py1) / h, x0 + ((x1 - x0) * px1) / w, y1 - ((y1 - y0) * py0) / h];
        teile.push({ input: await abrufen(karte(bx, px1 - px0, py1 - py0)), left: px0, top: py0 });
      }
      roh = await sharp({ create: { width: w, height: h, channels: 3, background: '#000' } }).composite(teile).jpeg({ quality: 95 }).toBuffer();
    }
  } catch (e) { throw new Error(`${o.id}: ${e?.message ?? e}`); }
  let bild = sharp(roh);
  if (aussen) {
    // Außerhalb der Landesgrenze liefert der Dienst Weiß — auf den dunklen Grund der Hülle setzen.
    const { data, info } = await bild.raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += info.channels) if (data[i] > 246 && data[i + 1] > 246 && data[i + 2] > 246) { data[i] = aussen[0]; data[i + 1] = aussen[1]; data[i + 2] = aussen[2]; }
    bild = sharp(data, { raw: info });
  }
  await bild.clone().jpeg({ quality: 84, mozjpeg: true, progressive: true }).toFile(`${ziel}-8k.jpg`);
  await bild.clone().resize(2048).jpeg({ quality: 80, mozjpeg: true, progressive: true }).toFile(`${ziel}-2k.jpg`);
  return [w, h];
}

const fehlgeschlagen = [];
for (const stadt of daten.staedte.filter(s => !stadtId || s.id === stadtId)) {
  const ordner = path.join(path.resolve(process.env.MAKE_OS_WELT_BILDER || path.join(WURZEL, '.welt-bilder')), stadt.id);
  fs.mkdirSync(ordner, { recursive: true });
  const auftraege = [{ ...stadt.karte, id: 'karte' }, ...stadt.orte.map(o => ({ ...o, dienst: o.dienst ?? stadt.karte.dienst }))];
  const nachweise = new Set();
  for (const o of auftraege) {
    nachweise.add(daten.dienste[o.dienst].nachweis + ' — ' + daten.dienste[o.dienst].lizenz);
    if (nur && !nur.includes(o.id)) continue;
    const ziel = path.join(ordner, o.id);
    if (!neu && fs.existsSync(`${ziel}-8k.jpg`) && fs.existsSync(`${ziel}-2k.jpg`)) { console.log(`${stadt.id}/${o.id}: schon da`); continue; }
    try {
      const [w, h] = await hole(daten.dienste[o.dienst], o, ziel, o.id === 'karte' ? stadt.karte.aussenFarbe : undefined);
      console.log(`${stadt.id}/${o.id}: ${w} × ${h}, ${(fs.statSync(`${ziel}-8k.jpg`).size / 1e6).toFixed(1)} MB`);
    } catch (e) { fehlgeschlagen.push(o.id); console.error(`${stadt.id}/${o.id}: nicht geladen — ${e.message}`); }
  }
  fs.writeFileSync(path.join(ordner, 'QUELLE.md'), `# Luftbilder ${stadt.name}\n\nGeladen mit scripts/welt-bilder-laden.mjs aus offenen Diensten:\n\n${[...nachweise].map(n => `- ${n}`).join('\n')}\n`);
}
if (fehlgeschlagen.length) { console.error(`Nicht geladen: ${fehlgeschlagen.join(', ')} — später erneut aufrufen (vorhandene werden übersprungen).`); process.exitCode = 1; }
