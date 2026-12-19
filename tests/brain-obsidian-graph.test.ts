// ─── Brain-Netz ↔ Obsidian: kommt jede Notiz, jede Verlinkung, jedes Stichwort an? (19.12.2026, zwei Prüfrunden) ─────────────────────────
// Auftrag: „die Hirn-Visualisierung zweimal durchgehen und schauen, dass da auch alles funktioniert mit Obsidian“. Ein ERFUNDENER Mini-Vault im
// Temp-Ordner (nie der echte Vault, nie .data) — der Test hält fest, dass GET /api/brain/punkte wie Obsidians Graph-Ansicht
//   · jede Notiz bringt (Unterordner, Leerzeichen, Umlaute auch als NFD-Dateiname, leere Notizen, verwaiste Notizen),
//   · Wikilinks wie Obsidian auflöst: [[X|Anzeige]], [[X#Überschrift]], ![[Einbettung]], [[X\|Anzeige]] in Tabellen, gleicher Name in zwei Ordnern
//     (nächster Ordner gewinnt), relative Pfade, Markdown-Links auf .md — und Links in Code und Kommentaren NICHT zählt,
//   · Links auf nicht vorhandene Notizen still als „keine Kante“ behandelt (kein Geisterknoten, der Namen verriete),
//   · Stichworte aus dem Kopf UND aus dem Text (#tag, #a/b) mitgibt — und eine Notiz mit #gesundheit im Text nie ein Punkt wird (Art. 9),
//   · die Kantenzahl stimmt,
//   · gedeckelte Verknüpfungen nicht still kürzt (`linksGekuerzt`).
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { kugelPunkteFuer, nachbarn, tagsSaeubern, NOTIZ_LINKS_MAX, LINKS_MAX, type BrainPunkt, type RohPunkt } from '@/lib/brain/kugel';
import { netzGraph, netzSicht, netzStart, netzFertig, NETZ_RUHE } from '@/lib/brain/netz';
import { readFileSync } from 'node:fs';
import { notizZiele } from '@/lib/brain/kugel-server';
import { textTags, mdVerweise, wikiVerweise } from '@/lib/brain/obsidian-text';

// Ordner und Umgebung VOR allen Imports (kugel-server zieht local-db und den Vault-Ort beim Laden).
const { ordner, vault } = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brain-obsidian-'));
  const v = p.join(o, 'vault', 'Make.Claude');
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: p.join(o, 'daten'), MAKE_OS_KEY: 'pruef-schluessel-brain-obsidian', MAKE_VAULT_DIR: v, MAKE_OS_DOKU_WURZEL: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return { ordner: o, vault: v };
});

vi.mock('@/lib/kalender/manni-sicht-server', () => ({ termineFuerManni: async () => ({ stand: null, quelle: 'icloud', einstellungen: {}, termine: [] }) }));

type Antwort = { ok: boolean; punkte?: BrainPunkt[]; gekuerzt?: number; linksGekuerzt?: number };
let route: { GET: (r: Request) => Promise<Response> };
let d: Antwort;
let text = '';
const notizen = () => (d.punkte ?? []).filter(p => p.art === 'notiz');
const nachTitel = (t: string) => notizen().find(p => p.titel === t);
const titelVon = (id: string) => (d.punkte ?? []).find(p => p.id === id)?.titel;
const ziele = (t: string) => new Set((nachTitel(t)?.links ?? []).map(titelVon));

beforeAll(async () => {
  mkdirSync(process.env.MAKE_OS_DATEN_DIR!, { recursive: true });
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, name: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'test-haus' });
  await db.saveJson('konten', { konten: [k('k1', 'kevin', 'inhaber', 'Kevin'), k('k2', 'malin', 'mitglied', 'Malin')], einladungen: [] });
  const notiz = (rel: string, inhalt: string) => { const p = path.join(vault, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, inhalt); };
  notiz('60. Wissen/Berlin.md', [
    '---', 'aliases: [Hauptstadt]', 'tags: [ort]', '---', '# Berlin',
    'Siehe [[Savignyplatz|den Platz]], [[Kudamm#Geschichte]], ![[Potsdamer Platz]], [[Gibt es nicht]], [[Index]] und [[Grünewald]]. #stadt/berlin',
    'Ein Link im Code zählt nicht: `[[Codelink]]` und `#keintag1`.',
    '```', '[[Codeblock]] #keintag2', '```',
    '%% [[Kommentar]] #keintag3 %%',
    '| Ort | Park |', '| --- | --- |', '| Mitte | [[Tiergarten\\|Park]] |',
    'Eine Adresse https://example.invalid/seite#anker ist kein Stichwort, #123 auch nicht.',
  ].join('\n'));
  notiz('60. Wissen/Orte/Savignyplatz.md', '# Savignyplatz\n');
  // Zwei leere Notizen (in Obsidian per Klick auf einen Link angelegt) — beide sind Knoten, keine „Dubletten“.
  notiz('60. Wissen/Orte/Kudamm.md', '');
  notiz('60. Wissen/Orte/Tiergarten.md', '');
  notiz('60. Wissen/Potsdamer Platz.md', '# Potsdamer Platz\n[Zum Platz](Orte/Savignyplatz.md), [mit Leerzeichen](<Orte/Kudamm.md>), [kodiert](Orte/Tiergarten%20Nord.md) und [extern](https://example.invalid/x.md).\n');
  // Umlaut im Dateinamen als NFD (so legt manches Werkzeug Dateien an) — der Link im Text ist NFC.
  notiz('60. Wissen/Gru\u0308newald.md', '# Grünewald\nWald.\n');
  // Gleicher Name in zwei Ordnern: der Link nimmt den im eigenen Ordner (wie Obsidian).
  notiz('20. Business/Projekt A/Index.md', '# Index Projekt A\nÜbersicht des Projekts.\n');
  notiz('60. Wissen/Index.md', '# Index Wissen\nÜbersicht des Wissens.\n');
  notiz('20. Business/Projekt A/Plan.md', '# Plan\nZurück zum [[Index]] und nach oben: [[../Uebersicht]].\n');
  notiz('20. Business/Uebersicht.md', '# Uebersicht\n');
  notiz('60. Wissen/Waise.md', '# Waise\nAllein.\n');
  // Gesundheitsbezug NUR als Stichwort im Text — nie ein Punkt (Art. 9).
  notiz('60. Wissen/Laufplan.md', '# Laufplan\nDreimal die Woche. #gesundheit\n');
  route = (await import('@/app/api/brain/punkte/route')) as unknown as typeof route;
  const r = await route.GET(new Request('http://test/api/brain/punkte', { headers: { 'x-make-user': 'kevin' } }));
  text = await r.clone().text();
  d = (await r.json()) as Antwort;
});
afterAll(() => { rmSync(ordner, { recursive: true, force: true }); vi.restoreAllMocks(); });

describe('Runde 1 — Datenweg Obsidian → Netz', () => {
  it('jede Notiz kommt an: Unterordner, Leerzeichen, NFD-Umlaut, leere und verwaiste Notizen', () => {
    expect(d.ok).toBe(true);
    const t = new Set(notizen().map(p => p.titel));
    for (const x of ['Berlin', 'Savignyplatz', 'Kudamm', 'Tiergarten', 'Potsdamer Platz', 'Grünewald', 'Index Projekt A', 'Index Wissen', 'Plan', 'Uebersicht', 'Waise']) expect(t, x).toContain(x);
    expect(nachTitel('Waise')!.links).toEqual([]);
  });
  it('Wikilinks wie Obsidian: Anzeige, Überschrift, Einbettung, Tabelle, NFD, gleicher Name → eigener Ordner; Code/Kommentar/Unbekanntes keine Kante', () => {
    expect(ziele('Berlin')).toEqual(new Set(['Savignyplatz', 'Kudamm', 'Potsdamer Platz', 'Index Wissen', 'Grünewald', 'Tiergarten']));
    expect(ziele('Plan')).toEqual(new Set(['Index Projekt A', 'Uebersicht']));
    expect(text).not.toContain('Codelink'); expect(text).not.toContain('Codeblock'); expect(text).not.toContain('Kommentar'); expect(text).not.toContain('Gibt es nicht');
  });
  it('Markdown-Links auf .md-Notizen zählen (relativ zur Notiz, <…> und %20), Adressen im Netz nicht', () => {
    expect(ziele('Potsdamer Platz')).toEqual(new Set(['Savignyplatz', 'Kudamm']));
  });
  it('Stichworte aus Kopf UND Text, nie aus Code, Kommentar, Adresse oder reinen Zahlen', () => {
    expect(new Set(nachTitel('Berlin')!.tags)).toEqual(new Set(['ort', 'stadt/berlin']));
  });
  it('eine Notiz mit #gesundheit im Text wird nie ein Punkt (Art. 9)', () => {
    expect(nachTitel('Laufplan')).toBeUndefined();
    expect(text).not.toContain('Laufplan');
  });
  it('die Kantenzahl stimmt (ungerichtet, entdoppelt) — Netz und Zählung oben sind gleich', () => {
    const g = netzGraph(d.punkte!);
    expect(g.kanten).toHaveLength(10);
    let n = 0; for (const l of nachbarn(d.punkte!).values()) n += l.length;
    expect(n / 2).toBe(10);
    expect(d.linksGekuerzt).toBe(0);
  });
});

describe('Runde 1 — reine Bausteine', () => {
  it('wikiVerweise/mdVerweise/textTags', () => {
    expect(wikiVerweise('[[A|x]] [[B#h]] ![[C]] [[D\\|y]] [[#nur Überschrift]] `[[E]]`')).toEqual(['A', 'B', 'C', 'D']);
    expect(mdVerweise('[a](x/A%20B.md#h) [b](<C D.md>) [c](https://e.invalid/a.md) [d](bild.png) [e](mailto:x@e.invalid)')).toEqual(['x/A B.md', 'C D.md']);
    expect(textTags('#a #b/c x#d #1 `#e` #ä-ö_1')).toEqual(['a', 'b/c', 'ä-ö_1']);
  });
  it('notizZiele: eigener Ordner vor fremdem, sonst kürzester Pfad; relative Pfade; NFC = NFD', () => {
    const n = (rel: string) => ({ id: `make/M/${rel}`, wurzel: 'make', titel: path.basename(rel, '.md') });
    const z = notizZiele([n('b/tief/X.md'), n('a/X.md'), n('c/X.md'), n('c/d/Y.md'), n('c/Q.md'), n('e/Q.md'), n('Gru\u0308n.md')]);
    expect(z('X', 'make/M/c/Q.md')).toBe('make/M/c/X.md');   // eigener Ordner gewinnt
    expect(z('X', 'make/M/c/d/Y.md')).toBe('make/M/c/X.md'); // sonst der nächste Ordner darüber
    expect(z('X', 'make/M/e/Q.md')).toBe('make/M/a/X.md');   // sonst der kürzeste Pfad (bei Gleichstand der zuerst gelesene)
    expect(z('X')).toBe('make/M/a/X.md');
    expect(z('Gibt es nicht', 'make/M/c/Q.md')).toBeNull();
    expect(z('../../../X', 'make/M/c/d/Y.md')).toBeNull();
    expect(z('../X', 'make/M/c/d/Y.md')).toBe('make/M/c/X.md');
    expect(z('./Y', 'make/M/c/d/Y.md')).toBe('make/M/c/d/Y.md');
    expect(z('./Y', 'make/M/unbekannt.md')).toBeNull();
    expect(z('Grün')).toBe('make/M/Gru\u0308n.md');
    expect(z('tief/X')).toBe('make/M/b/tief/X.md');           // Pfad-Ende wie Obsidian
  });
  it('Stichworte aus Kopf und Text sind EIN Stichwort ohne Groß/Klein und NFC/NFD', () => {
    expect(tagsSaeubern(['Ort', 'ort', '#ORT', 'Gru\u0308n', 'grün'])).toEqual(['Ort', 'Grün']);
  });
  it('Leistung: fertig rechnen hält sein Zeitbudget — 11.000 Knoten frieren die Seite nicht ein; die Oberfläche nutzt nur das Budget', () => {
    const n = 11_000;
    const p = Array.from({ length: n }, (_, i) => ({ id: `notiz:n${i}`, art: 'notiz' as const, bereich: 'wissen' as const, titel: `n${i}`, datum: null, links: [`notiz:n${(i * 7 + 1) % n}`, `notiz:n${(i * 13 + 5) % n}`], gruppe: ['Wissen', 'Lage', 'Business'][i % 3] }));
    const g = netzGraph(p), l = netzStart(g);
    const t0 = performance.now();
    const schritte = netzFertig(g, l, 400, 30);
    expect(performance.now() - t0).toBeLessThan(600); // ohne Budget: Sekunden
    expect(schritte).toBeLessThan(400); expect(l.alpha).toBeGreaterThan(NETZ_RUHE);
    const quelle = readFileSync(path.join(process.cwd(), 'components/os/kugel/BrainNetz.tsx'), 'utf8');
    for (const m of quelle.matchAll(/netzFertig\(([^)]*)\)/g)) expect(m[1].split(',').length, m[0]).toBe(4);
    expect(quelle).not.toMatch(/for \(let i = 0; i < 40; i\+\+\) netzSchritt/);
  });
  it('gedeckelte Verknüpfungen werden gezählt (`linksGekuerzt`), nie still gekürzt', () => {
    const viele = Array.from({ length: NOTIZ_LINKS_MAX + 5 }, (_, i) => `notiz:z${i}`);
    const roh: RohPunkt[] = [
      { art: 'notiz', kennung: 'karte', titel: 'Karte', links: viele },
      ...viele.map(id => ({ art: 'notiz' as const, kennung: id.slice(6), titel: id })),
      { art: 'kontakt', kennung: 'k', titel: 'K', links: Array.from({ length: LINKS_MAX + 3 }, (_, i) => `notiz:z${i}`) },
    ];
    const k = kugelPunkteFuer(roh, { person: 'kevin', privat: true });
    expect(k.linksGekuerzt).toBe(5 + 3);
    // Steht die Gegenrichtung beim anderen Punkt, fehlt die Verbindung im Netz nicht — sie zählt nicht als gekürzt.
    const mitRueck = roh.map(r => (r.kennung === 'z200' ? { ...r, links: ['notiz:karte'] } : r));
    expect(kugelPunkteFuer(mitRueck, { person: 'kevin', privat: true }).linksGekuerzt).toBe(4 + 3);
  });
  it('Gruppe „Stichworte“ ausblenden blendet die Tag-Knoten wirklich aus', () => {
    const p: BrainPunkt[] = [{ id: 'notiz:a', art: 'notiz', bereich: 'wissen', titel: 'A', datum: null, links: [], gruppe: 'Wissen', tags: ['x'] }];
    expect(netzSicht(p, { tags: true, aus: new Set() }).knoten.map(k => k.id)).toEqual(['notiz:a', 'tag:x']);
    expect(netzSicht(p, { tags: true, aus: new Set(['tag']) }).knoten.map(k => k.id)).toEqual(['notiz:a']);
    expect(netzSicht(p, { tags: true, aus: new Set(['notiz:Wissen']) }).knoten).toEqual([]);
  });
});

describe('Runde 2 — was Runde 1 übersehen hatte', () => {
  const n = (rel: string) => ({ id: `make/M/${rel}`, wurzel: 'make', titel: path.basename(rel).replace(/\.md$/, '') });
  it('ein reiner Name nimmt die Notiz im eigenen Ordner — nicht die gleichnamige ganz oben oder in der Doku-Wurzel', () => {
    expect(notizZiele([n('X.md'), n('a/X.md'), n('a/Q.md')])('X', 'make/M/a/Q.md')).toBe('make/M/a/X.md');
    expect(notizZiele([n('X.md'), n('a/X.md'), n('b/Q.md')])('X', 'make/M/b/Q.md')).toBe('make/M/X.md'); // Ordner darüber = oben
    const doku = notizZiele([n('w/X.md'), n('w/Q.md'), { id: 'makeos/X.md', wurzel: 'makeos', titel: 'X' }]);
    expect(doku('X', 'make/M/w/Q.md')).toBe('make/M/w/X.md');
    expect(doku('X')).toBe('make/M/w/X.md'); // ohne Quelle: Brain vor Doku (zuerst gelesen), nicht die flachere Doku-Notiz
  });
  it('„X.MD“ (Großschreibung der Endung) ist über [[X]] erreichbar', () => {
    expect(notizZiele([{ id: 'make/M/a/Y.MD', wurzel: 'make', titel: 'Y.MD' }])('Y')).toBe('make/M/a/Y.MD');
  });
  it('Sprungmarken in Markdown-Links sind keine Stichworte; Code-Blöcke in Listen (eingerückt) verlinken nicht', () => {
    expect(textTags('[Zum Abschnitt](#ziele) und #echt (#auch)')).toEqual(['echt', 'auch']);
    expect(wikiVerweise('- Punkt\n    ```\n    [[ImCode]]\n    ```\n[[Echt]]')).toEqual(['Echt']);
  });
});
