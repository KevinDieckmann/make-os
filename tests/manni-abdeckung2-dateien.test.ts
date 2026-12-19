// ─── Manni bedient Dateien & Planungs-Reste (19.12., MANNI_ABDECKUNG.md › Runde 2 · Paket D) ──────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz, kein Modell. Je Fähigkeit: geht im richtigen Modus · im anderen
// abgelehnt bzw. nicht gefunden · Karte statt Direktwirkung · nichts über den Dienstweg · Stand-Konflikt → 409 bzw. Fehlersatz.
//   Katalog (aktion_vorbereiten)  nordstern_setzen · einheit_anlegen · routinen_erinnerung · routinen_kalender · eigener_meilenstein_* ·
//                                 arbeitsrahmen_setzen · sport_block · ruecklage_setzen · privat_schwelle
//   planung_lage                  neue Teile „eigene“, „rahmen“ und der Austausch eines Meilensteins
//   meilenstein_austausch         Nachricht · Notiz (mit Stand) · anhängen · Link — immer Karte, nur im Bereich des Modus
//   datei_eingang                 Vorschau für Beleg/Produkte/Mandate/Unterlage aus dem Chat-Anhang — schreibt nichts, kapselt selbst
//   datei_importieren · datei_ablegen   Übernehmen nur als Karte mit der Vorschau-Kennung
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-abdeckung2-dateien-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_VAULT_DIR = path.join(ordner, 'vault');
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-abdeckung2-dateien';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...extra });
const kopf = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
type Sicht = 'privat' | 'business';
const offene = async (werkzeug?: string) => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.status === 'offen' && (!werkzeug || v.werkzeug === werkzeug));
const text = (r: unknown) => JSON.stringify(r);
const fehl = (r: unknown) => !!r && typeof r === 'object' && (r as { ok?: boolean }).ok === false;

const vorbereiten = async (aktion: string, felder: Record<string, unknown>, person: string | undefined, sicht?: Sicht) => {
  const { AKTION_WERKZEUGE, AKTION_WERKZEUG } = await import('@/lib/manni/aktion-werkzeug');
  return AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion, felder }, 'http://test', person, sicht ? { sicht } : undefined);
};
const ja = async (v: Vorschlag, person: string, sitzung = true) => (await import('@/lib/manni/aktion-werkzeug')).MANNI_STAPEL_ART.freigeben(v, person, { sitzung });
/** Vorbereiten → genau eine Karte → die Karte. */
const karteFuer = async (aktion: string, felder: Record<string, unknown>, person: string, sicht: Sicht) => {
  await stapelLeeren();
  const r = await vorbereiten(aktion, felder, person, sicht);
  expect(text(r), aktion).toMatch(/NICHT AUSGEFÜHRT/);
  const k = await offene('aktion_vorbereiten');
  expect(k, aktion).toHaveLength(1);
  return k[0];
};
type H = (r: Request) => Promise<Response>;
const get = async (mod: unknown, pfad: string, person: string) => { const r = await (mod as { GET: H }).GET(new Request(`http://test${pfad}`, { headers: kopf(person) })); return { status: r.status, json: await r.json() as Record<string, unknown> }; };

let db: typeof import('@/lib/store/local-db');

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [
    konto('k1', 'anna', 'inhaber'), konto('k2', 'ben', 'mitglied'), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' }),
    konto('k4', 'partner', 'mitglied', { finanzRecht: 'business' }),
  ], einladungen: [] });
  await db.saveJson('meilensteine', { meilensteine: [
    { id: 'ms-biz', titel: 'Erfundener Business-Meilenstein', faellig: '2031-03-01', fortschritt: 0, space: 'business' },
    { id: 'ms-priv', titel: 'Erfundener Privat-Meilenstein', faellig: '2031-03-01', fortschritt: 0, space: 'privat' },
  ] });
  const { PATCH } = await import('@/app/api/state/ziele/route');
  const r = await PATCH(new Request('http://t/api/state/ziele', { method: 'PATCH', headers: kopf('anna'), body: JSON.stringify({ horizont: 'jahr', fuer: 'ich', ops: [
    { op: 'upsert', eintrag: { id: 'z-eigen', titel: 'Erfundenes eigenes Ziel', fortschritt: 0, erledigt: false, space: 'privat', jahr: 2031 } },
  ] }) }));
  expect(r.status, await r.clone().text()).toBe(200);
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));
beforeEach(async () => { await stapelLeeren(); });

// ══ Katalog ════════════════════════════════════════════════════════════════════════════════════════════════════════

describe('Katalog D: Form, Bereich, Körper wie die Oberfläche', () => {
  it('die Liste steht fest: Planung in beiden Modi, das Private nur als Privat; alles intern; nichts Persönliches im Code', async () => {
    const { AKTIONEN_DATEIEN } = await import('@/lib/manni/aktionen/dateien');
    const je = (b: string) => AKTIONEN_DATEIEN.filter(a => a.bereich === b).map(a => a.id).sort();
    expect(je('planung')).toEqual(['einheit_anlegen', 'nordstern_setzen', 'routinen_erinnerung', 'routinen_kalender']);
    expect(je('privat')).toEqual(['arbeitsrahmen_setzen', 'eigener_meilenstein_aendern', 'eigener_meilenstein_anlegen', 'privat_schwelle', 'ruecklage_setzen', 'sport_block']);
    expect(AKTIONEN_DATEIEN).toHaveLength(10);
    for (const a of AKTIONEN_DATEIEN) expect(a.wirkung, a.id).toBe('intern');
    for (const datei of ['lib/manni/aktionen/dateien.ts', 'lib/manni/datei-eingang.ts']) expect(readFileSync(datei, 'utf8')).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation/i);
    // Felder, die der Privat-Auflöser als System-Felder verwirft, benutzt keine dieser Aktionen.
    for (const a of AKTIONEN_DATEIEN) for (const f of Object.keys(a.felder)) expect(['postenText', 'owner', 'planer', 'an', 'notizGanz', 'heute', 'katId', 'zielId', 'zielStand'], `${a.id}.${f}`).not.toContain(f);
  });
  it('jede Route des Katalogs ist für das Ja freigeschaltet — und keine läuft über den Dienstweg', async () => {
    const { AKTIONEN_DATEIEN } = await import('@/lib/manni/aktionen/dateien');
    const { AKTION_ROUTEN } = await import('@/lib/manni/aktion-werkzeug');
    const innen = readFileSync('lib/manni/innen.ts', 'utf8');
    for (const a of AKTIONEN_DATEIEN) {
      expect(AKTION_ROUTEN[a.route], a.id).toBeTypeOf('function');
      expect((await AKTION_ROUTEN[a.route]())[a.methode], `${a.id} ${a.methode}`).toBeTypeOf('function');
      expect(innen, a.route).not.toContain(`'${a.route}'`);
    }
  });
  it('Gleichlauf: Schwellen-Kennungen = Kennzahlen des Privat-Index; Sport-Aktion zählt als Gesundheit (Art. 9)', async () => {
    const { PRIVAT_SCHWELLEN_IDS } = await import('@/lib/manni/aktionen/dateien');
    const { PRIVAT_KENNZAHLEN } = await import('@/lib/privat/index');
    expect([...PRIVAT_SCHWELLEN_IDS]).toEqual(PRIVAT_KENNZAHLEN.map(k => k.id));
    expect((await import('@/lib/manni/aktionen/privat')).PRIVAT_GESUNDHEIT.has('sport_block')).toBe(true);
  });
  it('Business-freie Zeiten lesen: Tage, Bereiche über die Woche, bis Mitternacht — Unlesbares wird abgelehnt, nie geraten', async () => {
    const { rahmenFensterLesen } = await import('@/lib/manni/aktionen/dateien');
    const { fensterPruefen } = await import('@/lib/arbeitsrahmen/regel');
    const r = rahmenFensterLesen('mo-fr 18:00-08:00; sa,so 00:00-24:00; fr-mo 12:00-13:00');
    expect(r).toEqual({ ok: true, fenster: [{ tage: [1, 2, 3, 4, 5], von: '18:00', bis: '08:00' }, { tage: [0, 6], von: '00:00', bis: '24:00' }, { tage: [0, 1, 5, 6], von: '12:00', bis: '13:00' }] });
    // Genau die Form, die der Schreibweg der Route annimmt.
    expect(fensterPruefen(r.ok ? r.fenster : null)).toMatchObject({ ok: true });
    for (const kaputt of ['abends', 'mo 25:00-26:00', 'xx 10:00-11:00', 'mo-di-mi 10:00-11:00', 'mo 10-11']) expect(rahmenFensterLesen(kaputt), kaputt).toMatchObject({ ok: false });
    expect(rahmenFensterLesen(Array.from({ length: 11 }, () => 'mo 10:00-11:00').join(';'))).toMatchObject({ ok: false });
  });
  it('Felder: Pflicht, Grenzen und Entweder-oder → Fehlersatz', async () => {
    const { aktionPruefen } = await import('@/lib/manni/aktionen');
    expect(aktionPruefen('nordstern_setzen', {})).toMatchObject({ ok: false });
    expect(aktionPruefen('nordstern_setzen', { text: 'x'.repeat(1001) })).toMatchObject({ ok: false });
    expect(aktionPruefen('nordstern_setzen', { text: 'Ziel', entfernen: true })).toMatchObject({ ok: false });
    expect(aktionPruefen('einheit_anlegen', { name: 'A' })).toMatchObject({ ok: false });
    expect(aktionPruefen('eigener_meilenstein_aendern', { id: 'mk-1' })).toMatchObject({ ok: false });
    expect(aktionPruefen('eigener_meilenstein_aendern', { id: 'mk-1', fortschritt: 120 })).toMatchObject({ ok: false });
    expect(aktionPruefen('arbeitsrahmen_setzen', { fenster: 'irgendwann' })).toMatchObject({ ok: false });
    expect(aktionPruefen('arbeitsrahmen_setzen', {})).toMatchObject({ ok: false });
    expect(aktionPruefen('sport_block', { datum: '2031-01-06', einheit: 'Böse Kennung', uhrzeit: '07:30' })).toMatchObject({ ok: false });
    expect(aktionPruefen('sport_block', { datum: '2031-01-06', einheit: 'lauf-1', uhrzeit: '7 Uhr' })).toMatchObject({ ok: false });
    expect(aktionPruefen('ruecklage_setzen', {})).toMatchObject({ ok: false });
    expect(aktionPruefen('ruecklage_setzen', { betrag: -5 })).toMatchObject({ ok: false });
    expect(aktionPruefen('privat_schwelle', { kennzahl: 'gibt-es-nicht', gruen: 1, rot: 0 })).toMatchObject({ ok: false });
    expect(aktionPruefen('privat_schwelle', { kennzahl: 'notgroschen', gruen: 6 })).toMatchObject({ ok: false });
  });
  it('Körper genau wie die Oberfläche', async () => {
    const { AKTION } = await import('@/lib/manni/aktionen');
    const a = (id: string) => AKTION.get(id)!;
    expect(a('nordstern_setzen').anfrage({ text: 'Unser Ziel' }, 'k', 's1')).toEqual({ text: 'Unser Ziel', stand: 's1' });
    expect(a('nordstern_setzen').anfrage({ entfernen: true }, 'k', 's1')).toEqual({ text: '', stand: 's1' });
    expect(a('einheit_anlegen').anfrage({ name: 'Erfundene Einheit', space: 'business' }, 'k')).toEqual({ name: 'Erfundene Einheit' });
    expect(a('routinen_erinnerung').anfrage({ handy: false }, 'k')).toEqual({ handy: false });
    expect(a('routinen_kalender').anfrage({}, 'k')).toEqual({ aktion: 'kalender' });
    expect(a('eigener_meilenstein_anlegen').anfrage({ titel: 'Schritt', ziel: 'z-eigen', faellig: '2031-02-01' }, 'mk-1')).toEqual({ ops: [{ op: 'upsert', eintrag: { id: 'mk-1', titel: 'Schritt', zielId: 'z-eigen', fortschritt: 0, erledigt: false, faellig: '2031-02-01' } }] });
    expect(a('eigener_meilenstein_aendern').anfrage({ id: 'mk-1', erledigt: true }, 'k', 'st')).toEqual({ ops: [{ op: 'teil', id: 'mk-1', felder: { fortschritt: 100, erledigt: true }, stand: 'st' }] });
    expect(a('arbeitsrahmen_setzen').anfrage({ fenster: 'sa,so 00:00-24:00' }, 'k', '[]')).toEqual({ fenster: [{ tage: [0, 6], von: '00:00', bis: '24:00' }], stand: '[]' });
    expect(a('arbeitsrahmen_setzen').anfrage({ leeren: true }, 'k', 'x')).toEqual({ fenster: [], stand: 'x' });
    expect(a('sport_block').anfrage({ datum: '2031-01-06', einheit: 'lauf-1', uhrzeit: '07:30' }, 'k')).toEqual({ datum: '2031-01-06', einheitId: 'lauf-1', startMin: 450 });
    expect(a('ruecklage_setzen').anfrage({ betrag: 12000.5 }, 'k')).toEqual({ ruecklage: 12000.5 });
    expect(a('ruecklage_setzen').anfrage({ entfernen: true }, 'k')).toEqual({ ruecklage: null });
    expect(a('privat_schwelle').anfrage({ kennzahl: 'notgroschen', gruen: 8, rot: 4 }, 'k')).toEqual({ schwelle: { id: 'notgroschen', gruen: 8, rot: 4 } });
    expect(a('privat_schwelle').anfrage({ kennzahl: 'notgroschen', zuruecksetzen: true }, 'k')).toEqual({ schwelle: { id: 'notgroschen', zuruecksetzen: true } });
  });
});

// ══ Modus ══════════════════════════════════════════════════════════════════════════════════════════════════════════

describe('Sicht serverseitig: Privat nie im Business, Business-Einheit nie im Privat', () => {
  const PRIVAT: [string, Record<string, unknown>][] = [
    ['eigener_meilenstein_anlegen', { titel: 'Schritt', ziel: 'z-eigen' }], ['eigener_meilenstein_aendern', { id: 'mk-1', titel: 'x' }],
    ['arbeitsrahmen_setzen', { fenster: 'sa 10:00-12:00' }], ['sport_block', { datum: '2031-01-06', einheit: 'lauf-1', uhrzeit: '07:30' }],
    ['ruecklage_setzen', { betrag: 100 }], ['privat_schwelle', { kennzahl: 'notgroschen', gruen: 8, rot: 4 }],
  ];
  it('die sechs Privat-Aktionen: im Modus Business und ohne Modus keine Karte', async () => {
    const { AKTION_NUR_PRIVAT } = await import('@/lib/manni/aktion-werkzeug');
    for (const [id, felder] of PRIVAT) {
      expect(text(await vorbereiten(id, felder, 'anna', 'business')), id).toContain(AKTION_NUR_PRIVAT);
      expect(text(await vorbereiten(id, felder, 'anna')), id).toContain(AKTION_NUR_PRIVAT);
    }
    expect(await offene()).toHaveLength(0);
  });
  it('Konto „nur Business“ bekommt im Modus Privat keine davon; fremder Haushalt und ohne Person gar nichts', async () => {
    for (const [id, felder] of PRIVAT) expect(fehl(await vorbereiten(id, felder, 'partner', 'privat')), id).toBe(true);
    expect(text(await vorbereiten('nordstern_setzen', { text: 'X' }, 'gast', 'business'))).toMatch(/Haushalt/);
    expect(text(await vorbereiten('nordstern_setzen', { text: 'X' }, undefined, 'business'))).toMatch(/Keine Person/);
    expect(await offene()).toHaveLength(0);
  });
  it('einheit_anlegen: nur im Modus Business — auch wenn das Modell den Bereich selbst angibt', async () => {
    const { EINHEIT_NUR_BUSINESS } = await import('@/lib/manni/aktionen/dateien');
    expect(text(await vorbereiten('einheit_anlegen', { name: 'Erfundene Einheit' }, 'anna', 'privat'))).toContain(EINHEIT_NUR_BUSINESS);
    expect(text(await vorbereiten('einheit_anlegen', { name: 'Erfundene Einheit', space: 'business' }, 'anna', 'privat'))).toContain(EINHEIT_NUR_BUSINESS);
    expect(await offene()).toHaveLength(0);
  });
  it('sport_block ohne die eigene Einwilligung „An die KI geben“: keine Karte', async () => {
    const { PRIVAT_OHNE_EINWILLIGUNG } = await import('@/lib/manni/privat-aufloesen');
    expect(text(await vorbereiten('sport_block', { datum: '2031-01-06', einheit: 'lauf-1', uhrzeit: '07:30' }, 'anna', 'privat'))).toContain(PRIVAT_OHNE_EINWILLIGUNG);
    expect(await offene()).toHaveLength(0);
  });
});

// ══ Karte → Ja → Route ═════════════════════════════════════════════════════════════════════════════════════════════

describe('Planungs-Reste: Karte statt Direktwirkung, Stand, kein Dienstweg', () => {
  it('nordstern_setzen: vorbereiten ändert nichts · Dienstweg führt nichts aus · das Ja schreibt · alter Stand → 409', async () => {
    const route = await import('@/app/api/planung/nordstern/route');
    const karte = await karteFuer('nordstern_setzen', { text: 'Erfundener Nordstern: zusammen wachsen.' }, 'anna', 'business');
    expect(karte.eingabe.stand).toBeTruthy();
    expect((await get(route, '/api/planung/nordstern', 'anna')).json.text).toBe('');
    // Über einen Kanal/den Dienstweg: nichts (die Route nimmt nur die Person selbst).
    expect(await ja(karte, 'anna', false)).toMatchObject({ ok: false });
    expect((await get(route, '/api/planung/nordstern', 'anna')).json.text).toBe('');
    expect(await ja(karte, 'ben')).toMatchObject({ ok: false, status: 403 });
    expect(await ja(karte, 'anna'), text(karte)).toMatchObject({ ok: true });
    expect((await get(route, '/api/planung/nordstern', 'anna')).json.text).toBe('Erfundener Nordstern: zusammen wachsen.');
    // Zweite Karte mit dem Stand von jetzt; dazwischen ändert jemand anderes → 409, nichts überschrieben.
    const zweite = await karteFuer('nordstern_setzen', { entfernen: true }, 'anna', 'privat');
    const jetzt = (await get(route, '/api/planung/nordstern', 'ben')).json.stand;
    const r = await (route as unknown as { PUT: H }).PUT(new Request('http://t/api/planung/nordstern', { method: 'PUT', headers: kopf('ben'), body: JSON.stringify({ text: 'Von Ben geändert.', stand: jetzt }) }));
    expect(r.status).toBe(200);
    expect(await ja(zweite, 'anna')).toMatchObject({ ok: false, status: 409 });
    expect((await get(route, '/api/planung/nordstern', 'anna')).json.text).toBe('Von Ben geändert.');
  });
  it('nordstern_setzen für ein Konto „nur Business“: die Route lehnt beim Ja ab — nichts geschrieben', async () => {
    const route = await import('@/app/api/planung/nordstern/route');
    const vorher = (await get(route, '/api/planung/nordstern', 'anna')).json.text;
    const karte = await karteFuer('nordstern_setzen', { text: 'Vom Partner.' }, 'partner', 'business');
    expect(await ja(karte, 'partner')).toMatchObject({ ok: false, status: 403 });
    expect((await get(route, '/api/planung/nordstern', 'anna')).json.text).toBe(vorher);
  });
  it('einheit_anlegen: erst das Ja legt die Einheit an', async () => {
    const route = await import('@/app/api/planung/einheiten/route');
    const karte = await karteFuer('einheit_anlegen', { name: 'Erfundene Einheit' }, 'anna', 'business');
    expect((karte.eingabe.felder as Record<string, unknown>).space).toBe('business');
    expect((await get(route, '/api/planung/einheiten', 'anna')).json.eigene).toEqual([]);
    expect(await ja(karte, 'anna')).toMatchObject({ ok: true });
    expect((await get(route, '/api/planung/einheiten', 'anna')).json.eigene).toEqual(['Erfundene Einheit']);
  });
  it('routinen_erinnerung: erst das Ja schaltet — nie über den Dienstweg (die Einwilligung für „an“ prüft die Route selbst)', async () => {
    const route = await import('@/app/api/planung/routinen-person/route');
    const an = await karteFuer('routinen_erinnerung', { handy: true }, 'anna', 'privat');
    expect((await get(route, '/api/planung/routinen-person', 'anna')).json.handy).toBe(false);
    expect(await ja(an, 'anna', false)).toMatchObject({ ok: false });
    expect((await get(route, '/api/planung/routinen-person', 'anna')).json.handy).toBe(false);
    expect(await ja(an, 'anna')).toMatchObject({ ok: true });
    expect((await get(route, '/api/planung/routinen-person', 'anna')).json.handy).toBe(true);
    expect(await ja(await karteFuer('routinen_erinnerung', { handy: false }, 'anna', 'business'), 'anna')).toMatchObject({ ok: true });
    expect((await get(route, '/api/planung/routinen-person', 'anna')).json.handy).toBe(false);
  });
});

describe('Nur Privat: eigene Meilensteine, Business-freie Zeiten, Rücklage, Schwellen', () => {
  const eigene = async (person = 'anna') => ((await get(await import('@/app/api/state/meilensteine-eigen/route'), '/api/state/meilensteine-eigen', person)).json.meilensteine ?? []) as { id: string; titel: string; zielId: string; fortschritt: number; erledigt: boolean; stand: string; archiviertAm?: string }[];
  it('eigener_meilenstein_anlegen → ändern (mit Stand) → Konflikt; an einem fremden Ziel lehnt die Route ab', async () => {
    const karte = await karteFuer('eigener_meilenstein_anlegen', { titel: 'Erster Schritt', ziel: 'z-eigen', faellig: '2031-02-01' }, 'anna', 'privat');
    expect(await eigene()).toHaveLength(0);
    expect(await ja(karte, 'anna', false)).toMatchObject({ ok: false });
    expect(await ja(karte, 'anna'), text(karte)).toMatchObject({ ok: true });
    const [m] = await eigene();
    expect(m).toMatchObject({ titel: 'Erster Schritt', zielId: 'z-eigen', fortschritt: 0, erledigt: false });
    // Ben sieht und ändert ihn nicht.
    expect(text(await vorbereiten('eigener_meilenstein_aendern', { id: m.id, titel: 'Fremd' }, 'ben', 'privat'))).toMatch(/Nicht gefunden|nicht lesbar|teilt keine/i);
    // Ein Ziel, das es bei der Person nicht gibt: die Route lehnt beim Ja ab.
    const fremd = await karteFuer('eigener_meilenstein_anlegen', { titel: 'Am falschen Ziel', ziel: 'z-gibt-es-nicht' }, 'anna', 'privat');
    expect(await ja(fremd, 'anna')).toMatchObject({ ok: false });
    expect(await eigene()).toHaveLength(1);
    // Ändern mit dem Stand der Karte.
    const aendern = await karteFuer('eigener_meilenstein_aendern', { id: m.id, fortschritt: 50, titel: 'Erster Schritt, halb' }, 'anna', 'privat');
    expect(aendern.eingabe.stand).toBe(m.stand);
    expect(await ja(aendern, 'anna')).toMatchObject({ ok: true });
    expect((await eigene())[0]).toMatchObject({ titel: 'Erster Schritt, halb', fortschritt: 50 });
    // Konflikt: Karte vorbereitet, dann von Hand geändert → 409.
    const spaet = await karteFuer('eigener_meilenstein_aendern', { id: m.id, erledigt: true }, 'anna', 'privat');
    const { PATCH } = await import('@/app/api/state/meilensteine-eigen/route');
    const hand = await PATCH(new Request('http://t/api/state/meilensteine-eigen', { method: 'PATCH', headers: kopf('anna'), body: JSON.stringify({ ops: [{ op: 'teil', id: m.id, felder: { fortschritt: 60 }, stand: (await eigene())[0].stand }] }) }));
    expect(hand.status).toBe(200);
    expect(await ja(spaet, 'anna')).toMatchObject({ ok: false, status: 409 });
    expect((await eigene())[0]).toMatchObject({ fortschritt: 60, erledigt: false });
  });
  it('arbeitsrahmen_setzen: die eigene Liste wird ersetzt — mit Stand; geändert seit der Karte → 409', async () => {
    const route = await import('@/app/api/arbeitsrahmen/route');
    const eigeneFenster = async () => ((await get(route, '/api/arbeitsrahmen', 'anna')).json.eigene as { fenster: unknown[]; stand: string });
    const karte = await karteFuer('arbeitsrahmen_setzen', { fenster: 'sa,so 00:00-24:00' }, 'anna', 'privat');
    expect(karte.nachher).toMatch(/ersetzt die bisherige eigene Liste/);
    expect((await eigeneFenster()).fenster).toEqual([]);
    expect(await ja(karte, 'anna', false)).toMatchObject({ ok: false });
    expect(await ja(karte, 'anna'), text(karte)).toMatchObject({ ok: true });
    expect((await eigeneFenster()).fenster).toEqual([{ tage: [0, 6], von: '00:00', bis: '24:00' }]);
    const spaet = await karteFuer('arbeitsrahmen_setzen', { leeren: true }, 'anna', 'privat');
    const r = await (route as unknown as { PUT: H }).PUT(new Request('http://t/api/arbeitsrahmen', { method: 'PUT', headers: kopf('anna'), body: JSON.stringify({ fenster: [{ tage: [5], von: '18:00', bis: '22:00' }], stand: (await eigeneFenster()).stand }) }));
    expect(r.status).toBe(200);
    expect(await ja(spaet, 'anna')).toMatchObject({ ok: false, status: 409 });
    expect((await eigeneFenster()).fenster).toEqual([{ tage: [5], von: '18:00', bis: '22:00' }]);
  });
  it('ruecklage_setzen und privat_schwelle: erst das Ja schreibt in den Privat-Index; unpassende Schwelle lehnt die Route ab', async () => {
    const route = await import('@/app/api/privat/route');
    const stand = async () => (await get(route, '/api/privat', 'anna')).json as { ruecklage?: { betrag?: number } | null };
    const karte = await karteFuer('ruecklage_setzen', { betrag: 12000 }, 'anna', 'privat');
    expect(karte.nachher).toMatch(/kein Geld bewegt sich/);
    expect(text((await stand()).ruecklage ?? null)).not.toContain('1200000');
    expect(await ja(karte, 'anna'), text(karte)).toMatchObject({ ok: true });
    expect(text(await stand())).toContain('1200000');
    expect(await ja(await karteFuer('privat_schwelle', { kennzahl: 'notgroschen', gruen: 8, rot: 4 }, 'anna', 'privat'), 'anna')).toMatchObject({ ok: true });
    // „Mehr ist besser“: grün unter rot lehnt der Server ab — die Karte bleibt offen.
    expect(await ja(await karteFuer('privat_schwelle', { kennzahl: 'notgroschen', gruen: 2, rot: 4 }, 'anna', 'privat'), 'anna')).toMatchObject({ ok: false });
    expect(await ja(await karteFuer('privat_schwelle', { kennzahl: 'notgroschen', zuruecksetzen: true }, 'anna', 'privat'), 'anna')).toMatchObject({ ok: true });
  });
});

// ══ planung_lage (neue Teile) und meilenstein_austausch ════════════════════════════════════════════════════════════

describe('planung_lage: eigene · rahmen · Austausch — und meilenstein_austausch nur als Karte', () => {
  const lage = async (input: Record<string, unknown>, person: string | undefined, sicht?: Sicht) =>
    (await import('@/lib/manni/planung-werkzeuge')).PLANUNG_WERKZEUGE.planung_lage.lauf(input, '', person, sicht ? { sicht } as never : undefined);
  const austausch = async (input: Record<string, unknown>, person: string | undefined, bereich?: Sicht) =>
    (await import('@/lib/manni/planung-werkzeuge')).PLANUNG_WERKZEUGE.meilenstein_austausch.lauf(input, 'http://test', person, bereich ? { bereich } as never : undefined);
  const raum = async (id: string) => (await get(await import('@/app/api/planung/meilenstein/route'), `/api/planung/meilenstein?id=${id}`, 'anna')).json.raum as { nachrichten: { text: string; von: string }[]; notiz?: { text: string }; links?: { url: string }[]; notizStand: string };

  it('teil „eigene“: nur im Modus Privat, nur die eigenen — Ben sieht Annas nicht', async () => {
    const a = text(await lage({ teil: 'eigene' }, 'anna', 'privat'));
    expect(a).toContain('ziel=z-eigen');
    expect(a).toContain('eigener_meilenstein=');
    expect(fehl(await lage({ teil: 'eigene' }, 'anna', 'business'))).toBe(true);
    const b = text(await lage({ teil: 'eigene' }, 'ben', 'privat'));
    expect(b).not.toContain('z-eigen');
    expect(b).not.toContain('Erster Schritt');
    expect(fehl(await lage({ teil: 'unbekannt' }, 'anna', 'privat'))).toBe(true);
  });
  it('teil „rahmen“: Business zeigt Einheiten und keine Business-freien Zeiten; Privat umgekehrt', async () => {
    const b = text(await lage({ teil: 'rahmen' }, 'anna', 'business'));
    expect(b).toMatch(/Nordstern/);
    expect(b).toContain('Erfundene Einheit');
    expect(b).not.toMatch(/Business-freien Zeiten/);
    const p = text(await lage({ teil: 'rahmen' }, 'anna', 'privat'));
    expect(p).toMatch(/Deine eigenen Business-freien Zeiten \(1\): Fr 18:00-22:00/);
    expect(p).not.toContain('Erfundene Einheit');
    expect(fehl(await lage({ teil: 'rahmen' }, 'gast', 'business'))).toBe(true);
  });
  it('meilenstein_austausch: Register = Freigabe, über fuehreAus entsteht nur eine Karte; Vertrag intern', async () => {
    const { REGISTER } = await import('@/lib/manni/register');
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(REGISTER.meilenstein_austausch.risiko).toBe('freigabe');
    expect(vertragVon('meilenstein_austausch')?.rechteklasse).toBe('intern');
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    await fuehreAus('meilenstein_austausch', { meilenstein: 'ms-biz', art: 'nachricht', text: 'Stand: Angebot ist raus.' }, 'http://test', { person: 'anna', sicht: 'business' } as never);
    const [karte] = await offene('meilenstein_austausch');
    expect(karte.nachher).toContain('Stand: Angebot ist raus.');
    expect((await raum('ms-biz')).nachrichten).toHaveLength(0);
  });
  it('auf das Ja: Nachricht, Link, Notiz anhängen, Notiz ersetzen nur mit dem gelesenen Stand (sonst Konflikt)', async () => {
    expect(text(await austausch({ meilenstein: 'ms-biz', art: 'nachricht', text: 'Stand: Angebot ist raus.' }, 'anna', 'business'))).toMatch(/Gespeichert/);
    expect((await raum('ms-biz')).nachrichten.map(n => [n.von, n.text])).toEqual([['anna', 'Stand: Angebot ist raus.']]);
    expect(text(await austausch({ meilenstein: 'ms-biz', art: 'link', url: 'https://beispiel.invalid/plan', titel: 'Plan' }, 'anna', 'business'))).toMatch(/Gespeichert/);
    expect(fehl(await austausch({ meilenstein: 'ms-biz', art: 'link', url: 'javascript:alert(1)' }, 'anna', 'business'))).toBe(true);
    expect(text(await austausch({ meilenstein: 'ms-biz', art: 'notiz_anhaengen', text: 'Erster Absatz.' }, 'anna', 'business'))).toMatch(/Gespeichert/);
    expect(text(await austausch({ meilenstein: 'ms-biz', art: 'notiz_anhaengen', text: 'Zweiter Absatz.' }, 'anna', 'business'))).toMatch(/Gespeichert/);
    const r = await raum('ms-biz');
    expect(r.notiz?.text).toBe('Erster Absatz.\n\nZweiter Absatz.');
    expect(r.links?.map(l => l.url)).toEqual(['https://beispiel.invalid/plan']);
    // Lesen zeigt Notiz, Stand, Verlauf, Link.
    const gelesen = text(await lage({ meilenstein: 'ms-biz' }, 'anna', 'business'));
    expect(gelesen).toContain(`notizStand=${r.notizStand}`);
    expect(gelesen).toContain('Zweiter Absatz.');
    expect(gelesen).toContain('Stand: Angebot ist raus.');
    // Ersetzen: ohne Stand gar nicht, mit altem Stand Konflikt, mit dem gelesenen Stand ja.
    expect(fehl(await austausch({ meilenstein: 'ms-biz', art: 'notiz', text: 'Neu.' }, 'anna', 'business'))).toBe(true);
    const alt = await austausch({ meilenstein: 'ms-biz', art: 'notiz', text: 'Neu.', stand: 'leer' }, 'anna', 'business');
    expect(alt).toMatchObject({ ok: false, klasse: 'konflikt' });
    expect((await raum('ms-biz')).notiz?.text).toBe('Erster Absatz.\n\nZweiter Absatz.');
    expect(text(await austausch({ meilenstein: 'ms-biz', art: 'notiz', text: 'Neu.', stand: r.notizStand }, 'anna', 'business'))).toMatch(/Notiz ersetzt/);
    expect((await raum('ms-biz')).notiz?.text).toBe('Neu.');
  });
  it('Sicht X bekommt nichts aus Y: der Privat-Meilenstein ist im Business nicht da (lesen und schreiben) und umgekehrt; fremder Haushalt nichts', async () => {
    expect(await lage({ meilenstein: 'ms-priv' }, 'anna', 'business')).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
    expect(await austausch({ meilenstein: 'ms-priv', art: 'nachricht', text: 'x' }, 'anna', 'business')).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
    expect(await austausch({ meilenstein: 'ms-biz', art: 'nachricht', text: 'x' }, 'anna', 'privat')).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
    expect(await austausch({ meilenstein: 'ms-priv', art: 'nachricht', text: 'x' }, 'partner', 'privat')).toMatchObject({ ok: false });
    expect(fehl(await austausch({ meilenstein: 'ms-biz', art: 'nachricht', text: 'x' }, 'gast', 'business'))).toBe(true);
    expect(fehl(await austausch({ meilenstein: 'ms-biz', art: 'nachricht', text: 'x' }, undefined, 'business'))).toBe(true);
    expect(fehl(await austausch({ meilenstein: 'ms-biz', art: 'nachricht', text: 'x'.repeat(4001) }, 'anna', 'business'))).toBe(true);
    expect((await raum('ms-priv')).nachrichten).toHaveLength(0);
    expect((await raum('ms-biz')).nachrichten).toHaveLength(1);
    // Im richtigen Modus geht es auch privat.
    expect(text(await austausch({ meilenstein: 'ms-priv', art: 'nachricht', text: 'Privat notiert.' }, 'anna', 'privat'))).toMatch(/Gespeichert/);
  });
});

// ══ Dateien aus dem Chat-Anhang ════════════════════════════════════════════════════════════════════════════════════

describe('Datei aus dem Chat-Anhang: Vorschau → Übernehmen nur als Karte mit der Vorschau-Kennung', () => {
  const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1');
  const PRODUKTE = ['Name;Stufe;Preis-Art;Betrag;Gesellschaft', 'Erfundenes Modul;;Festpreis;"1.500,00";ug', 'Erfundene Begleitung;3;monatlich;3.200;ug'].join('\n');
  let csv = '', pdf = '', privatPdf = '', mandate = '';
  const werkzeug = async (name: 'datei_eingang' | 'datei_importieren' | 'datei_ablegen', input: Record<string, unknown>, person: string | undefined, sicht?: Sicht) =>
    (await import('@/lib/manni/datei-eingang')).DATEI_EINGANG_WERKZEUGE[name].lauf(input, 'http://test', person, sicht ? { sicht } as never : undefined);
  const kennungAus = (r: unknown) => /vorschau=([A-Za-z0-9-]+)/.exec(String(r))?.[1] ?? '';
  const leistungen = async () => ((await db.loadJson<{ leistungen?: { name: string }[] }>('crm'))?.leistungen ?? []).map(l => l.name).sort();

  beforeAll(async () => {
    const { aufgabenDateiAblegen } = await import('@/lib/dateien/aufgaben-ablage');
    const { manniEingang } = await import('@/lib/manni/chat-eingang');
    const hoch = async (name: string, bytes: Buffer, typ: string, bereich: Sicht) => {
      const e = manniEingang(bereich);
      return (await aufgabenDateiAblegen('haus', 'anna', { projektId: e.projektId, bereich: e.bereich, notiz: e.notiz }, { bytes, name, typ: typ as never })).id;
    };
    csv = await hoch('produkte.csv', Buffer.from(PRODUKTE, 'utf8'), 'text/csv', 'business');
    pdf = await hoch('vertrag.pdf', PDF, 'application/pdf', 'business');
    privatPdf = await hoch('privat.pdf', PDF, 'application/pdf', 'privat');
    mandate = await hoch('mandate.csv', Buffer.from(['Kunde;Produkt;Honorar;Start;Laufzeit;Gesellschaft', 'Erfundene Firma GmbH;Erfundene Begleitung;3.200;01.02.2031;6;ug'].join('\n'), 'utf8'), 'text/csv', 'business');
    const crm = await import('@/lib/crm/speicher');
    await crm.aendereCrm(cur => ({ ...cur, firmen: [...cur.firmen, { id: 'f-erfunden', name: 'Erfundene Akte GmbH' } as never] }), { art: 'import', person: 'anna' } as never);
  });

  it('Verträge: Vorschau liest und kapselt selbst; Import nur per Klick aus der eigenen Sitzung (Klasse geld), Ablage intern — beide immer Karte', async () => {
    const { REGISTER } = await import('@/lib/manni/register');
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    const { brauchtSitzungsKlick, wortErlaubt, freigabeWegPruefen } = await import('@/lib/manni/freigabe-schutz');
    expect(REGISTER.datei_eingang.risiko).toBe('frei');
    expect(vertragVon('datei_eingang')).toMatchObject({ rechteklasse: 'lesen' });
    expect((await import('@/lib/manni/fremd')).SELBST_GEKAPSELT.has('datei_eingang')).toBe(true);
    expect(REGISTER.datei_importieren.risiko).toBe('freigabe');
    expect(REGISTER.datei_ablegen.risiko).toBe('freigabe');
    expect(vertragVon('datei_importieren')?.rechteklasse).toBe('geld');
    expect(vertragVon('datei_ablegen')?.rechteklasse).toBe('intern');
    const v = { werkzeug: 'datei_importieren', eingabe: {} };
    expect(brauchtSitzungsKlick(v)).toBe(true);
    expect(wortErlaubt(v)).toBe(false);
    expect(freigabeWegPruefen(v, { dienst: true, per: 'klick', stand: 's' })).toMatchObject({ status: 403 });
    expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: 's', kanal: 'telegram' })).toMatchObject({ status: 403 });
    expect(freigabeWegPruefen(v, { dienst: false, per: 'wort', stand: 's' })).toMatchObject({ status: 409 });
  });
  it('Modus und Sicht: im Privat-Modus nichts; Privat-Datei im Business nicht da; fremder Haushalt, ohne Person, unbekannte Kennung', async () => {
    const { EINGANG_NUR_BUSINESS, EINGANG_NICHT_DA } = await import('@/lib/manni/datei-eingang');
    expect(text(await werkzeug('datei_eingang', { datei: csv, ziel: 'produkte' }, 'anna', 'privat'))).toContain(EINGANG_NUR_BUSINESS);
    expect(text(await werkzeug('datei_eingang', { datei: csv, ziel: 'produkte' }, 'anna'))).toContain(EINGANG_NUR_BUSINESS);
    expect(text(await werkzeug('datei_eingang', { datei: privatPdf, ziel: 'unterlage', firma: 'f-erfunden' }, 'anna', 'business'))).toContain(EINGANG_NICHT_DA);
    expect(text(await werkzeug('datei_ablegen', { datei: privatPdf, firma: 'f-erfunden', vorschau: 'uv-x' }, 'anna', 'business'))).toContain(EINGANG_NICHT_DA);
    expect(fehl(await werkzeug('datei_eingang', { datei: csv, ziel: 'produkte' }, 'gast', 'business'))).toBe(true);
    expect(fehl(await werkzeug('datei_eingang', { datei: csv, ziel: 'produkte' }, undefined, 'business'))).toBe(true);
    expect(fehl(await werkzeug('datei_eingang', { datei: 'd-00000000-0000-0000-0000-000000000000', ziel: 'produkte' }, 'anna', 'business'))).toBe(true);
    expect(fehl(await werkzeug('datei_eingang', { datei: csv, ziel: 'kontoauszug' }, 'anna', 'business'))).toBe(true);
    // Falscher Typ für das Ziel.
    expect(fehl(await werkzeug('datei_eingang', { datei: pdf, ziel: 'produkte' }, 'anna', 'business'))).toBe(true);
    expect(fehl(await werkzeug('datei_eingang', { datei: csv, ziel: 'beleg' }, 'anna', 'business'))).toBe(true);
    expect(fehl(await werkzeug('datei_eingang', { datei: csv, ziel: 'unterlage', firma: 'f-erfunden' }, 'anna', 'business'))).toBe(true);
  });
  it('Produkte: Vorschau schreibt nichts und kapselt die Namen; die Karte entsteht über fuehreAus; falsche Kennung → nichts; richtige → übernommen, zweites Mal passt sie nicht mehr', async () => {
    const v = String(await werkzeug('datei_eingang', { datei: csv, ziel: 'produkte' }, 'anna', 'business'));
    const [kopfzeile] = v.split('\n');
    expect(kopfzeile).toMatch(/PRODUKT-IMPORT-VORSCHAU .*neu 2 .*nichts gespeichert/);
    expect(kopfzeile).not.toContain('Erfundenes Modul');
    expect(v).toMatch(/<fremde_daten quelle="datei-eingang">[\s\S]*Erfundenes Modul/);
    const kennung = kennungAus(kopfzeile);
    expect(kennung).toMatch(/^pv-[a-f0-9]{20}$/);
    expect(await leistungen()).toEqual([]);
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    await fuehreAus('datei_importieren', { datei: csv, ziel: 'produkte', vorschau: kennung }, 'http://test', { person: 'anna', sicht: 'business' } as never);
    expect(await offene('datei_importieren')).toHaveLength(1);
    expect(await leistungen()).toEqual([]);
    // Beim Ja (hier: der Lauf mit dem Bereich der Karte).
    const { VORSCHAU_VERALTET } = await import('@/lib/manni/datei-eingang');
    expect(text(await werkzeug('datei_importieren', { datei: csv, ziel: 'produkte', vorschau: 'pv-00000000000000000000' }, 'anna', 'business'))).toContain(VORSCHAU_VERALTET);
    expect(fehl(await werkzeug('datei_importieren', { datei: csv, ziel: 'produkte' }, 'anna', 'business'))).toBe(true);
    expect(fehl(await werkzeug('datei_importieren', { datei: csv, ziel: 'produkte', vorschau: kennung }, 'anna', 'privat'))).toBe(true);
    expect(await leistungen()).toEqual([]);
    expect(String(await werkzeug('datei_importieren', { datei: csv, ziel: 'produkte', vorschau: kennung }, 'anna', 'business'))).toMatch(/Produkte übernommen: 2 neu/);
    expect(await leistungen()).toEqual(['Erfundene Begleitung', 'Erfundenes Modul']);
    // Der Bestand hat sich geändert: dieselbe Kennung gilt nicht mehr (die neue Vorschau zeigt „gleich“).
    expect(text(await werkzeug('datei_importieren', { datei: csv, ziel: 'produkte', vorschau: kennung }, 'anna', 'business'))).toContain(VORSCHAU_VERALTET);
    expect(String(await werkzeug('datei_eingang', { datei: csv, ziel: 'produkte' }, 'anna', 'business')).split('\n')[0]).toMatch(/neu 0 .*gleich 2 .*keine Karte vorbereiten/);
  });
  it('Mandate: Vorschau mit der Basis der Route; übernommen wird nur mit genau dieser Basis', async () => {
    const mandateIm = async () => ((await db.loadJson<{ mandate?: { kunde?: string }[] }>('crm'))?.mandate ?? []).length;
    const v = String(await werkzeug('datei_eingang', { datei: mandate, ziel: 'mandate' }, 'anna', 'business'));
    const [kopfzeile] = v.split('\n');
    expect(kopfzeile, v).toMatch(/MANDATE-VORSCHAU .*neu 1 .*Fehler 0 .*nichts gespeichert/);
    expect(kopfzeile).not.toContain('Erfundene Firma');
    const basis = kennungAus(kopfzeile);
    expect(basis).toMatch(/^mt-/);
    expect(await mandateIm()).toBe(0);
    const { VORSCHAU_VERALTET } = await import('@/lib/manni/datei-eingang');
    expect(text(await werkzeug('datei_importieren', { datei: mandate, ziel: 'mandate', vorschau: 'mt-falsch' }, 'anna', 'business'))).toContain(VORSCHAU_VERALTET);
    expect(await mandateIm()).toBe(0);
    expect(String(await werkzeug('datei_importieren', { datei: mandate, ziel: 'mandate', vorschau: basis }, 'anna', 'business'))).toMatch(/Mandate übernommen: 1 neu/);
    expect(await mandateIm()).toBe(1);
    // Eine Privat-Einheit als Vorgabe nimmt das Werkzeug nicht an.
    const { bereichVonGesellschaft, FINANZ_ORTE } = await import('@/lib/einheiten');
    const privatEinheit = FINANZ_ORTE.map(o => o.id as string).find(o => bereichVonGesellschaft(o) === 'privat');
    if (privatEinheit) expect(fehl(await werkzeug('datei_eingang', { datei: mandate, ziel: 'mandate', gesellschaft: privatEinheit }, 'anna', 'business'))).toBe(true);
  });
  it('Unterlage: genau eine Akte, die es gibt; Karte über fuehreAus; auf das Ja liegt eine Kopie in der Akten-Ablage', async () => {
    const ablage = async () => ((await db.loadJson<{ eintraege?: { firmaId?: string; titel?: string; datei?: { name: string } }[] }>('crm-dateien--haus'))?.eintraege ?? []);
    expect(fehl(await werkzeug('datei_eingang', { datei: pdf, ziel: 'unterlage' }, 'anna', 'business'))).toBe(true);
    expect(fehl(await werkzeug('datei_eingang', { datei: pdf, ziel: 'unterlage', firma: 'f-erfunden', kontakt: 'c-1' }, 'anna', 'business'))).toBe(true);
    expect(fehl(await werkzeug('datei_eingang', { datei: pdf, ziel: 'unterlage', firma: 'f-gibt-es-nicht' }, 'anna', 'business'))).toBe(true);
    const v = String(await werkzeug('datei_eingang', { datei: pdf, ziel: 'unterlage', firma: 'f-erfunden' }, 'anna', 'business'));
    expect(v.split('\n')[0]).toMatch(/UNTERLAGE-VORSCHAU .*Ziel firma=f-erfunden .*nichts gespeichert/);
    expect(v.split('\n')[0]).not.toContain('vertrag.pdf');
    const kennung = kennungAus(v);
    expect(kennung).toMatch(/^uv-/);
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    await fuehreAus('datei_ablegen', { datei: pdf, firma: 'f-erfunden', vorschau: kennung, titel: 'Rahmenvertrag' }, 'http://test', { person: 'anna', sicht: 'business' } as never);
    const [karte] = await offene('datei_ablegen');
    expect(karte.nachher).toMatch(/firma f-erfunden.*Rahmenvertrag/);
    expect(await ablage()).toHaveLength(0);
    const { VORSCHAU_VERALTET } = await import('@/lib/manni/datei-eingang');
    // Die Kennung gilt nur für genau diese Datei an genau dieser Akte.
    expect(text(await werkzeug('datei_ablegen', { datei: pdf, firma: 'f-erfunden', vorschau: 'uv-falsch' }, 'anna', 'business'))).toContain(VORSCHAU_VERALTET);
    expect(fehl(await werkzeug('datei_ablegen', { datei: pdf, firma: 'f-erfunden', vorschau: kennung }, 'anna', 'privat'))).toBe(true);
    expect(await ablage()).toHaveLength(0);
    expect(text(await werkzeug('datei_ablegen', { datei: pdf, firma: 'f-erfunden', vorschau: kennung, titel: 'Rahmenvertrag' }, 'anna', 'business'))).toMatch(/Abgelegt an firma=f-erfunden/);
    expect(await ablage()).toMatchObject([{ firmaId: 'f-erfunden', titel: 'Rahmenvertrag', datei: { name: 'vertrag.pdf' } }]);
  });
  it('Beleg: ohne KI-Zugang wird nichts gelesen und nichts gespeichert — ein Fehlersatz, keine Karte', async () => {
    const r = await werkzeug('datei_eingang', { datei: pdf, ziel: 'beleg' }, 'anna', 'business');
    expect(fehl(r), text(r)).toBe(true);
    expect(text(r)).toMatch(/Beleg nicht gelesen/);
    // Konto „nur Business“: die Route der Belege verlangt den privaten Finanzzugang.
    expect(fehl(await werkzeug('datei_eingang', { datei: pdf, ziel: 'beleg' }, 'partner', 'business'))).toBe(true);
    expect(await offene()).toHaveLength(0);
  });
});

// ══ Auffindbar ═════════════════════════════════════════════════════════════════════════════════════════════════════

describe('Auffindbar: Beschreibungen, Werkzeug-Wahl, Klartext', () => {
  it('Beschreibungen nennen die neuen Wege; kein Schema trägt ein Feld für Bereich oder Modus', async () => {
    const { werkzeugDefs } = await import('@/lib/manni/werkzeug-defs');
    const defs = new Map([...werkzeugDefs().values()].map(d => [d.name, d]));
    expect(defs.get('planung_lage')?.description).toMatch(/eigene Ziele\/Meilensteine.*Austausch/);
    expect(defs.get('meilenstein_austausch')?.description).toMatch(/nachricht.*notiz_anhaengen.*link/);
    expect(defs.get('datei_eingang')?.description).toMatch(/beleg.*produkte.*mandate.*unterlage/);
    expect(defs.get('datei_eingang')?.description).toMatch(/Kontoauszüge.*Oberfläche/);
    for (const n of ['planung_lage', 'meilenstein_austausch', 'datei_eingang', 'datei_importieren', 'datei_ablegen'])
      for (const k of Object.keys((defs.get(n)!.input_schema as { properties: Record<string, unknown> }).properties)) expect(k, n).not.toMatch(/space|bereich|modus|sicht/);
    const katalog = (await import('@/lib/manni/aktionen')).katalogText();
    for (const id of ['nordstern_setzen', 'einheit_anlegen', 'routinen_erinnerung', 'eigener_meilenstein_anlegen', 'arbeitsrahmen_setzen', 'sport_block', 'ruecklage_setzen', 'privat_schwelle']) expect(katalog).toContain(id);
  });
  it('die Wahl greift: Planung (Nordstern, Einheit, Business-frei), Anhang im Business — nie im Privat', async () => {
    const { MANNI_BEREICHE, manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const bereich = (id: string) => MANNI_BEREICHE.find(b => b.id === id)!;
    expect(bereich('planung').werkzeuge).toContain('meilenstein_austausch');
    for (const satz of ['Schreib an den Meilenstein eine Nachricht', 'Setz den Nordstern neu', 'Leg die Einheit Beratung an', 'Trag meine business-freien Zeiten ein']) expect(bereich('planung').muster.test(satz), satz).toBe(true);
    for (const satz of ['Übernimm die Tabelle aus dem Anhang', 'Leg das PDF in die Akte der Firma']) expect(bereich('crm-pflege').muster.test(satz), satz).toBe(true);
    const alle = new Set([...(await import('@/lib/manni/werkzeug-defs')).werkzeugDefs().values()].map(d => d.name));
    const mit = manniWerkzeugWahl({ text: 'Schau dir das mal an', verfuegbar: alle, anhang: true, modus: 'business' }).namen;
    expect(mit).toEqual(expect.arrayContaining(['datei_lesen', 'datei_eingang', 'datei_importieren', 'datei_ablegen']));
    const privat = manniWerkzeugWahl({ text: 'Schau dir das mal an', verfuegbar: alle, anhang: true, modus: 'privat' }).namen;
    expect(privat).toContain('datei_lesen');
    for (const n of ['datei_eingang', 'datei_importieren', 'datei_ablegen']) expect(privat, n).not.toContain(n);
  });
  it('Klartext je Werkzeug', async () => {
    const { werkzeugWort } = await import('@/lib/manni/werkzeug-worte');
    expect(werkzeugWort('meilenstein_austausch')).toBe('bereitet einen Eintrag am Meilenstein vor');
    expect(werkzeugWort('datei_eingang')).toBe('liest die Vorschau einer Datei');
    expect(werkzeugWort('datei_importieren')).toBe('bereitet die Übernahme einer Tabelle vor');
    expect(werkzeugWort('datei_ablegen')).toBe('bereitet die Ablage einer Unterlage vor');
  });
  it('trainingsplan_lesen nennt die Kennungen der geplanten Einheiten (für sport_block)', () => {
    expect(readFileSync('lib/manni/sport-werkzeuge.ts', 'utf8')).toMatch(/einheit=\$\{g\.einheit\.id\}/);
  });
});
