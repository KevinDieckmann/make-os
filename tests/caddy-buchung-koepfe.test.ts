// ─── Upload U1 N1 (29.09.): Caddy überschreibt die strengen Köpfe der Buchungsseite nicht mehr ─
// Die App setzt für /buchen… und /api/buchung… `Referrer-Policy: no-referrer` und eine Permissions-Policy ohne
// Kamera/Mikrofon (next.config.mjs). Caddy setzte früher für ALLE Pfade die allgemeinen Werte und überschrieb sie.
// Geprüft wird der Text der Caddyfile (Caddy selbst läuft nur auf dem Server).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const caddy = readFileSync('deploy/caddy/Caddyfile', 'utf8').split('\n').filter(z => !z.trim().startsWith('#')).join('\n');
const nextKonfig = readFileSync('next.config.mjs', 'utf8');

describe('Caddyfile: Referrer-/Permissions-Policy', () => {
  it('allgemein nur als Vorgabe („?“) — nie ein harter Überschreiber', () => {
    expect(caddy).toMatch(/^\s*\?Referrer-Policy strict-origin-when-cross-origin$/m);
    expect(caddy).toMatch(/^\s*\?Permissions-Policy /m);
    // Im Software-Block nie hart überschreiben (die statische Landingpage setzt ihre Köpfe selbst hart — dort gibt es keine App).
    const a = caddy.indexOf('{$MAKE_OS_DOMAIN} {');
    const appBlock = caddy.slice(a, caddy.indexOf('\n}\n', a));
    expect(appBlock).not.toMatch(/^\s*Referrer-Policy strict-origin-when-cross-origin$/m);
  });
  it('Buchungspfade: dieselben strengen Werte wie die App', () => {
    expect(caddy).toMatch(/@buchung path \/buchen \/buchen\/\* \/api\/buchung \/api\/buchung\/\*/);
    const block = /header @buchung \{([\s\S]*?)\}/.exec(caddy)?.[1] ?? '';
    expect(block).toMatch(/Referrer-Policy no-referrer/);
    const pp = /Permissions-Policy "([^"]+)"/.exec(block)?.[1];
    expect(pp).toBe('camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    expect(nextKonfig).toContain(`{ key: 'Permissions-Policy', value: '${pp}' }`);
    expect(nextKonfig).toContain("{ key: 'Referrer-Policy', value: 'no-referrer' }");
  });
});

// ─── Domain makeinnovation.de (01.10.) ──────────────────────────────────────────────────────────────────────────
// Software zusätzlich unter app.makeinnovation.de — über die Server-.env (MAKE_OS_DOMAIN als kommagetrennte Liste,
// sslip bleibt Rückfall), NICHT als zweite Adresse im Block. makeinnovation.de + www leiten VORERST
// auf die Anmeldung um; die Freigabe-Fassung (Landingpage aus /srv/website) steht kommentiert darunter und wird hier
// schon mitgeprüft. Aktiv werden darf sie nur, wenn website/pruefen.mjs „freigabefähig“ meldet.
import { pruefeWebsite, BUCHUNG_BASIS, BUCHUNG_MUSTER } from '../website/pruefen.mjs';
import { slugOk } from '@/lib/kalender/buchung';
import { join } from 'node:path';

const roh = readFileSync('deploy/caddy/Caddyfile', 'utf8');

/** Oberste Blöcke einer Caddyfile (Kopfzeile → Inhalt). Stil wie im Repo: „{“ am Zeilenende, „}“ allein. */
function bloecke(text: string): Map<string, string> {
  const raus = new Map<string, string>();
  let kopf: string | null = null; let tiefe = 0; let inhalt: string[] = [];
  for (const zeile of text.split('\n')) {
    const z = zeile.trim();
    if (!z || z.startsWith('#')) continue;
    if (tiefe === 0) {
      if (!z.endsWith('{')) continue;
      kopf = z.slice(0, -1).trim(); tiefe = 1; inhalt = []; continue;
    }
    if (z.endsWith('{')) tiefe++;
    if (z === '}') tiefe--;
    if (tiefe === 0) { raus.set(kopf!, inhalt.join('\n')); kopf = null; continue; }
    inhalt.push(z);
  }
  return raus;
}
/** Die kommentierte Freigabe-Fassung, entkommentiert (nur das führende „# “ fällt weg). */
function freigabeFassung(): string {
  const a = roh.indexOf('# ▼ FREIGABE-FASSUNG'); const b = roh.indexOf('# ▲ FREIGABE-FASSUNG');
  expect(a).toBeGreaterThan(-1); expect(b).toBeGreaterThan(a);
  return roh.slice(a, b).split('\n').slice(1).map(z => z.replace(/^# ?/, '')).join('\n');
}
const aktiv = bloecke(caddy);
const freigabeAktiv = Array.from(aktiv.values()).some(b => b.includes('root * /srv/website'));
const LANDING_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
/** Die Website von MAKE Innovation (13.12.): Formulare senden direkt an den Versand-Dienst — nur dorthin. */
const DACH_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self' https://0c8dc9d4.sibforms.com; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action https://0c8dc9d4.sibforms.com; upgrade-insecure-requests";

describe('Caddyfile: Domain makeinnovation.de', () => {
  it('Software-Block: nur {$MAKE_OS_DOMAIN} (die .env trägt app.makeinnovation.de + sslip) — Köpfe und Buchungsweg unverändert', () => {
    const app = aktiv.get('{$MAKE_OS_DOMAIN}');
    expect(app, 'Software-Block').toBeDefined();
    expect(app).toMatch(/^Strict-Transport-Security "max-age=31536000; includeSubDomains"$/m);
    expect(app).toMatch(/^X-Content-Type-Options nosniff$/m);
    expect(app).toMatch(/^Cross-Origin-Opener-Policy same-origin$/m);
    expect(app).toMatch(/^\?Referrer-Policy strict-origin-when-cross-origin$/m);
    expect(app).toMatch(/^@buchung path \/buchen \/buchen\/\* \/api\/buchung \/api\/buchung\/\*$/m);
    expect(app).toMatch(/^header @buchung \{$/m);
    expect(app).toMatch(/^reverse_proxy app:3000$/m);
    // Die App setzt ihre CSP selbst — Caddy darf sie für die Software nicht überschreiben.
    expect(app).not.toMatch(/Content-Security-Policy/);
  });

  it('keine Adresse doppelt (sonst startet Caddy nicht): app.makeinnovation.de steht nur in MAKE_OS_DOMAIN', () => {
    const adressen = Array.from(aktiv.keys()).filter(k => !k.startsWith('(')).flatMap(k => k.split(',').map(a => a.trim()));
    expect(new Set(adressen).size).toBe(adressen.length);
    expect(adressen).not.toContain('app.makeinnovation.de');
    // Die Hauptdomain hat ihren eigenen Block — in MAKE_OS_DOMAIN darf sie nie stehen (Beispiel-.env als Vorlage).
    const domain = /^MAKE_OS_DOMAIN=(.*)$/m.exec(readFileSync('deploy/env.server.beispiel', 'utf8'))?.[1] ?? '';
    const liste = domain.replace(/"/g, '').split(',').map(a => a.trim());
    expect(liste).not.toContain('makeinnovation.de');
    expect(liste).not.toContain('www.makeinnovation.de');
  });

  it('Hauptdomain: VORERST 302 auf die Anmeldung — oder die Freigabe-Fassung, dann nur mit grüner Prüfung', () => {
    const dach = aktiv.get('makeinnovation.de');
    if (dach && /^root \* \/srv\/fokusinnovation$/m.test(dach)) {
      // Seit 12.11. (Kevin: Dach nach makeinnovation.de): die Hauptdomain liefert die Website von MAKE Innovation aus, als Vorschau mit
      // Kennwort; die Einzelheiten prüft der nächste Test. HSTS weiter ohne includeSubDomains (Mail des Domain-Anbieters).
      // 06.12. bis 15.12. (Meta-Prüfung) war die Startseite ohne Kennwort; seit 15.12. (Kevin: „alles hinter das Kennwort“) nur noch Impressum,
      // Datenschutz, ihre Dateien und drei Folgeseiten (Einzelheiten: tests/fokus-kennwort.test.ts).
      expect(dach).toMatch(/^basic_auth @vorschau bcrypt "MAKE Innovation" \{$/m);
      expect(dach).toMatch(/^@vorschau not path \/impressum /m);
      expect(dach).not.toMatch(/^@vorschau not path \/ /m);
      expect(aktiv.get('(fokus_koepfe)') ?? '').toMatch(/^Strict-Transport-Security "max-age=31536000"$/m);
      expect(aktiv.get('www.makeinnovation.de')).toMatch(/^redir https:\/\/makeinnovation\.de\{uri\} 301$/m);
    } else if (!freigabeAktiv) {
      // VORERST: Umleitung auf die Anmeldung — oder OFFLINE (Kevin 08.10.): 503 ohne Inhalt.
      const vorerst = Array.from(aktiv.entries()).find(([k]) => k.split(',').map(a => a.trim()).includes('makeinnovation.de'))?.[1];
      expect(vorerst, 'Umleitungs- oder Offline-Block').toBeDefined();
      expect(vorerst).toMatch(/^(redir https:\/\/app\.makeinnovation\.de\/anmelden 302|respond 503)$/m);
      expect(vorerst).not.toMatch(/file_server|root /);
      expect(vorerst).toMatch(/^Strict-Transport-Security "max-age=31536000"$/m);
    } else {
      const { fehler, platzhalter } = pruefeWebsite(join(process.cwd(), 'website'));
      expect(fehler, fehler.join('\n')).toEqual([]);
      // Vorschau (01.10., Kevin: „nur für mich und Malin“): mit offenen Platzhaltern nur, solange Suchmaschinen draußen bleiben.
      if (platzhalter.length) {
        const kopf = aktiv.get('(landingpage_koepfe)') ?? '';
        expect(kopf, 'Vorschau ohne noindex').toMatch(/^X-Robots-Tag "noindex, nofollow"$/m);
        expect(readFileSync(join(process.cwd(), 'website', 'robots.txt'), 'utf8'), 'Vorschau ohne robots.txt').toMatch(/^Disallow: \/$/m);
      }
    }
  });

  it('makeinnovation.de (Dach seit 12.11., vorher fokusinnovation.de; 26.10., Welle 3 29.10.): www → 301, gebaute Website read-only aus /srv/fokusinnovation mit strengen Köpfen, Vorschau mit noindex + robots.txt, nur Check, Newsletter-Anmeldung und Buchung an die App', () => {
    // OFFLINE (Kevin 08.10.): beide Adressen im Offline-Block mit 503, nichts ausgeliefert.
    const offline = Array.from(aktiv.entries()).find(([k]) => k.split(',').map(a => a.trim()).includes('fokusinnovation.de'));
    if (offline && /^respond 503$/m.test(offline[1])) {
      expect(offline[0]).toMatch(/www\.fokusinnovation\.de/);
      expect(offline[1]).not.toMatch(/file_server|root |reverse_proxy/);
      expect(offline[1]).toMatch(/^X-Robots-Tag "noindex, nofollow"$/m);
      return;
    }
    // Seit 12.11.: Die frühere Vorschau-Adresse (mit und ohne www) leitet samt Pfad auf makeinnovation.de; dort liegt die Seite.
    const alt = aktiv.get('fokusinnovation.de, www.fokusinnovation.de') ?? '';
    expect(alt).toMatch(/^redir https:\/\/makeinnovation\.de\{uri\} 301$/m);
    expect(alt).not.toMatch(/file_server|root |reverse_proxy|basic_auth/);
    const www = aktiv.get('www.makeinnovation.de');
    expect(www).toMatch(/^redir https:\/\/makeinnovation\.de\{uri\} 301$/m);
    const seite = aktiv.get('makeinnovation.de') ?? '';
    expect(seite).toMatch(/^root \* \/srv\/fokusinnovation$/m);
    expect(seite).toMatch(/^import fokus_koepfe$/m);
    // Arbeitsdateien (LIESMICH.md u. a.) antworten 404 — auch in Unterordnern.
    expect(seite).toMatch(/^@intern path \*\.md \*\.mjs$/m);
    expect(seite).toMatch(/^respond @intern 404$/m);
    expect(seite).toMatch(/^hide \*\.md$/m);
    expect(seite).not.toMatch(/browse/);
    // 13.12. (Kevin: „MAKE OS hat damit nichts zu tun, nur die Homepage und der Check“): von dieser Website geht NICHTS mehr an die App.
    // Newsletter, Nachricht und Check sind statische Seiten und senden direkt an den Versand-Dienst; die alten Adressen leiten weiter.
    expect(seite).not.toMatch(/reverse_proxy/);
    expect(seite).not.toMatch(/@app\b|@kontaktformular|@bausteine/);
    expect(seite).toMatch(/^redir \/erstgespraech https:\/\/meet\.brevo\.com\/[a-z0-9/-]+ 302$/m);
    expect(seite).toMatch(/^redir \/erstgespraech\/ https:\/\/meet\.brevo\.com\/[a-z0-9/-]+ 302$/m);
    expect(seite).toMatch(/^@altbuchen path \/buchen \/buchen\/\*$/m);
    expect(seite).toMatch(/^redir @altbuchen \/erstgespraech 302$/m);
    expect(seite).toMatch(/^redir @altanfrage \/kontakt\/\?\{query\}#nachricht 302$/m);
    expect(seite).toMatch(/^redir @checkseite \/check\/\?\{query\} 308$/m);
    // /newsletter bleibt vorerst die Weiterleitung zum Anmeldeformular des Versand-Dienstes (Signatur-Link, ohne Kennwort).
    expect(seite).toMatch(/^redir \/newsletter https:\/\/[a-z0-9]+\.sibforms\.com\/serve\/\S+ 302$/m);
    // Nichts unter /api oder /_next wird von dieser Adresse beantwortet (die Software hat ihre eigene Adresse).
    expect(seite).toMatch(/^@altapi path \/api\/\* \/_next\/\*$/m);
    expect(seite).toMatch(/^respond @altapi 404$/m);
    expect(seite).toMatch(/^request_header -x-middleware-subrequest$/m);
    expect(seite).toMatch(/^request_header X-Make-Vorbau "1"$/m);
    // Die Köpfe gelten auch für die 404-Seite (eigene Route-Kette).
    expect(seite).toMatch(/handle_errors \{[\s\S]*import fokus_koepfe[\s\S]*rewrite \* \/404\.html/);
    // Kostenlos (30.10.): die alte Übersicht /wissen/ leitet dauerhaft um, die Ratgeber /wissen/<id>/ bleiben, wo sie sind.
    expect(seite).toMatch(/^@altwissen path \/wissen \/wissen\/ \/wissen\/index\.html$/m);
    expect(seite).toMatch(/^redir @altwissen \/kostenlos\/ 301$/m);
    expect(seite).toMatch(/^@altabend path \/abend \/abend\/ \/abend\/index\.html$/m);
    expect(seite).toMatch(/^redir @altabend \/events\/ 301$/m);
    const kopf = aktiv.get('(fokus_koepfe)') ?? '';
    expect(kopf, 'Vorschau ohne noindex').toMatch(/^X-Robots-Tag "noindex, nofollow"$/m);
    expect(/Content-Security-Policy "([^"]+)"/.exec(kopf)?.[1]).toBe(DACH_CSP);
    expect(/Permissions-Policy "([^"]+)"/.exec(kopf)?.[1]).toBe('camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), hid=(), display-capture=(), browsing-topics=()');
    // Härtung 13.12.: statische Website — nur Lesen, keine Einbettungen.
    expect(kopf).toMatch(/^X-Permitted-Cross-Domain-Policies none$/m);
    expect(seite).toMatch(/^@nurlesen not method GET HEAD$/m);
    expect(seite).toMatch(/^respond @nurlesen 405$/m);
    expect(kopf).toMatch(/^X-Frame-Options DENY$/m);
    const ordner = join(process.cwd(), 'fokusinnovation');
    expect(readFileSync(join(ordner, 'robots.txt'), 'utf8')).toMatch(/^Disallow: \/$/m);
    // Jede Seite trägt noindex, keine lädt Fremdes oder führt Inline-Skripte aus (die CSP oben würde sie ohnehin sperren).
    // Erlaubt (27.10., Suche): <link rel="canonical|alternate"> mit voller Adresse und der JSON-LD-Datenblock (wird nie ausgeführt).
    for (const datei of ['index.html', 'impressum/index.html', 'datenschutz/index.html', 'kostenlos/index.html', 'wissen/vertrieb-aufbauen/index.html', 'preise/index.html', '404.html']) {
      const html = readFileSync(join(ordner, datei), 'utf8');
      expect(html, datei).toMatch(/<meta name="robots" content="noindex">/);
      expect(html.replace(/<link rel="(canonical|alternate)"[^>]*>/g, ''), datei).not.toMatch(/<(script|link|img)\b[^>]*\s(src|href)="https?:/);
      expect(html, datei).not.toMatch(/<script(?![^>]*\ssrc=)(?![^>]*type="application\/ld\+json")[^>]*>/);
      expect(html, datei).not.toMatch(/\sstyle="/);
      for (const [, ld] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) expect(() => JSON.parse(ld), datei).not.toThrow();
    }
    expect(readFileSync(join(ordner, 'sitemap.xml'), 'utf8')).toMatch(/<loc>https:\/\/makeinnovation\.de\/<\/loc>/);
    expect(readFileSync(join(process.cwd(), 'compose.yml'), 'utf8')).toMatch(/^\s+- \.\/fokusinnovation:\/srv\/fokusinnovation:ro$/m);
  });

  it('Freigabe-Fassung (kommentiert oder aktiv): www → 301, Landingpage read-only mit strengen Köpfen', () => {
    const f = freigabeAktiv ? aktiv : bloecke(freigabeFassung());
    const www = f.get('www.makeinnovation.de');
    expect(www).toMatch(/^redir https:\/\/makeinnovation\.de\{uri\} 301$/m);
    const seite = f.get('makeinnovation.de') ?? '';
    expect(seite).toMatch(/^root \* \/srv\/website$/m);
    expect(seite).toMatch(/^encode zstd gzip$/m);
    expect(seite).toMatch(/^import landingpage_koepfe$/m);
    expect(seite).toMatch(/^hide LIESMICH\.md pruefen\.mjs logo-entwuerfe\.html LOGO\.md$/m);
    expect(seite).toMatch(/^respond @intern 404$/m);
    // Arbeitsdateien (Logo-Entwürfe, LOGO.md) antworten 404 — auch in Unterordnern.
    expect(seite).toMatch(/^@intern path \/LIESMICH\.md \/pruefen\.mjs \/logo-entwuerfe\.html \/assets\/logo\/LOGO\.md \*\.md \*\.mjs$/m);
    expect(seite).toMatch(/^@stile path \/css\/\* \/js\/\* \/favicon\.svg \/assets\/logo\/\*$/m);
    expect(seite).toMatch(/^header @seiten Cache-Control "no-cache"$/m);
    expect(seite).not.toMatch(/reverse_proxy|browse/);
    const koepfe = f.get('(landingpage_koepfe)') ?? '';
    expect(/Content-Security-Policy "([^"]+)"/.exec(koepfe)?.[1]).toBe(LANDING_CSP);
    expect(koepfe).toMatch(/^Strict-Transport-Security "max-age=31536000"$/m);
    expect(koepfe).toMatch(/^X-Content-Type-Options nosniff$/m);
    expect(koepfe).toMatch(/^Referrer-Policy strict-origin-when-cross-origin$/m);
    expect(/Permissions-Policy "([^"]+)"/.exec(koepfe)?.[1]).toBe('camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    expect(koepfe).toMatch(/^X-Frame-Options DENY$/m);
    // Die Köpfe gelten auch für die 404-Seite (eigene Route-Kette).
    expect(seite).toMatch(/handle_errors \{[\s\S]*import landingpage_koepfe[\s\S]*rewrite \* \/404\.html/);
  });

  it('Landingpage v3 (später): „Erstgespräch anfragen“ kann auf die Buchungsseite der Software zeigen — dort gelten die strengen Buchungs-Köpfe', () => {
    // Der Link geht an app.makeinnovation.de (Software-Block über MAKE_OS_DOMAIN), Pfad /buchen/<slug> → @buchung.
    expect(BUCHUNG_BASIS).toBe('https://app.makeinnovation.de/buchen/');
    expect(caddy).toMatch(/@buchung path \/buchen \/buchen\/\* /);
    // Das Slug-Muster der Prüfung ist dasselbe wie in der Software (lib/kalender/buchung.ts).
    for (const slug of ['erstgespraech-0123456789abcdef01234567', 'kevin-30-min-aaaaaaaaaaaaaaaaaaaaaaaa', 'Gross-0123456789abcdef01234567', 'ohne-kennung', 'x-0123456789abcdef0123456']) {
      expect(BUCHUNG_MUSTER.test(BUCHUNG_BASIS + slug), slug).toBe(slugOk(slug));
    }
  });

  it('compose: Caddy liest die Landingpage nur lesend aus dem Repo-Ordner', () => {
    const compose = readFileSync('compose.yml', 'utf8');
    expect(compose).toMatch(/^\s*- \.\/website:\/srv\/website:ro$/m);
    expect(compose).toMatch(/^\s*- \.\/deploy\/caddy:\/etc\/caddy:ro$/m);
  });
});
