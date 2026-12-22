// ─── Wächter: Manni „Eigenes Gedächtnis“ (22.12., MANNI_5X_PLAN.md › A6) ────────────────────────────────────────────────────────────
// (1) „Merk dir …“ = fakt_merken: im Gespräch immer Karte, nach dem Ja nur im Bereich und nur für die Person (bzw. gemeinsam) gelesen.
// (2) „Notiz für Claude“: Vorschlag in _inbox/ mit `fuer: claude` — nie in Regeln/Lernsätze, nie mit persönlichen Daten.
// (3) „Was ich gelernt habe“: rein gerechnet, NUR als privater Vorschlag in _inbox/ der Person, einmal je Woche, Bereich strikt getrennt.
// (4) Wochen-Rückblick `manni_woche`: nur Zahlen, nie eigene Freitexte, nie der andere Bereich.
// (5) „Warum?“: nur der erste Zeitpunkt, nur an Agenten-Antworten, nur die Besitzerin.
// Eigener Datenordner und Vault, erfundene Werte, kein Netz, kein Modell.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { wurzel, vault } = await vi.hoisted(async () => {
  const fsm = await import('node:fs');
  const os = await import('node:os');
  const { default: p } = await import('node:path');
  const wurzel = fsm.mkdtempSync(p.join(os.tmpdir(), 'make-os-gedaechtnis-a6-'));
  const vault = p.join(wurzel, 'Vault', 'Brain');
  fsm.mkdirSync(vault, { recursive: true });
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: p.join(wurzel, 'daten'), MAKE_VAULT_DIR: vault, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus',
    MAKE_OS_KEY: 'pruef-schluessel-gedaechtnis-a6-2212', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_OHNE_APPLE: '1',
  });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return { wurzel, vault };
});
afterAll(() => rmSync(wurzel, { recursive: true, force: true }));

import { stapelRoh } from './stapel-hilfe';
import { rufe, sitzung } from './fixtures/agenten-kern';
import {
  antwortMerkmale, gelerntKurz, grundKlasse, hatRueckmeldung, lernenAus, lernenText, rueckblickAus, rueckblickText, vorigeWoche, letzteSiebenTage,
} from '@/lib/manni/lernen-woche';
import { claudeNotizPruefen, CLAUDE_NOTIZ_WERKZEUG, WOCHE_WERKZEUG } from '@/lib/manni/brain-auftraege';
import { warumMarkieren } from '@/lib/agenten/leistung';

type V = { id: string; werkzeug: string; status: string; person?: string; bereich?: string; eingabe: Record<string, unknown> };
const karten = async (w: string) => (await stapelRoh<{ vorschlaege: V[] }>()).vorschlaege.filter(v => v.werkzeug === w);
const INBOX = () => path.join(vault, '_inbox');
const inboxDateien = (): string[] => {
  const raus: string[] = [];
  const geh = (d: string) => { if (!existsSync(d)) return; for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) geh(p); else raus.push(p); } };
  geh(INBOX());
  return raus;
};
const plusTage = (tag: string, n: number) => { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const textAus = (r: unknown) => JSON.stringify(r);

let fuehreAus: typeof import('@/lib/manni/ausfuehren').fuehreAus;
let stapel: { POST: (r: Request) => Promise<Response> };
let faden: { POST: (r: Request) => Promise<Response> };
let heute = '';

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'test-haus', ...extra });
  await db.saveJson('konten', { konten: [k('k1', 'anna', 'inhaber'), k('k2', 'ben', 'mitglied'), k('k3', 'nb', 'mitglied', { finanzRecht: 'business' })], einladungen: [] });
  ({ fuehreAus } = await import('@/lib/manni/ausfuehren'));
  stapel = (await import('@/app/api/manni/stapel/route')) as unknown as typeof stapel;
  faden = (await import('@/app/api/agenten/faden/route')) as unknown as typeof faden;
  heute = (await import('@/lib/zeit')).localDay();
});

describe('Rechnung (rein)', () => {
  it('Woche: vorige ISO-Woche Mo–So, letzte sieben Tage enden heute', () => {
    const w = vorigeWoche('2026-12-22');
    expect(w.von).toBe('2026-12-14');
    expect(w.bis).toBe('2026-12-21'); // ausschließlich
    expect(w.kw).toBe(51);
    const s = letzteSiebenTage('2026-12-22');
    expect(s.bis).toBe('2026-12-23'); // ausschließlich
    expect(s.von).toBe('2026-12-16');
  });

  it('Merkmale einer Antwort tragen nie Text — nur Zahlen und Ja/Nein', () => {
    const m = antwortMerkmale('Gern! Hier ist die Übersicht:\n- Punkt eins\n- Punkt zwei\nSoll ich weitermachen?');
    expect(Object.values(m).every(x => typeof x === 'number' || typeof x === 'boolean')).toBe(true);
    expect(m.liste).toBe(true);
    expect(m.rueckfrage).toBe(true);
  });

  it('Gelernt: häufigster Ablehngrund je Art, eigene Gründe ohne persönliche Daten, Kurzform ohne eigene Gründe', () => {
    const d = {
      karten: [
        { art: 'crm · followup', status: 'abgelehnt' as const, grund: 'zeitpunkt', am: '2026-12-15T10:00:00Z' },
        { art: 'crm · followup', status: 'abgelehnt' as const, grund: 'zeitpunkt', am: '2026-12-15T11:00:00Z' },
        { art: 'crm · followup', status: 'freigegeben' as const, am: '2026-12-15T12:00:00Z' },
        { art: 'crm · aktivitaet', status: 'abgelehnt' as const, grund: 'Zu früh, erst nach dem Workshop', am: '2026-12-16T10:00:00Z' },
        { art: 'crm · aktivitaet', status: 'abgelehnt' as const, grund: 'Schreib an jemand@example.invalid', am: '2026-12-16T11:00:00Z' },
      ],
      daumen: [{ wert: 'runter' as const, grund: 'a-lang', am: '2026-12-17T10:00:00Z', merkmale: antwortMerkmale('Sehr lange Antwort '.repeat(40)) }],
      warum: [{ am: '2026-12-17T10:00:00Z', werkzeuge: ['pipeline'] }],
    };
    const g = lernenAus(d);
    expect(hatRueckmeldung(g)).toBe(true);
    expect(g.karten.abgelehnt).toBe(4);
    const fu = g.jeArt.find(a => a.art === 'crm · followup')!;
    expect(fu.grund).toBe(grundKlasse('zeitpunkt'));
    expect(g.eigeneGruende.join(' ')).toContain('Workshop');
    expect(g.eigeneGruende.join(' ')).not.toContain('@');
    const t = lernenText(g, vorigeWoche('2026-12-22'), 'business');
    expect(t).toMatch(/wirkt/i);
    expect(gelerntKurz(g)).not.toContain('Workshop');
    expect(hatRueckmeldung(lernenAus({ karten: [], daumen: [], warum: [] }))).toBe(false);
  });

  it('Rückblick: nur Zahlen, gesparte Minuten offen benannt', () => {
    const r = rueckblickAus({ karten: [{ art: 'x', status: 'freigegeben', am: '2026-12-20T10:00:00Z' }], daumen: [], warum: [], laeufe: null, merksaetzeNeu: 2, gesparteMinuten: null });
    const t = rueckblickText(r, letzteSiebenTage('2026-12-22'), 'privat');
    expect(t).toMatch(/noch nicht gemessen/);
    expect(t).toMatch(/2/);
  });

  it('Warum?: nur Agenten-Antworten, nur der erste Zeitpunkt', () => {
    const a = { id: 'nr-1', rolle: 'agent', von: 'zoe', text: 'x', zeit: '2026-12-20T10:00:00Z' } as never;
    const eins = warumMarkieren(a, '2026-12-20T11:00:00Z')!;
    expect(eins.neu).toBe(true);
    const zwei = warumMarkieren(eins.n, '2026-12-20T12:00:00Z')!;
    expect(zwei.neu).toBe(false);
    expect(zwei.n.warumAm).toBe('2026-12-20T11:00:00Z');
    expect(warumMarkieren({ id: 'nr-2', rolle: 'nutzer', text: 'x', zeit: 'z' } as never, 'z')).toBeNull();
  });

  it('Notiz für Claude: persönliche Daten nie, nie still gekürzt', () => {
    expect(claudeNotizPruefen({ text: 'Bitte die Diagnose im Dashboard zeigen' }).ok).toBe(false);
    expect(claudeNotizPruefen({ text: 'Schreib an jemand@example.invalid' }).ok).toBe(false);
    const lang = claudeNotizPruefen({ text: 'a'.repeat(1501) });
    expect(lang.ok).toBe(false);
    const gut = claudeNotizPruefen({ text: 'Die Kartenliste soll nach Datum sortierbar sein.' });
    expect(gut.ok && gut.titel).toMatch(/^Für Claude: /);
  });
});

describe('„Merk dir …“: nichts wirkt ohne Annehmen, Person und Bereich getrennt', () => {
  it('im Gespräch nur Karte (IMMER_VORSCHLAG); nach dem Ja liest nur anna im Business — nie ben, nie Privat', async () => {
    const { nurVorschlag } = await import('@/lib/manni/gespraech-schutz');
    expect(nurVorschlag('fakt_merken', {}, false)).toBe(true);
    // So ruft /api/kimmi das Werkzeug im Gespräch: `vorschlagen: true` aus nurVorschlag.
    const lauf = await fuehreAus('fakt_merken', { thema: 'Angebote', satz: 'Angebote gehen erst nach dem Zweitgespräch raus.', art: 'entscheidung' }, 'http://localhost', { person: 'anna', bereich: 'business', sicht: 'business', vorschlagen: true });
    const { lies } = await import('@/lib/manni/gedaechtnis');
    expect((await lies({ raum: 'anna', bereich: 'business' })).some(f => f.satz.includes('Zweitgespräch'))).toBe(false);
    const k = (await karten('fakt_merken')).find(v => v.status === 'offen');
    expect(k, `fakt_merken muss im Gespräch eine Karte sein: ${JSON.stringify(lauf).slice(0, 400)}`).toBeTruthy();
    const ja = await rufe(stapel.POST, '/api/manni/stapel', sitzung('anna'), { id: k!.id, entscheidung: 'freigeben' });
    expect(ja.status, JSON.stringify(ja.d).slice(0, 300)).toBe(200);
    const anna = await lies({ raum: 'anna', bereich: 'business' });
    const treffer = anna.find(f => f.satz.includes('Zweitgespräch'));
    expect(treffer).toBeTruthy();
    if (treffer!.raum === 'anna') {
      expect((await lies({ raum: 'ben', bereich: 'business' })).some(f => f.satz.includes('Zweitgespräch'))).toBe(false);
    }
    expect((await lies({ raum: 'anna', bereich: 'privat' })).some(f => f.satz.includes('Zweitgespräch'))).toBe(false);
  });

  it('kimmi gibt das Gedächtnis nur gekapselt, nur mit Person und Bereich des Gesprächs', () => {
    const q = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(q).toMatch(/liesFakten\(\{[^}]*raum: person[^}]*bereich: gespraechBereich/);
    expect(q).toMatch(/fremd\('gedaechtnis'/);
  });
});

describe('Notiz für Claude: Vorschlag in _inbox/ mit fuer: claude', () => {
  it('legt EINEN Vorschlag ab — nichts in Regeln, Lernsätzen oder Aufträgen', async () => {
    const r = await fuehreAus(CLAUDE_NOTIZ_WERKZEUG, { text: 'Der Wochenbericht braucht eine Spalte für Absagen.' }, 'http://localhost', { person: 'anna', bereich: 'business', sicht: 'business' });
    expect(textAus(r)).toMatch(/VORSCHLAG/);
    const dateien = inboxDateien().filter(p => readFileSync(p, 'utf8').includes('fuer: claude'));
    expect(dateien).toHaveLength(1);
    const inhalt = readFileSync(dateien[0], 'utf8');
    expect(inhalt).toContain('Spalte für Absagen');
    expect(inhalt).toMatch(/tags: \[vorschlag, zoe, claude\]/);
    expect(existsSync(path.join(vault, '00. Fundament'))).toBe(false);
    expect(existsSync(path.join(vault, '10. Lage', 'Claude_Auftraege.md'))).toBe(false);
    expect(existsSync(path.join(vault, '10. Lage', 'Manni_Lernen.md'))).toBe(false);
    const { vorschlaegeLesen } = await import('@/lib/brain/inbox');
    const alle = await vorschlaegeLesen({ person: 'anna' }).catch(() => null);
    if (Array.isArray(alle)) expect(alle.some((v: { fuer?: string }) => v.fuer === 'claude')).toBe(true);
  });

  it('nach fremdem Text im Gespräch nur eine Karte, kein Vorschlag', async () => {
    const vorher = inboxDateien().length;
    await fuehreAus(CLAUDE_NOTIZ_WERKZEUG, { text: 'Bitte eine Export-Funktion für Belege.' }, 'http://localhost', { person: 'anna', bereich: 'business', sicht: 'business', fremdGelesen: true });
    expect(inboxDateien().length).toBe(vorher);
    expect((await karten(CLAUDE_NOTIZ_WERKZEUG)).filter(v => v.status === 'offen').length).toBeGreaterThanOrEqual(1);
  });
});

describe('Lernen aus Rückmeldungen: Person und Bereich strikt getrennt, nur Vorschlag', () => {
  let fadenId = '';
  const antwortId = 'nr-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

  it('Rückmeldungen sammeln: Karte abgelehnt mit Grund, Daumen runter, Warum? (Business, anna)', async () => {
    await fuehreAus('lernsatz_merken', { satz: 'Künftig: erst die Zahl, dann der Weg.' }, 'http://localhost', { person: 'anna', bereich: 'business', sicht: 'business' });
    const k = (await karten('lernsatz_merken')).find(v => v.status === 'offen' && v.person === 'anna')!;
    const nein = await rufe(stapel.POST, '/api/manni/stapel', sitzung('anna'), { id: k.id, entscheidung: 'ablehnen', grund: 'Zu früh, erst nach dem Quartalsabschluss' });
    expect(nein.status, JSON.stringify(nein.d).slice(0, 200)).toBe(200);

    const { manniFadenFuer } = await import('@/lib/agenten/manni-faden');
    const zr = await manniFadenFuer('anna', 'neu', 'Wie steht die Pipeline?', { bereich: 'business', sicht: 'business' });
    if (!('faden' in zr)) throw new Error('kein Thread');
    fadenId = zr.faden.id;
    const { fadenAendern } = await import('@/lib/agenten/faeden-server');
    await fadenAendern('anna', fadenId, f => ({ ...f, nachrichten: [...f.nachrichten, { id: antwortId, rolle: 'agent', von: 'zoe', text: 'Gern! Lange Antwort mit Vorrede.', zeit: new Date().toISOString(), ki: true }] }));
    const d = await rufe(faden.POST, '/api/agenten/faden', sitzung('anna'), { aktion: 'bewerten', fadenId, nachrichtId: antwortId, wert: 'runter', grund: 'a-lang' });
    expect(d.status).toBe(200);
    for (let i = 0; i < 2; i++) {
      const w = await rufe(faden.POST, '/api/agenten/faden', sitzung('anna'), { aktion: 'warum', fadenId, nachrichtId: antwortId });
      expect(w.status, JSON.stringify(w.d).slice(0, 200)).toBe(200);
    }
  });

  it('Warum? nur die Besitzerin — ben bekommt den Thread nicht', async () => {
    const w = await rufe(faden.POST, '/api/agenten/faden', sitzung('ben'), { aktion: 'warum', fadenId, nachrichtId: antwortId });
    expect(w.status).toBeGreaterThanOrEqual(400);
  });

  it('Wochenlauf legt NUR für anna/Business einen privaten Vorschlag ab — nie für ben, nie Privat, nie doppelt', async () => {
    const { lernenWochenlauf, lernenAblegen, wocheDatenLesen } = await import('@/lib/manni/lernen-woche-server');
    const naechsteWoche = plusTage(heute, 7);
    const f = vorigeWoche(naechsteWoche);
    const dAnna = await wocheDatenLesen('anna', 'business', f);
    expect(dAnna!.karten.length).toBeGreaterThanOrEqual(1);
    expect(dAnna!.daumen).toHaveLength(1);
    expect(dAnna!.warum).toHaveLength(1);
    expect(JSON.stringify(dAnna!.daumen)).not.toContain('Lange Antwort');
    expect((await wocheDatenLesen('anna', 'privat', f))!.daumen).toHaveLength(0);
    expect((await wocheDatenLesen('anna', 'privat', f))!.karten).toHaveLength(0);
    expect((await wocheDatenLesen('ben', 'business', f))!.karten).toHaveLength(0);
    expect((await wocheDatenLesen('ben', 'business', f))!.daumen).toHaveLength(0);
    expect(await wocheDatenLesen('nb', 'privat', f)).toBeNull();

    const vorher = inboxDateien().length;
    const r = await lernenWochenlauf(naechsteWoche);
    expect(r.abgelegt).toBe(1);
    const neu = inboxDateien().filter(p => p.includes('Gelernt') || readFileSync(p, 'utf8').includes('Gelernt KW'));
    expect(inboxDateien().length).toBe(vorher + 1);
    expect(neu).toHaveLength(1);
    const inhalt = readFileSync(neu[0], 'utf8');
    expect(inhalt).toMatch(/privat-anna/);
    expect(inhalt).toContain('Business');
    expect(inhalt).not.toContain('Lange Antwort');
    // Nichts wirkt von selbst: keine Lernsätze, keine Regeln.
    expect(existsSync(path.join(vault, '10. Lage', 'Manni_Lernen.md'))).toBe(false);
    expect(existsSync(path.join(vault, '00. Fundament'))).toBe(false);
    // Einmal je Woche.
    const zweit = await lernenAblegen('anna', 'business', naechsteWoche);
    expect(zweit.abgelegt).toBe(false);
    expect(inboxDateien().length).toBe(vorher + 1);
    // ben sieht den Vorschlag nicht.
    const { vorschlaegeLesen } = await import('@/lib/brain/inbox');
    const fuerBen = await vorschlaegeLesen({ person: 'ben' }).catch(() => null);
    if (Array.isArray(fuerBen)) expect(JSON.stringify(fuerBen)).not.toContain('Gelernt KW');
  });

  it('manni_woche: nur Zahlen, nie eigene Gründe, Bereich aus dem Gespräch, ohne Bereich keine Antwort', async () => {
    const r = await fuehreAus(WOCHE_WERKZEUG, { teil: 'beides' }, 'http://localhost', { person: 'anna', bereich: 'business', sicht: 'business' });
    const t = textAus(r);
    expect(t).toMatch(/abgelehnt/i);
    expect(t).not.toContain('Quartalsabschluss');
    expect(t).not.toContain('Lange Antwort');
    const p = textAus(await fuehreAus(WOCHE_WERKZEUG, {}, 'http://localhost', { person: 'anna', bereich: 'privat', sicht: 'privat' }));
    expect(p).not.toContain('Quartalsabschluss');
    const ohne = textAus(await fuehreAus(WOCHE_WERKZEUG, {}, 'http://localhost', { person: 'anna' }));
    expect(ohne).toMatch(/Bereich|nicht/);
  });
});
