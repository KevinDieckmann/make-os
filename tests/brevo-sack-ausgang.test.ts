// Brevo — Sackgassen geschlossen, Ausgang (14.11.2026, Branch brevo-sack; Kevin: „keine Daten dürfen ins Leere laufen“):
// H2 Art. 17 löscht den Kontakt auch in Brevo (Auftrag im Ausgang, nur die Adresse, nach Erfolg weg, 404 = erledigt, sonst „noch zu löschen“) ·
// M4 Frist räumt nur Erledigtes, ein gescheiterter Auftrag blockiert kein neues Ablegen, „erneut“ per Klick (Dienstweg 403), Glocke an den Inhaber,
// Liste „nicht gesendet“ mit Grund. Kein Netz, erfundene Daten (@example.invalid).
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';
import {
  BREVO_AUSGANG, ausgangAufraeumen, ausgangLeer, ausgangNichtGesendet, auftragAblegen, auftragErneut, auftragNeu, loeschKennung, loeschenOffen,
  type AusgangBestand,
} from '@/lib/brevo/ausgang';
import { merkmaleVon } from '@/lib/crm/person-weitere';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-sack-ausgang-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-sack-ausgang', MAKE_OS_KEY: 'dienst-test-brevo-sack-ausgang', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault'), MAKE_OS_BRAIN_INDEX: p.join(o, 'brain-index.sqlite') });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

const JETZT = '2026-11-14T10:00:00.000Z';
const ADRESSE = 'erika.loeschen@example.invalid';

describe('Lösch-Aufträge und Ausgang (rein)', () => {
  it('Lösch-Auftrag trägt nur die Adresse; feste Kennung, keine ungültige Adresse', () => {
    const a = auftragNeu({ art: 'loeschen', adresse: ADRESSE }, JETZT)!;
    expect(a.id).toBe(loeschKennung(ADRESSE));
    expect(a.id).not.toContain('@');
    expect(Object.keys(a).sort()).toEqual(['adresse', 'angelegt', 'art', 'id', 'status', 'versuche'].sort());
    expect(auftragNeu({ art: 'loeschen', adresse: 'kein-at' }, JETZT)).toBeNull();
    expect(auftragNeu({ art: 'loeschen', adresse: 'a b@example.invalid' }, JETZT)).toBeNull();
  });
  it('gescheitert blockiert kein neues Ablegen (M4) — dieselbe Kennung ersetzt den gescheiterten', () => {
    const a = auftragNeu({ art: 'eingang', quelle: 'anfrage', kennung: 'fu-1', kontaktId: 'c-1', formular: 'kontaktformular' }, JETZT)!;
    const b: AusgangBestand = { ...ausgangLeer(), auftraege: { [a.id]: { ...a, status: 'gescheitert', grund: 'Brevo lehnt ab (400)', erledigtAm: JETZT } } };
    const r = auftragAblegen(b, a);
    expect(r.neu).toBe(true);
    expect(r.bestand.auftraege[a.id].status).toBe('offen');
    // offen bzw. gesendet bleibt idempotent
    expect(auftragAblegen(r.bestand, a).neu).toBe(false);
  });
  it('„erneut“: nur Gescheitertes → offen, Versuche 0, ohne Grund', () => {
    const a = auftragNeu({ art: 'loeschen', adresse: ADRESSE }, JETZT)!;
    const b: AusgangBestand = { ...ausgangLeer(), auftraege: { [a.id]: { ...a, status: 'gescheitert', versuche: 6, grund: 'Brevo nicht erreichbar (6 Versuche)', erledigtAm: JETZT } } };
    const r = auftragErneut(b, a.id)!;
    expect(r.auftraege[a.id]).toMatchObject({ status: 'offen', versuche: 0 });
    expect(r.auftraege[a.id].grund).toBeUndefined();
    expect(auftragErneut(r, a.id)).toBeNull();
    expect(auftragErneut(b, 'ba-0000000000000000')).toBeNull();
  });
  it('Frist räumt nur gesendet/entfallen — offen und gescheitert bleiben (M4)', () => {
    const alt = '2026-09-01T00:00:00.000Z';
    const mk = (k: string, status: 'offen' | 'gescheitert' | 'gesendet' | 'entfallen') => ({ ...auftragNeu({ art: 'eingang', quelle: 'q', kennung: k, kontaktId: 'c-1', formular: 'website' }, alt)!, status, ...(status !== 'offen' ? { erledigtAm: alt } : {}) });
    const auftraege = Object.fromEntries((['offen', 'gescheitert', 'gesendet', 'entfallen'] as const).map(s => { const a = mk(s, s); return [a.id, a]; }));
    const r = ausgangAufraeumen({ ...ausgangLeer(), auftraege }, Date.parse(JETZT));
    expect(r.n).toBe(2);
    expect(Object.values(r.bestand.auftraege).map(a => a.status).sort()).toEqual(['gescheitert', 'offen']);
  });
  it('Liste „nicht gesendet“: gescheitert zuerst, mit festem Grund, nie eine Adresse; Zahl der offenen Löschungen', () => {
    const l = { ...auftragNeu({ art: 'loeschen', adresse: ADRESSE }, JETZT)!, status: 'gescheitert' as const, grund: 'Brevo lehnt ab (400)', erledigtAm: JETZT };
    const e = { ...auftragNeu({ art: 'eingang', quelle: 'q', kennung: 'x', kontaktId: 'c-1', formular: 'website' }, JETZT)!, status: 'entfallen' as const, grund: 'Sperrliste', erledigtAm: '2026-11-14T11:00:00.000Z' };
    const b: AusgangBestand = { ...ausgangLeer(), auftraege: { [l.id]: l, [e.id]: e } };
    const z = ausgangNichtGesendet(b);
    expect(z.map(x => x.status)).toEqual(['gescheitert', 'entfallen']);
    expect(JSON.stringify(z)).not.toContain('@');
    expect(loeschenOffen(b)).toBe(1);
    expect(loeschenOffen(b, ['andere@example.invalid'])).toBe(0);
  });
});

// ── Server ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let A: typeof import('@/lib/brevo/ausgang-server');
let W: typeof import('@/lib/crm/person-weitere');
let route: { POST: (r: Request) => Promise<Response>; GET: (r: Request) => Promise<Response> };
const aufrufe: { methode: string; url: string }[] = [];
let antwort = 204;

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied') =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, haushalt: 'test-haus' });
const ausgang = async () => (await db.loadJson<AusgangBestand>(BREVO_AUSGANG));

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  A = await import('@/lib/brevo/ausgang-server');
  W = await import('@/lib/crm/person-weitere');
  route = await import('../app/api/brevo/route') as typeof route;
});
afterAll(async () => {
  api._fetchSetzen(null); vi.unstubAllEnvs();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => undefined);
  rmSync(ordner, { recursive: true, force: true });
});
beforeEach(async () => {
  vi.stubEnv('BREVO_API_KEY', 'brevo-pruef-schluessel-'.padEnd(40, 'k'));
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  aufrufe.length = 0; antwort = 204;
  api._fetchSetzen(async (u: string, i?: RequestInit) => { aufrufe.push({ methode: i?.method ?? 'GET', url: String(u) }); return new Response(null, { status: antwort }); });
  await db.saveJson('konten', { konten: [konto('k1', 'kevin', 'inhaber'), konto('k2', 'malin', 'mitglied')], einladungen: [] });
  await db.bestandEntfernen(BREVO_AUSGANG).catch(() => undefined);
  await db.bestandEntfernen('meldungen--kevin').catch(() => undefined);
  await db.bestandEntfernen('brevo-schreib-budget').catch(() => undefined);
});

describe('Art. 17 in Brevo (H2)', () => {
  it('löscht per DELETE über die Adresse; nach Erfolg ist der Auftrag (samt Adresse) weg', async () => {
    const r = await A.brevoLoeschenJetzt([ADRESSE, 'info@firma-beispiel.invalid']);
    expect(r).toEqual({ geloescht: 1, offen: 0 });
    const del = aufrufe.filter(a => a.methode === 'DELETE');
    expect(del).toHaveLength(1);
    expect(del[0].url).toContain(`/contacts/${encodeURIComponent(ADRESSE)}`);
    expect(del[0].url).toContain('identifierType=email_id');
    expect(JSON.stringify(await ausgang())).not.toContain(ADRESSE);
  });
  it('404 = Brevo kannte den Kontakt nicht = erledigt', async () => {
    antwort = 404;
    expect(await A.brevoLoeschenJetzt([ADRESSE])).toEqual({ geloescht: 1, offen: 0 });
  });
  it('ohne BREVO_SCHREIBEN: abgelegt, nichts gesendet, „noch zu löschen (1)“ — idempotent', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '');
    expect(await A.brevoLoeschenJetzt([ADRESSE])).toEqual({ geloescht: 0, offen: 1 });
    expect(await A.brevoLoeschenJetzt([ADRESSE])).toEqual({ geloescht: 0, offen: 1 });
    expect(aufrufe).toHaveLength(0);
    expect(Object.keys((await ausgang())!.auftraege)).toEqual([loeschKennung(ADRESSE)]);
    // später mit Schalter: der Takt holt es nach
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    await A.ausgangSenden();
    expect(aufrufe.filter(a => a.methode === 'DELETE')).toHaveLength(1);
    expect(Object.keys((await ausgang())!.auftraege)).toEqual([]);
  });
  it('ohne eingerichtetes Brevo: kein Bestand, kein Aufruf', async () => {
    vi.stubEnv('BREVO_API_KEY', '');
    expect(await A.brevoLoeschenJetzt([ADRESSE])).toEqual({ geloescht: 0, offen: 0 });
    expect(await ausgang()).toBeNull();
  });
  it('5xx → bleibt offen mit Backoff (Wiederholung über den Ausgang)', async () => {
    antwort = 503;
    expect(await A.brevoLoeschenJetzt([ADRESSE])).toEqual({ geloescht: 0, offen: 1 });
    const a = (await ausgang())!.auftraege[loeschKennung(ADRESSE)];
    expect(a).toMatchObject({ status: 'offen', versuche: 1 });
    expect(a.naechsterVersuch).toBeTruthy();
  });
  it('Art. 17 einer Person räumt ihre Ausgangs-Aufträge, der Lösch-Auftrag bleibt', async () => {
    const e = auftragNeu({ art: 'eingang', quelle: 'q', kennung: 'x', kontaktId: 'c-1', formular: 'website' }, JETZT)!;
    const l = auftragNeu({ art: 'loeschen', adresse: ADRESSE }, JETZT)!;
    const wirkung = W.WEITERE_SPEICHER.find(s => s.name === BREVO_AUSGANG)!;
    const r = wirkung.wirkung({ ...ausgangLeer(), auftraege: { [e.id]: e, [l.id]: l } } as unknown as Record<string, unknown>, merkmaleVon('c-1', { vorname: 'Erika', nachname: 'Beispiel', email: ADRESSE }));
    expect(r.n).toBe(1);
    expect(Object.keys((r.neu as unknown as AusgangBestand).auftraege)).toEqual([l.id]);
  });
});

describe('Gescheitertes: Glocke und „erneut“ (M4)', () => {
  const nachGescheitert = async () => {
    antwort = 400;
    await A.brevoLoeschenJetzt([ADRESSE]);
    const a = (await ausgang())!.auftraege[loeschKennung(ADRESSE)];
    expect(a.status).toBe('gescheitert');
    return a.id;
  };
  const anfrage = (body: unknown, kopf: Record<string, string>) =>
    route.POST(new Request('http://localhost/api/brevo', { method: 'POST', headers: { 'content-type': 'application/json', ...kopf }, body: JSON.stringify(body) }));

  it('endgültig gescheitert → bleibt sichtbar + EINE Glocke an den Inhaber, ohne Adresse', async () => {
    await nachGescheitert();
    const m = await db.loadJson<{ eintraege: { art: string; titel: string }[] }>('meldungen--kevin');
    const brevo = (m?.eintraege ?? []).filter(x => x.titel.startsWith('Brevo:'));
    expect(brevo).toHaveLength(1);
    expect(brevo[0].titel).not.toContain('@');
    expect(await db.loadJson('meldungen--malin')).toBeNull();
  });
  it('Route „ausgang-erneut“: Dienstweg 403, Mitglied mit Sitzung → offen, unbekannt → 404, kaputte Kennung → 400', async () => {
    const id = await nachGescheitert();
    const dienst = await anfrage({ aktion: 'ausgang-erneut', id }, { 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': 'kevin', 'x-forwarded-for': '127.0.0.1' });
    expect([401, 403]).toContain(dienst.status);
    expect((await ausgang())!.auftraege[id].status).toBe('gescheitert');
    expect((await anfrage({ aktion: 'ausgang-erneut', id: 'kaputt' }, { 'x-make-user': 'kevin' })).status).toBe(400);
    expect((await anfrage({ aktion: 'ausgang-erneut', id: 'ba-0000000000000000' }, { 'x-make-user': 'kevin' })).status).toBe(404);
    const ok = await anfrage({ aktion: 'ausgang-erneut', id }, { 'x-make-user': 'kevin' });
    expect(ok.status).toBe(200);
    expect((await ausgang())!.auftraege[id]).toMatchObject({ status: 'offen', versuche: 0 });
    const x = await ok.json() as { ausgangNichtGesendet?: unknown[]; loeschenOffen?: number };
    expect(x.loeschenOffen).toBe(1);
    expect(JSON.stringify(x)).not.toContain(ADRESSE);
  });
});
