// Brevo Paket B (13.11.) — Markttraktion aus Brevo. Wächter:
//  · Ohne Schalter (Vorgabe `make`) ist der Traktions-Index genau der bisherige — keine Brevo-Werte, alle Kennzahlen, die Grundlage bleibt.
//  · Mit Schalter: die Brevo-Kennungen tragen die Tageswerte aus Brevo, Kartei-Kennzahlen (`BREVO_FAELLT_WEG`) und die Grundlage fehlen.
//  · Neue Angebote und neue Netzwerken-Erfassungen → 409 „läuft jetzt in Brevo“; Bestehendes bleibt lesbar/bedienbar.
//  · Sicht: Konten „nur Business“ und „operativ“ sehen die Kennzahlen, ein fremder Haushalt nichts.
//  · Navigation unter `brevo`: nur Überblick und Events, alte Adressen landen auf der Kennzahlen-Seite mit Hinweis.
// Erfundene Daten, kein Netz.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { leererBestand } from '../lib/crm/speicher';
import { traktionsIndex, TRAKTION_KENNZAHLEN, GRUNDLAGE } from '../lib/crm/traktion-index';
import { BREVO_FAELLT_WEG, BREVO_IM_INDEX, brevoVerlaufMischen, brevoStandText, type BrevoQuelle } from '../lib/brevo/traktion';
import type { Kontakt } from '../lib/make-one/crm';

// Datenordner VOR allen Imports (local-db liest ihn beim Laden).
const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-mt-'));
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-brevo-mt', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus',
    MAKE_OS_BRAIN_INDEX: p.join(o, 'brain-index.sqlite'), MAKE_VAULT_DIR: p.join(o, 'vault'), NEXT_PUBLIC_MAKE_BAU: '',
  });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});


const HEUTE = '2026-11-13';
const tagVor = (i: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - i); return d.toISOString().slice(0, 10); };
const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({ id: `c-${id}`, vorname: id, nachname: 'Beispiel', eignung: '', prio: '', stufe: 'neu', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...x });
const gespraech = (i: number) => ({ am: `${tagVor(i)}T09:00:00.000Z`, art: 'gespraech' as const, von: 'kevin' as const, text: 'Gespräch' });
const KONTAKTE = [k('a', { aktivitaeten: [gespraech(1), gespraech(3)] }), k('b', { aktivitaeten: [gespraech(2)] })];

/** Ein Tag aus Brevo — alle Kennungen gesetzt, Quoten als Anteil (0–1) wie Brevo sie liefert. */
const brevoTag = (am: string, sql = 7) => ({
  am,
  werte: { sql_30: sql, erstgespraeche: 9, umsatz_ziel: 80, zyklus: 40, haengt_wert: 5, ohne_schritt: 1, win_rate: 30, followup_puenktlich: 90, ueberfaellig: 0,
    gespraeche: 20, anfragen_90: 12, newsletter_netto: 4, abmeldequote: 0.002, marketing_anteil: 0.4 } as Record<string, number | null>,
  gruende: {}, quellen: { sql_30: 'Brevo · Deals' },
});
const quelle = (tage = [brevoTag(tagVor(1), 5), brevoTag(HEUTE, 7)]): BrevoQuelle => ({ tage, zustand: 'ok', letzterErfolg: `${HEUTE}T08:30:00.000Z` });
const alleIds = (pi: ReturnType<typeof traktionsIndex>) => pi.saeulen.flatMap(s => s.kennzahlen.map(x => x.id));
const kz = (pi: ReturnType<typeof traktionsIndex>, id: string) => pi.saeulen.flatMap(s => s.kennzahlen).find(x => x.id === id);

describe('Traktions-Index mit und ohne Brevo (rein)', () => {
  it('ohne Schalter: genau der bisherige Index — alle Kennzahlen, Grundlage da, keine Brevo-Quelle', () => {
    const ohne = traktionsIndex({ kontakte: KONTAKTE, crm: leererBestand(), heute: HEUTE });
    const auchOhne = traktionsIndex({ kontakte: KONTAKTE, crm: leererBestand(), heute: HEUTE, brevo: undefined });
    expect(JSON.stringify(auchOhne)).toBe(JSON.stringify(ohne));
    expect(alleIds(ohne).sort()).toEqual(TRAKTION_KENNZAHLEN.map(x => x.id).sort());
    expect(ohne.saeulen.map(s => s.id)).toContain('grundlage');
    expect(JSON.stringify(ohne)).not.toContain('aus Brevo');
    expect(kz(ohne, 'gespraeche')?.wert).toBe(3);
  });

  it('mit Schalter: Brevo-Werte (Quoten in Prozent), Kartei-Kennzahlen und Grundlage fallen weg', () => {
    const pi = traktionsIndex({ kontakte: KONTAKTE, crm: leererBestand(), heute: HEUTE, brevo: quelle() });
    const ids = alleIds(pi);
    for (const id of BREVO_FAELLT_WEG) expect(ids, id).not.toContain(id);
    for (const id of GRUNDLAGE) expect(ids, id).not.toContain(id);
    expect(pi.saeulen.map(s => s.id)).not.toContain('grundlage');
    for (const id of BREVO_IM_INDEX) expect(ids, id).toContain(id);
    expect(kz(pi, 'sql_30')).toMatchObject({ wert: 7 });
    expect(kz(pi, 'gespraeche')).toMatchObject({ wert: 20 });               // Brevo, nicht die 3 Gespräche der Kartei
    expect(kz(pi, 'marketing_anteil')?.wert).toBeCloseTo(40);
    expect(kz(pi, 'abmeldequote')?.wert).toBeCloseTo(0.2);
    expect(kz(pi, 'sql_30')?.quelle).toMatch(/^aus Brevo · Stand 13\.11\. 09:30/);
    expect(kz(pi, 'sql_30')?.details).toEqual([]);                       // keine Personen, keine Deals aus der Kartei
    expect(pi.index).not.toBeNull();
  });

  it('mit Schalter, noch kein Abgleich: grau mit Grund, nie eine erfundene Null', () => {
    const pi = traktionsIndex({ kontakte: KONTAKTE, crm: leererBestand(), heute: HEUTE, brevo: { tage: [], zustand: 'nie' } });
    for (const id of BREVO_IM_INDEX) {
      const x = kz(pi, id);
      expect(x?.ampel, id).toBe('grau');
      expect(x?.quelle, id).toBe('Noch kein Abgleich mit Brevo');
    }
    expect(brevoStandText(undefined)).toBe('noch kein Abgleich');
  });

  it('Verlauf je Kennzahl aus den Brevo-Tagen (im Fenster, Index nicht erfunden)', () => {
    const v = brevoVerlaufMischen([{ tag: tagVor(1), index: 50, saeulen: {}, werte: { sql_30: 2 } }], quelle([brevoTag(tagVor(5), 1), brevoTag(tagVor(1), 5), brevoTag(HEUTE, 7)]));
    expect(v.map(p => p.tag)).toEqual([tagVor(1), HEUTE]);
    expect(v[0]).toMatchObject({ index: 50, werte: { sql_30: 5 } });
    expect(v[1]).toMatchObject({ index: null, werte: { sql_30: 7 } });
    expect((v[1].werte as Record<string, number | null>).marketing_anteil).toBeCloseTo(40);
  });
});

// ── Routen ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const HAUS = 'haus-brevo';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher[0].toUpperCase()}${speicher.slice(1)} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, ...extra });
const KONTEN = [
  konto('k1', 'inhaberin', 'inhaber', { haushalt: HAUS }),
  konto('k2', 'partner', 'mitglied', { haushalt: HAUS, finanzRecht: 'business' }),
  konto('k3', 'vertrieb', 'mitglied', { haushalt: HAUS, finanzRecht: 'business', operativ: true }),
  konto('k4', 'fremd', 'mitglied', { haushalt: 'anderes-haus' }),
];
type H = (r: Request, ctx?: unknown) => Promise<Response>;
const rufe = async (h: H, pfad: string, person: string, method = 'GET', body?: unknown) => {
  const r = await h(new Request(`http://test${pfad}`, { method, headers: { 'content-type': 'application/json', 'x-make-user': person }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({}) });
  return { status: r.status, text: await r.text() };
};

let db: typeof import('@/lib/store/local-db');
let memo: typeof import('@/lib/store/memo');
// Seit der Prüfung 13.11. (B1) gilt „CRM in Brevo“ nur mit Einrichtung UND Schalter — der Test setzt beides (erfundener Schlüssel, kein Netz).
const brevoAn = async () => {
  vi.stubEnv('BREVO_API_KEY', 'xkeysib-' + 'a1b2c3d4'.repeat(8) + '-PruefSchluesselNurTest');
  await db.saveJson('brevo-einstellungen', { stufen: {}, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: {} });
  await db.saveJson('brevo-kennzahlen', { tage: { [HEUTE]: { ...brevoTag(HEUTE), roh: {} } }, zustand: 'ok', fehlversuche: 0, letzterErfolg: `${HEUTE}T08:30:00.000Z` });
};

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  memo = await import('@/lib/store/memo');
});
beforeEach(async () => {
  vi.unstubAllEnvs();
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  memo.memoLeeren?.();
  await db.saveJson('konten', { konten: KONTEN, einladungen: [] });
  await db.saveJson('kontakte', { kontakte: KONTAKTE });
});
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  rmSync(ordner, { recursive: true, force: true, maxRetries: 3 });
});

describe('Neues entsteht in Brevo — 409', () => {
  it('Angebot: ohne Schalter wie bisher, mit Schalter neues Angebot und neue Version → 409, nichts gespeichert', async () => {
    const { POST } = await import('../app/api/crm/angebot/route');
    const vorher = await rufe(POST as H, '/api/crm/angebot', 'inhaberin', 'POST', { aktion: 'speichern', felder: { titel: 'Beispiel' } });
    expect(vorher.status).not.toBe(409);
    await brevoAn();
    const neu = await rufe(POST as H, '/api/crm/angebot', 'inhaberin', 'POST', { aktion: 'speichern', felder: { titel: 'Beispiel zwei' } });
    expect(neu.status).toBe(409);
    expect(JSON.parse(neu.text)).toMatchObject({ brevo: true, fehler: expect.stringContaining('läuft jetzt in Brevo') });
    const version = await rufe(POST as H, '/api/crm/angebot', 'inhaberin', 'POST', { aktion: 'version', id: 'ang-gibt-es-nicht' });
    expect(version.status).toBe(409);
    const crm = await db.loadJson<{ angebote?: { titel?: string }[] }>('crm');
    expect((crm?.angebote ?? []).some(a => a.titel === 'Beispiel zwei')).toBe(false);
  });

  it('Netzwerken: neue Erfassung → 409, Danke-Mails bestehender Erfassungen bleiben bedienbar', async () => {
    const { POST } = await import('../app/api/netzwerken/route');
    await brevoAn();
    // Seit B7 (Prüfung 13.11.) prüft die Route erst die Erfassung (Zeitpunkt), dann „läuft in Brevo“ — ein ungültiger Körper ist 400.
    expect((await rufe(POST as H, '/api/netzwerken', 'inhaberin', 'POST', { aktion: 'erfassen', id: 'egal' })).status).toBe(400);
    const r = await rufe(POST as H, '/api/netzwerken', 'inhaberin', 'POST', { aktion: 'erfassen', erfassungId: '6f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f', erfasstAm: new Date().toISOString(), eventId: 'ev-x', kontakt: { vorname: 'Anna', nachname: 'Beispiel' }, schritt: 'nur-kontakt', zustaendig: 'inhaberin' });
    expect(r.status).toBe(409);
    expect(JSON.parse(r.text)).toMatchObject({ brevo: true });
    const danke = await rufe(POST as H, '/api/netzwerken', 'inhaberin', 'POST', { aktion: 'danke-raus', eventId: 'ev-x', kontaktId: 'kaputt' });
    expect(danke.status).toBe(400);                                     // geprüft wie bisher, nicht „läuft in Brevo“
  });
});

describe('Sicht: wer sieht die Kennzahlen aus Brevo', () => {
  it('ohne Schalter: Antwort wie bisher (crmQuelle make, kein brevo-Feld)', async () => {
    const { GET } = await import('../app/api/crm/traktion/route');
    const r = await rufe(GET as H, '/api/crm/traktion', 'inhaberin');
    expect(r.status).toBe(200);
    const j = JSON.parse(r.text);
    expect(j.crmQuelle).toBe('make');
    expect(j.brevo).toBeUndefined();
  });

  it('mit Schalter: Inhaberin, „nur Business“ und „operativ“ sehen die Brevo-Kennzahlen; fremder Haushalt nichts', async () => {
    await brevoAn();
    const { GET } = await import('../app/api/crm/traktion/route');
    for (const p of ['inhaberin', 'partner', 'vertrieb']) {
      const r = await rufe(GET as H, '/api/crm/traktion', p);
      expect(r.status, p).toBe(200);
      const j = JSON.parse(r.text);
      expect(j.crmQuelle, p).toBe('brevo');
      expect(j.brevo, p).toMatchObject({ link: 'https://app.brevo.com', zustand: 'ok' });
      expect(r.text, p).toContain('aus Brevo');
    }
    const fremd = await rufe(GET as H, '/api/crm/traktion', 'fremd');
    expect(fremd.status).toBe(403);
    expect(fremd.text).not.toContain('Brevo');
  });
});

describe('Navigation unter Brevo (rein)', () => {
  it('alte Adressen der Kartei führen auf die Kennzahlen-Seite mit Hinweis — Überblick, Events und ein bestehendes Angebot bleiben', async () => {
    const { brevoUmleitung, BREVO_KENNZAHLEN_HINWEIS } = await import('../lib/brevo/sicht');
    for (const s of ['kontakte', 'firmen', 'deals', 'followup', 'qualifizierung', 'angebot']) expect(brevoUmleitung({ s }), s).toBe(BREVO_KENNZAHLEN_HINWEIS);
    expect(brevoUmleitung({ s: 'sales' }), 'alter Reiter Sales').toBe(BREVO_KENNZAHLEN_HINWEIS);
    expect(brevoUmleitung({ s: 'angebot', k: 'ang-1' }), 'bestehendes Angebot lesen').toBeNull();
    expect(brevoUmleitung({})).toBeNull();
    expect(brevoUmleitung({ s: 'ueberblick' })).toBeNull();
    expect(brevoUmleitung({ s: 'event' })).toBeNull();
    expect(brevoUmleitung({ s: 'besuche' })).toBeNull();
  });

  it('das Menü der Markttraktion zeigt unter Brevo nur Überblick und Events — ohne Schalter alles wie bisher', async () => {
    const { MARKTTRAKTION_WERKZEUG, werkzeugKontext, werkzeugPunkte } = await import('../lib/make-one/werkzeuge');
    const ohne = werkzeugPunkte(MARKTTRAKTION_WERKZEUG, werkzeugKontext('/os/markttraktion', '', false, { space: 'business' })).map(p => p.id);
    const mit = werkzeugPunkte(MARKTTRAKTION_WERKZEUG, werkzeugKontext('/os/markttraktion', '', false, { space: 'business', crmBrevo: true })).map(p => p.id);
    expect(ohne.length).toBeGreaterThan(4);
    expect(ohne).toContain('kontakte');
    expect(mit).toEqual(['ueberblick', 'marketing', 'events']);
    expect(werkzeugPunkte(MARKTTRAKTION_WERKZEUG, werkzeugKontext('/os/markttraktion', '', false, { crmBrevo: true }), 'fuss')).toEqual([]);
    expect((MARKTTRAKTION_WERKZEUG.automation as { sichtbar?: (k: unknown) => boolean }).sichtbar?.(werkzeugKontext('/os/markttraktion', '', false, { crmBrevo: true }))).toBe(false);
  });

  it('Marketing unter Brevo: Inhalte bleiben (Social, Redaktion, Newsletter, Positionierung), CRM-nahe Ansichten → Kennzahlen, Start Social', async () => {
    const { brevoUmleitung, BREVO_KENNZAHLEN_HINWEIS, BREVO_MARKETING_ZIEL, BREVO_MARKETING_NAME } = await import('../lib/brevo/sicht');
    for (const a of ['social', 'redaktion', 'newsletter', 'positionierung']) expect(brevoUmleitung({ s: 'marketing', a }), a).toBeNull();
    expect(brevoUmleitung({ s: 'marketing', a: 'redaktion', k: 'b-1' }), 'Link auf einen Beitrag').toBeNull();
    for (const a of ['uebersicht', 'anfragen', 'funde', 'segmente', 'kampagnen']) expect(brevoUmleitung({ s: 'marketing', a }), a).toBe(BREVO_KENNZAHLEN_HINWEIS);
    expect(brevoUmleitung({ s: 'sales', a: 'kampagnen' }), 'alter Sales-Reiter Kampagnen').toBe(BREVO_KENNZAHLEN_HINWEIS);
    expect(brevoUmleitung({ s: 'marketing' }), 'ohne Ansicht → Start Social').toBe(BREVO_MARKETING_ZIEL);
    expect(brevoUmleitung({ s: 'marketing', a: 'check' }), 'Innovations-Check liegt unter Website').toBeNull();
    expect(BREVO_MARKETING_ZIEL).toContain('a=social');
    const { MARKTTRAKTION_WERKZEUG, werkzeugKontext, werkzeugPunkte } = await import('../lib/make-one/werkzeuge');
    const ohne = werkzeugPunkte(MARKTTRAKTION_WERKZEUG, werkzeugKontext('/os/markttraktion', '', false, { space: 'business' })).find(p => p.id === 'marketing');
    const mit = werkzeugPunkte(MARKTTRAKTION_WERKZEUG, werkzeugKontext('/os/markttraktion', '', false, { space: 'business', crmBrevo: true })).find(p => p.id === 'marketing');
    expect(ohne).toMatchObject({ label: 'Marketing', href: '/os/markttraktion?s=marketing' });
    expect(mit).toMatchObject({ label: BREVO_MARKETING_NAME, href: BREVO_MARKETING_ZIEL });
    const an = werkzeugPunkte(MARKTTRAKTION_WERKZEUG, werkzeugKontext('/os/markttraktion', '?s=marketing&a=social', false, { crmBrevo: true })).find(p => p.id === 'marketing');
    expect(an?.an).toBe(true);
  });

  it('Schnellsuche ohne Netzwerken, Handy-Leiste höchstens fünf Einträge ohne Netzwerken', async () => {
    const { SEITEN_SUCHE, seitenFuer } = await import('../lib/make-one/seiten');
    const { HANDY_LEISTE_BREVO } = await import('../lib/brevo/sicht');
    expect(seitenFuer(SEITEN_SUCHE, { nurBusiness: false }).some(s => s.id === 'netzwerken')).toBe(true);
    expect(seitenFuer(SEITEN_SUCHE, { nurBusiness: false, crmBrevo: true }).some(s => s.id === 'netzwerken')).toBe(false);
    expect(seitenFuer(SEITEN_SUCHE, { nurBusiness: false, crmBrevo: true }).length).toBe(seitenFuer(SEITEN_SUCHE, { nurBusiness: false }).length - 1);
    expect(HANDY_LEISTE_BREVO.length).toBeLessThanOrEqual(5);
    expect(HANDY_LEISTE_BREVO).not.toContain('Netzwerken');
  });
});

describe('Verbesserung planen (rein)', () => {
  it('eine rote Kennzahl wird eine Aufgabe, ein Meilenstein oder ein Ziel — Business, Marke im Text, keine Personen', async () => {
    const { massnahmeAnfrage, massnahmeMarke, verbesserbar } = await import('../lib/brevo/massnahme');
    const kz = { id: 'sql_30', label: 'Neue SQL · 30 Tage', ampel: 'rot' as const, anzeige: '2' };
    const a = massnahmeAnfrage('aufgabe', kz, 'egal');
    expect(a).toMatchObject({ url: '/api/tasks/create', method: 'POST', body: { title: 'Neue SQL · 30 Tage verbessern', space: 'business', priority: 'high' } });
    expect(String(a.body.description)).toContain(massnahmeMarke('sql_30'));
    const m = massnahmeAnfrage('meilenstein', kz, 'ms-1');
    expect(m).toMatchObject({ url: '/api/state/meilensteine', method: 'PATCH' });
    expect((m.body.ops as { eintrag: Record<string, unknown> }[])[0].eintrag).toMatchObject({ id: 'ms-1', space: 'business' });
    const z = massnahmeAnfrage('ziel', kz, 'z-1');
    expect(z).toMatchObject({ url: '/api/state/ziele', method: 'PATCH', body: { horizont: 'quartal' } });
    expect(String((z.body.ops as { eintrag: { notiz: string } }[])[0].eintrag.notiz)).toContain('[kennzahl:sql_30]');
    expect(() => massnahmeAnfrage('aufgabe', { ...kz, id: 'x y' }, 'a')).toThrow();
    expect(verbesserbar('rot') && verbesserbar('gelb')).toBe(true);
    expect(verbesserbar('gruen') || verbesserbar('grau')).toBe(false);
  });

  it('„n Maßnahmen offen“ zählt nur Offenes je Kennzahl', async () => {
    const { massnahmenZaehlen, massnahmenText } = await import('../lib/brevo/massnahme');
    const n = massnahmenZaehlen({
      aufgaben: [{ description: 'x [kennzahl:sql_30]', offen: true }, { description: '[kennzahl:sql_30]', offen: false }, { description: 'ohne', offen: true }],
      meilensteine: [{ messlatte: '[kennzahl:sql_30] und [kennzahl:win_rate]', erledigt: false }, { messlatte: '[kennzahl:win_rate]', erledigt: true }],
      ziele: [{ notiz: '[kennzahl:gespraeche]' }],
    });
    expect(n).toEqual({ sql_30: 2, win_rate: 1, gespraeche: 1 });
    expect(massnahmenText(1)).toBe('1 Maßnahme offen');
    expect(massnahmenText(3)).toBe('3 Maßnahmen offen');
    expect(massnahmenText(0)).toBeNull();
  });
});

describe('Brevo-Karte: Auswahl und Zuordnung (Paket B)', () => {
  it('auswahlAus: nur Kennung + Name von Listen und Feldern, Unbekanntes fällt weg', async () => {
    const { auswahlAus } = await import('../lib/brevo/auswahl');
    const a = auswahlAus(
      { lists: [{ id: 7, name: 'Newsletter', totalSubscribers: 120, folderId: 1 }, { id: 'x', name: 'kaputt' }, { id: 9 }] },
      [{ internalName: 'herkunft', label: 'Herkunft', attributeTypeName: 'single-select', attributeOptions: [{ key: 'm', value: 'Kampagne' }, { key: 'e', value: 'Empfehlung' }] }, { internalName: 'böse name', label: 'X' }],
    );
    expect(a).toEqual({ listen: [{ id: 7, name: 'Newsletter' }], dealFelder: [{ name: 'herkunft', label: 'Herkunft', werte: ['Kampagne', 'Empfehlung'] }] });
    expect(auswahlAus(null, { nicht: 'liste' })).toEqual({ listen: [], dealFelder: [] });
  });

  it('GET ?nur=auswahl: nur ein Inhaber per Sitzung; Konten nur Speichername + Vorname, nie Adressen', async () => {
    const { GET } = await import('../app/api/brevo/route');
    for (const p of ['partner', 'vertrieb']) expect((await rufe(GET as H, '/api/brevo?nur=auswahl', p)).status, p).toBe(403);
    expect((await rufe(GET as H, '/api/brevo?nur=auswahl', 'fremd')).status).toBe(403);
    const r = await rufe(GET as H, '/api/brevo?nur=auswahl', 'inhaberin');
    expect(r.status).toBe(200);
    const j = JSON.parse(r.text);
    expect(j.konten).toEqual([{ id: 'inhaberin', name: 'Inhaberin' }, { id: 'partner', name: 'Partner' }, { id: 'vertrieb', name: 'Vertrieb' }]);
    expect(r.text).not.toContain('@example.invalid');
    expect(j.fehler).toBe('Brevo ist nicht eingerichtet.');
  });

  it('Karte: keine Farb-Literale, Schalter mit Rückfrage und Ereignis, Speichern mit Stand', async () => {
    const { readFileSync } = await import('node:fs');
    const q = readFileSync(path.join(process.cwd(), 'components/os/brevo/BrevoKarte.tsx'), 'utf8');
    expect(q).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(q).toContain('bestaetigen(');
    expect(q).toContain('new Event(BREVO_GEAENDERT)');
    expect(q).toContain("stand: l.stand");
    expect(q).toMatch(/inhaber && l && e &&/);
    const v = readFileSync(path.join(process.cwd(), 'components/os/VerbindungenView.tsx'), 'utf8');
    expect(v).toContain('<BrevoKarte');
  });
});
