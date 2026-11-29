// ─── Private App, Etappe 3 (27.11.): zweiter Container auf dem Server ─────────────────────────────────────────────────────
// Wächter für compose.yml, Caddyfile, deploy/privat-einrichten.sh und die Nachtsicherung der zweiten Instanz. Docker/Caddy laufen nur
// am Server — geprüft werden der Text und die Skripte in einem Testordner (MAKE_OS_BASIS), nie /srv/make-os, nie .data.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, statSync, readdirSync, chmodSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { huelleSchreiben, schluesselAus } from '@/lib/store/huelle.mjs';

const ohneKommentar = (t: string) => t.split('\n').filter(z => !z.trim().startsWith('#')).join('\n');
const caddy = ohneKommentar(readFileSync('deploy/caddy/Caddyfile', 'utf8'));
const block = (kopf: string) => new RegExp(`(?:^|\\n)${kopf.replace(/[.$*{}]/g, '\\$&')} \\{([\\s\\S]*?)\\n\\}`).exec(caddy)?.[1] ?? '';
const compose = readFileSync('compose.yml', 'utf8');
// Dienst-Abschnitt bis zum nächsten Dienst (auch mit Bindestrich) bzw. bis „volumes:“.
const dienst = (name: string) => new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z][a-z-]*:\\n|\\nvolumes:)`).exec(compose)?.[1] ?? '';
const volumes = (d: string) => [...d.matchAll(/^\s+- \$\{[A-Z_]+:-([^}]+)\}:([^\s:]+)/gm)].map(m => ({ host: m[1], ziel: m[2] }));
const skript = readFileSync('deploy/privat-einrichten.sh', 'utf8');

describe('Caddyfile — private Instanz', () => {
  const privat = block('xn--nurfruns-95a.de');
  it('eigener Block mit denselben Sicherheitsköpfen und der Vorbau-Marke, Ziel privat:3000', () => {
    expect(privat).not.toBe('');
    expect(privat).toMatch(/^\s*request_header -x-middleware-subrequest$/m);
    expect(privat).toMatch(/^\s*request_header X-Make-Vorbau "1"$/m);
    for (const kopf of ['Strict-Transport-Security "max-age=31536000; includeSubDomains"', 'X-Content-Type-Options nosniff',
      'Cross-Origin-Opener-Policy same-origin', '-Server', '-X-Powered-By', 'X-Robots-Tag "noindex, nofollow"']) {
      expect(privat).toContain(kopf);
    }
    expect(privat).toMatch(/^\s*reverse_proxy privat:3000$/m);
    expect(privat).not.toMatch(/reverse_proxy app:3000/);
  });
  it('die Brücke „Belegt“ ist von außen gesperrt — in beiden Blöcken', () => {
    for (const b of [privat, block('{$MAKE_OS_DOMAIN}')]) {
      expect(b).toMatch(/@bruecke path \/api\/bruecke \/api\/bruecke\/\*/);
      expect(b).toMatch(/^\s*respond @bruecke 404$/m);
    }
  });
  it('www leitet auf die Hauptadresse um', () => {
    expect(block('www.xn--nurfruns-95a.de')).toMatch(/redir https:\/\/xn--nurfruns-95a\.de\{uri\} permanent/);
  });
});

describe('compose.yml — Dienste privat und privat-arbeiter', () => {
  const p = dienst('privat'), pa = dienst('privat-arbeiter'), app = dienst('app');
  it('privat: Instanz-Art privat, strenger Start-Riegel, eigenes Profil, gleiches Bild', () => {
    expect(p).toMatch(/^\s+MAKE_OS_INSTANZ: privat$/m);
    expect(p).toMatch(/^\s+NEXT_PUBLIC_MAKE_OS_INSTANZ: privat$/m);
    expect(p).toMatch(/^\s+MAKE_OS_START_RIEGEL: streng$/m);
    expect(p).toMatch(/^\s+image: make-os:aktuell$/m);
    expect(p).toMatch(/^\s+profiles: \["privat"\]$/m);
    expect(pa).toMatch(/^\s+profiles: \["privat"\]$/m);
    expect(p).toMatch(/^\s+pids_limit: \d+$/m);
    expect(p).toMatch(/^\s+mem_limit: /m);
  });
  it('privat hat eigene Ordner (Daten, Schlüssel, Grabsteine, Vault) — keinen gemeinsamen mit app', () => {
    const pv = volumes(p), av = volumes(app);
    expect(pv.find(v => v.ziel === '/app/.data')?.host).toBe('/srv/make-os/privat/daten');
    for (const ziel of ['/app/.data', '/vault', '/run/make-os-schluessel', '/grabsteine']) expect(pv.some(v => v.ziel === ziel)).toBe(true);
    for (const v of pv) {
      expect(v.host.startsWith('/srv/make-os/privat/')).toBe(true);
      expect(av.some(a => a.host === v.host)).toBe(false);
    }
    expect(ohneKommentar(p)).not.toMatch(/\/srv\/make-os\/(daten|vault|schluessel|grabsteine|modelle)\b/);
  });
  it('eigene Geheimnisse: env_file .env.privat (nie .env), Arbeiter nur mit eigener Ein-Zeilen-Datei', () => {
    expect(p).toMatch(/env_file:\n\s+- path: \.env\.privat\n\s+required: false/);
    expect(p).not.toMatch(/env_file: \.env$/m);
    expect(pa).toMatch(/- path: \.env\.privat-arbeiter\n/);
    expect(pa).toMatch(/^\s+MAKE_OS_URL: http:\/\/privat:3000$/m);
    expect(pa).toMatch(/^\s+read_only: true$/m);
    expect(pa).not.toMatch(/volumes:/);
  });
  it('die Business-App bleibt, wie sie war (kein Profil, keine Instanz-Art, alter Datenordner)', () => {
    expect(app).not.toMatch(/profiles:/);
    expect(app).not.toMatch(/MAKE_OS_INSTANZ/);
    expect(volumes(app).find(v => v.ziel === '/app/.data')?.host).toBe('/srv/make-os/daten');
    expect(dienst('arbeiter')).toMatch(/^\s+MAKE_OS_URL: http:\/\/app:3000$/m);
  });
  it('die env-Dateien der privaten Instanz stehen in .gitignore und .dockerignore', () => {
    const gi = readFileSync('.gitignore', 'utf8').split('\n');
    expect(gi).toContain('.env.privat');
    expect(gi).toContain('.env.privat-arbeiter');
    expect(readFileSync('.dockerignore', 'utf8')).toMatch(/^\.env\*$/m);
  });
  it('jiti ist Laufzeit-Abhängigkeit (das Bild entfernt devDependencies — der Umzug läuft im Container)', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.dependencies.jiti).toBeTruthy();
    const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
    expect(lock.packages[''].dependencies.jiti).toBe(pkg.dependencies.jiti);
    expect(lock.packages['node_modules/jiti'].dev).toBeUndefined();
  });
});

describe('deploy/privat-einrichten.sh — statisch', () => {
  const code = ohneKommentar(skript);
  it('schreibt nie in die Business-Daten: /srv/make-os/daten nur als QUELLE, und die nur lesend (:ro)', () => {
    expect(code).not.toMatch(/\/srv\/make-os\/daten/);
    expect(code).toMatch(/^QUELLE="\$BASIS\/daten"$/m);
    const nutzungen = code.split('\n').filter(z => z.includes('$QUELLE') && !/^QUELLE=/.test(z));
    expect(nutzungen.length).toBeGreaterThan(0);
    for (const z of nutzungen) expect(z).toMatch(/\$QUELLE:\/umzug\/quelle:ro|\[ -d "\$QUELLE" \]|grep -q [^ ]+ "\$QUELLE\/system\/sicherung\.json"/);
    expect(code).not.toMatch(/(>|rm |mv |cp |chmod |chown |mkdir )[^\n]*\$BASIS\/daten/);
  });
  it('nie .data, nie Werte ins Log, nie rm -rf', () => {
    expect(code).not.toContain('.data');
    expect(code).not.toMatch(/rm -rf/);
    // Zeilen, die einen Schlüssel-Wert nennen, schreiben ihn nur in eine Datei (> bzw. >>), nie auf die Ausgabe.
    for (const z of code.split('\n').filter(z => /echo "[^"]*\$(PKEY|BKEY|SKEY|\(zufall\))/.test(z))) {
      expect(z.includes('> "$') || /^\s*echo "[A-Z_]+=\$\(zufall\)"$/.test(z), z).toBe(true);
    }
    // Die Gruppe mit den neuen Schlüsseln geht in eine .tmp-Datei.
    expect(code).toMatch(/\} > "\$ENV_PRIVAT\.tmp"/);
    expect(code).not.toMatch(/set -x/);
  });
  it('Reihenfolge: Sicherung → Probelauf → Rückfrage → --ausfuehren; Caddy mit der Konfiguration, die der Container wirklich liest', () => {
    const i = (s: string) => code.indexOf(s);
    expect(i('"$APP/deploy/sicherung.sh"')).toBeGreaterThan(0);
    expect(i('"$APP/deploy/sicherung.sh"')).toBeLessThan(i('docker compose stop arbeiter app'));
    expect(i('read -r -p')).toBeLessThan(i('umzug_laufen --ausfuehren'));
    expect(code).toMatch(/trap wieder_starten EXIT/);
    // 29.11.: Caddy liest /etc/caddy/Caddyfile; die Aurelia-Konfiguration nur, wenn sie im Container noch liegt — nie eine feste dritte.
    expect(code).toContain('CADDY_KONF=/etc/caddy/Caddyfile');
    expect(code).toMatch(/test -f \/etc\/caddy-aurelia\/Caddyfile .*CADDY_KONF=\/etc\/caddy-aurelia\/Caddyfile/);
    for (const z of code.split('\n').filter(z => /caddy (validate|reload)/.test(z))) expect(z).toMatch(/--config "?\$CADDY_KONF"? /);
  });
});

describe('deploy/privat-einrichten.sh --nur-dateien (Testordner)', () => {
  let basis = '';
  const lauf = () => spawnSync('bash', ['deploy/privat-einrichten.sh', '--nur-dateien'], { env: { ...process.env, MAKE_OS_BASIS: basis }, encoding: 'utf8' });
  beforeAll(() => {
    basis = mkdtempSync(path.join(tmpdir(), 'make-os-privat-'));
    mkdirSync(path.join(basis, 'app'));
    mkdirSync(path.join(basis, 'daten'));
    writeFileSync(path.join(basis, 'app', 'compose.yml'), '');
    writeFileSync(path.join(basis, 'app', '.env'), 'MAKE_OS_KEY=business-dienstschluessel-nur-im-test-0000');
    writeFileSync(path.join(basis, 'daten', 'kontakte.json'), 'unberührt');
  });
  afterAll(() => rmSync(basis, { recursive: true, force: true }));

  it('legt Ordner, Schlüssel (≥ 32, 0400) und env-Dateien (0600) an — ohne einen Wert auszugeben', () => {
    const r = lauf();
    expect(r.status, r.stderr + r.stdout).toBe(0);
    const p = path.join(basis, 'privat');
    for (const d of ['daten', 'schluessel', 'grabsteine', 'vault', 'sicherungen']) expect(statSync(path.join(p, d)).mode & 0o777).toBe(0o700);
    for (const n of ['daten', 'pepper']) {
      const f = path.join(p, 'schluessel', n);
      expect(statSync(f).mode & 0o777).toBe(0o400);
      expect(readFileSync(f, 'utf8').trim().length).toBeGreaterThanOrEqual(32);
      expect(r.stdout).not.toContain(readFileSync(f, 'utf8').trim());
    }
    const envP = readFileSync(path.join(basis, 'app', '.env.privat'), 'utf8');
    expect(statSync(path.join(basis, 'app', '.env.privat')).mode & 0o777).toBe(0o600);
    expect(statSync(path.join(basis, 'app', '.env.privat-arbeiter')).mode & 0o777).toBe(0o600);
    const wert = (t: string, n: string) => new RegExp(`^${n}=(.*)$`, 'm').exec(t)?.[1] ?? '';
    for (const n of ['MAKE_OS_KEY', 'SESSION_SECRET', 'MAKE_OS_BRUECKE_KEY']) {
      expect(wert(envP, n).length).toBeGreaterThanOrEqual(32);
      expect(r.stdout + r.stderr).not.toContain(wert(envP, n));
    }
    expect(wert(envP, 'MAKE_OS_ADRESSE')).toBe('https://xn--nurfruns-95a.de');
    expect(wert(readFileSync(path.join(basis, 'app', '.env.privat-arbeiter'), 'utf8'), 'MAKE_OS_KEY')).toBe(wert(envP, 'MAKE_OS_KEY'));
    // Brücke in der .env der Business-App: derselbe Schlüssel, Adresse im Docker-Netz; die alte Zeile bleibt (fehlender Zeilenumbruch ergänzt).
    const envA = readFileSync(path.join(basis, 'app', '.env'), 'utf8');
    expect(envA).toMatch(/^MAKE_OS_KEY=business-dienstschluessel-nur-im-test-0000$/m);
    expect(wert(envA, 'MAKE_OS_BRUECKE_KEY')).toBe(wert(envP, 'MAKE_OS_BRUECKE_KEY'));
    expect(wert(envA, 'MAKE_OS_BRUECKE_ADRESSE')).toBe('http://privat:3000');
    expect(wert(envP, 'MAKE_OS_KEY')).not.toBe('business-dienstschluessel-nur-im-test-0000');
    // Business-Daten unberührt.
    expect(readdirSync(path.join(basis, 'daten'))).toEqual(['kontakte.json']);
    expect(readFileSync(path.join(basis, 'daten', 'kontakte.json'), 'utf8')).toBe('unberührt');
  });

  it('ist idempotent: der zweite Lauf ändert nichts', () => {
    const vorher = ['app/.env', 'app/.env.privat', 'app/.env.privat-arbeiter', 'privat/schluessel/daten', 'privat/schluessel/pepper']
      .map(f => readFileSync(path.join(basis, f), 'utf8'));
    const r = lauf();
    expect(r.status, r.stderr + r.stdout).toBe(0);
    const nachher = ['app/.env', 'app/.env.privat', 'app/.env.privat-arbeiter', 'privat/schluessel/daten', 'privat/schluessel/pepper']
      .map(f => readFileSync(path.join(basis, f), 'utf8'));
    expect(nachher).toEqual(vorher);
  });

  it('bricht ab statt zu überschreiben, wenn die .env einen anderen Brücken-Schlüssel hat', () => {
    const envA = path.join(basis, 'app', '.env');
    const alt = readFileSync(envA, 'utf8');
    writeFileSync(envA, alt.replace(/^MAKE_OS_BRUECKE_KEY=.*$/m, 'MAKE_OS_BRUECKE_KEY=ein-ganz-anderer-schluessel-mit-genug-zeichen'));
    const r = lauf();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/ANDEREN MAKE_OS_BRUECKE_KEY/);
    expect(r.stderr + r.stdout).not.toContain('ein-ganz-anderer-schluessel');
    writeFileSync(envA, alt);
  });
});

describe('deploy/privat-einrichten.sh — eigene Adresse für ein weiteres Paar (29.11., duplizierbar)', () => {
  const neu = () => {
    const basis = mkdtempSync(path.join(tmpdir(), 'make-os-privat-adr-'));
    mkdirSync(path.join(basis, 'app')); mkdirSync(path.join(basis, 'daten'));
    writeFileSync(path.join(basis, 'app', 'compose.yml'), ''); writeFileSync(path.join(basis, 'app', '.env'), '');
    return basis;
  };
  const lauf = (basis: string, adresse: string) => spawnSync('bash', ['deploy/privat-einrichten.sh', '--nur-dateien'], { env: { ...process.env, MAKE_OS_BASIS: basis, MAKE_OS_PRIVAT_ADRESSE: adresse }, encoding: 'utf8' });
  it('MAKE_OS_PRIVAT_ADRESSE landet in .env.privat', () => {
    const b = neu();
    try {
      const r = lauf(b, 'https://paar-beispiel.example');
      expect(r.status, r.stderr + r.stdout).toBe(0);
      expect(readFileSync(path.join(b, 'app', '.env.privat'), 'utf8')).toMatch(/^MAKE_OS_ADRESSE=https:\/\/paar-beispiel\.example$/m);
    } finally { rmSync(b, { recursive: true, force: true }); }
  });
  it('lehnt http, Pfade und Umlaute ab — ohne etwas anzulegen', () => {
    for (const a of ['http://paar.example', 'https://paar.example/pfad', 'https://für-uns.example']) {
      const b = neu();
      try {
        const r = lauf(b, a);
        expect(r.status, a).toBe(2);
        expect(existsSync(path.join(b, 'privat')), a).toBe(false);
      } finally { rmSync(b, { recursive: true, force: true }); }
    }
  });
});

describe('Nachtsicherung der zweiten Instanz (deploy/sicherung.sh mit MAKE_OS_BASIS=…/privat)', () => {
  it('eigener Ordner, gleiches Namensmuster, gemeinsamer age-Schlüssel, Status in privat/daten/system', () => {
    const wurzel = mkdtempSync(path.join(tmpdir(), 'make-os-privat-sich-'));
    try {
      const bin = path.join(wurzel, 'bin');
      mkdirSync(bin);
      writeFileSync(path.join(bin, 'age'), '#!/bin/bash\nif [ "$1" = "-R" ]; then { printf "age-encryption.org/v1\\n"; cat "$5"; } > "$4"; fi\n');
      chmodSync(path.join(bin, 'age'), 0o755);
      const p = path.join(wurzel, 'privat');
      mkdirSync(path.join(p, 'daten'), { recursive: true });
      mkdirSync(path.join(p, 'grabsteine'));
      writeFileSync(path.join(wurzel, 'sicherung.pub'), 'age1test');
      const schl = 'privat-sicherung-test-schluessel';
      writeFileSync(path.join(p, 'daten', 'kontakte.json'), huelleSchreiben(JSON.stringify({ kontakte: [{ id: 'c-1' }] }), schluesselAus(schl), 'kontakte'));
      const r = spawnSync('bash', ['deploy/sicherung.sh'], {
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, MAKE_OS_BASIS: p, MAKE_OS_OHNE_APP: '1', MAKE_OS_DATEN_SCHLUESSEL: schl,
          MAKE_OS_SICHERUNG_DIENST: 'privat', MAKE_OS_SICHERUNG_PUB: path.join(wurzel, 'sicherung.pub') }, encoding: 'utf8',
      });
      expect(r.status, r.stderr + r.stdout).toBe(0);
      const archive = readdirSync(path.join(p, 'sicherungen'));
      expect(archive.length).toBe(1);
      expect(archive[0]).toMatch(/^make-os-\d{4}-\d{2}-\d{2}\.tar\.gz\.age$/);
      expect(JSON.parse(readFileSync(path.join(p, 'daten', 'system', 'sicherung.json'), 'utf8'))).toMatchObject({ ok: true, archiv: true });
      expect(existsSync(path.join(wurzel, 'sicherungen'))).toBe(false);
    } finally { rmSync(wurzel, { recursive: true, force: true }); }
  });
  it('lehnt einen unbekannten Dienst ab', () => {
    const r = spawnSync('bash', ['deploy/sicherung.sh'], { env: { ...process.env, MAKE_OS_BASIS: path.join(tmpdir(), 'gibt-es-nicht'), MAKE_OS_SICHERUNG_DIENST: 'caddy' }, encoding: 'utf8' });
    expect(r.status).toBe(2);
  });
});

describe('Instanz-Art im Browser über das <html>-Attribut', () => {
  it('ohne eingebauten Wert liest der Browser data-make-instanz; ein eingebauter Wert gewinnt', async () => {
    const g = globalThis as unknown as { window?: unknown; document?: unknown };
    const alt = { w: g.window, d: g.document, o: process.env.NEXT_PUBLIC_MAKE_OS_INSTANZ, s: process.env.MAKE_OS_INSTANZ };
    try {
      delete process.env.NEXT_PUBLIC_MAKE_OS_INSTANZ;
      delete process.env.MAKE_OS_INSTANZ;
      g.window = {};
      g.document = { documentElement: { getAttribute: (n: string) => (n === 'data-make-instanz' ? 'privat' : null) } };
      const { instanzArt, INSTANZ_ATTRIBUT } = await import('@/lib/instanz/art');
      expect(INSTANZ_ATTRIBUT).toBe('data-make-instanz');
      expect(instanzArt()).toBe('privat');
      process.env.NEXT_PUBLIC_MAKE_OS_INSTANZ = 'voll';
      expect(instanzArt()).toBe('voll');
    } finally {
      g.window = alt.w; g.document = alt.d;
      if (alt.o === undefined) delete process.env.NEXT_PUBLIC_MAKE_OS_INSTANZ; else process.env.NEXT_PUBLIC_MAKE_OS_INSTANZ = alt.o;
      if (alt.s === undefined) delete process.env.MAKE_OS_INSTANZ; else process.env.MAKE_OS_INSTANZ = alt.s;
    }
  });
  it('das Wurzel-Layout setzt das Attribut nur außerhalb von „voll“', () => {
    const l = readFileSync('app/layout.tsx', 'utf8');
    expect(l).toMatch(/art === 'voll' \? \{\} : \{ \[INSTANZ_ATTRIBUT\]: art \}/);
  });
});
