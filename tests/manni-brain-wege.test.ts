// ─── Wächter: alle Brain-Wege von Manni gegen einen erfundenen Test-Vault (23.12.) ──────────────────────────────────────────────────────
// Inhaber 23.12.: „… das Brain nochmal von den Funktionen testen … und Manni wirklich darauf zugreifen lassen, er dann auch Sachen ändern kann.“
// (1) suchen und lesen (Umlaute, Unterordner, Wikilinks, Frontmatter, Sicht Privat/Business)
// (2) anlegen und ergänzen: Karte → Ja → wirklich in der Datei
// (3) Gedächtnis merken (Karte) und fragen
// (4) NEU notiz_aendern / notiz_verknuepfen: nur Karte, Ja schreibt, veraltete Karte schreibt nie, Leitplanken (Pfad, Symlink, gesperrte Notizen, Kopf).
// Eigener Datenordner und Vault, erfundene Inhalte, kein Netz, kein Modell.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync, symlinkSync, existsSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { wurzel, vault } = await vi.hoisted(async () => {
  const fsm = await import('node:fs');
  const os = await import('node:os');
  const { default: p } = await import('node:path');
  const wurzel = fsm.mkdtempSync(p.join(os.tmpdir(), 'make-os-brain-wege-'));
  const vault = p.join(wurzel, 'Vault', 'Brain');
  fsm.mkdirSync(vault, { recursive: true });
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: p.join(wurzel, 'daten'), MAKE_VAULT_DIR: vault, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus',
    MAKE_OS_KEY: 'pruef-schluessel-brain-wege-2312', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_OHNE_APPLE: '1',
  });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return { wurzel, vault };
});
afterAll(() => rmSync(wurzel, { recursive: true, force: true }));

import { stapelRoh } from './stapel-hilfe';
import { rufe, sitzung } from './fixtures/agenten-kern';
import { aenderungPlanen, kopfTrennen, notizStand } from '@/lib/brain/notiz-aendern';
import { wunschAus } from '@/lib/manni/notiz-aendern-werkzeug';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_KERN } from '@/lib/manni/werkzeug-wahl';

type V = { id: string; werkzeug: string; status: string; vorher?: string; nachher?: string; eingabe: Record<string, unknown> };
const karten = async (w: string) => (await stapelRoh<{ vorschlaege: V[] }>()).vorschlaege.filter(v => v.werkzeug === w && v.status === 'offen');
const datei = (rel: string) => path.join(vault, rel);
const lies = (rel: string) => readFileSync(datei(rel), 'utf8');
const schreib = (rel: string, t: string) => { mkdirSync(path.dirname(datei(rel)), { recursive: true }); writeFileSync(datei(rel), t); };
const ID = (rel: string) => `make/Brain/${rel}`;

const KUNDE = '20. Kunden/Bäckerei Müller/Überblick.md';
const KUNDE_TEXT = `---\nscope: intern\ntype: kunde\ntags: [kunde, beispiel]\n---\n# Überblick Bäckerei Müller\n\nAnsprechpartner: Herr Muster.\n\n## Ablauf\n\nErst Erstgespräch, dann Angebot.\n\n## Preise\n\nListenpreis laut Produktliste.\n\nSiehe [[Beispiel-Prozess]] und [[Geist-Notiz]].\n`;
const PROZESS = '30. Prozesse/Beispiel-Prozess.md';
const PRIVAT = '40. Privat/Wunschliste.md';

let fuehreAus: typeof import('@/lib/manni/ausfuehren').fuehreAus;
let stapel: { POST: (r: Request) => Promise<Response> };
let V: typeof import('@/lib/manni/vault');
const B = { person: 'anna', bereich: 'business' as const, sicht: 'business' as const };
const P = { person: 'anna', bereich: 'privat' as const, sicht: 'privat' as const };
const ja = (id: string) => rufe(stapel.POST, '/api/manni/stapel', sitzung('anna'), { id, entscheidung: 'freigeben' });

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'test-haus' });
  await db.saveJson('konten', { konten: [k('k1', 'anna', 'inhaber'), k('k2', 'ben', 'mitglied')], einladungen: [] });
  schreib(KUNDE, KUNDE_TEXT);
  schreib(PROZESS, `---\nscope: intern\n---\n# Beispiel-Prozess\n\nDie Frist ist 7 Tage.\n\nDie Frist ist wichtig.\n`);
  schreib(PRIVAT, `---\nscope: privat\nowner: anna\n---\n# Wunschliste\n\nEin Fahrrad.\n`);
  schreib('00. Fundament/Leitbild.md', `---\nscope: intern\n---\n# Leitbild\n\nWir arbeiten sauber.\n`);
  schreib('10. Lage/Offene_Fragen_Brain.md', `# Offene Fragen\n`);
  schreib('10. Lage/Zoe_Log.md', `# Log\n\nErster Eintrag.\n`);
  // Eine Datei AUSSERHALB des Vaults und eine Verknüpfung darauf im Vault.
  writeFileSync(path.join(wurzel, 'aussen.md'), '# Aussen\n\nGeheim.\n');
  symlinkSync(path.join(wurzel, 'aussen.md'), datei('30. Prozesse/Verknuepft.md'));
  ({ fuehreAus } = await import('@/lib/manni/ausfuehren'));
  stapel = (await import('@/app/api/manni/stapel/route')) as unknown as typeof stapel;
  V = await import('@/lib/manni/vault');
});

describe('Rechnung der Änderung (rein)', () => {
  it('Textstelle genau einmal — sonst Rückfrage; leerer Text nie; Kopf bleibt Byte für Byte', () => {
    const t = `---\nscope: intern\n---\n# X\n\nA ist 1.\n\nA ist 1.\n`;
    expect(aenderungPlanen(t, { art: 'stelle', stelle: 'A ist 1.', neu: 'A ist 2.' })).toMatchObject({ ok: false, grund: 'mehrdeutig' });
    expect(aenderungPlanen(t, { art: 'stelle', stelle: 'fehlt', neu: 'x' })).toMatchObject({ ok: false, grund: 'nicht_gefunden' });
    expect(aenderungPlanen(KUNDE_TEXT, { art: 'stelle', stelle: 'Herr Muster', neu: '' }).ok).toBe(false);
    const p = aenderungPlanen(KUNDE_TEXT, { art: 'stelle', stelle: 'Herr Muster', neu: 'Frau Beispiel' });
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(kopfTrennen(p.text)?.kopf).toBe(kopfTrennen(KUNDE_TEXT)?.kopf);
      expect(p.text).toContain('Frau Beispiel');
      expect(p.text).not.toContain('Herr Muster');
    }
    // Den Kopf ändert auch eine Textstelle darin nie.
    expect(aenderungPlanen(KUNDE_TEXT, { art: 'stelle', stelle: 'scope: intern', neu: 'scope: privat' }).ok).toBe(false);
  });

  it('Abschnitt: bis zur nächsten Überschrift gleicher Ebene, ohne neue Überschrift gleicher Ebene', () => {
    const p = aenderungPlanen(KUNDE_TEXT, { art: 'abschnitt', abschnitt: 'Ablauf', neu: 'Erst Erstgespräch, dann Zweitgespräch, dann Angebot.' });
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(p.text).toContain('## Ablauf\n\nErst Erstgespräch, dann Zweitgespräch, dann Angebot.');
      expect(p.text).toContain('## Preise\n\nListenpreis');
    }
    expect(aenderungPlanen(KUNDE_TEXT, { art: 'abschnitt', abschnitt: 'Ablauf', neu: 'x\n## Neu\ny' }).ok).toBe(false);
    expect(aenderungPlanen(KUNDE_TEXT, { art: 'abschnitt', abschnitt: 'Gibt es nicht', neu: 'x' })).toMatchObject({ ok: false, grund: 'nicht_gefunden' });
  });

  it('Verknüpfen: legt „Verknüpft“ an, kein Link doppelt', () => {
    const p = aenderungPlanen(KUNDE_TEXT, { art: 'verknuepfen', ziel: 'Leitbild' });
    expect(p.ok && p.text.endsWith('## Verknüpft\n\n- [[Leitbild]]\n')).toBe(true);
    expect(aenderungPlanen(KUNDE_TEXT, { art: 'verknuepfen', ziel: 'Beispiel-Prozess' })).toMatchObject({ ok: false, grund: 'schon_da' });
  });

  it('Eingabe: entweder Abschnitt oder Stelle, neuer Text Pflicht', () => {
    expect(wunschAus('notiz_aendern', { abschnitt: 'A', stelle: 'b', neu: 'c' }).ok).toBe(false);
    expect(wunschAus('notiz_aendern', { abschnitt: 'A' }).ok).toBe(false);
    expect(wunschAus('notiz_verknuepfen', {}).ok).toBe(false);
  });
});

describe('Suchen und lesen', () => {
  it('suche_wissen findet die Notiz mit Umlauten im Unterordner', async () => {
    const r = await fuehreAus('suche_wissen', { frage: 'Bäckerei Müller' }, 'http://localhost', B);
    expect(r.ok).toBe(true);
    expect(r.text).toContain(ID(KUNDE));
  });

  it('lies_notiz liest über Kennung, Titel und Pfad-Ende; Kopf nicht im Text; Wikilinks bleiben lesbar', async () => {
    for (const id of [ID(KUNDE), 'Überblick', 'Bäckerei Müller/Überblick.md', ID(KUNDE).normalize('NFD')]) {
      const r = await fuehreAus('lies_notiz', { notiz: id }, 'http://localhost', B);
      expect(r.ok, id).toBe(true);
      expect(r.text, id).toContain('Erst Erstgespräch');
      expect(r.text, id).toContain('[[Beispiel-Prozess]]');
      expect(r.text, id).not.toContain('scope: intern');
    }
  });

  it('Pfad-Ende nur an der Ordnergrenze (Fehler gefunden 23.12.: „Brain.md“ traf „Offene_Fragen_Brain.md“)', async () => {
    const r = await fuehreAus('lies_notiz', { notiz: 'Brain.md' }, 'http://localhost', B);
    expect(r.ok).toBe(false);
  });

  it('private Notiz: im Business nie, im Privat für die Eigentümerin', async () => {
    expect((await fuehreAus('lies_notiz', { notiz: ID(PRIVAT) }, 'http://localhost', B)).ok).toBe(false);
    expect((await fuehreAus('lies_notiz', { notiz: ID(PRIVAT) }, 'http://localhost', P)).text).toContain('Fahrrad');
    expect((await fuehreAus('lies_notiz', { notiz: ID(PRIVAT) }, 'http://localhost', { person: 'ben', bereich: 'privat', sicht: 'privat' })).ok).toBe(false);
  });

  it('eine Verknüpfung (Symlink) im Vault wird nie gelesen', async () => {
    const r = await fuehreAus('lies_notiz', { notiz: ID('30. Prozesse/Verknuepft.md') }, 'http://localhost', B);
    expect(r.ok).toBe(false);
    expect(r.text).not.toContain('Geheim');
  });
});

// Im Gespräch gibt /api/kimmi diesen drei Werkzeugen immer `vorschlagen` mit (IMMER_VORSCHLAG, lib/manni/gespraech-schutz.ts) — hier genauso.
describe('Anlegen und ergänzen: Karte → Ja → in der Datei', () => {
  it('notiz_anlegen legt erst nach dem Ja das Protokoll an', async () => {
    const proto = path.join(vault, '90. Protokolle', 'Protokolle');
    const r = await fuehreAus('notiz_anlegen', { titel: 'Workshop Beispiel', text: 'Ergebnis: weiter mit Angebot.' }, 'http://localhost', { ...B, vorschlagen: true });
    expect(r.gestapelt).toBe(true);
    expect(existsSync(proto) ? readdirSync(proto) : []).toHaveLength(0);
    const a = await ja(r.vorschlagId!);
    expect(a.status, JSON.stringify(a.d)).toBe(200);
    const dateien = readdirSync(proto);
    expect(dateien.some(n => n.includes('Workshop Beispiel'))).toBe(true);
    expect(readFileSync(path.join(proto, dateien.find(n => n.includes('Workshop Beispiel'))!), 'utf8')).toContain('weiter mit Angebot');
  });

  it('notiz_ergaenzen hängt nach dem Ja an die erlaubte Liste an — nichts überschrieben', async () => {
    const r = await fuehreAus('notiz_ergaenzen', { notiz: 'Offene_Fragen_Brain', text: 'Welche Frist gilt für Beispiel?' }, 'http://localhost', { ...B, vorschlagen: true });
    expect(r.gestapelt).toBe(true);
    expect(lies('10. Lage/Offene_Fragen_Brain.md')).toBe('# Offene Fragen\n');
    expect((await ja(r.vorschlagId!)).status).toBe(200);
    const t = lies('10. Lage/Offene_Fragen_Brain.md');
    expect(t.startsWith('# Offene Fragen\n')).toBe(true);
    expect(t).toContain('Welche Frist gilt für Beispiel?');
  });
});

describe('Gedächtnis merken und fragen', () => {
  it('fakt_merken ist im Gespräch eine Karte, nach dem Ja findet frag_gedaechtnis den Satz — nur im Bereich', async () => {
    const r = await fuehreAus('fakt_merken', { thema: 'Beispiel GmbH', satz: 'bestellt nur quartalsweise', art: 'firma' }, 'http://localhost', { ...B, vorschlagen: true });
    expect(r.gestapelt).toBe(true);
    expect((await fuehreAus('frag_gedaechtnis', { thema: 'Beispiel GmbH' }, 'http://localhost', B)).text).not.toContain('quartalsweise');
    expect((await ja(r.vorschlagId!)).status).toBe(200);
    expect((await fuehreAus('frag_gedaechtnis', { thema: 'Beispiel GmbH' }, 'http://localhost', B)).text).toContain('quartalsweise');
    expect((await fuehreAus('frag_gedaechtnis', { thema: 'Beispiel GmbH' }, 'http://localhost', P)).text).not.toContain('quartalsweise');
  });
});

describe('notiz_aendern: nur als Karte, Ja schreibt, veraltet schreibt nie', () => {
  it('Karte mit vorher/nachher — die Datei bleibt bis zum Ja unverändert, ans Modell kein Notiztext', async () => {
    const r = await fuehreAus('notiz_aendern', { notiz: ID(KUNDE), abschnitt: 'Ablauf', neu: 'Erst Erstgespräch, dann Zweitgespräch, dann Angebot.', grund: 'Neuer Ablauf seit heute' }, 'http://localhost', B);
    expect(r.gestapelt, r.text).toBe(true);
    expect(r.text).toMatch(/NOCH NICHT GEÄNDERT/);
    expect(r.text).not.toContain('Zweitgespräch');
    expect(lies(KUNDE)).toBe(KUNDE_TEXT);
    const [k] = await karten('notiz_aendern');
    expect(k.vorher).toContain('Erst Erstgespräch, dann Angebot.');
    expect(k.nachher).toContain('Zweitgespräch');
    expect(k.eingabe._stand).toBe(notizStand(KUNDE_TEXT));
    const a = await ja(k.id);
    expect(a.status, JSON.stringify(a.d)).toBe(200);
    const neu = lies(KUNDE);
    expect(neu).toContain('## Ablauf\n\nErst Erstgespräch, dann Zweitgespräch, dann Angebot.');
    expect(neu.startsWith('---\nscope: intern\ntype: kunde\ntags: [kunde, beispiel]\n---\n')).toBe(true);
    expect(neu).toContain('## Preise');
  });

  it('wird die Notiz nach dem Vorschlag geändert, ist die Karte veraltet — nichts überschrieben', async () => {
    const r = await fuehreAus('notiz_aendern', { notiz: ID(KUNDE), stelle: 'Herr Muster', neu: 'Frau Beispiel' }, 'http://localhost', B);
    expect(r.gestapelt).toBe(true);
    const zwischen = lies(KUNDE).replace('Listenpreis', 'Sonderpreis');
    schreib(KUNDE, zwischen);
    const a = await ja(r.vorschlagId!);
    expect(JSON.stringify(a.d)).toMatch(/veraltet/);
    expect(lies(KUNDE)).toBe(zwischen);
  });

  it('„Ändern & freigeben“ mit fremdem Stand oder anderer Notiz schreibt nie an einer anderen Stelle', async () => {
    const r = await fuehreAus('notiz_aendern', { notiz: ID(PROZESS), stelle: 'Die Frist ist 7 Tage.', neu: 'Die Frist ist 14 Tage.' }, 'http://localhost', B);
    expect(r.gestapelt).toBe(true);
    const vorher = lies(PRIVAT);
    const a = await rufe(stapel.POST, '/api/manni/stapel', sitzung('anna'), { id: r.vorschlagId, entscheidung: 'freigeben', eingabe: { notiz: ID(PRIVAT), stelle: 'Ein Fahrrad.', neu: 'Nichts.', _stand: notizStand(vorher) } });
    expect(lies(PRIVAT)).toBe(vorher);
    expect(a.status === 200 ? lies(PROZESS) : 'nicht freigegeben').not.toContain('Nichts.');
  });

  it('Textstelle mehrfach → Rückfrage, keine Karte', async () => {
    schreib(PROZESS, `---\nscope: intern\n---\n# Beispiel-Prozess\n\nDie Frist ist wichtig.\n\nDie Frist ist wichtig.\n`);
    const vorher = (await karten('notiz_aendern')).length;
    const r = await fuehreAus('notiz_aendern', { notiz: ID(PROZESS), stelle: 'Die Frist ist wichtig.', neu: 'x' }, 'http://localhost', B);
    expect(r.ok).toBe(false);
    expect(r.text).toMatch(/Rückfrage/);
    expect((await karten('notiz_aendern')).length).toBe(vorher);
  });

  it('Leitplanken: Pfad-Ausbruch, absoluter Pfad, Symlink, Fundament, private Notiz im Business → abgelehnt', async () => {
    const vorher = (await karten('notiz_aendern')).length;
    const versuche: [string, string][] = [
      ['../../aussen.md', 'Geheim.'], [path.join(wurzel, 'aussen.md'), 'Geheim.'], [ID('30. Prozesse/Verknuepft.md'), 'Geheim.'],
      [ID('00. Fundament/Leitbild.md'), 'Wir arbeiten sauber.'], [ID(PRIVAT), 'Ein Fahrrad.'], ['Zoe_Log', 'Erster Eintrag'],
    ];
    for (const [notiz, stelle] of versuche) {
      const r = await fuehreAus('notiz_aendern', { notiz, stelle, neu: 'Geändert.' }, 'http://localhost', B);
      expect(r.gestapelt, notiz).toBe(false);
      expect(r.ok, notiz).toBe(false);
    }
    expect((await karten('notiz_aendern')).length).toBe(vorher);
    expect(readFileSync(path.join(wurzel, 'aussen.md'), 'utf8')).toBe('# Aussen\n\nGeheim.\n');
    // Die eigene private Notiz im Modus Privat: Karte erlaubt.
    const p = await fuehreAus('notiz_aendern', { notiz: ID(PRIVAT), stelle: 'Ein Fahrrad.', neu: 'Ein Fahrrad und ein Helm.' }, 'http://localhost', P);
    expect(p.gestapelt, p.text).toBe(true);
    expect((await ja(p.vorschlagId!)).status).toBe(200);
    expect(lies(PRIVAT)).toContain('Ein Fahrrad und ein Helm.');
  });
});

describe('notiz_verknuepfen', () => {
  it('nur auf eine sichtbare Notiz; nach dem Ja steht der Link im Abschnitt „Verknüpft“', async () => {
    expect((await fuehreAus('notiz_verknuepfen', { notiz: ID(PROZESS), ziel: 'Wunschliste' }, 'http://localhost', B)).ok).toBe(false);
    expect((await fuehreAus('notiz_verknuepfen', { notiz: ID(PROZESS), ziel: 'Beispiel-Prozess' }, 'http://localhost', B)).ok).toBe(false);
    const r = await fuehreAus('notiz_verknuepfen', { notiz: ID(PROZESS), ziel: 'Überblick' }, 'http://localhost', B);
    expect(r.gestapelt, r.text).toBe(true);
    expect((await ja(r.vorschlagId!)).status).toBe(200);
    expect(lies(PROZESS)).toMatch(/## Verknüpft\n\n- \[\[Überblick\]\]\n$/);
    // Der neue Link wird gelesen: die Notiz zeigt jetzt auf die Kundennotiz.
    V.bestandVergessen();
    const n = await V.notiz(ID(PROZESS), 12_000, { person: 'anna', agent: true });
    expect(n.ok && n.text).toContain('[[Überblick]]');
  });
});

describe('Werkzeug-Wahl bietet notiz_aendern an', () => {
  const alle = new Set<string>([...MANNI_KERN, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge), 'aktion_vorbereiten']);
  for (const text of [
    'Ändere in der Notiz Beispiel-Prozess den Abschnitt Ablauf: erst Erstgespräch, dann Angebot.',
    'Korrigier im Brain bei der Beispiel GmbH den Ansprechpartner.',
    'Trag im Brain bei Beispiel-Prozess ein, dass die Frist jetzt 14 Tage ist.',
    'Die Notiz zum Beispiel-Prozess ist falsch, bitte aktualisieren.',
  ]) it(text, () => {
    for (const modus of ['business', 'privat'] as const) expect(manniWerkzeugWahl({ text, verfuegbar: alle, modus }).namen, modus).toContain('notiz_aendern');
  });
  it('„Verknüpf …“ bietet notiz_verknuepfen an', () => {
    expect(manniWerkzeugWahl({ text: 'Verknüpf im Brain die Notiz Beispiel-Prozess mit Überblick.', verfuegbar: alle, modus: 'business' }).namen).toContain('notiz_verknuepfen');
  });
});

describe('Werkzeug-Wahl: Verknüpfen fällt nicht hinten heraus (23.12., echtes Modell)', () => {
  it('„Verknüpf im Brain die Notiz … mit …“ bietet notiz_verknuepfen an', async () => {
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const alle = { has: () => true } as unknown as ReadonlySet<string>;
    const r = manniWerkzeugWahl({ text: 'Verknüpf im Brain die Notiz „Leitfaden für Angebote“ mit der Notiz zur Positionierung.', modus: 'business', verfuegbar: alle,
      frueher: ['Was steht im Brain zum Vertrieb?', 'Trag in dieser Notiz ein, dass wir Angebote innerhalb von 24 Stunden schicken.'] } as never);
    expect(r.namen).toContain('notiz_verknuepfen');
  });
});
