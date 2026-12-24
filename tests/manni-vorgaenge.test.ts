// ─── Wächter: Vorgangs-Gedächtnis über Gespräche hinweg (18.12., Punkt 12) ──────────────────────────────────────────────────────────────
// „Frühere Gespräche“ kommen NUR aus dem Thread-Index der auslösenden Person, NUR aus demselben Bereich (Sicht Business bekommt nichts aus
// Privat und umgekehrt), höchstens 5, höchstens 14 Tage; ein „fremd gelesener“ oder „vertraulicher“ Thread gibt nur den Titel. Das Werkzeug
// `fruehere_gespraeche` liest nur eigene Manni-Threads des Bereichs (fremde Person, fremder Haushalt, Head-Thread → „nicht gefunden“) und macht
// das Gespräch „fremd gelesen“ und „vertraulich“. Der Block steht im FLÜCHTIGEN Teil des Manni-Prompts (Cache-Wächter). Erfundene Daten, kein Netz.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-vorgaenge-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-manni-vorgaenge', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

type Opts = { system: string; systemStabil?: string };
const aufrufe: Opts[] = [];
const askText = vi.fn(async (o: Opts) => { aufrufe.push(o); return { ok: true, status: 200, text: 'Fertig.', stopReason: 'end_turn', raw: { content: [{ type: 'text', text: 'Fertig.' }] }, usage: { ein: 10, aus: 2, cacheLesen: 0, cacheSchreiben: 0 } }; });
vi.mock('@/lib/anthropic', async orig => ({ ...(await orig<typeof import('@/lib/anthropic')>()), hasAnthropicKey: () => true, guthabenLeer: () => false, askText, askStream: askText }));
vi.mock('@/lib/brain', async orig => ({ ...(await orig<typeof import('@/lib/brain')>()), gatherBrain: async () => ({}), promptBrain: () => '', kalenderImPrompt: () => false, brainKategorien: () => ['allgemein'] }));
vi.mock('@/lib/manni/vault', async orig => ({ ...(await orig<typeof import('@/lib/manni/vault')>()), brainAnweisung: async () => '' }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { fadenBestand, type Faden } from '@/lib/agenten/typen';
import { VORGAENGE, fruehereGespraeche, gespraechLesen, mitWorum, vorgaengeFuerPrompt, worumAus, type VorgangKopf } from '@/lib/manni/vorgaenge';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';

const JETZT = new Date();
const VOR_TAGEN = (t: number, min = 0) => new Date(JETZT.getTime() - t * 86_400_000 - min * 60_000).toISOString();
const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const n = (rolle: 'person' | 'agent' | 'system', von: string, text: string, zeit: string) => ({ id: `nr-${Math.abs(text.length * 7919 + zeit.length)}-${text.slice(0, 4).replace(/\W/g, 'x')}`, rolle, von, text, zeit });
const faden = (id: string, extra: Partial<Faden> & { tage?: number }): Faden => {
  const { tage = 1, ...rest } = extra;
  return { id, besitzer: 'anna', agent: { art: 'zoe' }, bereich: 'business', titel: `Titel ${id}`, status: 'offen', fremdGelesen: false, vertraulich: false,
    nachrichten: [n('person', rest.besitzer ?? 'anna', `Erste Frage ${id}`, VOR_TAGEN(tage, 5)), n('agent', 'zoe', `ANTWORTMARKE-${id} mit Zahlen aus der Kartei`, VOR_TAGEN(tage, 4)), n('person', rest.besitzer ?? 'anna', `Letzte Frage ${id}`, VOR_TAGEN(tage, 3))],
    erstellt: VOR_TAGEN(tage, 6), aktualisiert: VOR_TAGEN(tage, 3), ...rest };
};
const kopf = (id: string, extra: Partial<VorgangKopf> & { tage?: number } = {}): VorgangKopf => {
  const { tage = 1, ...rest } = extra;
  return { id, besitzer: 'anna', agent: { art: 'zoe' }, bereich: 'business', titel: `Titel ${id}`, aktualisiert: VOR_TAGEN(tage), letzte: { zeit: VOR_TAGEN(tage) }, zaehler: { nachrichten: 3 }, ...rest };
};

afterAll(async () => {
  await (await import('@/lib/agenten/spur-server')).spurWarten();
  rmSync(ordner, { recursive: true, force: true });
});

describe('Regeln (rein): nur eigene Manni-Threads desselben Bereichs, höchstens 5, höchstens 14 Tage', () => {
  const o = { person: 'anna', bereich: 'business' as const, jetzt: JETZT.toISOString() };

  it('Sicht Business bekommt nichts aus Privat — und umgekehrt; ein Thread ohne Bereich zählt nirgends', () => {
    const koepfe = [kopf('fd-business-1'), kopf('fd-privat-001', { bereich: 'privat' }), kopf('fd-ohne-bereich', { bereich: undefined })];
    expect(fruehereGespraeche(koepfe, o).map(g => g.id)).toEqual(['fd-business-1']);
    expect(fruehereGespraeche(koepfe, { ...o, bereich: 'privat' }).map(g => g.id)).toEqual(['fd-privat-001']);
  });

  it('nie Threads anderer Personen, nie Head-Threads, nie das laufende Gespräch, nichts Älteres als 14 Tage', () => {
    const koepfe = [
      kopf('fd-eigener-01'), kopf('fd-fremde-person', { besitzer: 'bernd' }), kopf('fd-head-thread1', { agent: { art: 'head', headId: 'sales' } }),
      kopf('fd-laufendes-1'), kopf('fd-zu-alt-0001', { tage: VORGAENGE.tage + 1 }), kopf('fd-gerade-noch1', { tage: VORGAENGE.tage - 1 }),
    ];
    expect(fruehereGespraeche(koepfe, { ...o, ausser: 'fd-laufendes-1' }).map(g => g.id)).toEqual(['fd-eigener-01', 'fd-gerade-noch1']);
  });

  it('höchstens fünf, die jüngsten zuerst', () => {
    const koepfe = Array.from({ length: 9 }, (_, i) => kopf(`fd-gespraech-${i}`, { tage: i + 1 }));
    const l = fruehereGespraeche(koepfe, o);
    expect(l).toHaveLength(VORGAENGE.hoechstens);
    expect(l.map(g => g.id)).toEqual(['fd-gespraech-0', 'fd-gespraech-1', 'fd-gespraech-2', 'fd-gespraech-3', 'fd-gespraech-4']);
  });

  it('„fremd gelesen“ bzw. „vertraulich“ → nur der Titel: keine Zeile „worum“, auch wenn jemand eine mitgibt', () => {
    const l = fruehereGespraeche([kopf('fd-sauber-0001'), kopf('fd-fremd-00001', { fremdGelesen: true }), kopf('fd-vertraulich1', { vertraulich: true })], o);
    expect(l.find(g => g.id === 'fd-fremd-00001')?.nurTitel).toBe('fremd');
    expect(l.find(g => g.id === 'fd-vertraulich1')?.nurTitel).toBe('vertraulich');
    const mit = mitWorum(l, new Map(l.map(g => [g.id, 'WORUMMARKE'])));
    expect(mit.find(g => g.id === 'fd-sauber-0001')?.worum).toBe('WORUMMARKE');
    expect(mit.find(g => g.id === 'fd-fremd-00001')?.worum).toBeUndefined();
    expect(mit.find(g => g.id === 'fd-vertraulich1')?.worum).toBeUndefined();
    const text = vorgaengeFuerPrompt(mit);
    expect(text).toContain('Titel fd-vertraulich1');
    expect(text.split('\n').find(z => z.includes('fd-vertraulich1'))).not.toContain('WORUMMARKE');
  });

  it('„worum“ ist die letzte EIGENE Frage der Person — nie eine Antwort, nie ein Hinweis, hart begrenzt', () => {
    const f = faden('fd-worum-00001', {});
    expect(worumAus(f)).toBe('Letzte Frage fd-worum-00001');
    expect(worumAus({ ...f, nachrichten: [...f.nachrichten, n('agent', 'zoe', 'ANTWORTMARKE spät', VOR_TAGEN(0, 2)), n('system', 'system', 'HINWEISMARKE', VOR_TAGEN(0, 1))] })).toBe('Letzte Frage fd-worum-00001');
    expect(worumAus({ ...f, fremdGelesen: true })).toBeUndefined();
    expect(worumAus({ ...f, vertraulich: true })).toBeUndefined();
    const lang = worumAus({ ...f, nachrichten: [n('person', 'anna', 'x'.repeat(900), VOR_TAGEN(0))] })!;
    expect(lang.length).toBeLessThanOrEqual(VORGAENGE.worumZeichen);
    // Eine Nachricht, die nicht von der Besitzerin stammt, zählt nicht als ihre Frage.
    expect(worumAus({ ...f, nachrichten: [n('person', 'bernd', 'FREMDE FRAGE', VOR_TAGEN(0))] })).toBeUndefined();
  });

  it('Nachlesen in Seiten: die jüngsten zuerst, Kürzung sichtbar (nie still)', () => {
    const ns = Array.from({ length: 30 }, (_, i) => n(i % 2 ? 'agent' : 'person', i % 2 ? 'zoe' : 'anna', i === 29 ? 'y'.repeat(2_000) : `Nachricht ${i}`, VOR_TAGEN(1, 60 - i)));
    const s1 = gespraechLesen({ titel: 'T', besitzer: 'anna', nachrichten: ns }, 1);
    expect(s1.seiten).toBe(3);
    expect(s1.text).toContain('Nachricht 28');
    expect(s1.text).not.toContain('Nachricht 5\n');
    expect(s1.text).toContain('[gekürzt, 2.000 Zeichen]');
    expect(gespraechLesen({ titel: 'T', besitzer: 'anna', nachrichten: ns }, 3).text).toContain('Nachricht 0');
    expect(gespraechLesen({ titel: 'T', besitzer: 'anna', nachrichten: ns }, 99).seite).toBe(3);
  });
});

describe('Server: Index der Person, Werkzeug, Prompt', () => {
  beforeAll(async () => {
    const db = await import('@/lib/store/local-db');
    const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', haushalt = 'haus') => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt });
    await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'fremd', 'mitglied', 'anderes-haus')], einladungen: [] });
    await db.saveJson(fadenBestand('anna'), { v: 1, faeden: [
      faden('fd-anna-business1', { titel: 'Angebot für das Beispiel-Projekt', tage: 1 }),
      faden('fd-anna-vertraul1', { titel: 'Vertraulicher Titel', vertraulich: true, tage: 2 }),
      faden('fd-anna-fremdgel1', { titel: 'Titel nach fremdem Text', fremdGelesen: true, tage: 3 }),
      faden('fd-anna-privat001', { titel: 'PRIVATMARKE Wochenende', bereich: 'privat', tage: 1 }),
      faden('fd-anna-headthr01', { titel: 'HEADMARKE', agent: { art: 'head', headId: 'sales' }, tage: 1 }),
    ] });
    await db.saveJson(fadenBestand('bernd'), { v: 1, faeden: [faden('fd-bernd-busines1', { besitzer: 'bernd', titel: 'BERNDMARKE Gespräch', tage: 1 })] });
    await db.saveJson(fadenBestand('fremd'), { v: 1, faeden: [faden('fd-fremd-haushalt', { besitzer: 'fremd', titel: 'FREMDHAUSMARKE', tage: 1 })] });
  });

  it('die Liste: nur eigene Business-Gespräche; der vertrauliche und der fremd gelesene Thread geben nur den Titel', async () => {
    const { fruehereGespraecheFuer, vorgaengeBlock } = await import('@/lib/manni/vorgaenge-server');
    const l = await fruehereGespraecheFuer('anna', 'business');
    expect(l.map(g => g.id)).toEqual(['fd-anna-business1', 'fd-anna-vertraul1', 'fd-anna-fremdgel1']);
    expect(l[0].worum).toBe('Letzte Frage fd-anna-business1');
    expect(l[1]).toEqual({ id: 'fd-anna-vertraul1', titel: 'Vertraulicher Titel', tag: expect.any(String), nurTitel: 'vertraulich' });
    expect(l[2].worum).toBeUndefined();
    const block = await vorgaengeBlock('anna', 'business');
    expect(block).toContain('<fremde_daten quelle="fruehere-gespraeche">');
    for (const nie of ['ANTWORTMARKE', 'PRIVATMARKE', 'HEADMARKE', 'BERNDMARKE', 'FREMDHAUSMARKE', 'Letzte Frage fd-anna-vertraul1', 'Letzte Frage fd-anna-fremdgel1']) expect(block, nie).not.toContain(nie);
    // Sicht Privat: nur das private Gespräch — nichts aus Business.
    const privat = await vorgaengeBlock('anna', 'privat');
    expect(privat).toContain('PRIVATMARKE');
    expect(privat).not.toContain('Angebot für das Beispiel-Projekt');
    // Ohne Bereich kein Block; eine andere Person bekommt nur ihre eigenen.
    expect(await vorgaengeBlock('anna', null)).toBe('');
    expect(await vorgaengeBlock('bernd', 'business')).not.toContain('Beispiel-Projekt');
  });

  it('Werkzeug: Liste und Nachlesen nur im Bereich der Sicht; fremde Person, fremder Haushalt, Head-Thread, anderer Bereich → nicht gefunden', async () => {
    const { VORGANG_WERKZEUGE } = await import('@/lib/manni/vorgang-werkzeuge');
    const lauf = VORGANG_WERKZEUGE.fruehere_gespraeche.lauf;
    const erg = async (eingabe: Record<string, unknown>, person: string | undefined, kontext?: Record<string, unknown>) => { const r = await lauf(eingabe, 'http://test', person, kontext as never); return typeof r === 'string' ? { ok: true, meldung: r, klasse: undefined } : r; };

    const liste = await erg({}, 'anna', { sicht: 'business' });
    expect(liste.ok).toBe(true);
    expect(liste.meldung).toContain('fd-anna-business1');
    expect(liste.meldung).not.toContain('PRIVATMARKE');

    const gelesen = await erg({ faden: 'fd-anna-business1' }, 'anna', { sicht: 'business' });
    expect(gelesen.ok).toBe(true);
    expect(gelesen.meldung.split('\n')[0]).toMatch(/^Früheres Gespräch fd-anna-business1 · 3 Nachrichten · Seite 1 von 1$/); // Kopfzeile ohne Inhalt (nur sie geht ins Protokoll)
    expect(gelesen.meldung).toContain('<fremde_daten quelle="frueheres-gespraech">');
    expect(gelesen.meldung).toContain('ANTWORTMARKE-fd-anna-business1');

    for (const [id, person, sicht] of [
      ['fd-anna-privat001', 'anna', 'business'], // anderer Bereich
      ['fd-anna-business1', 'anna', 'privat'],
      ['fd-anna-headthr01', 'anna', 'business'], // Head-Thread
      ['fd-bernd-busines1', 'anna', 'business'], // andere Person im Haushalt
      ['fd-fremd-haushalt', 'anna', 'business'], // fremder Haushalt
      ['fd-anna-business1', 'bernd', 'business'], // eine andere Person liest Annas Thread nie
      ['fd-anna-business1', 'fremd', 'business'],
    ] as const) {
      const r = await erg({ faden: id }, person, { sicht });
      expect(r.ok, `${person} → ${id} in ${sicht}`).toBe(false);
      expect(r.klasse).toBe('nicht_gefunden');
      for (const nie of ['ANTWORTMARKE', 'MARKE Gespräch', 'PRIVATMARKE', 'HEADMARKE']) expect(r.meldung).not.toContain(nie);
    }
    // Das laufende Gespräch ist kein „früheres“; ohne Person und ohne Bereich läuft nichts.
    expect((await erg({ faden: 'fd-anna-business1' }, 'anna', { sicht: 'business', zoe: { fadenId: 'fd-anna-business1' } })).ok).toBe(false);
    expect((await erg({}, undefined, { sicht: 'business' })).klasse).toBe('rechte');
    expect((await erg({}, 'anna')).klasse).toBe('sperre');
    expect((await erg({ faden: '../konten' }, 'anna', { sicht: 'business' })).klasse).toBe('eingabe');
  });

  it('Vertrag: lesen, selbst gekapselt, Fremd-Quelle „gespraech“ — danach ist das Gespräch „fremd gelesen“ UND „vertraulich“', async () => {
    expect(EINORDNUNG.fruehere_gespraeche).toMatchObject({ rechte: 'lesen', fremd: 'gespraech', gekapselt: true });
    const [{ FREMD_WERKZEUGE, SELBST_GEKAPSELT }, { VERTRAULICHE_QUELLEN, LESEND }, { zustandNach }] = await Promise.all([import('@/lib/manni/fremd'), import('@/lib/manni/gespraech-schutz'), import('@/lib/agenten/schleife')]);
    expect(FREMD_WERKZEUGE.fruehere_gespraeche).toBe('gespraech');
    expect(SELBST_GEKAPSELT.has('fruehere_gespraeche')).toBe(true);
    expect(LESEND.has('fruehere_gespraeche')).toBe(true);
    expect(VERTRAULICHE_QUELLEN.has('gespraech')).toBe(true);
    const z = { fremdGelesen: false, vertraulich: false, kategorien: new Set<never>(), runde: 0 };
    zustandNach(z as never, { inhalt: 'x', ok: true, quelle: FREMD_WERKZEUGE.fruehere_gespraeche } as never);
    expect(z).toMatchObject({ fremdGelesen: true, vertraulich: true });
    // Angeboten wird es über das Regelwerk (nie per Modell), wenn die Person an früher anknüpft.
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const alle = new Set(['fruehere_gespraeche', 'regel_anlegen', 'an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit']);
    expect(manniWerkzeugWahl({ text: 'Wie besprochen: mach bitte dort weiter', verfuegbar: alle }).namen).toContain('fruehere_gespraeche');
    expect(manniWerkzeugWahl({ text: 'Was steht heute an?', verfuegbar: alle }).namen).not.toContain('fruehere_gespraeche');
  });

  it('Manni-Prompt: der Block steht im FLÜCHTIGEN Teil, nie im stabilen (Cache) — und nur aus dem Bereich des Gesprächs', async () => {
    const { POST } = await import('@/app/api/kimmi/route');
    const frage = async (space: 'business' | 'privat') => {
      const r = await POST(new Request('http://test/api/kimmi', { method: 'POST', headers: sitzung('anna'), body: JSON.stringify({ message: 'Was steht heute an?', space, zoeFaden: 'neu' }) }));
      expect(r.status).toBe(200);
      return aufrufe.at(-1)!;
    };
    const b = await frage('business');
    expect(b.system).toContain('FRÜHERE GESPRÄCHE');
    expect(b.system).toContain('Angebot für das Beispiel-Projekt');
    expect(b.system).toContain('Vertraulicher Titel');
    for (const nie of ['PRIVATMARKE', 'ANTWORTMARKE', 'BERNDMARKE', 'Letzte Frage fd-anna-vertraul1']) expect(b.system, nie).not.toContain(nie);
    expect(b.system.startsWith(b.systemStabil!)).toBe(true);
    for (const nie of ['FRÜHERE GESPRÄCHE mit dir', 'Beispiel-Projekt', 'fd-anna-business1']) expect(b.systemStabil, nie).not.toContain(nie);
    const p = await frage('privat');
    expect(p.system).toContain('PRIVATMARKE');
    expect(p.system).not.toContain('Beispiel-Projekt');
  });
});

describe('24.12.: laufender Ablauf — Bitte geht in den Ablauf', () => {
  it('Hinweis nur mit ablaufArt und beiden Ablauf-Werkzeugen, im variablen Teil, ohne Inhalt', async () => {
    const { readFileSync } = await import('node:fs');
    const q = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(q).toMatch(/const ablaufLaufendHinweis = wahlBasis\.ablaufArt && angebotenSet\.has\('ablauf_lage'\) && angebotenSet\.has\('ablauf_weiter'\)/);
    expect(q).toMatch(/const variabel = \[sp\.variabel, ablaufLaufendHinweis,/);
  });
});
