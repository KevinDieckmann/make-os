// Brevo Paket B (13.11.) — die Heads Sales, Marketing und Event im Kennzahlen-Modus. Wächter:
//  · Das Datenpaket trägt NUR Zahlen der eigenen Welt — keine Kontakte, keine Namen, keine Kennungen aus der Kartei, keine Details.
//  · Der Grundlauf schlägt je roter/gelber Kennzahl ohne offene Maßnahme EINE Verbesserung vor; der Prüfer streicht Personenbezug.
//  · Angenommen wird daraus eine Aufgabe im Bereich Business mit der Marke `[kennzahl:<id>]` — die Kachel zählt sie als offene Maßnahme.
//  · Ohne Schalter läuft der Head wie bisher (eigener Modus, eigenes Paket).
// Erfundene Daten, kein Netz, kein Modell.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { leererBestand } from '../lib/crm/speicher';
import { traktionsIndex } from '../lib/crm/traktion-index';
import { kennzahlenPaket, kennzahlenGrundlauf, kennzahlenPruefen, kennzahlAufgabe, KENNZAHL_ART, type KennzahlVorschlag } from '../lib/heads/kennzahlen-modus';
import type { BrevoQuelle } from '../lib/brevo/traktion';
import { mischen } from '../lib/heads/stand';
import type { Kontakt } from '../lib/make-one/crm';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-heads-'));
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-brevo-heads', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus',
    MAKE_OS_BRAIN_INDEX: p.join(o, 'brain-index.sqlite'), MAKE_VAULT_DIR: p.join(o, 'vault'), NEXT_PUBLIC_MAKE_BAU: '',
  });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

const HEUTE = '2026-11-13';
const NAME = 'Zorabella';
const MAIL = 'zorabella@example.invalid';
const KONTAKTE: Kontakt[] = [{ id: 'c-beispiel-1', vorname: NAME, nachname: 'Beispiel', email: MAIL, eignung: '', prio: '', stufe: 'neu', aktivitaeten: [{ am: `${HEUTE}T09:00:00.000Z`, art: 'gespraech', von: 'kevin', text: 'Gespräch' }], importiertAm: '2026-08-01', geaendertAm: '2026-08-01' } as Kontakt];
/** Ein Brevo-Tag mit schwachen Sales-Werten (damit etwas rot/gelb steht). */
const tag = { am: HEUTE, werte: { sql_30: 0, erstgespraeche: 0, umsatz_ziel: 5, zyklus: 200, haengt_wert: 80, ohne_schritt: 30, win_rate: 2, followup_puenktlich: 10, ueberfaellig: 40, gespraeche: 1, anfragen_90: 0, newsletter_netto: -5, abmeldequote: 0.05, marketing_anteil: 0.01 } as Record<string, number | null>, gruende: {}, quellen: {} };
const quelle: BrevoQuelle = { tage: [tag], zustand: 'ok', letzterErfolg: `${HEUTE}T08:30:00.000Z` };

describe('Kennzahlen-Modus (rein)', () => {
  const index = traktionsIndex({ kontakte: KONTAKTE, crm: leererBestand(), heute: HEUTE, brevo: quelle });

  it('das Paket trägt nur Zahlen der eigenen Welt — keine Personen, keine Kennungen, keine Details', () => {
    for (const head of ['sales', 'marketing', 'event'] as const) {
      const p = kennzahlenPaket(head, index, {}, HEUTE, quelle.letzterErfolg);
      const text = JSON.stringify(p);
      expect(text, head).not.toContain(NAME);
      expect(text, head).not.toContain(MAIL);
      expect(text, head).not.toContain('c-beispiel');
      expect(text, head).not.toContain('details');
      expect(Object.keys(p).sort()).toEqual(['kennzahlen', 'meta', 'welt']);
      for (const k of p.kennzahlen) expect(Object.keys(k).sort(), `${head}/${k.id}`).toEqual(['ampel', 'anzeige', 'einheit', 'gruen', 'id', 'label', 'massnahmen_offen', 'richtung', 'rot', 'wert']);
      const saeule = index.saeulen.find(s => s.id === head)!;
      expect(p.kennzahlen.map(k => k.id)).toEqual(saeule.kennzahlen.map(k => k.id));
    }
  });

  it('Grundlauf: je roter/gelber Kennzahl ohne offene Maßnahme ein Vorschlag „<Kennzahl> verbessern“ — mit Maßnahme keiner', () => {
    const p = kennzahlenPaket('sales', index, {}, HEUTE);
    const schwach = p.kennzahlen.filter(k => k.ampel === 'rot' || k.ampel === 'gelb');
    expect(schwach.length).toBeGreaterThan(0);
    const g = kennzahlenGrundlauf(p);
    expect(g.vorschlaege.map(v => (v as KennzahlVorschlag).kennzahl.id).sort()).toEqual(schwach.map(k => k.id).sort());
    for (const v of g.vorschlaege) {
      expect(v.art).toBe(KENNZAHL_ART);
      expect(v.titel).toMatch(/ verbessern$/);
      expect(v.begruendung).toContain(`[kennzahl:${(v as KennzahlVorschlag).kennzahl.id}]`);
      expect([v.kontakt_id, v.chance_id, v.mandat_id, v.event_id, v.entwurf]).toEqual([null, null, null, null, null]);
    }
    const erste = schwach[0].id;
    const mit = kennzahlenGrundlauf(kennzahlenPaket('sales', index, { [erste]: 1 }, HEUTE));
    expect(mit.vorschlaege.some(v => (v as KennzahlVorschlag).kennzahl.id === erste)).toBe(false);
    expect(mit.befunde.some(b => b.text.includes('1 offen geplant'))).toBe(true);
  });

  it('Prüfer streicht Personenbezug, Kennungen, Entwürfe, fremde Arten und unbekannte Kennzahlen', () => {
    const p = kennzahlenPaket('sales', index, {}, HEUTE);
    const g = kennzahlenGrundlauf(p);
    const gut = g.vorschlaege[0] as KennzahlVorschlag;
    const boese = [
      { ...gut, titel: 'mit Kontakt', kontakt_id: 'c-beispiel-1' },
      { ...gut, titel: 'mit Deal', chance_id: 'ch-1' },
      { ...gut, titel: 'mit Entwurf', entwurf: { kanal: 'mail' as const, text: 'Hallo' } },
      { ...gut, titel: 'mit Mail', begruendung: `Bitte ${MAIL} anrufen` },
      { ...gut, titel: 'mit Telefon', begruendung: 'Ruf +49 170 1234567 an' },
      { ...gut, titel: 'fremde Art', art: 'anrufen' },
      { ...gut, titel: 'unbekannt', kennzahl: { ...gut.kennzahl, id: 'gibt_es_nicht' } },
    ];
    const r = kennzahlenPruefen({ ...g, vorschlaege: [gut, ...boese] }, p);
    expect(r.antwort.vorschlaege).toEqual([gut]);
    expect(r.pruefung.gestrichen.map(x => x.titel)).toEqual(boese.map(b => b.titel));
  });

  it('Freigabe-Liste: Kennzahl-Vorschläge verschmelzen nie über den Titel; nach einer angenommenen Maßnahme darf wieder vorgeschlagen werden', () => {
    const vs = kennzahlenGrundlauf(kennzahlenPaket('sales', index, {}, HEUTE)).vorschlaege;
    expect(vs.length).toBeGreaterThan(1);
    const jetzt = `${HEUTE}T10:00:00.000Z`;
    const m = mischen([], vs, 'hb-1', jetzt);
    expect(m.neu).toBe(vs.length);
    expect(mischen(m.liste, vs, 'hb-2', jetzt).neu).toBe(0);
    const angenommen = m.liste.map((x, i) => i === 0 ? { ...x, status: 'angenommen' as const, entschieden: jetzt } : x);
    const wieder = mischen(angenommen, [vs[0]], 'hb-3', jetzt);
    expect(wieder.neu).toBe(1);
  });

  it('angenommen → Aufgabe wie „Verbesserung planen“: Business, Marke im Text', () => {
    const v = kennzahlenGrundlauf(kennzahlenPaket('sales', index, {}, HEUTE)).vorschlaege[0] as KennzahlVorschlag;
    const a = kennzahlAufgabe(v)!;
    expect(a.space).toBe('business');
    expect(a.title).toBe(`${v.kennzahl.label} verbessern`);
    expect(a.description).toContain(`[kennzahl:${v.kennzahl.id}]`);
    expect(kennzahlAufgabe({ titel: 'x', begruendung: 'y', prioritaet: 'mittel' })).toBeNull();
  });
});

// ── Lauf und Annehmen (Server) ───────────────────────────────────────────────────────────────────────────────────────────────
const HAUS = 'haus-brevo-heads';
const KONTEN = [
  { id: 'k1', speicher: 'inhaberin', email: 'inhaberin@example.invalid', name: 'Inhaberin Beispiel', rolle: 'inhaber', haushalt: HAUS, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] } },
  { id: 'k2', speicher: 'partner', email: 'partner@example.invalid', name: 'Partner Beispiel', rolle: 'mitglied', haushalt: HAUS, hash: 'x', salz: 'y', angelegt: '2026-01-02', teilt: { gesundheit: [] } },
];
let db: typeof import('@/lib/store/local-db');
let memo: typeof import('@/lib/store/memo');
// Seit der Prüfung 13.11. (B1) gilt „CRM in Brevo“ nur mit Einrichtung UND Schalter — der Test setzt beides (erfundener Schlüssel, kein Netz).
const brevoAn = async () => {
  vi.stubEnv('BREVO_API_KEY', 'xkeysib-' + 'a1b2c3d4'.repeat(8) + '-PruefSchluesselNurTest');
  await db.saveJson('brevo-einstellungen', { stufen: {}, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: {} });
  await db.saveJson('brevo-kennzahlen', { tage: { [HEUTE]: { ...tag, roh: {} } }, zustand: 'ok', fehlversuche: 0, letzterErfolg: `${HEUTE}T08:30:00.000Z` });
};

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${HEUTE}T10:00:00.000Z`) });
  db = await import('@/lib/store/local-db');
  memo = await import('@/lib/store/memo');
});
beforeEach(async () => {
  vi.unstubAllEnvs();
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  memo.memoLeeren?.();
  await db.saveJson('konten', { konten: KONTEN, einladungen: [] });
  await db.saveJson('kontakte', { kontakte: KONTAKTE });
  await (await import('@/lib/zugang/konten')).ladeKonten();   // Team aus den Konten (team-liste.ts)
});
afterAll(async () => {
  vi.useRealTimers();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  rmSync(ordner, { recursive: true, force: true, maxRetries: 3 });
});

describe('Head-Lauf unter Brevo', () => {
  it('ohne Schalter: der Head läuft in seinem Modus wie bisher (kein Kennzahlen-Modus)', async () => {
    const { headLauf } = await import('../lib/heads/lauf');
    const r = await headLauf({ head: 'sales', modus: 'deal_review', person: 'inhaberin', ausgeloest: 'hand' });
    expect(r.ok).toBe(true);
    expect(r.bericht?.modus).toBe('deal_review');
    expect(r.bericht?.ohneKiGrund).not.toBe('Kennzahlen-Modus (Brevo)');
  });

  it('mit Schalter: Bericht nur aus Kennzahlen, ohne Personen; angenommen → Aufgabe (Business, Marke), Kachel zählt sie', async () => {
    await brevoAn();
    const { headLauf } = await import('../lib/heads/lauf');
    const r = await headLauf({ head: 'sales', modus: 'power_hour', person: 'inhaberin', ausgeloest: 'hand' });
    expect(r.ok).toBe(true);
    expect(r.bericht).toMatchObject({ modus: 'kennzahlen', modell: 'regelwerk', ohneKiGrund: 'Kennzahlen-Modus (Brevo)' });
    const st = await db.loadJson<{ vorschlaege: (KennzahlVorschlag & { id: string; status: string })[] }>('head-sales');
    const text = JSON.stringify(st);
    expect(text).not.toContain(NAME);
    expect(text).not.toContain(MAIL);
    expect(text).not.toContain('c-beispiel');
    const v = st!.vorschlaege.find(x => x.status === 'offen')!;
    expect(v.art).toBe(KENNZAHL_ART);

    // Ein zweiter Modus im selben Zug legt nichts doppelt an (ein Riegel, Dedup über die Kennzahl).
    const zweit = await headLauf({ head: 'sales', modus: 'deal_review', person: 'inhaberin', ausgeloest: 'hand' });
    expect(zweit.neu).toBe(0);

    // „Was sieht der Head“: dasselbe Paket, nur Zahlen.
    const { POST } = await import('../app/api/heads/[head]/route');
    const rufe = async (body: unknown) => {
      const res = await POST(new Request('http://test/api/heads/sales', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': 'inhaberin' }, body: JSON.stringify(body) }), { params: Promise.resolve({ head: 'sales' }) });
      return { status: res.status, j: await res.json() };
    };
    const daten = await rufe({ aktion: 'daten' });
    expect(daten.status).toBe(200);
    expect(daten.j.daten.meta).toMatchObject({ modus: 'kennzahlen', quelle: 'brevo' });
    expect(JSON.stringify(daten.j)).not.toContain(NAME);

    const an = await rufe({ aktion: 'entscheiden', id: v.id, status: 'angenommen' });
    expect(an.status).toBe(200);
    const tasks = (await db.loadJson<{ tasks: { id: string; title: string; description?: string; space?: string }[] }>('tasks'))!.tasks;
    const t = tasks.find(x => x.id === `hd-${v.id}`)!;
    expect(t).toMatchObject({ title: `${v.kennzahl.label} verbessern`, space: 'business' });
    expect(t.description).toContain(`[kennzahl:${v.kennzahl.id}]`);
    memo.memoLeeren?.(); db.leseCacheLeeren();
    const { massnahmenFuer } = await import('../lib/brevo/massnahmen-server');
    expect((await massnahmenFuer('inhaberin'))[v.kennzahl.id]).toBe(1);

    // Nächster Lauf: für diese Kennzahl kein neuer Vorschlag (Maßnahme offen).
    await db.updateJson('head-sales', (s: Record<string, unknown> | null) => ({ ...(s ?? {}), letzte: {}, versuche: {} }));
    await headLauf({ head: 'sales', modus: 'lead_review', person: 'inhaberin', ausgeloest: 'hand' });
    const st2 = await db.loadJson<{ vorschlaege: (KennzahlVorschlag & { status: string })[] }>('head-sales');
    expect(st2!.vorschlaege.filter(x => x.status === 'offen' && x.kennzahl?.id === v.kennzahl.id)).toEqual([]);
  });
});
