// ─── Welt: die Erde als Komponente (18.12.2026, Vision Control F3a) ─────────────────────────────────────────────
// Hält fest: die Erde lädt NUR ihre eigenen Bilddateien (public/welt, kein fremder Server, kein fetch), ohne WebGL gibt es einen Rückfall
// statt eines Fehlers, die Leistungsregeln stehen im Motor (Deckel, Pause, Kontextverlust, Standbild), Farben kommen aus den Token
// (kein Farb-Literal im Ordner — die Naturfarben der Erde stehen als Zahlen im Shader), und das Verzeichnis der Orte ist reine Geografie.
import { describe, it, expect, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Erde, weltBild, WELT_BILDER, WELT_DPR_MAX } from '@/components/os/welt/Erde';
import { kugelNetz, starteErde, type ErdeOptionen } from '@/components/os/welt/erde-motor';
import { STUFEN } from '@/lib/welt/geo';
import { WELT_GEGENDEN, WELT_NETZ, WELT_ORTE, ortKoordinate, weltGegend, weltNetzKoordinaten, weltOrt } from '@/lib/welt/orte';
import { WELT } from '@/lib/make-one/design';
import { SEITEN_SUCHE } from '@/lib/make-one/seiten';
import { WEG } from '@/lib/wege';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => undefined }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/os/system/welt' }));

const wurzel = path.resolve(__dirname, '..');
const ordner = path.join(wurzel, 'components/os/welt');
const dateien = readdirSync(ordner).filter(f => /\.(ts|tsx)$/.test(f));
const lies = (f: string) => readFileSync(path.join(ordner, f), 'utf8');
const ohneKommentare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('Netz: nur die eigenen Bilddateien', () => {
  it('kein fetch, kein fremder Server, keine Worker/Sockets im Ordner', () => {
    // 19.12.: geo.ts und orte.ts liegen jetzt in lib/welt (reine Rechnung, auch vom Briefing gebraucht) — sie gehören weiter zur Prüfung.
    const libWelt = path.join(wurzel, 'lib/welt');
    const alle = [...dateien.map(f => ({ f, code: lies(f) })), ...readdirSync(libWelt).filter(f => /\.(ts|tsx)$/.test(f)).map(f => ({ f: `lib/welt/${f}`, code: readFileSync(path.join(libWelt, f), 'utf8') }))];
    expect(alle.length).toBeGreaterThanOrEqual(6);
    for (const { f, code: roh } of alle) {
      const code = ohneKommentare(roh);
      expect(code, f).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|new Worker/);
      expect(code, f).not.toMatch(/https?:\/\/|\/\/[a-z0-9-]+\.[a-z]{2,}\//i);
    }
  });
  it('geladen wird nur über `opt.bild` — und die Komponente gibt dafür nur /welt/<art>-<stufe>.jpg heraus', () => {
    const motor = ohneKommentare(lies('erde-motor.ts'));
    expect(motor.match(/\.src\s*=/g)?.length).toBe(1);
    expect(motor).toContain("ladeBild(opt.bild('tag', s)), ladeBild(opt.bild('nacht', s))");
    expect(WELT_BILDER).toBe('/welt');
    for (const s of STUFEN) for (const art of ['tag', 'nacht'] as const) expect(weltBild(art, s)).toBe(`/welt/${art}-${s}.jpg`);
  });
  it('die sechs Bilder liegen in public/welt (JPEG, 2k < 4k < 8k), dazu die Quelle (NASA, gemeinfrei) — und nichts sonst', () => {
    const pub = path.join(wurzel, 'public/welt');
    for (const art of ['tag', 'nacht'] as const) {
      let vor = 0;
      for (const s of STUFEN) {
        const p = path.join(pub, `${art}-${s}.jpg`);
        expect(existsSync(p), p).toBe(true);
        const kopf = readFileSync(p).subarray(0, 3);
        expect([kopf[0], kopf[1], kopf[2]]).toEqual([0xff, 0xd8, 0xff]);
        const groesse = statSync(p).size;
        expect(groesse).toBeGreaterThan(vor); vor = groesse;
      }
    }
    const quelle = readFileSync(path.join(pub, 'QUELLE.md'), 'utf8');
    expect(quelle).toMatch(/NASA/); expect(quelle).toMatch(/gemeinfrei/);
    // 22.12. (4K): dazu Gelände (Normalkarte + Wassermaske, je Stufe) und die Wolkendecke (eine Stufe) — aufbereitet mit scripts/welt-texturen.mjs.
    for (const s of STUFEN) { const p = path.join(pub, `gelaende-${s}.jpg`); expect(readFileSync(p).subarray(0, 2).toString('hex')).toBe('ffd8'); }
    expect(statSync(path.join(pub, 'gelaende-8k.jpg')).size).toBeLessThan(8e6);
    expect(quelle).toMatch(/GEBCO/); expect(quelle).toMatch(/cloud_combined/); expect(quelle).toContain('scripts/welt-texturen.mjs');
    expect(readdirSync(pub).sort()).toEqual(['QUELLE.md', 'gelaende-2k.jpg', 'gelaende-4k.jpg', 'gelaende-8k.jpg', 'nacht-2k.jpg', 'nacht-4k.jpg', 'nacht-8k.jpg',
      'tag-2k.jpg', 'tag-4k.jpg', 'tag-8k.jpg', 'wolken-2k.jpg']);
    // Die Komponente gibt für die Wolken immer die eine Stufe heraus, für das Gelände die gewünschte.
    for (const s of STUFEN) { expect(weltBild('wolken', s)).toBe('/welt/wolken-2k.jpg'); expect(weltBild('gelaende', s)).toBe(`/welt/gelaende-${s}.jpg`); }
  });
});

describe('Rückfall und Zugänglichkeit', () => {
  const opt: ErdeOptionen = { fps: 60, ruhig: false, dprMax: 2.4, qualitaet: 'auto', bild: weltBild, farben: { ruhig: WELT.ruhig, achtung: WELT.achtung, netz: WELT.netz, kern: WELT.kern, grund: WELT.rueckfallRand }, netz: [] };
  it('ohne WebGL liefert der Motor null (erst WebGL 2, dann WebGL 1 gefragt) — kein Fehler', () => {
    const gefragt: string[] = [];
    const leinwand = { getContext: (art: string) => { gefragt.push(art); return null; } } as unknown as HTMLCanvasElement;
    expect(starteErde(leinwand, null, opt, { blick: { lon: 0, lat: 0, radius: 100, x: 100, y: 100 } })).toBeNull();
    expect(gefragt).toEqual(['webgl2', 'webgl']);
  });
  it('die Komponente fängt das ab und zeigt die ruhige Scheibe an derselben Stelle', () => {
    const c = ohneKommentare(lies('Erde.tsx'));
    expect(c).toContain('if (!m) { setOhne(true);');
    expect(c).toContain('data-welt-rueckfall');
    expect(c).toMatch(/left: b\.x - b\.radius, top: b\.y - b\.radius/);
    expect(c).toContain('catch { m = null; }');
  });
  it('dekorativ für Vorleser — außer ein Label ist gesetzt', () => {
    const blick = { lon: 12, lat: 50, radius: 200, x: 300, y: 200 };
    const ohne = renderToStaticMarkup(createElement(Erde, { blick }));
    expect(ohne).toMatch(/^<div[^>]*aria-hidden="true"/); expect(ohne).not.toContain('role="img"');
    expect(ohne.match(/<canvas/g)?.length).toBe(2);
    const mit = renderToStaticMarkup(createElement(Erde, { blick, ariaLabel: 'Die Erde, Blick auf Europa' }));
    expect(mit).toMatch(/^<div[^>]*role="img"[^>]*aria-label="Die Erde, Blick auf Europa"/); expect(mit).not.toMatch(/^<div[^>]*aria-hidden/);
  });
});

describe('Motor: Leistung und Ruhe', () => {
  const motor = ohneKommentare(lies('erde-motor.ts')), erde = ohneKommentare(lies('Erde.tsx'));
  it('Pixeldichte gedeckelt (2,4 für 4K-Schirme), Bildrate gedeckelt, Pause außer Sicht und im verborgenen Tab', () => {
    expect(WELT_DPR_MAX).toBe(2.4);
    expect(motor).toContain('Math.min(opt.dprMax, window.devicePixelRatio || 1)');
    expect(motor).toContain('if (jetzt < naechstes - 1) return;');
    expect(motor).toContain('new IntersectionObserver'); expect(motor).toContain("addEventListener('visibilitychange'");
    expect(motor).toContain('document.hidden');
  });
  it('„Bewegung reduzieren“: Standbild ohne Schleife und ohne Fahrt', () => {
    expect(erde).toContain('useRuhig()');
    expect(motor).toContain('if (opt.ruhig) { fahrt = fahrtStart(ziel); zeichne(performance.now()); return; }');
  });
  it('Kontextverlust wird abgefangen und neu aufgebaut; beim Abbauen wird alles freigegeben', () => {
    expect(motor).toContain("addEventListener('webglcontextlost'"); expect(motor).toContain("addEventListener('webglcontextrestored'");
    expect(motor).toContain('e.preventDefault()');
    for (const frei of ['deleteTexture', 'deleteBuffer', 'deleteProgram', 'deleteFramebuffer', 'ro?.disconnect()', 'io?.disconnect()']) expect(motor).toContain(frei);
  });
  it('4K-Bild: lineares Licht + ACES, Fresnel nur über Wasser, Normalkarte/Wassermaske, Lufthülle, Wolken selten neu gerechnet, Anisotropie 16', async () => {
    const sh = await import('@/components/os/welt/erde-shader');
    expect(sh.KUGEL_FLAECHEN).toContain('vec3 aces('); expect(sh.KUGEL_FLAECHEN).toContain('linear(roh)');
    expect(sh.KUGEL_FLAECHEN).toMatch(/f \+= wasser \* \(glanz/); expect(sh.KUGEL_FLAECHEN).toContain('pow(1.0 - vh, 5.0)');
    expect(sh.KUGEL_FLAECHEN).toContain('texture2D(uGelaende, vUv)'); expect(sh.KUGEL_FLAECHEN).toContain('hg(gS, 0.74)');
    expect(sh.HOF_FLAECHEN).toContain('luftStreu('); expect(sh.WOLKEN_FLAECHEN).toContain('texture2D(uFoto');
    for (const u of sh.KUGEL_UNIFORMS) expect(sh.KUGEL_FLAECHEN + sh.KUGEL_ECKEN).toMatch(new RegExp(`uniform [^;]*\\b${u}\\b`));
    expect(motor).toMatch(/WOLKEN_TAKT = (\d+)/); expect(Number(motor.match(/WOLKEN_TAKT = (\d+)/)![1])).toBeGreaterThanOrEqual(10000);
    expect(motor).toContain('ANISOTROPIE_MAX = 16');
    expect(erde).toContain('dprMax: dprDeckel()');
  });
  it('kein Weichzeichner auf der 2D-Ebene (kostet auf 4K-Flächen die Bildrate)', () => {
    expect(motor).not.toMatch(/shadowBlur|\.filter\s*=/);
  });
  it('das Kugelnetz: Einheitsvektoren, kurze Kennzahlen reichen, Bildkoordinaten 0 … 1', () => {
    const n = kugelNetz();
    expect(n.ort.length / 3).toBeLessThan(65536);
    expect(n.index.reduce((a, b) => Math.max(a, b), 0)).toBe(n.ort.length / 3 - 1);
    for (let i = 0; i < n.ort.length; i += 3 * 97) expect(Math.hypot(n.ort[i], n.ort[i + 1], n.ort[i + 2])).toBeCloseTo(1, 5);
    expect(n.uv.reduce((a, b) => Math.min(a, b), 1)).toBe(0); expect(n.uv.reduce((a, b) => Math.max(a, b), 0)).toBe(1);
    // Erste Ecke: Nordpol; Nullmeridian zeigt nach +z, 90° Ost nach +x (wie `einheit` in geo.ts).
    expect(n.ort[1]).toBeCloseTo(1, 6);
  });
});

describe('Farben: nur Token', () => {
  it('kein Farb-Literal in components/os/welt (hex, rgb, hsl) — Orte und Bögen nehmen WELT aus lib/make-one/design.ts', () => {
    for (const f of dateien) {
      const code = ohneKommentare(lies(f));
      expect(code, f).not.toMatch(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/);
      expect(code, f).not.toMatch(/\brgba?\(|\bhsla?\(/);
    }
    // 19.12.: der Ton kommt über `farbenAus` — ohne Angabe WELT, im Privat-Modus WELT_PRIVAT (beides Token aus design.ts); der Rand bleibt immer WELT.
    const erde = ohneKommentare(lies('Erde.tsx'));
    expect(erde).toContain('const t = ton ?? WELT;');
    expect(erde).toContain('return { ruhig: t.ruhig, achtung: t.achtung, netz: t.netz, kern: t.kern, grund: WELT.rueckfallRand };');
    expect(erde).toContain('farben: farbenAus(s.ton)');
  });
  it('die Token sind gültige Farben', () => {
    for (const k of ['ruhig', 'achtung', 'netz', 'kern', 'rueckfallMitte', 'rueckfallRand'] as const) expect(WELT[k], k).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(WELT.ruhig).not.toBe(WELT.achtung);
  });
});

describe('Verzeichnis der Orte: reine Geografie', () => {
  it('rund 60 Städte über alle Kontinente, Kennungen eindeutig, Koordinaten gültig', () => {
    expect(WELT_ORTE.length).toBeGreaterThanOrEqual(55); expect(WELT_ORTE.length).toBeLessThanOrEqual(80);
    expect(new Set(WELT_ORTE.map(o => o.id)).size).toBe(WELT_ORTE.length);
    expect(new Set(WELT_ORTE.map(o => o.kontinent))).toEqual(new Set(['europa', 'nordamerika', 'suedamerika', 'afrika', 'asien', 'ozeanien']));
    for (const o of WELT_ORTE) {
      expect(o.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(Math.abs(o.lat)).toBeLessThanOrEqual(90); expect(Math.abs(o.lon)).toBeLessThanOrEqual(180);
    }
    // Stichproben: Berlin liegt nordöstlich von Frankfurt, New York im Westen, Sydney im Süden.
    expect(weltOrt('berlin')!.lat).toBeGreaterThan(weltOrt('frankfurt')!.lat); expect(weltOrt('berlin')!.lon).toBeGreaterThan(weltOrt('frankfurt')!.lon);
    expect(weltOrt('new-york')!.lon).toBeLessThan(-70); expect(weltOrt('sydney')!.lat).toBeLessThan(-30);
  });
  it('keine Personen, keine Firmen: nur Ortsnamen (Wörter mit großem Anfang), keine Rechtsformen, keine Anreden, keine Adressen', () => {
    for (const o of [...WELT_ORTE, ...WELT_GEGENDEN]) {
      expect(o.name, o.id).toMatch(/^\p{Lu}[\p{L}]*([ ,-]+\p{L}+)*$/u);
      expect(o.name, o.id).not.toMatch(/\b(GmbH|AG|UG|KG|SE|Inc|Ltd|LLC|Corp|Holding|Group|Herr|Frau|Dr|Str|Straße)\b|[@\d]/);
      expect(Object.keys(o).sort().join(), o.id).toMatch(/^(id,kontinent,lat,lon,name|id,lat,lon,name,weite)$/);
    }
    const quelle = ohneKommentare(readFileSync(path.join(wurzel, 'lib/welt/orte.ts'), 'utf8'));
    expect(quelle).not.toMatch(/kunde|kontakt|firma|person|haushalt|mandat/i);
  });
  it('Gegenden: Welt, alle Kontinente und die DACH-Region als Blickpunkte', () => {
    for (const id of ['welt', 'europa', 'dach', 'nordamerika', 'suedamerika', 'afrika', 'asien', 'ozeanien']) expect(weltGegend(id), id).toBeTruthy();
    expect(weltGegend('welt')!.weite).toBe(90);
    expect(weltGegend('dach')!.weite).toBeLessThan(weltGegend('europa')!.weite);
    expect(new Set(WELT_GEGENDEN.map(g => g.id)).size).toBe(WELT_GEGENDEN.length);
  });
  it('das Grundnetz verbindet nur Orte aus dem Verzeichnis; eine unbekannte Kennung fällt sofort auf', () => {
    for (const [a, b] of WELT_NETZ) { expect(weltOrt(a), a).toBeTruthy(); expect(weltOrt(b), b).toBeTruthy(); expect(a).not.toBe(b); }
    expect(weltNetzKoordinaten().length).toBe(WELT_NETZ.length);
    expect(() => ortKoordinate('gibt-es-nicht')).toThrow();
  });
});

describe('Vorführseite', () => {
  it('liegt unter Einstellungen (/os/system/welt), hat ihren Weg und steht in der Schnellsuche', () => {
    expect(WEG.welt()).toBe('/os/system/welt');
    expect(existsSync(path.join(wurzel, 'app/os/system/welt/page.tsx'))).toBe(true);
    expect(SEITEN_SUCHE.filter(s => s.href === WEG.welt()).length).toBe(1);
    const v = ohneKommentare(lies('WeltVorfuehrung.tsx'));
    for (const knopf of ["label: 'Europa'", "label: 'Nordamerika'", "label: 'Asien'", "label: 'Welt'"]) expect(v).toContain(knopf);
    expect(v).toContain('puls: true'); expect(v).toContain('beiOrt={beiOrt}');
  });
});
