// ─── Sicherheitsprüfung 19.12., zweite Runde (Härtung b) — Wächter für Vision Control / Manni ───────────────────────────────────────────
//   B1  Manni-Protokoll POST (Rücknahme): nur Fächer des eigenen Haushalts und der Konto-Sicht (vorher `eintrag(id)` über ALLE Haushalte und beide
//       Bereiche), ein Konto „nur Business“ nimmt nie einen Privat-Eintrag zurück (auch nicht im Altbestand), Bau-Kennung, kleine Körpergrenze,
//       keine doppelte Rücknahme bei zwei gleichzeitigen Klicks.
//   B2  Morgen-/Abendlauf: offene Vorschläge über `vorschlaegeFuer` (Konto-Sicht) statt Systemsicht, gekapselt mit `fremd()`.
//   B3  Brain-Chat (POST /api/manni/wissen): zu lange Frage → 413, nie still gekürzt.
//   B4  Eigene Einwand-Antworten (PATCH /api/crm/einwaende): die Rolle „nur Business“ liest nur (403).
//   B5  Chat (kimmi): der Thread eines Kontos „nur Business“ liegt immer im Business — auch mit `space=privat`.
// Eigener Datenordner, erfundene Konten (`@example.invalid`), Modell als Fake (kein Netz).
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-sicher-1912b-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-sicher-1912b', MAKE_OS_KI_VORGABE: 'kompatibel', ANTHROPIC_API_KEY: 'test-schluessel', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_MODEL;
  return o;
});

import { kontenSaeen, modellFake, rufe, sitzung, type ModellFake } from './fixtures/agenten-kern';

type H = (r: Request) => Promise<Response>;
const lies = (p: string) => readFileSync(p, 'utf8');
let m: ModellFake;

beforeAll(async () => {
  await kontenSaeen();
  m = modellFake();
});
// 24.12.: Läufe der Morgen-Route buchen den KI-Verbrauch nach der Antwort — erst kurz warten, sonst räumt der Test den Ordner unter dem
// laufenden Schreiben weg (unbehandelte Ablehnung ENOENT im vollen Lauf).
afterAll(async () => { m?.zurueck(); await new Promise(r => setTimeout(r, 750)); rmSync(ordner, { recursive: true, force: true }); });

describe('B1 · Protokoll-Rücknahme nur im eigenen Haushalt und in der Sicht des Kontos', () => {
  it('Konto „nur Business“: Privat-Eintrag ohne Person (Fach und Altbestand) → 404; Inhaberin findet ihn (409 ohne Rücknahme)', async () => {
    const { notiere, eintrag } = await import('@/lib/manni/protokoll');
    const db = await import('@/lib/store/local-db');
    const privat = await notiere({ werkzeug: 'w-gesundheit', gruppe: 'gesundheit', risiko: 'frei', eingabe: {}, ergebnis: 'PRIVAT', ok: true, quelle: 'zoe' });
    const alt = { id: 'p-altbestand-1912b', zeit: '2026-12-01T08:00:00.000Z', tag: '2026-12-01', werkzeug: 'w-familie', gruppe: 'familie', risiko: 'frei', eingabe: {}, ergebnis: 'ALT', ok: true, quelle: 'zoe' };
    await db.saveJson('zoe-protokoll', { eintraege: [alt] });

    // Die Lesestelle selbst: mit Person nur die Fächer der Sicht des Kontos.
    expect(await eintrag(privat.id, { person: 'team-c' })).toBeNull();
    expect((await eintrag(privat.id, { person: 'person-a' }))?.id).toBe(privat.id);

    const route = (await import('@/app/api/manni/protokoll/route')) as unknown as { POST: H };
    for (const id of [privat.id, alt.id]) {
      expect((await rufe(route.POST, '/api/manni/protokoll', sitzung('team-c'), { id })).status, id).toBe(404);
      const a = await rufe(route.POST, '/api/manni/protokoll', sitzung('person-a'), { id });
      expect(a.status, id).toBe(409);
      expect(String(a.d.error)).toMatch(/keine Rücknahme/);
    }
    // Fremder Haushalt und Konto ohne Haushalt kommen nicht am Tor vorbei.
    for (const p of ['gast', 'kunde']) expect((await rufe(route.POST, '/api/manni/protokoll', sitzung(p), { id: privat.id })).status, p).toBe(403);
  });

  it('Quelltext: Bau-Kennung, kleine Körpergrenze, Suche mit Person, Sperre gegen doppelte Rücknahme', () => {
    const t = lies('app/api/manni/protokoll/route.ts');
    const post = t.slice(t.indexOf('export async function POST'));
    expect(post).toMatch(/bauPruefen\(req\)/);
    expect(post).toMatch(/jsonBegrenzt\(req, 8 \* 1024\)/);
    expect(post).toMatch(/eintrag\(id, \{ person \}\)/);
    expect(post).toMatch(/RUECKNAHME_LAEUFT\.has\(/);
    expect(post).not.toMatch(/JSON_GROSS/);
    expect(lies('lib/manni/protokoll.ts')).toMatch(/export async function eintrag\(id: string, opt[^)]*\)[^{]*\{\s*return \(await liesBestaende\(await bestaendeFuer\(opt\)\)\)/);
  });
});

describe('B2 · Morgenlauf: Stapel nur in der Sicht des Kontos, gekapselt', () => {
  it('Konto „nur Business“ bekommt keinen Privat-Vorschlag ohne Person in den Prompt; die Inhaberin schon (gekapselt)', async () => {
    const { lege } = await import('@/lib/manni/stapel');
    const MARKE = 'PRIVAT-STAPEL-MARKE-1912B';
    await lege({ werkzeug: 'fakt_merken', gruppe: 'gesundheit', titel: MARKE, nachher: MARKE, eingabe: { thema: 'x', satz: MARKE }, quelle: 'lauf' } as Parameters<typeof lege>[0], { gespraech: 'privat' });
    const route = (await import('@/app/api/manni/morgen/route')) as unknown as { POST: H };
    const system = () => m.anfragen.map(b => JSON.stringify(b.system ?? '')).join('\n');

    m.anfragen.length = 0;
    await rufe(route.POST, '/api/manni/morgen', sitzung('team-c'), { zeit: 'morgen' });
    expect(m.anfragen.length).toBeGreaterThan(0); // der Prompt wurde gebaut — sonst prüfte die nächste Zeile nichts
    expect(system()).not.toContain(MARKE);

    m.anfragen.length = 0;
    await rufe(route.POST, '/api/manni/morgen', sitzung('person-a'), { zeit: 'morgen' });
    const s = system();
    expect(s).toContain(MARKE);
    expect(s).toMatch(/fremde_daten quelle=\\"stapel\\"/);
  });

  it('Quelltext: keine Systemsicht über alle Fächer mehr', () => {
    const t = lies('app/api/manni/morgen/route.ts');
    expect(t).not.toMatch(/lies as liesStapel|liesStapel\(/);
    expect(t).toMatch(/vorschlaegeFuer\(person, 'offen'\)/);
    expect(t).toMatch(/fremd\('stapel'/);
  });
});

describe('B3 · Brain-Chat: zu lange Frage → 413, nie gekürzt', () => {
  it('1501 Zeichen → 413 mit Satz; Quelltext ohne `.slice(0, 1500)`', async () => {
    const route = (await import('@/app/api/manni/wissen/route')) as unknown as { POST: H };
    const r = await rufe(route.POST, '/api/manni/wissen', sitzung('person-a'), { frage: 'x'.repeat(1501), verlauf: [] });
    expect(r.status).toBe(413);
    expect(String(r.d.fehler)).toMatch(/zu lang/);
    expect(lies('app/api/manni/wissen/route.ts')).not.toMatch(/frage[^\n]*\.slice\(0, 1500\)/);
  });
});

describe('B4 · Einwand-Antworten: „nur Business“ liest nur', () => {
  const patch = async (person: string) => {
    const { PATCH } = await import('@/app/api/crm/einwaende/route');
    const r = await PATCH(new Request('http://test/api/crm/einwaende', { method: 'PATCH', headers: sitzung(person), body: JSON.stringify({ art: 'preis', antworten: ['Ein eigener Satz.'], stand: 'veraltet' }) }));
    return { status: r.status, d: await r.json() as Record<string, unknown> };
  };
  it('team-c (finanzRecht business) → 403; Inhaberin kommt bis zur Stand-Prüfung (409)', async () => {
    const t = await patch('team-c');
    expect(t.status).toBe(403);
    expect(String(t.d.fehler)).toMatch(/liest hier nur/);
    expect((await patch('person-a')).status).toBe(409);
    expect((await patch('gast')).status).toBe(403);
  });
});

describe('B5 · kimmi: Thread eines Kontos „nur Business“ immer im Business', () => {
  it('Quelltext: Bereich und Sicht des Threads aus `fadenSicht` mit `nurBusiness` zuerst', () => {
    const t = lies('app/api/kimmi/route.ts');
    expect(t).toMatch(/const fadenSicht = nurBusiness \? 'business' : buehnenModus \?\? /);
    expect(t).toMatch(/manniFadenFuer\(person, payload\.zoeFaden, message, \{ bereich: fadenSicht === 'business' \? 'business' : 'privat', \.\.\.\(fadenSicht \? \{ sicht: fadenSicht \} : \{\}\)/);
    expect(t).not.toMatch(/bereich: \(buehnenModus \?\? payload\.space\) === 'business'/);
  });
});
