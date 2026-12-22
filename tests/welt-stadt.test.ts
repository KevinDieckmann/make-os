// Wächter Stadt-Blick (19.12.): das Verzeichnis der Städte ist reine Geografie mit Fakten (keine Personen, keine Firmen, keine Adressen),
// die Lage im Luftbild rechnet richtig, der Fakt des Tages ist stabil, die Bild-Route baut Pfade NUR aus Kennungen des Verzeichnisses,
// die Bilder liegen nie in public/ und nie im Repo, und der Baustein liest nur über die eigene Route.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { STAEDTE, KENNUNG, KARTE, bildBekannt, bildAdresse, imBild, ausBild, faktDesTages, ortImText } from '@/lib/welt/staedte';
import { bildPfad, weltBilderOrdner } from '@/lib/welt/stadt-bilder';
import { KAPITEL_IDS, QUELLEN_VORGABE, kapitelWelt } from '@/lib/welt-briefing/kapitel';
import { ROUTEN_REGISTER } from '@/lib/zugang/routen-register';

const wurzel = path.resolve(__dirname, '..');
const lies = (f: string) => readFileSync(path.join(wurzel, f), 'utf8');
const ohneKommentare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('Verzeichnis der Städte', () => {
  it('mindestens eine Stadt mit vielen Orten, Kennungen eindeutig und im erlaubten Muster', () => {
    expect(STAEDTE.length).toBeGreaterThanOrEqual(1);
    for (const s of STAEDTE) {
      expect(s.id).toMatch(KENNUNG);
      expect(s.orte.length).toBeGreaterThanOrEqual(15);
      const ids = s.orte.map(o => o.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain(KARTE);
      for (const o of s.orte) expect(o.id).toMatch(KENNUNG);
    }
  });

  it('jeder Ort liegt in der Gegend seiner Stadt, hat einen sinnvollen Ausschnitt und mindestens einen Fakt', () => {
    for (const s of STAEDTE) {
      for (const o of s.orte) {
        expect(Math.abs(o.lat - s.lat), o.id).toBeLessThan(0.5);
        expect(Math.abs(o.lon - s.lon), o.id).toBeLessThan(0.8);
        expect(o.breiteM, o.id).toBeGreaterThanOrEqual(500);
        expect(o.breiteM, o.id).toBeLessThanOrEqual(8000);
        expect(o.fakten.length, o.id).toBeGreaterThanOrEqual(1);
        for (const f of o.fakten) { expect(f.length, o.id).toBeGreaterThan(30); expect(f.length, o.id).toBeLessThan(260); }
      }
    }
  });

  it('nur Geografie: keine Rechtsformen, keine Anreden, keine Hausnummern, keine Mail-Adressen, keine Wohn-Marke', () => {
    const text = JSON.stringify(STAEDTE);
    expect(text).not.toMatch(/\b(GmbH|UG|AG|KG|e\.V\.|Inc\.|Ltd)\b/);
    expect(text).not.toMatch(/\b(Herr|Frau|Hr\.|Fr\.)\s/);
    expect(text).not.toMatch(/(straße|str\.|weg|allee)\s+\d+/i);
    expect(text).not.toMatch(/@/);
    expect(text).not.toMatch(/\b(zuhause|zu hause|wohnung|wir wohnen|unser)\b/i);
  });

  it('jeder Ort trägt den Nachweis seiner Luftbilder (Lizenz)', () => {
    for (const s of STAEDTE) {
      expect(s.nachweise.length).toBeGreaterThanOrEqual(1);
      for (const n of s.nachweise) expect(n).toMatch(/dl-de|Datenlizenz/i);
    }
  });
});

describe('Lage im Luftbild', () => {
  const a = { lat: 52.5, lon: 13.4, breiteM: 2000, hoeheM: 2000 };
  it('der Mittelpunkt liegt in der Mitte, Norden oben, Osten rechts', () => {
    const m = imBild(a, 52.5, 13.4);
    expect(m.x).toBeCloseTo(0.5, 6); expect(m.y).toBeCloseTo(0.5, 6);
    expect(imBild(a, 52.505, 13.4).y).toBeLessThan(0.5);
    expect(imBild(a, 52.5, 13.41).x).toBeGreaterThan(0.5);
  });
  it('ein halber Ausschnitt (1000 m) nach Osten liegt am rechten Rand', () => {
    const lonOst = 13.4 + (1000 / (6378137 * Math.cos(52.5 * Math.PI / 180))) * 180 / Math.PI;
    expect(imBild(a, 52.5, lonOst).x).toBeCloseTo(1, 2);
  });
  it('hin und zurück ergibt denselben Punkt', () => {
    for (const [x, y] of [[0.1, 0.2], [0.5, 0.5], [0.93, 0.71]]) {
      const p = ausBild(a, x, y), q = imBild(a, p.lat, p.lon);
      expect(q.x).toBeCloseTo(x, 6); expect(q.y).toBeCloseTo(y, 6);
    }
  });
  it('die Orte liegen auf dem Übersichtsbild ihrer Stadt', () => {
    for (const s of STAEDTE) {
      const drin = s.orte.filter(o => { const p = imBild(s.karte, o.lat, o.lon); return p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1; });
      expect(drin.length / s.orte.length).toBeGreaterThanOrEqual(0.9);
    }
  });
});

describe('Fakt des Tages', () => {
  const s = STAEDTE[0];
  it('derselbe Tag gibt denselben Fakt, verschiedene Tage wechseln', () => {
    expect(faktDesTages(s, '2026-12-19')).toEqual(faktDesTages(s, '2026-12-19'));
    const tage = Array.from({ length: 30 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
    expect(new Set(tage.map(t => faktDesTages(s, t)!.ort.id)).size).toBeGreaterThanOrEqual(8);
  });
  it('erkennt einen Ort im Text am Wortanfang', () => {
    const o = s.orte[0];
    expect(ortImText(s, `Neues vom ${o.name} heute`)?.id).toBe(o.id);
    expect(ortImText(s, 'nichts dergleichen')).toBeNull();
  });
});

describe('Bilder: Pfad nur aus dem Verzeichnis', () => {
  const s = STAEDTE[0];
  it('bekannte Stadt/Ort/Stufe → Pfad im Bilder-Ordner', () => {
    const p = bildPfad(s.id, s.orte[0].id, '8k')!;
    expect(p.startsWith(weltBilderOrdner() + path.sep)).toBe(true);
    expect(p.endsWith(`${s.orte[0].id}-8k.jpg`)).toBe(true);
    expect(bildPfad(s.id, KARTE, '2k')).not.toBeNull();
  });
  it('alles andere → null (kein Weg aus dem Ordner, keine unbekannten Kennungen)', () => {
    for (const [st, o, k] of [[s.id, '../konten', '2k'], ['..', 'karte', '2k'], [s.id, 'gibt-es-nicht', '2k'], [s.id, s.orte[0].id, '4k'], ['x/y', 'karte', '2k'], [s.id, 'KARTE', '2k'], [s.id, '%2e%2e', '2k']] as const) {
      expect(bildPfad(st, o, k as '2k'), `${st}/${o}/${k}`).toBeNull();
      expect(bildBekannt(st, o, k)).toBe(false);
    }
  });
  it('die Adresse für den Browser geht nur über die eigene Route', () => {
    expect(bildAdresse(s.id, s.orte[0].id, '2k')).toMatch(/^\/api\/welt\/stadt\?stadt=[a-z0-9-]+&bild=[a-z0-9-]+&stufe=2k$/);
  });
  it('die Luftbilder liegen nie in public/ und nie im Repo', () => {
    const pub = path.join(wurzel, 'public/welt');
    if (existsSync(pub)) for (const e of readdirSync(pub, { withFileTypes: true })) expect(e.isDirectory(), e.name).toBe(false);
    expect(lies('.gitignore')).toMatch(/^\.welt-bilder\/$/m);
  });
});

describe('Route und Baustein', () => {
  it('die Route steht im Register (Haushalt, nur GET) und prüft das Tor zuerst', () => {
    const e = ROUTEN_REGISTER['welt/stadt'];
    expect(e).toBeTruthy();
    expect(Object.keys(e.methoden)).toEqual(['GET']);
    const code = ohneKommentare(lies('app/api/welt/stadt/route.ts'));
    expect(code.indexOf('imHaushaltDesInhabers')).toBeLessThan(code.indexOf('bildPfad('));
    expect(code).toMatch(/dynamic = 'force-dynamic'/);
    expect(code).not.toMatch(/searchParams\.get\([^)]*\)\s*\+|path\.join\([^)]*searchParams/);
  });
  it('der Stadt-Blick liest nur über die eigene Route, kein fremder Server, keine Farb-Literale', () => {
    for (const f of ['components/os/manni/StadtBlick.tsx', 'components/os/manni/stadt-blick.ts']) {
      const code = ohneKommentare(lies(f));
      expect(code, f).not.toMatch(/https?:\/\//);
      expect(code, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      // Eigene Routen: das Verzeichnis der Luftbilder und (für „Heute in <Stadt>“) das Briefing — beide filtern selbst.
      for (const m of code.matchAll(/fetch\(\s*['`]([^'`]+)/g)) expect(m[1], f).toMatch(/^\/api\/(welt\/stadt|manni\/welt-briefing\?space=)/);
    }
  });
  it('auch ohne Hülle (Handy ohne Vollbild-Gespräch) ist der Stadt-Blick eingebaut — „Hineinsehen“ führt nie ins Leere', () => {
    const code = ohneKommentare(lies('components/os/manni/VisionHuelle.tsx'));
    // 22.12.: Ausnahme nur für das Brain als Sonnensystem (dort ist die Erde die Mitte).
    expect(code).toMatch(/if \(!breit && !handy && !brainSystem\) return <StadtBlick modus=\{modus\} \/>;/);
    // Ein Ort ohne Luftbild wird nicht gewählt (bleibt auf der Karte).
    expect(lies('components/os/manni/StadtBlick.tsx')).toMatch(/stadt\.orte\.some\(o => o\.id === offen\.ort\)/);
  });
  it('„Heute in <Stadt>“: nur http(s)-Links, Text Dritter nur als Text, nichts gespeichert', () => {
    const hook = ohneKommentare(lies('components/os/manni/stadt-blick.ts'));
    expect(hook).toMatch(/u\.protocol === 'https:' \|\| u\.protocol === 'http:'/);
    expect(hook).not.toMatch(/method:\s*'POST'|localStorage|sessionStorage/);
    const ui = ohneKommentare(lies('components/os/manni/StadtBlick.tsx'));
    expect(ui).not.toMatch(/dangerouslySetInnerHTML/);
    expect(ui).toMatch(/rel="noopener noreferrer"/);
  });
  it('„weniger Bewegung“: keine Fahrt, kein Rundgang, kein Treiben', () => {
    const code = lies('components/os/manni/StadtBlick.tsx');
    expect(code).toMatch(/if \(ruhig \|\| ms <= 0\)/);
    expect(code).toMatch(/if \(!offen\?\.rundgang \|\| ruhig\) return/);
    expect(code).toMatch(/if \(!einflug \|\| ruhig\) return/);
  });
});

describe('Briefing: Kapitel der Stadt', () => {
  it('hat eine Quelle und zeigt den Platz eng', () => {
    expect(KAPITEL_IDS).toContain('stadt');
    expect(QUELLEN_VORGABE.some(q => q.kapitel === 'stadt')).toBe(true);
    const o = STAEDTE[0].orte[0];
    const w = kapitelWelt({ id: 'stadt', ton: 'ruhig', meldungen: [{ titel: `Etwas am ${o.name}`, link: 'https://example.invalid/a', zeit: null, quelle: 'Q', ort: { id: `x-${o.id}`, name: o.name, lat: o.lat, lon: o.lon, kontinent: 'europa' } }] });
    expect(w.weite).toBeLessThanOrEqual(5);
    expect(w.boegen).toEqual([]);
  });
});
