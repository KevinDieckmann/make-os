// „Adresse geprüft, wieder freigeben“ (14.11.2026, Kevins Entscheidung) — POST /api/crm/datenschutz { aktion: 'adresse-freigeben', id }.
// Wächter: danach ist die Kanal-Ampel nicht mehr wegen des Rückläufers gelb, der Kampagnen-Motor nimmt die Adresse wieder (eigene „ungültig“-Liste
// UND Brevo-Vermerk), der Vermerk in der Akte nennt wer/wann (nie die Adresse), das Änderungsprotokoll nur Feldnamen; Dienstweg/Manni → 403,
// Team-Konto ohne den Kontakt in seiner Freigabe → 403, Art. 18 → 409; Werbesperre bleibt. Eigener Datenordner, nur erfundene Daten.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-adr-frei-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-adresse-freigeben';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

type Kontakt = import('@/lib/make-one/crm').Kontakt;
type Route = { POST: (r: Request) => Promise<Response> };
const HAUS = 'adr-haus';
const ADR = 'person.eins@example.invalid';
const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', 'x-make-person': p });
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const person = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({
  id, vorname: 'Test', nachname: id, eignung: '', prio: '', stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01', ...x,
});

let db: typeof import('@/lib/store/local-db');
let motor: typeof import('@/lib/crm/kampagnen-motor');
let route: Route;
const ds = async (body: unknown, kopf: Record<string, string>) => { const r = await route.POST(new Request('http://test/api/crm/datenschutz', { method: 'POST', headers: kopf, body: JSON.stringify(body) })); return { status: r.status, d: await r.json() }; };
const gespeichert = async (id: string) => ((await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))?.kontakte ?? []).find(k => k.id === id)!;

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [
    konto('k1', 'inhaberin', 'inhaber'), konto('k2', 'partner', 'mitglied'),
    konto('k3', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['crm'] } }),
  ], einladungen: [] });
  const unz = [{ adresse: ADR, seit: '2026-11-13' }];
  await db.saveJson('kontakte', { kontakte: [
    person('c-eins', { email: ADR, mailUnzustellbar: unz, einwilligungen: [{ kanal: 'mail', grundlage: 'einwilligung', erteiltAm: '2026-09-01', nachweis: 'ja', zeitpunkt: '2026-09-01T10:00:00.000Z', erfasstVon: 'inhaberin', wortlaut: 'Darf ich Ihnen schreiben? — Ja', belegRef: 'Gespräch vom 01.09.' }] }),
    person('c-zwei', { email: 'person.zwei@example.invalid', mailUnzustellbar: [{ adresse: 'person.zwei@example.invalid', seit: '2026-11-13' }], eingeschraenkt: { seit: '2026-10-01', grund: 'Antrag', von: 'inhaberin' } }),
    person('c-drei', { email: 'person.drei@example.invalid', mailUnzustellbar: [{ adresse: 'person.drei@example.invalid', seit: '2026-11-13' }], werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' }, besitzer: 'team' }),
  ] });
  await db.saveJson('crm', (await import('@/lib/crm/speicher')).leererBestand());
  motor = await import('@/lib/crm/kampagnen-motor');
  await motor.ungueltigAendern({ hinzu: [ADR] }); // derselbe Rückläufer stand auch in der eigenen Liste (Postfach-Rückfluss)
  route = (await import('@/app/api/crm/datenschutz/route')) as unknown as Route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Adresse geprüft, wieder freigeben', () => {
  it('Dienstweg/Manni (auch mit Person) → 403, nichts geändert', async () => {
    const r = await ds({ aktion: 'adresse-freigeben', id: 'c-eins' }, dienst('inhaberin'));
    expect(r.status).toBe(403);
    expect((await gespeichert('c-eins')).mailUnzustellbar).toHaveLength(1);
  });

  it('Team-Konto: Kontakt außerhalb der Freigabe → 403; eigener Kontakt → frei, Werbesperre bleibt', async () => {
    expect((await ds({ aktion: 'adresse-freigeben', id: 'c-eins' }, sitzung('team'))).status).toBe(403);
    expect((await gespeichert('c-eins')).mailUnzustellbar).toHaveLength(1);
    const r = await ds({ aktion: 'adresse-freigeben', id: 'c-drei' }, sitzung('team'));
    expect(r.status).toBe(200);
    const k = await gespeichert('c-drei');
    expect(k.mailUnzustellbar).toBeUndefined();
    expect(k.werbesperre).toBeTruthy();
  });

  it('Art. 18 → 409, Vermerk bleibt', async () => {
    expect((await ds({ aktion: 'adresse-freigeben', id: 'c-zwei' }, sitzung('inhaberin'))).status).toBe(409);
    expect((await gespeichert('c-zwei')).mailUnzustellbar).toHaveLength(1);
  });

  it('vorher → nachher: Ampel nicht mehr gelb wegen Rückläufer, Kampagne nimmt die Adresse, Vermerk mit wer/wann, Protokoll ohne Werte', async () => {
    const { kanalStatus } = await import('@/lib/crm/recht');
    const vorher = await gespeichert('c-eins');
    expect(kanalStatus(vorher, 'mail')).toMatchObject({ farbe: 'gelb', grund: expect.stringMatching(/unzustellbar/) });
    expect(motor.ungueltigEnthaelt(await motor.ladePost(), ADR)).toBe(true);

    const r = await ds({ aktion: 'adresse-freigeben', id: 'c-eins' }, sitzung('partner'));
    expect(r.status).toBe(200);
    const k = await gespeichert('c-eins');
    expect(k.mailUnzustellbar).toBeUndefined();
    expect(kanalStatus(k, 'mail').grund).not.toMatch(/unzustellbar/);
    expect(kanalStatus(k, 'mail').farbe).toBe('gruen');
    const post = await motor.ladePost();
    expect(motor.ungueltigEnthaelt(post, ADR)).toBe(false);
    expect(motor.ungueltigMitRuecklaeufern(post.ungueltig, [k]).size).toBe(0);
    const v = (k.aktivitaeten ?? []).at(-1)!;
    expect(v).toMatchObject({ art: 'system', von: 'partner' });
    expect(v.text).toMatch(/geprüft und wieder freigegeben \(Hauptadresse\)/);
    expect(v.text).not.toContain('@');
    expect(Date.parse(v.am)).toBeGreaterThan(0);

    // Änderungsprotokoll: Feldnamen, nie die Adresse.
    const alle = readdirSync(ordner).filter(f => f.startsWith('aenderungsprotokoll')).map(f => readFileSync(path.join(ordner, f), 'utf8')).join('\n');
    expect(alle).toContain('mailUnzustellbar');
    expect(alle).not.toContain(ADR);

    // Idempotent: ein zweiter Klick ändert nichts mehr.
    const n = (k.aktivitaeten ?? []).length;
    expect((await ds({ aktion: 'adresse-freigeben', id: 'c-eins' }, sitzung('partner'))).status).toBe(200);
    expect(((await gespeichert('c-eins')).aktivitaeten ?? []).length).toBe(n);
  });

  it('fremde Adresse → 400', async () => {
    expect((await ds({ aktion: 'adresse-freigeben', id: 'c-eins', adresse: 'jemand.anders@example.invalid' }, sitzung('inhaberin'))).status).toBe(400);
  });
});
