// ─── Vision Control · die neue Hülle (18.12.2026, Paket F3b) ─────────────────────────────────────────────────────────────────────────
// Hält fest: die Regeln der Hülle sind rein (Lage, Gruß, die eine Zahl, Schritt-Leiste, Licht-Regler, Pixeldichte, Erd-Blick); die Schritt-Leiste
// zeichnet nur, was der Server sagt, und schreibt nichts; der Modus wechselt nur per Klick; Licht und Erde haben einen Rückfall ohne WebGL und
// pausieren; keine Abfrage unter 30 s; keine Farb-Literale in den neuen Bausteinen (Token VISION); jedes „i“ hat seinen Text.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/os/manni' }));

import { aktiverAblauf, datumZeile, erdBlick, fortschritt, grussFuer, huellenLage, lichtKante, lichtRegler, naehern, schrittBild, schrittBilder, schrittImFokus, wichtigeZahl } from '@/lib/manni/huelle';
import { hexZuRgb, paletteAus, paletteMischen, LICHT_HOF } from '@/components/os/manni/licht-motor';
import { LichtManni } from '@/components/os/manni/LichtManni';
import { ABLAUF_TAKT_MS, ablaufAdresse } from '@/components/os/manni/useAblauf';
import { VISION } from '@/lib/make-one/design';
import { erklaerungFuer } from '@/lib/erklaerungen';
import type { AblaufSchritt } from '@/lib/ablauf/typen';

const wurzel = path.resolve(__dirname, '..');
const lies = (f: string) => readFileSync(path.join(wurzel, f), 'utf8');
const ohneKommentare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const NEU = ['components/os/manni/LichtManni.tsx', 'components/os/manni/licht-motor.ts', 'components/os/manni/VisionHuelle.tsx', 'components/os/manni/SchrittLeiste.tsx',
  'components/os/manni/VisionModusSchalter.tsx', 'components/os/manni/useAblauf.ts', 'components/os/manni/buehne-oeffnen.ts', 'lib/manni/huelle.ts'];

const s = (id: string, zustand: AblaufSchritt['zustand'], extra: Partial<AblaufSchritt> = {}): AblaufSchritt => ({ id, titel: `Schritt ${id}`, zustand, ...extra });

describe('Lage, Gruß, Datum', () => {
  it('Ruhe nur auf /os/manni ohne Raster', () => {
    expect(huellenLage('/os/manni', 0)).toBe('ruhe');
    expect(huellenLage('/os/manni/', 1)).toBe('ruhe');
    expect(huellenLage('/os/manni', 2)).toBe('offen');
    expect(huellenLage('/os/aufgaben', 0)).toBe('offen');
    expect(huellenLage(null, 0)).toBe('offen');
  });
  it('Gruß nach der Tageszeit, Datum als Berliner Tag', () => {
    expect(grussFuer(7)).toBe('Guten Morgen.');
    expect(grussFuer(14)).toBe('Guten Tag.');
    expect(grussFuer(22)).toBe('Guten Abend.');
    expect(grussFuer(3)).toBe('Guten Abend.');
    // 23:30 UTC am 17.12. ist in Berlin schon der 18.12.
    expect(datumZeile(new Date('2026-12-17T23:30:00Z'))).toContain('18. Dezember');
  });
});

describe('Die eine Zahl', () => {
  const i = (id: string, ton: 'gruen' | 'gelb' | 'rot' | 'grau', anzeige = '1') => ({ id, titel: id, anzeige, ton, href: '/os' });
  it('rot zuerst, sonst die Leitzahl des Modus, ohne Werte nichts', () => {
    expect(wichtigeZahl('business', [i('mrr', 'gruen'), i('ueberfaellig', 'rot')])?.id).toBe('ueberfaellig');
    expect(wichtigeZahl('business', [i('mrr', 'gruen'), i('nordstern', 'gelb')])?.id).toBe('nordstern');
    expect(wichtigeZahl('privat', [i('routinen', 'gruen'), i('privat-score', 'gruen')])?.id).toBe('privat-score');
    expect(wichtigeZahl('business', [])).toBeNull();
    expect(wichtigeZahl('business', [i('mrr', 'gruen', '')])).toBeNull();
  });
});

describe('Schritt-Leiste: nur was der Server sagt', () => {
  const schritte = [s('a', 'fertig'), s('b', 'uebersprungen'), s('c', 'laeuft', { ziel: { seite: 'kontakt', kennung: 'c-1' } }), s('d', 'wartet_ja', { vorschlagId: 'v-1' }), s('e', 'offen'), s('f', 'fehler')];
  it('Zeichen, Ton, Klick und Vorlesetext je Zustand', () => {
    const b = schrittBilder({ schritte });
    expect(b.map(x => x.zeichen)).toEqual(['✓', '–', '3', '4', '5', '!']);
    expect(b.map(x => x.ton)).toEqual(['fertig', 'leise', 'aktiv', 'ja', 'leise', 'fehler']);
    expect(b[2].klick).toEqual({ art: 'buehne', schritt: 'c' });
    expect(b[3].klick).toEqual({ art: 'freigabe', vorschlagId: 'v-1' });
    expect(b[3].zusatz).toBe('Dein Ja');
    expect(b[4].klick).toBeNull();
    expect(b[0].vorlesen).toBe('Schritt 1 von 6, erledigt: Schritt a');
    expect(b[0].linieFertig && b[1].linieFertig && !b[2].linieFertig).toBe(true);
  });
  it('ein Ziel ohne Seite öffnet nichts; Fokus = erster laufender/wartender Schritt; Fortschritt zählt fertig + übersprungen', () => {
    expect(schrittBild(s('x', 'laeuft', { ziel: { seite: '' } }), 0, 1).klick).toBeNull();
    expect(schrittImFokus({ schritte })).toBe('c');
    expect(fortschritt({ schritte })).toMatchObject({ fertig: 2, gesamt: 6 });
  });
  it('aktiver Ablauf = der zuletzt bewegte laufende oder wartende', () => {
    const a = [{ id: 1, zustand: 'laeuft', geaendert: '2026-12-18T08:00:00Z' }, { id: 2, zustand: 'wartet', geaendert: '2026-12-18T09:00:00Z' }, { id: 3, zustand: 'fertig', geaendert: '2026-12-18T10:00:00Z' }] as const;
    expect(aktiverAblauf(a as never)).toMatchObject({ id: 2 });
    expect(aktiverAblauf([])).toBeNull();
  });
  it('die Leiste schreibt nichts und öffnet nur über den Server (?id=&schritt=)', () => {
    const code = ohneKommentare(lies('components/os/manni/SchrittLeiste.tsx'));
    expect(code).not.toMatch(/method:\s*'(POST|PATCH|PUT|DELETE)'/);
    expect(code).toContain("new URLSearchParams({ id: aktiv.id, schritt: b.klick.schritt })");
    expect(code).toContain('buehneOeffnen(');
    expect(code).toContain('freigabeZeigen(');
    const route = lies('app/api/manni/ablauf/route.ts');
    expect(route).toContain("q.get('schritt')");
    expect(route).toContain('buehnenAdresseFuer(s.ziel, { person: zugang.person, sicht: bereich })');
    expect(route).toContain('nein(404, DATENSATZ_NICHT_DA)');
  });
});

describe('Abfragen und Leistung', () => {
  it('kein Takt unter 30 s, Adresse immer mit Modus', () => {
    expect(ABLAUF_TAKT_MS).toBeGreaterThanOrEqual(30_000);
    expect(ablaufAdresse('privat')).toBe('/api/manni/ablauf?space=privat');
    // Wer beim Server fragt, fragt höchstens alle 30 s; reine Lage-Messungen (Lichtstrom, Gleit-Anker) ohne Abruf dürfen öfter (≥ 1 s).
    for (const f of NEU.concat(['components/os/manni/MissionStart.tsx', 'components/os/manni/MissionRechts.tsx'])) {
      const code = ohneKommentare(lies(f));
      const ruftAb = /\bfetch\s*\(|holen\(/.test(code);
      for (const m of code.matchAll(/setInterval\([^,]+,\s*([0-9_]+)\s*\)/g)) {
        expect(Number(m[1].replace(/_/g, '')), f).toBeGreaterThanOrEqual(ruftAb ? 30_000 : 1000);
      }
    }
    for (const f of ['components/os/manni/VisionHuelle.tsx', 'components/os/manni/LichtManni.tsx']) expect(ohneKommentare(lies(f)), f).not.toMatch(/\bfetch\s*\(/);
  });
  it('Licht pausiert bei verborgenem Tab und außer Sicht, beachtet „weniger Bewegung“, Pixeldichte gedeckelt', () => {
    const licht = lies('components/os/manni/LichtManni.tsx');
    expect(licht).toMatch(/document\.hidden|visibilityState/);
    expect(licht).toContain('IntersectionObserver');
    expect(licht).toContain('useRuhig');
    expect(lichtKante(100, 1)).toBe(100);
    expect(lichtKante(100, 2)).toBe(200);
    expect(lichtKante(100, 8)).toBe(300);
    expect(lichtKante(4000, 3)).toBe(2048);
    expect(lichtKante(100, Number.NaN)).toBe(100);
  });
  it('keine fremden Server, kein Netz außer den eigenen Routen', () => {
    for (const f of NEU) expect(ohneKommentare(lies(f)), f).not.toMatch(/https?:\/\/|WebSocket|EventSource|new Worker/);
  });
});

describe('Licht-Manni', () => {
  it('Regler je Zustand, weiches Annähern', () => {
    expect(lichtRegler('spricht').sprech).toBe(1);
    expect(lichtRegler('denkt').denkt).toBe(1);
    expect(lichtRegler('fehler').fehler).toBe(1);
    expect(lichtRegler('ruhig')).toEqual({ sprech: 0, denkt: 0, fehler: 0 });
    expect(naehern(0, 1, 0)).toBe(0);
    expect(naehern(0, 1, 100)).toBeCloseTo(1, 5);
  });
  it('Paletten aus den Token, Mischen ist linear', () => {
    expect(hexZuRgb('#FF0000')).toEqual([1, 0, 0]);
    const a = paletteAus(VISION.business.licht), b = paletteAus(VISION.privat.licht);
    expect(a).toHaveLength(5);
    expect(paletteMischen(a, b, 0)).toEqual(a);
    expect(paletteMischen(a, b, 1)[0][0]).toBeCloseTo(b[0][0], 6);
  });
  it('auf dem Server: Leinwand + Rückfall-Figur, mit Anker, still für Vorleser', () => {
    const html = renderToStaticMarkup(createElement(LichtManni, { zustand: 'ruhig', groesse: 64, modus: 'business', anker: 'dock' }));
    expect(html).toContain('data-licht-anker="dock"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toMatch(/<canvas|data-licht="rueckfall"/);
    expect(LICHT_HOF).toBeGreaterThan(1);
  });
});

describe('Erde hinter der Hülle', () => {
  it('Ruhe: hinter Manni in der Mitte; offen: groß und angeschnitten unten links; je Modus eine eigene Gegend', () => {
    const f = { breite: 1600, hoehe: 1000, mitteX: 900 };
    const r = erdBlick('ruhe', 'business', f), o = erdBlick('offen', 'business', f);
    expect(r.x).toBe(900);
    expect(o.y).toBeGreaterThan(f.hoehe);
    expect(o.radius).toBeGreaterThan(r.radius);
    expect(erdBlick('ruhe', 'privat', f).lon).not.toBe(r.lon);
  });
  it('Erde nur ab Rechnerbreite bzw. im Handy-Gespräch, dort gedimmt und fast still; Business mit Netz', () => {
    const h = lies('components/os/manni/VisionHuelle.tsx');
    expect(h).toContain("netz={modus === 'business' && !handy}");
    expect(h).toMatch(/fps=\{handy \? 4/);
    expect(h).toContain('(min-width: 1024px)');
  });
});

describe('Modus: nur per Klick', () => {
  it('der Schalter setzt nur den Bereich des Kopf-Schalters und führt in die Ruhe des neuen Modus', () => {
    const sch = ohneKommentare(lies('components/os/manni/VisionModusSchalter.tsx'));
    expect(sch).toContain('setzen(m);');
    expect(sch).toContain('router.push(WEG.manni(m));');
    expect(sch).toContain('useNurBusiness');
    expect(sch).not.toMatch(/useEffect|addEventListener|keydown/);
    expect(lies('components/os/manni/ManniDock.tsx')).toContain('<VisionModusSchalter />');
    // Kein anderer Baustein der Hülle setzt den Modus.
    for (const f of ['components/os/manni/VisionHuelle.tsx', 'components/os/manni/SchrittLeiste.tsx', 'components/os/manni/LichtManni.tsx', 'components/os/manni/MissionStart.tsx']) {
      expect(ohneKommentare(lies(f)), f).not.toMatch(/useSpace\(\)\.setzen|\bsetzen\((['"])(privat|business)\1\)/);
    }
  });
});

describe('Design', () => {
  it('keine Farb-Literale in den neuen Bausteinen (Werte stehen in VISION)', () => {
    for (const f of NEU.filter(f => f.endsWith('.tsx'))) {
      expect(ohneKommentare(lies(f)), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    }
    expect(VISION.business.akzent).toBe('#21B5AA');
    expect(VISION.privat.licht).toHaveLength(5);
  });
  it('jedes neue „i“ hat Text und Beispiel', () => {
    for (const k of ['manni.modus', 'manni.schritte', 'manni.laeuft', 'manni.wartetAufDich', 'manni.eineZahl']) {
      const e = erklaerungFuer(k);
      expect(e?.was, k).toBeTruthy();
      expect(e?.beispiel, k).toBeTruthy();
    }
  });
  it('Rahmen-Teile hängen an der Bühnen-Fassung', () => {
    const layout = lies('app/os/layout.tsx');
    expect(layout).toMatch(/<NurMitRahmen>\s*\{\/\*[^]*?\*\/\}\s*<VisionHuelle \/>/);
    expect(layout).toContain('<NurMitRahmen><SchrittLeiste /></NurMitRahmen>');
  });
});
