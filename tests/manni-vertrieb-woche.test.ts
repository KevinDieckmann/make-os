import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { readFileSync as lies } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { istVertriebsBericht, juengsteWoche, VERTRIEB_MAX_ZEICHEN, wocheAusDatei, wochenAlt } from '@/lib/manni/vertrieb-woche';
import { vertriebsBerichtLesen } from '@/lib/manni/vertrieb-woche-server';


/** Vertriebs-Wochenbericht des Akquise-Systems → Kontext des digitalen CEO. Nur Temp-Ordner, nie ein echter Vault. */

const bericht = (woche: string, extra = '') =>
  `---\ntype: app-spiegel\nquelle: ai-akquise\nart: "vertrieb-woche"\nwoche: "${woche}"\n---\n\n# Vertrieb\n\n| Neue SQL | 2 | – | … |\n${extra}`;

describe('Vertriebs-Wochenbericht (rein)', () => {
  it('erkennt nur echte Berichte des Akquise-Systems der passenden Woche', () => {
    expect(wocheAusDatei('KW 50 2026.md')).toBe('2026-W50');
    expect(wocheAusDatei('KW 5 2026.md')).toBeNull();
    expect(wocheAusDatei('Notiz.md')).toBeNull();
    expect(istVertriebsBericht(bericht('2026-W50'), '2026-W50')).toBe(true);
    expect(istVertriebsBericht(bericht('2026-W49'), '2026-W50')).toBe(false);
    expect(istVertriebsBericht(bericht('2026-W50').replace('ai-akquise', 'make-os'), '2026-W50')).toBe(false);
    expect(istVertriebsBericht('# von Hand\n| Neue SQL | 99 |', '2026-W50')).toBe(false);
    expect(istVertriebsBericht(bericht('2026-W50', 'x'.repeat(VERTRIEB_MAX_ZEICHEN)), '2026-W50')).toBe(false);
  });

  it('nimmt die jüngste Woche und zählt das Alter über den Jahreswechsel richtig', () => {
    const j = juengsteWoche([{ pfad: '/a/KW 49 2026.md', name: 'KW 49 2026.md' }, { pfad: '/b/KW 50 2026.md', name: 'KW 50 2026.md' }, { pfad: '/a/x.md', name: 'x.md' }]);
    expect(j).toEqual({ woche: '2026-W50', pfade: ['/b/KW 50 2026.md'] });
    expect(juengsteWoche([])).toBeNull();
    expect(wochenAlt('2026-W50', '2026-W50')).toBe(0);
    expect(wochenAlt('2026-W50', '2026-W51')).toBe(1);
    expect(wochenAlt('2026-W53', '2027-W01')).toBe(1);
    expect(wochenAlt('2025-W52', '2026-W01')).toBe(1);
    expect(wochenAlt('2026-W51', '2026-W50')).toBe(0);
  });
});

describe('Vertriebs-Wochenbericht (Temp-Vault)', () => {
  let tmp: string;
  beforeAll(async () => { tmp = await mkdtemp(path.join(os.tmpdir(), 'manni-vertrieb-')); });
  afterAll(async () => { await rm(tmp, { recursive: true, force: true }); });

  it('ohne Ordner null; liest den jüngsten Bericht; Handschrift und Symlinks zählen nicht', async () => {
    const v = path.join(tmp, 'vault');
    await mkdir(v, { recursive: true });
    expect(await vertriebsBerichtLesen('2026-12-13', v)).toBeNull();

    const ordner = path.join(v, '_App', 'AI Akquise', 'demo-gmbh-1234', 'Vertrieb');
    await mkdir(ordner, { recursive: true });
    await writeFile(path.join(ordner, 'KW 49 2026.md'), bericht('2026-W49'));
    await writeFile(path.join(ordner, 'KW 50 2026.md'), bericht('2026-W50'));
    const r = await vertriebsBerichtLesen('2026-12-15', v);
    expect(r?.woche).toBe('2026-W50');
    expect(r?.wochenAlt).toBe(1);
    expect(r?.texte).toHaveLength(1);

    // Eine von Hand geschriebene Datei an derselben Stelle ist kein Bericht → nichts.
    await writeFile(path.join(ordner, 'KW 51 2026.md'), '# von Hand: 99 SQL');
    expect(await vertriebsBerichtLesen('2026-12-15', v)).toBeNull();
    await rm(path.join(ordner, 'KW 51 2026.md'));

    // Ein Mandanten-Ordner als Symlink nach draußen wird nicht verfolgt.
    const draussen = path.join(tmp, 'draussen', 'Vertrieb');
    await mkdir(draussen, { recursive: true });
    await writeFile(path.join(draussen, 'KW 52 2026.md'), bericht('2026-W52'));
    await symlink(path.join(tmp, 'draussen'), path.join(v, '_App', 'AI Akquise', 'link'));
    expect((await vertriebsBerichtLesen('2026-12-15', v))?.woche).toBe('2026-W50');
  });

  it('der CEO-Kontext nimmt den Bericht nur fürs CEO-Office, gekapselt, und meldet eine Lücke statt zu schätzen', () => {
    const src = lies(path.join(process.cwd(), 'lib/agenten/kontext.ts'), 'utf8');
    const block = src.slice(src.indexOf("head.id === 'strategie' && head.bereich === 'business'"));
    expect(block).toContain("kapseln('akquise-bericht'");
    expect(block).toContain('fremd = true');
    expect(block).toContain('Lücke');
    const auftrag = lies(path.join(process.cwd(), 'lib/manni/ceo-laeufe.ts'), 'utf8');
    expect(auftrag).toContain('_App › AI Akquise › Vertrieb');
    expect(auftrag).not.toContain('Lage › Vertrieb');
  });
});
