#!/usr/bin/env node
// ─── MAKE OS — Privat-Umzug (Etappe 2, 27.11.) ──────────────────────────────────────────────────────────────────────────
// Füllt einen NEUEN, leeren Datenordner der privaten Instanz aus dem Datenordner der vollen Instanz. Die Quelle wird nur gelesen.
// Regeln: lib/instanz/umzug/regeln.ts (rein), Ablauf: lib/instanz/umzug/lauf.ts.
//
//   Probelauf (Standard, schreibt nichts):
//     MAKE_OS_DATEN_SCHLUESSEL=<alt> MAKE_OS_PEPPER=<alt> MAKE_OS_ZIEL_PEPPER=<neu> \
//       node scripts/privat-umzug.mjs --quelle <alter Datenordner> --ziel <neuer, leerer Ordner>
//   Ausführen:  … MAKE_OS_ZIEL_DATEN_SCHLUESSEL=<neu> node scripts/privat-umzug.mjs --quelle … --ziel … --ausfuehren
//   Zählen, was später aus Business entfernt würde (führt NICHTS aus): --business-bereinigen
//
// Ausgabe: nur Bestandsnamen und Zähler (nie Werte, nie Namen). Bericht nach dem Ausführen: <ziel>/system/umzug-bericht.json.
// Exit: 0 gut · 2 Eingaben/Inhalt (nichts geschrieben) · 3 eine App hält einen Ordner · 1 Fehler beim Schreiben.

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { skriptSperreOderAbbruch } from '../lib/store/schreiber.mjs';

const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const aufruf = process.cwd();
process.env.TZ ??= 'Europe/Berlin';

const args = process.argv.slice(2);
const wert = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const BEKANNT = new Set(['--quelle', '--ziel', '--ausfuehren', '--business-bereinigen', '--json']);
const fremd = args.filter((a, i) => a.startsWith('--') && !BEKANNT.has(a) && !['--quelle', '--ziel'].includes(args[i - 1]));
if (fremd.length || !wert('--quelle') || !wert('--ziel')) {
  console.error('Aufruf: node scripts/privat-umzug.mjs --quelle <alter Datenordner> --ziel <neuer, leerer Ordner> [--ausfuehren] [--business-bereinigen] [--json]');
  process.exit(2);
}
const quelle = path.resolve(aufruf, wert('--quelle'));
await skriptSperreOderAbbruch(quelle, 'Der Privat-Umzug');

const require = createRequire(import.meta.url);
const jiti = require('jiti')(fileURLToPath(import.meta.url), { alias: { '@': wurzel }, interopDefault: true, cache: false });
const { privatUmzugLaufen, UmzugAbbruch, BERICHT_DATEI } = jiti('../lib/instanz/umzug/lauf.ts');

try {
  const b = await privatUmzugLaufen({
    quelle, ziel: path.resolve(aufruf, wert('--ziel')), cwd: aufruf,
    ausfuehren: args.includes('--ausfuehren'), businessBereinigen: args.includes('--business-bereinigen'),
  });
  if (args.includes('--json')) { console.log(JSON.stringify(b, null, 2)); process.exit(0); }
  console.log(`${b.probelauf ? 'PROBELAUF — nichts geschrieben' : 'Ausgeführt'} · Ziel-Format ${b.format} · Ziel-Pepper ${b.zielPepper}`);
  console.log('\nBestand                                  Klasse      vorher  privat  business  weg');
  for (const z of b.bestaende) console.log(`${z.name.padEnd(40)} ${z.klasse.padEnd(10)} ${String(z.vorher).padStart(7)} ${String(z.privat).padStart(7)} ${String(z.business).padStart(9)} ${String(z.weg).padStart(4)}`);
  console.log(`\nZusammenhänge: ${Object.entries(b.kontext).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  console.log(`Dateien: Ablage ${b.dateien.ablage} · Bilder ${b.dateien.bilder} · fehlen ${b.dateien.fehlen}`);
  if (b.kalenderNachGoogle.length) console.log(`Termine vor dem Umzug nach Google ziehen: ${b.kalenderNachGoogle.length} (Kennungen mit --json)`);
  if (b.businessBereinigen) {
    console.log('\nBusiness bereinigen (nur gezählt, NICHTS entfernt):');
    for (const z of b.businessBereinigen) console.log(`  ${z.name}: ${z.entfernt}`);
  }
  if (b.hinweise.length) { console.log('\nHinweise:'); for (const h of b.hinweise) console.log(`  · ${h}`); }
  if (b.geschrieben) console.log(`\nGeschrieben: ${b.geschrieben.bestaende} Bestände, ${b.geschrieben.dateien} Dateien, zurückgelesen ${b.geschrieben.geprueft} · Bericht ${BERICHT_DATEI}`);
  process.exit(0);
} catch (e) {
  if (e instanceof UmzugAbbruch) { console.error('Abgebrochen:'); for (const g of e.gruende) console.error(`  · ${g}`); process.exit(e.code); }
  console.error('Fehler:', e instanceof Error ? e.message : e);
  process.exit(1);
}
