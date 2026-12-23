// ─── Manni bedient die Kundengewinnung wie die Oberfläche (22.12.) ───────────────────────────────────────────────────────────────────────
// Lücken: Lead außerhalb der Runde (SQL · abgeben · übernehmen · raus), Follow-up erledigen (eigenes direkt) / absagen (Karte), Marketing-Einstellung
// (Karte), Homepage-Funde (Fund von Hand · verwerfen · Abendlauf — Karte, nur per Klick aus der Sitzung), Bühne (Unterreiter des Marketings, Website).
// Je Fähigkeit: Sicht Privat → abgelehnt · fremder Haushalt → abgelehnt · Karte statt Direktwirkung. Erfundene Konten und Daten, kein Netz, kein Modell.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-kg-bedienen-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-kg-bedienen', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
const fundeLaeufe: unknown[] = [];
vi.mock('@/lib/funde/lauf', () => ({ fundeLauf: async (o: unknown) => { fundeLaeufe.push(o); return { ok: true }; } }));

import { CRM_STAPEL_ART, crmVorschlag } from '@/lib/manni/crm-vorschlag';
import { KG_KARTEN_NUR_BUSINESS, KG_NUR_SITZUNG, KG_LEAD_NUR_SITZUNG, KG_SITZUNG_ARTEN, kgNurSitzungText } from '@/lib/manni/kundengewinnung-karten';
import { KUNDENGEWINNUNG_WERKZEUGE, KG_NUR_BUSINESS } from '@/lib/manni/kundengewinnung-werkzeuge';
import type { Vorschlag } from '@/lib/manni/stapel';
import { HAUS, kontenSaeen } from './fixtures/agenten-kern';

afterAll(() => rmSync(ordner, { recursive: true, force: true }));

const T = '2026-09-01T08:00:00.000Z';
const kontakt = (id: string, vorname: string, nachname: string, extra: Record<string, unknown> = {}) =>
  ({ id, vorname, nachname, eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });
const fu = (id: string, zustaendig: string, kontaktId: string) =>
  ({ id, bezug: { art: 'kontakt', id: kontaktId }, kontaktId, art: 'anruf', text: `Erfundenes Follow-up ${id}`, faellig: '2099-01-10', zustaendig, status: 'offen', quelle: 'hand', angelegt: T, geaendert: T });

let db: typeof import('@/lib/store/local-db');
const vorschlag = (eingabe: Record<string, unknown>, person = 'person-a', kontext?: Record<string, unknown>) => crmVorschlag(eingabe, 'http://test', person, kontext as never).then(r => JSON.stringify(r));
const offen = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>()).vorschlaege ?? []).filter(v => v.bezug?.art === 'crm' && v.status === 'offen');
const karte = async (art: string) => (await offen()).find(v => v.eingabe.art === art)!;
const crm = async () => (await db.loadJson<{ followups: Record<string, unknown>[]; einstellungen?: Record<string, unknown> }>('crm'))!;
const erledigen = (i: Record<string, unknown>, person = 'person-a', kontext?: Record<string, unknown>) =>
  KUNDENGEWINNUNG_WERKZEUGE.followup_erledigen.lauf(i, 'http://test', person, kontext as never).then(r => JSON.stringify(r));

beforeAll(async () => {
  await kontenSaeen();
  db = await import('@/lib/store/local-db');
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('kontakte', { kontakte: [
    kontakt('c-anna-0001', 'Anna', 'Beispiel', { firmaId: 'f-beispiel', firma: 'Beispiel GmbH', email: 'anna@example.invalid', besitzer: 'person-a' }),
    kontakt('c-carla-0001', 'Carla', 'Muster', { email: 'carla@example.invalid' }),
    kontakt('c-bernd-0001', 'Bernd', 'Geheimname', { eingeschraenkt: { seit: '2026-09-10', grund: 'Antrag', von: 'person-a' } }),
  ] });
  await db.saveJson('crm', {
    ...leererBestand(),
    firmen: [{ id: 'f-beispiel', name: 'Beispiel GmbH', rolle: 'zielkunde', geaendert: T }],
    followups: [fu('fu-eigen', 'person-a', 'c-anna-0001'), fu('fu-fremd', 'person-b', 'c-carla-0001'), fu('fu-absagen', 'person-a', 'c-carla-0001'), fu('fu-art18', 'person-a', 'c-bernd-0001')],
  });
  const { aendereFunde } = await import('@/lib/funde/speicher');
  await aendereFunde(b => ({ ...b, einstellungen: { ...b.einstellungen, kampagneId: 'kp-homepage', gebiete: ['Gebiet Eins'], branchen: ['gastro'] },
    funde: [{ id: 'fd-eins', name: 'Erfundener Imbiss', branche: 'gastro', status: 'vorbereitet', quelle: 'hand', angelegt: T, geaendert: T } as never] }), { h: HAUS });
});
beforeEach(async () => { await stapelLeeren(); fundeLaeufe.length = 0; });

describe('Tore — Privat und fremder Haushalt bekommen keine Karte', () => {
  it.each([
    { art: 'lead_sql', lead: 'f-beispiel', naechster_schritt: 'Termin', faellig: '2099-02-01', trotzdem: true },
    { art: 'lead_abgeben', lead: 'f-beispiel', an: 'person-b' },
    { art: 'lead_uebernehmen', lead: 'c-carla-0001' },
    { art: 'lead_raus', lead: 'f-beispiel', grund_art: 'kein_interesse' },
    { art: 'followup_absagen', followup: 'fu-absagen' },
    { art: 'marketing_einstellung', ton: 'per Du' },
    { art: 'fund_hand', fund: { name: 'Erfundene Bäckerei', branche: 'gastro' } },
    { art: 'fund_verwerfen', fund_id: 'fd-eins' },
    { art: 'funde_lauf' },
  ])('$art', async (e) => {
    expect(await vorschlag(e, 'person-a', { sicht: 'privat' })).toContain(KG_KARTEN_NUR_BUSINESS);
    expect(await vorschlag(e, 'gast')).toMatch(/"ok":false/);
    expect(await offen()).toHaveLength(0);
  });
  it('followup_erledigen: Privat, fremder Haushalt, ohne Person → abgelehnt', async () => {
    expect(await erledigen({ followup: 'fu-eigen' }, 'person-a', { sicht: 'privat' })).toContain(KG_NUR_BUSINESS);
    expect(await erledigen({ followup: 'fu-eigen' }, 'gast')).toMatch(/"ok":false/);
    expect(JSON.stringify(await KUNDENGEWINNUNG_WERKZEUGE.followup_erledigen.lauf({ followup: 'fu-eigen' }, 'http://test', undefined))).toMatch(/"ok":false/);
    expect((await crm()).followups.find(f => f.id === 'fu-eigen')!.status).toBe('offen');
  });
});

describe('Lead außerhalb der Runde — nur Karte', () => {
  it('SQL ohne Kriterien nur mit trotzdem; Karte ändert nichts', async () => {
    expect(await vorschlag({ art: 'lead_sql', lead: 'f-beispiel', naechster_schritt: 'Termin', faellig: '2099-02-01' })).toMatch(/Noch kein SQL/);
    expect(await vorschlag({ art: 'lead_sql', lead: 'f-beispiel', faellig: '2099-02-01', trotzdem: true })).toMatch(/naechster_schritt und faellig/);
    const r = await vorschlag({ art: 'lead_sql', lead: 'f-beispiel', naechster_schritt: 'Termin', faellig: '2099-02-01', trotzdem: true, wert_monat: 1000 });
    expect(r).toMatch(/brauchtFreigabe|Freigabe|vorbereitet/i);
    expect(await karte('lead_sql')).toBeTruthy();
    expect(((await db.loadJson<{ chancen: unknown[] }>('crm'))!.chancen)).toHaveLength(0);
  });
  it('abgeben nur an eine Person aus dem Team, raus nur mit Grund aus der Liste, Art. 18 nie', async () => {
    expect(await vorschlag({ art: 'lead_abgeben', lead: 'f-beispiel', an: 'beide' })).toMatch(/"ok":false/);
    expect(await vorschlag({ art: 'lead_raus', lead: 'f-beispiel', grund_art: 'erfunden' })).toMatch(/grund_art ist eine von/);
    expect(await vorschlag({ art: 'lead_raus', lead: 'c-bernd-0001', grund_art: 'kein_interesse' })).toMatch(/Art\. 18/);
    expect(await vorschlag({ art: 'lead_raus', lead: 'f-beispiel', grund_art: 'kein_interesse' })).not.toMatch(/"ok":false/);
    const v = await karte('lead_raus');
    expect(v).toBeTruthy();
    expect(JSON.stringify(await db.loadJson('crm'))).not.toMatch(/kein_fit/);
    // Nach dem Klick: der Lead ist raus (derselbe Schreibweg wie Route und „Lead parken“).
    expect(await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: true })).toMatchObject({ ok: true });
    expect(JSON.stringify(await db.loadJson('crm'))).toMatch(/kein_fit/);
  });
});

describe('Härtung 3 (23.12.) — Lead-Karten nur aus der Sitzung und mit Stand', () => {
  it('Befund 1: abgeben · übernehmen · raus nur per Klick aus der Sitzung (wie VON_HAND der Lead-Route)', async () => {
    for (const a of ['lead_abgeben', 'lead_uebernehmen', 'lead_raus']) {
      expect(KG_SITZUNG_ARTEN.has(a), a).toBe(true);
      expect(kgNurSitzungText(a), a).toBe(KG_LEAD_NUR_SITZUNG);
    }
    expect(kgNurSitzungText('fund_hand')).toBe(KG_NUR_SITZUNG);
    await vorschlag({ art: 'lead_uebernehmen', lead: 'c-carla-0001' });
    const v = await karte('lead_uebernehmen');
    const r = await CRM_STAPEL_ART.freigeben(v, 'person-a', {});
    expect(r).toMatchObject({ ok: false, status: 403, fehler: KG_LEAD_NUR_SITZUNG });
    expect((await offen()).some(x => x.id === v.id)).toBe(true);
  });
  it('Befund 6: Lead seit dem Vorbereiten geändert → 409, nichts übernommen', async () => {
    await vorschlag({ art: 'lead_abgeben', lead: 'c-carla-0001', an: 'person-b' });
    const v = await karte('lead_abgeben');
    expect(typeof v.eingabe._stand).toBe('string');
    const k = (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!;
    await db.saveJson('kontakte', { kontakte: k.kontakte.map(x => (x.id === 'c-carla-0001' ? { ...x, besitzer: 'person-a' } : x)) });
    const r = await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: true });
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(JSON.stringify(r)).toMatch(/hat sich geändert/);
    const nachher = (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!.kontakte.find(x => x.id === 'c-carla-0001')!;
    expect(nachher.besitzer).toBe('person-a');
  });
  it('Befund 7: Marketing-Karte zeigt volle Texte und Säulen mit Beschreibung', async () => {
    const lang = 'Erfundene Positionierung ' + 'mit sehr viel Text '.repeat(60);
    await vorschlag({ art: 'marketing_einstellung', positionierung: lang.trim(), saeulen: [{ name: 'Umsetzung', beschreibung: 'Erfundene Beschreibung der Säule' }] });
    const v = await karte('marketing_einstellung');
    expect(v.nachher).toContain(lang.trim());
    expect(v.nachher).toContain('Umsetzung („Erfundene Beschreibung der Säule“)');
  });
});

describe('Follow-up — eigenes erledigen direkt, absagen als Karte', () => {
  it('fremdes Follow-up und Art. 18 werden nicht erledigt', async () => {
    expect(await erledigen({ followup: 'fu-fremd' })).toMatch(/Nur eigene Follow-ups/);
    expect(await erledigen({ followup: 'fu-art18' })).toMatch(/Art\. 18/);
    expect((await crm()).followups.find(f => f.id === 'fu-fremd')!.status).toBe('offen');
  });
  it('eigenes Follow-up: direkt erledigt über die Route', async () => {
    const r = await erledigen({ followup: 'fu-eigen', ergebnis: 'gespraech' });
    expect(r).not.toMatch(/"ok":false/);
    expect((await crm()).followups.find(f => f.id === 'fu-eigen')!.status).toBe('erledigt');
    expect(await erledigen({ followup: 'fu-eigen' })).toMatch(/nicht mehr offen/);
  });
  it('absagen: erst die Karte, dann der Klick', async () => {
    expect(await vorschlag({ art: 'followup_absagen', followup: 'v:schritt:c-anna-0001' })).toMatch(/verschoben/);
    await vorschlag({ art: 'followup_absagen', followup: 'fu-absagen' });
    const v = await karte('followup_absagen');
    expect((await crm()).followups.find(f => f.id === 'fu-absagen')!.status).toBe('offen');
    expect(await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: true })).toMatchObject({ ok: true });
    expect((await crm()).followups.find(f => f.id === 'fu-absagen')!.status).not.toBe('offen');
  });
});

describe('Marketing-Einstellung — Karte, Grenzen nie still gekürzt, Stand', () => {
  it('über der Grenze abgelehnt; Karte; nach dem Klick gespeichert; geändert → 409', async () => {
    expect(await vorschlag({ art: 'marketing_einstellung', ton: 'x'.repeat(301) })).toMatch(/länger als 300/);
    expect(await vorschlag({ art: 'marketing_einstellung' })).toMatch(/nichts zu ändern/);
    await vorschlag({ art: 'marketing_einstellung', ton: 'per Du', saeulen: [{ name: 'Umsetzung', beschreibung: 'Erfundene Säule' }] });
    const v = await karte('marketing_einstellung');
    expect(JSON.stringify(await db.loadJson('crm'))).not.toMatch(/per Du/);
    expect(await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: true })).toMatchObject({ ok: true });
    expect(JSON.stringify(await db.loadJson('crm'))).toMatch(/per Du/);
    // Zweite Karte, dann ändert sich die Einstellung dazwischen → Konflikt.
    await stapelLeeren();
    await vorschlag({ art: 'marketing_einstellung', ton: 'per Sie' });
    const z = await karte('marketing_einstellung');
    const { aendereCrm } = await import('@/lib/crm/speicher');
    await aendereCrm(c => ({ ...c, marketing: { ...((c as { marketing?: Record<string, unknown> }).marketing ?? {}), einstellung: { positionierung: 'dazwischen', icp: '', ton: '', saeulen: [] } } }) as never);
    const r = await CRM_STAPEL_ART.freigeben(z, 'person-a', { sitzung: true });
    expect(r.ok).toBe(false);
  });
});

describe('Homepage-Funde — Karte, nur per Klick aus der eigenen Sitzung', () => {
  it('Fund von Hand: ungültige Branche abgelehnt; Karte; ohne Sitzung 403; mit Sitzung angelegt', async () => {
    expect(await vorschlag({ art: 'fund_hand', fund: { name: 'Erfundene Bäckerei', branche: 'mond' } })).toMatch(/Branche/);
    await vorschlag({ art: 'fund_hand', fund: { name: 'Erfundene Bäckerei', branche: 'gastro', ort: 'Erfundenstadt' } });
    const v = await karte('fund_hand');
    expect(await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: false })).toMatchObject({ ok: false, status: 403, fehler: KG_NUR_SITZUNG });
    const { ladeFunde } = await import('@/lib/funde/speicher');
    expect((await ladeFunde(HAUS)).funde.some(f => f.name === 'Erfundene Bäckerei')).toBe(false);
    const ja = await CRM_STAPEL_ART.freigeben((await offen()).find(x => x.id === v.id)!, 'person-a', { sitzung: true });
    expect(ja).toMatchObject({ ok: true });
    expect((await ladeFunde(HAUS)).funde.some(f => f.name === 'Erfundene Bäckerei')).toBe(true);
  });
  it('Fund verwerfen: unbekannt → nicht gefunden; Karte → verworfen', async () => {
    expect(await vorschlag({ art: 'fund_verwerfen', fund_id: 'fd-gibt-es-nicht' })).toMatch(/gibt es nicht/);
    await vorschlag({ art: 'fund_verwerfen', fund_id: 'fd-eins', grund: 'passt nicht' });
    const v = await karte('fund_verwerfen');
    const { ladeFunde } = await import('@/lib/funde/speicher');
    expect((await ladeFunde(HAUS)).funde.find(f => f.id === 'fd-eins')!.status).toBe('vorbereitet');
    expect(await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: true })).toMatchObject({ ok: true });
    expect((await ladeFunde(HAUS)).funde.find(f => f.id === 'fd-eins')!.status).toBe('verworfen');
  });
  it('Abendlauf: nur Karte, gestartet erst nach dem Klick; ohne Steuer-Recht keine Karte', async () => {
    expect(await vorschlag({ art: 'funde_lauf' }, 'team-c')).toMatch(/"ok":false/);
    await vorschlag({ art: 'funde_lauf' });
    const v = await karte('funde_lauf');
    expect(fundeLaeufe).toHaveLength(0);
    expect(await CRM_STAPEL_ART.freigeben(v, 'person-a', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(fundeLaeufe).toHaveLength(0);
  });
});

describe('Bühne — Marketing-Unterreiter und Website in der Schnellsuche', () => {
  it('jeder Unterreiter hat eine Seite mit Adresse aus WEG', async () => {
    const { SEITEN_SUCHE } = await import('@/lib/make-one/seiten');
    const { WEG } = await import('@/lib/wege');
    const hrefs = SEITEN_SUCHE.map(s => s.href);
    for (const a of ['anfragen', 'funde', 'segmente', 'redaktion', 'newsletter', 'positionierung'] as const) expect(hrefs, a).toContain(WEG.marketing(a));
    expect(hrefs).toContain(WEG.website());
  });
});
