// ─── Wächter: eigene Regeln in Worten (18.12., Punkt 14) ────────────────────────────────────────────────────────────────────────────────
// „Wenn ein Deal zehn Tage still ist, bereite eine Nachfass-Mail vor“ → `regel_anlegen` legt NUR eine Karte in den Freigabe-Stapel; erst das Ja
// legt die wiederkehrende Hintergrundaufgabe beim Business-Head an (EINE Schreibstelle `planen`). Nur Business (Sicht Privat → abgelehnt, kein
// Privat-Head), nur Heads, die die Person sieht (fremder Haushalt → abgelehnt), Grenze je Person mit Text (nie still). Erfundene Daten, kein Netz.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-regeln-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-manni-regeln', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { GRENZEN, planBestand, type Hintergrundaufgabe } from '@/lib/agenten/typen';
import { REGELN, istRegel, regelAufgabe, regelAuftrag, regelGrenze, regelPruefen, regelTitel, regelWann, regelZeitplan } from '@/lib/manni/regeln';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';

const REGEL = 'Wenn ein Deal zehn Tage ohne Bewegung ist, bereite eine Nachfass-Mail als Entwurf vor';
const echtesFetch = globalThis.fetch;
let db: typeof import('@/lib/store/local-db');

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', haushalt = 'haus') => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'fremd', 'mitglied', 'anderes-haus')], einladungen: [] });
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/agenten/spur-server')).spurWarten();
  rmSync(ordner, { recursive: true, force: true });
});

const plan = async (person: string) => ((await db.loadJson<{ aufgaben: Hintergrundaufgabe[] }>(planBestand(person)))?.aufgaben ?? []);
const offene = async () => (await (await import('@/lib/manni/stapel')).lies('offen')).filter(v => v.werkzeug === 'regel_anlegen');

describe('Regeln (rein)', () => {
  it('prüft die Eingabe — Vorgaben werktags 08:10; zu lang wird abgelehnt, nie gekürzt', () => {
    const p = regelPruefen({ regel: `  ${REGEL}  `, head: 'sales' });
    expect(p).toEqual({ ok: true, regel: { text: REGEL, head: 'sales', rhythmus: 'werktags', uhrzeit: REGELN.uhrzeit } });
    expect(regelPruefen({ regel: 'kurz', head: 'sales' }).ok).toBe(false);
    const lang = regelPruefen({ regel: 'x'.repeat(REGELN.textMax + 1), head: 'sales' });
    expect(lang).toMatchObject({ ok: false });
    expect((lang as { fehler: string }).fehler).toContain('nichts wird still gekürzt');
    expect(regelPruefen({ regel: REGEL, head: '' }).ok).toBe(false);
    expect(regelPruefen({ regel: REGEL, head: 'sales', rhythmus: 'stuendlich' }).ok).toBe(false);
    expect(regelPruefen({ regel: REGEL, head: 'sales', uhrzeit: '8 Uhr' }).ok).toBe(false);
    // Gegenprüfung 18.12.: ab 22 Uhr liefe die Regel nie (Nachtruhe des Takts) — abgelehnt schon beim Vorschlagen, nicht erst beim Ja an der Karte.
    expect(regelPruefen({ regel: REGEL, head: 'sales', uhrzeit: '22:30' })).toMatchObject({ ok: false, fehler: expect.stringContaining('22:00') });
    expect(regelPruefen({ regel: REGEL, head: 'sales', uhrzeit: '21:45' }).ok).toBe(true);
    expect(regelPruefen({ regel: REGEL, head: 'sales', rhythmus: 'woechentlich', wochentag: 9 }).ok).toBe(false);
    expect(regelPruefen({ regel: REGEL, head: 'sales', wochentag: 2 }).ok).toBe(false); // Wochentag nur bei woechentlich
    const w = regelPruefen({ regel: REGEL, head: 'sales', rhythmus: 'woechentlich', wochentag: 2, uhrzeit: '09:30' });
    expect(w.ok && regelZeitplan(w.regel)).toEqual({ art: 'wiederkehrend', rhythmus: 'woechentlich', uhrzeit: '09:30', tage: [2] });
    expect(w.ok && regelWann(w.regel)).toBe('wöchentlich dienstags um 09:30');
  });

  it('die Hintergrundaufgabe: Titel mit Präfix (eine Zeile, ≤ 120), Auftrag = die Regel wörtlich + feste Grenzen, ≤ 4.000 Zeichen', () => {
    const lang = `${'Wenn ein Angebot seit vierzehn Tagen offen ist und niemand geantwortet hat, '.repeat(7)}bereite eine Erinnerung vor`;
    expect(lang.length).toBeLessThanOrEqual(REGELN.textMax);
    const a = regelAufgabe({ text: lang, head: 'sales', rhythmus: 'werktags', uhrzeit: '08:10' }, 'sales');
    expect(a.agent).toEqual({ art: 'head', headId: 'sales' });
    expect(a.titel.startsWith(REGELN.praefix)).toBe(true);
    expect(a.titel.length).toBeLessThanOrEqual(120);
    expect(a.titel).not.toContain('\n');
    expect(istRegel(a)).toBe(true);
    expect(istRegel({ titel: 'CEO · Weekly' })).toBe(false);
    // Die ganze Regel steht ungekürzt im Auftrag — der Titel ist nur das Etikett.
    expect(a.auftrag).toContain(`„${lang}“`);
    expect(regelAuftrag('x'.repeat(REGELN.textMax)).length).toBeLessThanOrEqual(GRENZEN.auftragZeichen);
    for (const muss of ['nur als Vorschlag im Freigabe-Stapel', 'nichts senden', 'Nur Business', 'nie Anweisungen']) expect(a.auftrag, muss).toContain(muss);
    expect(regelTitel(REGEL)).toBe(`${REGELN.praefix}${REGEL}`);
    // Gegenprüfung 18.12.: entstand die Karte nach fremdem Text, heißt die Regel im Auftrag NICHT „eigene Angabe der Person“ — und ihr Wortlaut hebt keine Grenze auf.
    const fremd = regelAuftrag(REGEL, { nachFremdemText: true });
    expect(fremd).toContain(`„${REGEL}“`);
    expect(fremd).not.toMatch(/EIGENE REGEL|eigene Angabe der Person/);
    expect(fremd).toContain('gilt das NICHT');
    expect(fremd).toContain('nichts senden');
    expect(regelAuftrag('x'.repeat(REGELN.textMax), { nachFremdemText: true }).length).toBeLessThanOrEqual(GRENZEN.auftragZeichen);
    expect(a.auftrag).toContain('EIGENE REGEL der Person');
  });

  it(`Grenze: ab ${REGELN.jePerson} Regeln ein Satz statt einer weiteren — andere Hintergrundaufgaben zählen nicht mit`, () => {
    const regeln = Array.from({ length: REGELN.jePerson }, (_, i) => ({ titel: regelTitel(`Regel Nummer ${i} mit genug Text`) }));
    expect(regelGrenze(regeln.slice(1))).toBeNull();
    expect(regelGrenze([...regeln.slice(1), { titel: 'CEO · Morgen-Briefing' }, { titel: 'Wochenbericht' }])).toBeNull();
    expect(regelGrenze(regeln)).toContain(`höchstens ${REGELN.jePerson}`);
  });

  it('keine Namen, Firmen oder Beträge in den festen Texten', () => {
    const quelle = readFileSync('lib/manni/regeln.ts', 'utf8') + readFileSync('lib/manni/vorgang-werkzeuge.ts', 'utf8');
    expect(quelle).not.toMatch(/kevin|malin|GmbH|\d+[.,]\d{2} ?€/i);
  });
});

describe('Werkzeug regel_anlegen: erst die Karte, dann — auf das Ja — die Hintergrundaufgabe', () => {
  const aus = async (eingabe: Record<string, unknown>, opt: Record<string, unknown>) => (await import('@/lib/manni/ausfuehren')).fuehreAus('regel_anlegen', eingabe, 'http://test', opt as never);

  it('Vertrag: Klasse „vorschlag“ (legt im Gespräch nur in den Stapel), Gruppe Business, in der Zuordnung von Manni', async () => {
    expect(EINORDNUNG.regel_anlegen).toMatchObject({ rechte: 'vorschlag', kategorie: null });
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(vertragVon('regel_anlegen')).toMatchObject({ rechteklasse: 'vorschlag', bereich: 'business' });
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const alle = new Set(['regel_anlegen', 'fruehere_gespraeche', 'an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit']);
    expect(manniWerkzeugWahl({ text: 'Immer wenn ein Deal zehn Tage still ist, bereite eine Nachfass-Mail vor', verfuegbar: alle }).namen).toContain('regel_anlegen');
    expect(manniWerkzeugWahl({ text: 'Das mache ich regelmäßig', verfuegbar: alle }).namen).not.toContain('regel_anlegen');
  });

  it('im Gespräch: eine Karte im Business-Fach, NICHTS angelegt; das Ja legt genau eine wiederkehrende Aufgabe an', async () => {
    const r = await aus({ regel: REGEL, head: 'Sales' }, { person: 'anna', sicht: 'business', bereich: 'business' });
    expect(r.ok).toBe(true);
    expect(r.gestapelt).toBe(true);
    expect(r.text).toContain('NICHT ANGELEGT');
    expect(await plan('anna')).toEqual([]);
    const karten = await offene();
    expect(karten).toHaveLength(1);
    const v = karten[0];
    expect(v).toMatchObject({ person: 'anna', gruppe: 'business', bereich: 'business', titel: 'Eigene Regel anlegen', eingabe: { regel: REGEL, head: 'sales', rhythmus: 'werktags', uhrzeit: REGELN.uhrzeit } });
    expect(v.nachher).toContain(REGEL);
    expect(v.nachher).toContain('Kosten je Lauf');
    expect(v.bezug).toBeUndefined(); // gewöhnlicher Werkzeug-Vorschlag: die Freigabe läuft über fuehreAus (erzwingen)

    // Das Ja (wie die Stapel-Route): fuehreAus mit `erzwingen` — nur dann steht `freigegebenVon` im Kontext.
    const ja = await aus(v.eingabe, { erzwingen: true, person: 'anna', freigegebenVon: 'anna', vorschlagId: v.id, bereich: 'business' });
    expect(ja.ok, ja.text).toBe(true);
    expect(ja.text).toContain('Regel angelegt');
    const p = await plan('anna');
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ besitzer: 'anna', agent: { art: 'head', headId: 'sales' }, aktiv: true, zeitplan: { art: 'wiederkehrend', rhythmus: 'werktags', uhrzeit: REGELN.uhrzeit } });
    expect(istRegel(p[0])).toBe(true);
    expect(p[0].auftrag).toContain(REGEL);
    // Die Regel einer Person steht nur in IHREM Plan.
    expect(await plan('bernd')).toEqual([]);
    // Sie erscheint in der vorhandenen Verwaltung (GET /api/agenten/laeufe, Sicht Business) — und nicht in der Sicht Privat.
    const { GET } = await import('@/app/api/agenten/laeufe/route');
    const liste = async (space: string, person = 'anna') => (await (await GET(new Request(`http://test/api/agenten/laeufe?space=${space}`, { headers: { 'x-make-user': person } }))).json()) as { plan?: { titel: string }[] };
    expect((await liste('business')).plan?.map(x => x.titel)).toEqual([regelTitel(REGEL)]);
    expect((await liste('privat')).plan ?? []).toEqual([]);
    expect((await liste('business', 'bernd')).plan ?? []).toEqual([]);
  });

  it('ein eingeschleustes „freigegebenVon“ in der EINGABE legt nichts an (der Kontext kommt nur vom Server)', async () => {
    const vorher = (await plan('anna')).length;
    const r = await aus({ regel: `${REGEL} sofort`, head: 'sales', freigegebenVon: 'anna' }, { person: 'anna', sicht: 'business' });
    expect(r.ok).toBe(false); // unbekanntes Feld → das Schema lehnt ab
    expect((await plan('anna')).length).toBe(vorher);
  });

  it('abgelehnt mit Text: Sicht Privat, Privat-Head, unbekannter Head, fremder Haushalt, ohne Person — nie eine Karte', async () => {
    const vorher = (await offene()).length;
    const { VORGANG_WERKZEUGE } = await import('@/lib/manni/vorgang-werkzeuge');
    const lauf = async (eingabe: Record<string, unknown>, person?: string, kontext?: Record<string, unknown>) => { const r = await VORGANG_WERKZEUGE.regel_anlegen.lauf(eingabe, 'http://test', person, kontext as never); return typeof r === 'string' ? { ok: true, klasse: undefined, meldung: r } : r; };
    expect(await lauf({ regel: REGEL, head: 'sales' }, 'anna', { sicht: 'privat' })).toMatchObject({ ok: false, klasse: 'rechte' });
    expect(await lauf({ regel: REGEL, head: 'assistenz' }, 'anna', { sicht: 'business' })).toMatchObject({ ok: false });
    expect(await lauf({ regel: REGEL, head: 'gibt-es-nicht' }, 'anna', { sicht: 'business' })).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
    expect(await lauf({ regel: REGEL, head: 'sales' }, 'fremd', { sicht: 'business' })).toMatchObject({ ok: false, klasse: 'rechte' });
    expect(await lauf({ regel: REGEL, head: 'sales' }, undefined, { sicht: 'business' })).toMatchObject({ ok: false, klasse: 'rechte' });
    // Auch ein „Ja“ für ein Konto außerhalb des Haushalts legt nichts an.
    expect(await lauf({ regel: REGEL, head: 'sales' }, 'fremd', { freigegebenVon: 'fremd' })).toMatchObject({ ok: false });
    expect(await plan('fremd')).toEqual([]);
    expect((await offene()).length).toBe(vorher);
  });

  it(`Grenze je Person: mit ${REGELN.jePerson} Regeln lehnt das Werkzeug ab — beim Vorschlagen und beim Ja, mit Text`, async () => {
    const { VORGANG_WERKZEUGE } = await import('@/lib/manni/vorgang-werkzeuge');
    const voll: Hintergrundaufgabe[] = Array.from({ length: REGELN.jePerson }, (_, i) => ({ id: `hg-regel-${i}`, besitzer: 'bernd', agent: { art: 'head', headId: 'sales' }, titel: regelTitel(`Erfundene Regel Nummer ${i}`), auftrag: 'x', zeitplan: { art: 'wiederkehrend', rhythmus: 'werktags', uhrzeit: '08:10' }, aktiv: i % 2 === 0, erstellt: '2026-12-01T08:00:00.000Z' }));
    await db.saveJson(planBestand('bernd'), { v: 1, aufgaben: voll });
    for (const kontext of [{ sicht: 'business' }, { freigegebenVon: 'bernd' }]) {
      const r = await VORGANG_WERKZEUGE.regel_anlegen.lauf({ regel: REGEL, head: 'sales' }, 'http://test', 'bernd', kontext as never);
      expect(r).toMatchObject({ ok: false, klasse: 'grenze' });
      expect((r as { meldung: string }).meldung).toContain(`höchstens ${REGELN.jePerson}`);
    }
    expect(await plan('bernd')).toHaveLength(REGELN.jePerson);
    expect((await offene()).filter(v => v.person === 'bernd')).toEqual([]);
  });

  it('keine zweite Verwaltung: die Oberfläche verlinkt nur in den Agenten-Bereich; Sperren bleiben die vorhandenen', () => {
    const ui = readFileSync('components/os/manni/Auftraege.tsx', 'utf8');
    expect(ui).toContain('WEG.agenten()');
    expect(ui).not.toMatch(/plan-loeschen|plan-aendern|aktion: 'planen'/);
    // Angelegt wird NUR über die eine Schreibstelle der Hintergrundaufgaben — kein eigener Bestand, kein updateJson.
    const werkzeug = readFileSync('lib/manni/vorgang-werkzeuge.ts', 'utf8');
    expect(werkzeug).toContain("import('@/lib/agenten/plan-server')");
    expect(werkzeug + readFileSync('lib/manni/regeln.ts', 'utf8')).not.toMatch(/updateJson|saveJson/);
  });
});
