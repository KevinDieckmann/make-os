// ─── Manni-Lücken 2 + 9 (23.12.): Kampagnen-Motor und Prospecting ──────────────────────────────────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz, kein Modell. Je Aktion: Modus Privat lehnt ab · ohne Sitzung (Dienstweg/Kanal)
// keine Ausführung · Route-Fehler (404/409/413) werden durchgereicht · bei Fehler ist nichts geschrieben. Dazu die Lese-Ergänzungen
// (`kampagnen_lage` mit Zielen ohne Art.-18-Kontakte, `funde_stand` Teil `zielliste`) und der Funde-Import aus dem Chat-Anhang.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-luecken-2-9-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-luecken-2-9', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault'), NEXT_PUBLIC_MAKE_BAU: '' });
  for (const k of ['MAKE_OS_DATEN_SCHLUESSEL', 'ANTHROPIC_API_KEY']) delete process.env[k];
  return o;
});

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { AKTION, aktionPruefen, nurMitSitzung } from '@/lib/manni/aktionen';
import { AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_WERKZEUG, AKTION_NUR_BUSINESS, MANNI_STAPEL_ART } from '@/lib/manni/aktion-werkzeug';
import { reiheAusText } from '@/lib/manni/aktionen/marketing';
import { kontenSaeen } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
type Lauf = (i: Record<string, unknown>, o: string, p?: string, k?: never) => Promise<unknown>;
const text = (r: unknown) => (typeof r === 'string' ? r : JSON.stringify(r));
const fehl = (r: unknown) => !!r && typeof r === 'object' && (r as { ok?: boolean }).ok === false;
const altesFetch = globalThis.fetch;
let netz = 0;

const NEU = ['kampagne_reihe_setzen', 'kampagne_ziel_stoppen', 'kampagne_reihe_zuruecknehmen', 'zielliste_setzen', 'zielliste_aendern', 'zielliste_entfernen', 'prospect_uebernehmen'];
const REIHE = JSON.stringify([
  { kanal: 'mail', tagAbstand: 0, betreff: 'Erfundener Betreff', text: 'Guten Tag, ein erfundener Text.' },
  { kanal: 'anruf', tagAbstand: 3, leitfaden: 'Kurz nachfragen.' },
]);

let db: typeof import('@/lib/store/local-db');
let KP = '';
const vorbereiten = (aktion: string, felder: Record<string, unknown>, person: string | null = 'person-a', sicht: 'privat' | 'business' = 'business') =>
  (AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf as Lauf)({ aktion, felder }, 'http://test', person ?? undefined, { sicht } as never).then(text);
const karten = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni' && v.status === 'offen');
const karteZu = async (aktion: string) => (await karten()).filter(v => v.eingabe.aktion === aktion).at(-1)!;
const ja = (k: Vorschlag, sitzung = true, person = 'person-a') => MANNI_STAPEL_ART.freigeben(k, person, { sitzung });
const kampagne = async () => ((await import('@/lib/crm/speicher')).ladeCrm()).then(c => c.kampagnen.find(k => k.id === KP)!);
const prospects = async () => ((await db.loadJson<{ prospects?: Record<string, unknown>[] }>('prospects'))?.prospects ?? []);

beforeAll(async () => {
  globalThis.fetch = (async (url: unknown) => { netz++; throw new Error(`Netz im Test gesperrt: ${String(url).slice(0, 80)}`); }) as typeof fetch;
  await kontenSaeen();
  db = await import('@/lib/store/local-db');
  const kontakt = (id: string, extra: Record<string, unknown> = {}) => ({ id, vorname: 'Erika', nachname: `Probe ${id}`, email: `${id}@example.invalid`, stufe: 'gespraech', kreis: 'B', aktivitaeten: [], einwilligungen: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });
  await db.saveJson('kontakte', { kontakte: [kontakt('c-erika-01'), kontakt('c-art18-01', { vorname: 'Arne', eingeschraenkt: { seit: '2026-10-02', grund: 'Antrag', von: 'person-a' } })] });
  await db.saveJson('tasks', { tasks: [], projects: [] });
  const { POST } = await import('@/app/api/crm/kampagnen/route');
  const r = await POST(new Request('http://test/api/crm/kampagnen', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': 'person-a' }, body: JSON.stringify({ aktion: 'planen', playbook: 'eigen' }) }));
  expect(r.status, await r.clone().text()).toBeLessThan(300);
  const crm = await import('@/lib/crm/speicher');
  KP = (await crm.ladeCrm()).kampagnen[0].id;
  const st = (art: 'kontakt' | 'firma', id: string) => ({ art, id, schritt: 0, faelligAm: '2026-12-01', status: 'offen' as const, verlauf: [] });
  await crm.aendereCrm(c => ({ ...c,
    firmen: [...c.firmen, { id: 'f-erfunden', name: 'Erfundene Ziel GmbH' } as never],
    kampagnen: c.kampagnen.map(k => (k.id === KP ? { ...k, name: 'Erfundene Kampagne', zielStaende: [st('kontakt', 'c-erika-01'), st('kontakt', 'c-art18-01'), st('firma', 'f-erfunden')] } as never : k)) }), { art: 'import', person: 'person-a' } as never);
});
afterAll(() => { globalThis.fetch = altesFetch; rmSync(ordner, { recursive: true, force: true }); });
beforeEach(async () => { await stapelLeeren(); });

describe('Katalog', () => {
  it('jede neue Aktion: Route freigeschaltet, nur per Sitzung, Business, Lese-Werkzeug genannt; Löschen ist Wirkung `loeschen`', () => {
    for (const id of NEU) {
      const a = AKTION.get(id)!;
      expect(a, id).toBeTruthy();
      expect(AKTION_ROUTEN[a.route], id).toBeTypeOf('function');
      expect(nurMitSitzung(a), id).toBe(true);
      expect(a.bereich === 'marketing' || a.bereich === 'vertrieb', id).toBe(true);
      expect(a.liestAus, id).toBe(id.startsWith('kampagne_') ? 'kampagnen_lage' : 'funde_stand');
    }
    expect(AKTION.get('zielliste_entfernen')!.wirkung).toBe('loeschen');
    expect(AKTION.get('kampagne_reihe_setzen')!.vorschau({ kampagneId: 'kp-x1', schritte: REIHE })).toMatch(/2 Schritte.*es geht nichts raus/);
  });
  it('Reihe: JSON geprüft wie im Motor, leere Reihe abgelehnt, nichts gekürzt', () => {
    expect(reiheAusText(REIHE).ok).toBe(true);
    expect(reiheAusText('kein json').ok).toBe(false);
    expect(reiheAusText('[]').ok).toBe(false);
    expect(reiheAusText(JSON.stringify([{ kanal: 'mail', tagAbstand: 0 }])).ok).toBe(false);
    expect(aktionPruefen('kampagne_reihe_setzen', { kampagneId: 'kp-x1', schritte: REIHE, neuJeTag: 500 }).ok).toBe(false);
    expect(aktionPruefen('kampagne_ziel_stoppen', { kampagneId: 'kp-x1', zielArt: 'kontakt', zielId: 'f-erfunden' }).ok).toBe(false);
  });
  it('Anfrage-Körper wie die Oberfläche', () => {
    const k = 'mk-1234abcd-0000';
    expect(AKTION.get('kampagne_ziel_stoppen')!.anfrage({ kampagneId: 'kp-x1', zielArt: 'firma', zielId: 'f-1' }, k)).toEqual({ aktion: 'stoppen', kampagneId: 'kp-x1', ziel: { art: 'firma', id: 'f-1' } });
    expect(AKTION.get('kampagne_reihe_zuruecknehmen')!.anfrage({ kampagneId: 'kp-x1' }, k)).toEqual({ aktion: 'reihe-zuruecknehmen', kampagneId: 'kp-x1' });
    expect(AKTION.get('prospect_uebernehmen')!.anfrage({ company: 'Erfunden GmbH', domain: 'erfunden.example', industry: 'Software' }, k)).toEqual({ aktion: 'firma', firma: { name: 'Erfunden GmbH', webseite: 'erfunden.example', branche: 'Software' } });
    expect(AKTION.get('prospect_uebernehmen')!.anfrage({ company: 'Erfunden GmbH', vorname: 'Eva' }, k)).toMatchObject({ aktion: 'anlegen', weg: 'prospecting', id: 'c-1234abcd-0000', person: { vorname: 'Eva', firma: 'Erfunden GmbH' } });
    expect(AKTION.get('zielliste_entfernen')!.anfrage({ id: 'p-a-1' }, k, 'st')).toEqual({ ops: [{ op: 'delete', id: 'p-a-1', stand: 'st' }] });
  });
});

describe('Modus und Zugang', () => {
  const GUELTIG: Record<string, Record<string, unknown>> = {
    kampagne_reihe_setzen: { kampagneId: 'kp-x1', schritte: REIHE }, kampagne_ziel_stoppen: { kampagneId: 'kp-x1', zielArt: 'firma', zielId: 'f-erfunden' },
    kampagne_reihe_zuruecknehmen: { kampagneId: 'kp-x1' }, zielliste_setzen: { company: 'Erfunden GmbH' }, zielliste_aendern: { id: 'p-a-1', status: 'qualifiziert' },
    zielliste_entfernen: { id: 'p-a-1' }, prospect_uebernehmen: { company: 'Erfunden GmbH' },
  };
  it('Modus Privat: für keine Aktion eine Karte; fremder Haushalt und ohne Person auch nicht', async () => {
    for (const id of NEU) expect(await vorbereiten(id, GUELTIG[id], 'person-a', 'privat'), id).toContain(AKTION_NUR_BUSINESS);
    expect(await vorbereiten('zielliste_setzen', GUELTIG.zielliste_setzen, 'gast')).toMatch(/Haushalt/);
    expect(await vorbereiten('zielliste_setzen', GUELTIG.zielliste_setzen, null)).toMatch(/Keine Person/);
    expect(await karten()).toHaveLength(0);
  });
});

describe('Kampagnen-Motor (Lücke 2)', () => {
  it('kampagnen_lage mit EINER Kampagne zeigt die Ziele mit Kennung + Name — Art.-18-Kontakt fehlt', async () => {
    const { CRM_LESE_LAEUFE } = await import('@/lib/manni/crm-werkzeuge');
    const r = text(await (CRM_LESE_LAEUFE.kampagnen_lage as unknown as Lauf)({ kampagne: KP }, 'http://test', 'person-a', { sicht: 'business' } as never));
    expect(r).toContain('firma:f-erfunden Erfundene Ziel GmbH');
    expect(r).toContain('kontakt:c-erika-01');
    expect(r).not.toContain('c-art18-01');
    expect(r).not.toContain('Arne');
    expect(r).toMatch(/1 eingeschränkte ausgeblendet/);
  });

  it('Reihe setzen: Karte → ohne Sitzung nichts → Klick speichert; unbekannte Kampagne 404 durchgereicht, nichts geschrieben', async () => {
    expect(await vorbereiten('kampagne_reihe_setzen', { kampagneId: KP, schritte: REIHE, neuJeTag: 5 })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('kampagne_reihe_setzen');
    expect(await ja(k, false)).toMatchObject({ ok: false, status: 403 });
    expect((await kampagne()).sequenz).toBeUndefined();
    expect(await ja(k, true, 'person-b')).toMatchObject({ ok: false, status: 403 });
    const r = await ja(k);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect((await kampagne()).sequenz).toHaveLength(2);
    expect((await kampagne()).neuJeTag).toBe(5);

    await stapelLeeren();
    const vorher = JSON.stringify(await (await import('@/lib/crm/speicher')).ladeCrm().then(c => c.kampagnen));
    expect(await vorbereiten('kampagne_reihe_setzen', { kampagneId: 'kp-gibt-es-nicht', schritte: REIHE })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('kampagne_reihe_setzen'))).toMatchObject({ ok: false, status: 404 });
    expect(JSON.stringify(await (await import('@/lib/crm/speicher')).ladeCrm().then(c => c.kampagnen))).toBe(vorher);
  });

  it('Ziel stoppen: ohne Sitzung nichts; Klick stoppt; läuft nicht (mehr) → 404 durchgereicht', async () => {
    expect(await vorbereiten('kampagne_ziel_stoppen', { kampagneId: KP, zielArt: 'firma', zielId: 'f-erfunden' })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('kampagne_ziel_stoppen');
    expect(await ja(k, false)).toMatchObject({ ok: false, status: 403 });
    expect((await kampagne()).zielStaende!.find(z => z.id === 'f-erfunden')!.status).toBe('offen');
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await kampagne()).zielStaende!.find(z => z.id === 'f-erfunden')!.status).toBe('gestoppt');

    await stapelLeeren();
    expect(await vorbereiten('kampagne_ziel_stoppen', { kampagneId: KP, zielArt: 'firma', zielId: 'f-nicht-dabei' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('kampagne_ziel_stoppen'))).toMatchObject({ ok: false, status: 404 });
    expect((await kampagne()).zielStaende!.find(z => z.id === 'c-erika-01')!.status).toBe('offen');
  });

  it('Vorab-Freigabe zurücknehmen: nur per Sitzung; ein Konto „nur Business“ darf nicht steuern → 403 durchgereicht', async () => {
    expect(await vorbereiten('kampagne_reihe_zuruecknehmen', { kampagneId: KP })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('kampagne_reihe_zuruecknehmen');
    expect(await ja(k, false)).toMatchObject({ ok: false, status: 403 });
    expect(await ja(k)).toMatchObject({ ok: true });
    await stapelLeeren();
    expect(await vorbereiten('kampagne_reihe_zuruecknehmen', { kampagneId: KP }, 'team-c')).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('kampagne_reihe_zuruecknehmen'), true, 'team-c')).toMatchObject({ ok: false, status: 403 });
  });
});

describe('Prospecting (Lücke 9)', () => {
  it('Zielliste setzen → lesen (funde_stand teil zielliste, gekapselt) → ändern mit Stand (409 bei fremder Änderung) → löschen nur per Klick', async () => {
    expect(await vorbereiten('zielliste_setzen', { company: 'Erfundene Ziel AG', industry: 'Software', region: 'Beispielstadt' })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('zielliste_setzen');
    expect(await ja(k, false)).toMatchObject({ ok: false, status: 403 });
    expect(await prospects()).toHaveLength(0);
    expect(await ja(k)).toMatchObject({ ok: true });
    const [p] = await prospects();
    expect(p).toMatchObject({ company: 'Erfundene Ziel AG', status: 'neu', industry: 'Software' });
    const id = String(p.id);
    expect(id).toMatch(/^p-erfundene-ziel-ag-/);

    const { KUNDENGEWINNUNG_WERKZEUGE } = await import('@/lib/manni/kundengewinnung-werkzeuge');
    const lese = (person: string | undefined, sicht: 'privat' | 'business') => (KUNDENGEWINNUNG_WERKZEUGE.funde_stand.lauf as Lauf)({ teil: 'zielliste' }, 'http://test', person, { sicht } as never);
    const l = String((await lese('person-a', 'business') as { meldung: string }).meldung);
    expect(l).toMatch(/ZIELLISTE · 1 Einträge · neu 1/);
    expect(l).toContain(id);
    expect(l.split('\n')[0]).not.toContain('Erfundene Ziel AG');
    expect(fehl(await lese('person-a', 'privat'))).toBe(true);
    expect(fehl(await lese(undefined, 'business'))).toBe(true);

    await stapelLeeren();
    expect(await vorbereiten('zielliste_aendern', { id, status: 'qualifiziert' })).toMatch(/NICHT AUSGEFÜHRT/);
    const a = await karteZu('zielliste_aendern');
    // Inzwischen ändert jemand den Eintrag in der Oberfläche — der Stand der Karte passt nicht mehr.
    const { PATCH } = await import('@/app/api/state/prospects/route');
    const r = await PATCH(new Request('http://test/api/state/prospects', { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-make-user': 'person-b' }, body: JSON.stringify({ ops: [{ op: 'teil', id, felder: { region: 'Andere Stadt' } }] }) }));
    expect(r.status, await r.clone().text()).toBeLessThan(300);
    expect(await ja(a)).toMatchObject({ ok: false, status: 409 });
    expect((await prospects())[0].status).toBe('neu');
    await stapelLeeren();
    expect(await vorbereiten('zielliste_aendern', { id, status: 'qualifiziert' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('zielliste_aendern'))).toMatchObject({ ok: true });
    expect((await prospects())[0]).toMatchObject({ status: 'qualifiziert', region: 'Andere Stadt' });
    expect(await vorbereiten('zielliste_aendern', { id: 'p-gibt-es-nicht', status: 'verworfen' })).toMatch(/Nicht gefunden/);

    await stapelLeeren();
    expect(await vorbereiten('zielliste_entfernen', { id })).toMatch(/NICHT AUSGEFÜHRT/);
    const w = await karteZu('zielliste_entfernen');
    expect(await ja(w, false)).toMatchObject({ ok: false, status: 403 });
    expect(await prospects()).toHaveLength(1);
    expect(await ja(w)).toMatchObject({ ok: true });
    expect(await prospects()).toHaveLength(0);
  });

  it('In die Kartei übernehmen: Firma bzw. Person über den Weg der Oberfläche; Dublette → 409 durchgereicht, nichts doppelt', async () => {
    const crm = await import('@/lib/crm/speicher');
    expect(await vorbereiten('prospect_uebernehmen', { company: 'Neue Erfunden KG', industry: 'Handel' })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('prospect_uebernehmen');
    expect(await ja(k, false)).toMatchObject({ ok: false, status: 403 });
    expect((await crm.ladeCrm()).firmen.some(f => f.name === 'Neue Erfunden KG')).toBe(false);
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await crm.ladeCrm()).firmen.some(f => f.name === 'Neue Erfunden KG')).toBe(true);

    await stapelLeeren();
    const anzahl = async () => ((await db.loadJson<{ kontakte: unknown[] }>('kontakte'))?.kontakte ?? []).length;
    const vorher = await anzahl();
    // Dieselbe Adresse wie ein bestehender Kontakt → Dublette.
    expect(await vorbereiten('prospect_uebernehmen', { company: 'Neue Erfunden KG', vorname: 'Erika', nachname: 'Probe c-erika-01', email: 'c-erika-01@example.invalid' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await ja(await karteZu('prospect_uebernehmen'))).toMatchObject({ ok: false, status: 409 });
    expect(await anzahl()).toBe(vorher);
  });

  it('Funde-Import aus dem Chat-Anhang: Vorschau zählt, Grenze 200 (nie gekürzt), Route-Fehler 409 durchgereicht, Privat/ohne Person nichts', async () => {
    const { aufgabenDateiAblegen } = await import('@/lib/dateien/aufgaben-ablage');
    const { manniEingang } = await import('@/lib/manni/chat-eingang');
    const { DATEI_EINGANG_WERKZEUGE, EINGANG_NUR_BUSINESS, VORSCHAU_VERALTET } = await import('@/lib/manni/datei-eingang');
    const { HAUS } = await import('./fixtures/agenten-kern');
    const hoch = async (name: string, inhalt: string) => {
      const e = manniEingang('business');
      return (await aufgabenDateiAblegen(HAUS, 'person-a', { projektId: e.projektId, bereich: e.bereich, notiz: e.notiz }, { bytes: Buffer.from(inhalt, 'utf8'), name, typ: 'text/plain' as never })).id;
    };
    const fund = (i: number) => ({ name: `Erfundener Betrieb ${i}`, branche: 'gastro', website: `https://betrieb-${i}.example` });
    const klein = await hoch('funde.txt', JSON.stringify({ format: 'make-os-funde', funde: [fund(1), fund(2)] }));
    const gross = await hoch('funde-gross.txt', JSON.stringify({ format: 'make-os-funde', funde: Array.from({ length: 201 }, (_, i) => fund(i)) }));
    const falsch = await hoch('notiz.txt', 'nur ein Satz');
    const w = (name: 'datei_eingang' | 'datei_importieren', input: Record<string, unknown>, person: string | undefined, sicht: 'privat' | 'business' = 'business') =>
      DATEI_EINGANG_WERKZEUGE[name].lauf(input, 'http://test', person, { sicht } as never);

    const v = text(await w('datei_eingang', { datei: klein, ziel: 'funde' }, 'person-a'));
    expect(v).toMatch(/FUNDE-IMPORT-VORSCHAU .*2 Funde · gastro 2 · nichts gespeichert/);
    expect(v.split('\n')[0]).not.toContain('Erfundener Betrieb');
    const kennung = /vorschau=(fv-[a-f0-9]+)/.exec(v)?.[1] ?? '';
    expect(kennung).not.toBe('');
    expect(text(await w('datei_eingang', { datei: gross, ziel: 'funde' }, 'person-a'))).toMatch(/Höchstens 200 Funde.*201.*Nichts übernommen/);
    expect(fehl(await w('datei_eingang', { datei: falsch, ziel: 'funde' }, 'person-a'))).toBe(true);
    expect(text(await w('datei_eingang', { datei: klein, ziel: 'funde' }, 'person-a', 'privat'))).toContain(EINGANG_NUR_BUSINESS);
    expect(fehl(await w('datei_eingang', { datei: klein, ziel: 'funde' }, undefined))).toBe(true);

    const funde = async () => JSON.stringify(await db.loadJson(`funde--${HAUS}`));
    const vorher = await funde();
    expect(text(await w('datei_importieren', { datei: klein, ziel: 'funde', vorschau: 'fv-00000000000000000000' }, 'person-a'))).toContain(VORSCHAU_VERALTET);
    // Gastro braucht die eingerichtete Kampagne der Homepage-Funde — die Route sagt 409, nichts übernommen.
    const r = await w('datei_importieren', { datei: klein, ziel: 'funde', vorschau: kennung }, 'person-a');
    expect(fehl(r)).toBe(true);
    expect(text(r)).toMatch(/Erst die Kampagne einrichten/);
    expect((r as { klasse?: string }).klasse).toBe('konflikt');
    expect(await funde()).toBe(vorher);
    expect(fehl(await w('datei_importieren', { datei: klein, ziel: 'funde', vorschau: kennung }, 'team-c'))).toBe(true);
    expect(netz).toBe(0);
  });
});
