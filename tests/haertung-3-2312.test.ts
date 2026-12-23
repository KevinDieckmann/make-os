// ─── Härtung 3 (23.12.): Mandat beenden (Absicht, Stand, Dienstweg), Buchungsanfragen (Zustand, Bereich, Adresse), Aufgaben-Bezug ────────────
// Befunde 2, 3, 4, 5, 8 (1, 6, 7 in tests/manni-kundengewinnung-bedienen.test.ts). Eigener Datenordner, erfundene Konten und Daten, kein Netz.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { rmSync } from 'node:fs';

const { ordner } = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const { default: path } = await import('node:path');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'make-os-haertung-3-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: ordner, MAKE_OS_KEY: 'pruef-schluessel-haertung-3-2312', MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-nur-fuer-den-haertung-3-test' });
  return { ordner };
});

// Die Buchungs-Route liefert hier erfundene Seiten/Anfragen (wie ein Klick der Person) — eine Business-Seite („Arbeit“), eine private („Familie“).
const buchungsDaten = {
  seiten: [{ id: 's-biz', titel: 'Erstgespräch', zielKalender: 'Arbeit', slug: 'erst-geheim' }, { id: 's-priv', titel: 'Privat', zielKalender: 'Familie' }],
  buchungen: [
    { id: 'bu-offen-0001', seiteId: 's-biz', start: '2099-01-10T10:00:00', ende: '2099-01-10T10:30:00', status: 'vorlaeufig' },
    { id: 'bu-best-0001', seiteId: 's-biz', start: '2099-01-11T09:00:00', ende: '2099-01-11T09:30:00', status: 'angefragt', emailBestaetigtAm: '2026-12-01T10:00:00Z' },
    { id: 'bu-priv-0001', seiteId: 's-priv', start: '2099-01-12T09:00:00', ende: '2099-01-12T09:30:00', status: 'angefragt' },
    { id: 'bu-fest-0001', seiteId: 's-biz', start: '2099-01-13T09:00:00', ende: '2099-01-13T09:30:00', status: 'bestaetigt' },
  ] as Record<string, unknown>[],
};
vi.mock('@/app/api/kalender/buchung/route', () => ({
  GET: async () => new Response(JSON.stringify({ ok: true, ...buchungsDaten }), { headers: { 'content-type': 'application/json' } }),
  POST: async () => new Response(JSON.stringify({ ok: false }), { status: 500 }),
}));

import type { CrmBestand, Mandat } from '@/lib/crm/typen';
import type { Task } from '@/types/tasks';
import type { Vorschlag } from '@/lib/manni/stapel';
import * as A from '@/lib/store/absichten';
import { AKTIONEN } from '@/lib/manni/aktionen';
import { BEREICH_JE_EINHEIT } from '@/lib/einheiten';
import { ADRESSE_UNBESTAETIGT_SATZ } from '@/lib/manni/aktionen/buchung';
import { buchungKarte, buchungFuerKarte, buchungStand, BUCHUNG_NICHT_DA, BUCHUNG_GEAENDERT, type AnfrageKurz } from '@/lib/manni/buchungsanfragen';

const J = '2026-09-01T10:00:00.000Z';
const KEY = 'pruef-schluessel-haertung-3-2312';
const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', haushalt = 'h3-haus') => ({ id, speicher: sp, email: `${sp}@example.invalid`, name: `${sp} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt });
const mandat = (id: string, gesellschaft: string, kontaktIds: string[] = []): Mandat => ({ id, kunde: 'Muster GmbH', kontaktIds, titel: 'Begleitung', art: 'retainer', gesellschaft, status: 'aktiv', vertragUnterschrieben: true, start: '2026-01-01', verlaengerung: 'manuell', honorar: { betrag: 1000, basis: 'monat', netto: true }, ustSatz: 19, rechnungsrhythmus: 'monatlich', zahlungszielTage: 14, ziele: [], health: { beteiligung: null, umsetzung: null, wirkung: null, zahlung: null, stimmung: null }, leistungen: [], geaendert: J } as unknown as Mandat);

let db: typeof import('@/lib/store/local-db');
beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  const speicher = await import('@/lib/crm/speicher');
  await db.saveJson('konten', { konten: [konto('k1', 'pa', 'inhaber'), konto('k2', 'pb', 'mitglied'), konto('k3', 'fremd', 'inhaber', 'anderes-haus')], einladungen: [] });
  await db.saveJson('kontakte', { kontakte: [
    { id: 'c-frei-0001', vorname: 'Erika', nachname: 'Beispiel', aktivitaeten: [], geaendertAm: '2026-08-01' },
    { id: 'c-art18-0001', vorname: 'Max', nachname: 'Gesperrt', aktivitaeten: [], geaendertAm: '2026-08-01', eingeschraenkt: { seit: '2026-09-10', grund: 'Antrag', von: 'pa' } },
  ] });
  await db.saveJson('crm', {
    ...speicher.leererBestand(),
    firmen: [{ id: 'f-muster', name: 'Muster GmbH', rolle: 'zielkunde', geaendert: J }],
    mandate: [mandat('m-h3-a', 'kdv'), mandat('m-h3-b', 'kdv'), mandat('m-h3-c', 'kdv'), mandat('m-h3-route', 'kdv'), mandat('m-h3-art18', 'kdv', ['c-art18-0001']),
      mandat('m-h3-kdc', 'kdc'), mandat('m-h3-ug', 'ug')],
    chancen: [{ id: 'ch-h3-art18', titel: 'Erfundener Deal', kontaktIds: ['c-art18-0001'], gesellschaft: 'kdv', stufe: 'qualifiziert', wert: { betrag: 0, basis: 'einmalig' }, historie: [], angelegt: J, geaendert: J }],
  } as unknown as CrmBestand);
  await db.saveJson('liquiplan', { posten: [] });
});
afterEach(() => { A.absichtTest.vorSchritt = null; A.absichtTest.vorAbhaken = null; A.absichtTest.nachAbhaken = null; });
afterAll(() => { rmSync(ordner, { recursive: true, force: true }); });

const haushalt = async () => (await import('@/lib/crm/sperrliste')).karteiHaushalt();
const offeneBeenden = async (id: string) => (await A.absichtenLaden(await haushalt())).filter(x => x.art === 'mandat-beenden' && x.schluessel === id && A.istOffen(x));
const crmMandat = async (id: string) => (await (await import('@/lib/crm/speicher')).ladeCrm()).mandate.find(m => m.id === id)!;

describe('Befund 2 · Mandat beenden: offene Absicht, fachliche Ablehnung, Karte abgelehnt', () => {
  it('eine offene Absicht mit anderem Ende oder anderer Person → 409, nichts ausgeführt', async () => {
    const { mandatBeenden, ANDERES_BEENDEN_OFFEN } = await import('@/lib/crm/mandat-beenden-server');
    // Abbruch VOR dem ersten Schritt → Absicht bleibt offen (Mandat unverändert).
    A.absichtTest.vorSchritt = (art, s) => { if (art === 'mandat-beenden' && s === 'mandat') throw new A.TestAbbruch(s); };
    expect((await mandatBeenden({ mandatId: 'm-h3-a', ende: '2026-12-31', heute: '2026-12-23', person: 'pa' })).ok).toBe(false);
    A.absichtTest.vorSchritt = null;
    expect(await offeneBeenden('m-h3-a')).toHaveLength(1);

    expect(await mandatBeenden({ mandatId: 'm-h3-a', ende: '2027-03-31', heute: '2026-12-23', person: 'pa' })).toMatchObject({ ok: false, status: 409, fehler: ANDERES_BEENDEN_OFFEN });
    expect(await mandatBeenden({ mandatId: 'm-h3-a', ende: '2026-12-31', heute: '2026-12-23', person: 'pb' })).toMatchObject({ ok: false, status: 409, fehler: ANDERES_BEENDEN_OFFEN });
    expect(await crmMandat('m-h3-a')).toMatchObject({ status: 'aktiv' });

    // Dieselbe Person mit demselben Ende setzt fort.
    expect(await mandatBeenden({ mandatId: 'm-h3-a', ende: '2026-12-31', heute: '2026-12-23', person: 'pa' })).toMatchObject({ ok: true });
    expect(await crmMandat('m-h3-a')).toMatchObject({ status: 'beendet', ende: '2026-12-31' });
    expect(await offeneBeenden('m-h3-a')).toEqual([]);
  });
  it('fachliche Ablehnung im Schritt „mandat“ → Absicht verworfen, nicht offen gelassen', async () => {
    const { mandatBeenden } = await import('@/lib/crm/mandat-beenden-server');
    A.absichtTest.vorSchritt = (art, s) => { if (art === 'mandat-beenden' && s === 'mandat') throw new Error('Erfundene Regel lehnt ab'); };
    expect(await mandatBeenden({ mandatId: 'm-h3-b', ende: '2026-12-31', heute: '2026-12-23', person: 'pa' })).toMatchObject({ ok: false, status: 409 });
    A.absichtTest.vorSchritt = null;
    expect(await offeneBeenden('m-h3-b')).toEqual([]);
    // Abgeschlossen leert Schlüssel und Daten — gezählt wird die verworfene Absicht der Art.
    expect((await A.absichtenLaden(await haushalt())).some(x => x.art === 'mandat-beenden' && x.status === 'verworfen')).toBe(true);
    expect(await crmMandat('m-h3-b')).toMatchObject({ status: 'aktiv' });
  });
  it('Karte „Mandat beenden“ abgelehnt → offene Absicht genau dieses Mandats/Endes/dieser Person verworfen', async () => {
    const { mandatBeenden } = await import('@/lib/crm/mandat-beenden-server');
    const { MANNI_STAPEL_ART, AKTION_WERKZEUG } = await import('@/lib/manni/aktion-werkzeug');
    A.absichtTest.vorSchritt = (art, s) => { if (art === 'mandat-beenden' && s === 'mandat') throw new A.TestAbbruch(s); };
    await mandatBeenden({ mandatId: 'm-h3-c', ende: '2026-12-31', heute: '2026-12-23', person: 'pa' });
    A.absichtTest.vorSchritt = null;
    expect(await offeneBeenden('m-h3-c')).toHaveLength(1);
    const karte = (felder: Record<string, unknown>) => ({ id: 'v-h3', werkzeug: AKTION_WERKZEUG, bezug: { art: 'manni', id: 'k' }, person: 'pa', eingabe: { aktion: 'mandat_beenden', felder } }) as unknown as Vorschlag;
    // Anderes Ende bzw. andere Person: nichts verworfen.
    await MANNI_STAPEL_ART.nachAblehnen!(karte({ id: 'm-h3-c', ende: '2027-01-31' }), 'pa');
    expect(await offeneBeenden('m-h3-c')).toHaveLength(1);
    await MANNI_STAPEL_ART.nachAblehnen!(karte({ id: 'm-h3-c', ende: '2026-12-31' }), 'pb');
    expect(await offeneBeenden('m-h3-c')).toHaveLength(1);
    await MANNI_STAPEL_ART.nachAblehnen!(karte({ id: 'm-h3-c', ende: '2026-12-31' }), 'pa');
    expect(await offeneBeenden('m-h3-c')).toEqual([]);
    expect(await crmMandat('m-h3-c')).toMatchObject({ status: 'aktiv' });
  });
});

describe('Befund 3 · /api/crm/liquiplan mandat-beenden: Dienstweg 403, Stand Pflicht', () => {
  const post = async (body: Record<string, unknown>, kopf: Record<string, string>) => {
    const { POST } = await import('@/app/api/crm/liquiplan/route');
    return POST(new Request('http://intern/api/crm/liquiplan', { method: 'POST', headers: { 'content-type': 'application/json', ...kopf }, body: JSON.stringify(body) }));
  };
  it('GET liefert je Mandat den Stand; Dienstweg 403; ohne/alter Stand 409; mit Stand beendet', async () => {
    const { GET } = await import('@/app/api/crm/liquiplan/route');
    const g = await (await GET(new Request('http://intern/api/crm/liquiplan', { headers: { 'x-make-user': 'pa' } }))).json() as { mandate: { id: string; stand?: string }[] };
    const stand = g.mandate.find(m => m.id === 'm-h3-route')!.stand!;
    expect(typeof stand).toBe('string');
    const body = { aktion: 'mandat-beenden', mandatId: 'm-h3-route', ende: '2026-12-31', nurBusiness: true };
    expect((await post({ ...body, stand }, { 'x-make-key': KEY, 'x-make-person': 'pa' })).status).toBe(403);
    expect((await post(body, { 'x-make-user': 'pa' })).status).toBe(409);
    expect((await post({ ...body, stand: 'veraltet' }, { 'x-make-user': 'pa' })).status).toBe(409);
    expect(await crmMandat('m-h3-route')).toMatchObject({ status: 'aktiv' });
    const r = await post({ ...body, stand }, { 'x-make-user': 'pa' });
    expect(r.status).toBe(200);
    expect(await crmMandat('m-h3-route')).toMatchObject({ status: 'beendet', ende: '2026-12-31' });
  });
  it('die Karte hält den Stand fest und schickt ihn mit; ohne Stand führt sie nichts aus', async () => {
    const a = AKTIONEN.find(x => x.id === 'mandat_beenden')!;
    expect(a.stand).toMatchObject({ liste: 'mandate', feld: 'stand', idFeld: 'id' });
    expect(a.anfrage({ id: 'm-x', ende: '2026-12-31' }, 'k', 'st-1')).toMatchObject({ stand: 'st-1' });
    const { aktionAusfuehren } = await import('@/lib/manni/aktion-werkzeug');
    expect((await aktionAusfuehren(a, { id: 'm-h3-kdc', ende: '2026-12-31' }, 'k', 'pa', true)).status).toBe(409);
  });
});

describe('Befunde 4 + 5 · Buchungsanfrage annehmen: Zustand, Adresse, nur Business-Seiten', () => {
  const b = (x: Partial<AnfrageKurz>): AnfrageKurz => ({ id: 'bu-x-00000001', seiteId: 's-biz', start: '2099-01-10T10:00:00', ende: '2099-01-10T10:30:00', status: 'vorlaeufig', ...x });
  it('Karte nennt Zeit, Seite (Kennung, nie Slug), Status — und bei unbestätigter Adresse ausdrücklich den Satz', () => {
    const k = buchungKarte('buchungsanfrage_annehmen', { einladen: true, adresseUnbestaetigt: true }, b({}), { id: 's-biz', titel: 'Erstgespräch' });
    if (!k.ok) throw new Error(k.fehler);
    expect(k.zeile).toContain('10.01.2099 10:00–10:30');
    expect(k.zeile).toContain('(s-biz)');
    expect(k.zeile).toMatch(/Status vorläufig/);
    expect(k.zeile).toContain(ADRESSE_UNBESTAETIGT_SATZ);
    expect(k.zeile).not.toContain('erst-geheim');
    const ohne = buchungKarte('buchungsanfrage_annehmen', { einladen: true }, b({}), undefined);
    expect(ohne.ok && ohne.zeile).toMatch(/lädt der Server den Gast NICHT ein/);
    const best = buchungKarte('buchungsanfrage_annehmen', { einladen: true, adresseUnbestaetigt: true }, b({ emailBestaetigtAm: J }), undefined);
    expect(best.ok && best.zeile).not.toContain(ADRESSE_UNBESTAETIGT_SATZ);
    expect(AKTIONEN.find(x => x.id === 'buchungsanfrage_annehmen')!.vorschau({ id: 'bu-x-00000001', einladen: true, adresseUnbestaetigt: true })).toContain(ADRESSE_UNBESTAETIGT_SATZ);
  });
  it('nicht mehr offen → abgelehnt; übernehmen nur verfallen ohne Kontakt', () => {
    expect(buchungKarte('buchungsanfrage_annehmen', {}, b({ status: 'bestaetigt' }), undefined).ok).toBe(false);
    expect(buchungKarte('buchungsanfrage_ablehnen', {}, b({ status: 'abgelehnt' }), undefined).ok).toBe(false);
    expect(buchungKarte('buchungsanfrage_uebernehmen', {}, b({ status: 'angefragt' }), undefined).ok).toBe(false);
    expect(buchungKarte('buchungsanfrage_uebernehmen', {}, b({ status: 'abgelaufen', verfallen: true }), undefined).ok).toBe(true);
  });
  it('Vorbereiten und Klick: private Seite nie, Status als Stand (geändert → 409)', async () => {
    expect(await buchungFuerKarte('pa', 'buchungsanfrage_annehmen', { id: 'bu-priv-0001' })).toMatchObject({ ok: false, status: 404, fehler: BUCHUNG_NICHT_DA });
    expect(await buchungFuerKarte('pa', 'buchungsanfrage_annehmen', { id: 'bu-fest-0001' })).toMatchObject({ ok: false, status: 409 });
    const v = await buchungFuerKarte('pa', 'buchungsanfrage_annehmen', { id: 'bu-offen-0001' });
    if (!v.ok) throw new Error(v.fehler);
    expect(v.stand).toBe(buchungStand(buchungsDaten.buchungen[0] as unknown as AnfrageKurz));
    expect(await buchungFuerKarte('pa', 'buchungsanfrage_annehmen', { id: 'bu-offen-0001' }, v.stand)).toMatchObject({ ok: true });
    // Zwischen Vorbereiten und Klick angenommen (in der Oberfläche) → 409.
    buchungsDaten.buchungen[0] = { ...buchungsDaten.buchungen[0], status: 'bestaetigt' };
    expect(await buchungFuerKarte('pa', 'buchungsanfrage_annehmen', { id: 'bu-offen-0001' }, v.stand)).toMatchObject({ ok: false, status: 409, fehler: BUCHUNG_GEAENDERT });
    // Auf eine private Seite verschoben → beim Klick nicht mehr da.
    buchungsDaten.buchungen[1] = { ...buchungsDaten.buchungen[1], seiteId: 's-priv' };
    expect(await buchungFuerKarte('pa', 'buchungsanfrage_annehmen', { id: 'bu-best-0001' }, 'egal')).toMatchObject({ ok: false, status: 404 });
  });
});

describe('Befund 8 · Aufgaben-Bezug über die CRM-Sicht; „wartet auf“ nur im selben Bereich', () => {
  const biz = {} as Pick<Task, 'spaceId' | 'space'>;
  it('Art. 18 an Mandat/Deal, Privat-Einheit, fremder Haushalt → abgelehnt; freie Business-Bezüge gehen', async () => {
    const { bezugPruefen } = await import('@/lib/manni/aufgaben-werkzeuge');
    expect(await bezugPruefen({ kontaktId: 'c-frei-0001' }, biz, 'pa')).toBeNull();
    expect(await bezugPruefen({ firmaId: 'f-muster' }, biz, 'pa')).toBeNull();
    expect(await bezugPruefen({ kontaktId: 'c-art18-0001' }, biz, 'pa')).toMatch(/Art\. 18/);
    expect(await bezugPruefen({ mandatId: 'm-h3-art18' }, biz, 'pa')).toMatch(/eingeschränkten Kontakt/);
    expect(await bezugPruefen({ dealId: 'ch-h3-art18' }, biz, 'pa')).toMatch(/eingeschränkten Kontakt/);
    expect(await bezugPruefen({ mandatId: 'm-h3-art18' }, biz)).toMatch(/eingeschränkten Kontakt/);
    expect(await bezugPruefen({ firmaId: 'f-muster' }, biz, 'fremd')).toMatch(/Haushalt/);
    for (const [id, g] of [['m-h3-kdc', 'kdc'], ['m-h3-ug', 'ug']] as const) {
      const r = await bezugPruefen({ mandatId: id }, biz, 'pa');
      if (BEREICH_JE_EINHEIT[g] === 'privat') expect(r, id).toMatch(/Privat-Einheit/);
      else expect(r, id).toBeNull();
    }
  });
  it('Papierkorb: eine gelöschte Firma ist für den Bezug nicht da', async () => {
    const { aendereCrm } = await import('@/lib/crm/speicher');
    await aendereCrm(c => ({ ...c, firmen: [...c.firmen, { id: 'f-weg', name: 'Weg GmbH', rolle: 'zielkunde', geaendert: J, geloeschtAm: J } as never] }));
    const { bezugPruefen } = await import('@/lib/manni/aufgaben-werkzeuge');
    expect(await bezugPruefen({ firmaId: 'f-weg' }, biz, 'pa')).toMatch(/Firma gibt es nicht/);
  });
  it('„wartet auf“: der Schreibweg nimmt nur sichtbare Aufgaben desselben Bereichs', async () => {
    const src = (await import('node:fs')).readFileSync('lib/manni/aufgaben-werkzeuge.ts', 'utf8');
    expect(src).toMatch(/spaceVonAufgabe\(t\) === eigenerBereich/);
    const { extrasLesen, extrasAnwenden } = await import('@/lib/manni/aufgaben-extras');
    const { spaceVonAufgabe } = await import('@/lib/make-one/space-regeln');
    const t = (id: string, space: 'privat' | 'business') => ({ id, title: id, projectId: 'p', space, status: 'offen', createdAt: J, updatedAt: J }) as unknown as Task;
    const alle = [t('t-biz', 'business'), t('t-biz-2', 'business'), t('t-priv', 'privat')];
    const sichtbar = new Set(alle.filter(x => spaceVonAufgabe(x) === spaceVonAufgabe(alle[0])).map(x => x.id));
    const e = extrasLesen({ wartet_auf: ['t-priv'] }, 't-biz');
    if (!e.ok) throw new Error(e.fehler);
    expect('fehler' in extrasAnwenden(alle[0], e.extras, sichtbar, '2026-12-23')).toBe(true);
    const ok = extrasLesen({ wartet_auf: ['t-biz-2'] }, 't-biz');
    if (!ok.ok) throw new Error(ok.fehler);
    expect('task' in extrasAnwenden(alle[0], ok.extras, sichtbar, '2026-12-23')).toBe(true);
  });
});

describe('Härtung 3 · Lücke beim Anlegen (create_task)', () => {
  it('Bezug wird mit Person geprüft, „wartet auf“ nur im eigenen Bereich', async () => {
    const { readFileSync } = await import('node:fs');
    const s = readFileSync('lib/manni/werkzeuge.ts', 'utf8');
    expect(s).toMatch(/bezugPruefen\(ex\.extras\.bezug, [^;]*, person \?\? undefined\)/);
    expect(s).toMatch(/spaceVonAufgabe\(t\) === bereichNeu/);
  });
});
