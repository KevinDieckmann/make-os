// ─── Manni: Meeting-Protokolle von selbst auswerten (23.12.) — Regeln + Lauf im Takt ────────────────────────────────────────────────────
// Erfundene Kennungen, alles im Speicher. Wächter:
//   · nur EIGENE (von), reife, junge, offene Protokolle — höchstens zwei je Lauf, idempotent über den Merker
//   · fail-closed: privat, unlesbar, Not-Aus, Budget → kein Aufruf; Hintergrund-KI der Person aus → kein Aufruf, kein Merker
//   · nur Business-Personen im Haushalt der Inhaber; Ergebnis „vorübergehend“ wird wiederholt (höchstens drei Mal), Rückfragen nie
//   · Glocke neutral (ohne Inhalt) nur, wenn Karten liegen; nichts wird gesendet (der Lauf kennt keinen Versandweg)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MEETING_AUTOMATIK, aufraeumen, eintragNach, erledigt, ergebnisArt, meetingKandidaten, type AutomatikDatei } from '@/lib/manni/meeting-automatik';

const { HEUTE, TEXT, z } = vi.hoisted(() => ({
  HEUTE: '2026-12-22', TEXT: 'x'.repeat(200),
  z: {
    instanz: 'business', lesbar: true, notAus: false, budget: false,
    konten: [] as { id: string; speicher: string; rolle: string; haushalt?: string; angelegt: string }[],
    sicht: {} as Record<string, { imHaushalt: boolean; business: boolean; operativ: boolean }>,
    schalter: {} as Record<string, { hintergrund: boolean; bereiche: { crm: boolean } }>,
    db: {} as Record<string, unknown>,
    aufrufe: [] as { person: string; meeting: string }[],
    antwort: { ok: true, karten: 2, einwaende: [] as string[], meldung: 'ok' } as { ok: boolean; karten: number; einwaende: string[]; meldung: string; klasse?: string },
    meldungen: [] as { an: string; art: string; titel: string; link: string }[],
  },
}));

describe('Regeln (rein)', () => {
  const m = (id: string, extra: Record<string, unknown> = {}) => ({ id, datum: '2026-12-21', terminId: `t-${id}`, transcript: TEXT, von: 'p-a', ...extra });
  const leer: AutomatikDatei = { eintraege: {} };
  it('nur eigene, reife, junge, offene Protokolle — älteste zuerst, höchstens jeLauf', () => {
    const liste = [
      m('mt-1', { datum: '2026-12-20' }), m('mt-2'), m('mt-3', { datum: '2026-12-22' }),
      m('mt-alt', { datum: '2026-12-10' }), m('mt-zukunft', { datum: '2026-12-23' }), m('mt-ohne-termin', { terminId: undefined }),
      m('mt-kurz', { transcript: 'kurz' }), m('mt-fremd', { von: 'p-b' }), m('mt-altbestand', { von: undefined }),
    ];
    expect(meetingKandidaten(liste, leer, new Set(['p-a']), HEUTE).map(k => k.id)).toEqual(['mt-1', 'mt-2']);
    expect(MEETING_AUTOMATIK.jeLauf).toBe(2);
    // erledigt → nicht mehr; Fehler bis drei Versuche → noch einmal
    const d: AutomatikDatei = { eintraege: { 'mt-1': eintragNach(undefined, 'karten', `${HEUTE}T08:00:00Z`, { karten: 2 }), 'mt-2': eintragNach(undefined, 'fehler', `${HEUTE}T08:00:00Z`) } };
    expect(meetingKandidaten(liste, d, new Set(['p-a']), HEUTE).map(k => k.id)).toEqual(['mt-2', 'mt-3']);
    let e = eintragNach(undefined, 'fehler', 'a');
    e = eintragNach(e, 'fehler', 'b'); expect(erledigt(e)).toBe(false);
    e = eintragNach(e, 'fehler', 'c'); expect(erledigt(e)).toBe(true);
    expect(erledigt(eintragNach(undefined, 'uebersprungen', 'a', { grund: 'eingabe' }))).toBe(true);
  });
  it('Ergebnis-Art: Karten · nichts · vorübergehend → Fehler · Sperre/Rückfrage → übersprungen; Merker laufen ab', () => {
    expect(ergebnisArt({ ok: true, karten: 3 })).toBe('karten');
    expect(ergebnisArt({ ok: true, karten: 0 })).toBe('nichts');
    expect(ergebnisArt({ ok: false, karten: 0, klasse: 'voruebergehend' })).toBe('fehler');
    expect(ergebnisArt({ ok: false, karten: 0, klasse: 'eingabe' })).toBe('uebersprungen');
    expect(ergebnisArt({ ok: false, karten: 0, klasse: 'sperre' })).toBe('uebersprungen');
    const d = aufraeumen({ eintraege: { alt: { am: '2026-10-01T00:00:00Z', ergebnis: 'karten', versuche: 1 }, neu: { am: `${HEUTE}T00:00:00Z`, ergebnis: 'nichts', versuche: 1 } } }, HEUTE);
    expect(Object.keys(d.eintraege)).toEqual(['neu']);
  });
});

// ── Lauf im Takt mit Attrappen ─────────────────────────────────────────────────────────────────────────────────────────────────────────
vi.mock('@/lib/instanz/art', () => ({ instanzArt: () => z.instanz }));
vi.mock('@/lib/agenten/einstellung', () => ({ agentenEinstellungLesbar: async () => z.lesbar }));
vi.mock('@/lib/zugang/konten', () => ({ ladeKonten: async () => ({ konten: z.konten }) }));
vi.mock('@/lib/zugang/konto-sicht-server', () => ({ kontoSicht: async (p: string) => z.sicht[p] ?? null }));
vi.mock('@/lib/ki/tor', () => ({ budgetSperre: async () => z.budget }));
vi.mock('@/lib/datenschutz/ki-einstellungen', () => ({ kiSchalterFuer: async (p: string) => z.schalter[p] ?? { hintergrund: false, bereiche: { crm: true } } }));
vi.mock('@/lib/zeit', async orig => ({ ...(await orig<object>()), localDay: () => HEUTE }));
vi.mock('@/lib/store/local-db', () => ({
  loadJson: async (n: string) => (n.startsWith('agenten-einstellung--') ? { notAus: z.notAus } : (z.db[n] ?? null)),
  updateJson: async (n: string, f: (c: unknown) => unknown) => { z.db[n] = f(z.db[n] ?? null); return z.db[n]; },
}));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async (m: { an: string; art: string; titel: string; link: string }) => { z.meldungen.push(m); } }));
vi.mock('@/lib/manni/gespraech-auswerten-server', () => ({
  gespraechImHintergrundAuswerten: async (person: string, meeting: string) => { z.aufrufe.push({ person, meeting }); return z.antwort; },
}));

const lauf = async () => (await import('@/lib/manni/meeting-automatik-server')).meetingAuswertungImTakt({ sofort: true, origin: 'http://test' });
const konto = (id: string, speicher: string, rolle: string, haushalt = 'h1') => ({ id, speicher, rolle, haushalt, angelegt: '2026-01-01' });

beforeEach(() => {
  Object.assign(z, { instanz: 'business', lesbar: true, notAus: false, budget: false, aufrufe: [], meldungen: [], antwort: { ok: true, karten: 2, einwaende: [], meldung: 'ok' } });
  z.konten = [konto('k1', 'p-a', 'inhaber'), konto('k2', 'p-b', 'mitglied'), konto('k3', 'p-fremd', 'inhaber', 'h2')];
  z.sicht = { 'p-a': { imHaushalt: true, business: true, operativ: false }, 'p-b': { imHaushalt: true, business: false, operativ: false } };
  z.schalter = { 'p-a': { hintergrund: true, bereiche: { crm: true } }, 'p-b': { hintergrund: true, bereiche: { crm: true } } };
  z.db = { meetings: { meetings: [
    { id: 'mt-1', datum: '2026-12-21', terminId: 't-1', transcript: TEXT, von: 'p-a' },
    { id: 'mt-b', datum: '2026-12-21', terminId: 't-b', transcript: TEXT, von: 'p-b' },
    { id: 'mt-fremd', datum: '2026-12-21', terminId: 't-f', transcript: TEXT, von: 'p-fremd' },
    { id: 'mt-alt', datum: '2026-12-21', terminId: 't-alt', transcript: TEXT },
  ] } };
});

describe('Lauf im Takt', () => {
  it('wertet nur das eigene Protokoll der Business-Person aus — einmal; Glocke neutral', async () => {
    const b = await lauf();
    expect(b).toMatchObject({ gelaufen: true, ausgewertet: 1, karten: 2 });
    expect(z.aufrufe).toEqual([{ person: 'p-a', meeting: 'mt-1' }]);
    expect(z.meldungen).toHaveLength(1);
    expect(z.meldungen[0]).toMatchObject({ an: 'p-a', art: 'zoe' });
    expect(z.meldungen[0].titel).toBe('Gespräch ausgewertet · 2 Vorschläge zum Freigeben');
    expect((z.db['meeting-auswertung--h1'] as AutomatikDatei).eintraege['mt-1']).toMatchObject({ ergebnis: 'karten', karten: 2, versuche: 1 });
    // zweiter Lauf: nichts mehr
    expect(await lauf()).toMatchObject({ ausgewertet: 0 });
    expect(z.aufrufe).toHaveLength(1);
  });
  it('fail-closed: privat, unlesbar, Not-Aus, Budget → kein Aufruf', async () => {
    for (const [k, v] of [['instanz', 'privat'], ['lesbar', false], ['notAus', true], ['budget', true]] as const) {
      Object.assign(z, { instanz: 'business', lesbar: true, notAus: false, budget: false, [k]: v });
      expect((await lauf()).gelaufen).toBe(false);
    }
    expect(z.aufrufe).toHaveLength(0);
  });
  it('Hintergrund-KI bzw. KI-Bereich Markttraktion aus → kein Aufruf, kein Merker (läuft nach dem Einschalten)', async () => {
    z.schalter['p-a'] = { hintergrund: false, bereiche: { crm: true } };
    expect(await lauf()).toMatchObject({ uebersprungen: 1, ausgewertet: 0 });
    z.schalter['p-a'] = { hintergrund: true, bereiche: { crm: false } };
    expect(await lauf()).toMatchObject({ uebersprungen: 1 });
    expect(z.aufrufe).toHaveLength(0);
    expect(z.db['meeting-auswertung--h1']).toBeUndefined();
    z.schalter['p-a'] = { hintergrund: true, bereiche: { crm: true } };
    expect(await lauf()).toMatchObject({ ausgewertet: 1 });
  });
  it('vorübergehend → noch einmal (höchstens drei Versuche); Rückfrage/Art. 18 → nie wieder; keine Glocke ohne Karten', async () => {
    z.antwort = { ok: false, karten: 0, einwaende: [], meldung: 'kurz weg', klasse: 'voruebergehend' };
    await lauf(); await lauf(); await lauf(); await lauf();
    expect(z.aufrufe).toHaveLength(3);
    expect(z.meldungen).toHaveLength(0);
    z.db['meeting-auswertung--h1'] = { eintraege: {} };
    z.aufrufe = [];
    z.antwort = { ok: false, karten: 0, einwaende: [], meldung: 'Rückfrage nötig', klasse: 'eingabe' };
    await lauf(); await lauf();
    expect(z.aufrufe).toHaveLength(1);
    expect((z.db['meeting-auswertung--h1'] as AutomatikDatei).eintraege['mt-1']).toMatchObject({ ergebnis: 'uebersprungen', grund: 'eingabe' });
  });
  it('Quelltext: kein Versandweg, kein eigener Modellaufruf; Takt-Job nur Business; Bestand im Register', () => {
    const quelle = readFileSync(join(process.cwd(), 'lib/manni/meeting-automatik-server.ts'), 'utf8');
    expect(quelle).not.toMatch(/inboxSenden|askText|sendeAnPerson|telegram/i);
    expect(readFileSync(join(process.cwd(), 'app/api/manni/takt/route.ts'), 'utf8')).toMatch(/laufInArt\('meeting-auswertung'\)/);
    expect(readFileSync(join(process.cwd(), 'lib/instanz/laeufe.ts'), 'utf8')).toMatch(/'meeting-auswertung'/);
    expect(readFileSync(join(process.cwd(), 'lib/crm/speicher-register.ts'), 'utf8')).toMatch(/'meeting-auswertung--\*'/);
  });
});
