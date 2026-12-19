// ─── Brain-Netz ↔ Obsidian: kommt jede Notiz, jede Verlinkung, jedes Stichwort an? (19.12.2026, zwei Prüfrunden) ─────────────────────────
// Auftrag: „die Hirn-Visualisierung zweimal durchgehen und schauen, dass da auch alles funktioniert mit Obsidian“. Ein ERFUNDENER Mini-Vault im
// Temp-Ordner (nie der echte Vault, nie .data) — der Test hält fest, dass GET /api/brain/punkte wie Obsidians Graph-Ansicht
//   · jede Notiz bringt (Unterordner, Leerzeichen, Umlaute auch als NFD-Dateiname, leere Notizen, verwaiste Notizen),
//   · Wikilinks wie Obsidian auflöst: [[X|Anzeige]], [[X#Überschrift]], ![[Einbettung]], [[X\|Anzeige]] in Tabellen, gleicher Name in zwei Ordnern
//     (nächster Ordner gewinnt), relative Pfade, Markdown-Links auf .md — und Links in Code und Kommentaren NICHT zählt,
//   · Links auf nicht vorhandene Notizen als Geisterknoten zeigt (19.12., Runde 3) — Links auf Notizen, die es gibt, die der Betrachter aber nicht sieht,
//     NIE (kein Name wird so sichtbar); Aliasse (`aliases:`) auflöst; große Notizen (> 400 KB) als Knoten ohne ausgewertete Links bringt,
//   · Stichworte aus dem Kopf UND aus dem Text (#tag, #a/b) mitgibt — und eine Notiz mit #gesundheit im Text nie ein Punkt wird (Art. 9),
//   · die Kantenzahl stimmt,
//   · gedeckelte Verknüpfungen nicht still kürzt (`linksGekuerzt`).
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { kugelPunkteFuer, nachbarn, tagsSaeubern, tagsMitRest, NOTIZ_LINKS_MAX, LINKS_MAX, GEISTER_DECKEL, TAGS_MAX, type BrainPunkt, type GeistPunkt, type RohPunkt } from '@/lib/brain/kugel';
import { netzGraph, netzSicht, netzStart, netzFertig, NETZ_RUHE } from '@/lib/brain/netz';
import { leseKopf, aliasseAus, notiz as notizLesen, KOPF_TAGS_MAX } from '@/lib/manni/vault';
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

type Antwort = { ok: boolean; punkte?: BrainPunkt[]; gekuerzt?: number; linksGekuerzt?: number; geister?: GeistPunkt[]; geisterGekuerzt?: number; tagsGekuerzt?: number; grossUngelesen?: number };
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
  // ── Runde 3 (19.12.): Aliasse, Geister, große Notizen, viele Stichworte ──
  // Alias mit Umlaut als NFD im Kopf (mehrzeilige Liste), einzelner Wert unter dem älteren `alias:`, ein Alias, der wie eine andere Notiz heißt.
  notiz('70. Netzwerk/Park.md', '---\naliases:\n  - "Gru\u0308ne Lunge"\n---\n# Park\n');
  notiz('70. Netzwerk/Spree.md', '---\nalias: Spree-Athen\n---\n# Spree\n');
  notiz('70. Netzwerk/Kiez.md', '---\naliases: [Waise]\n---\n# Kiez\n');
  notiz('70. Netzwerk/Geheim.md', '---\nscope: privat\nowner: malin\n---\n# Geheim\n');
  notiz('70. Netzwerk/Verweise.md', [
    '# Verweise',
    'Alias mit Überschrift und Anzeige: [[Hauptstadt#Mitte|die Hauptstadt]] · NFD-Alias: [[Grüne Lunge]] · einzelner Wert: [[Spree-Athen]]',
    'Name vor Alias: [[Waise]] · groß: [[Riesig]] · Alias einer großen Notiz: [[Wälzer]]',
    'Ins Leere: [[Gibt es nicht]], [[gibt ES nicht]], ![[bild.png]], [[Arzttermin Neu]], [[Malin/Tagebuch]], [[Laufplan]], [[Geheim]], [[Grosswerte]] und [neu](Neu/Plan%20B.md).',
  ].join('\n'));
  // Eine private Notiz des Inhabers mit Link ins Leere — der Geist darf im Modus Business nicht erscheinen (er erbt die Sicht seiner Notiz).
  notiz('60. Wissen/Privatnotiz.md', '---\nscope: privat\nowner: kevin\n---\n# Privatnotiz\n[[Nur Privat Geist]]\n');
  // Große Notizen (> 400 KB): eine gewöhnliche (Kopf mit Stichwort und Alias, Links im Text werden nicht ausgewertet), eine mit #gesundheit erst ganz am Ende
  // (Art. 9 — nie ein Punkt), eine private der anderen Person, eine mit Kopf, der nicht schließt (Sicht unbekannt → gezählt, nie gezeigt).
  notiz('60. Wissen/Riesig.md', `---\ntags: [gross]\naliases: [Wälzer]\n---\n# Riesig\n${'Text [[Berlin]] #imtext\n'.repeat(20_000)}`);
  notiz('60. Wissen/Grosswerte.md', `# Grosswerte\n${'x\n'.repeat(250_000)}Am Ende #gesundheit\n`);
  notiz('60. Wissen/Gross Privat.md', `---\nscope: privat\nowner: malin\n---\n# Gross Privat\n${'y\n'.repeat(250_000)}`);
  notiz('60. Wissen/Offen.md', `---\ntags: [x]\n${'feld: wert\n'.repeat(60_000)}`);
  // Viele Stichworte: 40 im Kopf — 32 kommen mit, 8 werden gezählt.
  notiz('60. Wissen/Stichwortreich.md', `---\ntags: [${Array.from({ length: 40 }, (_, i) => `t${i}`).join(', ')}]\n---\n# Stichwortreich\n`);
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
    expect(text).not.toContain('Codelink'); expect(text).not.toContain('Codeblock'); expect(text).not.toContain('Kommentar');
    // „Gibt es nicht“ ist seit 19.12. ein Geisterknoten — keine Kante, aber sichtbar wie in Obsidian.
    expect(d.geister!.find(g => g.titel === 'Gibt es nicht')!.von).toContain(nachTitel('Berlin')!.id);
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
    // 10 aus Runde 1/2 + Verweise → Berlin, Park, Spree, Waise, Riesig (Runde 3, Aliasse).
    const g = netzGraph(d.punkte!);
    expect(g.kanten).toHaveLength(15);
    let n = 0; for (const l of nachbarn(d.punkte!).values()) n += l.length;
    expect(n / 2).toBe(15);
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

describe('Runde 3 — Geisterknoten, Aliasse, große Notizen, Stichworte (19.12.)', () => {
  it('Aliasse: [[Alias#Überschrift|Anzeige]], NFD-Alias im Kopf, einzelner Wert unter `alias:`, Alias einer großen Notiz — und ein gleichnamiger Dateiname gewinnt', () => {
    // Hauptstadt → Berlin, Spree-Athen → Spree (einzelner Wert, `alias:`), Grüne Lunge (NFD im Kopf, NFC im Link) → Park, Waise → die NOTIZ „Waise“, nicht Kiez
    // (Alias), Riesig und Wälzer (Alias) → die große Notiz Riesig.
    expect(ziele('Verweise')).toEqual(new Set(['Berlin', 'Park', 'Spree', 'Waise', 'Riesig']));
    expect(nachTitel('Kiez')!.links).toEqual([]);
  });
  it('notizZiele: Alias nur, wenn kein Dateiname passt; gleicher Alias an zwei Notizen → die nähere; Alias mit Pfad-Zeichen; NFD', () => {
    const n = (rel: string, aliase: string[] = []) => ({ id: `make/M/${rel}`, wurzel: 'make', titel: path.basename(rel, '.md'), aliase });
    const z = notizZiele([n('a/X.md'), n('b/Y.md', ['X', 'Zwei']), n('c/P.md', ['Zwei']), n('c/Q.md'), n('d/R.md', ['Ordner/Ding']), n('e/U.md', ['Über'])]);
    expect(z('X', 'make/M/b/Y.md')).toBe('make/M/a/X.md');            // Dateiname vor Alias — auch aus dem Ordner der Alias-Notiz
    expect(z('Zwei', 'make/M/c/Q.md')).toBe('make/M/c/P.md');         // gleicher Alias: der im eigenen Ordner
    expect(z('Zwei', 'make/M/b/Y.md')).toBe('make/M/b/Y.md');
    expect(z('Ordner/Ding')).toBe('make/M/d/R.md');
    expect(z('Über')).toBe('make/M/e/U.md');                           // NFD im Alias, NFC im Link
    expect(z('über')).toBe('make/M/e/U.md');
  });
  it('Kopf: `aliases` als Liste, mehrzeilig, einzeln, `alias:`; Kommas in Anführungszeichen trennen nicht', () => {
    expect(aliasseAus(leseKopf('---\naliases: ["Berlin, Mitte", X, x]\n---\n').kopf.felder)).toEqual(['Berlin, Mitte', 'X']);
    expect(aliasseAus(leseKopf('---\naliases: Eins, nicht geteilt\n---\n').kopf.felder)).toEqual(['Eins, nicht geteilt']);
    expect(aliasseAus(leseKopf('---\naliases:\n  - A\n  - "B"\nalias: C\n---\n').kopf.felder)).toEqual(['A', 'B', 'C']);
    expect(aliasseAus(leseKopf('# ohne Kopf').kopf.felder)).toEqual([]);
  });
  it('Geisterknoten: Link ins Leere einmal (ohne Groß/Klein), von jeder verlinkenden Notiz — nie für Anhänge, Gesundheit, verborgene Notizen, fremde Ordner', () => {
    const g = d.geister!;
    const geist = (t: string) => g.find(x => x.titel.toLowerCase() === t.toLowerCase());
    expect(geist('Gibt es nicht')!.von.map(titelVon).sort()).toEqual(['Berlin', 'Verweise']);
    expect(g.filter(x => x.titel.toLowerCase() === 'gibt es nicht')).toHaveLength(1);
    expect(geist('Neu/Plan B')).toBeTruthy();                           // Markdown-Link ins Leere
    expect(geist('Orte/Tiergarten Nord')).toBeTruthy();
    for (const t of ['bild.png', 'Arzttermin Neu', 'Malin/Tagebuch', 'Laufplan', 'Geheim', 'Grosswerte', 'Hauptstadt', 'Waise', 'Wälzer']) expect(geist(t), t).toBeUndefined();
    expect(text).not.toMatch(/Geheim|Malin\/Tagebuch|Arzttermin|Grosswerte|bild\.png/);
    for (const x of g) { expect(x.id).toMatch(/^geist:/); expect(Object.keys(x).sort()).toEqual(['id', 'titel', 'von']); }
    expect(d.geisterGekuerzt).toBe(0);
  });
  it('ein Geist erbt die Sicht seiner Notiz: aus einer privaten Notiz nie im Modus Business und nie für die andere Person', async () => {
    expect(d.geister!.some(x => x.titel === 'Nur Privat Geist')).toBe(true);
    const biz = await route.GET(new Request('http://test/api/brain/punkte?space=business', { headers: { 'x-make-user': 'kevin' } })).then(r => r.json() as Promise<Antwort>);
    expect(biz.geister!.some(x => x.titel === 'Nur Privat Geist')).toBe(false);
    expect(biz.geister!.some(x => x.titel === 'Gibt es nicht')).toBe(true);
    const malin = await route.GET(new Request('http://test/api/brain/punkte', { headers: { 'x-make-user': 'malin' } })).then(r => r.text());
    expect(malin).not.toContain('Nur Privat Geist');
  });
  it('Geister im Netz: blasser Knoten je Geist mit Kanten zu seinen Notizen; der Knopf „Fehlende Notizen“ blendet sie aus', () => {
    const g = netzGraph(d.punkte!, { geister: d.geister });
    const i = g.index.get(d.geister!.find(x => x.titel === 'Gibt es nicht')!.id)!;
    expect(g.knoten[i]).toMatchObject({ art: 'geist', gruppe: 'geist' });
    expect(g.nachbarn[i].map(j => g.knoten[j].titel).sort()).toEqual(['Berlin', 'Verweise']);
    expect(netzSicht(d.punkte!, { tags: false, aus: new Set(['geist']), geister: d.geister }).knoten.some(k => k.art === 'geist')).toBe(false);
    // Sind die verlinkenden Gruppen aus, fällt ein Geist ohne sichtbare Quelle mit weg.
    const ohne = netzSicht(d.punkte!, { tags: false, aus: new Set(['notiz:Wissen', 'notiz:Netzwerk']), geister: d.geister });
    expect(ohne.knoten.some(k => k.art === 'geist')).toBe(false);
  });
  it('große Notizen: Knoten mit Kopf (Stichworte, Alias), ohne ausgewertete Links; #gesundheit am Ende hält sie fern; unsicherer Kopf wird gezählt; private bleiben privat', async () => {
    const r = nachTitel('Riesig')!;
    expect(r).toMatchObject({ gross: true, links: [] });
    expect(new Set(r.tags)).toEqual(new Set(['gross', 'imtext']));
    expect(nachTitel('Grosswerte')).toBeUndefined();
    expect(nachTitel('Gross Privat')).toBeUndefined();
    expect(nachTitel('Offen')).toBeUndefined();
    expect(d.grossUngelesen).toBe(1);
    // Öffnen zeigt nie ins Leere: die Notiz-Ansicht liest einen begrenzten Ausschnitt mit Hinweis — nie die ganze Datei.
    const offen = await notizLesen(r.id.slice('notiz:'.length), 2000, { person: 'kevin' });
    expect(offen.ok).toBe(true);
    expect(offen.text ?? '').toMatch(/große Notiz \(\d+ KB\) — hier nur der Anfang/); expect((offen.text ?? '').length).toBeLessThan(2200);
    expect((await notizLesen(r.id.slice('notiz:'.length), 2000, { person: 'malin' })).ok).toBe(true); // intern: auch die andere Person
    expect((await notizLesen('Gross Privat', 2000, { person: 'kevin' })).ok).toBe(false);          // privat der anderen: nie
    const malin = await route.GET(new Request('http://test/api/brain/punkte', { headers: { 'x-make-user': 'malin' } })).then(r => r.json() as Promise<Antwort>);
    expect(malin.punkte!.find(p => p.titel === 'Gross Privat')).toMatchObject({ gross: true });
  });
  it('Stichworte werden nie still gekürzt: über TAGS_MAX gezählt (an der Notiz und in der Antwort), auch im Kopf über KOPF_TAGS_MAX', () => {
    const p = nachTitel('Stichwortreich')!;
    expect(p.tags).toHaveLength(TAGS_MAX); expect(p.tagsMehr).toBe(40 - TAGS_MAX);
    expect(d.tagsGekuerzt).toBe(40 - TAGS_MAX);
    expect(tagsMitRest(['a', 'x'.repeat(80), 'A', 'b'])).toEqual({ tags: ['a', 'b'], mehr: 1 });
    const k = leseKopf(`---\ntags: [${Array.from({ length: KOPF_TAGS_MAX + 5 }, (_, i) => `k${i}`).join(', ')}]\n---\n`).kopf;
    expect(k.tags).toHaveLength(KOPF_TAGS_MAX); expect(k.tagsMehr).toBe(5);
    const roh = kugelPunkteFuer([{ art: 'notiz', kennung: 'n', titel: 'N', tags: ['a'], tagsMehr: 5 }], { person: 'kevin', privat: true });
    expect(roh.punkte[0].tagsMehr).toBe(5); expect(roh.tagsGekuerzt).toBe(5);
  });
  it('Deckel der Geister: je Notiz höchstens NOTIZ_LINKS_MAX (Rest in linksGekuerzt), insgesamt GEISTER_DECKEL (Rest in geisterGekuerzt, die seltensten zuerst)', () => {
    const quellen = Math.ceil((GEISTER_DECKEL + 100) / NOTIZ_LINKS_MAX);
    // Je Notiz „Alle“ + NOTIZ_LINKS_MAX eigene Namen = ein Name über dem Deckel der Notiz.
    const roh: RohPunkt[] = Array.from({ length: quellen }, (_, q) => ({
      art: 'notiz' as const, kennung: `q${q}`, titel: `Q${q}`, geister: ['Alle', ...Array.from({ length: NOTIZ_LINKS_MAX }, (_, i) => `G ${q}-${i}`)],
    }));
    const k = kugelPunkteFuer(roh, { person: 'kevin', privat: true });
    expect(k.linksGekuerzt).toBe(quellen);
    const verschieden = 1 + quellen * (NOTIZ_LINKS_MAX - 1);
    expect(k.geister).toHaveLength(GEISTER_DECKEL);
    expect(k.geisterGekuerzt).toBe(verschieden - GEISTER_DECKEL);
    expect(k.geister[0]).toMatchObject({ titel: 'Alle' }); // am meisten verlinkt → bleibt
    expect(k.geister[0].von).toHaveLength(quellen);
  });
});
