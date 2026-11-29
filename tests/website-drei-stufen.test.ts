// Wächter „drei Stufen“ (29.11.): makeinnovation.de führt direkt zur Marke an die passende Stelle (Stufe 1 → 2), Pakete und Preise
// stehen erst dort (Stufe 3: makestudios.de/pakete/…, makerevenue.de zeigt seine Stufen selbst). Die 18 Übersichten und Produktseiten
// zu Sichtbarkeit und Vertrieb gibt es bei makeinnovation.de nicht mehr; ihre Adressen leiten dauerhaft weiter.
// Rot wird dieser Test, wenn eine alte Seite zurückkehrt, ein Verweis wieder auf sie zeigt, eine Weiterleitung fehlt oder ein
// Verweis zur Marke auf einen Abschnitt zeigt, den es dort nicht gibt.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const wurzel = process.cwd();
const DACH = join(wurzel, 'fokusinnovation');
const MARKEN: Record<string, string> = { 'makestudios.de': join(wurzel, 'prototype/make-studios'), 'makerevenue.de': join(wurzel, 'prototype/make-revenue') };

/** alte Adresse → Ziel der Weiterleitung */
const WEG: Record<string, string> = {
  '/sichtbarkeit': 'https://makestudios.de/',
  '/sichtbarkeit/social-media': 'https://makestudios.de/pakete/social-media/',
  '/sichtbarkeit/videos': 'https://makestudios.de/pakete/video/',
  '/sichtbarkeit/erklaervideo': 'https://makestudios.de/pakete/video/',
  '/sichtbarkeit/videostory': 'https://makestudios.de/pakete/video/',
  '/sichtbarkeit/video-serie': 'https://makestudios.de/pakete/video/',
  '/sichtbarkeit/homepages': 'https://makestudios.de/pakete/websites/',
  '/sichtbarkeit/homepage-landing': 'https://makestudios.de/pakete/websites/',
  '/sichtbarkeit/homepage-story': 'https://makestudios.de/pakete/websites/',
  '/sichtbarkeit/homepage-cinematic': 'https://makestudios.de/pakete/websites/',
  '/sichtbarkeit/pr-kommunikation': 'https://makestudios.de/pakete/pr/',
  '/sichtbarkeit/positionierung': 'https://makestudios.de/pakete/pr/',
  '/vertrieb': 'https://makerevenue.de/',
  '/vertrieb/tagesworkshop': 'https://makerevenue.de/vertrieb-auf-zeit/#tagesworkshop',
  '/vertrieb/head-of-sales': 'https://makerevenue.de/vertrieb-auf-zeit/',
  '/vertrieb/cso': 'https://makerevenue.de/vertrieb-auf-zeit/',
  '/in-den-markt': '/',
  '/ins-unternehmen': '/',
};
const ALT = Object.keys(WEG);

const seitenIn = (ordner: string, ohne: RegExp): string[] => {
  const aus: string[] = [];
  const lauf = (o: string) => {
    for (const n of readdirSync(o)) {
      const p = join(o, n);
      if (ohne.test(p)) continue;
      if (statSync(p).isDirectory()) lauf(p);
      else if (n.endsWith('.html')) aus.push(p);
    }
  };
  lauf(ordner);
  return aus;
};
const dachSeiten = seitenIn(DACH, /\/(inhalt|logo-vorschlaege|dateien)(\/|$)/);
const hrefs = (html: string): string[] => [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&'));

describe('makeinnovation.de: die alten Seiten sind weg', () => {
  it('keiner der 18 Ordner wird noch ausgeliefert, die Sitemap nennt keinen', () => {
    for (const p of ALT) expect(existsSync(join(DACH, p, 'index.html')), p).toBe(false);
    const sitemap = readFileSync(join(DACH, 'sitemap.xml'), 'utf8');
    for (const p of ALT) expect(sitemap, p).not.toContain('<loc>https://makeinnovation.de' + p + '/</loc>');
  });

  it('kein Verweis einer Seite zeigt noch auf eine der alten Adressen', () => {
    expect(dachSeiten.length).toBeGreaterThan(40);
    const alt = new Set(ALT.map(p => p + '/'));
    const treffer: string[] = [];
    for (const datei of dachSeiten) for (const h of hrefs(readFileSync(datei, 'utf8'))) {
      const pfad = h.replace(/^https:\/\/makeinnovation\.de/, '').replace(/[?#].*$/, '');
      if (alt.has(pfad) || alt.has(pfad + '/')) treffer.push(datei.slice(DACH.length) + ' → ' + h);
    }
    expect(treffer, treffer.slice(0, 10).join('\n')).toEqual([]);
  });
});

describe('Vorbau: jede alte Adresse leitet dauerhaft an die passende Stelle', () => {
  const caddy = readFileSync(join(wurzel, 'deploy/caddy/Caddyfile'), 'utf8');
  const a = caddy.indexOf('\nmakeinnovation.de {');
  const block = caddy.slice(a, caddy.indexOf('\n}', a));
  const regeln = new Map<string, string>();
  for (const [, name, pfade] of block.matchAll(/^\t@(alt\w+) path (.+)$/gm)) {
    const ziel = block.match(new RegExp('^\\tredir @' + name + ' (\\S+) 301$', 'm'))?.[1];
    if (ziel) for (const p of pfade.trim().split(/\s+/)) regeln.set(p, ziel);
  }

  it.each(Object.entries(WEG))('%s → %s', (von, nach) => {
    for (const schreibweise of [von, von + '/', von + '/index.html']) expect(regeln.get(schreibweise), schreibweise).toBe(nach);
  });

  it('keine Weiterleitung trifft eine Seite, die es noch gibt', () => {
    for (const p of regeln.keys()) {
      if (!p.endsWith('/')) continue;
      expect(existsSync(join(DACH, p, 'index.html')), p).toBe(false);
    }
  });
});

describe('Verweise zu den Marken treffen eine Seite und einen Abschnitt, die es gibt', () => {
  const ziele = new Map<string, string>();
  for (const datei of dachSeiten) for (const h of hrefs(readFileSync(datei, 'utf8'))) {
    const m = h.match(/^https:\/\/(makestudios\.de|makerevenue\.de)(\/[^#?]*)?(?:\?[^#]*)?(#.*)?$/);
    if (m) ziele.set(h, datei.slice(DACH.length));
  }
  for (const ziel of Object.values(WEG)) if (ziel.startsWith('https://')) ziele.set(ziel, 'Weiterleitung');

  it('es gibt Verweise in die Abschnitte der Marken', () => {
    const alle = [...ziele.keys()];
    for (const muss of ['https://makestudios.de/#reels', 'https://makestudios.de/#social', 'https://makestudios.de/#video', 'https://makestudios.de/#entwuerfe', 'https://makestudios.de/#pr-angebot', 'https://makerevenue.de/vertrieb-auf-zeit/#tagesworkshop', 'https://makerevenue.de/vertrieb-auf-zeit/#vergleich', 'https://makerevenue.de/systemvertrieb/']) expect(alle, muss).toContain(muss);
  });

  it('jede Seite und jeder Anker existiert', () => {
    const fehler: string[] = [];
    for (const [h, von] of ziele) {
      const m = h.match(/^https:\/\/(makestudios\.de|makerevenue\.de)(\/[^#?]*)?(?:\?[^#]*)?(?:#(.*))?$/)!;
      const pfad = m[2] ?? '/';
      const datei = join(MARKEN[m[1]], pfad, pfad.endsWith('/') ? 'index.html' : '');
      if (!existsSync(datei)) { fehler.push(h + ' (Seite fehlt, aus ' + von + ')'); continue; }
      if (m[3] && !new RegExp('\\sid="' + m[3].replace(/[^\w-]/g, '') + '"').test(readFileSync(datei, 'utf8'))) fehler.push(h + ' (Anker fehlt, aus ' + von + ')');
    }
    expect(fehler, fehler.join('\n')).toEqual([]);
  });
});

describe('makestudios.de: Pakete und Preise stehen dort, nicht mehr bei makeinnovation.de', () => {
  const ordner = MARKEN['makestudios.de'];
  const start = readFileSync(join(ordner, 'index.html'), 'utf8');

  it.each(['social-media', 'video', 'websites', 'pr'])('/pakete/%s/ gibt es, in Sie-Form, mit Preisen nur aus der Preisliste', (id) => {
    const html = readFileSync(join(ordner, 'pakete', id, 'index.html'), 'utf8');
    expect(html).toMatch(/data-preis="[a-z-]+"/);
    const sichtbar = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ');
    expect(sichtbar).not.toMatch(/\b(du|dein|deine|dir|dich)\b/i);
    expect(sichtbar).not.toMatch(/[—–]/);
    expect(readFileSync(join(ordner, 'sitemap.xml'), 'utf8')).toContain('<loc>https://makestudios.de/pakete/' + id + '/</loc>');
  });

  it.each([['social', 'pakete/social-media/'], ['reels', 'pakete/video/'], ['video', 'pakete/video/'], ['entwuerfe', 'pakete/websites/'], ['pr-angebot', 'pakete/pr/']])('der Abschnitt #%s führt zu %s', (anker, ziel) => {
    const a = start.search(new RegExp('<section[^>]*\\sid="' + anker + '"'));
    expect(a, 'Abschnitt fehlt').toBeGreaterThan(-1);
    const abschnitt = start.slice(a, start.indexOf('</section>', a));
    expect(abschnitt).toMatch(new RegExp('href="/?' + ziel.replace(/\//g, '\\/') + '"'));
  });

  it('kein Verweis führt mehr zu den alten Produktseiten', () => {
    for (const datei of seitenIn(ordner, /\/(logo-entwuerfe|_vorlage)(\/|$)/)) expect(readFileSync(datei, 'utf8'), datei.slice(ordner.length)).not.toMatch(/makeinnovation\.de\/(sichtbarkeit|vertrieb)\//);
    for (const datei of seitenIn(MARKEN['makerevenue.de'], /^$/)) expect(readFileSync(datei, 'utf8'), datei).not.toMatch(/makeinnovation\.de\/(sichtbarkeit|vertrieb)\//);
  });
});
