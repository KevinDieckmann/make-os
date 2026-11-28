import fs from 'node:fs'; import path from 'node:path';
const W = process.argv[2];
const S = [['i', 3391, path.join(W, 'fokusinnovation'), ['inhalt', 'assets/logo-vorschlaege', 'werkzeug']], ['s', 3392, path.join(W, 'prototype/make-studios'), ['logo-entwuerfe', 'beispiele/_vorlage', 'beispiele/vendor']], ['r', 3393, path.join(W, 'prototype/make-revenue'), []]];
const alle = (d, aus, w, l = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name), rel = path.relative(w, p); if (aus.some(a => rel === a || rel.startsWith(a + '/'))) continue; if (e.isDirectory()) alle(p, aus, w, l); else if (e.name.endsWith('.html')) l.push(rel); } return l; };
const jobs = [];
for (const [k, port, w, aus] of S) for (const rel of alle(w, aus, w).sort()) { const u = '/' + rel.replace(/index\.html$/, ''); jobs.push({ name: '', titel: k + ' ' + u, url: `http://localhost:${port}${u}`, w: 390, h: 844, lade: u === '/' ? 3500 : 1300 }); }
fs.writeFileSync('jobs-alle.json', JSON.stringify(jobs, null, 1)); console.log(jobs.length + ' Seiten');
