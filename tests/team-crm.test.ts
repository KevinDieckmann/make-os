// ─── Wächter „Team-Konto mit Modul ‚Kontakte & Deals‘ bekommt nur Freigegebenes“ (13.11. spät) ─────────────────────────────────────
// Kevin: „Dabei dürfen sie nur auf die Sachen zugreifen, die ihnen freigegeben sind. Das ist ganz wichtig.“
// Regeln: lib/crm/team-sicht.ts (EINE reine Filterstelle), Route app/api/team/crm (Whitelist der Aktionen), Middleware-Whitelist
// lib/zugang/freigabe.ts (`team/crm` = Modul „crm“). Geprüft:
//   (a) Team mit Gesellschaft A bekommt nichts aus B oder Privat; keine fremden privaten Notizen, keine Art.-18-Personen, keine IBAN,
//       keine Einwilligungs-Belege, keine Beträge
//   (b) Schreiben auf Unsichtbares / fremde Felder / unbekannte Aktionen → 403, nichts gespeichert; ohne Freigabe → 403
//   (c) Inhaber und volles Mitglied: unverändert (ihre Wege liefern alles wie bisher; die Team-Route ist nicht für sie)
//   (d) neue Kontakte gehören dem Team-Konto; ETag je Person/Sicht; Register- und Whitelist-Eintrag
// Eigener Datenordner, erfundene Werte, kein Netz.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';

const wurzel = await fs.mkdtemp(path.join(os.tmpdir(), 'make-os-team-crm-'));
const daten = path.join(wurzel, 'daten');
process.env.MAKE_VAULT_DIR = path.join(wurzel, 'vault');
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_OS_EMBEDDINGS = 'aus';
process.env.MAKE_OS_DATEN_DIR = daten;
process.env.MAKE_OS_OHNE_APPLE = '1';
process.env.MAKE_OS_KEY = 'pruef-schluessel-team-crm-nur-test';
process.env.SESSION_SECRET = 'pruef-sitzungsgeheimnis-team-crm-nur-test-000000';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

const HAUS = 'haus-tc';
// Zur Laufzeit zusammengesetzt (Prüfsummen-gültige Beispiel-IBAN), damit repo-sauber sie nicht als echte Kontonummer meldet.
const IBAN = ['DE89', '3704', '0044', '0532', '0130', '00'].join('');
/** Was das Team-Konto mit Freigabe `ug` nie sieht. */
const GEHEIM = {
  dealKdv: 'TC-DEAL-KDV', kontaktKdv: 'TC-KONTAKT-KDV', firmaKdv: 'TC-FIRMA-KDV', fuKdv: 'TC-FU-KDV', mandatKdv: 'TC-MANDAT-KDV',
  privatKontakt: 'TC-PRIVAT-KONTAKT', art18: 'TC-ART18-PERSON', privatNotiz: 'TC-PRIVATE-NOTIZ-FREMD', aktFremd: 'TC-AKT-FREMD-ALLGEMEIN',
  fuFremd: 'TC-FU-FREMD-KONTAKT', wortlaut: 'TC-EINWILLIGUNG-WORTLAUT', iban: IBAN, wert: '987653', honorar: '987654', aktSystem: 'TC-AKT-SYSTEM',
};
/** Was es sieht (Gegenprobe — der Filter ist kein Komplett-Verbot). */
const FREI = {
  dealUg: 'TC-DEAL-UG', kontaktUg: 'TC-KONTAKT-UG', kontaktMandat: 'TC-KONTAKT-MANDAT', firmaUg: 'TC-FIRMA-UG', fuUg: 'TC-FU-UG', mandatUg: 'TC-MANDAT-UG', aktDeal: 'TC-AKT-DEAL-UG',
};

type Handler = (r: Request) => Promise<Response>;
const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher: sp, email: `${sp}@example.invalid`, name: `${sp[0].toUpperCase()}${sp.slice(1)} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const KONTEN = () => [
  konto('k1', 'inhaberin', 'inhaber'),
  konto('k2', 'zweite', 'mitglied'),
  konto('k3', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['crm'] } }),
  konto('k4', 'teamb', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['kdv'], module: ['crm'] } }),
  konto('k5', 'ohne', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['aufgaben'] } }),
  konto('k6', 'leer', 'mitglied', { finanzRecht: 'business', operativ: true }),
];

async function rufe(pfad: string, methode: string, person: string, body?: unknown, kopf: Record<string, string> = {}) {
  const m = (await import(`@/app/api/${pfad}/route`)) as Record<string, Handler>;
  const r = await m[methode](new Request(`http://test/api/${pfad}`, { method: methode, headers: { 'content-type': 'application/json', 'x-make-user': person, ...kopf }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }));
  const text = await r.text();
  return { status: r.status, text, etag: r.headers.get('etag'), json: () => JSON.parse(text) };
}
const team = (body: unknown, person = 'team') => rufe('team/crm', 'POST', person, body);

const echtesFetch = globalThis.fetch;
let db: typeof import('@/lib/store/local-db');
const T0 = '2026-10-01T08:00:00.000Z';

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  delete process.env.ANTHROPIC_API_KEY;
  await fs.mkdir(daten, { recursive: true });
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: KONTEN(), einladungen: [] });
  const { leererBestand } = await import('@/lib/crm/speicher');
  const deal = (id: string, titel: string, gesellschaft: string, kontaktIds: string[], firmaId: string) => ({
    id, titel, kontaktIds, firmaId, art: 'projekt', wert: { betrag: Number(GEHEIM.wert), basis: 'einmal' }, stufe: 'bedarf', historie: [{ stufe: 'bedarf', am: T0, von: 'inhaberin' }],
    qualifizierung: { schmerz: 'ja', entscheider: 'ja', budget: 'offen', zeitpunkt: 'offen', wirkung: 'offen', alternative: 'offen' }, gesellschaft, besitzer: 'inhaberin', angelegt: T0, geaendert: T0,
    naechsterSchritt: { text: 'Termin', datum: '2026-12-01' },
  });
  const mandat = (id: string, kunde: string, gesellschaft: string, kontaktIds: string[], firmaId: string) => ({
    id, kunde, firmaId, kontaktIds, titel: kunde, art: 'retainer', gesellschaft, status: 'aktiv', vertragUnterschrieben: true, start: '2026-09-20', verlaengerung: 'manuell',
    honorar: { betrag: Number(GEHEIM.honorar), basis: 'monat', netto: true }, ustSatz: 19, rechnungsrhythmus: 'monatlich', zahlungszielTage: 14, ziele: [],
    health: { beteiligung: null, umsetzung: null, wirkung: null, zahlung: null, stimmung: null }, leistungen: [], offen: [], geaendert: T0,
  });
  const firma = (id: string, name: string) => ({ id, name, rolle: 'interessent', angelegt: T0, geaendert: T0, zahlung: { art: 'ueberweisung', iban: IBAN } });
  const fu = (id: string, text: string, bezug: { art: string; id: string }, zustaendig: string, kontaktId?: string) =>
    ({ id, bezug, ...(kontaktId ? { kontaktId } : {}), art: 'anruf', text, faellig: '2026-12-01', zustaendig, status: 'offen', quelle: 'hand', angelegt: T0 });
  await db.saveJson('crm', {
    ...leererBestand(),
    firmen: [firma('f-ug', FREI.firmaUg), firma('f-kdv', GEHEIM.firmaKdv)],
    chancen: [deal('ch-ug', FREI.dealUg, 'ug', ['c-kunde-ug', 'c-art18'], 'f-ug'), deal('ch-kdv', GEHEIM.dealKdv, 'kdv', ['c-kunde-kdv'], 'f-kdv')],
    mandate: [mandat('m-ug', FREI.mandatUg, 'ug', ['c-mandat'], 'f-ug'), mandat('m-kdv', GEHEIM.mandatKdv, 'kdv', ['c-kunde-kdv'], 'f-kdv')],
    followups: [
      fu('fu-ug', FREI.fuUg, { art: 'chance', id: 'ch-ug' }, 'inhaberin', 'c-kunde-ug'),
      fu('fu-kdv', GEHEIM.fuKdv, { art: 'chance', id: 'ch-kdv' }, 'inhaberin', 'c-kunde-kdv'),
      fu('fu-fremd', GEHEIM.fuFremd, { art: 'kontakt', id: 'c-kunde-ug' }, 'inhaberin', 'c-kunde-ug'),
    ],
  });
  const k = (id: string, vorname: string, x: Record<string, unknown> = {}) =>
    ({ id, vorname, nachname: 'Probe', email: `${id}@example.invalid`, stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01', ...x });
  await db.saveJson('kontakte', { kontakte: [
    k('c-kunde-ug', FREI.kontaktUg, {
      besitzer: 'inhaberin', firmaId: 'f-ug', privatNotiz: GEHEIM.privatNotiz, privatNotizVon: 'inhaberin',
      einwilligungen: [{ kanal: 'mail', grundlage: 'einwilligung', am: '2026-09-01', quelle: 'formular', wortlaut: GEHEIM.wortlaut, wortlautVersion: '1', belegRef: 'beleg-1' }],
      aktivitaeten: [
        { am: T0, art: 'notiz', text: FREI.aktDeal, von: 'inhaberin', bezug: 'ch-ug' },
        { am: T0, art: 'notiz', text: GEHEIM.aktFremd, von: 'inhaberin' },
        { am: T0, art: 'system', text: GEHEIM.aktSystem, von: 'system', bezug: 'ch-ug' },
      ],
    }),
    k('c-mandat', FREI.kontaktMandat, { firmaId: 'f-ug' }),
    k('c-kunde-kdv', GEHEIM.kontaktKdv, { firmaId: 'f-kdv' }),
    k('c-privat', GEHEIM.privatKontakt, { besitzer: 'inhaberin' }),
    k('c-art18', GEHEIM.art18, { eingeschraenkt: { seit: '2026-09-01', grund: 'Antrag', von: 'inhaberin' } }),
  ] });
}, 120_000);
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  await fs.rm(wurzel, { recursive: true, force: true, maxRetries: 3 });
});

const lecks = (text: string, geheim: Record<string, string>) => Object.entries(geheim).filter(([, m]) => text.includes(m)).map(([n]) => n);
const kartei = async () => (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!.kontakte;
const crm = async () => (await db.loadJson<{ chancen: Record<string, unknown>[]; followups: Record<string, unknown>[] }>('crm'))!;

describe('(a) Sicht: Team A bekommt nichts aus B oder Privat', () => {
  it('Team mit ug: Freigegebenes ja, Fremdes nie (auch keine private Notiz, Art. 18, IBAN, Einwilligung, Beträge, Systemvermerke)', async () => {
    const r = await rufe('team/crm', 'GET', 'team');
    expect(r.status).toBe(200);
    expect(lecks(r.text, GEHEIM)).toEqual([]);
    expect(Object.entries(FREI).filter(([, m]) => !r.text.includes(m)).map(([n]) => n)).toEqual([]);
    const j = r.json();
    expect(j.gesellschaften).toEqual(['ug']);
    expect(j.kontakte.every((x: Record<string, unknown>) => !('einwilligungen' in x) && !('zahlung' in x))).toBe(true);
    expect(j.firmen.every((x: Record<string, unknown>) => !('zahlung' in x))).toBe(true);
    expect(j.deals.every((x: Record<string, unknown>) => !('wert' in x) && !('historie' in x) && !('qualifizierung' in x))).toBe(true);
  });

  it('Team mit kdv sieht das Gegenstück — und nichts aus ug', async () => {
    const r = await rufe('team/crm', 'GET', 'teamb');
    expect(r.status).toBe(200);
    expect(r.text).toContain(GEHEIM.dealKdv);
    expect(r.text).toContain(GEHEIM.kontaktKdv);
    expect(lecks(r.text, FREI)).toEqual([]);
    expect(r.text).not.toContain(GEHEIM.privatKontakt);
    expect(r.text).not.toContain(IBAN);
  });

  it('rein: Privat-Einheiten, „privat“ und „offen“ zählen nie als Freigabe', async () => {
    const { teamGesellschaften } = await import('@/lib/crm/team-sicht');
    expect(teamGesellschaften({ gesellschaften: ['kdc', 'privat', 'offen', 'ug'] as never })).toEqual(['ug']);
    expect(teamGesellschaften(null)).toEqual([]);
  });
});

describe('(b) Schreiben', () => {
  it('ohne Modul „crm“ bzw. ohne Freigabe → 403 (lesen und schreiben)', async () => {
    for (const p of ['ohne', 'leer']) {
      expect((await rufe('team/crm', 'GET', p)).status).toBe(403);
      expect((await team({ aktion: 'kontakt-neu', vorname: 'X', nachname: 'Y' }, p)).status).toBe(403);
    }
  });

  it('auf Unsichtbares, fremde Felder und unbekannte Aktionen → 403, nichts gespeichert', async () => {
    const vorher = JSON.stringify(await kartei()) + JSON.stringify(await crm());
    const faelle: [string, unknown][] = [
      ['Kontakt aus kdv', { aktion: 'kontakt-teil', id: 'c-kunde-kdv', felder: { position: 'X' } }],
      ['Art.-18-Person', { aktion: 'kontakt-teil', id: 'c-art18', felder: { position: 'X' } }],
      ['Privat-Kontakt', { aktion: 'kontakt-teil', id: 'c-privat', felder: { position: 'X' } }],
      ['Einwilligung', { aktion: 'kontakt-teil', id: 'c-kunde-ug', felder: { einwilligungen: [] } }],
      ['Zahlung', { aktion: 'kontakt-teil', id: 'c-kunde-ug', felder: { zahlung: { iban: IBAN } } }],
      ['Werbesperre aufheben', { aktion: 'kontakt-teil', id: 'c-kunde-ug', felder: { werbesperre: null } }],
      ['Deal aus kdv', { aktion: 'deal-teil', id: 'ch-kdv', felder: { stufe: 'diagnose' }, stand: 'x' }],
      ['Deal-Wert', { aktion: 'deal-teil', id: 'ch-ug', felder: { wert: { betrag: 1, basis: 'einmal' } }, stand: 'x' }],
      ['Deal-Gesellschaft', { aktion: 'deal-teil', id: 'ch-ug', felder: { gesellschaft: 'kdv' }, stand: 'x' }],
      ['Deal neu in kdv', { aktion: 'deal-neu', gesellschaft: 'kdv', kontaktIds: ['c-kunde-ug'], schritt: { text: 'a', datum: '2026-12-01' } }],
      ['Deal neu privat', { aktion: 'deal-neu', gesellschaft: 'privat', kontaktIds: ['c-kunde-ug'], schritt: { text: 'a', datum: '2026-12-01' } }],
      ['Deal neu mit fremder Person', { aktion: 'deal-neu', gesellschaft: 'ug', kontaktIds: ['c-kunde-kdv'], schritt: { text: 'a', datum: '2026-12-01' } }],
      ['Deal neu mit fremder Firma', { aktion: 'deal-neu', gesellschaft: 'ug', kontaktIds: ['c-kunde-ug'], firmaId: 'f-kdv', schritt: { text: 'a', datum: '2026-12-01' } }],
      ['Aktivität an fremder Person', { aktion: 'aktivitaet', id: 'c-kunde-kdv', art: 'notiz', text: 'x' }],
      ['Aktivität mit fremdem Deal', { aktion: 'aktivitaet', id: 'c-kunde-ug', art: 'notiz', text: 'x', bezug: 'ch-kdv' }],
      ['Follow-up fremd erledigen', { aktion: 'followup', was: 'erledigen', id: 'fu-kdv' }],
      ['Follow-up fremd (Kontakt-Bezug) erledigen', { aktion: 'followup', was: 'erledigen', id: 'fu-fremd' }],
      ['Follow-up an fremdem Deal', { aktion: 'followup', was: 'anlegen', bezug: { art: 'chance', id: 'ch-kdv' }, art: 'anruf', text: 'x', faellig: '2026-12-01' }],
      ['Follow-up an Event', { aktion: 'followup', was: 'anlegen', bezug: { art: 'event', id: 'e-1' }, art: 'anruf', text: 'x', faellig: '2026-12-01' }],
      ['Kontakt neu an fremder Firma', { aktion: 'kontakt-neu', vorname: 'Neu', nachname: 'Fremd', firmaId: 'f-kdv' }],
      ['Kontakt neu an fremder Firma (Name)', { aktion: 'kontakt-neu', vorname: 'Neu', nachname: 'Fremd', firma: GEHEIM.firmaKdv }],
      ['Löschen', { aktion: 'loeschen', liste: 'kontakte', id: 'c-kunde-ug' }],
      ['Export', { aktion: 'export' }],
      ['Zusammenführen', { aktion: 'dubletten', a: 'c-kunde-ug', b: 'c-mandat' }],
    ];
    const falsch: string[] = [];
    for (const [n, b] of faelle) { const r = await team(b); if (r.status !== 403) falsch.push(`${n}: ${r.status} ${r.text.slice(0, 120)}`); }
    expect(falsch).toEqual([]);
    expect(JSON.stringify(await kartei()) + JSON.stringify(await crm())).toBe(vorher);
  });

  it('Freigegebenes ändern geht (mit Stand): Kontakt, Deal, Notiz, Follow-up', async () => {
    const s = (await rufe('team/crm', 'GET', 'team')).json();
    const kontakt = s.kontakte.find((x: { id: string }) => x.id === 'c-kunde-ug');
    const r1 = await team({ aktion: 'kontakt-teil', id: 'c-kunde-ug', felder: { position: 'Leitung' }, stand: kontakt.stand });
    expect(r1.status, r1.text).toBe(200);
    expect(r1.text).not.toContain(GEHEIM.privatNotiz);
    expect((await kartei()).find(x => x.id === 'c-kunde-ug')?.position).toBe('Leitung');
    // Fremde private Notiz bleibt unberührt.
    expect((await kartei()).find(x => x.id === 'c-kunde-ug')?.privatNotiz).toBe(GEHEIM.privatNotiz);

    const d = s.deals.find((x: { id: string }) => x.id === 'ch-ug');
    // Nächster Schritt muss in der Zukunft liegen (Deal-Regel) — Datum relativ zu heute, nie fest (das feste 02.12.2026 ist am 03.12. abgelaufen).
    const kuenftig = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
    const r2 = await team({ aktion: 'deal-teil', id: 'ch-ug', felder: { naechsterSchritt: { text: 'Angebot vorbereiten', datum: kuenftig } }, stand: d.stand });
    expect(r2.status, r2.text).toBe(200);
    expect((await crm()).chancen.find(x => x.id === 'ch-ug')?.naechsterSchritt).toEqual({ text: 'Angebot vorbereiten', datum: kuenftig });
    // Veralteter Stand → 409, nie still überschrieben.
    expect((await team({ aktion: 'deal-teil', id: 'ch-ug', felder: { notiz: 'x' }, stand: d.stand })).status).toBe(409);

    const r3 = await team({ aktion: 'aktivitaet', id: 'c-kunde-ug', art: 'notiz', text: 'TC-EIGENE-NOTIZ' });
    expect(r3.status, r3.text).toBe(200);
    expect(r3.text).not.toContain(GEHEIM.aktFremd);
    const r4 = await team({ aktion: 'followup', was: 'erledigen', id: 'fu-ug' });
    expect(r4.status, r4.text).toBe(200);
    const nach = await rufe('team/crm', 'GET', 'team');
    expect(nach.text).toContain('TC-EIGENE-NOTIZ');
    expect(lecks(nach.text, GEHEIM)).toEqual([]);
  });

  it('neuer Kontakt gehört dem Team-Konto und ist sofort sichtbar; neuer Deal nur in ug', async () => {
    const r = await team({ aktion: 'kontakt-neu', vorname: 'Neue', nachname: 'Person', email: 'neue.person@example.invalid' });
    expect(r.status, r.text).toBe(200);
    const id = r.json().id as string;
    expect((await kartei()).find(x => x.id === id)?.besitzer).toBe('team');
    const s = (await rufe('team/crm', 'GET', 'team')).json();
    expect(s.kontakte.find((x: { id: string }) => x.id === id)?.eigen).toBe(true);
    // teamb sieht ihn nicht.
    expect((await rufe('team/crm', 'GET', 'teamb')).text).not.toContain('neue.person@example.invalid');
    const d = await team({ aktion: 'deal-neu', gesellschaft: 'ug', kontaktIds: [id], titel: 'TC-NEUER-DEAL', schritt: { text: 'Erstgespräch', datum: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10) } });
    expect(d.status, d.text).toBe(200);
    const neu = (await crm()).chancen.find(x => x.id === d.json().id);
    expect(neu?.gesellschaft).toBe('ug');
    expect((await rufe('team/crm', 'GET', 'team')).text).toContain('TC-NEUER-DEAL');
    expect((await rufe('team/crm', 'GET', 'teamb')).text).not.toContain('TC-NEUER-DEAL');
  });
});

describe('(c) Inhaber und volles Mitglied: unverändert', () => {
  it('die Team-Route ist nicht für sie (403); ihre Wege liefern alles wie bisher', async () => {
    for (const p of ['inhaberin', 'zweite']) {
      expect((await rufe('team/crm', 'GET', p)).status).toBe(403);
      const b = await rufe('crm/bestand', 'GET', p);
      expect(b.status).toBe(200);
      expect(b.text).toContain(GEHEIM.dealKdv);
      expect(b.text).toContain(FREI.dealUg);
      const k = await rufe('state/kontakte', 'GET', p);
      expect(k.status).toBe(200);
      expect(k.text).toContain(GEHEIM.kontaktKdv);
    }
    // Die eigene private Notiz sieht die Inhaberin weiter.
    expect((await rufe('state/kontakte', 'GET', 'inhaberin')).text).toContain(GEHEIM.privatNotiz);
  });
});

describe('(d) ETag, Register, Whitelist', () => {
  it('ETag je Person und Sicht; unverändert → 304', async () => {
    const a = await rufe('team/crm', 'GET', 'team');
    expect(a.etag).toBeTruthy();
    expect((await rufe('team/crm', 'GET', 'team', undefined, { 'if-none-match': a.etag! })).status).toBe(304);
    const b = await rufe('team/crm', 'GET', 'teamb');
    expect(b.etag).not.toBe(a.etag);
    expect((await rufe('team/crm', 'GET', 'teamb', undefined, { 'if-none-match': a.etag! })).status).toBe(200);
  });

  it('Register-Eintrag, Whitelist nur mit Modul „crm“, die übrigen CRM-Wege bleiben gesperrt', async () => {
    const { ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
    const { OPERATIV_ROUTEN, operativApiErlaubt, operativSeiteErlaubt, FREIGABE_MODULE, TEAM_EINLADUNG_VORGABE } = await import('@/lib/zugang/freigabe');
    expect(Object.keys(ROUTEN_REGISTER['team/crm'].methoden).sort()).toEqual(['GET', 'POST']);
    expect(OPERATIV_ROUTEN['team/crm'].zweck).toBe('crm');
    expect(FREIGABE_MODULE).toContain('crm');
    expect(TEAM_EINLADUNG_VORGABE.module).not.toContain('crm');
    expect(operativApiErlaubt('/api/team/crm', 'GET', ['crm'])).toBe(true);
    expect(operativApiErlaubt('/api/team/crm', 'POST', ['crm'])).toBe(true);
    expect(operativApiErlaubt('/api/team/crm', 'GET', ['aufgaben'])).toBe(false);
    for (const p of ['/api/crm/bestand', '/api/state/kontakte', '/api/crm/export', '/api/crm/import', '/api/crm/datenschutz', '/api/crm/dubletten', '/api/crm/kennungen-umzug', '/api/crm/aktivitaet', '/api/crm/followup']) {
      expect(operativApiErlaubt(p, 'GET', ['crm']), p).toBe(false);
      expect(operativApiErlaubt(p, 'POST', ['crm']), p).toBe(false);
    }
    const q = () => new URLSearchParams();
    expect(operativSeiteErlaubt('/os/team/kontakte', q(), ['crm'])).toBe(true);
    expect(operativSeiteErlaubt('/os/team/kontakte', q(), ['aufgaben'])).toBe(false);
    expect(operativSeiteErlaubt('/os/markttraktion', q(), ['crm'])).toBe(false);
  });

  it('Leiste und Suche: nur mit Freigabe bzw. nur für Team-Konten', async () => {
    const { teamLeiste } = await import('@/lib/make-one/spaces');
    expect(teamLeiste(['crm']).some(e => e.href === '/os/team/kontakte')).toBe(true);
    expect(teamLeiste(['aufgaben']).some(e => e.href === '/os/team/kontakte')).toBe(false);
    const { SEITEN_SUCHE, seitenFuer } = await import('@/lib/make-one/seiten');
    expect(seitenFuer(SEITEN_SUCHE, { nurBusiness: false }).some(s => s.href === '/os/team/kontakte')).toBe(false);
    expect(seitenFuer(SEITEN_SUCHE, { nurBusiness: true, team: true }).some(s => s.href === '/os/team/kontakte')).toBe(true);
  });
});
