// Abnahme vor dem Upload: prüft die drei Auslieferungen auf der Platte.
// Aufruf: node pruefen.mjs <website-upload>
import fs from 'node:fs';
import path from 'node:path';

const W = process.argv[2];
const SEITEN = [
  { name: 'makeinnovation.de', wurzel: path.join(W, 'fokusinnovation'), anrede: 'du', aus: ['inhalt', 'assets/logo-vorschlaege', 'werkzeug'] },
  { name: 'makestudios.de', wurzel: path.join(W, 'prototype/make-studios'), anrede: 'sie', aus: ['logo-entwuerfe'] },
  { name: 'makerevenue.de', wurzel: path.join(W, 'prototype/make-revenue'), anrede: 'sie', aus: [] },
];
const VERBOTEN = ['MAKE OS', 'MakeOS', 'Make OS', 'OneBuddy', 'One Buddy', 'Heartbeat', 'Reachout', 'KD Management', 'KEMARIS', 'Kemaris', 'Subunternehmer', 'Investor', 'Podcast', 'Lorem', 'TODO', 'Platzhalter', 'XXX', 'Gastro', 'Immobilien', 'Enterprise', 'ZOE', 'Nexo'];
const RECHT = /(impressum|datenschutz|agb|widerruf)/;

const alle = (d, aus, wurzel, liste = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name), rel = path.relative(wurzel, p);
    if (aus.some(a => rel === a || rel.startsWith(a + '/'))) continue;
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) alle(p, aus, wurzel, liste); else liste.push(p);
  }
  return liste;
};
const ohneTags = h => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const ziel = (wurzel, von, url) => {
  let u = url.split('#')[0].split('?')[0];
  if (!u) return von;
  try { u = decodeURIComponent(u); } catch {}
  let p = u.startsWith('/') ? path.join(wurzel, u) : path.join(path.dirname(von), u);
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  return p;
};

let muss = 0, soll = 0;
const M = (s, t) => { muss++; console.log('  MUSS  ' + s + ': ' + t); };
const S = (s, t) => { soll++; console.log('  soll  ' + s + ': ' + t); };

for (const site of SEITEN) {
  console.log('\n===== ' + site.name);
  const dateien = alle(site.wurzel, site.aus, site.wurzel);
  const html = dateien.filter(f => f.endsWith('.html'));
  const idCache = new Map();
  const ids = f => { if (!idCache.has(f)) { const t = fs.readFileSync(f, 'utf8'); idCache.set(f, new Set([...t.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]))); } return idCache.get(f); };
  const titel = new Map(), beschr = new Map(), extern = new Map(), app = new Map();
  let links = 0;
  for (const f of html) {
    const rel = '/' + path.relative(site.wurzel, f).replace(/index\.html$/, '');
    const t = fs.readFileSync(f, 'utf8');
    // Verweise
    for (const m of t.matchAll(/\s(href|src|poster|data-src|data-poster|action)="([^"]*)"/g)) {
      const u = m[2].trim();
      if (!u || u.startsWith('mailto:') || u.startsWith('tel:') || u.startsWith('data:') || u.startsWith('javascript:')) { if (u.startsWith('javascript:')) M(rel, 'javascript:-Verweis'); continue; }
      if (/^https?:\/\//.test(u) || u.startsWith('//')) { const h = u.replace(/^https?:\/\//, '').split('/')[0]; extern.set(h, (extern.get(h) || 0) + 1); if (m[1] === 'src') S(rel, 'fremde Quelle ' + u); continue; }
      if (/^\/(api\/|erstgespraech|anfrage|check\?|newsletter|buchen)/.test(u)) { app.set(u.split('?')[0], (app.get(u.split('?')[0]) || 0) + 1); continue; }
      links++;
      const p = ziel(site.wurzel, f, u);
      if (!fs.existsSync(p)) { M(rel, m[1] + ' ins Leere: ' + u); continue; }
      const anker = u.split('#')[1];
      if (anker && p.endsWith('.html') && !ids(p).has(anker)) M(rel, 'Anker fehlt: ' + u);
    }
    for (const m of t.matchAll(/\ssrcset="([^"]*)"/g)) for (const teil of m[1].split(',')) { const u = teil.trim().split(/\s+/)[0]; if (u && !/^https?:/.test(u) && !fs.existsSync(ziel(site.wurzel, f, u))) M(rel, 'srcset ins Leere: ' + u); }
    // CSP
    if (/\sstyle="/.test(t)) M(rel, 'style-Attribut (CSP): ' + (t.match(/<[^>]*\sstyle="[^"]*"/) || [''])[0].slice(0, 90));
    if (/<style[\s>]/.test(t)) M(rel, '<style>-Block (CSP)');
    for (const m of t.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>/g)) if (!/application\/(ld\+)?json/.test(m[1])) M(rel, 'Skript im Text (CSP): <script' + m[1] + '>');
    if (/\son[a-z]+="/.test(t)) M(rel, 'on…-Attribut (CSP): ' + (t.match(/\son[a-z]+="[^"]*"/) || [''])[0]);
    // Kopf
    const ti = (t.match(/<title>([^<]*)<\/title>/) || [])[1], be = (t.match(/<meta name="description" content="([^"]*)"/) || [])[1];
    if (!ti) M(rel, 'kein Titel'); else { titel.set(ti, [...(titel.get(ti) || []), rel]); }
    if (!be && !/404/.test(rel)) S(rel, 'keine Beschreibung'); else if (be) beschr.set(be, [...(beschr.get(be) || []), rel]);
    if (!/<html[^>]*lang="de/.test(t)) M(rel, 'lang fehlt');
    const h1 = (t.match(/<h1[\s>]/g) || []).length; if (h1 !== 1) S(rel, h1 + ' h1');
    if (!/name="robots" content="[^"]*noindex/.test(t)) S(rel, 'kein noindex (Vorschau soll noindex sein)');
    if (!/name="viewport"/.test(t)) M(rel, 'viewport fehlt');
    for (const m of t.matchAll(/<img\b([^>]*)>/g)) { if (!/\salt=/.test(m[1])) S(rel, 'Bild ohne alt: ' + m[1].slice(0, 70)); }
    // Text
    const text = ohneTags(t);
    const recht = RECHT.test(rel);
    for (const w of VERBOTEN) { const i = text.indexOf(w); if (i >= 0) M(rel, 'Wort „' + w + '“: …' + text.slice(Math.max(0, i - 40), i + 50) + '…'); }
    if (!recht) { const m = text.match(/.{0,40}[—–].{0,40}/); if (m) S(rel, 'Gedankenstrich: …' + m[0] + '…'); }
    const fokus = [...text.matchAll(/.{0,25}\bFokus\b.{0,25}/g)].filter(m => !/Fokus Abend/.test(m[0]));
    if (fokus.length) S(rel, '„Fokus“ ohne Abend: …' + fokus[0][0] + '…');
    if (/\bmake\s(Innovation|Studios|Revenue)|\bMake\s(Innovation|Studios|Revenue)/.test(text)) S(rel, 'MAKE nicht groß');
    if (!recht) {
      if (site.anrede === 'du') { const m = text.match(/.{0,40}\b(Sie|Ihnen|Ihre[rmns]?|Ihr)\b.{0,40}/); if (m && !/^\s*Sie\b/.test(m[0])) S(rel, 'Sie statt du? …' + m[0] + '…'); }
      else { const m = text.match(/.{0,40}\b(du|dir|dich|dein[e]?[rmns]?|Du|Dir|Dich|Dein[e]?[rmns]?)\b.{0,40}/); if (m) S(rel, 'du statt Sie? …' + m[0] + '…'); }
    }
    if (/undefined|\[object Object\]|NaN\b|\{\{|\}\}/.test(text)) M(rel, 'Baurest im Text: ' + (text.match(/.{0,30}(undefined|\[object Object\]|NaN\b|\{\{|\}\}).{0,30}/) || [''])[0]);
  }
  for (const [k, v] of titel) if (v.length > 1) S(v.join(' , '), 'gleicher Titel: ' + k);
  for (const [k, v] of beschr) if (v.length > 1) S(v.join(' , '), 'gleiche Beschreibung');
  // Dateien neben HTML
  for (const f of dateien.filter(f => /\.(json|webmanifest)$/.test(f))) { try { JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { M(path.relative(site.wurzel, f), 'JSON kaputt: ' + e.message); } }
  for (const f of dateien.filter(f => /\.(md|mjs|map|tgz|zip|log|sh|ts|py|DS_Store)$/.test(f))) S(path.relative(site.wurzel, f), 'Arbeitsdatei in der Auslieferung?');
  for (const f of dateien) { const g = fs.statSync(f).size; if (g > 1500000 && !/\.(mp4|webm|mov)$/.test(f)) S(path.relative(site.wurzel, f), 'groß: ' + (g / 1e6).toFixed(1) + ' MB'); }
  // CSS: url(...) und JS: offensichtliche Pfade
  for (const f of dateien.filter(f => f.endsWith('.css'))) { const t = fs.readFileSync(f, 'utf8'); for (const m of t.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) { const u = m[1]; if (u.startsWith('data:') || /^https?:/.test(u) || u.startsWith('#')) continue; if (!fs.existsSync(ziel(site.wurzel, f, u))) M(path.relative(site.wurzel, f), 'url() ins Leere: ' + u); } }
  // Nexo
  const nj = dateien.find(f => f.endsWith('nexo-inhalt.json'));
  if (!nj) M('nexo-inhalt.json', 'fehlt'); else {
    const n = JSON.parse(fs.readFileSync(nj, 'utf8'));
    const start = fs.readFileSync(path.join(site.wurzel, 'index.html'), 'utf8');
    for (const w of n.wege || []) { if (w.href && !/^https?:/.test(w.href) && !w.href.startsWith('#') && !fs.existsSync(ziel(site.wurzel, path.join(site.wurzel, 'index.html'), w.href))) M('nexo wege', 'href ins Leere: ' + w.href); }
    for (const fr of n.fragen || []) { if (fr.mehr && fr.mehr.href && !/^https?:/.test(fr.mehr.href) && !fs.existsSync(ziel(site.wurzel, path.join(site.wurzel, 'index.html'), fr.mehr.href))) M('nexo fragen', 'mehr ins Leere: ' + fr.mehr.href); }
    const txt = JSON.stringify(n);
    for (const w of VERBOTEN) if (txt.includes(w)) M('nexo-inhalt.json', 'Wort „' + w + '“');
    if (/[—–]/.test(txt)) S('nexo-inhalt.json', 'Gedankenstrich');
    console.log('  nexo: ' + (n.fragen || []).length + ' Fragen, ' + (n.wege || []).length + ' Wege, ' + (n.impulse || []).length + ' Impulse');
  }
  // Sitemap
  const sm = path.join(site.wurzel, 'sitemap.xml');
  if (fs.existsSync(sm)) { const t = fs.readFileSync(sm, 'utf8'); let n = 0; for (const m of t.matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)) { n++; if (!fs.existsSync(ziel(site.wurzel, sm, m[1] || '/'))) M('sitemap.xml', 'Seite fehlt: ' + m[1]); } console.log('  sitemap: ' + n + ' Seiten, html auf Platte: ' + html.length); } else M('sitemap.xml', 'fehlt');
  for (const d of ['robots.txt', 'favicon.ico', '404.html', 'llms.txt']) if (!fs.existsSync(path.join(site.wurzel, d))) M(d, 'fehlt');
  console.log('  App-Strecken: ' + [...app].map(([h, n]) => h + '×' + n).join(', ')); console.log('  ' + html.length + ' Seiten, ' + links + ' innere Verweise geprüft; fremde Ziele: ' + [...extern].map(([h, n]) => h + '×' + n).join(', '));
}
console.log('\nMUSS: ' + muss + ' · soll: ' + soll);
