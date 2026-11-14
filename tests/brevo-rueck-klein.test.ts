// Kleine Rückläufer-Regeln (14.11.2026, Kevins Entscheidungen) — eigener Datenordner, nur erfundene Adressen.
//  · 3a: ein nur verzögerter Versand (Soft-Bounce) steht nicht mehr in der Akte (Stufen der Mail); die Zahl bleibt im Bestand.
//  · 3b: Hard-Bounce an die Adresse einer Firma ohne Kontakt → Firmen-Kampagnen nehmen sie nicht mehr („ungültig“-Liste des Kampagnen-Motors);
//    eine spätere Zustellung gibt sie frei; Adressen, die keine Firma trägt, bleiben draußen; das Änderungsprotokoll nennt nie die Adresse.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-rueck-klein-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

type RmEreignis = import('@/lib/brevo/rueckmeldung').RmEreignis;
const FIRMA = 'info@betrieb-probe.example.invalid';
const FREMD = 'niemand@nirgends.example.invalid';
let nr = 0;
const ev = (art: RmEreignis['art'], adresse: string, x: Partial<RmEreignis> = {}): RmEreignis =>
  ({ s: (++nr).toString(16).padStart(32, '0'), art, adresse, quelle: 'k', kampagneId: 'kp-1', ts: Date.parse('2026-11-14T09:00:00Z') + nr * 1000, ...x });

let rm: typeof import('@/lib/brevo/rueckmeldung');
let srv: typeof import('@/lib/brevo/rueckmeldung-server');
let motor: typeof import('@/lib/crm/kampagnen-motor');

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [{ id: 'k1', speicher: 'inhaberin', email: 'inhaberin@example.invalid', name: 'Inhaberin', rolle: 'inhaber', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'rk-haus' }], einladungen: [] });
  await db.saveJson('kontakte', { kontakte: [] });
  const crm = (await import('@/lib/crm/speicher')).leererBestand();
  await db.saveJson('crm', { ...crm, firmen: [{ id: 'f-probe', name: 'Betrieb Probe', email: FIRMA }] });
  rm = await import('@/lib/brevo/rueckmeldung');
  srv = await import('@/lib/brevo/rueckmeldung-server');
  motor = await import('@/lib/crm/kampagnen-motor');
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('3a: verzögert steht nicht in der Akte', () => {
  const k = { id: 'c-eins', vorname: 'Test', nachname: 'Eins', email: 'test.eins@example.invalid', eignung: '', prio: '', stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01' } as unknown as import('@/lib/make-one/crm').Kontakt;
  const tag = () => '2026-11-14';
  it('nur Soft-Bounce → keine Stufe (Akte zeigt „versendet“), der Zähler bleibt im Bestand', () => {
    const w = rm.rueckmeldungAnwenden(rm.leererStand(), [ev('soft', k.email!, { messageId: '<m1@x.example>' }), ev('soft', k.email!, { messageId: '<m1@x.example>' })], [k], tag, '2026-11-14T10:00:00Z');
    expect(w.stand.kontakte['c-eins'].mails[0].soft).toBe(2);
    const st = rm.mailStandFuer(w.stand, 'c-eins');
    expect(st[0].stufen).toEqual([]);
    expect(JSON.stringify(st)).not.toMatch(/verzögert/);
    expect(w.unzustellbar).toEqual([]);
  });
  it('danach zugestellt bzw. hart: die Stufen wie bisher', () => {
    const w = rm.rueckmeldungAnwenden(rm.leererStand(), [ev('soft', k.email!, { messageId: '<m2@x.example>' }), ev('hard', k.email!, { messageId: '<m2@x.example>' })], [k], tag, '2026-11-14T10:00:00Z');
    expect(rm.mailStandFuer(w.stand, 'c-eins')[0].stufen).toEqual(['unzustellbar']);
  });
});

describe('3b: Hard-Bounce an eine Firmen-Adresse ohne Kontakt sperrt Firmen-Kampagnen', () => {
  it('rein: nur Adressen ohne Kontakt, je Adresse der letzte Stand', () => {
    const w = rm.rueckmeldungAnwenden(rm.leererStand(), [ev('hard', FIRMA), ev('soft', FREMD), ev('hard', FREMD), ev('zugestellt', FREMD)], [], () => '2026-11-14', '2026-11-14T10:00:00Z');
    expect(w.ohneKontaktZustellung).toEqual([{ adresse: FIRMA, art: 'hard' }, { adresse: FREMD, art: 'zugestellt' }]);
  });

  it('vorher → nachher: Firma-Adresse ungültig, Sendesperre greift; fremde Adresse nicht gemerkt; Zustellung gibt frei', async () => {
    expect(motor.ungueltigEnthaelt(await motor.ladePost(), FIRMA)).toBe(false);
    await srv.einreihen([ev('hard', FIRMA), ev('hard', FREMD)]);
    await srv.rueckmeldungenAbarbeiten();
    const post = await motor.ladePost();
    expect(motor.ungueltigEnthaelt(post, FIRMA)).toBe(true);
    expect(motor.ungueltigEnthaelt(post, FREMD)).toBe(false);
    // Der Motor prüft das Firmen-Ziel gegen genau diese Menge (Mail-Schritt „Adresse unzustellbar“, `sendeSperre`).
    expect(motor.ungueltigMitRuecklaeufern(post.ungueltig, []).size).toBe(1);

    const alle = readdirSync(ordner).filter(f => f.startsWith('aenderungsprotokoll')).map(f => readFileSync(path.join(ordner, f), 'utf8')).join('\n');
    expect(alle).toContain('ungueltig');
    expect(alle).not.toContain(FIRMA);

    await srv.einreihen([ev('zugestellt', FIRMA)]);
    await srv.rueckmeldungenAbarbeiten();
    expect(motor.ungueltigEnthaelt(await motor.ladePost(), FIRMA)).toBe(false);
  });
});
