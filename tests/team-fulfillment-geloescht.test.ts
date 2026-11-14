// ─── Wächter „Team bekommt keinen Fall eines gelöschten Mandats“ (14.11., Prüfung vor dem Upload) ──────────────────────────────────
// GET /api/fulfillment ließ Fälle durch, deren Mandat im CRM fehlt (`!m || sichtbar(…)`) — für ein Team-Konto mit Freigabe nur `ug` kamen so
// Fälle einer fremden Gesellschaft (kdv) als „Mandat (gelöscht)“ samt Ablauf-Stand an. Jetzt: ohne Mandat ist die Gesellschaft unbekannt → für
// Team-Konten nicht sichtbar; Inhaberin unverändert (sieht den Fall weiter als „Mandat (gelöscht)“). Eigener Datenordner, erfundene Werte, kein Netz.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';

const wurzel = await fs.mkdtemp(path.join(os.tmpdir(), 'make-os-team-ff-geloescht-'));
Object.assign(process.env, {
  MAKE_VAULT_DIR: path.join(wurzel, 'vault'), MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_EMBEDDINGS: 'aus',
  MAKE_OS_DATEN_DIR: path.join(wurzel, 'daten'), MAKE_OS_OHNE_APPLE: '1', MAKE_OS_KEY: 'pruef-schluessel-team-ff-geloescht-nur-test',
});
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
const echtesFetch = globalThis.fetch;
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  await fs.rm(wurzel, { recursive: true, force: true, maxRetries: 3 });
});

const HAUS = 'haus-ffg';
const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher: sp, email: `${sp}@example.invalid`, name: `${sp[0].toUpperCase()}${sp.slice(1)} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
type Handler = (r: Request, ctx?: { params: Promise<Record<string, string>> }) => Promise<Response>;
async function rufe(pfad: string, methode: string, person: string, body?: unknown, query = '') {
  const m = (await import(`@/app/api/${pfad}/route`)) as Record<string, Handler>;
  const r = await m[methode](new Request(`http://test/api/${pfad}${query}`, { method: methode, headers: { 'content-type': 'application/json', 'x-make-user': person }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({}) });
  const text = await r.text();
  return { status: r.status, text, json: () => JSON.parse(text) };
}

const T0 = '2026-10-01T08:00:00.000Z';
const mandat = (id: string, kunde: string, gesellschaft: string) => ({
  id, kunde, kontaktIds: [], titel: `Mandat ${kunde}`, art: 'retainer', leistungId: 'l-probe', gesellschaft, status: 'aktiv',
  vertragUnterschrieben: true, start: '2026-09-20', verlaengerung: 'manuell', honorar: { betrag: 1000, basis: 'monat', netto: true }, ustSatz: 19,
  rechnungsrhythmus: 'monatlich', zahlungszielTage: 14, ziele: [], health: { beteiligung: null, umsetzung: null, wirkung: null, zahlung: null, stimmung: null },
  leistungen: [], offen: [], geaendert: T0,
});
let crmMit: Record<string, unknown>;

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  delete process.env.ANTHROPIC_API_KEY;
  const db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [
    konto('k1', 'inhaberin', 'inhaber'),
    konto('k4', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['fulfillment'] } }),
  ], einladungen: [] });
  const { leererBestand } = await import('@/lib/crm/speicher');
  crmMit = {
    ...leererBestand(),
    leistungen: [{ id: 'l-probe', name: 'Probe-Paket', typ: 'retainer', status: 'aktiv', lieferumfang: [], geaendert: T0, preis: { betrag: 1000 } }],
    mandate: [mandat('m-ug', 'FFG-UG-KUNDE', 'ug'), mandat('m-kdv', 'FFG-KDV-KUNDE', 'kdv')],
  };
  await db.saveJson('crm', crmMit);
  expect((await rufe('fulfillment', 'PATCH', 'inhaberin', { ops: [{ op: 'aus-muster' }] })).status).toBe(200);
  const paket = ((await rufe('fulfillment', 'GET', 'inhaberin')).json() as { prozesse: { id: string; art: string }[] }).prozesse.find(p => p.art === 'paket')!;
  for (const m of ['m-ug', 'm-kdv']) {
    expect((await rufe('fulfillment/fall', 'POST', 'inhaberin', { aktion: 'starten', mandatId: m, vorlageId: paket.id, anfrageId: `ffg-fall-${m}-0001` })).status).toBe(200);
  }
  // Das kdv-Mandat wird aus dem CRM entfernt — der Fall bleibt im Fulfillment-Bestand liegen.
  await db.saveJson('crm', { ...crmMit, mandate: [mandat('m-ug', 'FFG-UG-KUNDE', 'ug')] });
}, 120_000);

const faelleVon = async (person: string, query = '') => {
  const r = await rufe('fulfillment', 'GET', person, undefined, query);
  expect(r.status).toBe(200);
  return Object.keys((r.json() as { faelle: Record<string, unknown> }).faelle).sort();
};

describe('Fulfillment: Fall eines gelöschten Mandats', () => {
  it('Team-Konto (nur ug) bekommt ihn nicht — weder voll noch kurz', async () => {
    expect(await faelleVon('team')).toEqual(['m-ug']);
    expect(await faelleVon('team', '?nur=kurz')).toEqual(['m-ug']);
  });
  it('Inhaberin unverändert: sieht ihn weiter als „Mandat (gelöscht)“', async () => {
    expect(await faelleVon('inhaberin')).toEqual(['m-kdv', 'm-ug']);
    const r = (await rufe('fulfillment', 'GET', 'inhaberin')).json() as { faelle: Record<string, { kunde: string }> };
    expect(r.faelle['m-kdv'].kunde).toBe('Mandat (gelöscht)');
  });
});
