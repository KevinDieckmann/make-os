// Bestätigungsmail über die Inbox (Postfach-Weg) lässt Zustell-Vermerke der früheren Mail fallen (Spur `mailBrevo`, Rückläufer `mailZurueck`, „unklar“
// `mailUnklar`) — seit 14.11. nennt das Änderungsprotokoll, WELCHE Felder wegfielen (nur Feldnamen, nie Werte). Der Inbox-Sendeweg ist nachgebaut
// (kein Postfach, kein Netz), eigener Datenordner, nur erfundene Adressen.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-nl-zustell-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.BREVO_AUTOMATIK;

vi.mock('@/lib/inbox/senden-server', () => ({ inboxSenden: async () => ({ status: 200, body: { ok: true, von: 'post@betrieb.example.invalid' } }) }));

const ADR = 'leserin.probe@example.invalid';
const MID = '<202611140001.zz@smtp-relay.example.invalid>';
let db: typeof import('@/lib/store/local-db');
let V: typeof import('@/lib/newsletter/versand');

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  V = await import('@/lib/newsletter/versand');
  const { tokenHash, ANMELDUNGEN } = await import('@/lib/newsletter/speicher');
  await db.saveJson(ANMELDUNGEN, { anmeldungen: [{
    id: 'na-1', email: ADR, angemeldet: '2026-11-13T09:00:00.000Z', gueltigBis: '2026-11-20T09:00:00.000Z', wortlaut: 'Ja, bitte.', fassung: 'newsletter-einwilligung-1',
    tokenHash: tokenHash('tok-neu'), mailBrevo: { messageId: MID, vorlageId: 3 }, mailZurueck: { art: 'hart', am: '2026-11-13' },
  }] });
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Zustell-Vermerke beim Inbox-Versand', () => {
  it('rein: nur Felder, die da waren; was der neue Versand selbst setzt, zählt nicht doppelt', () => {
    const a = { id: 'x', email: ADR, mailBrevo: { messageId: MID, vorlageId: 3 }, mailUnklar: { am: '2026-11-13', grund: 'g' } } as unknown as import('@/lib/newsletter/regeln').NewsletterAnmeldung;
    expect(V.zustellVermerkeWeg(a)).toEqual(['mailBrevo', 'mailUnklar']);
    expect(V.zustellVermerkeWeg(a, ['mailGesendet', 'mailBrevo'])).toEqual(['mailUnklar']);
    expect(V.zustellVermerkeWeg({ id: 'y', email: ADR } as never)).toEqual([]);
  });

  it('vorher → nachher: Vermerke weg, Protokoll nennt mailBrevo + mailZurueck — ohne Adresse, message-id oder Art', async () => {
    const b = { absender: { person: 'inhaberin', postfach: 'pf-1' }, marke: 'Probe', verantwortlich: 'Probe GmbH', datenschutzLink: null, website: 'https://probe.example.invalid' } as unknown as import('@/lib/newsletter/server').Bereit;
    const r = await V.bestaetigungsmailSenden('na-1', 'tok-neu', b);
    expect(r).toMatchObject({ ok: true });
    const a = (await db.loadJson<{ anmeldungen: Record<string, unknown>[] }>('newsletter-anmeldungen'))!.anmeldungen[0];
    expect(a.mailBrevo).toBeUndefined();
    expect(a.mailZurueck).toBeUndefined();
    expect(a.mailGesendet).toBeTruthy();
    const alle = readdirSync(ordner).filter(f => f.startsWith('aenderungsprotokoll')).map(f => readFileSync(path.join(ordner, f), 'utf8')).join('\n');
    expect(alle).toMatch(/"mailGesendet"/);
    expect(alle).toMatch(/"mailBrevo"/);
    expect(alle).toMatch(/"mailZurueck"/);
    expect(alle).not.toContain(ADR);
    expect(alle).not.toContain('smtp-relay');
    expect(alle).not.toContain('hart');
  });
});
