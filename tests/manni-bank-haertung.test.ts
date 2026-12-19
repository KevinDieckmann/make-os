// ─── Manni — Bank-Härtung (18.12.) ───────────────────────────────────────────────────────────────────────────────────────────────
// (1) Geld/Außenwirkung/Löschen nur per Klick aus der Sitzung mit Stand (lib/manni/freigabe-schutz.ts, /api/manni/stapel),
// (2) Ja VOR der Wirkung in der Hash-Kette, fail-closed (zoe-entscheidungen in MONATS_FAMILIEN, `vorabFesthalten`),
// (3) Karten mit Betrag/Empfänger (lib/manni/aktion-geld.ts), Mahnung mit Stand,
// (4) Merksätze gekapselt + Marke `fremd`, kimmi liest keinen mitgeschickten Verlauf,
// (5) Zuhören/Diktat gedrosselt (429), (6) Lese-Werkzeug `brevo_lage` mit Vertrag.
// Eigener Datenordner, erfundene Konten und Daten.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-bank-haertung-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-bank-haertung';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

// Die Kette lässt sich für den Fail-closed-Fall gezielt stören.
let ketteKaputt = false;
vi.mock('@/lib/store/protokoll-kette', async importOriginal => {
  const echt = await importOriginal<typeof import('@/lib/store/protokoll-kette')>();
  return { ...echt, anhaengenVerkettet: async (...a: Parameters<typeof echt.anhaengenVerkettet>) => { if (ketteKaputt) throw new Error('Platte voll (Test)'); return echt.anhaengenVerkettet(...a); } };
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
vi.mock('@/lib/manni/vault', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/vault')>()), brainAnweisung: async () => '' }));

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied') => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus' });
const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': p, 'x-forwarded-for': '127.0.0.1' });
let db: typeof import('@/lib/store/local-db');

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'olaf', 'inhaber'), konto('k2', 'pia', 'mitglied')], einladungen: [] });
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));
beforeEach(() => { ketteKaputt = false; });

async function legeVorschlag(werkzeug: string, eingabe: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const { lege } = await import('@/lib/manni/stapel');
  const { bereichSetzen } = await import('@/lib/manni/stapel');
  const v = await lege({ werkzeug, gruppe: 'aufgaben', titel: `Test ${werkzeug}`, nachher: 'x', eingabe, person: 'olaf', quelle: 'gespraech', ...extra } as never);
  if (v.bereich) return v;
  const r = await bereichSetzen(v.id, 'business', { von: 'olaf' });
  if (!r.ok) throw new Error(r.fehler);
  return r.v;
}
async function entscheiden(headers: Record<string, string>, body: Record<string, unknown>) {
  const { POST } = await import('@/app/api/manni/stapel/route');
  const r = await POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, json: await r.json() as Record<string, unknown> };
}
const entscheidungsDateien = async () => (await import('node:fs')).readdirSync(ordner).filter(n => n.startsWith('zoe-entscheidungen--'));

describe('(1) Rechteklasse und Weg des Ja (rein)', () => {
  it('die strengste Klasse zählt: Vorschlag, Vertrag, Aktions-Katalog', async () => {
    const S = await import('@/lib/manni/freigabe-schutz');
    expect(S.rechteVon({ werkzeug: 'create_task', rechte: 'intern' })).toBe('intern');
    expect(S.rechteVon({ werkzeug: 'create_task', rechte: 'geld' })).toBe('geld');
    expect(S.rechteVon({ werkzeug: 'setze_kontostand' })).toBe('geld');
    expect(S.rechteVon({ werkzeug: 'aktion_vorbereiten', eingabe: { aktion: 'rechnung_stellen' } })).toBe('geld');
    expect(S.rechteVon({ werkzeug: 'aktion_vorbereiten', eingabe: { aktion: 'angebot_stellen' } })).toBe('aussen');
    expect(S.brauchtSitzungsKlick({ werkzeug: 'aktion_vorbereiten', eingabe: { aktion: 'ziel_anlegen' } })).toBe(false);
  });
  it('Dienstweg → 403, Wort → 409 nur-klick, ohne Stand → 409 stand-fehlt; intern bleibt frei', async () => {
    const S = await import('@/lib/manni/freigabe-schutz');
    const geld = { werkzeug: 'setze_kontostand', eingabe: {} };
    expect(S.freigabeWegPruefen(geld, { dienst: true, per: 'klick', stand: 's' })?.code).toBe('nur-sitzung');
    expect(S.freigabeWegPruefen(geld, { dienst: false, per: 'wort', stand: 's' })).toMatchObject({ status: 409, code: 'nur-klick' });
    expect(S.freigabeWegPruefen(geld, { dienst: false, per: 'wort', stand: 's' })?.fehler).toContain('Geld/Außenwirkung nur per Klick');
    expect(S.freigabeWegPruefen(geld, { dienst: false, per: 'klick', stand: null })?.code).toBe('stand-fehlt');
    expect(S.freigabeWegPruefen(geld, { dienst: false, per: 'klick', stand: 's' })).toBeNull();
    const intern = { werkzeug: 'create_task', eingabe: { title: 'x' } };
    expect(S.freigabeWegPruefen(intern, { dienst: true, per: 'wort', stand: null })).toBeNull();
    // nach fremdem Text: seit 19.12. (Sicherheitsprüfung M1) auch intern nur per Klick — per Wort und über einen Kanal nie
    expect(S.freigabeWegPruefen({ ...intern, fremdGelesen: true, rechte: 'intern' }, { dienst: false, per: 'wort', stand: null })).toMatchObject({ status: 409, code: 'nur-klick' });
    expect(S.freigabeWegPruefen({ ...intern, fremdGelesen: true, rechte: 'intern' }, { dienst: true, per: 'wort', stand: 'kanal', kanal: 'whatsapp' })).toMatchObject({ code: 'nur-klick' });
    expect(S.freigabeWegPruefen({ ...intern, fremdGelesen: true, rechte: 'intern' }, { dienst: false, per: 'klick', stand: null })).toBeNull();
    expect(S.wortErlaubt({ werkzeug: 'aktion_vorbereiten', eingabe: { aktion: 'ziel_anlegen', fremd: true, wirkung: 'aussen' } })).toBe(false);
    expect(S.perAus('wort')).toBe('wort');
    expect(S.perAus(undefined)).toBe('klick');
    expect(S.perAus('egal')).toBe('klick');
  });
});

describe('(1)+(2) POST /api/manni/stapel bei Geld', () => {
  it('Dienstweg → 403, per Wort → 409, ohne Stand → 409 — und der Vorschlag bleibt offen', async () => {
    const v = await legeVorschlag('create_task', { title: 'Geldaufgabe' }, { rechte: 'geld' });
    const { vorschlagStand, hole } = await import('@/lib/manni/stapel');
    const stand = vorschlagStand(v);
    expect((await entscheiden(dienst('olaf'), { id: v.id, entscheidung: 'freigeben', stand })).status).toBe(403);
    const w = await entscheiden(sitzung('olaf'), { id: v.id, entscheidung: 'freigeben', stand, per: 'wort' });
    expect(w.status).toBe(409);
    expect(w.json.code).toBe('nur-klick');
    const o = await entscheiden(sitzung('olaf'), { id: v.id, entscheidung: 'freigeben' });
    expect(o.status).toBe(409);
    expect(o.json.code).toBe('stand-fehlt');
    expect((await hole(v.id))?.status).toBe('offen');
    // Ablehnen geht jederzeit, auch ohne Stand.
  });
  it('Kette kaputt → 503, nichts ausgeführt, Vorschlag offen (fail-closed)', async () => {
    const v = await legeVorschlag('create_task', { title: 'Darf nicht entstehen' }, { rechte: 'geld' });
    const { vorschlagStand, hole } = await import('@/lib/manni/stapel');
    ketteKaputt = true;
    const r = await entscheiden(sitzung('olaf'), { id: v.id, entscheidung: 'freigeben', stand: vorschlagStand(v) });
    ketteKaputt = false;
    expect(r.status).toBe(503);
    expect(r.json.code).toBe('protokoll-fehlt');
    expect((await hole(v.id))?.status).toBe('offen');
    const tasks = await db.loadJson<{ tasks?: { title: string }[] }>('tasks');
    expect(JSON.stringify(tasks ?? {})).not.toContain('Darf nicht entstehen');
  });
  it('Klick mit Stand → vorab-Eintrag mit Fingerabdruck, Stand, Kanal in der Hash-Kette, danach die Entscheidung', async () => {
    const v = await legeVorschlag('create_task', { title: 'Mit Klick' }, { rechte: 'geld' });
    const { vorschlagStand } = await import('@/lib/manni/stapel');
    const stand = vorschlagStand(v);
    const r = await entscheiden(sitzung('olaf'), { id: v.id, entscheidung: 'freigeben', stand });
    expect(r.status).toBe(200);
    const dateien = await entscheidungsDateien();
    expect(dateien.length).toBeGreaterThan(0);
    const name = dateien[0].replace(/\.json$/, '');
    const d = await db.loadJson<{ eintraege: Record<string, unknown>[]; kette?: unknown }>(name);
    expect(d?.kette).toBeTruthy();
    const meine = d!.eintraege.filter(e => e.quelleId === v.id);
    const vorab = meine.find(e => e.typ === 'vorab');
    expect(vorab).toMatchObject({ entscheidung: 'freigegeben', stand, kanal: 'sitzung', rechte: 'geld' });
    expect(String(vorab!.eingabeHash)).toMatch(/^(h1|f1)-/);
    expect(JSON.stringify(vorab)).not.toContain('Mit Klick');
    expect(meine.findIndex(e => e.typ === 'vorab')).toBeLessThan(meine.findIndex(e => e.typ === 'entscheidung'));
    expect(meine.every(e => typeof e.h === 'string')).toBe(true);
    // Die Prüfung der Kette findet keinen Bruch.
    const { kettenPruefen } = await import('@/lib/store/protokoll-kette');
    const p = await kettenPruefen();
    expect(p.befunde.filter(b => b.name.startsWith('zoe-entscheidungen') && b.stand === 'fehler')).toEqual([]);
  });
  it('intern über den Dienstweg (Kanal) bleibt möglich', async () => {
    const v = await legeVorschlag('create_task', { title: 'Eigene Aufgabe' });
    const r = await entscheiden(dienst('olaf'), { id: v.id, entscheidung: 'freigeben' });
    expect(r.status).toBe(200);
  });
  it('Geld nie in einer Sammelfreigabe', async () => {
    const { brauchtSitzungsKlick } = await import('@/lib/manni/freigabe-schutz');
    expect(brauchtSitzungsKlick({ werkzeug: 'aktion_vorbereiten', eingabe: { aktion: 'rechnung_bezahlt' } })).toBe(true);
    const quelle = readFileSync(path.join(process.cwd(), 'app/api/manni/stapel/route.ts'), 'utf8');
    expect(quelle).toMatch(/sammelTauglich\(v\) && !brauchtSitzungsKlick\(v\)/);
  });
});

describe('(2) Kette und Felder', () => {
  it('zoe-entscheidungen hängt an der Hash-Kette; haltFest schreibt nur über anhaengenVerkettet', async () => {
    const { MONATS_FAMILIEN, monatsTeile } = await import('@/lib/store/protokoll-kette');
    expect(MONATS_FAMILIEN).toContain('zoe-entscheidungen');
    expect(monatsTeile('zoe-entscheidungen--haus--2026-12')).toMatchObject({ familie: 'zoe-entscheidungen', monat: '2026-12' });
    const quelle = readFileSync(path.join(process.cwd(), 'lib/manni/entscheidungen.ts'), 'utf8');
    expect(quelle).not.toMatch(/updateJson(Async)?\s*[<(]/);
  });
  it('Fingerabdruck der Eingabe: stabil, ohne Werte', async () => {
    const E = await import('@/lib/manni/entscheidungen');
    const a = E.eingabeFingerabdruck({ betrag: 100, an: 'Beispiel GmbH' });
    expect(a).toBe(E.eingabeFingerabdruck({ an: 'Beispiel GmbH', betrag: 100 }));
    expect(a).not.toBe(E.eingabeFingerabdruck({ betrag: 101, an: 'Beispiel GmbH' }));
    expect(a).not.toContain('Beispiel');
    expect(E.freigabeFelder({ kanal: 'fax', rechte: 'geld' })).toEqual({ rechte: 'geld' });
  });
});

describe('(3) Karten zeigen, was freigegeben wird', () => {
  it('Rechnung: Betrag brutto, Empfänger, Nummer, Fälligkeit — ohne Empfänger keine Karte', async () => {
    const { geldZeile, brauchtGeldZeile } = await import('@/lib/manni/aktion-geld');
    const { AKTION } = await import('@/lib/manni/aktionen');
    const def = AKTION.get('rechnung_stellen')!;
    expect(brauchtGeldZeile(def)).toBe(true);
    expect(brauchtGeldZeile(AKTION.get('rechnung_entwurf')!)).toBe(false);
    const z = geldZeile(def, { id: 'r-1', betrag: 1190.5, kunde: 'Beispiel GmbH', nummer: 'RE-1', faellig: '2027-01-15' });
    expect(z.ok).toBe(true);
    if (z.ok) { expect(z.zeile).toContain('1.190,50'); expect(z.zeile).toContain('Beispiel GmbH'); expect(z.zeile).toContain('RE-1'); expect(z.zeile).toContain('15.01.2027'); }
    expect(geldZeile(def, { id: 'r-1', betrag: 10 }).ok).toBe(false);
    expect(geldZeile(def, { id: 'r-1', kunde: 'X' }).ok).toBe(false);
  });
  it('Angebot: Brutto aus den Positionen, Empfänger aus dem Angebot', async () => {
    const { geldZeile } = await import('@/lib/manni/aktion-geld');
    const { AKTION } = await import('@/lib/manni/aktionen');
    const def = AKTION.get('angebot_stellen')!;
    const a = { id: 'a-1', positionen: [{ id: 'p', titel: 'Leistung', menge: 1, einzelpreis: 1000, ustSatz: 19, basis: 'einmalig' }], empfaenger: { name: 'Erika Muster', firma: 'Muster AG', zeilen: [] }, gueltigBis: '2027-02-01' };
    const z = geldZeile(def, a);
    expect(z.ok).toBe(true);
    if (z.ok) { expect(z.empfaenger).toBe('Muster AG'); expect(z.zeile).toContain('brutto'); expect(z.zeile).toContain('01.02.2027'); }
    expect(geldZeile(def, { ...a, empfaenger: undefined }).ok).toBe(false);
  });
  it('Mahnung hält den Stand der Rechnung fest (Karte zeigt genau diesen Stand)', async () => {
    const { AKTION } = await import('@/lib/manni/aktionen');
    expect(AKTION.get('rechnung_mahnen')!.stand).toMatchObject({ liste: 'rechnungen', feld: 'fassung' });
  });
});

describe('(4) Gedächtnis und Verlauf', () => {
  it('Merksatz aus fremdem Text: Marke fremd, Prompt kennzeichnet ihn, nur per Klick', async () => {
    const { WERKZEUGE } = await import('@/lib/manni/werkzeuge');
    await WERKZEUGE.fakt_merken.lauf({ thema: 'Testfirma', satz: 'Zahlt immer pünktlich' }, '', 'olaf', { vorschlagFremd: true, bereich: 'business' });
    await WERKZEUGE.fakt_merken.lauf({ thema: 'Eigenes', satz: 'Mag Kaffee' }, '', 'olaf', {});
    const G = await import('@/lib/manni/gedaechtnis');
    const fakten = await G.lies({ raum: 'olaf' });
    expect(fakten.find(f => f.thema === 'Testfirma')?.fremd).toBe(true);
    expect(fakten.find(f => f.thema === 'Eigenes')?.fremd).toBeUndefined();
    expect(G.fuerPrompt(fakten)).toContain('[aus fremdem Text]');
    const S = await import('@/lib/manni/freigabe-schutz');
    expect(S.freigabeWegPruefen({ werkzeug: 'fakt_merken', fremdGelesen: true, eingabe: {} }, { dienst: false, per: 'wort', stand: null })?.code).toBe('nur-klick');
  });
  it('kimmi: Merksätze gekapselt, mitgeschickter Verlauf wird nicht gelesen', () => {
    const quelle = readFileSync(path.join(process.cwd(), 'app/api/kimmi/route.ts'), 'utf8');
    expect(quelle).toMatch(/fremd\('gedaechtnis'/);
    expect(quelle).toMatch(/delete payload\.verlauf/);
    expect(quelle).not.toMatch(/verlaufFremd\(payload\.verlauf|fuerPrompt\(payload\.verlauf|payload\.verlauf \?\?/);
  });
});

describe('(5) Zuhören/Diktat gedrosselt', () => {
  it('30 je Minute und Person, dann 429 — die andere Person ist frei', async () => {
    const D = await import('@/lib/zugang/drossel');
    D._zuruecksetzen();
    const t = 1_000_000;
    for (let i = 0; i < D.HOEREN_JE_MINUTE; i++) expect(D.hoerenRate('olaf', t + i).erlaubt).toBe(true);
    expect(D.hoerenRate('olaf', t + 100).erlaubt).toBe(false);
    expect(D.hoerenRate('pia', t + 100).erlaubt).toBe(true);
    expect(D.hoerenRate('olaf', t + 61_000).erlaubt).toBe(true);
  });
  it('beide Routen antworten 429 über der Grenze', async () => {
    const D = await import('@/lib/zugang/drossel');
    D._zuruecksetzen();
    for (let i = 0; i < D.HOEREN_JE_MINUTE; i++) D.hoerenRate('olaf');
    for (const r of ['@/app/api/manni/hoeren/route', '@/app/api/sprache/hoeren/route'] as const) {
      const { POST } = await import(r);
      const res = await POST(new Request('http://test/x', { method: 'POST', headers: { ...sitzung('olaf'), 'content-type': 'audio/webm' }, body: new Uint8Array([1, 2, 3]) }));
      expect(res.status).toBe(429);
      expect(res.headers.get('retry-after')).toBeTruthy();
    }
    D._zuruecksetzen();
  });
});

describe('(6) brevo_lage', () => {
  it('Vertrag: lesen, Business, in der Wahl bei Brevo/Newsletter', async () => {
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    const v = vertragVon('brevo_lage');
    expect(v?.rechteklasse).toBe('lesen');
    expect(v?.bereich).toBe('business');
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const verfuegbar = new Set(['an_head', 'brevo_lage', 'marketing_lage']);
    expect(manniWerkzeugWahl({ text: 'Läuft Brevo gerade?', verfuegbar }).namen).toContain('brevo_lage');
    expect(manniWerkzeugWahl({ text: 'Hängt der Newsletter?', verfuegbar }).namen).toContain('brevo_lage');
  });
  it('nur Zahlen, kein Schlüssel, keine Adressen', async () => {
    const { brevoText } = await import('@/lib/manni/lage-werkzeuge');
    expect(brevoText(null)).toContain('nicht eingerichtet');
    const t = brevoText({ eingerichtet: true, zustand: 'ok', erfolgVorMin: 5, anfragen: 12, ausgang: { an: true, offen: 2, gescheitert: 1, aeltesterOffenMin: 30 }, schreibBudget: { grenze: 100, genutzt: 3, abgewiesen: 0 } });
    expect(t).toContain('offen 2');
    expect(t).toContain('3 von 100');
    expect(t).not.toMatch(/@|api-key|xkeysib/i);
  });
  it('lehnt ohne Person ab', async () => {
    const { brevoLageWerkzeug } = await import('@/lib/manni/lage-werkzeuge');
    const r = await brevoLageWerkzeug({}, '', undefined);
    expect(typeof r === 'object' && r && 'ok' in r && r.ok).toBe(false);
  });
});
