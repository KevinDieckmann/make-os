// Brevo — Funde der Prüfung 13.11. (Teil B), je Befund ein Abschnitt. Nachgebautes Brevo (tests/fixtures/brevo-fake.ts), eigener Datenordner,
// erfundene Daten, kein Netz.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-pruefung-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-pruefung', MAKE_OS_KEY: 'dienst-test-brevo-pruefung', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.BREVO_API_KEY;
  return o;
});

let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let fake: BrevoFake;

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
});
afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });
beforeEach(() => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  vi.unstubAllEnvs();
  vi.stubEnv('BREVO_API_KEY', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  fake = brevoFake();
  api._fetchSetzen(fake.fetch);
});

const EINST = { stufen: {}, marketingWerte: [], gespraechTypen: [], nutzer: {} };

describe('B1 · Brevo als Quelle nur mit Einrichtung UND Schalter', () => {
  it('Schalter an, aber ohne Schlüssel → Quelle „make“, Markttraktion nicht gesperrt', async () => {
    await db.saveJson('brevo-einstellungen', { ...EINST, crmQuelle: 'brevo' });
    const q = await import('@/lib/brevo/quelle-server');
    expect(await q.schalterLesen()).toBe(true);
    expect(await q.crmQuelleLesen()).toBe('make');
    expect(await q.istBrevoAktiv()).toBe(false);
    vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
    expect(await q.crmQuelleLesen()).toBe('brevo');
  });
  it('„CRM in Brevo“ speichern ohne Einrichtung → 409, nichts gespeichert; „make“ geht', async () => {
    const s = await import('@/lib/brevo/einstellungen-server');
    const stand = (await s.ladeBrevoEinstellungen()).stand;
    const r = await s.speichereBrevoEinstellungen({ ...EINST, crmQuelle: 'brevo' }, stand, [], {});
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect((r as { fehler: string }).fehler).toBe(s.BREVO_NICHT_EINGERICHTET);
    expect(await db.loadJson('brevo-einstellungen')).toBeNull();
    expect((await s.speichereBrevoEinstellungen({ ...EINST, crmQuelle: 'make' }, stand, [], {})).ok).toBe(true);
    const mit = await s.speichereBrevoEinstellungen({ ...EINST, crmQuelle: 'brevo' }, (await s.ladeBrevoEinstellungen()).stand, [], { BREVO_API_KEY: FAKE_SCHLUESSEL });
    expect(mit.ok).toBe(true);
  });
  it('HOI: gelb „Brevo als Quelle gewählt, aber nicht eingerichtet“ — ohne Schalter kein Befund', async () => {
    const { brevoLage } = await import('@/lib/brevo/lage');
    const { brevoBefunde } = await import('@/lib/hoi/lage');
    expect(await brevoLage()).toBeNull();
    await db.saveJson('brevo-einstellungen', { ...EINST, crmQuelle: 'brevo' });
    const l = await brevoLage();
    expect(l).toMatchObject({ eingerichtet: false, quelleOhneEinrichtung: true });
    const b = brevoBefunde(l);
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ id: 'brevo', ampel: 'gelb' });
    expect(b[0].satz).toContain('Brevo als Quelle gewählt, aber nicht eingerichtet');
  });
});

describe('B2 · Listen nur mit benannter Newsletter-Liste; Newsletter-Formular nur mit Einwilligung', () => {
  const k = { id: 'c-1', vorname: 'Erika', nachname: 'Beispiel' } as never;
  it('ohne Newsletter-Liste: keine Listen (auch nicht die Formular-/Anfragen-Liste), Attribute bleiben', async () => {
    const { eingangKoerper } = await import('@/lib/brevo/ausgang-server');
    const e = { ...EINST, crmQuelle: 'make' as const, anfragenListe: 7, formulare: { website: { liste: 8 } }, herkunftAttribut: 'HERKUNFT' };
    const ohne = eingangKoerper('website', k, 'erika@example.invalid', e, true);
    expect(ohne.listIds).toBeUndefined();
    expect(ohne.attributes).toEqual({ HERKUNFT: 'Website (Vorlagen, Bausteine)' });
    const mit = eingangKoerper('website', k, 'erika@example.invalid', { ...e, newsletterListe: 12 }, false);
    expect(mit.listIds).toEqual([8]);
    expect(eingangKoerper('angebot', k, 'erika@example.invalid', { ...e, newsletterListe: 12 }, true).listIds).toEqual([7, 12]);
  });
  it('Anfragen-Liste = Newsletter-Liste → 400', async () => {
    const { einstellungenPruefen } = await import('@/lib/brevo/einstellungen');
    expect(einstellungenPruefen({ ...EINST, crmQuelle: 'make', newsletterListe: 12, anfragenListe: 12 })).toMatchObject({ ok: false, status: 400 });
    expect(einstellungenPruefen({ ...EINST, crmQuelle: 'make', newsletterListe: 12, anfragenListe: 7 }).ok).toBe(true);
  });
  it('Verzeichnis-Texte innerhalb der Grenzen und nennen die Regeln', async () => {
    const { verarbeitungBrevo } = await import('@/lib/crm/datenschutz');
    const v = verarbeitungBrevo('2026-11-13T08:00:00.000Z');
    expect(v.rechtsgrundlage).toContain('ohne benannte Newsletter-Liste ohne Liste');
    expect(v.toms).toContain('ohne benannte Newsletter-Liste ohne Liste, Newsletter-Formular nur mit Einwilligung');
    expect(v.rechtsgrundlage.length).toBeLessThanOrEqual(800);
    expect(v.toms.length).toBeLessThanOrEqual(1500);
  });
});

describe('B3 · erledigte Abschlüsse bleiben als Grabstein', () => {
  it('nach dem Aufräumen legt derselbe Abschluss keinen zweiten Auftrag an; Grabstein überlebt Speichern/Lesen', async () => {
    const A = await import('@/lib/brevo/ausgang');
    const jetzt = '2026-11-13T08:00:00.000Z';
    const a = A.auftragNeu({ art: 'abschluss', dealId: 'd1', mandatId: 'mb-0000000000000001', anlass: 'fall' } as never, '2026-09-01T08:00:00.000Z');
    expect(a).not.toBeNull();
    let b = A.auftragAblegen(A.ausgangLeer(), a!).bestand;
    b = { ...b, auftraege: { [a!.id]: A.aufKennungen(b.auftraege[a!.id], 'gesendet', '2026-09-01T09:00:00.000Z') } };
    const r = A.ausgangAufraeumen(b, Date.parse(jetzt));
    expect(r.n).toBe(1);
    expect(r.bestand.auftraege).toEqual({});
    expect(r.bestand.abschlussErledigt).toEqual({ [a!.id]: '2026-09-01' });
    const gelesen = A.ausgangLesen(JSON.parse(JSON.stringify(r.bestand)));
    expect(A.auftragAblegen(gelesen, A.auftragNeu({ art: 'abschluss', dealId: 'd1', mandatId: 'mb-0000000000000001', anlass: 'mandatsende' } as never, jetzt)!).neu).toBe(false);
    // Gescheiterte/entfallene Abschlüsse hinterlassen keinen Grabstein (ein neuer Anlauf bleibt möglich).
    const c = { ...A.ausgangLeer(), auftraege: { [a!.id]: A.aufKennungen(a!, 'entfallen', '2026-09-01T09:00:00.000Z') } };
    expect(A.ausgangAufraeumen(c, Date.parse(jetzt)).bestand.abschlussErledigt).toBeUndefined();
  });
});

describe('B4 · Notizen an Brevo idempotent', () => {
  beforeEach(() => { vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL); vi.stubEnv('BREVO_SCHREIBEN', '1'); });
  it('zweiter Aufruf mit derselben Kennung → keine zweite Notiz; Marke ohne Personendaten', async () => {
    const { notizEinmal, notizMarke } = await import('@/lib/brevo/notiz');
    expect(await notizEinmal({ dealId: 'd1', text: 'Fall abgeschlossen.', kennung: 'ba-0123456789abcdef' })).toBe('gesetzt');
    expect(await notizEinmal({ dealId: 'd1', text: 'Fall abgeschlossen.', kennung: 'ba-0123456789abcdef' })).toBe('schonDa');
    expect(fake.notizen).toEqual([{ text: 'Fall abgeschlossen. [MAKE OS ba-0123456789abcdef]', dealIds: ['d1'] }]);
    // Anderer Deal bzw. andere Kennung → eigene Notiz.
    expect(await notizEinmal({ dealId: 'd2', text: 'Fall abgeschlossen.', kennung: 'ba-0123456789abcdef' })).toBe('gesetzt');
    expect(fake.notizen).toHaveLength(2);
    expect(notizMarke('Erika <erika@example.invalid>')).toBe('[MAKE OS erikaerikaexampleinvalid]');
    const lesen = fake.aufrufe.find(x => x.pfad === '/crm/notes' && x.methode === 'GET');
    expect(lesen?.query).toMatchObject({ entity: 'deals', entityIds: 'd1' });
  });
  it('Liste nicht lesbar (Fehler) → nichts geschrieben, Fehler geht an den Aufrufer', async () => {
    const { notizEinmal } = await import('@/lib/brevo/notiz');
    fake.stoerung.push({ status: 500 });
    await expect(notizEinmal({ dealId: 'd1', text: 'x', kennung: 'k' })).rejects.toThrow();
    expect(fake.notizen).toHaveLength(0);
  });
  it('Schreiben aus → „aus“, kein einziger Aufruf an Brevo', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '');
    const { notizEinmal } = await import('@/lib/brevo/notiz');
    expect(await notizEinmal({ dealId: 'd1', text: 'x', kennung: 'k' })).toBe('aus');
    expect(fake.aufrufe).toHaveLength(0);
  });
});

describe('B5 · gemeinsames Stundenbudget für alle Schreibaufrufe', () => {
  beforeEach(() => { vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL); vi.stubEnv('BREVO_SCHREIBEN', '1'); });
  it('rein: Platz nehmen bis zur Grenze, dann Pause bis zum Fensterende; neues Fenster nach einer Stunde', async () => {
    const S = await import('@/lib/brevo/schreibbudget');
    const t0 = Date.parse('2026-11-13T08:00:00.000Z');
    let b = S.platzNehmen(null, t0, 2).neu;
    b = S.platzNehmen(b, t0 + 1000, 2).neu;
    const voll = S.platzNehmen(b, t0 + 600_000, 2);
    expect(voll.ok).toBe(false);
    expect(voll.pauseSek).toBe(3000);
    expect(voll.neu).toMatchObject({ anfragen: 2, abgewiesen: 1 });
    expect(S.budgetSicht(voll.neu, t0 + 600_000, 2)).toMatchObject({ grenze: 2, genutzt: 2, frei: 0, abgewiesen: 1, neuAb: '2026-11-13T09:00:00.000Z' });
    const neu = S.platzNehmen(voll.neu, t0 + 3600_000, 2);
    expect(neu.ok).toBe(true);
    expect(neu.neu).toMatchObject({ beginn: '2026-11-13T09:00:00.000Z', anfragen: 1, abgewiesen: 0 });
  });
  it('voll → BrevoSchreibGrenze (429), nichts gesendet; lesende Aufrufe zählen nicht; sichtbar in Lage und HOI', async () => {
    const S = await import('@/lib/brevo/schreibbudget');
    await db.saveJson(S.BREVO_SCHREIBBUDGET, { beginn: new Date(Date.now() - 60_000).toISOString(), anfragen: S.SCHREIBEN_JE_STUNDE, abgewiesen: 0 });
    const err = await api.brevoSchreiben('/crm/notes', { text: 'x', dealIds: ['d1'] }).catch(e => e);
    expect(err).toBeInstanceOf(api.BrevoSchreibGrenze);
    expect(err.status).toBe(429);
    expect(err.sekunden).toBeGreaterThan(3000);
    expect(fake.aufrufe.filter(x => x.methode !== 'GET')).toHaveLength(0);
    expect(fake.notizen).toHaveLength(0);
    const sicht = await S.schreibBudgetLesen();
    expect(sicht).toMatchObject({ genutzt: S.SCHREIBEN_JE_STUNDE, frei: 0, abgewiesen: 1 });
    const { brevoLage } = await import('@/lib/brevo/lage');
    const { brevoBefunde } = await import('@/lib/hoi/lage');
    const l = await brevoLage();
    expect(l?.schreibBudget).toMatchObject({ abgewiesen: 1 });
    expect(brevoBefunde(l).find(b => b.id === 'brevo-budget')).toMatchObject({ ampel: 'gelb' });
  });
  it('mit Platz: jeder Schreibaufruf zählt im gemeinsamen Fenster', async () => {
    const S = await import('@/lib/brevo/schreibbudget');
    const { notizEinmal } = await import('@/lib/brevo/notiz');
    expect(await notizEinmal({ dealId: 'd1', text: 'x', kennung: 'k1' })).toBe('gesetzt');
    expect(await notizEinmal({ dealId: 'd1', text: 'x', kennung: 'k1' })).toBe('schonDa');
    expect((await S.schreibBudgetLesen()).genutzt).toBe(1);
  });
});

describe('B6 · Zustand nicht lesbar → Fehlerzustand statt 500', () => {
  const KONTEN = [{ id: 'k1', speicher: 'inhaberin', email: 'inhaberin@example.invalid', name: 'Inhaberin Beispiel', rolle: 'inhaber', hash: 'x', salz: 'y', angelegt: '2026-01-01', haushalt: 'haus-b6', teilt: { gesundheit: [] } }];
  const rufe = async (mod: Record<string, (r: Request) => Promise<Response>>, pfad: string) => {
    const r = await mod.GET(new Request(`http://test${pfad}`, { headers: { 'x-make-user': 'inhaberin' } }));
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  };
  it('beschädigter Bestand: /api/brevo → 503 mit Satz, /api/brevo/gewonnen → 503 mit Satz; heil → 200', async () => {
    await db.saveJson('konten', { konten: KONTEN, einladungen: [] });
    const brevo = await import('@/app/api/brevo/route') as never;
    const gewonnen = await import('@/app/api/brevo/gewonnen/route') as never;
    expect((await rufe(brevo, '/api/brevo')).status).toBe(200);
    expect((await rufe(gewonnen, '/api/brevo/gewonnen')).status).toBe(200);
    const { writeFileSync } = await import('node:fs');
    // Klartext bei gesetztem Datenschlüssel → der Bestand wirft beim Lesen (Integritätsschutz) — wie ein nicht lesbarer Bestand im Betrieb.
    writeFileSync(path.join(ordner, 'brevo-einstellungen.json'), JSON.stringify({ stufen: {} }));
    db.leseCacheLeeren();
    const a = await rufe(brevo, '/api/brevo');
    expect(a.status).toBe(503);
    expect(a.json).toMatchObject({ ok: false, lageFehler: true });
    expect(String(a.json.fehler)).toContain('nicht lesbar');
    const b = await rufe(gewonnen, '/api/brevo/gewonnen');
    expect(b.status).toBe(503);
    expect(String(b.json.fehler)).toContain('nicht lesbar');
  });
});

describe('B7 · Netzwerken offline: Erfassungen von VOR dem Umschalten gehen noch durch', () => {
  const KONTEN = [{ id: 'k1', speicher: 'inhaberin', email: 'inhaberin@example.invalid', name: 'Inhaberin Beispiel', rolle: 'inhaber', hash: 'x', salz: 'y', angelegt: '2026-01-01', haushalt: 'haus-b7', teilt: { gesundheit: [] } }];
  const erfassung = (erfasstAm: string) => ({ aktion: 'erfassen', erfassungId: '6f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f', erfasstAm, eventId: 'ev-b7', kontakt: { vorname: 'Anna', nachname: 'Beispiel' }, schritt: 'nur-kontakt', zustaendig: 'inhaberin' });
  const senden = async (body: unknown) => {
    const { POST } = await import('@/app/api/netzwerken/route');
    const r = await POST(new Request('http://test/api/netzwerken', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': 'inhaberin' }, body: JSON.stringify(body) }));
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  };

  it('rein: ohne Brevo nie gesperrt; ohne Zeitpunkt (Altbestand) immer; sonst nur Erfassungen ab dem Umschalten', async () => {
    const { erfassungInBrevo } = await import('@/lib/brevo/einstellungen');
    expect(erfassungInBrevo('2026-11-13T10:00:00.000Z', null)).toBe(false);
    expect(erfassungInBrevo('2026-11-13T10:00:00.000Z', '')).toBe(true);
    expect(erfassungInBrevo('2026-11-13T09:59:59.000Z', '2026-11-13T10:00:00.000Z')).toBe(false);
    expect(erfassungInBrevo('2026-11-13T10:00:00.000Z', '2026-11-13T10:00:00.000Z')).toBe(true);
    expect(erfassungInBrevo('kaputt', '2026-11-13T10:00:00.000Z')).toBe(true);
  });

  it('Zeitpunkt setzt nur der Server: beim Umschalten, bleibt beim erneuten Speichern, fällt beim Ausschalten weg', async () => {
    const s = await import('@/lib/brevo/einstellungen-server');
    const env = { BREVO_API_KEY: FAKE_SCHLUESSEL };
    const an = await s.speichereBrevoEinstellungen({ ...EINST, crmQuelle: 'brevo', crmQuelleSeit: '2000-01-01T00:00:00.000Z' }, (await s.ladeBrevoEinstellungen()).stand, [], env, () => '2026-11-13T10:00:00.000Z');
    expect(an.ok && an.einstellungen.crmQuelleSeit).toBe('2026-11-13T10:00:00.000Z');
    const nochmal = await s.speichereBrevoEinstellungen({ ...EINST, crmQuelle: 'brevo', crmQuelleSeit: '2030-01-01T00:00:00.000Z' }, (await s.ladeBrevoEinstellungen()).stand, [], env, () => '2026-11-14T10:00:00.000Z');
    expect(nochmal.ok && nochmal.einstellungen.crmQuelleSeit).toBe('2026-11-13T10:00:00.000Z');
    expect((await s.ladeBrevoEinstellungen()).einstellungen.crmQuelleSeit).toBe('2026-11-13T10:00:00.000Z');
    const aus = await s.speichereBrevoEinstellungen({ ...EINST, crmQuelle: 'make', crmQuelleSeit: '2026-11-13T10:00:00.000Z' }, (await s.ladeBrevoEinstellungen()).stand, [], env);
    expect(aus.ok && 'crmQuelleSeit' in aus.einstellungen).toBe(false);
  });

  it('Route: Erfassung von davor → kein „läuft in Brevo“; danach → 409 mit Weg; Warteschlange markiert sie als Brevo-Fall', async () => {
    await db.saveJson('konten', { konten: KONTEN, einladungen: [] });
    vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
    const seit = new Date(Date.now() + 60_000).toISOString();
    await db.saveJson('brevo-einstellungen', { ...EINST, crmQuelle: 'brevo', crmQuelleSeit: seit });
    const q = await import('@/lib/brevo/quelle-server');
    expect(await q.brevoAktivSeit()).toBe(seit);
    const vorher = await senden(erfassung(new Date().toISOString()));
    expect(vorher.json.brevo).toBeUndefined();
    await db.saveJson('brevo-einstellungen', { ...EINST, crmQuelle: 'brevo', crmQuelleSeit: new Date(Date.now() - 60_000).toISOString() });
    const nachher = await senden(erfassung(new Date().toISOString()));
    expect(nachher.status).toBe(409);
    expect(nachher.json).toMatchObject({ brevo: true, fehler: q.NETZWERKEN_IN_BREVO });
    expect(q.NETZWERKEN_IN_BREVO).toContain('in Brevo anlegen');
    const { bewerten } = await import('@/lib/netzwerken/warteschlange');
    expect(bewerten(409, nachher.json)).toMatchObject({ art: 'fehler', brevo: true });
    expect(bewerten(409, { fehler: 'anderes' })).not.toHaveProperty('brevo');
  });
});

describe('B8 · Register- und Verzeichnistext „Neuer Kunde“ nennen nur, was MAKE OS holt', () => {
  it('Ansprechpartner nur Vorname, Nachname, E-Mail — kein Telefon, keine Position; alte Verzeichnis-Fassung wird gehoben', async () => {
    const { registerEintrag } = await import('@/lib/crm/speicher-register');
    const e = registerEintrag('brevo-gewonnen--haus-b8');
    expect(e).not.toBeNull();
    const text = JSON.stringify(e);
    expect(text).toContain('nur Vorname, Nachname, E-Mail');
    expect(text).not.toMatch(/Ansprechpartner \(Name, E-Mail, Telefon, Position\)/);
    const { kontaktAus } = await import('@/lib/brevo/gewonnen');
    expect(Object.keys(kontaktAus({ email: 'a@example.invalid', attributes: { FIRSTNAME: 'Anna', LASTNAME: 'Beispiel', SMS: '+4930123', JOB_TITLE: 'GF' } }, '7') ?? {}).sort()).toEqual(['brevoId', 'email', 'nachname', 'vorname']);
    const { verarbeitungBrevo, alteFassungenHeben, VV_BREVO_DATEN_F } = await import('@/lib/crm/datenschutz');
    const v = verarbeitungBrevo('2026-11-13T08:00:00.000Z');
    expect(v.daten).toContain('ein Ansprechpartner (Vorname, Nachname, E-Mail)');
    expect(v.daten).not.toContain('Telefon, Position');
    expect(v.daten.length).toBeLessThanOrEqual(800);
    // Die Fassung vor B8 (seit 13.11. spät steht der Daten-Text eigenständig — „Mail-Vorlagen“ kam dazu, die Ersetzung allein ergäbe keine alte Fassung).
    expect(VV_BREVO_DATEN_F).toContain('ein Ansprechpartner (Name, E-Mail, Telefon, Position)');
    const alt = { ...v, daten: VV_BREVO_DATEN_F };
    expect(alteFassungenHeben([alt])[0].daten).toBe(v.daten);
  });
});
