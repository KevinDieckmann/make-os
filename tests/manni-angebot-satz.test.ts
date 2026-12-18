// ─── Manni — „Mach ein Angebot für <Kontakt> über <Produkt>“ per Satz (18.12.; lib/manni/angebot-satz.ts, crm_vorschlag Art angebot_entwurf) ─────────
// Geprüft:
//   · Preise NIE aus der Eingabe des Modells ohne Abgleich mit der Produktliste: Listenpreis gilt; eigener Preis, Rabatt, freie Position nur mit der
//     ausdrücklichen Angabe der Person (sichtbar an der Karte) — nach fremdem Text gar nicht.
//   · Fehlt Produkt, Preis, Empfänger oder Gesellschaft → Rückfrage, keine Karte.
//   · Karte: Was · Wofür · Betrag aus dem Bestand · Link. Das Ja speichert NUR einen Entwurf (keine Nummer); geänderter Listenpreis bis zum Ja → 409.
//   · Sicht Privat bekommt nichts (keine Namen, keine Preise). Konto „nur Business“: kein Produkt einer Privat-Einheit, Stellen → 403.
//   · Kanal (Telegram/WhatsApp) gibt Stellen nie frei. Fremder Haushalt: nichts.
// Eigener Datenordner, erfundene Konten und Daten (@example.invalid), kein Netz, kein Modell.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Leistung } from '@/lib/crm/typen';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-angebot-satz-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-angebot-satz';
process.env.MAKE_OS_OHNE_APPLE = '1';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU']) delete process.env[n];

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
vi.mock('@/lib/manni/vault', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/vault')>()), brainAnweisung: async () => '' }));

import { positionenAusSatz, produktFinden, listenpreiseGelten } from '@/lib/manni/angebot-satz';
import { meldungVon } from '@/lib/werkzeuge/vertrag';

const HAUS = 'haus-as';
const J = '2026-10-01T10:00:00.000Z';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });

const produkt = (id: string, name: string, x: Partial<Leistung> = {}): Leistung => ({
  id, name, typ: 'projekt', stufe: 'kern', preis: { betrag: 2000, einheit: 'pauschal', basis: 'einmalig' }, lieferumfang: [], gesellschaft: 'ug', status: 'aktiv',
  angebot: { leistungstext: `Leistungstext ${name}` }, ...x,
} as Leistung);
const DIAGNOSE = produkt('p-diagnose', 'Diagnose-Paket');
const BEGLEITUNG = produkt('p-begleitung', 'Begleitung Monat', {
  typ: 'retainer' as Leistung['typ'], preis: { betrag: 1500, einheit: 'Monat netto', basis: 'monat' },
  preise: [{ id: 'pt-grund', art: 'monatlich', betragCent: 150000, rolle: 'grund' }, { id: 'pt-workshop', art: 'fest', betragCent: 50000, rolle: 'option', text: 'Workshop vor Ort' }],
});
const ALT = produkt('p-alt', 'Altes Paket', { status: 'eingestellt' });
const OFFEN = produkt('p-offen', 'Sonderprojekt', { preis: { betrag: 0, einheit: 'pauschal', basis: 'einmalig' } });
const PRIVAT_MARKE = 'PRIVAT-PRODUKT-MARKE';
const PRIVAT = produkt('p-privat', PRIVAT_MARKE, { gesellschaft: 'kdc' });
const LISTE = [DIAGNOSE, BEGLEITUNG, ALT, OFFEN];

describe('Positionen nur aus der Produktliste (rein)', () => {
  it('Listenpreis, Titel und Text kommen aus dem Produkt — das Modell nennt nur das Produkt', () => {
    const r = positionenAusSatz([{ produkt: 'Diagnose' }], LISTE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.positionen).toHaveLength(1);
    expect(r.positionen[0]).toMatchObject({ leistungId: 'p-diagnose', titel: 'Diagnose-Paket', einzelpreisCent: 200000, menge: 1, basis: 'einmalig', ustSatz: 19 });
    expect(r.positionen[0].text).toContain('Leistungstext');
    expect(r.abweichungen).toEqual([]);
    expect(r.merker).toEqual([{ p: 'p-1', l: 'p-diagnose', c: 200000 }]);
    expect(r.zeilen[0]).toContain('2.000,00');
    expect(r.gesellschaften).toEqual(['ug']);
  });
  it('ein Preis aus der Eingabe, der nicht dem Listenpreis entspricht → Rückfrage, keine Position', () => {
    const r = positionenAusSatz([{ produkt: 'p-diagnose', einzelpreis: 1 }], LISTE);
    expect(r).toMatchObject({ ok: false, klasse: 'eingabe' });
    if (!r.ok) { expect(r.fehler).toContain('2.000,00'); expect(r.fehler).toMatch(/Rückfrage/); }
    // Derselbe Betrag wie die Liste ist kein eigener Preis.
    expect(positionenAusSatz([{ produkt: 'p-diagnose', einzelpreis: 2000 }], LISTE)).toMatchObject({ ok: true, abweichungen: [] });
  });
  it('eigener Preis und Rabatt nur mit der ausdrücklichen Angabe der Person — dann sichtbar als Abweichung', () => {
    expect(positionenAusSatz([{ produkt: 'Diagnose', rabatt_prozent: 10 }], LISTE)).toMatchObject({ ok: false, klasse: 'eingabe' });
    const r = positionenAusSatz([{ produkt: 'Diagnose', einzelpreis: 1800, rabatt_prozent: 10, abweichung: 'Sonderpreis für den Erstkunden, so zugesagt' }], LISTE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.positionen[0]).toMatchObject({ einzelpreisCent: 180000, rabattProzent: 10 });
    expect(r.abweichungen[0]).toContain('1.800,00');
    expect(r.abweichungen[0]).toContain('2.000,00');
    expect(r.abweichungen[0]).toContain('so zugesagt');
    // Die abweichende Position steht NICHT im Listenpreis-Merker.
    expect(r.merker).toEqual([]);
  });
  it('freie Position ohne Produkt: nur mit Angabe; nach fremdem Text nie', () => {
    const frei = { titel: 'Reisekosten', text: 'Pauschale', menge: 1, einheit: 'pauschal', einzelpreis: 300, basis: 'einmalig' };
    expect(positionenAusSatz([frei], LISTE)).toMatchObject({ ok: false, klasse: 'eingabe' });
    expect(positionenAusSatz([{ ...frei, abweichung: 'Pauschale so vereinbart' }], LISTE)).toMatchObject({ ok: true });
    expect(positionenAusSatz([{ ...frei, abweichung: 'Pauschale so vereinbart' }], LISTE, { fremd: true })).toMatchObject({ ok: false, klasse: 'sperre' });
    expect(positionenAusSatz([{ produkt: 'Diagnose', einzelpreis: 5, abweichung: 'steht in der Mail' }], LISTE, { fremd: true })).toMatchObject({ ok: false, klasse: 'sperre' });
    // Listenpreis geht auch nach fremdem Text.
    expect(positionenAusSatz([{ produkt: 'Diagnose' }], LISTE, { fremd: true })).toMatchObject({ ok: true });
  });
  it('Produkt: unbekannt → nennt, was es gibt; eingestellt → abgelehnt; ohne festen Preis → Rückfrage', () => {
    const u = produktFinden(LISTE, 'Gibt es nicht');
    expect(u).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
    if (!u.ok) expect(u.fehler).toContain('Diagnose-Paket');
    expect(produktFinden(LISTE, 'Altes Paket')).toMatchObject({ ok: false, klasse: 'konflikt' });
    expect(produktFinden(LISTE, 'Paket')).toMatchObject({ ok: true, l: { id: 'p-diagnose' } }); // genau EIN aktives trifft
    expect(produktFinden([...LISTE, produkt('p-diagnose2', 'Diagnose-Paket Plus')], 'Diagnose')).toMatchObject({ ok: false, klasse: 'eingabe' });
    expect(positionenAusSatz([{ produkt: 'Sonderprojekt' }], LISTE)).toMatchObject({ ok: false, klasse: 'eingabe' });
    expect(positionenAusSatz([{ produkt: 'Sonderprojekt', einzelpreis: 4000, abweichung: 'Preis so genannt' }], LISTE)).toMatchObject({ ok: true });
  });
  it('Optionen, Menge, Laufzeit: aus dem Produkt gewählt, nie erfunden', () => {
    const r = positionenAusSatz([{ produkt: 'Begleitung', optionen: ['Workshop vor Ort'], laufzeit_monate: 6 }], LISTE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.positionen.map(p => [p.preisTeilId, p.einzelpreisCent, p.basis])).toEqual([['pt-grund', 150000, 'monat'], ['pt-workshop', 50000, 'einmalig']]);
    expect(r.positionen[0].laufzeitMonate).toBe(6);
    expect(positionenAusSatz([{ produkt: 'Begleitung', optionen: ['Gibt es nicht'] }], LISTE)).toMatchObject({ ok: false, klasse: 'eingabe' });
    expect(positionenAusSatz([{ produkt: 'Diagnose', menge: -1 }], LISTE)).toMatchObject({ ok: false });
    expect(positionenAusSatz([], LISTE)).toMatchObject({ ok: false, klasse: 'eingabe' });
  });
  it('beim Ja: geänderter Listenpreis, eingestelltes Produkt oder gedrehte Karte → Satz für die 409', () => {
    const r = positionenAusSatz([{ produkt: 'Diagnose' }], LISTE);
    if (!r.ok) throw new Error(r.fehler);
    expect(listenpreiseGelten(r.merker, r.positionen, LISTE)).toBeNull();
    expect(listenpreiseGelten(r.merker, r.positionen, [{ ...DIAGNOSE, preis: { ...DIAGNOSE.preis, betrag: 2500 } }])).toMatch(/Listenpreis.*geändert/);
    expect(listenpreiseGelten(r.merker, r.positionen, [{ ...DIAGNOSE, status: 'eingestellt' }])).toMatch(/nicht mehr aktiv/);
    expect(listenpreiseGelten(r.merker, [{ ...r.positionen[0], einzelpreisCent: 1 }], LISTE)).toMatch(/neu vorbereiten/);
    expect(listenpreiseGelten(undefined, r.positionen, LISTE)).toBeNull(); // Altkarten ohne Merker: wie bisher
  });
  it('nichts Persönliches in den Regeln (Plattform-Regel)', () => {
    const roh = readFileSync('lib/manni/angebot-satz.ts', 'utf8') + readFileSync('lib/manni/geld-satz.ts', 'utf8');
    expect(roh).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation/i);
  });
});

describe('Server: Satz → Karte → Ja speichert nur den Entwurf', () => {
  let db: typeof import('@/lib/store/local-db');
  let W: typeof import('@/lib/manni/werkzeuge');
  let stapel: typeof import('@/lib/manni/stapel');
  let speicher: typeof import('@/lib/crm/speicher');
  let stapelRoute: { POST: (r: Request) => Promise<Response> };
  const lauf = (eingabe: Record<string, unknown>, person?: string, kontext?: Record<string, unknown>) =>
    (W.WERKZEUGE.crm_vorschlag.lauf as (e: unknown, o: string, p?: string, k?: unknown) => Promise<import('@/lib/werkzeuge/vertrag').WerkzeugRueckgabe>)({ art: 'angebot_entwurf', ...eingabe }, 'http://test', person, kontext);
  const offene = async () => (await stapel.lies('offen')).filter(v => v.bezug?.art === 'crm');
  const entscheiden = async (id: string, person: string) => {
    const r = await stapelRoute.POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers: sitzung(person), body: JSON.stringify({ id, entscheidung: 'freigeben' }) }));
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  };
  const crmSaeen = async (leistungen: Leistung[]) => db.saveJson('crm', { ...speicher.leererBestand(), leistungen: leistungen.map(l => ({ ...l, geaendert: J })) });

  beforeAll(async () => {
    db = await import('@/lib/store/local-db');
    speicher = await import('@/lib/crm/speicher');
    await db.saveJson('konten', { konten: [
      konto('k1', 'inh', 'inhaber'), konto('k2', 'partner', 'mitglied', { finanzRecht: 'business' }), konto('k3', 'fremd', 'mitglied', { haushalt: 'anderes-haus' }),
    ], einladungen: [] });
    await db.saveJson('kontakte', { kontakte: [{ id: 'c-erika1', vorname: 'Erika', nachname: 'Beispiel', email: 'erika@example.invalid', firma: 'Probe Werke', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01' }] });
    await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: [
      { id: 'ug', firmierung: 'Beispiel Betrieb GmbH', strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', kurz: 'BSP' },
      { id: 'kdc', firmierung: 'Beispiel Einzelunternehmen', strasse: 'Privatweg 2', plz: '12345', ort: 'Musterstadt' },
    ] });
    await crmSaeen([...LISTE, PRIVAT]);
    W = await import('@/lib/manni/werkzeuge');
    stapel = await import('@/lib/manni/stapel');
    stapelRoute = await import('@/app/api/manni/stapel/route') as unknown as typeof stapelRoute;
  });
  afterAll(async () => {
    await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => null);
    rmSync(ordner, { recursive: true, force: true });
  });

  it('fehlt etwas, fragt Manni nach — keine Karte: kein Empfänger, kein Produkt, erfundener Preis', async () => {
    expect(meldungVon(await lauf({ positionen: [{ produkt: 'Diagnose' }] }, 'inh'))).toMatch(/Für wen/);
    expect(meldungVon(await lauf({ kontakt: 'c-erika1' }, 'inh'))).toMatch(/positionen fehlen/);
    expect(meldungVon(await lauf({ kontakt: 'c-erika1', positionen: [{ produkt: 'Diagnose', einzelpreis: 99 }] }, 'inh'))).toMatch(/Rückfrage nötig.*2\.000,00/);
    expect(meldungVon(await lauf({ kontakt: 'c-erika1', positionen: [{ titel: 'Beratung', einzelpreis: 500 }] }, 'inh'))).toMatch(/kein Produkt aus der Produktliste/);
    expect(await offene()).toHaveLength(0);
  });

  it('„Mach ein Angebot für Erika über das Diagnose-Paket“: Karte mit Listenpreis, Absender aus dem Produkt — das Ja speichert NUR den Entwurf', async () => {
    const r = await lauf({ kontakt: 'Erika', positionen: [{ produkt: 'Diagnose' }] }, 'inh');
    expect(meldungVon(r)).toMatch(/VORGESCHLAGEN, NICHT AUSGEFÜHRT/);
    expect((await speicher.ladeCrm()).angebote ?? []).toHaveLength(0);
    const [v] = await offene();
    expect(v.titel).toContain('Angebots-Entwurf');
    // Was · Wofür · Betrag aus dem Bestand · Link
    expect(v.nachher).toContain('Erika Beispiel');
    expect(v.nachher).toContain('2.000,00');
    expect(v.nachher).toContain('2.380,00'); // brutto aus dem Rechenkern (19 %)
    expect(v.nachher).toContain('alle Preise aus der Produktliste');
    expect(v.nachher).toContain('aus dem Produkt');
    expect(v.nachher).toContain('/os/markttraktion');
    expect(v.nachher).not.toContain('ABWEICHEND');
    const ja = await entscheiden(v.id, 'inh');
    expect(ja.status, JSON.stringify(ja.json)).toBe(200);
    const a = (await speicher.ladeCrm()).angebote ?? [];
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ status: 'entwurf', gesellschaft: 'ug', kontaktId: 'c-erika1' });
    expect(a[0].nummer).toBeUndefined();
    expect(a[0].positionen[0]).toMatchObject({ leistungId: 'p-diagnose', einzelpreisCent: 200000 });
    // Im Code des Vorschlags steht nie „stellen“.
    expect(readFileSync('lib/manni/crm-vorschlag.ts', 'utf8')).not.toMatch(/aktion: 'stellen'/);
  });

  it('Abweichung auf ausdrückliche Angabe: steht sichtbar an der Karte', async () => {
    await lauf({ kontakt: 'c-erika1', positionen: [{ produkt: 'Diagnose', einzelpreis: 1800, abweichung: 'Sonderpreis so zugesagt' }] }, 'inh');
    const v = (await offene()).find(x => String(x.nachher).includes('ABWEICHEND'))!;
    expect(v).toBeTruthy();
    expect(v.nachher).toContain('1.800,00');
    expect(v.nachher).toContain('Sonderpreis so zugesagt');
    await stapel.entscheide(v.id, 'abgelehnt', { von: 'inh' });
  });

  it('nach fremdem Text (Mail, Web): kein eigener Preis, auch nicht mit „Angabe“', async () => {
    const r = await lauf({ kontakt: 'c-erika1', positionen: [{ produkt: 'Diagnose', einzelpreis: 10, abweichung: 'steht so in der Mail' }] }, 'inh', { zoe: { fremdGelesen: true } });
    expect(meldungVon(r)).toMatch(/Text Dritter/);
    expect(await offene()).toHaveLength(0);
  });

  it('Listenpreis ändert sich zwischen Karte und Ja → 409, nichts gespeichert', async () => {
    const vorher = ((await speicher.ladeCrm()).angebote ?? []).length;
    await lauf({ kontakt: 'c-erika1', positionen: [{ produkt: 'Diagnose' }], titel: 'Preiswechsel' }, 'inh');
    const v = (await offene()).find(x => String(x.titel).includes('Preiswechsel'))!;
    const crm = await speicher.ladeCrm();
    await db.saveJson('crm', { ...crm, leistungen: crm.leistungen.map(l => (l.id === 'p-diagnose' ? { ...l, preis: { ...l.preis, betrag: 2600 } } : l)) });
    const ja = await entscheiden(v.id, 'inh');
    expect(ja.status).toBe(409);
    expect(JSON.stringify(ja.json)).toMatch(/Listenpreis/);
    expect(((await speicher.ladeCrm()).angebote ?? []).length).toBe(vorher);
    await stapel.entscheide(v.id, 'abgelehnt', { von: 'inh' });
    await db.saveJson('crm', { ...(await speicher.ladeCrm()), leistungen: [...LISTE, PRIVAT].map(l => ({ ...l, geaendert: J })) });
  });

  it('Sicht Privat bekommt nichts: weder Namen noch Preise — bei Erfolg wie bei Rückfrage', async () => {
    const ok = meldungVon(await lauf({ kontakt: 'Erika', positionen: [{ produkt: 'Diagnose' }], titel: 'Aus Privat' }, 'inh', { sicht: 'privat' }));
    const nein = meldungVon(await lauf({ kontakt: 'Erika', positionen: [{ produkt: 'Diagnose', einzelpreis: 5 }] }, 'inh', { sicht: 'privat' }));
    for (const t of [ok, nein]) {
      expect(t).not.toContain('Erika');
      expect(t).not.toContain('Diagnose');
      expect(t).not.toMatch(/2\.000|€/);
    }
    for (const v of (await offene()).filter(x => String(x.titel).includes('Aus Privat'))) await stapel.entscheide(v.id, 'abgelehnt', { von: 'inh' });
  });

  it('Konto „nur Business“: kein Produkt einer Privat-Einheit; Entwurf ja, Stellen nein (403)', async () => {
    const privat = meldungVon(await lauf({ kontakt: 'c-erika1', positionen: [{ produkt: PRIVAT_MARKE }] }, 'partner'));
    expect(privat).toMatch(/Kein Produkt/);
    expect(privat).not.toMatch(/\[p-privat\]/);
    expect(meldungVon(await lauf({ kontakt: 'c-erika1', gesellschaft: 'kdc', positionen: [{ produkt: 'Diagnose' }] }, 'partner'))).not.toMatch(/VORGESCHLAGEN/);
    // Volle Mitglieder sehen das Produkt der Privat-Einheit.
    expect(meldungVon(await lauf({ kontakt: 'c-erika1', positionen: [{ produkt: PRIVAT_MARKE }], titel: 'Inhaber privat' }, 'inh'))).toMatch(/VORGESCHLAGEN/);
    for (const v of (await offene()).filter(x => String(x.titel).includes('Inhaber privat'))) await stapel.entscheide(v.id, 'abgelehnt', { von: 'inh' });
    // Entwurf des Partners für ein Business-Produkt: Karte und Ja.
    expect(meldungVon(await lauf({ kontakt: 'c-erika1', positionen: [{ produkt: 'Begleitung' }], titel: 'Vom Partner' }, 'partner'))).toMatch(/VORGESCHLAGEN/);
    const v = (await offene()).find(x => String(x.titel).includes('Vom Partner'))!;
    const ja = await entscheiden(v.id, 'partner');
    expect(ja.status, JSON.stringify(ja.json)).toBe(200);
    const entwurf = ((await speicher.ladeCrm()).angebote ?? []).find(a => a.titel === 'Vom Partner')!;
    expect(entwurf).toMatchObject({ status: 'entwurf', gesellschaft: 'ug' });
    // Stellen: die Route lehnt für „nur Business“ ab (lib/crm/nur-business.ts) — auch über Mannis Aktion wie ein Klick.
    const { POST } = await import('@/app/api/crm/angebot/route');
    const direkt = await POST(new Request('http://test/api/crm/angebot', { method: 'POST', headers: sitzung('partner'), body: JSON.stringify({ aktion: 'stellen', id: entwurf.id }) }));
    expect(direkt.status).toBe(403);
    const { AKTION } = await import('@/lib/manni/aktionen');
    const { aktionAusfuehren } = await import('@/lib/manni/aktion-werkzeug');
    expect(await aktionAusfuehren(AKTION.get('angebot_stellen')!, { id: entwurf.id }, 'mk-test-stellen', 'partner', true, 'irgendein-stand')).toMatchObject({ status: 403 });
    expect(((await speicher.ladeCrm()).angebote ?? []).find(a => a.id === entwurf.id)).toMatchObject({ status: 'entwurf' });
  });

  it('Kanal gibt nie frei: „Angebot stellen“ über Telegram/WhatsApp bzw. den Dienstweg → 403', async () => {
    const S = await import('@/lib/manni/freigabe-schutz');
    const karte = { werkzeug: 'aktion_vorbereiten', eingabe: { aktion: 'angebot_stellen', felder: { id: 'ang-x' }, stand: 's' } };
    expect(S.freigabeWegPruefen(karte, { dienst: false, per: 'klick', stand: 's', kanal: 'telegram' })).toMatchObject({ status: 403 });
    expect(S.freigabeWegPruefen(karte, { dienst: false, per: 'klick', stand: 's', kanal: 'whatsapp' })).toMatchObject({ status: 403 });
    expect(S.freigabeWegPruefen(karte, { dienst: false, per: 'wort', stand: 's' })).toMatchObject({ status: 409 });
    const { AKTION } = await import('@/lib/manni/aktionen');
    const { aktionAusfuehren } = await import('@/lib/manni/aktion-werkzeug');
    expect(await aktionAusfuehren(AKTION.get('angebot_stellen')!, { id: 'ang-x' }, 'mk-test-kanal', 'inh', false, 's')).toMatchObject({ status: 403 });
  });

  it('Gegenprüfung: der Prozess-Schritt an einem Fall, der NUR ein Mandat trägt, bekommt weiter seinen Entwurf (Positionen aus dem Mandat)', async () => {
    const vorher = await db.loadJson<Record<string, unknown>>('crm');
    await db.saveJson('crm', { ...vorher, mandate: [{
      id: 'm-nur-mandat', kunde: 'Probe Werke', kontaktIds: [], titel: 'Begleitung', art: 'retainer', gesellschaft: 'ug', status: 'aktiv', leistungId: 'p-diagnose', vertragUnterschrieben: true,
      start: '2026-01-01', verlaengerung: 'offen', honorar: { betrag: 2000, basis: 'einmalig', netto: true }, ustSatz: 19, ziele: [],
      health: { beteiligung: null, umsetzung: null, wirkung: null, zahlung: null, stimmung: null }, leistungen: [], offen: [], geaendert: J,
    }] });
    try {
      // Ohne Mandat bleibt es bei der Rückfrage — auch mit `positionen_aus`.
      expect(meldungVon(await lauf({ gesellschaft: 'ug', positionen_aus: 'fall' }, 'inh'))).toMatch(/Für wen/);
      const r = meldungVon(await lauf({ gesellschaft: 'ug', positionen_aus: 'fall', mandat: 'm-nur-mandat', titel: 'Aus dem Mandat' }, 'inh'));
      expect(r).toMatch(/VORGESCHLAGEN/);
      const v = (await offene()).find(x => String(x.titel).includes('Aus dem Mandat'))!;
      expect(v.nachher).toContain('2.000,00');
      await stapel.entscheide(v.id, 'abgelehnt', { von: 'inh' });
    } finally { await db.saveJson('crm', vorher); }
  });

  it('fremder Haushalt und ohne Person: nichts', async () => {
    const vorher = (await offene()).length;
    expect(meldungVon(await lauf({ kontakt: 'Erika', positionen: [{ produkt: 'Diagnose' }] }, 'fremd'))).not.toMatch(/VORGESCHLAGEN|Erika|2\.000/);
    expect(meldungVon(await lauf({ kontakt: 'Erika', positionen: [{ produkt: 'Diagnose' }] }))).not.toMatch(/VORGESCHLAGEN|Erika|2\.000/);
    expect((await offene()).length).toBe(vorher);
  });
});

// Gegenprüfung 18.12.: zwei Lücken, die der erste Durchgang nicht abdeckte.
describe('Gegenprüfung: nichts still gekürzt', () => {
  it('freie Position mit überlangem Titel → abgelehnt statt gekürzt', async () => {
    const { positionenAusSatz } = await import('@/lib/manni/angebot-satz');
    const { ANGEBOT_GRENZEN } = await import('@/lib/crm/angebote');
    const r = positionenAusSatz([{ titel: 'x'.repeat(ANGEBOT_GRENZEN.titel + 1), einzelpreis: 10, abweichung: 'ausdrücklich so genannt' }], []);
    expect(r).toMatchObject({ ok: false, klasse: 'eingabe' });
    expect(r.ok ? '' : r.fehler).toMatch(/nichts gekürzt/);
  });
});
