// ─── Wächter: Aufträge für Claude und Lernsätze ins Brain (19.12. spät, lib/manni/brain-auftraege.ts) ──────────────────────────────
// (1) claude_auftrag/lernsatz_merken schreiben nichts ohne Ja — erst die Freigabe aus dem Stapel hängt an die feste Notiz an.
// (2) Nur die zwei festen Notizen (Claude_Auftraege, Manni_Lernen) — nichts anderes, und persönliche Daten nie.
// (3) Lernsätze kommen nur in den FLÜCHTIGEN Teil, gekapselt als Daten, nur der Bereich des Gesprächs.
// (4) Daumen runter mit Grund an einer Manni-Antwort → genau eine Karte „Lernsatz merken“.
// Eigener Datenordner und Vault, erfundene Werte, kein Netz, kein Modell.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { wurzel, vault } = await vi.hoisted(async () => {
  const fsm = await import('node:fs');
  const os = await import('node:os');
  const { default: p } = await import('node:path');
  const wurzel = fsm.mkdtempSync(p.join(os.tmpdir(), 'make-os-brain-auftraege-'));
  const vault = p.join(wurzel, 'Vault', 'Brain');
  fsm.mkdirSync(vault, { recursive: true });
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: p.join(wurzel, 'daten'), MAKE_VAULT_DIR: vault, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus',
    MAKE_OS_KEY: 'pruef-schluessel-brain-auftraege-1912', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_OHNE_APPLE: '1',
  });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return { wurzel, vault };
});
afterAll(() => rmSync(wurzel, { recursive: true, force: true }));

import { stapelRoh } from './stapel-hilfe';
import { rufe, sitzung } from './fixtures/agenten-kern';
import {
  auftragPruefen, auftragText, lernsatzAusGrund, lernsatzPruefen, privatFund, LERNSATZ_JE_GRUND, CLAUDE_WERKZEUG, LERNEN_WERKZEUG,
} from '@/lib/manni/brain-auftraege';
import { lernsaetzeAus, listenBlock, lernTitel, MANNI_LISTEN } from '@/lib/manni/vault';
import { ANTWORT_GRUENDE } from '@/lib/manni/antwort-gruende';

type V = { id: string; werkzeug: string; status: string; person?: string; bereich?: string; eingabe: Record<string, unknown>; einmalig?: string };
const karten = async (w: string) => (await stapelRoh<{ vorschlaege: V[] }>()).vorschlaege.filter(v => v.werkzeug === w);
const AUFTRAEGE = () => path.join(vault, '10. Lage', 'Claude_Auftraege.md');
const LERNEN = () => path.join(vault, '10. Lage', 'Manni_Lernen.md');

let db: typeof import('@/lib/store/local-db');
let fuehreAus: typeof import('@/lib/manni/ausfuehren').fuehreAus;
let stapel: { POST: (r: Request) => Promise<Response> };

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'test-haus', ...extra });
  await db.saveJson('konten', { konten: [k('k1', 'anna', 'inhaber'), k('k2', 'ben', 'mitglied')], einladungen: [] });
  ({ fuehreAus } = await import('@/lib/manni/ausfuehren'));
  stapel = (await import('@/app/api/manni/stapel/route')) as unknown as typeof stapel;
});

describe('Regeln (rein)', () => {
  it('Auftrag: Pflichtfelder, Grenzen ohne Kürzen, persönliche Daten nie', () => {
    expect(auftragPruefen({ titel: 'x', was: '' , fertig: 'y' }).ok).toBe(false);
    const lang = auftragPruefen({ titel: 'Export', was: 'a'.repeat(2001), fertig: 'geht' });
    expect(lang.ok).toBe(false);
    if (!lang.ok) expect(lang.fehler).toMatch(/zu lang/);
    const mail = auftragPruefen({ titel: 'Export', was: 'Schick es an jemand@example.invalid', fertig: 'geht' });
    expect(mail.ok).toBe(false);
    const gesund = auftragPruefen({ titel: 'Ansicht', was: 'Zeig die Diagnose aus dem Arztbrief', fertig: 'geht' });
    expect(gesund.ok).toBe(false);
    const gut = auftragPruefen({ titel: 'Export als CSV', was: 'Die Pipeline als CSV laden', warum: 'Auswertung', wo: 'Markttraktion › Pipeline', fertig: 'Knopf lädt die Datei', prioritaet: 'hoch' });
    expect(gut.ok).toBe(true);
    if (gut.ok) {
      const t = auftragText(gut.a, 'business');
      expect(t).toContain('**Status:** offen');
      expect(t).toContain('**Fertig, wenn:**');
      expect(t).toContain('Business');
    }
  });

  it('Lernsatz: „Künftig:“ davor, je Grund ein fester Satz, Thema nur im Business und nie mit persönlichen Daten', () => {
    const s = lernsatzPruefen('kürzer antworten');
    expect(s.ok && s.satz).toBe('Künftig: kürzer antworten');
    for (const g of ANTWORT_GRUENDE) expect(LERNSATZ_JE_GRUND[g.id], g.id).toBeTruthy();
    expect(lernsatzAusGrund('a-lang', 'Wie steht die Pipeline?', 'business')).toMatch(/^Künftig bei Fragen wie „Wie steht die Pipeline\?“: kürzer/);
    expect(lernsatzAusGrund('a-lang', 'Wie steht die Pipeline?', 'privat')).toMatch(/^Künftig: kürzer/);
    expect(lernsatzAusGrund('a-lang', 'Schreib an jemand@example.invalid', 'business')).toMatch(/^Künftig: kürzer/);
    expect(lernsatzAusGrund('unbekannt', 'x', 'business')).toBeNull();
    expect(privatFund('mein Ruhepuls')).toContain('Gesundheitsangaben');
  });

  it('Lernsätze lesen: nur der Bereich, nur 🔴-Blöcke mit dem Titel', () => {
    const t = `# Manni_Lernen\n${listenBlock('anna', lernTitel('business'), 'Künftig: B1')}${listenBlock('anna', lernTitel('privat'), 'Künftig: P1')}${listenBlock('anna', 'anderes', 'X')}`;
    expect(lernsaetzeAus(t, 'business')).toEqual(['Künftig: B1']);
    expect(lernsaetzeAus(t, 'privat')).toEqual(['Künftig: P1']);
    expect(MANNI_LISTEN).toEqual(['Claude_Auftraege', 'Manni_Lernen']);
  });
});

describe('Auftrag für Claude: Karte zuerst, angehängt erst auf das Ja', () => {
  let karteId = '';
  it('im Gespräch nur eine Karte — der Vault bleibt leer', async () => {
    const r = await fuehreAus(CLAUDE_WERKZEUG, { titel: 'Pipeline als CSV', was: 'Export der Pipeline als CSV', warum: 'Auswertung in einer Tabelle', wo: 'Markttraktion › Pipeline', fertig: 'Ein Knopf lädt die Datei', prioritaet: 'mittel' }, 'http://localhost', { person: 'anna', bereich: 'business', sicht: 'business' });
    expect(JSON.stringify(r)).toMatch(/NOCH NICHT NOTIERT/);
    const k = await karten(CLAUDE_WERKZEUG);
    expect(k).toHaveLength(1);
    expect(k[0].bereich).toBe('business');
    expect(k[0].eingabe.bereich).toBeUndefined();
    karteId = k[0].id;
    expect(existsSync(AUFTRAEGE())).toBe(false);
  });

  it('nach dem Ja steht der Block in 10. Lage/Claude_Auftraege.md (scope intern, Status offen)', async () => {
    const ja = await rufe(stapel.POST, '/api/manni/stapel', sitzung('anna'), { id: karteId, entscheidung: 'freigeben' });
    expect(ja.status, JSON.stringify(ja.d).slice(0, 300)).toBe(200);
    const inhalt = readFileSync(AUFTRAEGE(), 'utf8');
    expect(inhalt).toContain('scope: intern');
    expect(inhalt).toMatch(/## 🔴 UPDATE \d\d\.\d\d\.\d{4} · Manni für anna — Pipeline als CSV/);
    expect(inhalt).toContain('**Status:** offen');
    expect(inhalt).toContain('**Bereich:** Business');
    // Ein zweiter Auftrag hängt an, überschreibt nie.
    await fuehreAus(CLAUDE_WERKZEUG, { titel: 'Zweiter', was: 'Noch etwas', fertig: 'geht' }, 'http://localhost', { person: 'anna', bereich: 'business', sicht: 'business' });
    const zweite = (await karten(CLAUDE_WERKZEUG)).find(v => v.status === 'offen')!;
    await rufe(stapel.POST, '/api/manni/stapel', sitzung('anna'), { id: zweite.id, entscheidung: 'freigeben' });
    const neu = readFileSync(AUFTRAEGE(), 'utf8');
    expect(neu.startsWith(inhalt)).toBe(true);
    expect(neu).toContain('— Zweiter');
  });

  it('persönliche Daten → keine Karte, nichts geschrieben', async () => {
    const vorher = (await karten(CLAUDE_WERKZEUG)).length;
    const r = await fuehreAus(CLAUDE_WERKZEUG, { titel: 'Gesundheit', was: 'Zeig meine Diagnose im Dashboard', fertig: 'sichtbar' }, 'http://localhost', { person: 'anna', bereich: 'business', sicht: 'business' });
    expect(JSON.stringify(r)).toMatch(/persönliche Daten/);
    expect((await karten(CLAUDE_WERKZEUG)).length).toBe(vorher);
  });

  it('nur die zwei festen Notizen — eine andere wird abgelehnt', async () => {
    const V = await import('@/lib/manni/vault');
    const r = await V.haengeAnListe('Zoe_Log' as never, 'x', { titel: 't', person: 'anna' });
    expect(r.ok).toBe(false);
    expect(existsSync(path.join(vault, '10. Lage', 'Zoe_Log.md'))).toBe(false);
  });
});

describe('Lernsätze: Karte, Ja, flüchtiger Teil', () => {
  it('Business- und Privat-Lernsatz nach dem Ja — gelesen nur im eigenen Bereich, gekapselt', async () => {
    await fuehreAus(LERNEN_WERKZEUG, { satz: 'Künftig: Antwort zuerst, dann Einzelheiten.' }, 'http://localhost', { person: 'anna', bereich: 'business', sicht: 'business' });
    await fuehreAus(LERNEN_WERKZEUG, { satz: 'Künftig: abends nur das Nötigste.' }, 'http://localhost', { person: 'anna', bereich: 'privat', sicht: 'privat' });
    expect(existsSync(LERNEN())).toBe(false);
    for (const v of (await karten(LERNEN_WERKZEUG)).filter(x => x.status === 'offen')) {
      const ja = await rufe(stapel.POST, '/api/manni/stapel', sitzung('anna'), { id: v.id, entscheidung: 'freigeben' });
      expect(ja.status, JSON.stringify(ja.d).slice(0, 300)).toBe(200);
    }
    const V = await import('@/lib/manni/vault');
    const b = await V.lernsaetze('business');
    expect(b.startsWith('<daten quelle="brain:Manni_Lernen">')).toBe(true);
    expect(b.trim().endsWith('</daten>')).toBe(true);
    expect(b).toContain('Antwort zuerst');
    expect(b).not.toContain('abends');
    const p = await V.lernsaetze('privat');
    expect(p).toContain('abends');
    expect(p).not.toContain('Antwort zuerst');
  });

  it('höchstens 15 und mit Zeichengrenze — die jüngsten', async () => {
    const V = await import('@/lib/manni/vault');
    for (let i = 0; i < 20; i++) await V.haengeAnListe(V.MANNI_LERNEN, `Künftig: Regel Nummer ${i}.`, { titel: V.lernTitel('business'), person: 'anna' });
    const b = await V.lernsaetze('business');
    expect((b.match(/^- /gm) ?? []).length).toBe(V.LERNEN.anzahl);
    expect(b).toContain('Regel Nummer 19');
    expect(b).not.toContain('Regel Nummer 4.');
    expect(b.length).toBeLessThan(V.LERNEN.zeichen + 200);
  });

  it('kimmi: Lernsätze stehen im flüchtigen Teil (vor auftraegeStand, nach dem stabilen) und nur mit dem Bereich des Gesprächs', () => {
    const q = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(q).toMatch(/lernsaetze\(gespraechBereich\)/);
    const variabel = q.slice(q.indexOf('const variabel = [sp.variabel'));
    const zeile = variabel.slice(0, variabel.indexOf('\n'));
    expect(zeile).toContain('lernBlock');
    expect(zeile.indexOf('lernBlock')).toBeLessThan(zeile.indexOf('auftraegeStand'));
    expect(q).not.toMatch(/stabil[^\n]*lernBlock/);
  });
});

describe('Daumen runter mit Grund → eine Lernsatz-Karte', () => {
  it('Manni-Antwort, Grund „zu lang“ → Karte; zweiter Daumen legt nichts doppelt', async () => {
    const { manniFadenFuer } = await import('@/lib/agenten/manni-faden');
    const zr = await manniFadenFuer('anna', 'neu', 'Wie steht die Pipeline?', { bereich: 'business', sicht: 'business' });
    if (!('faden' in zr)) throw new Error('kein Thread');
    const z = zr;
    const { fadenAendern } = await import('@/lib/agenten/faeden-server');
    const antwortId = 'nr-11111111-2222-3333-4444-555555555555';
    await fadenAendern('anna', z.faden.id, f => ({ ...f, nachrichten: [...f.nachrichten, { id: antwortId, rolle: 'agent', von: 'zoe', text: 'Lange Antwort', zeit: new Date().toISOString(), ki: true }] }));
    const faden = (await import('@/app/api/agenten/faden/route')) as unknown as { POST: (r: Request) => Promise<Response> };
    const vorher = (await karten(LERNEN_WERKZEUG)).length;
    for (let i = 0; i < 2; i++) {
      const r = await rufe(faden.POST, '/api/agenten/faden', sitzung('anna'), { aktion: 'bewerten', fadenId: z.faden.id, nachrichtId: antwortId, wert: 'runter', grund: 'a-lang' });
      expect(r.status, JSON.stringify(r.d).slice(0, 300)).toBe(200);
    }
    const neu = (await karten(LERNEN_WERKZEUG)).filter(v => v.einmalig === `lernen:${z.faden.id}:${antwortId}`);
    expect(neu).toHaveLength(1);
    expect((await karten(LERNEN_WERKZEUG)).length).toBe(vorher + 1);
    expect(String(neu[0].eingabe.satz)).toMatch(/kürzer antworten/);
    expect(neu[0].bereich).toBe('business');
  });
});
