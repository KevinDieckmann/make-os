// ─── Manni · Paket „Kette“ (19.12.) — Angebot: Entwurf → stellen → senden als Folge von Karten (lib/manni/angebot-kette.ts) ───────────────────────
// Wächter:
//   · Eine Folgekarte entsteht NUR mit dem Wunsch der Person (`danach`) und NUR nach dem Ja auf die Karte davor.
//   · Nichts wird ohne Klick gestellt oder gesendet: nach dem Ja auf den Entwurf ist das Angebot ein Entwurf, nach dem Ja auf „stellen“ ist nichts versendet.
//   · Folgekarten sind eigene Karten der Klasse „außen“ — nie über Kanal, Dienstweg oder Wort.
//   · Der Versandweg wird an EINER Stelle entschieden; ohne Weg keine Karte, der Satz nennt den Grund.
// Eigener Datenordner, erfundene Konten und Daten (@example.invalid), kein Netz, kein Modell.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Leistung } from '@/lib/crm/typen';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-kette-angebot-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-kette-angebot';
process.env.MAKE_OS_OHNE_APPLE = '1';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU', 'ANTHROPIC_API_KEY']) delete process.env[n];

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
vi.mock('@/lib/manni/vault', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/vault')>()), brainAnweisung: async () => '' }));
// Der Versandweg ist Sache des Versand-Pakets — hier steuerbar, damit die Kette beide Fälle zeigt (Weg da / kein Weg).
const weg = vi.hoisted(() => ({ jetzt: { weg: 'brevo', werkzeug: 'aktion_vorbereiten', aktion: 'angebot_senden', satz: 'über Brevo' } as Record<string, unknown> }));
vi.mock('@/lib/manni/angebot-versandweg', () => ({ angebotVersandwegFuer: async () => weg.jetzt }));

import { danachAus, danachSatz, ANGEBOT_DANACH } from '@/lib/manni/angebot-kette';
import { meldungVon, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';

const HAUS = 'haus-ka';
const J = '2026-10-01T10:00:00.000Z';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const DIAGNOSE = { id: 'p-diagnose', name: 'Diagnose-Paket', typ: 'projekt', stufe: 'kern', preis: { betrag: 2000, einheit: 'pauschal', basis: 'einmalig' }, lieferumfang: [], gesellschaft: 'ug', status: 'aktiv', angebot: { leistungstext: 'Leistungstext Diagnose' } } as unknown as Leistung;

describe('Regeln (rein)', () => {
  it('danach: fehlt → keine Folge; stellen/senden → Folge; alles andere → abgelehnt mit Satz', () => {
    expect(danachAus(undefined)).toEqual({ ok: true });
    expect(danachAus('')).toEqual({ ok: true });
    expect(danachAus('stellen')).toEqual({ ok: true, danach: 'stellen' });
    expect(danachAus('senden')).toEqual({ ok: true, danach: 'senden' });
    for (const falsch of ['sofort', true, 'Senden', 1]) expect(danachAus(falsch)).toMatchObject({ ok: false });
    expect(ANGEBOT_DANACH).toEqual(['stellen', 'senden']);
  });
  it('die Karte sagt, was nach dem Ja folgt — und immer, dass jede Stufe ein eigener Klick ist', () => {
    expect(danachSatz(undefined)).toBe('bleibt Entwurf — stellen und versenden sind eigene Klicks');
    expect(danachSatz('stellen')).toMatch(/Angebot stellen.*eigener Klick/);
    expect(danachSatz('senden')).toMatch(/Angebot stellen.*Angebot versenden.*eigener Klick/);
  });
  it('Quelltext: die Kette führt nichts aus — kein Stellen, kein Senden, kein Schreiben am Bestand vorbei', () => {
    const kette = readFileSync('lib/manni/angebot-kette.ts', 'utf8');
    expect(kette).not.toMatch(/aktion: 'stellen'|brevo-senden|updateJson|saveJson|aktionAusfuehren|innen\(/);
    // Im Vorschlags-Code steht weiter nie „stellen“ als Aktion an die Route.
    expect(readFileSync('lib/manni/crm-vorschlag.ts', 'utf8')).not.toMatch(/aktion: 'stellen'/);
    // Der Wunsch `danach` geht nie an die Angebots-Route.
    const katalog = readFileSync('lib/manni/aktionen.ts', 'utf8');
    expect(katalog).toMatch(/anfrage: \(f, _kennung, stand\) => \(\{ aktion: 'stellen', id: f\.id, \.\.\.\(stand \? \{ stand \} : \{\}\), \.\.\.mitWert\(\{ nachfassenAm: f\.nachfassenAm \}\) \}\)/);
  });
});

describe('Server: Entwurf → stellen → senden, jede Stufe ein eigener Klick', () => {
  let db: typeof import('@/lib/store/local-db');
  let W: typeof import('@/lib/manni/werkzeuge');
  let stapel: typeof import('@/lib/manni/stapel');
  let speicher: typeof import('@/lib/crm/speicher');
  let stapelRoute: { POST: (r: Request) => Promise<Response> };
  const lauf = (eingabe: Record<string, unknown>, person = 'inh', kontext?: Record<string, unknown>) =>
    (W.WERKZEUGE.crm_vorschlag.lauf as (e: unknown, o: string, p?: string, k?: unknown) => Promise<WerkzeugRueckgabe>)({ art: 'angebot_entwurf', kontakt: 'c-erika1', positionen: [{ produkt: 'Diagnose' }], ...eingabe }, 'http://test', person, kontext);
  const offene = async (art: 'crm' | 'manni') => (await stapel.lies('offen')).filter(v => v.bezug?.art === art);
  const aktionKarten = async (aktion: string) => (await offene('manni')).filter(v => v.eingabe.aktion === aktion);
  const ja = async (id: string, person = 'inh', mehr: Record<string, unknown> = {}) => {
    const r = await stapelRoute.POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers: sitzung(person), body: JSON.stringify({ id, entscheidung: 'freigeben', ...mehr }) }));
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  };
  const angebote = async () => (await speicher.ladeCrm()).angebote ?? [];
  const aufraeumen = async () => {
    for (const v of await stapel.lies('offen')) await stapel.entscheide(v.id, 'abgelehnt', { von: 'inh' });
    await db.saveJson('crm', { ...speicher.leererBestand(), leistungen: [{ ...DIAGNOSE, geaendert: J }] });
  };

  beforeAll(async () => {
    db = await import('@/lib/store/local-db');
    speicher = await import('@/lib/crm/speicher');
    await db.saveJson('konten', { konten: [konto('k1', 'inh', 'inhaber'), konto('k2', 'zweite', 'mitglied')], einladungen: [] });
    await db.saveJson('kontakte', { kontakte: [{ id: 'c-erika1', vorname: 'Erika', nachname: 'Beispiel', email: 'erika@example.invalid', firma: 'Probe Werke', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01' }] });
    await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: [{ id: 'ug', firmierung: 'Beispiel Betrieb GmbH', strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', kurz: 'BSP' }] });
    await db.saveJson('crm', { ...speicher.leererBestand(), leistungen: [{ ...DIAGNOSE, geaendert: J }] });
    W = await import('@/lib/manni/werkzeuge');
    stapel = await import('@/lib/manni/stapel');
    stapelRoute = await import('@/app/api/manni/stapel/route') as unknown as typeof stapelRoute;
  });
  afterAll(async () => {
    await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => null);
    rmSync(ordner, { recursive: true, force: true });
  });

  it('ohne Wunsch: nach dem Ja nur der Entwurf — KEINE Folgekarte', async () => {
    await aufraeumen();
    expect(meldungVon(await lauf({}))).toMatch(/VORGESCHLAGEN, NICHT AUSGEFÜHRT/);
    const [v] = await offene('crm');
    expect(v.nachher).toContain('bleibt Entwurf — stellen und versenden sind eigene Klicks');
    expect('_danach' in v.eingabe).toBe(false);
    const r = await ja(v.id);
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(await angebote()).toHaveLength(1);
    expect((await angebote())[0].status).toBe('entwurf');
    expect(await offene('manni')).toHaveLength(0);
  });

  it('unbekannter Wunsch → abgelehnt mit Text, keine Karte', async () => {
    await aufraeumen();
    const r = meldungVon(await lauf({ danach: 'sofort raus' }));
    expect(r).toMatch(/danach ist stellen oder senden/);
    expect(await offene('crm')).toHaveLength(0);
  });

  it('Wunsch „stellen“: die Folgekarte entsteht erst NACH dem Ja — und stellt nichts von selbst', async () => {
    await aufraeumen();
    await lauf({ danach: 'stellen', titel: 'Kette stellen' });
    const [v] = await offene('crm');
    expect(v.nachher).toMatch(/nach deinem Ja liegt die Karte „Angebot stellen“ bereit \(eigener Klick\)/);
    // Vor dem Ja: keine Folgekarte, kein Angebot.
    expect(await offene('manni')).toHaveLength(0);
    expect(await angebote()).toHaveLength(0);
    const r = await ja(v.id);
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(JSON.stringify(r.json)).toMatch(/Karte „Angebot stellen“ liegt jetzt bereit/);
    // Nach dem Ja: Entwurf gespeichert, NICHT gestellt (keine Nummer) — und genau EINE Karte „Angebot stellen“, offen.
    const [a] = await angebote();
    expect(a).toMatchObject({ status: 'entwurf' });
    expect(a.nummer).toBeUndefined();
    const karten = await aktionKarten('angebot_stellen');
    expect(karten).toHaveLength(1);
    expect(karten[0].eingabe).toMatchObject({ aktion: 'angebot_stellen', felder: { id: a.id } });
    expect((karten[0].eingabe.felder as Record<string, unknown>).danach).toBeUndefined();
    expect(karten[0].rechte).toBe('aussen');
    expect(karten[0].person).toBe('inh');
    expect(typeof karten[0].eingabe.stand).toBe('string');
    expect(await aktionKarten('angebot_senden')).toHaveLength(0);
  });

  it('die Karte „Angebot stellen“ gibt nur der Klick aus der eigenen Sitzung frei — nie Kanal, Dienstweg, Wort oder eine andere Person', async () => {
    const S = await import('@/lib/manni/freigabe-schutz');
    const [karte] = await aktionKarten('angebot_stellen');
    const stand = String(karte.eingabe.stand);
    expect(S.freigabeWegPruefen(karte, { dienst: false, per: 'klick', stand, kanal: 'telegram' })).toMatchObject({ status: 403 });
    expect(S.freigabeWegPruefen(karte, { dienst: false, per: 'klick', stand, kanal: 'whatsapp' })).toMatchObject({ status: 403 });
    expect(S.freigabeWegPruefen(karte, { dienst: true, per: 'klick', stand })).toMatchObject({ status: 403 });
    expect(S.freigabeWegPruefen(karte, { dienst: false, per: 'wort', stand })).toMatchObject({ status: 409 });
    // Eine andere Person des Haushalts gibt die Folgekarte nicht frei.
    const fremd = await ja(karte.id, 'zweite', { stand: stapel.vorschlagStand(karte) });
    expect(fremd.status).toBeGreaterThanOrEqual(400);
    expect((await angebote())[0].status).toBe('entwurf');
  });

  it('Wunsch „senden“: Entwurf → (Ja) → Karte stellen → (Ja) → Karte versenden; nach jedem Ja ist nur DIESE Stufe geschehen', async () => {
    await aufraeumen();
    weg.jetzt = { weg: 'brevo', werkzeug: 'aktion_vorbereiten', aktion: 'angebot_senden', satz: 'über Brevo' };
    await lauf({ danach: 'senden', titel: 'Kette senden' });
    const [v] = await offene('crm');
    expect(v.nachher).toMatch(/„Angebot stellen“ bereit, nach dem Ja darauf die Karte „Angebot versenden“ \(jede ein eigener Klick\)/);
    expect((await ja(v.id)).status).toBe(200);
    const [stellen] = await aktionKarten('angebot_stellen');
    expect(stellen.eingabe.felder).toMatchObject({ danach: 'senden' });
    expect(stellen.nachher).toMatch(/danach liegt die Karte „Angebot versenden“ bereit \(eigener Klick\)/);
    // Noch nichts gestellt, noch keine Karte zum Versenden.
    expect((await angebote())[0]).toMatchObject({ status: 'entwurf' });
    expect(await aktionKarten('angebot_senden')).toHaveLength(0);

    // Ja auf „stellen“ (Klick aus der eigenen Sitzung, mit Stand).
    const r = await ja(stellen.id, 'inh', { stand: stapel.vorschlagStand(stellen) });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    const [a] = await angebote();
    expect(a.status).toBe('gestellt');
    expect(JSON.stringify(r.json)).toMatch(/Karte „Angebot versenden“ liegt jetzt bereit \(eigener Klick\)/);
    // Gestellt — aber NICHT versendet: die Karte zum Versenden liegt offen da, am Angebot steht kein Versand.
    const [senden] = await aktionKarten('angebot_senden');
    expect(senden.eingabe).toMatchObject({ aktion: 'angebot_senden', felder: { id: a.id } });
    expect(senden.rechte).toBe('aussen');
    expect(senden.status ?? 'offen').toBe('offen');
    expect(JSON.stringify(a)).not.toMatch(/"gesendetAm"|"versendetAm"/);
    const S = await import('@/lib/manni/freigabe-schutz');
    expect(S.freigabeWegPruefen(senden, { dienst: false, per: 'klick', stand: String(senden.eingabe.stand), kanal: 'telegram' })).toMatchObject({ status: 403 });
    expect(S.freigabeWegPruefen(senden, { dienst: false, per: 'wort', stand: String(senden.eingabe.stand) })).toMatchObject({ status: 409 });
  });

  it('kein Versandweg eingerichtet → KEINE Karte zum Versenden, der Satz nennt den Grund (das Stellen bleibt gültig)', async () => {
    await aufraeumen();
    weg.jetzt = { weg: 'keiner', satz: 'Für diese Gesellschaft ist kein Postfach angebunden — Inbox › Postfächer.' };
    await lauf({ danach: 'senden', titel: 'Kein Weg' });
    const [v] = await offene('crm');
    expect((await ja(v.id)).status).toBe(200);
    const [stellen] = await aktionKarten('angebot_stellen');
    const r = await ja(stellen.id, 'inh', { stand: stapel.vorschlagStand(stellen) });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(JSON.stringify(r.json)).toMatch(/Keine Karte zum Versenden: Für diese Gesellschaft ist kein Postfach angebunden/);
    expect((await angebote())[0].status).toBe('gestellt');
    expect(await aktionKarten('angebot_senden')).toHaveLength(0);
    weg.jetzt = { weg: 'brevo', werkzeug: 'aktion_vorbereiten', aktion: 'angebot_senden', satz: 'über Brevo' };
  });

  it('nach fremdem Text im Gespräch: die Folgekarte trägt „Prüfen ·“', async () => {
    await aufraeumen();
    await lauf({ danach: 'stellen', titel: 'Nach Fremdtext' }, 'inh', { zoe: { fremdGelesen: true } });
    const [v] = await offene('crm');
    expect(v.eingabe).toMatchObject({ _danach: 'stellen', _danachFremd: true });
    expect((await ja(v.id)).status).toBe(200);
    const [stellen] = await aktionKarten('angebot_stellen');
    expect(stellen.titel).toMatch(/^Prüfen · /);
    expect(stellen.eingabe.fremd).toBe(true);
  });

  it('abgelehnter Entwurf: keine Folgekarte', async () => {
    await aufraeumen();
    await lauf({ danach: 'senden', titel: 'Abgelehnt' });
    const [v] = await offene('crm');
    await stapel.entscheide(v.id, 'abgelehnt', { von: 'inh' });
    expect(await offene('manni')).toHaveLength(0);
    expect(await angebote()).toHaveLength(0);
  });

  it('Sicht Privat: der Wunsch ändert nichts an der Trennung — keine Namen, keine Preise in der Antwort', async () => {
    await aufraeumen();
    const t = meldungVon(await lauf({ danach: 'senden' }, 'inh', { sicht: 'privat' }));
    expect(t).not.toMatch(/Erika|Diagnose|2\.000|€/);
  });
});
