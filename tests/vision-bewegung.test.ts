// Wächter „Vision Control geschmeidig“ (19.12. abends): mehrere Ansichten aus EINER Antwort → Raster in Reihenfolge, höchstens vier (die fünfte
// verdrängt die älteste, am Handy Reiter), gesammelt statt springend; Bewegung nur über transform/opacity; „weniger Bewegung“ überall bedacht;
// die Dauer-Schleifen (Erde, Licht) drosseln, solange etwas gleitet.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ansichtenPlan, ansichtenSammler, neueFenster, rasterLage, schritteLage, staffelVerzug,
  BUEHNE_DAUER_MS, SAMMEL_MAX_MS, SAMMEL_MS, STAFFEL_MS, type Uhr,
} from '@/components/os/manni/buehne-staffel';
import { FENSTER_MAX } from '@/components/os/manni/fenster';
import { blattDazu } from '@/components/os/manni/handy';
import { bewegtGerade, bewegungMelden, bewegungZuruecksetzen } from '@/lib/make-one/bewegungs-takt';

const lies = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const f = (n: string) => ({ titel: n, href: `/os/${n}` });

/** Uhr zum Vorspulen. */
function testUhr() {
  let t = 0;
  let wartend: { bei: number; f: () => void; id: number }[] = [];
  let nr = 0;
  const uhr: Uhr = {
    jetzt: () => t,
    nach: (ms, fn) => { const id = ++nr; wartend.push({ bei: t + ms, f: fn, id }); return id; },
    weg: h => { wartend = wartend.filter(w => w.id !== h); },
  };
  const vor = (ms: number) => {
    const ziel = t + ms;
    for (;;) {
      const n = wartend.filter(w => w.bei <= ziel).sort((a, b) => a.bei - b.bei)[0];
      if (!n) break;
      t = n.bei; wartend = wartend.filter(w => w !== n); n.f();
    }
    t = ziel;
  };
  return { uhr, vor };
}

describe('mehrere Ansichten aus einer Antwort', () => {
  it('Reihenfolge der Wahl, doppelte und fremde Adressen fallen weg', () => {
    const p = ansichtenPlan([f('pipeline'), f('rechnungen'), f('pipeline'), { titel: 'x', href: 'https://example.invalid/os' }, { titel: 'y', href: '/os//z' }, f('kalender')]);
    expect(p.art).toBe('raster');
    expect(p.fenster.map(x => x.titel)).toEqual(['pipeline', 'rechnungen', 'kalender']);
  });
  it('höchstens vier — die fünfte verdrängt die älteste', () => {
    expect(FENSTER_MAX).toBe(4);
    const p = ansichtenPlan(['a', 'b', 'c', 'd', 'e'].map(f));
    expect(p.fenster.map(x => x.titel)).toEqual(['b', 'c', 'd', 'e']);
  });
  it('eine Ansicht ist die Seite selbst, keine ist nichts', () => {
    expect(ansichtenPlan([f('a')]).art).toBe('seite');
    expect(ansichtenPlan([]).art).toBe('nichts');
  });
  it('am Handy: Reiter im Blatt, höchstens vier, die fünfte verdrängt die älteste', () => {
    let st = blattDazu([], f('a'), false);
    for (const n of ['b', 'c', 'd', 'e']) st = blattDazu(st.seiten, f(n), true);
    expect(st.seiten.map(x => x.titel)).toEqual(['b', 'c', 'd', 'e']);
    expect(st.vorn).toBe(3);
  });
  it('Raster: zwei nebeneinander, drei mit einem breiten unten, vier als 2 × 2', () => {
    expect(rasterLage(2).zeilen).toBe('1fr');
    expect([0, 1, 2].map(rasterLage(3).breit)).toEqual([false, false, true]);
    expect(rasterLage(4).zeilen).toBe('1fr 1fr');
    expect([0, 1, 2, 3].some(rasterLage(4).breit)).toBe(false);
  });
});

describe('gesammelt statt springend', () => {
  it('parallel gewählte Ansichten gehen ZUSAMMEN als Raster auf — nie erst eine Seite', () => {
    const { uhr, vor } = testUhr();
    const auf: ReturnType<typeof ansichtenPlan>[] = [];
    const s = ansichtenSammler(p => auf.push(p), uhr);
    s.dazu(f('pipeline')); vor(30); s.dazu(f('rechnungen')); vor(40); s.dazu(f('kalender'));
    expect(auf).toEqual([]);
    vor(SAMMEL_MS);
    expect(auf).toHaveLength(1);
    expect(auf[0].art).toBe('raster');
    expect(auf[0].fenster.map(x => x.titel)).toEqual(['pipeline', 'rechnungen', 'kalender']);
  });
  it('eine einzelne Ansicht wartet nur kurz und geht als Seite auf', () => {
    const { uhr, vor } = testUhr();
    const auf: ReturnType<typeof ansichtenPlan>[] = [];
    const s = ansichtenSammler(p => auf.push(p), uhr);
    s.dazu(f('a')); vor(SAMMEL_MS);
    expect(auf.map(p => p.art)).toEqual(['seite']);
    expect(SAMMEL_MS).toBeLessThanOrEqual(200);
  });
  it('das Sammeln endet spätestens nach SAMMEL_MAX_MS, auch wenn weiter Ansichten tröpfeln', () => {
    const { uhr, vor } = testUhr();
    const zeiten: number[] = [];
    const s = ansichtenSammler(() => zeiten.push(uhr.jetzt()), uhr);
    for (const n of ['a', 'b', 'c', 'd']) { s.dazu(f(n)); vor(120); }
    expect(zeiten[0]).toBeLessThanOrEqual(SAMMEL_MAX_MS);
  });
  it('kommt nach dem Öffnen noch eine dazu, öffnet das Raster mit allen (die offenen bleiben stehen)', () => {
    const { uhr, vor } = testUhr();
    const auf: ReturnType<typeof ansichtenPlan>[] = [];
    const s = ansichtenSammler(p => auf.push(p), uhr);
    s.dazu(f('a')); vor(500); s.dazu(f('b')); vor(500);
    expect(auf.map(p => p.art)).toEqual(['seite', 'raster']);
    expect(auf[1].fenster.map(x => x.titel)).toEqual(['a', 'b']);
  });
  it('fertig() öffnet sofort, doppelte zählen nicht, ohne Neues kein zweites Öffnen', () => {
    const { uhr } = testUhr();
    const auf: ReturnType<typeof ansichtenPlan>[] = [];
    const s = ansichtenSammler(p => auf.push(p), uhr);
    expect(s.dazu(f('a'))).toBe(true);
    expect(s.dazu(f('a'))).toBe(false);
    s.fertig(); s.fertig();
    expect(auf).toHaveLength(1);
  });
  it('das Dock sammelt über `ansichtenSammler` und öffnet den Rest am Ende der Antwort', () => {
    const d = lies('components/os/manni/ManniDock.tsx');
    expect(d).toMatch(/const sammler = ansichtenSammler\(/);
    expect(d).toMatch(/sammler\.dazu\(f\)/);
    // 22.12. (A2): der Aufruf trägt bei einem Zusammenhang zusätzlich Rolle und Zahl der übrigen Bezüge.
    expect(d).toMatch(/oeffnen\(\{ titel: b\.titel, href: b\.href\b[^;]*\);\s*\}\s*sammler\.fertig\(\);/);
  });
});

describe('Staffel', () => {
  it('60–90 ms Abstand, „weniger Bewegung“ sofort', () => {
    expect(STAFFEL_MS).toBeGreaterThanOrEqual(60);
    expect(STAFFEL_MS).toBeLessThanOrEqual(90);
    expect([0, 1, 2, 3].map(i => staffelVerzug(i))).toEqual([0, STAFFEL_MS, 2 * STAFFEL_MS, 3 * STAFFEL_MS]);
    expect(staffelVerzug(3, true)).toBe(0);
  });
  it('nur neue Fenster gleiten herein — in ihrer eigenen Reihenfolge', () => {
    const n = neueFenster([f('a'), f('b')], [f('a'), f('b'), f('c'), f('d')]);
    expect(Array.from(n.entries())).toEqual([['/os/c', 0], ['/os/d', 1]]);
  });
  it('das Raster legt den Verzug je Fenster EINMAL fest, Platzhalter bis `load`, meldet die Bewegung', () => {
    const r = lies('components/os/manni/MissionRaster.tsx');
    expect(r).toContain('verzug.current.has(href)');
    expect(r).toMatch(/onLoad=\{\(\) => setGeladen\(true\)\}/);
    expect(r).toMatch(/\{!geladen && <div className="manni-skelett mission-fenster-platz"/);
    expect(r).toContain('bewegungMelden(');
    expect(r).toContain('useRuhig()');
  });
});

describe('Arbeitsschritte zugleich', () => {
  it('mehrere laufen → EINE Zeile mit Zähler', () => {
    expect(schritteLage([{ stand: 'fertig' }, { stand: 'laeuft' }, { stand: 'laeuft' }]).satz).toBe('2 Schritte laufen gleichzeitig · 1 fertig');
    expect(schritteLage([{ stand: 'fertig' }, { stand: 'laeuft' }]).satz).toBe('1 von 2 fertig');
    expect(schritteLage([{ stand: 'laeuft' }]).satz).toBe('');
  });
  it('das Gespräch zeigt sie live', () => {
    const g = lies('components/os/manni/DockGespraech.tsx');
    expect(g).toContain('<SchrittListe schritte={s.schritte} live />');
    expect(g).toContain('schritteLage(schritte)');
  });
});

describe('Dauer-Schleifen drosseln, solange etwas gleitet', () => {
  afterEach(() => bewegungZuruecksetzen());
  it('der Takt merkt die späteste Bewegung', () => {
    expect(bewegtGerade()).toBe(false);
    bewegungMelden(BUEHNE_DAUER_MS);
    expect(bewegtGerade()).toBe(true);
    expect(bewegtGerade(performance.now() + BUEHNE_DAUER_MS + 5)).toBe(false);
  });
  it('Erde und Licht lesen ihn; die Erde verkleinert sich in der Zeit nicht', () => {
    const e = lies('components/os/welt/erde-motor.ts');
    expect(e).toContain('const bewegt = bewegtGerade(jetzt);');
    expect(e).toContain('if (bewegt) { abstandSumme = 0; abstandZahl = 0; }');
    expect(e).toContain('bewegt ? soll * DROSSEL_FAKTOR : soll');
    const l = lies('components/os/manni/LichtManni.tsx');
    expect(l).toMatch(/if \(!bewegtGerade\(t\) \|\| \+\+gedrosselt % DROSSEL_FAKTOR === 0\) bild\(t, false\);/);
    // Gezeichnet wird weiter nur sichtbar (verborgener Tab / außer Sicht → keine Bilder).
    expect(l).toContain('if (document.hidden || !imBild) { vorher = 0; return; }');
  });
});

// ── CSS: Bewegung nur über transform/opacity in allen Vision-Stilen ─────────────────────────────────────────────────────────────────────

interface Regel { selektor: string; koerper: string; medien: string }
/** Grob, aber genug: Kommentare weg, Blöcke über Klammern; @media wird durchlaufen, @keyframes getrennt gesammelt. */
function zerlegen(css: string): { regeln: Regel[]; keyframes: Map<string, string> } {
  const c = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const regeln: Regel[] = [];
  const keyframes = new Map<string, string>();
  const lauf = (text: string, medien: string) => {
    let i = 0;
    while (i < text.length) {
      const auf = text.indexOf('{', i);
      if (auf < 0) break;
      const kopf = text.slice(i, auf).trim();
      let tiefe = 1, j = auf + 1;
      while (j < text.length && tiefe) { if (text[j] === '{') tiefe++; else if (text[j] === '}') tiefe--; j++; }
      const innen = text.slice(auf + 1, j - 1);
      if (kopf.startsWith('@keyframes')) keyframes.set(kopf.replace('@keyframes', '').trim(), innen);
      else if (kopf.startsWith('@')) lauf(innen, kopf);
      else regeln.push({ selektor: kopf, koerper: innen, medien });
      i = j;
    }
  };
  lauf(c, '');
  return { regeln, keyframes };
}
const LAYOUT = /(^|[\s,])(width|height|min-width|max-width|min-height|max-height|top|left|right|bottom|inset|margin(-\w+)?|padding(-\w+)?|flex(-basis|-grow)?|grid-template-\w+)(?=[\s,;]|$)/;
const VISION_SELEKTOR = /mission-|vision-|manni-|licht-anker/;

describe('CSS der Vision-Stile', () => {
  const { regeln, keyframes } = zerlegen(lies('app/globals.css'));
  const vision = regeln.filter(r => VISION_SELEKTOR.test(r.selektor));
  it('findet die Vision-Regeln (der Scan läuft wirklich)', () => {
    expect(vision.length).toBeGreaterThan(80);
    expect(keyframes.has('vision-fenster-ein')).toBe(true);
  });
  it('keine transition auf Layout-Eigenschaften', () => {
    const boese: string[] = [];
    for (const r of vision) {
      for (const m of r.koerper.matchAll(/transition\s*:\s*([^;]+)/g)) {
        for (const teil of m[1].split(',')) {
          const eig = teil.trim().split(/\s+/)[0];
          if (eig === 'all' || LAYOUT.test(` ${eig} `)) boese.push(`${r.selektor} → ${teil.trim()}`);
        }
      }
      const tp = r.koerper.match(/transition-property\s*:\s*([^;]+)/);
      if (tp && (LAYOUT.test(` ${tp[1]} `) || /\ball\b/.test(tp[1]))) boese.push(`${r.selektor} → ${tp[1]}`);
    }
    expect(boese).toEqual([]);
  });
  it('keine Animation, deren Keyframes Layout-Eigenschaften ändern', () => {
    const boese: string[] = [];
    for (const r of vision) {
      for (const m of r.koerper.matchAll(/animation(?:-name)?\s*:\s*([^;]+)/g)) {
        for (const teil of m[1].split(',')) {
          const name = teil.trim().split(/\s+/)[0];
          const k = keyframes.get(name);
          if (!k) continue;
          for (const d of k.matchAll(/([\w-]+)\s*:/g)) if (LAYOUT.test(` ${d[1]} `)) boese.push(`${r.selektor} → ${name}: ${d[1]}`);
        }
      }
    }
    expect(boese).toEqual([]);
  });
  it('`will-change` sparsam (höchstens zwei Vision-Regeln)', () => {
    expect(vision.filter(r => /will-change/.test(r.koerper)).length).toBeLessThanOrEqual(2);
  });
  it('eine gemeinsame Kurve und Dauer als Token', () => {
    const wurzel = regeln.find(r => r.selektor === ':root' && /--vision-kurve/.test(r.koerper));
    expect(wurzel?.koerper).toMatch(/--vision-kurve: cubic-bezier\(\.22,1,\.36,1\)/);
    expect(wurzel?.koerper).toMatch(/--vision-dauer: \.42s/);
    expect(BUEHNE_DAUER_MS).toBe(420);
  });
  it('„weniger Bewegung“: Raster, Fenster, Schritte und Seitenleisten ohne Animation', () => {
    const ruhig = regeln.filter(r => /prefers-reduced-motion: reduce/.test(r.medien));
    const text = ruhig.map(r => `${r.selektor}{${r.koerper}}`).join('\n');
    for (const k of ['.mission-raster', '.mission-fenster', ".mission-fenster[data-geht='an']", '.manni-schritt', '.mission-fenster-seite', ".mission-dock > *", '.manni-pegel']) {
      expect(text, k).toContain(k);
    }
  });
});
