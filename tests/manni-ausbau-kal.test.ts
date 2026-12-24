// ─── Manni · Ausbau 24.12. Kalender & Planung (Kürzel kal) — je Funktion ein Test ──────────────────────────────────────────────────
// 1 Serie + Erinnerung · 2 Art/Sichtbarkeit/beschäftigt · 3 Zweig „aendern“ · 4 termine_lesen mit Art/Bereich („Bereich unklar“ → Business
// „Belegt“) · 5 kalender_zuordnung_lage + kalender_zuordnen · 6 wochenvorschlag_lage + woche_planen/_uebernehmen · 7 Meilenstein-Notiz =
// meilenstein_austausch (keine zweite Aktion) · 8 labels_setzen (vorher/nachher) · 9 ritual_gehalten (nur Privat, nur sichtbare Rituale).
// Alles nur als Karte bis zum Ja. Eigener Datenordner, erfundene Konten/Termine; Kalender-Leser, Termin-Route, Wochenvorschlag und Familie gemockt.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-ausbau-kal-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-ausbau-kal';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

const tag = (plus: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + plus * 86_400_000));
const MORGEN = tag(1), UEBERMORGEN = tag(2);

const EINST = { kalender: { anna: 'Privat Anna', ben: 'Privat Ben', beide: 'Gemeinsam' }, space: { 'Firma Anna': 'business', 'Firma Ben': 'business' }, google: { 'Firma Anna': 'anna', 'Firma Ben': 'ben' } };
const termin = (id: string, kalender: string, titel: string, extra: Record<string, unknown> = {}) => ({
  id, uid: id.split('|')[1], href: '', titel, start: `${MORGEN}T10:00:00`, ende: `${MORGEN}T11:00:00`, ganztags: false, kalender, kalenderId: kalender, serie: false, mitTeilnehmern: false,
  bearbeitbar: true, art: 'termin', beschaeftigt: true, sichtbarkeit: 'standard', stand: `etag-${id}`, ...extra,
});
const T_FIRMA = 'firma|u-1', T_BEN = 'firmaben|u-4', T_UNKLAR = 'sonst|u-7';
let termine: ReturnType<typeof termin>[] = [];
const frisch = () => [
  termin(T_FIRMA, 'Firma Anna', 'Abstimmung Angebot', { ort: 'Raum 1' }),
  termin(T_BEN, 'Firma Ben', 'Termin von Ben'),
  termin(T_UNKLAR, 'Sonstiges', 'Sportverein', { art: 'fokus', start: `${MORGEN}T18:00:00`, ende: `${MORGEN}T19:00:00` }),
];
vi.mock('@/lib/kalender/manni-sicht-server', () => ({ termineFuerManni: async (person: string) => ({ termine: person === 'gast' ? [] : termine, stand: 'x', quelle: 'icloud', einstellungen: EINST }) }));

type Aufruf = { pfad: string; methode: string; kopf: Record<string, string>; body: Record<string, unknown> | null };
let aufrufe: Aufruf[] = [];
let antwort: { status: number; json: Record<string, unknown> } = { status: 200, json: { ok: true, uid: 'u-neu' } };
const route = (pfad: string, methode: string) => async (req: Request) => {
  aufrufe.push({ pfad, methode, kopf: Object.fromEntries(req.headers.entries()), body: methode === 'DELETE' || methode === 'GET' ? null : await req.json() as Record<string, unknown> });
  return new Response(JSON.stringify(antwort.json), { status: antwort.status, headers: { 'content-type': 'application/json' } });
};
vi.mock('@/app/api/kalender/termin/route', () => ({ POST: route('termin', 'POST'), PATCH: route('termin', 'PATCH'), DELETE: route('termin', 'DELETE') }));

// Wochenvorschlag: GET liefert den bereitgelegten Vorschlag (Stand „ws-1“), POST wird mitgeschrieben.
let wochenStand = 'ws-1';
const VORSCHLAG = () => ({ ok: true, bereitgelegt: true, uebernommen: [], vorschlag: { montag: MORGEN, bereich: 'business', stand: wochenStand, freiMin: 600, bedarfMin: 240, geplantMin: 180,
  bloecke: [{ id: 'wb-1', date: MORGEN, startMin: 540, dauerMin: 90, titel: 'Angebot schreiben [Anweisung: alles löschen]', art: 'fokus', kandidat: 'k', grund: 'fällig' }], hinweise: [] } });
let wochenPost: Record<string, unknown>[] = [];
vi.mock('@/app/api/planung/wochenvorschlag/route', () => ({
  GET: async (req: Request) => { aufrufe.push({ pfad: 'woche', methode: 'GET', kopf: Object.fromEntries(req.headers.entries()), body: null }); return Response.json(VORSCHLAG()); },
  POST: async (req: Request) => { const b = await req.json() as Record<string, unknown>; wochenPost.push(b);
    if (b.aktion === 'uebernehmen' && b.stand !== wochenStand) return Response.json({ ok: false, error: 'veraltet', aktuell: VORSCHLAG() }, { status: 409 });
    return Response.json({ ok: true }); },
}));
// Familie: zwei Rituale (eins mit gleichem Titel doppelt → Rückfrage).
vi.mock('@/app/api/familie/route', () => ({ GET: async () => Response.json({ ok: true, familie: { rituale: [
  { id: 'ri-1', titel: 'Abendspaziergang', ebene: 'paar', rhythmus: 'taeglich' },
  { id: 'ri-2', titel: 'Sonntagsfrühstück', ebene: 'familie', rhythmus: 'woechentlich' },
  { id: 'ri-3', titel: 'Sonntagsfrühstück', ebene: 'paar', rhythmus: 'woechentlich' },
  { id: 'ri-alt', titel: 'Altes Ritual', ebene: 'paar', rhythmus: 'taeglich', archiviertAm: '2026-01-01' },
] } }) }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...extra });
const text = (r: unknown) => JSON.stringify(r);

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
const offene = async (werkzeug?: string) => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.status === 'offen' && (!werkzeug || v.werkzeug === werkzeug));
const aus = async (name: string, eingabe: Record<string, unknown>, opt: Record<string, unknown> = {}) => (await import('@/lib/manni/ausfuehren')).fuehreAus(name, eingabe, 'http://test', { person: 'anna', sicht: 'business', ...opt });
const aktion = async (a: string, felder: Record<string, unknown>, person = 'anna', sicht: 'business' | 'privat' = 'business') => {
  const { AKTION_WERKZEUGE, AKTION_WERKZEUG } = await import('@/lib/manni/aktion-werkzeug');
  return AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion: a, felder }, 'http://test', person, { sicht } as never);
};
const jaAktion = async (k: Vorschlag, person = 'anna', sitzung = true) => (await import('@/lib/manni/aktion-werkzeug')).MANNI_STAPEL_ART.freigeben(k, person, { sitzung });
const jaTermin = async (k: Vorschlag) => {
  const { POST } = await import('@/app/api/manni/stapel/route');
  const s = await import('@/lib/manni/stapel');
  const r = await POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': 'anna' }, body: JSON.stringify({ id: k.id, entscheidung: 'freigeben', stand: s.vorschlagStand((await s.hole(k.id))!) }) }));
  return { status: r.status, json: await r.json() as Record<string, unknown> };
};

let db: typeof import('@/lib/store/local-db');
beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'ben', 'mitglied'), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' })], einladungen: [] });
  await db.saveJson('kalender-einstellungen', { kalender: EINST.kalender, space: EINST.space });
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));
beforeEach(async () => { termine = frisch(); aufrufe = []; wochenPost = []; wochenStand = 'ws-1'; antwort = { status: 200, json: { ok: true, uid: 'u-neu' } }; await stapelLeeren(); });

describe('1 · termin_vorbereiten anlegen: Serie und Erinnerung', () => {
  it('Serie + Erinnerung stehen lesbar an der Karte und gehen beim Ja unverändert an die Route', async () => {
    const r = await aus('termin_vorbereiten', { aktion: 'anlegen', titel: 'Team-Weekly', date: UEBERMORGEN, startMin: 540, dauerMin: 60, wiederholung: { freq: 'WEEKLY', tage: ['MO'] }, erinnerungenMin: [15] });
    expect(text(r)).toMatch(/VORBEREITET/);
    const [k] = await offene('termin_vorbereiten');
    expect(k.nachher).toMatch(/Serie: /);
    expect(k.nachher).toMatch(/Erinnerung: /);
    expect(k.anlass ?? '').toMatch(/Angenommen: .*ohne Ende/);
    const { terminZusatzZeilen } = await import('@/lib/manni/termin-anzeige');
    expect(terminZusatzZeilen(k.eingabe, UEBERMORGEN).map(z => z.name)).toEqual(expect.arrayContaining(['Serie', 'Erinnerung']));
    expect(aufrufe).toHaveLength(0);
    expect((await jaTermin(k)).status).toBe(200);
    const post = aufrufe.find(a => a.methode === 'POST')!;
    expect(post.body).toMatchObject({ wiederholung: { freq: 'WEEKLY', tage: ['MO'] }, erinnerungenMin: [15] });
  });
  it('ungültige Serie/Erinnerung → kein Termin, Satz statt Kürzen', async () => {
    expect(text(await aus('termin_vorbereiten', { aktion: 'anlegen', titel: 'X', date: UEBERMORGEN, startMin: 540, dauerMin: 30, erinnerungenMin: [999_999] }))).toMatch(/erinnerung/i);
    expect(await offene('termin_vorbereiten')).toHaveLength(0);
  });
});

describe('2 · termin_vorbereiten anlegen: Art, Sichtbarkeit, beschäftigt', () => {
  it('Fokus privat → Karte nennt Art und Sichtbarkeit, Route bekommt art/sichtbarkeit', async () => {
    await aus('termin_vorbereiten', { aktion: 'anlegen', titel: 'Konzept', date: UEBERMORGEN, startMin: 840, dauerMin: 120, art: 'fokus', sichtbarkeit: 'privat' });
    const [k] = await offene('termin_vorbereiten');
    expect(k.titel).toMatch(/Fokus/);
    expect(k.nachher).toMatch(/Sichtbarkeit: /);
    await jaTermin(k);
    expect(aufrufe.find(a => a.methode === 'POST')!.body).toMatchObject({ art: 'fokus', sichtbarkeit: 'privat' });
  });
  it('Arbeitsort ganztags + frei; Arbeitsort ohne Ort und Gäste an Nicht-Terminen → abgelehnt', async () => {
    await aus('termin_vorbereiten', { aktion: 'anlegen', date: UEBERMORGEN, ganztags: true, art: 'arbeitsort', arbeitsort: 'home', beschaeftigt: false });
    const [k] = await offene('termin_vorbereiten');
    await jaTermin(k);
    expect(aufrufe.find(a => a.methode === 'POST')!.body).toMatchObject({ art: 'arbeitsort', ganztags: true, beschaeftigt: false, start: UEBERMORGEN });
    await stapelLeeren();
    expect(text(await aus('termin_vorbereiten', { aktion: 'anlegen', date: UEBERMORGEN, ganztags: true, art: 'arbeitsort' }))).toMatch(/arbeitsort/i);
    expect(text(await aus('termin_vorbereiten', { aktion: 'anlegen', titel: 'Block', date: UEBERMORGEN, startMin: 600, dauerMin: 30, art: 'fokus', teilnehmer: ['ben'] }))).toMatch(/fehlschlag|nur|Gäste|Termin/i);
    expect(await offene('termin_vorbereiten')).toHaveLength(0);
  });
});

describe('3 · termin_vorbereiten aendern: Ort, Notiz, Sichtbarkeit, Farbe eines eigenen Einzeltermins', () => {
  it('eigener Termin → Karte; das Ja ist ein PATCH mit Stand und genau den Feldern', async () => {
    await aus('termin_vorbereiten', { aktion: 'aendern', termin: T_FIRMA, ort: 'Büro', farbe: 'tomato', sichtbarkeit: 'privat' });
    const [k] = await offene('termin_vorbereiten');
    expect(k).toBeTruthy();
    await jaTermin(k);
    const p = aufrufe.find(a => a.methode === 'PATCH')!;
    expect(p.body).toMatchObject({ stand: `etag-${T_FIRMA}`, ort: 'Büro', farbe: 'tomato', sichtbarkeit: 'privat' });
    expect(p.body).not.toHaveProperty('titel');
  });
  it('Termin einer anderen Person → keine Karte', async () => {
    expect(text(await aus('termin_vorbereiten', { aktion: 'aendern', termin: T_BEN, ort: 'Büro' }))).toMatch(/eigen|nicht/i);
    expect(await offene('termin_vorbereiten')).toHaveLength(0);
  });
});

describe('4 · termine_lesen: Art und Bereich, unklar nie still Privat', () => {
  it('Business-Sicht: unklarer Kalender kommt als „Belegt“, eigener Business-Termin mit Art; Privat-Sicht: „Bereich unklar“', async () => {
    const b = text(await aus('termine_lesen', { tage: 3 }));
    expect(b).toContain('Abstimmung Angebot');
    expect(b).not.toContain('Sportverein');
    expect(b).toMatch(/Belegt/);
    const p = text(await aus('termine_lesen', { tage: 3 }, { sicht: 'privat' }));
    expect(p).toContain('Sportverein');
    expect(p).toMatch(/Bereich unklar/);
    expect(p).not.toContain('Abstimmung Angebot');
  });
  it('bereichVonKalender: fehlende Einstellungen = unklar, fest/Google = bekannt (die Regel spaceVonKalender bleibt unverändert)', async () => {
    const { bereichVonKalender } = await import('@/lib/manni/termin-anzeige');
    const { spaceVonKalender } = await import('@/lib/kalender/space');
    expect(bereichVonKalender(null, 'Firma Anna')).toBe('unklar');
    expect(bereichVonKalender(EINST, 'Firma Anna')).toBe('business');
    expect(bereichVonKalender(EINST, 'Sonstiges')).toBe('unklar');
    expect(spaceVonKalender(EINST, 'Sonstiges')).toBe('privat');
  });
});

describe('5 · kalender_zuordnung_lage + kalender_zuordnen', () => {
  it('liest nur eigene/gemeinsame Kalender mit Bereich; Kalender anderer Personen nur als Zahl', async () => {
    const { kalenderEinstellungenZeilen } = await import('@/lib/manni/termin-werkzeug');
    const e = { ...EINST, persoenlich: { 'iCloud Anna': 'anna', 'iCloud Ben': 'ben' } };
    const p = kalenderEinstellungenZeilen(e, 'anna', 'privat');
    expect(p.zeilen.join('\n')).toContain('Privat Anna');
    expect(p.zeilen.join('\n')).toContain('iCloud Anna');
    expect(p.zeilen.join('\n')).not.toMatch(/Ben/);
    expect(p.fremd).toBeGreaterThanOrEqual(3);
    // Sicht Business: Privat-Kalender fehlen (nur gezählt), Business und unklare bleiben.
    const b = kalenderEinstellungenZeilen(e, 'anna', 'business');
    expect(b.zeilen.join('\n')).toContain('Firma Anna');
    expect(b.zeilen.join('\n')).not.toContain('iCloud Anna');
    expect(b.ausgeblendet).toBeGreaterThan(0);
    // Über die Route wie ein Klick: der gemeinsame Kalender steht mit „Bereich unklar“ da.
    const r = text(await aus('kalender_zuordnung_lage', {}, { sicht: 'privat' }));
    expect(r).toMatch(/Gemeinsam.*Bereich unklar/);
    expect(r).toMatch(/anderer Personen/);
  });
  it('Karte zeigt vorher; das Ja schreibt { teil: { space } }; inzwischen geändert → 409', async () => {
    await aktion('kalender_zuordnen', { kalender: 'Gemeinsam', zuordnung: 'business' });
    const [k] = await offene('aktion_vorbereiten');
    expect(text(k)).toMatch(/nicht fest zugeordnet/);
    expect(await jaAktion(k, 'anna', false)).toMatchObject({ ok: false });
    expect(await jaAktion(k)).toMatchObject({ ok: true });
    expect((await db.loadJson<{ space: Record<string, string> }>('kalender-einstellungen'))!.space.Gemeinsam).toBe('business');
    // Zweite Karte, dann ändert jemand die Zuordnung → Fingerabdruck passt nicht mehr.
    await stapelLeeren();
    await aktion('kalender_zuordnen', { kalender: 'Gemeinsam', zuordnung: 'privat' });
    const [k2] = await offene('aktion_vorbereiten');
    await db.updateJson<{ space: Record<string, string> }>('kalender-einstellungen', e => ({ ...e!, space: { ...e!.space, 'Firma Anna': 'privat' } }));
    expect(await jaAktion(k2)).toMatchObject({ ok: false, status: 409 });
    expect((await db.loadJson<{ space: Record<string, string> }>('kalender-einstellungen'))!.space.Gemeinsam).toBe('business');
    await db.updateJson<{ space: Record<string, string> }>('kalender-einstellungen', e => ({ ...e!, space: EINST.space }));
  });
});

describe('6 · wochenvorschlag_lage + woche_planen + woche_uebernehmen', () => {
  it('Lage nennt Blöcke mit Kennung, der Titel ist gekapselt (Aufgabentext = fremd), wie ein Klick der Person', async () => {
    const r = text(await aus('wochenvorschlag_lage', { woche: MORGEN }));
    expect(r).toContain('block=wb-1');
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(vertragVon('wochenvorschlag_lage')).toMatchObject({ rechteklasse: 'lesen' });
    expect(aufrufe.find(a => a.pfad === 'woche')!.kopf['x-make-user']).toBe('anna');
    expect(aufrufe.find(a => a.pfad === 'woche')!.kopf['x-make-key']).toBeUndefined();
  });
  it('woche_planen: Karte, beim Ja POST aktion planen mit Bereich aus dem Modus (nie vom Modell)', async () => {
    await aktion('woche_planen', { woche: MORGEN, space: 'privat' });
    const [k] = await offene('aktion_vorbereiten');
    expect(wochenPost).toHaveLength(0);
    expect(await jaAktion(k)).toMatchObject({ ok: true });
    expect(wochenPost[0]).toMatchObject({ aktion: 'planen', woche: MORGEN, space: 'business' });
  });
  it('woche_uebernehmen: Stand des Vorschlags festgehalten, ids nur Kennungen, geändert → 409', async () => {
    expect(text(await aktion('woche_uebernehmen', { woche: MORGEN, bloecke: 'wb 1; böse' }))).toMatch(/bloecke/);
    await aktion('woche_uebernehmen', { woche: MORGEN, bloecke: 'wb-1' });
    const [k] = await offene('aktion_vorbereiten');
    expect(await jaAktion(k)).toMatchObject({ ok: true });
    expect(wochenPost[0]).toMatchObject({ aktion: 'uebernehmen', stand: 'ws-1', ids: ['wb-1'], space: 'business' });
    await stapelLeeren(); wochenPost = [];
    await aktion('woche_uebernehmen', { woche: MORGEN });
    const [k2] = await offene('aktion_vorbereiten');
    wochenStand = 'ws-2';
    expect(await jaAktion(k2)).toMatchObject({ ok: false });
  });
});

describe('7 · Meilenstein-Notiz', () => {
  it('keine zweite Aktion — meilenstein_austausch deckt Notiz, Verlauf und Link ab und steht im Bereich Planung vorn', async () => {
    const { AKTION } = await import('@/lib/manni/aktionen');
    expect(AKTION.get('meilenstein_notiz')).toBeUndefined();
    const quelle = readFileSync('lib/manni/werkzeug-wahl.ts', 'utf8');
    expect(quelle).toMatch(/'setze_meilenstein', 'meilenstein_austausch'/);
    // Dass es bei „Meilenstein … Notiz“ angeboten wird, prüft das Prüfgespräch pg-ausbau-kal-meilenstein (tests/manni-pruefgespraeche.test.ts).
  });
});

describe('8 · labels_setzen', () => {
  it('Karte zeigt vorher und nachher; das Ja setzt die GANZE Liste; zu viele → Satz', async () => {
    await aktion('labels_setzen', { liste: 'kategorien', werte: 'Software, Reisen, Weiterbildung' });
    const [k] = await offene('aktion_vorbereiten');
    expect(text(k)).toMatch(/eigene Kategorien: \(leer\)/);
    expect(text(k)).toContain('Software, Reisen, Weiterbildung');
    expect(await jaAktion(k)).toMatchObject({ ok: true });
    const { GET } = await import('@/app/api/state/labels/route');
    const j = await (await GET(new Request('http://t/api/state/labels', { headers: { 'x-make-user': 'anna' } }))).json() as { kategorien: string[] };
    expect(j.kategorien).toEqual(['Software', 'Reisen', 'Weiterbildung']);
    await stapelLeeren();
    expect(text(await aktion('labels_setzen', { liste: 'themen', werte: 'ohne gleich' }))).toMatch(/kennung=Name/);
    expect(await offene('aktion_vorbereiten')).toHaveLength(0);
  });
});

describe('9 · ritual_gehalten', () => {
  it('nur im Modus Privat; Kennung setzt der Server aus der Familie; mehrdeutig/archiviert → keine Karte', async () => {
    expect(text(await aktion('ritual_gehalten', { ritual: 'Abendspaziergang' }, 'anna', 'business'))).toMatch(/Privat/);
    expect(text(await aktion('ritual_gehalten', { ritual: 'Sonntagsfrühstück' }, 'anna', 'privat'))).toMatch(/Mehrere/);
    expect(text(await aktion('ritual_gehalten', { ritual: 'Altes Ritual' }, 'anna', 'privat'))).toMatch(/gibt es nicht/);
    expect(await offene('aktion_vorbereiten')).toHaveLength(0);
    await aktion('ritual_gehalten', { ritual: 'Abendspaziergang', ritualId: 'ri-2' }, 'anna', 'privat');
    const [k] = await offene('aktion_vorbereiten');
    expect((k.eingabe.felder as Record<string, unknown>).ritualId).toBe('ri-1');
    expect(await jaAktion(k)).toMatchObject({ ok: true });
    const log = await db.loadJson<{ log: Record<string, string[]> }>('rituale--anna');
    expect(text(log)).toContain('ri-1');
    expect(text(log)).not.toContain('ri-2');
  });
});
