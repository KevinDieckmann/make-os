// Wächter: Vorschau-Kennwort auf den Websites (Kevin 31.10.: „ein Kennwort, damit nicht alle direkt draufgucken können“;
// 12.11.: „auf jeder Seite einen kleinen Login, bis wir offiziell rausgehen“). Die GANZE Seite (auch die App-Pfade dort) fragt
// Benutzer + Kennwort ab; im Repo steht nur der bcrypt-Hash (base64), nie das Kennwort.
// Seit 12.11. liegt das Dach unter makeinnovation.de (vorher fokusinnovation.de); dazu kommen makestudios.de und makerevenue.de.
// Seit 06.12. (Meta-Prüfung WhatsApp Business): beim Dach sind NUR Startseite, Impressum, Datenschutz und ihre Dateien ohne Kennwort.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const caddy = readFileSync(join(process.cwd(), 'deploy/caddy/Caddyfile'), 'utf8');
/** Der Block `<adresse> { … }` bis zur schließenden Klammer am Zeilenanfang. */
const blockVon = (adresse: string): string => {
  const a = caddy.indexOf('\n' + adresse + ' {');
  return a < 0 ? '' : caddy.slice(a, caddy.indexOf('\n}', a) + 2);
};
const hashVon = (block: string): string | null => block.match(/basic_auth[^{]*\{\s*Besucher (\S+)\s*\}/)?.[1] ?? null;

describe('makeinnovation.de (das Dach) mit Vorschau-Kennwort', () => {
  const block = blockVon('makeinnovation.de');

  it('basic_auth steht vor allen Handlern des Blocks', () => {
    expect(block).toContain('basic_auth @vorschau bcrypt "MAKE Innovation" {');
    const auth = block.indexOf('basic_auth');
    expect(auth).toBeGreaterThan(0);
    expect(block).not.toContain('handle @app'); // 13.12.: von dieser Website geht nichts mehr an die App
    expect(auth).toBeLessThan(block.indexOf('\thandle {'));
  });

  it('der Benutzer heißt „Besucher“, das Kennwort steht nur als bcrypt-Hash da', () => {
    const m = hashVon(block);
    expect(m).not.toBeNull();
    const hash = Buffer.from(m!, 'base64').toString('utf8');
    expect(hash).toMatch(/^\$2a\$1[0-4]\$[./A-Za-z0-9]{53}$/);
  });

  it('ohne Kennwort (401) kommt ein kurzer Text, nicht die 404-Seite', () => {
    expect(block).toMatch(/@ohne_kennwort expression `\{err\.status_code\} == 401`/);
    expect(block).toMatch(/handle @ohne_kennwort \{[^}]*respond "[^"]+" 401/);
  });

  // Genau diese Pfade ohne Kennwort, alles andere bleibt Vorschau. Die Startseite war vom 06.12. bis 15.12. für die Meta-Prüfung offen;
  // seit 15.12. (Kevin: „alles hinter das Kennwort“) fragt auch sie wieder, samt Filmen, Team- und Event-Fotos.
  const OFFEN = ['/impressum', '/impressum/', '/impressum/index.html', '/datenschutz', '/datenschutz/', '/datenschutz/index.html',
    '/css/*', '/js/*', '/assets/bild/*', '/assets/schriften/*', '/assets/zeichen.svg', '/assets/zeichen-papier.svg',
    '/favicon.ico', '/site.webmanifest', '/robots.txt',
    // 13.12.: drei Folgeseiten (nach Newsletter-Anmeldung, nach Bestätigung, nach Terminbuchung) — man kommt von der offenen Startseite bzw. aus einer Mail.
    '/newsletter/bitte-bestaetigen/', '/newsletter/bestaetigt/', '/erstgespraech/gebucht/'];
  const offenePfade = (): string[] => (block.match(/^\t@vorschau not path (.+)$/m)?.[1] ?? '').trim().split(/\s+/);
  /** Caddy-Pfadmuster (nur `*` am Ende bzw. exakt), wie der path-Matcher sie hier nutzt. */
  const offen = (pfad: string): boolean => offenePfade().some((m) => (m.endsWith('*') ? pfad.startsWith(m.slice(0, -1)) : pfad === m));

  it('ohne Kennwort sind genau Startseite, Impressum, Datenschutz und ihre Dateien erreichbar', () => {
    expect(offenePfade()).toEqual(OFFEN);
    expect(block.match(/^\s*basic_auth /gm)?.length).toBe(1);
  });

  it('Signatur-Adressen springen ohne Kennwort zu Brevo (Kevin 13.12.)', () => {
    expect(block).toMatch(/^\tredir \/erstgespraech https:\/\/meet\.brevo\.com\/\S+ 302$/m);
    expect(block).toMatch(/^\tredir \/newsletter https:\/\/[a-z0-9]+\.sibforms\.com\/serve\/\S+ 302$/m);
  });

  it('alles andere fragt weiter nach dem Kennwort (Seiten, Vorlagen, Entwürfe, App-Wege)', () => {
    for (const pfad of ['/impressum/', '/datenschutz/', '/css/fokus.css', '/js/haus.js', '/assets/bild/logo.png',
      '/assets/schriften/schibsted-grotesk-latin.woff2', '/favicon.ico', '/newsletter/bitte-bestaetigen/', '/newsletter/bestaetigt/', '/erstgespraech/gebucht/']) expect(offen(pfad), pfad).toBe(true);
    for (const pfad of ['/', '/index.html', '/assets/kulisse/dach-1.mp4', '/assets/team/kevin-480.webp', '/assets/events/gruppe-kirche-1200.webp', '/preise/', '/kontakt/', '/ueber-uns/', '/innovation/', '/kostenlos/', '/bausteine/', '/events/', '/fragen/', '/404.html',
      '/impressum-alt/', '/datenschutzerklaerung/', '/assets/vorlagen/startseiten-check.pdf', '/assets/logo-vorschlaege/a.svg', '/inhalt/seite.json',
      '/LIESMICH.md', '/sitemap.xml', '/llms.txt', '/check', '/check/', '/check/danke/', '/kontakt/danke/', '/newsletter/', '/api/check', '/api/anfrage', '/anfrage', '/newsletter', '/api/newsletter', '/erstgespraech',
      '/buchen/x', '/api/buchung/x', '/api/unterlage', '/api/bestellung', '/api/website/inhalt', '/_next/static/a.js', '/schriften/a.woff2',
      '/9e808dbefe5dc092174a334135f7d894.txt']) expect(offen(pfad), pfad).toBe(false);
  });

  it('auch die offenen Seiten bleiben für Suchmaschinen gesperrt (X-Robots-Tag noindex überall, robots.txt sperrt alles)', () => {
    const koepfe = caddy.slice(caddy.indexOf('\n(fokus_koepfe) {'), caddy.indexOf('\n}', caddy.indexOf('\n(fokus_koepfe) {')) + 2);
    expect(koepfe).toContain('X-Robots-Tag "noindex, nofollow"');
    const ausliefern = block.slice(block.indexOf('\thandle {'));
    expect(ausliefern).toMatch(/root \* \/srv\/fokusinnovation\s+import fokus_koepfe/);
    for (const wege of block.match(/handle @(app|kontaktformular|bausteine) \{[\s\S]*?reverse_proxy/g) ?? []) expect(wege).toContain('X-Robots-Tag "noindex, nofollow"');
    const ordner = join(process.cwd(), 'fokusinnovation');
    const robots = readFileSync(join(ordner, 'robots.txt'), 'utf8');
    // Alle Abrufer gesperrt; einzige Ausnahme Metas Abrufdienst, und auch der nur für Startseite, Impressum, Datenschutz.
    const gruppen = robots.split(/\n\s*\n/).map(g => g.split('\n').filter(z => z && !z.startsWith('#')));
    const alle = gruppen.find(g => g.includes('User-agent: *'));
    expect(alle).toEqual(['User-agent: *', 'Disallow: /']);
    for (const g of gruppen.filter(g => g !== alle)) {
      expect(g[0], g.join(' | ')).toMatch(/^User-agent: (facebookexternalhit|meta-externalagent)$/);
      expect(g.slice(1).sort()).toEqual(['Allow: /$', 'Allow: /datenschutz/', 'Allow: /impressum/', 'Disallow: /'].sort());
    }
    for (const seite of ['index.html', 'impressum/index.html', 'datenschutz/index.html']) {
      expect(readFileSync(join(ordner, seite), 'utf8'), seite).toContain('<meta name="robots" content="noindex">');
    }
  });

  it('Hintergrund-Abfragen der offenen Seiten öffnen kein Anmeldefenster (401 ohne WWW-Authenticate), Seitenaufrufe schon', () => {
    expect(block).toMatch(/@ohne_kennwort_hintergrund \{\s*expression `\{err\.status_code\} == 401`\s*header Sec-Fetch-Mode cors no-cors same-origin websocket\s*\}/);
    expect(block).toMatch(/handle @ohne_kennwort_hintergrund \{\s*import fokus_koepfe\s*header -WWW-Authenticate\s*respond 401\s*\}/);
    expect(block).not.toMatch(/^\s*header Sec-Fetch-Mode[^\n]*navigate/m);
    expect(block.indexOf('handle @ohne_kennwort_hintergrund')).toBeLessThan(block.indexOf('handle @ohne_kennwort {'));
  });

  it('Impressum und Datenschutz nennen die Firma, wie sie im Register steht (MAKE Innovation GmbH, eingetragen 14.12.2026)', () => {
    const FIRMA = 'MAKE Innovation GmbH';
    const ordner = join(process.cwd(), 'fokusinnovation');
    const impressum = readFileSync(join(ordner, 'impressum/index.html'), 'utf8');
    expect(impressum).toContain('<h2>Angaben gemäß § 5 DDG</h2><address>' + FIRMA + '<br>');
    expect(impressum).toContain('Amtsgericht Cottbus, HRB 19873 CB');
    expect(readFileSync(join(ordner, 'datenschutz/index.html'), 'utf8')).toContain('<h2>Verantwortlich</h2><address>' + FIRMA + '<br>');
    for (const seite of ['index.html', 'impressum/index.html', 'datenschutz/index.html']) {
      const html = readFileSync(join(ordner, seite), 'utf8');
      expect(html, seite).not.toContain('KEMARIS');
      expect(html, seite).not.toContain('künftig MAKE');
    }
  });

  it('die www-Adresse und die frühere Adresse fokusinnovation.de leiten nur weiter (das Kennwort fragt die Hauptadresse)', () => {
    for (const adresse of ['www.makeinnovation.de', 'fokusinnovation.de, www.fokusinnovation.de']) {
      const b = blockVon(adresse);
      expect(b, adresse).toContain('redir https://makeinnovation.de{uri} 301');
      expect(b, adresse).not.toContain('basic_auth');
    }
  });
});

describe.each([['makestudios.de', 'MAKE Studios', '/srv/makestudios'], ['makerevenue.de', 'MAKE Revenue', '/srv/makerevenue']])('%s (Marke) mit Vorschau-Kennwort', (adresse, name, ordner) => {
  const block = blockVon(adresse);

  it('basic_auth steht vor dem Ausliefern, Benutzer „Besucher“, nur der bcrypt-Hash', () => {
    expect(block).toContain('basic_auth bcrypt "' + name + '" {');
    expect(block.indexOf('basic_auth')).toBeLessThan(block.indexOf('\thandle {'));
    const hash = Buffer.from(hashVon(block) ?? '', 'base64').toString('utf8');
    expect(hash).toMatch(/^\$2a\$1[0-4]\$[./A-Za-z0-9]{53}$/);
  });

  it('überall dasselbe Vorschau-Kennwort wie beim Dach', () => {
    expect(hashVon(block)).toBe(hashVon(blockVon('makeinnovation.de')));
  });

  it('liefert nur aus ihrem Ordner, für Suchmaschinen gesperrt, Arbeitsdateien nie', () => {
    expect(block).toContain('root * ' + ordner);
    expect(block).toContain('import marke_dateien');
    expect(block).not.toMatch(/reverse_proxy/);
    const dateien = caddy.slice(caddy.indexOf('\n(marke_dateien) {'), caddy.indexOf('\n}', caddy.indexOf('\n(marke_dateien) {')) + 2);
    expect(dateien).toMatch(/@intern path \*\.md \*\.mjs \/seo\.json \/seo-stand\.json \/seiten\.json \/websites\/daten\.json \/\.vorschau \/logo-entwuerfe\/\* \/beispiele\/_vorlage\/\*/);
    expect(dateien).toContain('respond @intern 404');
    const koepfe = caddy.slice(caddy.indexOf('\n(marke_koepfe) {'), caddy.indexOf('\n}', caddy.indexOf('\n(marke_koepfe) {')) + 2);
    expect(koepfe).toContain('X-Robots-Tag "noindex, nofollow"');
    expect(koepfe).toMatch(/Content-Security-Policy "default-src 'self';[^"]*script-src 'self' 'wasm-unsafe-eval';[^"]*frame-ancestors 'none'/);
  });

  it('ohne Kennwort (401) kommt ein kurzer Text; die www-Adresse leitet nur weiter', () => {
    expect(block).toMatch(/handle @ohne_kennwort \{[^}]*respond "[^"]+" 401/);
    const www = blockVon('www.' + adresse);
    expect(www).toContain('redir https://' + adresse + '{uri} 301');
    expect(www).not.toContain('basic_auth');
  });

  it('die Einbindung in compose.yml zeigt auf den Prototyp-Ordner, nur lesen', () => {
    const compose = readFileSync(join(process.cwd(), 'compose.yml'), 'utf8');
    expect(compose).toMatch(new RegExp('- \\./prototype/make-(studios|revenue):' + ordner.replace(/\//g, '\\/') + ':ro'));
  });
});
