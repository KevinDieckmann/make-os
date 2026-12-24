// ─── Manni bedient Kalender, Aufgaben, Planung (19.12., MANNI_ABDECKUNG.md › Paket P4) ───────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz; Kalender-Leser und Termin-Route sind gemockt (kein iCloud).
// Je Fähigkeit: geht im richtigen Modus · im anderen nicht gefunden bzw. abgelehnt · Karte statt Direktwirkung · außen/Löschen nur per Klick
// aus der eigenen Sitzung · Stand-Konflikt → 409 bzw. Fehlersatz · fremder Haushalt nichts.
//   Katalog (aktion_vorbereiten)  ziel_aendern · ziel_abschliessen · ziel_archivieren · routine_anlegen · routine_aendern · kapazitaet_* ·
//                                 fokus_soll · zeit_umbuchen · zeit_zuordnen
//   termin_vorbereiten            neue Aktion „aendern“ (Titel, Ort, Beschreibung, Gäste)
//   aufgabe_aendern               Beschreibung und eigene Felder nur als Karte
//   aufgabe_ablegen               Aufgabe/Projekt archivieren bzw. Papierkorb — Klasse loeschen, nie endgültig
//   fokus_schalten                Fokus-Zähler starten/beenden — immer Karte
//   inbox_aktion                  zuordnen · loesen · uebergeben · ablegen — immer Karte
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-abdeckung-planung-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_VAULT_DIR = path.join(ordner, 'vault');
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-abdeckung-planung';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

const tag = (plus: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + plus * 86_400_000));
const MORGEN = tag(1);

// ── Kalender (gemockt wie in tests/manni-termine.test.ts) ──
const EINST = { kalender: { anna: 'Privat Anna', ben: 'Privat Ben', beide: 'Gemeinsam' }, space: { 'Firma Anna': 'business', 'Firma Ben': 'business' }, google: { 'Firma Anna': 'anna', 'Firma Ben': 'ben' } };
const termin = (id: string, kalender: string, titel: string, extra: Record<string, unknown> = {}) => ({
  id, uid: id.split('|')[1], href: '', titel, start: `${MORGEN}T10:00:00`, ende: `${MORGEN}T11:00:00`, ganztags: false, kalender, kalenderId: kalender, serie: false, mitTeilnehmern: false,
  bearbeitbar: true, art: 'termin', beschaeftigt: true, sichtbarkeit: 'standard', stand: `etag-${id}`, ...extra,
});
const T_FIRMA = 'firma|u-1', T_GAESTE = 'firma|u-2', T_PRIVAT = 'privat|u-3', T_BEN = 'firmaben|u-4';
let termine: ReturnType<typeof termin>[] = [];
const frischeTermine = () => [
  termin(T_FIRMA, 'Firma Anna', 'Abstimmung Angebot', { ort: 'Raum 1' }),
  termin(T_GAESTE, 'Firma Anna', 'Kundengespräch', { mitTeilnehmern: true, teilnehmer: [{ email: 'gast@beispiel.invalid', status: 'offen' }, { email: 'erika@beispiel.invalid', name: 'Erika Beispiel', status: 'zugesagt' }] }),
  termin(T_PRIVAT, 'Privat Anna', 'Zahnarzt', { wer: 'anna' }),
  termin(T_BEN, 'Firma Ben', 'Termin von Ben'),
];
vi.mock('@/lib/kalender/manni-sicht-server', () => ({ termineFuerManni: async (person: string) => ({ termine: person === 'gast' ? [] : termine, stand: 'x', quelle: 'icloud', einstellungen: EINST }) }));
type Aufruf = { methode: string; kopf: Record<string, string>; body: Record<string, unknown> | null };
let aufrufe: Aufruf[] = [];
let antwort: { status: number; json: Record<string, unknown> } = { status: 200, json: { ok: true } };
const route = (methode: string) => async (req: Request) => {
  aufrufe.push({ methode, kopf: Object.fromEntries(req.headers.entries()), body: methode === 'DELETE' ? null : await req.json() as Record<string, unknown> });
  return new Response(JSON.stringify(antwort.json), { status: antwort.status, headers: { 'content-type': 'application/json' } });
};
vi.mock('@/app/api/kalender/termin/route', () => ({ POST: route('POST'), PATCH: route('PATCH'), DELETE: route('DELETE') }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...extra });
const kopf = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const K_OK = 'c-11111111-aaaa', K_GESPERRT = 'c-22222222-bbbb';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
const offene = async (werkzeug?: string) => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.status === 'offen' && (!werkzeug || v.werkzeug === werkzeug));
const text = (r: unknown) => JSON.stringify(r);

let db: typeof import('@/lib/store/local-db');
let BUSINESS_SPACE = 'ug';

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'ben', 'mitglied'), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' })], einladungen: [] });
  await db.saveJson('kalender-einstellungen', { space: EINST.space });
  await db.saveJson('kontakte', { kontakte: [
    { id: K_OK, vorname: 'Erika', nachname: 'Beispiel', email: 'erika@beispiel.invalid', stufe: 'kontakt', aktivitaeten: [] },
    { id: K_GESPERRT, vorname: 'Max', nachname: 'Gesperrt', email: 'max@beispiel.invalid', stufe: 'kontakt', aktivitaeten: [], eingeschraenkt: { seit: '2026-01-01' } },
  ] });
  const { bereichVonSpace } = await import('@/lib/aufgaben/struktur');
  const { BUSINESS_GESELLSCHAFTEN } = await import('@/lib/einheiten');
  BUSINESS_SPACE = (BUSINESS_GESELLSCHAFTEN as readonly string[]).find(s => bereichVonSpace(s) === 'business') ?? 'ug';
  expect(bereichVonSpace(BUSINESS_SPACE)).toBe('business');
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));
beforeEach(async () => { termine = frischeTermine(); aufrufe = []; antwort = { status: 200, json: { ok: true } }; await stapelLeeren(); });

// ══ Katalog ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

describe('Katalog P4: Form, Bereich, Gleichlauf', () => {
  it('alle Aktionen sind intern, gehören zur Planung (im Modus Privat zugelassen) und tragen nichts Persönliches', async () => {
    const { AKTIONEN_PLANUNG } = await import('@/lib/manni/aktionen/planung');
    // 24.12. (Ausbau Kalender & Planung, tests/manni-ausbau-kal.test.ts): kalender_zuordnen, woche_planen/_uebernehmen, labels_setzen; ritual_gehalten = nur Privat.
    expect(AKTIONEN_PLANUNG.map(a => a.id).sort()).toEqual(['fokus_soll', 'kalender_zuordnen', 'kapazitaet_ausnahme', 'kapazitaet_grundwert', 'labels_setzen', 'ritual_gehalten', 'routine_aendern', 'routine_anlegen', 'woche_planen', 'woche_uebernehmen', 'zeit_umbuchen', 'zeit_zuordnen', 'ziel_abschliessen', 'ziel_aendern', 'ziel_archivieren']);
    for (const a of AKTIONEN_PLANUNG) { expect(a.bereich, a.id).toBe(a.id === 'ritual_gehalten' ? 'privat' : 'planung'); expect(a.wirkung, a.id).toBe('intern'); }
    expect(readFileSync('lib/manni/aktionen/planung.ts', 'utf8')).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation/i);
    // Die Einwilligung „Erholung zählt in der Kapazität“ (Art. 9) ist nie eine Aktion.
    expect(text(AKTIONEN_PLANUNG.map(a => a.anfrage({ person: 'p', art: 'urlaub', von: '2027-01-01', bis: '2027-01-02', horizont: 'jahr', id: 'z', thema: 't', block: '2027-01-01T08:00:00.000Z' }, 'k')))).not.toContain('"erholung"');
  });
  it('Routinen-Werte laufen gleich mit dem Säuberer der Route', async () => {
    const { ROUTINE_RHYTHMEN, ROUTINE_WANN, ROUTINE_KATEGORIEN } = await import('@/lib/manni/aktionen/planung');
    const { RHYTHMEN } = await import('@/lib/planung/typen');
    const { sauberRoutine } = await import('@/lib/planung/routinen');
    expect([...ROUTINE_RHYTHMEN].sort()).toEqual(RHYTHMEN.map(r => r.id).sort());
    for (const w of ROUTINE_WANN) expect(sauberRoutine({ label: 'x', wann: w })?.wann).toBe(w);
    for (const k of ROUTINE_KATEGORIEN) expect(sauberRoutine({ label: 'x', kategorie: k, space: 'privat' })?.kategorie).toBe(k);
  });
  it('Felder: falsche Kennung, Fortschritt außerhalb 0–100, Urlaub ohne bis, Block ohne Stunden, Zeit-Block ohne Kennung → Fehlersatz', async () => {
    const { aktionPruefen } = await import('@/lib/manni/aktionen');
    expect(aktionPruefen('ziel_aendern', { horizont: 'jahr', id: 'z-1' })).toMatchObject({ ok: false });
    expect(aktionPruefen('ziel_aendern', { horizont: 'jahr', id: 'z-1', fortschritt: 140 })).toMatchObject({ ok: false });
    expect(aktionPruefen('ziel_aendern', { horizont: 'jahr', id: 'bö se', titel: 'x' })).toMatchObject({ ok: false });
    expect(aktionPruefen('ziel_aendern', { horizont: 'jahr', id: 'z-1', titel: 'x'.repeat(201) })).toMatchObject({ ok: false });
    expect(aktionPruefen('kapazitaet_ausnahme', { person: 'anna', art: 'urlaub', von: '2027-02-01' })).toMatchObject({ ok: false });
    expect(aktionPruefen('kapazitaet_ausnahme', { person: 'anna', art: 'block', von: '2027-02-01' })).toMatchObject({ ok: false });
    expect(aktionPruefen('kapazitaet_ausnahme', { person: 'anna', art: 'urlaub', von: '2027-02-01', bis: '2027-02-05' })).toMatchObject({ ok: true });
    expect(aktionPruefen('zeit_umbuchen', { block: 'gestern' })).toMatchObject({ ok: false });
    expect(aktionPruefen('zeit_umbuchen', { block: '2026-12-18T08:00:00.000Z' })).toMatchObject({ ok: true });
  });
  it('Körper wie die Oberfläche: Kapazität, Fokus-Soll, Zeit umbuchen (in den ANDEREN Bereich)', async () => {
    const { AKTION } = await import('@/lib/manni/aktionen');
    expect(AKTION.get('kapazitaet_grundwert')!.anfrage({ person: 'anna', stunden: 30 }, 'k')).toEqual({ ops: [{ op: 'grundwert', person: 'anna', stundenWoche: 30 }] });
    expect(AKTION.get('kapazitaet_grundwert')!.anfrage({ person: 'anna' }, 'k')).toEqual({ ops: [{ op: 'grundwert', person: 'anna', stundenWoche: null }] });
    expect(AKTION.get('kapazitaet_ausnahme')!.anfrage({ person: 'anna', art: 'urlaub', von: '2027-02-01', bis: '2027-02-05' }, 'ka-1')).toEqual({ ops: [{ op: 'ausnahme', person: 'anna', ausnahme: { id: 'ka-1', art: 'urlaub', von: '2027-02-01', bis: '2027-02-05' } }] });
    expect(AKTION.get('fokus_soll')!.anfrage({ thema: 'vertrieb', stunden: 8, space: 'business' }, 'k')).toEqual({ bereich: 'business', aktion: 'soll', soll: { vertrieb: 8 } });
    expect(AKTION.get('fokus_soll')!.anfrage({ thema: 'familie', space: 'privat' }, 'k')).toEqual({ bereich: 'privat', aktion: 'soll', soll: { familie: null } });
    expect(AKTION.get('zeit_umbuchen')!.anfrage({ block: '2026-12-18T08:00:00.000Z', space: 'business' }, 'k')).toEqual({ aktion: 'umbuchen', von: '2026-12-18T08:00:00.000Z', space: 'privat' });
    expect(AKTION.get('zeit_umbuchen')!.anfrage({ block: '2026-12-18T08:00:00.000Z', space: 'privat' }, 'k')).toEqual({ aktion: 'umbuchen', von: '2026-12-18T08:00:00.000Z', space: 'business' });
  });
});

describe('Ziele und Routinen: Karte → Ja → Route, Bereich nur aus dem Modus', () => {
  const vorbereiten = async (eingabe: Record<string, unknown>, person: string, sicht: 'privat' | 'business') => {
    const { AKTION_WERKZEUGE, AKTION_WERKZEUG } = await import('@/lib/manni/aktion-werkzeug');
    return AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf(eingabe, 'http://test', person, { sicht });
  };
  const ja = async (v: Vorschlag, person: string, sitzung = true) => (await import('@/lib/manni/aktion-werkzeug')).MANNI_STAPEL_ART.freigeben(v, person, { sitzung });
  const ziele = async () => (await db.loadJson<{ jahr: { id: string; titel: string; erledigt?: boolean; fortschritt?: number; archiviertAm?: string; space?: string }[] }>('ziele'))?.jahr ?? [];

  beforeAll(async () => {
    const { PATCH } = await import('@/app/api/state/ziele/route');
    const r = await PATCH(new Request('http://t/api/state/ziele', { method: 'PATCH', headers: kopf('anna'), body: JSON.stringify({ horizont: 'jahr', ops: [
      { op: 'upsert', eintrag: { id: 'z-biz', titel: 'Umsatz ausbauen', fortschritt: 10, erledigt: false, space: 'business', jahr: 2031 } },
      { op: 'upsert', eintrag: { id: 'z-priv', titel: 'Mehr Zeit zu zweit', fortschritt: 0, erledigt: false, space: 'privat', jahr: 2031 } },
    ] }) }));
    expect(r.status).toBe(200);
  });

  it('ziel_aendern: vorbereiten ändert nichts; das Ja schreibt genau die genannten Felder', async () => {
    const r = await vorbereiten({ aktion: 'ziel_aendern', felder: { horizont: 'jahr', id: 'z-biz', titel: 'Umsatz verdoppeln', fortschritt: 40 } }, 'anna', 'business');
    expect(text(r)).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await ziele()).find(z => z.id === 'z-biz')?.titel).toBe('Umsatz ausbauen');
    const [karte] = await offene('aktion_vorbereiten');
    expect(karte.eingabe.stand).toBeTruthy();
    expect((karte.eingabe.felder as Record<string, unknown>).space).toBe('business');
    // Eine andere Person des Haushalts gibt nicht frei.
    expect(await ja(karte, 'ben')).toMatchObject({ ok: false, status: 403 });
    expect(await ja(karte, 'anna'), text(karte)).toMatchObject({ ok: true });
    const z = (await ziele()).find(x => x.id === 'z-biz')!;
    expect(z).toMatchObject({ titel: 'Umsatz verdoppeln', fortschritt: 40, space: 'business', erledigt: false });
  });

  it('Sicht X bekommt nichts aus Y: ein Privat-Ziel im Modus Business (und umgekehrt) wird nicht gefunden — keine Karte', async () => {
    expect(text(await vorbereiten({ aktion: 'ziel_aendern', felder: { horizont: 'jahr', id: 'z-priv', titel: 'Fremd' } }, 'anna', 'business'))).toMatch(/Nicht gefunden/);
    expect(text(await vorbereiten({ aktion: 'ziel_archivieren', felder: { horizont: 'jahr', id: 'z-biz' } }, 'anna', 'privat'))).toMatch(/Nicht gefunden/);
    // Das Modell kann den Bereich nicht selbst setzen.
    expect(text(await vorbereiten({ aktion: 'ziel_abschliessen', felder: { horizont: 'jahr', id: 'z-priv', space: 'privat' } }, 'anna', 'business'))).toMatch(/Nicht gefunden/);
    expect(await offene()).toHaveLength(0);
  });

  it('fremder Haushalt und ohne Person: keine Karte', async () => {
    expect(text(await vorbereiten({ aktion: 'ziel_aendern', felder: { horizont: 'jahr', id: 'z-biz', titel: 'X' } }, 'gast', 'business'))).toMatch(/Haushalt/);
    const { AKTION_WERKZEUGE, AKTION_WERKZEUG } = await import('@/lib/manni/aktion-werkzeug');
    expect(text(await AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion: 'ziel_aendern', felder: { horizont: 'jahr', id: 'z-biz', titel: 'X' } }, 'http://test'))).toMatch(/Keine Person/);
    expect(await offene()).toHaveLength(0);
  });

  it('Stand-Konflikt: geändert zwischen Karte und Ja → 409, nichts überschrieben', async () => {
    await vorbereiten({ aktion: 'ziel_abschliessen', felder: { horizont: 'jahr', id: 'z-priv' } }, 'anna', 'privat');
    const [karte] = await offene('aktion_vorbereiten');
    const { PATCH } = await import('@/app/api/state/ziele/route');
    await PATCH(new Request('http://t/api/state/ziele', { method: 'PATCH', headers: kopf('ben'), body: JSON.stringify({ horizont: 'jahr', ops: [{ op: 'teil', id: 'z-priv', felder: { notiz: 'inzwischen ergänzt' } }] }) }));
    expect(await ja(karte, 'anna')).toMatchObject({ ok: false, status: 409 });
    expect((await ziele()).find(z => z.id === 'z-priv')?.erledigt).toBe(false);
    // Neu vorbereitet geht es — und im Privat-Modus bleibt das Ziel privat.
    await stapelLeeren();
    await vorbereiten({ aktion: 'ziel_abschliessen', felder: { horizont: 'jahr', id: 'z-priv' } }, 'anna', 'privat');
    expect(await ja((await offene('aktion_vorbereiten'))[0], 'anna')).toMatchObject({ ok: true });
    expect((await ziele()).find(z => z.id === 'z-priv')).toMatchObject({ erledigt: true, fortschritt: 100, space: 'privat' });
  });

  it('ziel_archivieren: nur ins Archiv (nichts gelöscht), die Karte sagt es', async () => {
    const r = await vorbereiten({ aktion: 'ziel_archivieren', felder: { horizont: 'jahr', id: 'z-biz' } }, 'anna', 'business');
    expect(text(r)).toMatch(/Archiv/);
    const [karte] = await offene('aktion_vorbereiten');
    expect(`${karte.nachher}`).toMatch(/nichts wird gelöscht/);
    expect(await ja(karte, 'anna')).toMatchObject({ ok: true });
    const z = (await ziele()).find(x => x.id === 'z-biz');
    expect(z?.archiviertAm).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(z?.titel).toBe('Umsatz verdoppeln');
  });

  it('routine_anlegen: Gesundheit nie im Modus Business; im Modus Privat entsteht sie privat — erst auf das Ja', async () => {
    expect(text(await vorbereiten({ aktion: 'routine_anlegen', felder: { label: 'Dehnen', wann: 'morgen', kategorie: 'gesundheit' } }, 'anna', 'business'))).toMatch(/Privat/);
    expect(text(await vorbereiten({ aktion: 'routine_anlegen', felder: { label: 'Wochenplanung', wann: 'morgen', kategorie: 'business' } }, 'anna', 'privat'))).toMatch(/Business/);
    expect(await offene()).toHaveLength(0);
    await vorbereiten({ aktion: 'routine_anlegen', felder: { label: 'Dehnen', wann: 'morgen', kategorie: 'gesundheit', dauerMin: 10 } }, 'anna', 'privat');
    const [karte] = await offene('aktion_vorbereiten');
    expect((await db.loadJson<{ routinen?: unknown[] }>('routinen'))?.routinen ?? []).toHaveLength(0);
    expect(await ja(karte, 'anna'), text(karte)).toMatchObject({ ok: true });
    const routinen = (await db.loadJson<{ routinen: { id: string; label: string; space?: string; dauerMin: number; aktiv: boolean }[] }>('routinen'))!.routinen;
    expect(routinen).toHaveLength(1);
    expect(routinen[0]).toMatchObject({ label: 'Dehnen', space: 'privat', dauerMin: 10, aktiv: true });
    expect(routinen[0].id).toBe(karte.eingabe.kennung);
    // Ein zweites Ja legt nichts doppelt an.
    expect(await ja(karte, 'anna')).toMatchObject({ ok: false });
    expect((await db.loadJson<{ routinen: unknown[] }>('routinen'))!.routinen).toHaveLength(1);
  });

  it('routine_aendern: pausieren im eigenen Bereich; aus dem anderen Bereich nicht gefunden; auch das Ja über einen Kanal (intern) läuft über die Route', async () => {
    const id = (await db.loadJson<{ routinen: { id: string }[] }>('routinen'))!.routinen[0].id;
    expect(text(await vorbereiten({ aktion: 'routine_aendern', felder: { id, aktiv: false } }, 'anna', 'business'))).toMatch(/Nicht gefunden/);
    await vorbereiten({ aktion: 'routine_aendern', felder: { id, aktiv: false, dauerMin: 20 } }, 'anna', 'privat');
    const [karte] = await offene('aktion_vorbereiten');
    expect(await ja(karte, 'anna', false), text(karte)).toMatchObject({ ok: true });
    expect((await db.loadJson<{ routinen: { aktiv: boolean; dauerMin: number; label: string }[] }>('routinen'))!.routinen[0]).toMatchObject({ aktiv: false, dauerMin: 20, label: 'Dehnen' });
  });
});

// ══ Termin ändern ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════

describe('termin_vorbereiten › aendern: Titel, Ort, Beschreibung, Gäste', () => {
  const vorbereiten = async (eingabe: Record<string, unknown>, person: string, sicht: 'privat' | 'business' = 'business') =>
    (await import('@/lib/manni/termin-werkzeug')).TERMIN_WERKZEUGE.termin_vorbereiten.lauf(eingabe, 'http://test', person, { sicht } as never);
  const ja = async (v: Vorschlag, person: string, sitzung = true) => (await import('@/lib/manni/kalender-vorschlag')).KALENDER_STAPEL_ART.freigeben(v, person, { sitzung });

  it('ohne Gäste: intern, Karte statt Direktwirkung; das Ja schickt den PATCH der Oberfläche mit Stand', async () => {
    const r = await vorbereiten({ aktion: 'aendern', termin: T_FIRMA, titel: 'Abstimmung Angebot 2', ort: '' }, 'anna');
    expect(text(r)).toMatch(/NICHT AUSGEFÜHRT/);
    expect(aufrufe).toHaveLength(0);
    const [karte] = await offene('termin_vorbereiten');
    expect(karte.rechte).toBe('intern');
    expect(`${karte.nachher}`).toMatch(/Titel „Abstimmung Angebot 2“.*Ort entfernt/);
    expect(await ja(karte, 'anna')).toMatchObject({ ok: true });
    expect(aufrufe).toHaveLength(1);
    expect(aufrufe[0]).toMatchObject({ methode: 'PATCH', body: { uid: T_FIRMA, stand: `etag-${T_FIRMA}`, titel: 'Abstimmung Angebot 2', ort: '' } });
    expect(aufrufe[0].body).not.toHaveProperty('gaeste');
    expect(aufrufe[0].body).not.toHaveProperty('einladungBestaetigt');
    expect(aufrufe[0].kopf['x-make-user']).toBe('anna');
    expect(aufrufe[0].kopf['x-make-key']).toBeUndefined();
  });

  it('hängen Gäste am Termin: außen — nur der Klick aus der eigenen Sitzung, nie über den Dienstweg', async () => {
    await vorbereiten({ aktion: 'aendern', termin: T_GAESTE, titel: 'Kundengespräch (neu)' }, 'anna');
    const [karte] = await offene('termin_vorbereiten');
    expect(karte.rechte).toBe('aussen');
    expect(await ja(karte, 'anna', false)).toMatchObject({ ok: false, status: 403 });
    expect(aufrufe).toHaveLength(0);
    expect(await ja(karte, 'anna', true)).toMatchObject({ ok: true });
    expect(aufrufe[0].body).toMatchObject({ uid: T_GAESTE, titel: 'Kundengespräch (neu)', einladungBestaetigt: true });
  });

  it('Gäste ändern: neu einladen über die Kontakt-Kennung, ausladen über die Kennung — die GANZE Liste steht an der Karte und geht an die Route', async () => {
    await vorbereiten({ aktion: 'aendern', termin: T_FIRMA, teilnehmer: [K_OK] }, 'anna');
    let [karte] = await offene('termin_vorbereiten');
    expect(karte.rechte).toBe('aussen');
    expect(`${karte.nachher}`).toContain('neu eingeladen: erika@beispiel.invalid');
    expect(await ja(karte, 'anna', false)).toMatchObject({ ok: false, status: 403 });
    expect(await ja(karte, 'anna')).toMatchObject({ ok: true });
    expect(aufrufe[0].body).toMatchObject({ uid: T_FIRMA, gaeste: [{ email: 'erika@beispiel.invalid', kontaktId: K_OK }], einladungBestaetigt: true });
    await stapelLeeren(); aufrufe = [];
    await vorbereiten({ aktion: 'aendern', termin: T_GAESTE, teilnehmer_entfernen: [K_OK] }, 'anna');
    [karte] = await offene('termin_vorbereiten');
    expect(`${karte.nachher}`).toContain('ausgeladen: erika@beispiel.invalid');
    expect(await ja(karte, 'anna')).toMatchObject({ ok: true });
    expect(aufrufe[0].body?.gaeste).toEqual([{ email: 'gast@beispiel.invalid' }]);
  });

  it('abgelehnt ohne Karte: Art.-18-Kontakt, freie Adresse nicht im Satz, fremder Termin, Termin der anderen Sicht, nichts zu ändern, fremder Haushalt', async () => {
    expect(text(await vorbereiten({ aktion: 'aendern', termin: T_FIRMA, teilnehmer: [K_GESPERRT] }, 'anna'))).toMatch(/Art\. 18/);
    expect(text(await vorbereiten({ aktion: 'aendern', termin: T_FIRMA, adressen: ['fremd@beispiel.invalid'] }, 'anna'))).toMatch(/nicht wörtlich/);
    expect(text(await vorbereiten({ aktion: 'aendern', termin: T_BEN, titel: 'Meins' }, 'anna'))).toMatch(/nicht dein Termin/);
    expect(text(await vorbereiten({ aktion: 'aendern', termin: T_PRIVAT, titel: 'X' }, 'anna', 'business'))).toMatch(/gibt es in den Kalendern dieser Sicht nicht/);
    expect(text(await vorbereiten({ aktion: 'aendern', termin: T_FIRMA, titel: 'Abstimmung Angebot' }, 'anna'))).toMatch(/Nichts zu ändern/);
    expect(text(await vorbereiten({ aktion: 'aendern', termin: T_FIRMA, titel: 'X' }, 'gast'))).toMatch(/Haushalt/);
    expect(text(await vorbereiten({ aktion: 'aendern', termin: T_FIRMA, titel: 'x'.repeat(121) }, 'anna'))).toMatch(/120/);
    expect(await offene()).toHaveLength(0);
    // Im Modus Privat geht der Privat-Termin.
    expect(text(await vorbereiten({ aktion: 'aendern', termin: T_PRIVAT, ort: 'Praxis' }, 'anna', 'privat'))).toMatch(/NICHT AUSGEFÜHRT/);
  });

  it('Stand-Konflikt: der Termin wurde inzwischen geändert → 409, kein Aufruf der Route', async () => {
    await vorbereiten({ aktion: 'aendern', termin: T_FIRMA, titel: 'Neu' }, 'anna');
    const [karte] = await offene('termin_vorbereiten');
    termine = termine.map(t => (t.id === T_FIRMA ? { ...t, stand: 'etag-anders' } : t));
    expect(await ja(karte, 'anna')).toMatchObject({ ok: false, status: 409 });
    expect(aufrufe).toHaveLength(0);
  });
});

// ══ Aufgaben ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

describe('Aufgaben: Beschreibung/Felder als Karte, Ablegen nur als Karte (Klasse loeschen), nie endgültig', () => {
  type Zeile = { id: string; title: string; description?: string; felder?: Record<string, unknown>; geloeschtAm?: string; archiviertAm?: string; archivId?: string };
  const aufgaben = async () => (await db.loadJson<{ tasks: Zeile[]; projects: { id: string; archived?: boolean; geloeschtAm?: string }[] }>('tasks'))!;
  const a = (id: string, title: string, projectId: string, spaceId: string, extra: Record<string, unknown> = {}) => ({ id, title, projectId, spaceId, status: 'todo', priority: 'medium', assignee: 'anna', owner: 'anna', tags: [], subTasks: [], dependencies: [], createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', ...extra });

  beforeAll(async () => {
    const { PUT } = await import('@/app/api/state/tasks/route');
    const p = (id: string, title: string, spaceId: string, extra: Record<string, unknown> = {}) => ({ id, title, category: spaceId === 'privat' ? 'joint' : 'business', owner: 'both', color: '#58D9CD', tags: [], archived: false, spaceId, createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', ...extra });
    const r = await PUT(new Request('http://t/api/state/tasks', { method: 'PUT', headers: kopf('anna'), body: JSON.stringify({
      projects: [p('p-biz', 'Relaunch', BUSINESS_SPACE, { felder: [{ id: 'f-budget', name: 'Budget', typ: 'betrag' }, { id: 'f-stufe', name: 'Stufe', typ: 'auswahl', optionen: ['A', 'B'] }] }), p('p-biz2', 'Altprojekt', BUSINESS_SPACE), p('p-priv', 'Umzug', 'privat')],
      tasks: [
        a('t-biz', 'Texte schreiben', 'p-biz', BUSINESS_SPACE), a('t-kind', 'Startseite', 'p-biz', BUSINESS_SPACE, { parentId: 't-biz' }), a('t-biz2', 'Bilder wählen', 'p-biz', BUSINESS_SPACE),
        a('t-ben', 'Aufgabe von Ben', 'p-biz', BUSINESS_SPACE, { assignee: 'ben', owner: 'ben' }), a('t-alt', 'Alte Aufgabe', 'p-biz2', BUSINESS_SPACE), a('t-priv', 'Kartons besorgen', 'p-priv', 'privat'),
      ],
    }) }));
    expect(r.status, await r.clone().text()).toBe(200);
  });

  it('Stufe je Aufruf: Beschreibung und Felder → Freigabe (Karte); Status der eigenen Aufgabe bleibt frei', async () => {
    const { risikoFuerAufruf } = await import('@/lib/manni/register');
    expect(risikoFuerAufruf('aufgabe_aendern', { aufgabe: 't-biz', status: 'erledigt' }, 'anna')).toBe('frei');
    expect(risikoFuerAufruf('aufgabe_aendern', { aufgabe: 't-biz', beschreibung: 'Neu' }, 'anna')).toBe('freigabe');
    expect(risikoFuerAufruf('aufgabe_aendern', { aufgabe: 't-biz', beschreibung: '' }, 'anna')).toBe('freigabe');
    expect(risikoFuerAufruf('aufgabe_aendern', { aufgabe: 't-biz', felder: { Budget: '1.500' } }, 'anna')).toBe('freigabe');
    expect(risikoFuerAufruf('aufgabe_ablegen', { art: 'aufgabe', was: 't-biz', wohin: 'archiv' }, 'anna')).toBe('freigabe');
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(vertragVon('aufgabe_ablegen')?.rechteklasse).toBe('loeschen');
  });

  it('über die Hülle: aufgabe_aendern mit Beschreibung legt eine Karte, schreibt nichts; aufgabe_ablegen ebenso — die Karte nennt Umfang und „zurückholbar“', async () => {
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    await fuehreAus('aufgabe_aendern', { aufgabe: 't-biz', beschreibung: 'Drei Abschnitte, je 200 Wörter.' }, 'http://test', { person: 'anna', sicht: 'business' } as never);
    expect((await aufgaben()).tasks.find(t => t.id === 't-biz')?.description ?? '').toBe('');
    await fuehreAus('aufgabe_ablegen', { art: 'aufgabe', was: 't-biz', wohin: 'papierkorb' }, 'http://test', { person: 'anna', sicht: 'business' } as never);
    expect((await aufgaben()).tasks.find(t => t.id === 't-biz')?.geloeschtAm).toBeUndefined();
    const karten = await offene();
    expect(karten.map(k => k.werkzeug).sort()).toEqual(['aufgabe_ablegen', 'aufgabe_aendern']);
    const ablage = karten.find(k => k.werkzeug === 'aufgabe_ablegen')!;
    expect(`${ablage.nachher}`).toMatch(/„Texte schreiben“ samt 1 Unteraufgabe → Papierkorb · 30 Tage zurückholbar/);
  });

  const aendern = async (i: Record<string, unknown>, person: string, sicht: 'privat' | 'business') =>
    (await import('@/lib/manni/aufgaben-werkzeuge')).AUFGABEN_WERKZEUGE.aufgabe_aendern.lauf({ ...i, space: sicht }, 'http://test', person);
  const ablegen = async (i: Record<string, unknown>, person: string, sicht: 'privat' | 'business') =>
    (await import('@/lib/manni/projekt-werkzeuge')).PROJEKT_WERKZEUGE.aufgabe_ablegen.lauf(i, 'http://test', person, { bereich: sicht } as never);

  it('nach dem Ja: Beschreibung gesetzt, Felder typisiert (Betrag in Cent), unpassender Wert → Fehlersatz, nie der alte still', async () => {
    expect(text(await aendern({ aufgabe: 't-biz', beschreibung: 'Drei Abschnitte.', felder: { Budget: '1.500', 'f-stufe': 'B' } }, 'anna', 'business'))).toMatch(/Beschreibung neu.*Budget.*Stufe/);
    const t = (await aufgaben()).tasks.find(x => x.id === 't-biz')!;
    expect(t.description).toBe('Drei Abschnitte.');
    expect(t.felder).toEqual({ 'f-budget': 150000, 'f-stufe': 'B' });
    expect(text(await aendern({ aufgabe: 't-biz', felder: { Stufe: 'Z' } }, 'anna', 'business'))).toMatch(/passt nicht/);
    expect(text(await aendern({ aufgabe: 't-biz', felder: { Unbekannt: 'x' } }, 'anna', 'business'))).toMatch(/Vorhanden: Budget \(betrag\), Stufe \(auswahl\)/);
    expect(text(await aendern({ aufgabe: 't-biz', beschreibung: 'x'.repeat(4001) }, 'anna', 'business'))).toMatch(/länger als 4000/);
    expect((await aufgaben()).tasks.find(x => x.id === 't-biz')!.felder).toEqual({ 'f-budget': 150000, 'f-stufe': 'B' });
    // Andere Sicht: die Business-Aufgabe gibt es im Modus Privat nicht.
    expect(text(await aendern({ aufgabe: 't-biz', beschreibung: 'Fremd' }, 'anna', 'privat'))).toMatch(/keine Aufgabe/);
  });

  it('aufgabe_ablegen: andere Sicht → nicht gefunden; fremde Aufgabe → abgelehnt; fremder Haushalt → abgelehnt; ohne Bereich → abgelehnt', async () => {
    expect(text(await ablegen({ art: 'aufgabe', was: 't-priv', wohin: 'papierkorb' }, 'anna', 'business'))).toMatch(/keine Aufgabe/);
    expect(text(await ablegen({ art: 'projekt', was: 'p-biz', wohin: 'archiv' }, 'anna', 'privat'))).toMatch(/Kein Projekt/);
    expect(text(await ablegen({ art: 'aufgabe', was: 't-ben', wohin: 'archiv' }, 'anna', 'business'))).toMatch(/gehört einer anderen Person/);
    expect(text(await ablegen({ art: 'aufgabe', was: 't-biz', wohin: 'archiv' }, 'gast', 'business'))).toMatch(/Haushalt/);
    expect(text(await (await import('@/lib/manni/projekt-werkzeuge')).PROJEKT_WERKZEUGE.aufgabe_ablegen.lauf({ art: 'aufgabe', was: 't-biz', wohin: 'archiv' }, 'http://test', 'anna'))).toMatch(/Bereich/);
    expect(text(await ablegen({ art: 'aufgabe', was: 't-biz', wohin: 'weg' }, 'anna', 'business'))).toMatch(/archiv oder papierkorb/);
    const s = await aufgaben();
    expect(s.tasks.filter(t => t.geloeschtAm || t.archiviertAm)).toHaveLength(0);
  });

  it('archivieren nimmt den Teilbaum mit und ist zurückholbar; Papierkorb löscht nie endgültig; Projekt → Archiv bzw. Papierkorb', async () => {
    expect(text(await ablegen({ art: 'aufgabe', was: 't-biz', wohin: 'archiv' }, 'anna', 'business'))).toMatch(/Abgelegt: Aufgabe „Texte schreiben“ samt 1 Unteraufgabe → Archiv/);
    let s = await aufgaben();
    expect(s.tasks.filter(t => t.archiviertAm).map(t => t.id).sort()).toEqual(['t-biz', 't-kind']);
    expect(s.tasks.find(t => t.id === 't-kind')?.archivId).toBe('ea-t-biz');
    expect(text(await ablegen({ art: 'aufgabe', was: 't-biz2', wohin: 'papierkorb' }, 'anna', 'business'))).toMatch(/Papierkorb/);
    s = await aufgaben();
    expect(s.tasks.find(t => t.id === 't-biz2')?.geloeschtAm).toMatch(/^\d{4}-/);
    expect(s.tasks.some(t => t.id === 't-biz2')).toBe(true);
    expect(text(await ablegen({ art: 'projekt', was: 'Altprojekt', wohin: 'papierkorb' }, 'anna', 'business'))).toMatch(/Projekt „Altprojekt“ samt 1 Aufgabe → Papierkorb/);
    s = await aufgaben();
    expect(s.projects.find(p => p.id === 'p-biz2')?.geloeschtAm).toMatch(/^\d{4}-/);
    expect(s.tasks.find(t => t.id === 't-alt')?.geloeschtAm).toMatch(/^\d{4}-/);
    expect(text(await ablegen({ art: 'projekt', was: 'p-priv', wohin: 'archiv' }, 'anna', 'privat'))).toMatch(/Archiv/);
    s = await aufgaben();
    expect(s.projects.find(p => p.id === 'p-priv')?.archived).toBe(true);
    expect(s.tasks.find(t => t.id === 't-priv')?.geloeschtAm).toBeUndefined();
  });

  it('Stand-Konflikt der Route → Fehlersatz „inzwischen geändert“, nichts abgelegt', async () => {
    const mod = await import('@/lib/manni/projekt-werkzeuge');
    const plan = await mod.ablegenPlanen({ art: 'aufgabe', was: 't-ben', wohin: 'papierkorb' }, 'ben', 'business');
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const { PATCH } = await import('@/app/api/state/tasks/route');
    const alt = { ...plan.body, ops: (plan.body.ops as { stand: string }[]).map(o => ({ ...o, stand: 'veraltet' })) };
    const r = await PATCH(new Request('http://t/api/state/tasks', { method: 'PATCH', headers: kopf('ben'), body: JSON.stringify(alt) }));
    expect(r.status).toBe(409);
    expect((await aufgaben()).tasks.find(t => t.id === 't-ben')?.geloeschtAm).toBeUndefined();
  });
});

// ══ Fokus-Zähler, Zeit ═════════════════════════════════════════════════════════════════════════════════════════════════════════════

describe('fokus_schalten und Zeit & Fokus lesen', () => {
  const schalten = async (i: Record<string, unknown>, person: string | undefined, sicht: 'privat' | 'business') =>
    (await import('@/lib/manni/planung-werkzeuge')).PLANUNG_WERKZEUGE.fokus_schalten.lauf(i, 'http://test', person, { bereich: sicht } as never);

  it('immer Karte (Register: freigabe, Vertrag: intern); über die Hülle startet nichts', async () => {
    const { REGISTER } = await import('@/lib/manni/register');
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(REGISTER.fokus_schalten.risiko).toBe('freigabe');
    expect(vertragVon('fokus_schalten')?.rechteklasse).toBe('intern');
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    await fuehreAus('fokus_schalten', { aktion: 'starten', titel: 'Angebot schreiben' }, 'http://test', { person: 'anna', sicht: 'business' } as never);
    const { laufendLesen } = await import('@/lib/zeitmessung/fokus-server');
    expect(await laufendLesen('anna')).toBeNull();
    expect((await offene('fokus_schalten'))).toHaveLength(1);
  });

  it('nach dem Ja: starten im Bereich des Modus, kein zweiter Start, beenden bucht den Block; der andere Bereich beendet ihn nicht', async () => {
    const { laufendLesen } = await import('@/lib/zeitmessung/fokus-server');
    expect(text(await schalten({ aktion: 'beenden' }, 'anna', 'business'))).toMatch(/kein Fokus/);
    expect(text(await schalten({ aktion: 'starten', titel: 'Angebot schreiben' }, 'anna', 'business'))).toMatch(/Fokus läuft/);
    const l = await laufendLesen('anna');
    expect(l).toMatchObject({ schluessel: 'business:fokus', label: 'Angebot schreiben' });
    expect(text(await schalten({ aktion: 'starten' }, 'anna', 'business'))).toMatch(/läuft schon ein Fokus/);
    expect(text(await schalten({ aktion: 'starten' }, 'anna', 'privat'))).toMatch(/im anderen Bereich/);
    expect(text(await schalten({ aktion: 'beenden' }, 'anna', 'privat'))).toMatch(/anderen Bereich/);
    expect(await laufendLesen('anna')).not.toBeNull();
    // Ein Block braucht Dauer: den Beginn zurückdatieren (eigener Bestand der Person).
    const { laufendSetzen } = await import('@/lib/zeitmessung/fokus-server');
    const von = new Date(Date.now() - 25 * 60_000).toISOString();
    await laufendSetzen('anna', { ...l!, von });
    expect(text(await schalten({ aktion: 'beenden' }, 'anna', 'business'))).toMatch(/Fokus beendet — 25 Min\. gebucht/);
    expect(await laufendLesen('anna')).toBeNull();
    const { zeitBildFuer } = await import('@/lib/zeitmessung/speicher');
    expect((await zeitBildFuer('anna')).bloecke.some(b => b.von === von && b.schluessel === 'business:fokus')).toBe(true);
    expect(text(await schalten({ aktion: 'starten' }, undefined, 'business'))).toMatch(/Ohne Person/);
    expect(text(await schalten({ aktion: 'starten' }, 'gast', 'business'))).toMatch(/Haushalt/);
  });

  it('Zeit & Fokus (Teil von kapazitaet_lage): nur der Bereich der Sicht, Kennungen statt Labels', async () => {
    const { zeitFokusText } = await import('@/lib/manni/planung-werkzeuge');
    const e = {
      laufend: { von: '2026-12-19T08:00:00.000Z', schluessel: 'privat:fokus', label: 'Geheimes Vorhaben' },
      bloecke: [
        { von: '2026-12-18T08:00:00.000Z', bis: '2026-12-18T09:00:00.000Z', schluessel: 'business:aufgaben', sek: 3600, tag: '2026-12-18', label: 'Kunde Beispiel anrufen', aufgabeId: 't-1' },
        { von: '2026-12-18T18:00:00.000Z', bis: '2026-12-18T18:30:00.000Z', schluessel: 'privat:sport', sek: 1800, tag: '2026-12-18', label: 'Lauf' },
      ],
      themen: [{ id: 'vertrieb', gewicht: 40, soll: 8 }, { id: 'produkt', gewicht: 20, soll: null }],
    };
    const b = zeitFokusText(e, 'business').join('\n');
    expect(b).toContain('block=2026-12-18T08:00:00.000Z');
    expect(b).toContain('60 Min.');
    expect(b).toContain('thema=vertrieb · Gewicht 40 · Soll 8 h');
    expect(b).toContain('Kein Fokus läuft in diesem Bereich.');
    expect(b).not.toMatch(/privat:|Geheimes|Kunde Beispiel|Lauf/);
    const p = zeitFokusText(e, 'privat').join('\n');
    expect(p).toContain('Fokus läuft seit 2026-12-19T08:00:00.000Z');
    expect(p).not.toMatch(/business:|Geheimes|Kunde Beispiel/);
  });

  it('zeit_umbuchen über die Karte: der eigene Block wandert in den anderen Bereich — erst auf das Ja', async () => {
    const { zeitBildFuer } = await import('@/lib/zeitmessung/speicher');
    const block = (await zeitBildFuer('anna')).bloecke.find(b => b.schluessel === 'business:fokus')!;
    const { AKTION_WERKZEUGE, AKTION_WERKZEUG, MANNI_STAPEL_ART } = await import('@/lib/manni/aktion-werkzeug');
    expect(text(await AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion: 'zeit_umbuchen', felder: { block: block.von } }, 'http://test', 'anna', { sicht: 'business' }))).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await zeitBildFuer('anna')).bloecke.find(b => b.von === block.von)?.schluessel).toBe('business:fokus');
    const [karte] = await offene('aktion_vorbereiten');
    expect(`${karte.nachher}`).toMatch(/→ Privat/);
    expect(await MANNI_STAPEL_ART.freigeben(karte, 'anna', { sitzung: true })).toMatchObject({ ok: true });
    expect((await zeitBildFuer('anna')).bloecke.find(b => b.von === block.von)?.schluessel).toMatch(/^privat:/);
  });
});

// ══ Inbox ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

describe('inbox_aktion: zuordnen · loesen · uebergeben · ablegen nur als Karte', () => {
  const lauf = async (i: Record<string, unknown>, person: string | undefined, sicht?: 'privat' | 'business') =>
    (await import('@/lib/manni/inbox-werkzeuge')).INBOX_WERKZEUGE.inbox_aktion.lauf(i, 'http://test', person, (sicht ? { bereich: sicht } : undefined) as never);

  it('Stufe je Aufruf: die vier neuen Handgriffe → Freigabe; die bisherigen bleiben frei', async () => {
    const { risikoFuerAufruf } = await import('@/lib/manni/register');
    for (const aktion of ['zuordnen', 'loesen', 'uebergeben', 'ablegen']) expect(risikoFuerAufruf('inbox_aktion', { aktion, gespraech: 'ig-0123456789abcdef' }, 'anna'), aktion).toBe('freigabe');
    for (const aktion of ['erledigt', 'gelesen', 'spaeter', 'aufgabe']) expect(risikoFuerAufruf('inbox_aktion', { aktion, gespraech: 'ig-0123456789abcdef' }, 'anna'), aktion).toBe('frei');
  });

  it('über die Hülle entsteht eine Karte mit neutraler Zeile (nur Kennungen und die Worte der Person)', async () => {
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    await fuehreAus('inbox_aktion', { aktion: 'uebergeben', gespraech: 'ig-0123456789abcdef', an: 'ben', notiz: 'Bitte übernehmen' }, 'http://test', { person: 'anna', sicht: 'business' } as never);
    const [karte] = await offene('inbox_aktion');
    expect(karte).toBeTruthy();
    expect(`${karte.nachher}`).toBe('Gespräch ig-0123456789abcdef: Kopie an ben übergeben · Notiz: „Bitte übernehmen“ (lässt sich zurückziehen)');
  });

  it('Eingabe und Modus: Zuordnen zur Kartei nie im Modus Privat; ohne Bereich, ohne Person, fremder Haushalt, falsche Kennungen → abgelehnt', async () => {
    expect(text(await lauf({ aktion: 'zuordnen', gespraech: 'ig-0123456789abcdef', kontakt: K_OK }, 'anna', 'privat'))).toMatch(/nur im Modus Business/);
    expect(text(await lauf({ aktion: 'loesen', gespraech: 'ig-0123456789abcdef' }, 'anna', 'privat'))).toMatch(/nur im Modus Business/);
    expect(text(await lauf({ aktion: 'zuordnen', gespraech: 'ig-0123456789abcdef', kontakt: 'erika@beispiel.invalid' }, 'anna', 'business'))).toMatch(/Kontakt-Kennung/);
    expect(text(await lauf({ aktion: 'uebergeben', gespraech: 'ig-0123456789abcdef', an: 'anna' }, 'anna', 'business'))).toMatch(/ANDEREN Person/);
    expect(text(await lauf({ aktion: 'uebergeben', gespraech: 'ig-0123456789abcdef', an: 'ben', notiz: 'x'.repeat(1001) }, 'anna', 'business'))).toMatch(/länger als 1000/);
    expect(text(await lauf({ aktion: 'ablegen', gespraech: 'ig-0123456789abcdef' }, 'anna', 'business'))).toMatch(/braucht projekt/);
    expect(text(await lauf({ aktion: 'uebergeben', gespraech: 'ig-0123456789abcdef', an: 'ben' }, 'anna'))).toMatch(/Bereich/);
    expect(text(await lauf({ aktion: 'uebergeben', gespraech: 'ig-0123456789abcdef', an: 'ben' }, undefined, 'business'))).toMatch(/angemeldete Person/);
    expect(text(await lauf({ aktion: 'uebergeben', gespraech: 'ig-0123456789abcdef', an: 'anna' }, 'gast', 'business'))).toMatch(/Haushalt/);
    // Ein Gespräch, das es in den Postfächern dieser Sicht nicht gibt: nichts geschieht.
    expect(text(await lauf({ aktion: 'uebergeben', gespraech: 'ig-0123456789abcdef', an: 'ben' }, 'anna', 'business'))).toMatch(/nicht \(mehr\)|nicht lesbar|kein Postfach/i);
  });
});

describe('Auffindbar: Beschreibungen, Werkzeug-Wahl, Klartext', () => {
  it('die neuen Arten stehen in den Beschreibungen; die Wahl greift bei den passenden Sätzen', async () => {
    const { werkzeugDefs } = await import('@/lib/manni/werkzeug-defs');
    const defs = new Map([...werkzeugDefs().values()].map(d => [d.name, d.description]));
    expect(defs.get('termin_vorbereiten')).toMatch(/aendern/);
    expect(defs.get('aufgabe_aendern')).toMatch(/beschreibung/);
    expect(defs.get('inbox_aktion')).toMatch(/zuordnen.*uebergeben.*ablegen/);
    expect(defs.get('aufgabe_ablegen')).toMatch(/papierkorb/);
    expect(defs.get('fokus_schalten')).toMatch(/starten/);
    expect(defs.get('aktion_vorbereiten')).toMatch(/ziel_archivieren/);
    const { MANNI_BEREICHE } = await import('@/lib/manni/werkzeug-wahl');
    const bereich = (id: string) => MANNI_BEREICHE.find(b => b.id === id)!;
    expect(bereich('aufgaben').werkzeuge).toContain('aufgabe_ablegen');
    expect(bereich('aufgaben').muster.test('Leg das Projekt Altprojekt in den Papierkorb')).toBe(true);
    expect(bereich('aufgaben').muster.test('Archiviere die Aufgabe Texte schreiben')).toBe(true);
    expect(bereich('planung').werkzeuge).toContain('fokus_schalten');
    expect(bereich('planung').muster.test('Starte den Fokus für das Angebot')).toBe(true);
    expect(bereich('planung').muster.test('Buch den Zeit-Block von gestern um')).toBe(true);
    const { werkzeugWort } = await import('@/lib/manni/werkzeug-worte');
    expect(werkzeugWort('aufgabe_ablegen')).toBe('bereitet das Ablegen vor');
    expect(werkzeugWort('fokus_schalten')).toBe('bereitet den Fokus-Zähler vor');
  });
});
