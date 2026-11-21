// Brevo-Vorlagen (13.11. spät) — „CRM bleibt in MAKE OS, Brevo ist nur noch Versand über die Schnittstelle“:
// Vorlagen holen (nur Angaben, kein Text), Vorschau auf Klick, Senden per Klick an EINEN Kontakt mit allen Prüfungen (Art. 18, Werbesperre,
// Mail-Ampel, aktiv, Anwalt, BREVO_SCHREIBEN), Spur `brevo.messageId` an der Aktivität (nie der Text), Andockstelle für den Webhook,
// Route (Sicht X bekommt nichts, Dienstweg 403, einmalig), Werkstatt-Baustein „Mail über Brevo-Vorlage“ (nur Freigabe-Vorschlag).
// Nachgebautes Brevo, kein Netz, nur erfundene Namen und Vorlagen.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FAKE_SCHLUESSEL } from './fixtures/brevo-fake';
import {
  kuerzelAus, platzhalterAus, paramNamen, paramsPruefen, paramsVorbelegen, vorlageNachKuerzel, vorlageAusBrevo, gruppieren,
  brauchtAnwaltBestaetigung, mailSpurSaeubern, mailEreignisAnhaengen, type BrevoVorlage, type BrevoMailSpur,
} from '@/lib/brevo/vorlagen';
import { voran, starten, type LaufUmfeld, type StartAnfrage, type Empfaenger } from '@/lib/prozesse/lauf-regeln';
import { leereLaeufe, type ProzessLauf } from '@/lib/prozesse/lauf-typen';
import { schlossSetzen } from '@/lib/prozesse/schloss';
import type { MaskenWert, ProzessDefinition, ProzessForm, ProzessKnoten } from '@/lib/prozesse/definition';
import { definition, fk, schritt, PZ, J } from './fixtures/prozess-bau';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-brevo-vorlagen-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-brevo-vorlagen';
process.env.MAKE_OS_KEY = 'dienst-test-brevo-vorlagen';

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let vs: typeof import('@/lib/brevo/vorlagen-server');
let ss: typeof import('@/lib/brevo/senden-server');
let route: { POST: H };

// ── Erfundene Vorlagen in Brevo ──
const roh = (id: number, name: string, o: { aktiv?: boolean; betreff?: string; html?: string } = {}) =>
  ({ id, name, subject: o.betreff ?? `Betreff ${id}`, isActive: o.aktiv ?? true, htmlContent: o.html ?? '<p>Hallo {{ params.vorname }}, {{ contact.FIRSTNAME }}</p>', modifiedAt: '2026-11-01T10:00:00Z' });
const VORLAGEN = [
  roh(11, 'TEST-01 Erste Probe', { html: '<p>Hallo {{ params.vorname }}, Termin {{ params.meeting_name }}</p>' }),
  roh(12, 'TEST-02 Inaktive Probe', { aktiv: false }),
  roh(13, 'RECHT-01 Anwalt prüfen', {}),
  roh(14, 'Ohne Kürzel', { html: '<p>Kein Platzhalter</p>' }),
];

interface Aufruf { pfad: string; methode: string; koerper?: Record<string, unknown> }
let aufrufe: Aufruf[] = [];
let sendeAntwort: () => Response = () => new Response(JSON.stringify({ messageId: '<202611130001.abc@smtp-relay.example>' }), { status: 201 });
function fakeFetch(u: string | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(u));
  const pfad = url.pathname.replace(/^\/v3/, '');
  const methode = init?.method ?? 'GET';
  const koerper = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
  aufrufe.push({ pfad, methode, ...(koerper ? { koerper } : {}) });
  if (pfad === '/smtp/templates' && methode === 'GET') {
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 50);
    return Promise.resolve(new Response(JSON.stringify({ templates: VORLAGEN.slice(offset, offset + limit), count: VORLAGEN.length }), { status: 200 }));
  }
  if (pfad === '/smtp/template/preview' && methode === 'POST') {
    return Promise.resolve(new Response(JSON.stringify({ subject: 'Betreff 11', html: '<p>Hallo Pia,</p><p>bis bald</p><img src="https://bild.example/x.png"><a href="https://ziel.example/a">Link</a>' }), { status: 200 }));
  }
  if (pfad === '/smtp/email' && methode === 'POST') return Promise.resolve(sendeAntwort());
  return Promise.resolve(new Response('{}', { status: 404 }));
}

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', haushalt?: string, extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, ...(haushalt ? { haushalt } : {}), ...extra });
const person = (id: string, o: Record<string, unknown> = {}) => ({
  id, vorname: 'Erika', nachname: 'Probe', email: `${id}@example.invalid`, stufe: 'neu', kreis: 'B', aktivitaeten: [], einwilligungen: [], ...o,
});
const ich = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p?: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', ...(p ? { 'x-make-person': p } : {}) });
const post = (kopf: Record<string, string>, body: unknown) => route.POST(new Request('http://localhost/api/brevo/senden', { method: 'POST', headers: kopf, body: JSON.stringify(body) }));
const ANFRAGE = '7f3c1e2a-4b5d-4c6e-8f90-a1b2c3d4e5f6';
const kontakte = async () => ((await db.loadJson<{ kontakte: { id: string; aktivitaeten: Record<string, unknown>[] }[] }>('kontakte'))?.kontakte ?? []);

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  vs = await import('@/lib/brevo/vorlagen-server');
  ss = await import('@/lib/brevo/senden-server');
  route = await import('../app/api/brevo/senden/route') as typeof route;
});
afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  aufrufe = [];
  sendeAntwort = () => new Response(JSON.stringify({ messageId: '<202611130001.abc@smtp-relay.example>' }), { status: 201 });
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  api._fetchSetzen(fakeFetch as typeof fetch);
  await db.saveJson('konten', { konten: [
    konto('k1', 'pia', 'inhaber', 'test-haus'), konto('k2', 'tom', 'mitglied', 'test-haus'),
    konto('k3', 'fremd', 'mitglied', 'anderer-haus'), konto('k4', 'teilhaber', 'mitglied', 'test-haus', { finanzRecht: 'business' }),
  ], einladungen: [] });
  await db.saveJson('kontakte', { kontakte: [
    person('c-erika-01'),
    person('c-gesperrt-01', { werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }),
    person('c-art18-01', { eingeschraenkt: { seit: '2026-10-01', grund: 'Antrag', von: 'pia' } }),
    person('c-ohnemail-01', { email: '' }),
    person('c-kalt-01', { kreis: undefined }),
  ] });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Reine Regeln', () => {
  it('Kürzel, Gruppe, Platzhalter, params-Namen', () => {
    expect(kuerzelAus('TEST-01 Erste Probe')).toEqual({ kuerzel: 'TEST-01', gruppe: 'TEST' });
    expect(kuerzelAus('Ohne Kürzel')).toEqual({ kuerzel: null, gruppe: null });
    expect(platzhalterAus('{{ params.b }} {{contact.FIRSTNAME}}', '{{- params.a }} {{ params.b }}')).toEqual(['contact.FIRSTNAME', 'params.a', 'params.b']);
    const v = vorlageAusBrevo(VORLAGEN[0])!;
    expect(v).toMatchObject({ id: 11, kuerzel: 'TEST-01', gruppe: 'TEST', aktiv: true, platzhalter: ['params.meeting_name', 'params.vorname'] });
    expect(JSON.stringify(v)).not.toContain('<p>');
    expect(paramNamen(v)).toEqual(['meeting_name', 'vorname']);
  });
  it('params: nur Platzhalter der Vorlage, nur Text, über der Grenze Fehler (nie kürzen); Vorbelegung aus der Akte', () => {
    const v = vorlageAusBrevo(VORLAGEN[0])!;
    expect(paramsPruefen(v, { vorname: ' Erika ' })).toEqual({ ok: true, params: { vorname: 'Erika' } });
    expect(paramsPruefen(v, { fremd: 'x' }).ok).toBe(false);
    expect(paramsPruefen(v, { vorname: 3 }).ok).toBe(false);
    expect(paramsPruefen(v, { vorname: 'x'.repeat(1001) }).ok).toBe(false);
    expect(paramsVorbelegen(v, { vorname: 'Erika', nachname: 'Probe' })).toEqual({ vorname: 'Erika' });
  });
  it('Kürzel-Suche (mehrdeutig → null), Gruppen (ohne Kürzel zuletzt), Anwalt aus dem Namen', () => {
    const l = VORLAGEN.map(vorlageAusBrevo) as BrevoVorlage[];
    expect(vorlageNachKuerzel(l, 'test-01')?.id).toBe(11);
    expect(vorlageNachKuerzel([...l, { ...l[0], id: 99 }], 'TEST-01')).toBeNull();
    expect(gruppieren(l).map(g => g.gruppe)).toEqual(['RECHT', 'TEST', 'Ohne Kürzel']);
    expect(brauchtAnwaltBestaetigung(l[2])).toBe(true);
    expect(brauchtAnwaltBestaetigung(l[0])).toBe(false);
  });
  it('Spur säubern und Webhook-Andockstelle: Ereignis per messageId, idempotent, unbekannte Kennung → null', () => {
    expect(mailSpurSaeubern({ messageId: 'a b', vorlageId: 1 })).toBeUndefined();
    expect(mailSpurSaeubern({ messageId: '<m1@x>', vorlageId: 1, kuerzel: 'TEST-01', text: 'nie' })).toEqual({ messageId: '<m1@x>', vorlageId: 1, kuerzel: 'TEST-01' });
    const akt: { art: string; brevo?: BrevoMailSpur }[] = [{ art: 'mail', brevo: { messageId: '<m1@x>', vorlageId: 1 } }, { art: 'notiz' }];
    const eins = mailEreignisAnhaengen(akt, '<m1@x>', 'zugestellt', '2026-11-13T10:00:00Z')!;
    expect(eins[0].brevo!.ereignisse).toEqual([{ art: 'zugestellt', am: '2026-11-13T10:00:00Z' }]);
    expect(mailEreignisAnhaengen(eins, '<m1@x>', 'zugestellt', '2026-11-13T10:00:00Z')![0].brevo!.ereignisse).toHaveLength(1);
    expect(mailEreignisAnhaengen(akt, '<andere@x>', 'geoeffnet', '2026-11-13T10:00:00Z')).toBeNull();
  });
});

describe('Holen und Vorschau', () => {
  it('Holen merkt nur Angaben (kein HTML), Schlüssel nie im Bestand; zweites Holen = unverändert', async () => {
    const r = await vs.vorlagenAbholen({ person: 'pia' });
    expect(r).toMatchObject({ ok: true, neu: 4, geaendert: true });
    const bestand = await vs.ladeVorlagen();
    expect(bestand.vorlagen.map(v => v.id)).toEqual([11, 12, 13, 14]);
    const text = JSON.stringify(bestand);
    expect(text).not.toContain('<p>');
    expect(text).not.toContain(FAKE_SCHLUESSEL);
    expect(await vs.vorlagenAbholen({ person: 'pia' })).toMatchObject({ ok: true, neu: 0, geaendert: false });
  });
  it('Gesellschaften an einer Vorlage (14.11.) setzt MAKE OS — erneutes Holen behält sie und zählt nicht als Änderung', async () => {
    await vs.vorlagenAbholen({ person: 'pia' });
    expect(await vs.vorlageGesellschaftenSetzen({ id: 12, gesellschaften: ['ug'] })).toMatchObject({ ok: true });
    expect(await vs.vorlagenAbholen({ person: 'pia' })).toMatchObject({ ok: true, neu: 0, geaendert: false });
    expect((await vs.ladeVorlagen()).vorlagen.find(v => v.id === 12)?.gesellschaften).toEqual(['ug']);
    expect((await vs.vorlageGesellschaftenSetzen({ id: 12, gesellschaften: [] })).ok).toBe(true);
    expect((await vs.ladeVorlagen()).vorlagen.find(v => v.id === 12)?.gesellschaften).toBeUndefined();
  });
  it('ohne Schlüssel: nichts geholt', async () => {
    vi.stubEnv('BREVO_API_KEY', '');
    expect(await vs.vorlagenAbholen({ person: 'pia' })).toMatchObject({ ok: false, status: 409 });
    expect(aufrufe).toHaveLength(0);
  });
  it('Vorschau als reiner Text — Bilder gezählt, nie geladen, nichts gespeichert', async () => {
    await vs.vorlagenAbholen({ person: 'pia' });
    const v = await vs.vorlageVorschau({ id: 11 });
    expect(v).toMatchObject({ ok: true, betreff: 'Betreff 11', bilder: 1 });
    if (v.ok) { expect(v.text).toContain('Hallo Pia'); expect(v.text).not.toContain('<'); }
    expect(JSON.stringify(await vs.ladeVorlagen())).not.toContain('Hallo Pia');
  });
});

describe('Senden an EINEN Kontakt', () => {
  beforeEach(async () => { await vs.vorlagenAbholen({ person: 'pia' }); aufrufe = []; });

  it('geht raus: Vorlage + Empfänger + params an Brevo, Aktivität „mail“ mit Kürzel/Betreff und Spur messageId — nie der Mailtext', async () => {
    const r = await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11, params: { meeting_name: 'Erstgespräch' } });
    expect(r).toMatchObject({ ok: true, messageId: '<202611130001.abc@smtp-relay.example>' });
    const sende = aufrufe.filter(a => a.pfad === '/smtp/email');
    expect(sende).toHaveLength(1);
    expect(sende[0].koerper).toEqual({ templateId: 11, to: [{ email: 'c-erika-01@example.invalid', name: 'Erika Probe' }], params: { vorname: 'Erika', meeting_name: 'Erstgespräch' } });
    const akt = (await kontakte()).find(k => k.id === 'c-erika-01')!.aktivitaeten;
    expect(akt).toHaveLength(1);
    expect(akt[0]).toMatchObject({ art: 'mail', von: 'pia', text: 'TEST-01 · Betreff 11', brevo: { messageId: '<202611130001.abc@smtp-relay.example>', vorlageId: 11, kuerzel: 'TEST-01' } });
    expect(JSON.stringify(akt)).not.toContain('Hallo');
  });
  it('Brevo antwortet ohne messageId: Versand vermerkt, aber ohne Spur', async () => {
    sendeAntwort = () => new Response('{}', { status: 201 });
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 })).toMatchObject({ ok: true, messageId: '' });
    const a = (await kontakte()).find(k => k.id === 'c-erika-01')!.aktivitaeten[0];
    expect(a.art).toBe('mail');
    expect(a.brevo).toBeUndefined();
  });
  it('nicht gesendet: Art. 18, Werbesperre, ohne Adresse, inaktiv, Anwalt ohne Haken, fremder Platzhalter, BREVO_SCHREIBEN aus', async () => {
    const faelle: [Record<string, unknown>, number, RegExp][] = [
      [{ kontaktId: 'c-art18-01', vorlageId: 11 }, 409, /eingeschr/i],
      [{ kontaktId: 'c-gesperrt-01', vorlageId: 11 }, 409, /Werbesperre/],
      [{ kontaktId: 'c-ohnemail-01', vorlageId: 11 }, 409, /Adresse|Ampel/],
      [{ kontaktId: 'c-kalt-01', vorlageId: 11 }, 409, /Mail-Ampel rot/],
      [{ kontaktId: 'c-erika-01', vorlageId: 12 }, 409, /inaktiv/],
      [{ kontaktId: 'c-erika-01', vorlageId: 13 }, 409, /Anwalt/],
      [{ kontaktId: 'c-erika-01', vorlageId: 11, params: { fremd: 'x' } }, 400, /kennt den Platzhalter/],
      [{ kontaktId: 'c-erika-01', vorlageId: 99 }, 404, /nicht gefunden/],
      [{ kontaktId: 'unsinn', vorlageId: 11 }, 400, /Ungültiger Kontakt/],
    ];
    for (const [ein, status, satz] of faelle) {
      const r = await ss.vorlageSenden({ person: 'pia', ...ein } as Parameters<typeof ss.vorlageSenden>[0]);
      expect(r, JSON.stringify(ein)).toMatchObject({ ok: false, status });
      if (!r.ok) expect(r.fehler).toMatch(satz);
    }
    vi.stubEnv('BREVO_SCHREIBEN', '');
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 })).toMatchObject({ ok: false, status: 409 });
    expect(aufrufe.filter(a => a.pfad === '/smtp/email')).toHaveLength(0);
    expect((await kontakte()).every(k => k.aktivitaeten.length === 0)).toBe(true);
  });
  it('Anwalt-Vorlage mit ausdrücklichem Haken geht raus', async () => {
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 13, anwaltBestaetigt: true })).toMatchObject({ ok: true });
  });
  it('Brevo lehnt ab (400) → 409, keine Aktivität; 429 → 429', async () => {
    sendeAntwort = () => new Response('{"code":"invalid_parameter"}', { status: 400 });
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 })).toMatchObject({ ok: false, status: 409 });
    sendeAntwort = () => new Response('{}', { status: 429, headers: { 'retry-after': '30' } });
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 })).toMatchObject({ ok: false, status: 429 });
    expect((await kontakte()).find(k => k.id === 'c-erika-01')!.aktivitaeten).toHaveLength(0);
  });
});

describe('Route /api/brevo/senden', () => {
  beforeEach(async () => { await vs.vorlagenAbholen({ person: 'pia' }); aufrufe = []; });

  it('fremder Haushalt, ohne Sitzung → 403; Dienstweg (auch mit Person) → 403; Teil-Konto (finanzRecht business) → 403 — nichts gesendet', async () => {
    const body = { kontaktId: 'c-erika-01', vorlageId: 11, anfrageId: ANFRAGE };
    for (const kopf of [ich('fremd'), {}, dienst(), dienst('pia'), ich('teilhaber')]) expect((await post(kopf, body)).status, JSON.stringify(kopf)).toBe(403);
    expect(aufrufe.filter(a => a.pfad === '/smtp/email')).toHaveLength(0);
  });
  it('prüfen sendet nichts; senden über einmalig — dieselbe anfrageId sendet nie zweimal; der Schlüssel nie in einer Antwort', async () => {
    const p = await post(ich('tom'), { pruefen: true, kontaktId: 'c-erika-01', vorlageId: 11 });
    expect(p.status).toBe(200);
    expect(await p.json()).toMatchObject({ ok: true, email: 'c-erika-01@example.invalid', platzhalter: ['meeting_name', 'vorname'], params: { vorname: 'Erika' } });
    expect(aufrufe.filter(a => a.pfad === '/smtp/email')).toHaveLength(0);
    expect((await post(ich('tom'), { kontaktId: 'c-erika-01', vorlageId: 11 })).status).toBe(400);
    const eins = await post(ich('tom'), { kontaktId: 'c-erika-01', vorlageId: 11, anfrageId: ANFRAGE });
    const zwei = await post(ich('tom'), { kontaktId: 'c-erika-01', vorlageId: 11, anfrageId: ANFRAGE });
    expect(eins.status).toBe(200);
    expect(zwei.status).toBe(200);
    const text = await zwei.text();
    expect(text).not.toContain(FAKE_SCHLUESSEL);
    expect(JSON.parse(text)).toMatchObject({ wiederholt: true });
    expect(aufrufe.filter(a => a.pfad === '/smtp/email')).toHaveLength(1);
    expect((await kontakte()).find(k => k.id === 'c-erika-01')!.aktivitaeten).toHaveLength(1);
  });
});

describe('Werkstatt-Baustein „Mail über Brevo-Vorlage“', () => {
  const lid = (n: number) => `pl-00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const an: Empfaenger = { kontaktId: 'c-erika-01', name: 'Erika Probe', email: 'c-erika-01@example.invalid' };
  const umfeld = (extra: Partial<LaufUmfeld> = {}): LaufUmfeld => ({ jetzt: J, titel: 'Probe', daten: {}, teilprozess: () => ({ version: 1 }), empfaenger: () => an, ...extra });
  const ein = (id: string, werte: Record<string, MaskenWert> = {}): Partial<ProzessKnoten<ProzessForm>> => ({ katalog: { id, ...(Object.keys(werte).length ? { werte } : {}) } });
  const ende = (n: number, rang: number) => schritt(n, 'Ende', rang, { form: 'ende', ende: { ergebnis: 'erfolg' } });
  function lauf(def: ProzessDefinition, o: Partial<StartAnfrage> = {}): ProzessLauf {
    const r = starten(leereLaeufe(), { id: lid(1), prozessId: PZ, version: 1, def, fall: { art: 'lead', id: 'c-erika-01' }, modus: 'scharf', person: 'pia', ausloeser: { art: 'hand', knoten: fk(3) }, automatisch: false, periode: 'p1', jetzt: J, ...o });
    if (!r.ok) throw new Error(r.grund);
    return r.lauf;
  }
  const def = () => schlossSetzen(definition([schritt(10, 'Willkommen', 1, { form: 'nachricht', ...ein('brevo.vorlage', { vorlage: 'test-01' }) }), ende(11, 2)], { fallArt: 'lead' })).definition;

  it('im Lauf nur ein Freigabe-Vorschlag mit Wirkung „brevo“ (Kürzel groß, Kontakt aus dem Fall) — gesendet wird erst mit der Freigabe', () => {
    const d = def();
    const r = voran(lauf(d), d, umfeld());
    expect(r.aktion).toMatchObject({ art: 'vorschlag', sorte: 'freigabe', wirkung: { art: 'brevo', kuerzel: 'TEST-01', kontaktId: 'c-erika-01' } });
  });
  it('ohne Kontakt im Fall: übersprungen („kein Empfänger“), nie „von Hand“ an eine unbekannte Person', () => {
    const d = def();
    const r = voran(lauf(d), d, umfeld({ empfaenger: () => null }));
    expect(r.aktion?.art === 'vorschlag' ? r.aktion : undefined).toBeUndefined();
    expect(r.lauf.schritte.some(s => s.grund === 'kein-empfaenger')).toBe(true);
  });
});

describe('Sackgassen 14.11. — die Sperre gilt der ZIELADRESSE, nicht nur der Akte', () => {
  beforeEach(async () => { await vs.vorlagenAbholen({ person: 'pia' }); aufrufe = []; });
  const zweite = async (o: Record<string, unknown>) => {
    const k = await kontakte();
    await db.saveJson('kontakte', { kontakte: [...k, person('c-doppelt-01', { vorname: 'Max', nachname: 'Anders', email: 'c-erika-01@example.invalid', ...o })] });
  };
  it('andere Akte mit derselben Adresse und Werbesperre → 409, nichts gesendet, keine Adresse in der Antwort', async () => {
    await zweite({ werbesperre: { seit: '2026-11-01', grund: 'Abmeldung' } });
    const r = await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 });
    expect(r).toMatchObject({ ok: false, status: 409 });
    if (!r.ok) { expect(r.fehler).toMatch(/Werbesperre/); expect(r.fehler).not.toContain('@'); }
    expect(aufrufe.filter(a => a.pfad === '/smtp/email')).toHaveLength(0);
  });
  it('andere Akte mit derselben Adresse und Art. 18 → 409 (eingeschränkt)', async () => {
    await zweite({ eingeschraenkt: { seit: '2026-11-01', grund: 'Antrag', von: 'pia' } });
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 })).toMatchObject({ ok: false, status: 409, eingeschraenkt: true });
    expect(aufrufe.filter(a => a.pfad === '/smtp/email')).toHaveLength(0);
  });
  it('Adresse auf der Sperrliste (Abmeldung ohne Akte) → 409; eine gleichnamige gesperrte Person sperrt NICHT', async () => {
    const { sperren } = await import('@/lib/crm/sperrliste');
    await sperren([{ vorname: 'Erika', nachname: 'Probe', email: 'jemand-anders@example.invalid' }], 'werbesperre', '2026-11-01');
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 })).toMatchObject({ ok: true });
    await sperren([{ email: 'c-erika-01@example.invalid' }], 'werbesperre', '2026-11-14');
    const r = await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 });
    expect(r).toMatchObject({ ok: false, status: 409 });
    if (!r.ok) expect(r.fehler).toMatch(/Sperrliste/);
    expect(aufrufe.filter(a => a.pfad === '/smtp/email')).toHaveLength(1);
  });
});

describe('Sackgassen 14.11. (M7) — Versand ohne eindeutige Antwort', () => {
  beforeEach(async () => { await vs.vorlagenAbholen({ person: 'pia' }); aufrufe = []; });
  it('504 → „unklar“-Vermerk (nur vorlageId), ein neuer Klick binnen 24 h → 409 unklar, mit „trotzdem“ geht er raus', async () => {
    sendeAntwort = () => new Response('{}', { status: 504 });
    const r = await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 });
    expect(r).toMatchObject({ ok: false, status: 504, unklar: true });
    const akt = (await kontakte()).find(k => k.id === 'c-erika-01')!.aktivitaeten;
    expect(akt).toHaveLength(1);
    expect(akt[0]).toMatchObject({ art: 'system', text: 'Vorlage gesendet? unklar', brevoUnklar: { vorlageId: 11 } });
    expect(JSON.stringify(akt)).not.toContain('Betreff');
    expect(JSON.stringify(akt)).not.toContain('@');
    sendeAntwort = () => new Response(JSON.stringify({ messageId: '<202611140001.x@smtp-relay.example>' }), { status: 201 });
    const zweiter = await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 });
    expect(zweiter).toMatchObject({ ok: false, status: 409, unklar: true });
    expect(aufrufe.filter(a => a.pfad === '/smtp/email')).toHaveLength(1);
    // Andere Vorlage ist nicht gesperrt; nach 24 h auch dieselbe nicht mehr.
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 13, anwaltBestaetigt: true })).toMatchObject({ ok: true });
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11, jetzt: new Date(Date.now() + 25 * 3_600_000).toISOString() })).toMatchObject({ ok: true });
  });
  it('Netzfehler = unklar; über die Route 409 unklar, mit ausdrücklichem „trotzdem“ geht der Versand', async () => {
    sendeAntwort = () => { throw new Error('Netz weg'); };
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 })).toMatchObject({ ok: false, status: 504, unklar: true });
    sendeAntwort = () => new Response(JSON.stringify({ messageId: '<202611140002.x@smtp-relay.example>' }), { status: 201 });
    const nein = await post(ich('pia'), { kontaktId: 'c-erika-01', vorlageId: 11, anfrageId: '7f3c1e2a-4b5d-4c6e-8f90-a1b2c3d4e501' });
    expect(nein.status).toBe(409);
    expect((await nein.json()).unklar).toBe(true);
    const ja = await post(ich('pia'), { kontaktId: 'c-erika-01', vorlageId: 11, anfrageId: '7f3c1e2a-4b5d-4c6e-8f90-a1b2c3d4e502', trotzdem: true });
    expect(ja.status).toBe(200);
  });
  it('Brevo lehnt ausdrücklich ab (400/429) → KEIN unklar-Vermerk', async () => {
    sendeAntwort = () => new Response('{}', { status: 400 });
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-erika-01', vorlageId: 11 })).toMatchObject({ ok: false, status: 409 });
    expect((await kontakte()).find(k => k.id === 'c-erika-01')!.aktivitaeten).toHaveLength(0);
  });
});
