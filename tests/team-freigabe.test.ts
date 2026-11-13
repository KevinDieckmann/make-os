// ─── Wächter „Team-Konto bekommt nur Freigegebenes“ (13.11., Team-Freigaben) ─────────────────────────────────────────────────────────
// Kevin: Teammitglieder melden sich an und sehen NUR, was für sie freigegeben ist — z. B. nur MAKE Innovation (`ug`), dort Aufgaben der
// freigegebenen Projekte, Ziele/Meilensteine, Fulfillment ohne Beträge, Websites. Keine Finanzen, kein CRM, keine Kartei, kein Kalender,
// keine Inbox, kein ZOE. Regeln: lib/zugang/freigabe.ts (Whitelist, „Standard = verboten“), Filter je Route (freigabe-server.ts).
//   (a) Messlatte: jede erlaubte lesende Route mit der Sitzung des Team-Kontos trägt keine Marke aus Fremdem (Gegenprobe: Freigegebenes kommt an)
//   (b) Module: ohne Modul 403 (Middleware) bzw. 403 in der Route; Seiten leiten um
//   (c) Schreiben auf Fremdes → 403/404, nichts gespeichert
//   (d) zweiter Faktor Pflicht für operative Konten
//   (e) Freigaben ändert nur der Inhaber (Konto) bzw. Inhaber/volles Mitglied (Projekt)
//   (f) jede Route, die nicht in der Whitelist steht, ist gesperrt — auch eine neue
//   (g) Inhaber, Partner, volles Mitglied: bit-gleich (die Freigabe eines anderen Kontos ändert ihre Antworten nicht)
// Eigener Datenordner, erfundene Werte, kein Netz.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { NextRequest } from 'next/server';

const wurzel = await fs.mkdtemp(path.join(os.tmpdir(), 'make-os-team-freigabe-'));
const daten = path.join(wurzel, 'daten');
process.env.MAKE_VAULT_DIR = path.join(wurzel, 'vault');
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_OS_EMBEDDINGS = 'aus';
process.env.MAKE_OS_DATEN_DIR = daten;
process.env.MAKE_OS_OHNE_APPLE = '1';
process.env.MAKE_OS_KEY = 'pruef-schluessel-team-freigabe-nur-test';
process.env.SESSION_SECRET = 'pruef-sitzungsgeheimnis-team-freigabe-nur-test-0000';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  await fs.rm(wurzel, { recursive: true, force: true, maxRetries: 3 });
});

const HAUS = 'haus-tf';
/** Marken, die das Team-Konto (Freigabe: ug + alle Module, Projekt „frei“) nie bekommt. */
const GEHEIM = {
  ugZuProjekt: 'TF-UG-OHNE-FREIGABE-PROJEKT',
  ugZuAufgabe: 'TF-UG-OHNE-FREIGABE-AUFGABE',
  kdvProjekt: 'TF-KDV-PROJEKT',
  kdvAufgabe: 'TF-KDV-AUFGABE',
  privatAufgabe: 'TF-PRIVAT-AUFGABE',
  nurIch: 'TF-NUR-ICH-AUFGABE',
  kdvZiel: 'TF-KDV-ZIEL',
  privatZiel: 'TF-PRIVAT-ZIEL',
  mandatZiel: 'TF-MANDAT-ZIEL',
  kdvMeilenstein: 'TF-KDV-MEILENSTEIN',
  privatMeilenstein: 'TF-PRIVAT-MEILENSTEIN',
  nordstern: 'TF-NORDSTERN',
  fokus: 'TF-FOKUS-SATZ',
  kdvKunde: 'TF-KDV-KUNDE',
  honorar: '987654',
  zielwert: '424242',
  geheimKontakt: 'TF-GEHEIM-KONTAKT',
  meldungFremd: 'TF-MELDUNG-FREMD',
  meldungDeal: 'TF-MELDUNG-ANGEBOT',
};
/** Marken, die das Team-Konto bekommt (Gegenprobe — der Filter ist kein Komplett-Verbot). */
const FREI = {
  projekt: 'TF-FREI-PROJEKT', aufgabe: 'TF-FREI-AUFGABE', ziel: 'TF-UG-ZIEL', meilenstein: 'TF-UG-MEILENSTEIN', kunde: 'TF-UG-KUNDE', meldung: 'TF-MELDUNG-FREI',
};

type Handler = (r: Request, ctx?: { params: Promise<Record<string, string>> }) => Promise<Response>;
const sitzung = (person: string): Record<string, string> => ({ 'content-type': 'application/json', 'x-make-user': person });
const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher: sp, email: `${sp}@example.invalid`, name: `${sp[0].toUpperCase()}${sp.slice(1)} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const TEAM_FREIGABE = { gesellschaften: ['ug'], module: ['aufgaben', 'planung', 'fulfillment', 'websites'] };
const KONTEN = () => [
  konto('k1', 'inhaberin', 'inhaber'),
  konto('k2', 'zweite', 'mitglied'),
  konto('k3', 'partner', 'mitglied', { finanzRecht: 'business' }),
  konto('k4', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: TEAM_FREIGABE }),
  konto('k5', 'wenig', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['aufgaben'] } }),
  konto('k6', 'leer', 'mitglied', { finanzRecht: 'business', operativ: true }),
];

async function rufe(pfad: string, methode: string, person: string, body?: unknown, query = ''): Promise<{ status: number; text: string; json: () => unknown }> {
  const m = (await import(`@/app/api/${pfad}/route`)) as Record<string, Handler>;
  const h = m[methode];
  if (!h) throw new Error(`${methode} ${pfad} fehlt`);
  const r = await h(new Request(`http://test/api/${pfad}${query}`, { method: methode, headers: sitzung(person), ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({}) });
  const text = await r.text();
  return { status: r.status, text, json: () => JSON.parse(text) };
}

const echtesFetch = globalThis.fetch;
let db: typeof import('@/lib/store/local-db');

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  delete process.env.ANTHROPIC_API_KEY;
  await fs.mkdir(daten, { recursive: true });
  db = await import('@/lib/store/local-db');
  const { localDay, tagePlus } = await import('@/lib/zeit');
  const H = localDay();
  const jahr = Number(H.slice(0, 4));
  await db.saveJson('konten', { konten: KONTEN(), einladungen: [] });

  const T0 = '2026-10-01T08:00:00.000Z';
  const projekt = (id: string, title: string, spaceId: string, freigabe?: string[]) =>
    ({ id, title, category: 'joint', owner: 'both', color: '#58D9CD', tags: [], archived: false, createdAt: T0, updatedAt: T0, spaceId, ...(freigabe ? { freigabe } : {}) });
  const a = (id: string, title: string, spaceId: string, projectId: string, x: Record<string, unknown> = {}) =>
    ({ id, projectId, title, description: title, status: 'todo', priority: 'high', assignee: 'inhaberin', tags: [], subTasks: [], dependencies: [], sortOrder: 0, createdAt: T0, updatedAt: T0, spaceId, dueDate: H, ...x });
  await db.saveJson('tasks', {
    projects: [
      projekt('p-frei', FREI.projekt, 'ug', ['team']),
      projekt('p-ug-zu', GEHEIM.ugZuProjekt, 'ug'),
      projekt('p-kdv', GEHEIM.kdvProjekt, 'kdv', ['team']),
      projekt('p-privat', 'Haus', 'privat'),
    ],
    listen: [], statusEigen: [], vorlagen: [],
    tasks: [
      a('t-frei', FREI.aufgabe, 'ug', 'p-frei', { assignee: 'team' }),
      a('t-frei-unter', `${FREI.aufgabe} unter`, 'ug', 'p-frei', { parentId: 't-frei' }),
      a('t-nur-ich', GEHEIM.nurIch, 'ug', 'p-frei', { sichtbarkeit: 'nur-ich', angelegtVon: 'inhaberin' }),
      a('t-ug-zu', GEHEIM.ugZuAufgabe, 'ug', 'p-ug-zu'),
      a('t-kdv', GEHEIM.kdvAufgabe, 'kdv', 'p-kdv'),
      a('t-privat', GEHEIM.privatAufgabe, 'privat', 'p-privat'),
    ],
  });

  await db.saveJson('ziele', {
    tag: [], woche: [], monat: [], quartal: [], fokus: { jahr: GEHEIM.fokus },
    jahr: [
      { id: 'z-ug', titel: FREI.ziel, fortschritt: 10, space: 'business', einheit: 'ug', jahr, zielwert: Number(GEHEIM.zielwert), aufwand: 20 },
      { id: 'z-kdv', titel: GEHEIM.kdvZiel, fortschritt: 10, space: 'business', einheit: 'kdv', jahr },
      { id: 'z-privat', titel: GEHEIM.privatZiel, fortschritt: 10, space: 'privat', jahr },
      { id: 'z-mandat', titel: GEHEIM.mandatZiel, fortschritt: 10, space: 'business', einheit: 'ug', jahr, mandatId: 'm-ug' },
    ],
  });
  await db.saveJson('meilensteine', { meilensteine: [
    { id: 'ms-ug', titel: FREI.meilenstein, space: 'business', bereich: 'business', einheit: 'ug', faellig: tagePlus(H, 6), fortschritt: 0, erledigt: false, rang: 1, zielId: 'z-ug', aufwand: 8 },
    { id: 'ms-kdv', titel: GEHEIM.kdvMeilenstein, space: 'business', bereich: 'business', einheit: 'kdv', faellig: tagePlus(H, 7), fortschritt: 0, erledigt: false, rang: 2 },
    { id: 'ms-privat', titel: GEHEIM.privatMeilenstein, space: 'privat', faellig: tagePlus(H, 4), fortschritt: 0, erledigt: false, rang: 3 },
  ] });
  await db.saveJson(`nordstern--${HAUS}`, { text: GEHEIM.nordstern, stand: 'x', geaendertAm: T0, von: 'inhaberin' });

  const { leererBestand } = await import('@/lib/crm/speicher');
  const mandat = (id: string, kunde: string, gesellschaft: string, kontaktIds: string[]) => ({
    id, kunde, kontaktIds, titel: `Mandat ${kunde}`, art: 'retainer', leistungId: 'l-probe', gesellschaft, status: 'aktiv',
    vertragUnterschrieben: true, start: '2026-09-20', verlaengerung: 'manuell', honorar: { betrag: Number(GEHEIM.honorar), basis: 'monat', netto: true }, ustSatz: 19,
    rechnungsrhythmus: 'monatlich', zahlungszielTage: 14, ziele: [{ id: 'z-probe', text: 'Mehr Termine' }], health: { beteiligung: null, umsetzung: null, wirkung: null, zahlung: null, stimmung: null },
    leistungen: [], offen: [], geaendert: T0,
  });
  await db.saveJson('crm', {
    ...leererBestand(),
    leistungen: [{ id: 'l-probe', name: 'Probe-Paket', typ: 'retainer', status: 'aktiv', lieferumfang: [], geaendert: T0, preis: { betrag: Number(GEHEIM.honorar) } }],
    mandate: [mandat('m-ug', FREI.kunde, 'ug', ['c-kunde']), mandat('m-kdv', GEHEIM.kdvKunde, 'kdv', ['c-geheim'])],
  });
  await db.saveJson('kontakte', { kontakte: [
    { id: 'c-kunde', vorname: 'Testa', nachname: 'Probe', email: 'testa@example.invalid', stufe: 'kontakt', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01' },
    { id: 'c-geheim', vorname: GEHEIM.geheimKontakt, nachname: 'Probe', email: 'geheim@example.invalid', stufe: 'kontakt', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01' },
  ] });

  const { melde } = await import('@/lib/meldungen/melden');
  await melde({ an: 'team', art: 'zuweisung', titel: FREI.meldung, link: '/os/aufgaben', von: 'inhaberin', bezug: { art: 'aufgabe', id: 't-frei' } });
  await melde({ an: 'team', art: 'zuweisung', titel: GEHEIM.meldungFremd, link: '/os/aufgaben', von: 'inhaberin', bezug: { art: 'aufgabe', id: 't-ug-zu' } });
  await melde({ an: 'team', art: 'angebot', titel: GEHEIM.meldungDeal, link: '/os/markttraktion', von: 'inhaberin' });
}, 120_000);
afterAll(() => { globalThis.fetch = echtesFetch; });

/** Abfragen je erlaubter lesender Route (Pflicht-Parameter, Sichten, Einzelzugriffe auf Fremdes). */
const ABFRAGEN: Record<string, string[]> = {
  'state/flaeche': ['?seite=team-business', '?seite=heute', '?seite=home'],
  'state/tasks': ['', '?papierkorb=1', '?space=business'],
  'state/ziele': ['', '?space=business', '?fuer=ich', '?horizont=jahr'],
  'state/meilensteine': ['', '?space=business'],
  'aufgaben/dateien': ['?projektId=p-frei', '?projektId=p-ug-zu', '?aufgabeId=t-ug-zu'],
  'fulfillment': ['', '?kurz=1', '?space=business'],
  'fulfillment/cockpit': [''],
  'fulfillment/fall': ['?m=m-ug', '?m=m-kdv'],
  'meldungen': ['', '?space=business'],
};

async function getRouten(): Promise<string[]> {
  const { OPERATIV_ROUTEN } = await import('@/lib/zugang/freigabe');
  const { ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
  return Object.entries(OPERATIV_ROUTEN).filter(([p, e]) => e.methoden.includes('GET') && ROUTEN_REGISTER[p]).map(([p]) => p).sort();
}

describe('(a) Messlatte: erlaubte lesende Routen mit der Sitzung des Team-Kontos', () => {
  it('keine Antwort trägt eine Marke aus Fremdem', async () => {
    const routen = await getRouten();
    expect(routen.length).toBeGreaterThanOrEqual(15);
    const lecks: string[] = [];
    const frei = new Set<string>();
    for (const p of routen) {
      for (const q of ABFRAGEN[p] ?? ['']) {
        const r = await rufe(p, 'GET', 'team', undefined, q);
        for (const [name, marke] of Object.entries(GEHEIM)) if (r.text.includes(marke)) lecks.push(`${p}${q} (${r.status}) → ${name}`);
        for (const [name, marke] of Object.entries(FREI)) if (r.text.includes(marke)) frei.add(name);
      }
    }
    expect(lecks).toEqual([]);
    // Gegenprobe: das Freigegebene kommt an (Projekt, Aufgabe, Ziel, Meilenstein, Kunde im Fulfillment, Glocke).
    expect(Object.keys(FREI).filter(n => !frei.has(n))).toEqual([]);
  }, 300_000);

  it('Gegenprobe der Saat: die Inhaberin sieht die Marken (die Filter greifen nur beim Team-Konto)', async () => {
    const gefunden = new Set<string>();
    for (const p of await getRouten()) {
      for (const q of ABFRAGEN[p] ?? ['']) {
        const r = await rufe(p, 'GET', 'inhaberin', undefined, q);
        for (const [name, marke] of Object.entries(GEHEIM)) if (r.text.includes(marke)) gefunden.add(name);
      }
    }
    // Nicht in den erlaubten Routen zu Hause: Nordstern, Kontakt-Name hinter der Gesellschaft, Meldungen an das Team-Konto, nur-ich (anlegerin = inhaberin sieht sie).
    const nichtHier = new Set(['nordstern', 'geheimKontakt', 'meldungFremd', 'meldungDeal', 'zielwert', 'fokus']);
    expect(Object.keys(GEHEIM).filter(n => !nichtHier.has(n) && !gefunden.has(n))).toEqual([]);
  }, 300_000);

  it('Einzelzugriffe auf Fremdes: Fall eines fremden Mandats 404, Dateien an fremden Aufgaben leer', async () => {
    expect((await rufe('fulfillment/fall', 'GET', 'team', undefined, '?m=m-kdv')).status).toBe(404);
    const d = await rufe('aufgaben/dateien', 'GET', 'team', undefined, '?aufgabeId=t-ug-zu');
    expect([200, 404]).toContain(d.status);
    if (d.status === 200) expect(JSON.stringify(d.json())).not.toContain('d-');
  });
});

describe('(b) Module und Seiten', () => {
  it('Route ohne Modul: 403 auch in der Route (zweite Schicht)', async () => {
    // „wenig“ hat nur Aufgaben — Fulfillment, Website, Check, Planung nicht.
    expect((await rufe('fulfillment', 'GET', 'wenig')).status).toBe(403);
    expect((await rufe('website/intern', 'GET', 'wenig')).status).toBe(403);
    expect((await rufe('check/intern', 'GET', 'wenig')).status).toBe(403);
    const z = await rufe('state/ziele', 'GET', 'wenig');
    expect(z.text).not.toContain(FREI.ziel);
    // „leer“ (operativ ohne Freigabe) sieht nicht einmal das freigegebene Projekt.
    const t = await rufe('state/tasks', 'GET', 'leer');
    expect(t.text).not.toContain(FREI.projekt);
    expect(t.text).not.toContain(FREI.aufgabe);
  });

  it('Whitelist rein: Modul fehlt → nein; „immer“ geht immer', async () => {
    const { operativApiErlaubt, operativSeiteErlaubt, operativZiel } = await import('@/lib/zugang/freigabe');
    expect(operativApiErlaubt('/api/state/tasks', 'GET', ['aufgaben'])).toBe(true);
    expect(operativApiErlaubt('/api/state/tasks', 'GET', [])).toBe(false);
    expect(operativApiErlaubt('/api/state/tasks', 'DELETE', ['aufgaben'])).toBe(false);
    expect(operativApiErlaubt('/api/state/ziele', 'PATCH', ['planung'])).toBe(false);
    expect(operativApiErlaubt('/api/fulfillment', 'GET', ['aufgaben'])).toBe(false);
    expect(operativApiErlaubt('/api/konto/ich', 'GET', [])).toBe(true);
    expect(operativApiErlaubt('/api/brevo/gewonnen', 'GET', ['fulfillment'])).toBe(true);
    expect(operativApiErlaubt('/api/brevo/gewonnen', 'GET', ['aufgaben'])).toBe(false);
    for (const p of ['/api/brevo/kpi', '/api/brevo/status', '/api/crm/bestand', '/api/state/kontakte', '/api/finanzplan', '/api/kalender', '/api/inbox', '/api/zoe/stapel', '/api/planung/nordstern', '/api/kapazitaet']) {
      expect(operativApiErlaubt(p, 'GET', TEAM_FREIGABE.module), p).toBe(false);
    }
    const q = (s = '') => new URLSearchParams(s);
    expect(operativSeiteErlaubt('/os/aufgaben', q(), ['aufgaben'])).toBe(true);
    expect(operativSeiteErlaubt('/os/aufgaben', q(), [])).toBe(false);
    expect(operativSeiteErlaubt('/os/planung/kapazitaet', q(), ['planung'])).toBe(false);
    expect(operativSeiteErlaubt('/os/planung/jahr', q(), ['planung'])).toBe(true);
    expect(operativSeiteErlaubt('/os/markttraktion', q('s=website'), ['websites'])).toBe(true);
    expect(operativSeiteErlaubt('/os/markttraktion', q('s=kontakte'), ['websites'])).toBe(false);
    for (const s of ['/os/finanzen', '/os/kalender', '/os/inbox', '/os/gesundheit', '/os/mandate', '/os/system', '/os/datenschutz']) expect(operativSeiteErlaubt(s, q(), TEAM_FREIGABE.module), s).toBe(false);
    expect(operativSeiteErlaubt('/os', q(), [])).toBe(true);
    expect(operativZiel(['aufgaben'])).toBe('/os/aufgaben?space=business');
    expect(operativZiel([])).toBe('/os?space=business');
  });
});

describe('(c) Schreiben auf Fremdes → 403/404, nichts gespeichert', () => {
  const tasks = () => db.loadJson<{ projects: { id: string; freigabe?: string[] }[]; tasks: { id: string; title: string; projectId: string }[] }>('tasks');
  const zeile = async (id: string) => (await tasks())!.tasks.find(t => t.id === id);

  it('Aufgaben: fremde ändern 404, neue in fremdes Projekt 403, umhängen 403, Projekt löschen 403', async () => {
    const vorher = JSON.stringify(await tasks());
    const p = (ops: unknown[], projekte: unknown[] = []) => rufe('state/tasks', 'PATCH', 'team', { ops, struktur: { projekte, listen: [], status: [], vorlagen: [] } });
    expect((await p([{ op: 'upsert', eintrag: { id: 't-ug-zu', title: 'geändert' } }])).status).toBe(404);
    expect((await p([{ op: 'upsert', eintrag: { id: 't-kdv', title: 'geändert' } }])).status).toBe(404);
    expect((await p([{ op: 'delete', id: 't-privat' }])).status).toBe(404);
    const neu = { id: 't-neu-fremd', projectId: 'p-ug-zu', title: 'Neu', status: 'todo', priority: 'low', assignee: 'team', tags: [], subTasks: [], dependencies: [], sortOrder: 0, spaceId: 'ug' };
    expect((await p([{ op: 'upsert', eintrag: neu }])).status).toBe(403);
    expect((await p([{ op: 'upsert', eintrag: { id: 't-frei', title: FREI.aufgabe, projectId: 'p-ug-zu' } }])).status).toBe(403);
    expect((await p([], [{ op: 'delete', id: 'p-frei' }])).status).toBe(403);
    expect((await p([], [{ op: 'upsert', eintrag: { id: 'p-neu', title: 'Neu', spaceId: 'ug', freigabe: ['team'] } }])).status).toBe(403);
    expect(JSON.stringify(await tasks())).toBe(vorher);
  });

  it('Gegenprobe: im freigegebenen Projekt schreibt das Team-Konto', async () => {
    const r = await rufe('state/tasks', 'PATCH', 'team', { ops: [{ op: 'upsert', eintrag: { id: 't-frei', title: `${FREI.aufgabe} (bearbeitet)` } }], struktur: { projekte: [], listen: [], status: [], vorlagen: [] } });
    expect(r.status).toBe(200);
    expect((await zeile('t-frei'))?.title).toBe(`${FREI.aufgabe} (bearbeitet)`);
    // Eine fremde „nur ich“-Aufgabe im freigegebenen Projekt bleibt unsichtbar und unveränderlich.
    expect((await rufe('state/tasks', 'PATCH', 'team', { ops: [{ op: 'upsert', eintrag: { id: 't-nur-ich', title: 'x' } }], struktur: { projekte: [], listen: [], status: [], vorlagen: [] } })).status).toBe(404);
  });

  it('Meilensteine: nur Fortschritt an freigegebenen; Titel 403, fremde 404, Ziele nie', async () => {
    const vorher = JSON.stringify(await db.loadJson('meilensteine'));
    const m = (ops: unknown[]) => rufe('state/meilensteine', 'PATCH', 'team', { ops });
    expect((await m([{ op: 'teil', id: 'ms-ug', felder: { titel: 'neu' } }])).status).toBe(403);
    expect((await m([{ op: 'teil', id: 'ms-kdv', felder: { fortschritt: 50 } }])).status).toBe(404);
    expect((await m([{ op: 'delete', id: 'ms-ug' }])).status).toBe(403);
    expect(JSON.stringify(await db.loadJson('meilensteine'))).toBe(vorher);
    const ziele = JSON.stringify(await db.loadJson('ziele'));
    expect((await rufe('state/ziele', 'PATCH', 'team', { horizont: 'jahr', ops: [{ op: 'teil', id: 'z-ug', felder: { fortschritt: 99 } }] })).status).toBe(403);
    expect(JSON.stringify(await db.loadJson('ziele'))).toBe(ziele);
    const ok = await m([{ op: 'teil', id: 'ms-ug', felder: { fortschritt: 40 } }]);
    expect(ok.status).toBe(200);
    expect(ok.text).not.toContain(GEHEIM.kdvMeilenstein);
  });

  it('Fulfillment: Fall eines fremden Mandats anlegen 403; Konto/Haushalt nie', async () => {
    const r = await rufe('fulfillment/fall', 'POST', 'team', { mandatId: 'm-kdv' });
    expect([403, 404]).toContain(r.status);
    expect((await rufe('konto/haushalt', 'PUT', 'team', { speicher: 'team', freigabe: { gesellschaften: ['ug', 'kdv'], module: TEAM_FREIGABE.module } })).status).toBe(403);
    const k = (await db.loadJson<{ konten: { speicher: string; freigabe?: { gesellschaften: string[] } }[] }>('konten'))!.konten.find(x => x.speicher === 'team');
    expect(k?.freigabe?.gesellschaften).toEqual(['ug']);
  });
});

describe('(d) zweiter Faktor Pflicht für operative Konten', () => {
  it('zweiFaktorOffen und Stand-Route', async () => {
    const { zweiFaktorOffen } = await import('@/lib/zugang/konten');
    expect(zweiFaktorOffen(undefined, { operativ: true, finanzRecht: 'business' })).toBe(true);
    expect(zweiFaktorOffen(undefined, { operativ: true, finanzRecht: 'business', zweiterFaktor: { geheimnis: 'x' } as never })).toBe(false);
    expect(zweiFaktorOffen(undefined, { finanzRecht: 'business' })).toBe(false);
    expect(zweiFaktorOffen(undefined, {})).toBe(false);
    const { GET } = await import('@/app/api/konto/stand/route');
    const st = async (sp: string) => (await GET(new Request(`http://test/api/konto/stand?speicher=${sp}`, { headers: { 'x-make-key': process.env.MAKE_OS_KEY! } }))).json();
    expect(await st('team')).toMatchObject({ zfOffen: true, zfAb: 0, operativ: true, module: TEAM_FREIGABE.module });
    const p = await st('partner');
    expect(p).toMatchObject({ zfOffen: false, operativ: false });
    expect(p.module).toBeUndefined();
  });
});

describe('(e) Freigaben ändert nur der Inhaber (Konto) bzw. Inhaber/volles Mitglied (Projekt)', () => {
  const kontoFreigabe = async () => (await db.loadJson<{ konten: { speicher: string; freigabe?: unknown }[] }>('konten'))!.konten.find(x => x.speicher === 'wenig')?.freigabe;
  it('Konto-Freigabe: zweite (volles Mitglied) und Partner 403, Inhaberin 200 + Protokoll nur Feldname', async () => {
    const neu = { gesellschaften: ['ug'], module: ['aufgaben', 'planung'] };
    for (const p of ['zweite', 'partner', 'team']) expect((await rufe('konto/haushalt', 'PUT', p, { speicher: 'wenig', haushalt: HAUS, finanzRecht: 'business', operativ: true, freigabe: neu })).status, p).toBe(403);
    expect(await kontoFreigabe()).toEqual({ gesellschaften: ['ug'], module: ['aufgaben'] });
    expect((await rufe('konto/haushalt', 'PUT', 'inhaberin', { speicher: 'wenig', haushalt: HAUS, finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug', 'xx'], module: ['aufgaben'] } })).status).toBe(400);
    const r = await rufe('konto/haushalt', 'PUT', 'inhaberin', { speicher: 'wenig', haushalt: HAUS, finanzRecht: 'business', operativ: true, freigabe: neu });
    expect(r.status).toBe(200);
    expect(await kontoFreigabe()).toEqual(neu);
    const { kontoAenderungen } = await import('@/lib/zugang/konten');
    const alt = { konten: KONTEN() as never, einladungen: [] };
    const nach = { konten: KONTEN().map(k => (k.speicher === 'wenig' ? { ...k, freigabe: neu } : k)) as never, einladungen: [] };
    const ae = JSON.stringify(kontoAenderungen(alt, nach));
    expect(ae).toContain('freigabe');
    expect(ae).not.toContain('planung');
    // Zurück auf den Ausgangsstand (die anderen Fälle rechnen damit).
    expect((await rufe('konto/haushalt', 'PUT', 'inhaberin', { speicher: 'wenig', haushalt: HAUS, finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['aufgaben'] } })).status).toBe(200);
  });

  it('Projekt-Freigabe: Team-Konto und Partner 403, volles Mitglied 200', async () => {
    const tasks = async () => (await db.loadJson<{ projects: { id: string; freigabe?: string[] }[] }>('tasks'))!.projects.find(p => p.id === 'p-frei')?.freigabe;
    const p = (person: string, freigabe: string[]) => rufe('state/tasks', 'PATCH', person, { ops: [], struktur: { projekte: [{ op: 'upsert', eintrag: { id: 'p-frei', title: FREI.projekt, spaceId: 'ug', freigabe } }], listen: [], status: [], vorlagen: [] } });
    expect((await p('team', ['team', 'wenig'])).status).toBe(403);
    expect((await p('partner', ['team', 'wenig'])).status).toBe(403);
    expect(await tasks()).toEqual(['team']);
    expect((await p('zweite', ['team', 'wenig'])).status).toBe(200);
    expect(await tasks()).toEqual(['team', 'wenig']);
    expect((await p('inhaberin', ['team'])).status).toBe(200);
    expect(await tasks()).toEqual(['team']);
  });
});

describe('(f) Whitelist: jede andere Route ist gesperrt — auch eine neue', () => {
  it('jeder Whitelist-Eintrag steht mit seinen Methoden im Routen-Register', async () => {
    const { OPERATIV_ROUTEN } = await import('@/lib/zugang/freigabe');
    const { ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
    const fehlt: string[] = [];
    for (const [p, e] of Object.entries(OPERATIV_ROUTEN)) {
      const r = ROUTEN_REGISTER[p];
      if (!r) { fehlt.push(p); continue; }
      for (const m of e.methoden) if (!(r.methoden as Record<string, unknown>)[m]) fehlt.push(`${m} ${p}`);
    }
    expect(fehlt).toEqual([]);
  });

  it('rein: alles im Register außerhalb der Whitelist ist für ein Team-Konto mit allen Modulen gesperrt', async () => {
    const { OPERATIV_ROUTEN, operativApiErlaubt } = await import('@/lib/zugang/freigabe');
    const { ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
    const offen: string[] = [];
    for (const [p, e] of Object.entries(ROUTEN_REGISTER)) {
      for (const m of Object.keys(e.methoden)) {
        const erlaubt = operativApiErlaubt(`/api/${p.replace(/\[[^\]]+\]/g, 'x')}`, m, TEAM_FREIGABE.module);
        const soll = !!OPERATIV_ROUTEN[p]?.methoden.includes(m);
        if (erlaubt !== soll) offen.push(`${m} ${p}`);
      }
    }
    expect(offen).toEqual([]);
    // Eine Route, die es (noch) nicht gibt, ist gesperrt.
    expect(operativApiErlaubt('/api/neu-gebaut/geheim', 'GET', TEAM_FREIGABE.module)).toBe(false);
    expect(operativApiErlaubt('/api/state/tasks/neu', 'GET', TEAM_FREIGABE.module)).toBe(false);
  });

  it('echte Middleware: operative Sitzung → 403 für Nicht-Erlaubtes, Seiten leiten um, Erlaubtes geht durch', async () => {
    const S = await import('@/lib/zugang/sitzung');
    const SP = await import('@/lib/zugang/stand-pruefung');
    const { middleware } = await import('@/middleware');
    const STAND = 'abcdef012345';
    const lauf = async (pfad: string, methode = 'GET', module: string[] = TEAM_FREIGABE.module, operativ = true) => {
      SP.standVergessen();
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, stand: STAND, ab: 0, widerrufen: [], zfOffen: false, zfAb: 0, nurBusiness: true, operativ, module }), { status: 200 })));
      try {
        const zettel = await S.sitzungAusstellen(process.env.SESSION_SECRET!, 'team', STAND, Date.now());
        return await middleware(new NextRequest(`http://localhost:3001${pfad}`, { method: methode, headers: { cookie: `${S.SITZUNG_COOKIE}=${zettel}`, ...(methode !== 'GET' ? { origin: 'http://localhost:3001', host: 'localhost:3001' } : {}) } } as never));
      } finally { vi.unstubAllGlobals(); }
    };
    const durch = (r: Response) => r.headers.get('x-middleware-next') === '1';
    for (const p of ['/api/crm/bestand', '/api/state/kontakte', '/api/finanzplan', '/api/kalender', '/api/inbox', '/api/zoe/stapel', '/api/brevo/kpi', '/api/neu-gebaut']) {
      const r = await lauf(p);
      expect(r.status, p).toBe(403);
      expect((await r.json()).nichtFreigegeben).toBe(true);
    }
    expect(durch(await lauf('/api/state/tasks'))).toBe(true);
    expect(durch(await lauf('/api/state/meilensteine', 'PATCH'))).toBe(true);
    expect((await lauf('/api/state/ziele', 'PATCH')).status).toBe(403);
    expect((await lauf('/api/fulfillment', 'GET', ['aufgaben'])).status).toBe(403);
    const seite = await lauf('/os/finanzen');
    expect(seite.status).toBe(307);
    expect(seite.headers.get('location')).toContain('/os/aufgaben');
    expect((await lauf('/zoe')).status).toBe(307);
    expect(durch(await lauf('/os/aufgaben'))).toBe(true);
    // Gegenprobe: ein nicht operatives Konto (Partner) läuft durch die Whitelist nicht.
    expect(durch(await lauf('/api/crm/bestand', 'GET', [], false))).toBe(true);
  });
});

describe('(g) Inhaber, Partner, volles Mitglied: bit-gleich', () => {
  it('freigabeFuer ist null — sie bekommen keine Team-Filter', async () => {
    const { freigabeFuer } = await import('@/lib/zugang/freigabe-server');
    for (const p of ['inhaberin', 'zweite', 'partner']) expect(await freigabeFuer(p), p).toBeNull();
    expect(await freigabeFuer('team')).toMatchObject(TEAM_FREIGABE);
    expect(await freigabeFuer('leer')).toMatchObject({ gesellschaften: [], module: [] });
  });

  it('ihre Antworten hängen nicht davon ab, ob ein anderes Konto operativ ist', async () => {
    const routen = await getRouten();
    const bild = async () => {
      const aus: Record<string, string> = {};
      for (const person of ['inhaberin', 'zweite', 'partner']) for (const p of routen) for (const q of ABFRAGEN[p] ?? ['']) {
        aus[`${person} ${p}${q}`] = (await rufe(p, 'GET', person, undefined, q)).text;
      }
      return aus;
    };
    const a1 = await bild();
    const a2 = await bild();
    const stabil = Object.keys(a1).filter(k => a1[k] === a2[k]);
    expect(stabil.length).toBeGreaterThan(Object.keys(a1).length / 2);
    // Team-Konten werden zu gewöhnlichen Konten „nur Business“ (ohne operativ, ohne Freigabe).
    await db.saveJson('konten', { konten: KONTEN().map(k => { const { operativ: _o, freigabe: _f, ...rest } = k as Record<string, unknown>; return rest; }), einladungen: [] });
    try {
      const b = await bild();
      // Team-Liste trägt das Merkmal „operativ“ je Person — das IST der Unterschied, keine Sicht der anderen.
      const anders = stabil.filter(k => a1[k] !== b[k] && !k.endsWith(' team'));
      expect(anders).toEqual([]);
    } finally {
      await db.saveJson('konten', { konten: KONTEN(), einladungen: [] });
    }
  }, 300_000);
});
