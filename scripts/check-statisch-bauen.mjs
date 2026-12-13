#!/usr/bin/env node
// ─── Check für die Website bündeln (13.12.) ────────────────────────────────────────────────────────────────────────────────────
// Baut aus statisch/check/ + components/check + lib/check EIN Skript und EIN Stylesheet für die statische Website:
//   node scripts/check-statisch-bauen.mjs <zielordner> [--daten <ordner>]
// <zielordner> = Ordner `check/` der Website-Quelle. Dort entstehen start.js, check.js und check.css. Mit --daten werden die Vorlagen
// (Fragen, Punkte, Texte) EINMAL als Dateien dorthin gelegt (<ordner>/<vorlage>/<name>.json) — vorhandene Dateien bleiben, denn
// ab dann sind sie Inhalt der Website und werden dort gepflegt. Die Website führt sie beim eigenen Bau zu check/daten.json zusammen.
// esbuild kommt nicht aus diesem Projekt: Pfad über ESBUILD=<…/node_modules/esbuild> (ein installiertes esbuild ab 0.19).

import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [ziel, ...rest] = process.argv.slice(2);
if (!ziel) { console.error('Zielordner fehlt.'); process.exit(2); }
const datenOrdner = rest[0] === '--daten' ? rest[1] : null;
if (!process.env.ESBUILD) { console.error('ESBUILD=<Pfad zu node_modules/esbuild> setzen.'); process.exit(2); }
const esbuild = createRequire(import.meta.url)(resolve(process.env.ESBUILD));

const VORLAGEN = join(HIER, 'lib/check/vorlagen');
/** Die Vorlagen kommen zur Laufzeit aus check/daten.json (statisch/check/start.ts setzt sie vor dem Laden) — nie fest im Skript. */
const datenZurLaufzeit = {
  name: 'check-daten',
  setup(b) {
    b.onResolve({ filter: /vorlagen\/[a-z-]+\/[a-z-]+\.json$/ }, a => {
      const m = /vorlagen\/([a-z-]+)\/([a-z-]+)\.json$/.exec(a.path);
      return { path: `${m[1]}/${m[2]}`, namespace: 'check-daten' };
    });
    b.onLoad({ filter: /.*/, namespace: 'check-daten' }, a => {
      const [vorlage, name] = a.path.split('/');
      return { contents: `export default globalThis.__makeCheckDaten.vorlagen[${JSON.stringify(vorlage)}][${JSON.stringify(name)}];`, loader: 'js' };
    });
    // Schrift: die Website liefert sie unter /assets/schriften (dieselbe Datei wie public/schriften der Anwendung).
    b.onResolve({ filter: /^\/schriften\// }, a => ({ path: a.path.replace(/^\/schriften\//, '/assets/schriften/'), external: true }));
  },
};

mkdirSync(ziel, { recursive: true });
const r = await esbuild.build({
  absWorkingDir: HIER,
  entryPoints: { start: 'statisch/check/start.ts', check: 'statisch/check/eintritt.tsx' },
  outdir: resolve(ziel),
  bundle: true, format: 'esm', minify: true, target: ['es2020'], platform: 'browser',
  entryNames: '[name]',
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  alias: { 'next/link': './statisch/check/link.tsx', '@': HIER },
  loader: { '.module.css': 'local-css' },
  plugins: [datenZurLaufzeit],
  legalComments: 'none', metafile: true, logLevel: 'warning',
});
const groessen = Object.entries(r.metafile.outputs).map(([p, o]) => `${p.split('/').pop()} ${(o.bytes / 1024).toFixed(0)} KB`);
console.log(`Check gebündelt → ${ziel}: ${groessen.join(' · ')}`);

if (datenOrdner) {
  let neu = 0;
  for (const v of readdirSync(VORLAGEN)) for (const d of readdirSync(join(VORLAGEN, v)).filter(x => x.endsWith('.json'))) {
    const nach = join(datenOrdner, v, d);
    if (existsSync(nach)) continue;
    mkdirSync(dirname(nach), { recursive: true });
    writeFileSync(nach, readFileSync(join(VORLAGEN, v, d)));
    neu++;
  }
  console.log(`Vorlagen: ${neu} neue Datei(en) nach ${datenOrdner} (vorhandene bleiben unberührt).`);
}
