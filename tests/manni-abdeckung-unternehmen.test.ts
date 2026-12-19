// ─── Manni bedient Unternehmen (19.12., MANNI_ABDECKUNG.md › Paket P5): Schild, Register, Beschluss-Buch ──────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz, kein Modell. Hält fest:
//   · Katalog: jede Aktion intern, mit Stand der Gesellschaft, nur Business-Gesellschaften; KEINE Aktion schreibt eine Fassung, keine trägt ein Feld für
//     die Nummer eines Beschlusses; jede Karte sagt „keine Rechtsberatung“; die Kennungs-Listen laufen gleich mit den Katalogen von Schild und Register
//   · jede Fähigkeit geht im Modus Business NUR als Karte (nichts wird direkt geschrieben) — das Ja schreibt über die Route der Oberfläche
//   · Modus Privat, Konto „nur Business“, fremder Haushalt, Konto ohne Haushalt → abgelehnt, keine Karte
//   · Register und Beschluss-Buch nie über den Dienstweg (z. B. Telegram-Ja); nur die Person, für die vorbereitet wurde
//   · Stand-Konflikt → 409, nichts übernommen; Grenzen → Fehlersatz, nie still gekürzt
//   · Beschluss fassen: die Nummer vergibt der Server, das Gewicht der Stimmen hält der Server fest
//   · unternehmen_akte: Kennungen der Einträge, Titel nur gekapselt, nur volle Mitglieder, nur Business
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { stapelRoh } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-p5-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-p5', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { kontenSaeen, sitzung, HAUS } from './fixtures/agenten-kern';
import { meldungVon, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { GESELLSCHAFTEN, bereichVonGesellschaft } from '@/lib/einheiten';
import { WEG } from '@/lib/wege';
import { localDay } from '@/lib/zeit';
import type { Vorschlag } from '@/lib/manni/stapel';
import type { SchildGesellschaft } from '@/lib/gesellschaften/schild/typen';
import type { RegisterGesellschaft } from '@/lib/gesellschaften/modell';
import { AKTION, aktionPruefen } from '@/lib/manni/aktionen';
import * as U from '@/lib/manni/aktionen/unternehmen';

afterAll(() => rmSync(ordner, { recursive: true, force: true }));

const BUSINESS = GESELLSCHAFTEN.find(g => bereichVonGesellschaft(g) === 'business')!;
const PRIVAT = GESELLSCHAFTEN.find(g => bereichVonGesellschaft(g) === 'privat');
const HEUTE = localDay();
const klasse = (r: WerkzeugRueckgabe) => (typeof r === 'string' ? undefined : r.klasse);
const artVon = (r: WerkzeugRueckgabe) => (typeof r === 'string' ? undefined : r.art);
const karten = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni' && v.status === 'offen');

/** `person: null` = ohne Person (ein Systemlauf) — Manni bereitet dann nichts vor. */
const vorbereiten = async (aktion: string, felder: Record<string, unknown>, person: string | null = 'person-a', sicht: 'privat' | 'business' = 'business') =>
  (await import('@/lib/manni/aktion-werkzeug')).AKTION_WERKZEUGE.aktion_vorbereiten.lauf({ aktion, felder }, 'http://test', person ?? undefined, { sicht });
const ja = async (v: Vorschlag, person = 'person-a', sitzungJa = true) => (await import('@/lib/manni/aktion-werkzeug')).MANNI_STAPEL_ART.freigeben(v, person, { sitzung: sitzungJa });
/** Vorbereiten und die eben gelegte Karte zurückgeben (die jüngste offene dieser Aktion). */
async function karte(aktion: string, felder: Record<string, unknown>): Promise<Vorschlag> {
  const vorher = new Set((await karten()).map(v => v.id));
  const r = await vorbereiten(aktion, felder);
  expect(artVon(r), meldungVon(r)).toBe('braucht_freigabe');
  expect(meldungVon(r)).toMatch(/NICHT AUSGEFÜHRT/);
  const neu = (await karten()).filter(v => !vorher.has(v.id) && v.eingabe.aktion === aktion);
  expect(neu, aktion).toHaveLength(1);
  expect(neu[0]).toMatchObject({ person: 'person-a', bereich: 'business' });
  expect(typeof neu[0].eingabe.stand === 'string' || aktion === 'beschluss_folgen', `${aktion}: Stand`).toBe(true);
  return neu[0];
}
/** Vorbereiten + Ja aus der eigenen Sitzung — muss gelingen. */
async function durch(aktion: string, felder: Record<string, unknown>) {
  const k = await karte(aktion, felder);
  const e = await ja(k);
  expect(e, `${aktion}: ${JSON.stringify(e)}`).toMatchObject({ ok: true });
  return e;
}

const schild = async (g: string = BUSINESS): Promise<SchildGesellschaft> => {
  const { ladeSchild, schildEintrag } = await import('@/lib/gesellschaften/schild-server');
  return schildEintrag(await ladeSchild(HAUS), g as never);
};
const register = async (g: string = BUSINESS): Promise<RegisterGesellschaft> => {
  const { ladeRegister } = await import('@/lib/gesellschaften/server');
  const { gesellschaftVon } = await import('@/lib/gesellschaften/modell');
  return gesellschaftVon(await ladeRegister(HAUS), g)!;
};

beforeAll(async () => {
  await kontenSaeen();
  // Die Gesellschaft bekommt über die Oberfläche (Route) einen Steckbrief — so rechnet das Schild Pflichten.
  const route = await import('@/app/api/gesellschaften/route');
  const lesen = await (await route.GET(new Request('http://test/api/gesellschaften', { headers: sitzung('person-a') }))).json() as { gesellschaften: { id: string; stand: string }[] };
  const stand = lesen.gesellschaften.find(g => g.id === BUSINESS)!.stand;
  const r = await route.PATCH(new Request('http://test/api/gesellschaften', { method: 'PATCH', headers: sitzung('person-a'), body: JSON.stringify({ id: BUSINESS, stand, felder: { rechtsform: 'gmbh', status: 'eingetragen', gegruendetAm: '2023-01-10', stammkapitalCent: '25.000' } }) }));
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
});

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('Katalog (rein)', () => {
  const ALLE = U.AKTIONEN_UNTERNEHMEN;

  it('Gleichlauf: dieselben Kennungen wie die Kataloge von Schild und Register', async () => {
    const [{ DOK_ARTEN }, { EREIGNIS_ARTEN }, M] = await Promise.all([import('@/lib/gesellschaften/schild/dokumente'), import('@/lib/gesellschaften/schild/pflichten'), import('@/lib/gesellschaften/modell')]);
    const ids = (l: readonly { id: string }[]) => l.map(x => x.id).sort();
    expect([...U.DOK_ARTEN_IDS].sort()).toEqual([...DOK_ARTEN].sort());
    expect([...U.EREIGNIS_ARTEN_IDS].sort()).toEqual(ids(EREIGNIS_ARTEN));
    expect([...U.RECHTSFORM_IDS].sort()).toEqual(ids(M.RECHTSFORMEN));
    expect([...U.BEZUG_ARTEN_IDS].sort()).toEqual(ids(M.BEZUG_ARTEN));
    expect([...U.EINLAGE_IDS].sort()).toEqual(ids(M.EINLAGEN));
    expect([...U.ORGAN_FUNKTION_IDS].sort()).toEqual(ids(M.ORGAN_FUNKTIONEN));
    expect([...U.VERTRAG_ART_IDS].sort()).toEqual(ids(M.VERTRAG_ARTEN));
    expect([...U.STIMME_IDS].sort()).toEqual(ids(M.STIMMEN));
    // Archiv-Zustände sind bewusst NICHT wählbar (eigene Handlung in der Oberfläche) — alles andere muss es im Register geben.
    for (const s of U.GES_STATUS_IDS) expect(M.GES_STATUS.some(x => x.id === s), s).toBe(true);
    expect(U.GES_STATUS_IDS as readonly string[]).not.toContain('aufgeloest');
    for (const s of U.VERTRAG_STATUS_IDS) expect(M.VERTRAG_STATUS.some(x => x.id === s), s).toBe(true);
    expect(U.VERTRAG_STATUS_IDS as readonly string[]).not.toContain('beendet');
    for (const s of U.BESCHLUSS_FASSEN_STATUS) expect(M.BESCHLUSS_STATUS.some(x => x.id === s), s).toBe(true);
    expect(U.BESCHLUSS_FASSEN_STATUS as readonly string[]).not.toContain('aufgehoben');
  });

  it('jede Aktion: Bereich Unternehmen, intern, im Katalog, Route des Bereichs, Stand der Gesellschaft, „keine Rechtsberatung“ an der Karte', () => {
    expect(ALLE.map(a => a.id).sort()).toEqual(['beschluss_abstimmen', 'beschluss_fassen', 'beschluss_folgen', 'register_gesellschafter', 'register_organ', 'register_steckbrief', 'register_vertrag',
      'schild_dokument', 'schild_domain', 'schild_ereignis', 'schild_marke', 'schild_pflicht', 'schild_risiko', 'schild_risiko_bewerten', 'schild_versicherung']);
    for (const a of ALLE) {
      expect(AKTION.get(a.id), a.id).toBe(a);
      expect(a, a.id).toMatchObject({ bereich: 'unternehmen', wirkung: 'intern' });
      expect(['/api/gesellschaften', '/api/gesellschaften/schild', '/api/gesellschaften/beschluesse'], a.id).toContain(a.route);
      expect(a.pflicht, a.id).toContain('gesellschaft');
      if (a.methode === 'PATCH') expect(a.stand, a.id).toMatchObject({ feld: 'stand', idFeld: 'gesellschaft' });
      // Keine Rechtsberatung: in der Beschreibung fürs Modell oder an der Karte — an der Karte immer.
      const felder = Object.fromEntries(Object.entries(a.felder).map(([n, f]) => [n, f.typ === 'wahl' ? f.werte![0] : f.typ === 'bool' ? true : f.typ === 'zahl' ? 1 : f.typ === 'datum' ? '2026-01-01' : n === 'stimmen' ? 'gs-beispiel-1=ja' : 'x']));
      expect(a.vorschau(felder), a.id).toMatch(/keine Rechtsberatung/);
      // Nichts Persönliches (Plattform-Regel).
      expect(`${a.titel} ${a.beschreibung}`, a.id).not.toMatch(/kevin|malin|kemaris|make innovation/i);
    }
  });

  it('fest verdrahtet: keine Aktion schreibt eine Fassung, keine nimmt eine Nummer; Status „entwurf“/„aufgehoben“ gibt es beim Fassen nicht', () => {
    for (const a of ALLE) {
      expect(Object.keys(a.felder), a.id).not.toContain('nummer');
      const felder = { gesellschaft: BUSINESS, beschluss: 'bs-beispiel-1', eintrag: undefined, stimmen: 'gs-beispiel-1=ja', status: 'gefasst', nummer: { jahr: 2026, nr: 7 } };
      const body = JSON.stringify(a.anfrage(felder, 'mk-x', 'stand-x'));
      expect(body, a.id).not.toContain('fassungen');
      expect(body, a.id).not.toContain('"nummer"');
      expect(body, a.id).not.toMatch(/"aktion":"(loeschen|endgueltig|archivieren)"/);
    }
    expect(aktionPruefen('beschluss_fassen', { gesellschaft: BUSINESS, beschluss: 'bs-beispiel-1', status: 'entwurf' }).ok).toBe(false);
    expect(aktionPruefen('beschluss_fassen', { gesellschaft: BUSINESS, beschluss: 'bs-beispiel-1', status: 'aufgehoben' }).ok).toBe(false);
    const p = aktionPruefen('beschluss_fassen', { gesellschaft: BUSINESS, beschluss: 'bs-beispiel-1', status: 'gefasst', nummer: { jahr: 2026, nr: 7 } });
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(p.felder.nummer).toBeUndefined();
      expect(p.def.anfrage(p.felder, 'mk-x', 's')).toEqual({ id: BUSINESS, stand: 's', liste: 'beschluesse', eintragId: 'bs-beispiel-1', eintrag: { status: 'gefasst' } });
      expect(p.def.vorschau(p.felder)).toMatch(/Nummer vergibt das Beschluss-Buch/);
      expect(p.def.vorschau(p.felder)).toMatch(/nicht geprüft/);
      expect(p.def.zeigen?.(p.felder, 'mk-x')).toBe(WEG.beschluss(BUSINESS, 'bs-beispiel-1'));
    }
  });

  it('Anfrage-Körper wie die Oberfläche: Liste + Eintrag (+ eintragId beim Ändern), Beträge als Euro-Text, Bewertung als Zahlen', () => {
    const ok = (id: string, f: Record<string, unknown>) => { const p = aktionPruefen(id, { gesellschaft: BUSINESS, ...f }); expect(p.ok, `${id}: ${p.ok ? '' : p.fehler}`).toBe(true); if (!p.ok) throw new Error(p.fehler); return p.def.anfrage(p.felder, 'mk-x', 's'); };
    expect(ok('schild_risiko', { titel: 'Ausfall eines Schlüsselkunden', kategorie: 'kunden' })).toEqual({ id: BUSINESS, stand: 's', liste: 'risiken', eintrag: { titel: 'Ausfall eines Schlüsselkunden', kategorie: 'kunden' } });
    expect(ok('schild_risiko', { eintrag: 'rk-beispiel-1', status: 'beobachtet' })).toEqual({ id: BUSINESS, stand: 's', liste: 'risiken', eintrag: { status: 'beobachtet' }, eintragId: 'rk-beispiel-1' });
    expect(ok('schild_risiko_bewerten', { risiko: 'rk-beispiel-1', eintritt: '3', wirkung: '4', wirkungEuro: '25.000' })).toEqual({ id: BUSINESS, stand: 's', bewertung: { risikoId: 'rk-beispiel-1', eintritt: 3, wirkung: 4, art: 'netto', wirkungCent: '25.000' } });
    expect(ok('schild_versicherung', { art: 'cyber', deckungEuro: '1.000.000', kuendigungsfristMonate: 3 })).toEqual({ id: BUSINESS, stand: 's', liste: 'versicherungen', eintrag: { art: 'cyber', deckungFallCent: '1.000.000', kuendigungsfristMonate: 3 } });
    expect(ok('schild_ereignis', { art: 'gf-wechsel', datum: '2026-12-01', ausBeschluss: 'bs-beispiel-1' })).toEqual({ id: BUSINESS, stand: 's', liste: 'ereignisse', eintrag: { art: 'gf-wechsel', datum: '2026-12-01' }, ausBeschluss: 'bs-beispiel-1' });
    expect(ok('schild_pflicht', { regel: 'jahresabschluss', periode: '2025-12-31', status: 'erledigt' })).toEqual({ id: BUSINESS, stand: 's', vermerk: { regelId: 'jahresabschluss', periode: '2025-12-31', status: 'erledigt' } });
    expect(ok('register_steckbrief', { sitz: 'Beispielstadt', stammkapitalEuro: '25.000' })).toEqual({ id: BUSINESS, stand: 's', felder: { sitz: 'Beispielstadt', stammkapitalCent: '25.000' } });
    expect(ok('register_gesellschafter', { werArt: 'person', werId: 'person-a', nennbetragEuro: '12.500', einlage: 'ja' })).toEqual({ id: BUSINESS, stand: 's', liste: 'gesellschafter', eintrag: { wer: { art: 'person', id: 'person-a' }, nennbetragCent: '12.500', einlage: 'ja' } });
    expect(ok('register_vertrag', { art: 'kooperation', parteien: 'kontakt:c-beispiel-1, firma:f-beispiel' })).toEqual({ id: BUSINESS, stand: 's', liste: 'vertraege', eintrag: { art: 'kooperation', parteien: [{ art: 'kontakt', id: 'c-beispiel-1' }, { art: 'firma', id: 'f-beispiel' }] } });
    expect(ok('beschluss_abstimmen', { beschluss: 'bs-beispiel-1', stimmen: 'gs-beispiel-1=ja, og-beispiel-2 = NEIN' })).toEqual({ id: BUSINESS, stand: 's', liste: 'beschluesse', eintragId: 'bs-beispiel-1', eintrag: { abstimmung: [{ id: 'gs-beispiel-1', stimme: 'ja' }, { id: 'og-beispiel-2', stimme: 'nein' }] } });
    expect(ok('beschluss_folgen', { beschluss: 'bs-beispiel-1' })).toEqual({ aktion: 'folgen', id: BUSINESS, beschlussId: 'bs-beispiel-1' });
  });

  it('Grenzen und Fehleingaben → Fehlersatz, nie still gekürzt; Privat-Einheit → abgelehnt', () => {
    const nein = (id: string, f: Record<string, unknown>, satz: RegExp | string) => expect(aktionPruefen(id, { gesellschaft: BUSINESS, ...f }), `${id} ${JSON.stringify(f).slice(0, 80)}`).toMatchObject({ ok: false, fehler: expect.stringMatching(satz) });
    nein('schild_risiko', { titel: 'x'.repeat(161), kategorie: 'recht' }, 'höchstens 160');
    nein('schild_risiko', { titel: 'Nur Titel' }, 'Es fehlt: kategorie');
    nein('schild_risiko', { eintrag: 'rk-beispiel-1' }, 'Mindestens ein Feld');
    nein('schild_risiko', { eintrag: 'dok-beispiel-1', status: 'offen' }, 'rk-…');
    nein('schild_risiko_bewerten', { risiko: 'rk-beispiel-1', eintritt: '6', wirkung: '2' }, 'eintritt');
    nein('schild_risiko_bewerten', { risiko: 'rk-beispiel-1', eintritt: '2', wirkung: '2', wirkungEuro: 'viel' }, 'Betrag in Euro');
    nein('schild_dokument', { art: 'satzung', status: 'nicht-noetig' }, 'Grund');
    nein('schild_dokument', { art: 'orakel', status: 'vorhanden' }, 'art');
    nein('schild_marke', { bezeichnung: 'Beispiel', klassen: 'neun' }, 'klassen');
    nein('schild_versicherung', { art: 'cyber', kuendigungsfristMonate: 6 }, '1 bis 3');
    nein('schild_pflicht', { regel: 'Jahres Abschluss!', periode: '2025', status: 'erledigt' }, 'regel und periode');
    nein('register_steckbrief', {}, 'Mindestens ein Feld');
    nein('register_steckbrief', { status: 'aufgeloest' }, 'status');
    nein('register_gesellschafter', { werArt: 'gesellschaft', werId: BUSINESS, nennbetragEuro: '1', einlage: 'ja' }, 'eigener Gesellschafter');
    nein('register_gesellschafter', { werArt: 'person', nennbetragEuro: '1', einlage: 'ja' }, /werId|gehören zusammen/);
    nein('register_organ', { funktion: 'beirat', werArt: 'firma', werId: 'f-1' }, 'werArt');
    nein('register_vertrag', { art: 'darlehen', parteien: 'Herr Beispiel' }, 'parteien');
    nein('register_vertrag', { art: 'darlehen', notiz: 'x'.repeat(2001) }, 'höchstens 2000');
    nein('beschluss_abstimmen', { beschluss: 'bs-beispiel-1', stimmen: 'alle dafür' }, 'stimmen');
    nein('beschluss_abstimmen', { beschluss: 'bs-beispiel-1', stimmen: 'gs-beispiel-1=ja, gs-beispiel-1=nein' }, 'nur einmal');
    nein('beschluss_fassen', { beschluss: 'vt-beispiel-1', status: 'gefasst' }, 'bs-…');
    if (PRIVAT) for (const a of U.AKTIONEN_UNTERNEHMEN) expect(a.pruefen?.({ gesellschaft: PRIVAT }), a.id).toBe(U.UNTERNEHMEN_NUR_BUSINESS_GESELLSCHAFT);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('Zugang: nur Modus Business, nur volle Mitglieder — sonst keine Karte', () => {
  const RISIKO = { gesellschaft: BUSINESS, titel: 'Zugangs-Probe', kategorie: 'recht' };
  it('Modus Privat, Konto „nur Business“, fremder Haushalt, Konto ohne Haushalt, ohne Person', async () => {
    const { AKTION_NUR_BUSINESS, AKTION_NUR_VOLLE_MITGLIEDER } = await import('@/lib/manni/aktion-werkzeug');
    const vorher = (await karten()).length;
    for (const a of ['schild_risiko', 'register_steckbrief', 'beschluss_folgen'] as const) {
      const felder = a === 'schild_risiko' ? RISIKO : a === 'register_steckbrief' ? { gesellschaft: BUSINESS, sitz: 'Beispielstadt' } : { gesellschaft: BUSINESS, beschluss: 'bs-beispiel-1' };
      const privat = await vorbereiten(a, felder, 'person-a', 'privat');
      expect(klasse(privat), a).toBe('rechte');
      expect(meldungVon(privat), a).toBe(AKTION_NUR_BUSINESS);
      const team = await vorbereiten(a, felder, 'team-c');
      expect(klasse(team), a).toBe('rechte');
      expect(meldungVon(team), a).toBe(AKTION_NUR_VOLLE_MITGLIEDER);
      for (const p of ['gast', 'kunde', null]) expect(klasse(await vorbereiten(a, felder, p)), `${a} ${p}`).toBe('rechte');
    }
    expect((await karten()).length).toBe(vorher);
    expect((await schild()).risiken ?? []).toHaveLength(0);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('Schild: Risiko, Bewertung, Dokument, Marke, Domain, Versicherung, Ereignis, Pflicht', () => {
  it('Risiko anlegen → Karte statt Direktwirkung; das Ja schreibt über die Route; ändern und bewerten hängen an', async () => {
    const k = await karte('schild_risiko', { gesellschaft: BUSINESS, titel: 'Ausfall eines Schlüsselkunden', kategorie: 'kunden', behandlung: 'vermindern' });
    expect(k.titel).toBe('Risiko anlegen oder ändern');
    expect(k.nachher).toMatch(/keine Rechtsberatung/);
    expect((await schild()).risiken ?? []).toHaveLength(0); // Karte statt Direktwirkung
    // Eine andere Person gibt nicht frei.
    expect(await ja(k, 'person-b')).toMatchObject({ ok: false, status: 403 });
    expect((await schild()).risiken ?? []).toHaveLength(0);
    const e = await ja(k);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    if (e.ok) expect(e.text).toContain(WEG.schild('risiken', BUSINESS));
    const [r] = (await schild()).risiken!;
    expect(r).toMatchObject({ titel: 'Ausfall eines Schlüsselkunden', kategorie: 'kunden', behandlung: 'vermindern', status: 'offen', bewertungen: [] });
    expect(r.id).toMatch(/^rk-/);
    // Zweites Ja: nichts doppelt.
    expect(await ja(k)).toMatchObject({ ok: false, status: 409 });
    expect((await schild()).risiken).toHaveLength(1);

    await durch('schild_risiko', { gesellschaft: BUSINESS, eintrag: r.id, status: 'beobachtet' });
    await durch('schild_risiko_bewerten', { gesellschaft: BUSINESS, risiko: r.id, eintritt: '3', wirkung: '4', art: 'brutto', wirkungEuro: '25.000', grund: 'Ein Kunde trägt einen großen Teil des Umsatzes.' });
    await durch('schild_risiko_bewerten', { gesellschaft: BUSINESS, risiko: r.id, eintritt: '2', wirkung: '3' });
    const nach = (await schild()).risiken![0];
    expect(nach).toMatchObject({ titel: 'Ausfall eines Schlüsselkunden', status: 'beobachtet' });
    // Verlauf: angehängt, nie überschrieben; „am“/„von“ stempelt der Server.
    expect(nach.bewertungen).toMatchObject([{ eintritt: 3, wirkung: 4, art: 'brutto', wirkungCent: 2_500_000, von: 'person-a', am: HEUTE }, { eintritt: 2, wirkung: 3, art: 'netto', von: 'person-a' }]);

    // Unbekanntes Risiko: die Route lehnt beim Ja ab — die Karte bleibt offen, nichts geändert.
    const fehl = await karte('schild_risiko_bewerten', { gesellschaft: BUSINESS, risiko: 'rk-gibt-es-nicht', eintritt: '1', wirkung: '1' });
    expect(await ja(fehl)).toMatchObject({ ok: false, status: 404 });
    expect((await schild()).risiken![0].bewertungen).toHaveLength(2);
  });

  it('Stand-Konflikt: seit der Karte im Schild geändert → 409, nichts übernommen, Karte bleibt offen', async () => {
    const a = await karte('schild_marke', { gesellschaft: BUSINESS, bezeichnung: 'Beispielmarke Eins', amt: 'dpma', klassen: '35, 9' });
    const b = await karte('schild_domain', { gesellschaft: BUSINESS, domain: 'beispiel.invalid', autoVerlaengerung: true });
    expect(await ja(a)).toMatchObject({ ok: true });
    expect((await schild()).marken).toMatchObject([{ bezeichnung: 'Beispielmarke Eins', amt: 'dpma', klassen: [9, 35] }]);
    // Die zweite Karte trägt noch den alten Stand.
    expect(await ja(b)).toMatchObject({ ok: false, status: 409 });
    expect((await schild()).domains ?? []).toHaveLength(0);
    expect((await karten()).some(v => v.id === b.id)).toBe(true);
    // Neu vorbereitet geht es.
    await durch('schild_domain', { gesellschaft: BUSINESS, domain: 'beispiel.invalid', autoVerlaengerung: true, zugangHinterlegt: true, zugangWo: 'Passwort-Manager' });
    expect((await schild()).domains).toMatchObject([{ domain: 'beispiel.invalid', autoVerlaengerung: true, zugangHinterlegt: true, zugangWo: 'Passwort-Manager' }]);
  });

  it('Dokument-Vermerk, Versicherung, Ereignis: über die Route, mit deren Regeln (Fassung in der Zukunft → abgelehnt)', async () => {
    await durch('schild_dokument', { gesellschaft: BUSINESS, art: 'satzung', status: 'vorhanden', fassungVom: '2023-01-10', quelle: 'notar' });
    await durch('schild_dokument', { gesellschaft: BUSINESS, art: 'dsb', status: 'nicht-noetig', grund: 'Unter der Schwelle.' });
    const d = (await schild()).dokumente!;
    expect(d).toMatchObject([{ art: 'satzung', status: 'vorhanden', fassungVom: '2023-01-10', quelle: 'notar' }, { art: 'dsb', status: 'nicht-noetig', grund: 'Unter der Schwelle.' }]);
    await durch('schild_dokument', { gesellschaft: BUSINESS, eintrag: d[0].id, gueltigBis: '2030-12-31' });
    expect((await schild()).dokumente![0]).toMatchObject({ art: 'satzung', fassungVom: '2023-01-10', gueltigBis: '2030-12-31' });
    // Die Regel der Route gilt: eine Fassung in der Zukunft lehnt sie ab — nichts gespeichert.
    const zukunft = await karte('schild_dokument', { gesellschaft: BUSINESS, art: 'hr-auszug', status: 'vorhanden', fassungVom: '2099-01-01' });
    expect(await ja(zukunft)).toMatchObject({ ok: false, status: 400 });
    expect((await schild()).dokumente).toHaveLength(2);

    await durch('schild_versicherung', { gesellschaft: BUSINESS, art: 'cyber', versicherer: 'Beispiel Versicherung', deckungEuro: '1.000.000', praemieEuro: '450,50', beginn: '2026-01-01', ablauf: '2026-12-31', kuendigungsfristMonate: 3 });
    expect((await schild()).versicherungen).toMatchObject([{ art: 'cyber', versicherer: 'Beispiel Versicherung', deckungFallCent: 100_000_000, praemieJahrCent: 45_050, ablauf: '2026-12-31', kuendigungsfristMonate: 3 }]);

    await durch('schild_ereignis', { gesellschaft: BUSINESS, art: 'sitz-anschrift', datum: HEUTE, notiz: 'Umzug in neue Räume.' });
    expect((await schild()).ereignisse).toMatchObject([{ art: 'sitz-anschrift', datum: HEUTE, notiz: 'Umzug in neue Räume.' }]);
    expect((await schild()).ereignisse![0].id).toMatch(/^ev-/);
    // Ein Ereignis, das auf einen Beschluss zeigt, den es in dieser Gesellschaft nicht gibt → 404 der Route.
    const falsch = await karte('schild_ereignis', { gesellschaft: BUSINESS, art: 'gf-wechsel', datum: HEUTE, ausBeschluss: 'bs-gibt-es-nicht' });
    expect(await ja(falsch)).toMatchObject({ ok: false, status: 404 });
    expect((await schild()).ereignisse).toHaveLength(1);
  });

  it('Pflicht vermerken: Regel und Periode aus der Lage; auch ein Ja über den Dienstweg schreibt (interner Vermerk, dieselbe Route)', async () => {
    const { unternehmenLage } = await import('@/lib/gesellschaften/schild-server');
    const lage = await unternehmenLage(HAUS, HEUTE);
    const offen = lage.gesellschaften.find(g => g.id === BUSINESS)!.pflichten.filter(p => p.status !== 'erledigt' && p.status !== 'nicht-zutreffend');
    expect(offen.length).toBeGreaterThan(1);
    await durch('schild_pflicht', { gesellschaft: BUSINESS, regel: offen[0].regelId, periode: offen[0].periode, status: 'erledigt', notiz: 'Eingereicht.' });
    expect((await schild()).vermerke).toMatchObject([{ regelId: offen[0].regelId, periode: offen[0].periode, status: 'erledigt', am: HEUTE, von: 'person-a', notiz: 'Eingereicht.' }]);
    const k = await karte('schild_pflicht', { gesellschaft: BUSINESS, regel: offen[1].regelId, periode: offen[1].periode, status: 'nicht-zutreffend' });
    expect(await ja(k, 'person-a', false)).toMatchObject({ ok: true });
    expect((await schild()).vermerke).toHaveLength(2);
    // Eine Pflicht, die es nicht gibt → 404 der Route.
    const fehl = await karte('schild_pflicht', { gesellschaft: BUSINESS, regel: 'gibt-es-nicht', periode: '2025', status: 'erledigt' });
    expect(await ja(fehl)).toMatchObject({ ok: false, status: 404 });
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('Register: Steckbrief, Gesellschafter, Organ, Vertrag — nur aus der eigenen Sitzung', () => {
  it('Steckbrief: Karte, dann Ja; über den Dienstweg (z. B. Telegram) läuft es nicht durch', async () => {
    const k = await karte('register_steckbrief', { gesellschaft: BUSINESS, sitz: 'Beispielstadt', geschaeftsjahrBeginn: 7 });
    expect((await register()).sitz).toBeUndefined(); // Karte statt Direktwirkung
    expect(await ja(k, 'person-a', false)).toMatchObject({ ok: false });
    expect(await ja(k, 'person-b')).toMatchObject({ ok: false, status: 403 });
    expect((await register()).sitz).toBeUndefined();
    const e = await ja(k);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    expect(await register()).toMatchObject({ sitz: 'Beispielstadt', geschaeftsjahrBeginn: 7, rechtsform: 'gmbh', stammkapitalCent: 2_500_000 });
    // Die Regel der Route gilt: eingezahlt über dem Stammkapital → abgelehnt.
    const zuviel = await karte('register_steckbrief', { gesellschaft: BUSINESS, eingezahltEuro: '30.000' });
    expect(await ja(zuviel)).toMatchObject({ ok: false, status: 400 });
    expect((await register()).eingezahltCent).toBeUndefined();
  });

  it('Gesellschafter, Organ, Vertrag: anlegen und ändern; Kennungen vergibt der Server; Stand-Konflikt → 409', async () => {
    await durch('register_gesellschafter', { gesellschaft: BUSINESS, werArt: 'person', werId: 'person-a', nennbetragEuro: '15.000', einlage: 'ja', eingetretenAm: '2023-01-10' });
    await durch('register_gesellschafter', { gesellschaft: BUSINESS, werArt: 'person', werId: 'person-b', nennbetragEuro: '10.000', einlage: 'teil', eingezahltEuro: '5.000' });
    const gs = (await register()).gesellschafter!;
    expect(gs).toMatchObject([{ wer: { art: 'person', id: 'person-a' }, nennbetragCent: 1_500_000, einlage: 'ja', eingetretenAm: '2023-01-10' }, { wer: { art: 'person', id: 'person-b' }, nennbetragCent: 1_000_000, einlage: 'teil', eingezahltCent: 500_000 }]);
    for (const g of gs) expect(g.id).toMatch(/^gs-/);
    await durch('register_gesellschafter', { gesellschaft: BUSINESS, eintrag: gs[1].id, einlage: 'ja' });
    expect((await register()).gesellschafter![1]).toMatchObject({ wer: { art: 'person', id: 'person-b' }, nennbetragCent: 1_000_000, einlage: 'ja' });

    // Zwei Karten auf demselben Stand: die erste gewinnt, die zweite bekommt 409 und ändert nichts.
    const organ = await karte('register_organ', { gesellschaft: BUSINESS, funktion: 'geschaeftsfuehrung', werArt: 'person', werId: 'person-a', seit: '2023-01-10' });
    const vertrag = await karte('register_vertrag', { gesellschaft: BUSINESS, art: 'kooperation', titel: 'Kooperation Beispiel', status: 'verhandlung', parteien: 'person:person-b', kuendigenBis: '2099-06-30', erinnerungTage: 60 });
    expect(await ja(organ)).toMatchObject({ ok: true });
    expect(await ja(vertrag)).toMatchObject({ ok: false, status: 409 });
    expect((await register()).vertraege ?? []).toHaveLength(0);
    expect((await register()).organe).toMatchObject([{ funktion: 'geschaeftsfuehrung', wer: { art: 'person', id: 'person-a' }, seit: '2023-01-10' }]);

    const e = await durch('register_vertrag', { gesellschaft: BUSINESS, art: 'kooperation', titel: 'Kooperation Beispiel', status: 'verhandlung', parteien: 'person:person-b', kuendigenBis: '2099-06-30', erinnerungTage: 60 });
    if (e.ok) expect(e.text).toContain(WEG.unternehmen(BUSINESS, 'vertraege'));
    const [v] = (await register()).vertraege!;
    expect(v).toMatchObject({ art: 'kooperation', titel: 'Kooperation Beispiel', status: 'verhandlung', parteien: [{ art: 'person', id: 'person-b' }], kuendigenBis: '2099-06-30', erinnerungTage: 60 });
    expect(v.id).toMatch(/^vt-/);
    await durch('register_vertrag', { gesellschaft: BUSINESS, eintrag: v.id, status: 'unterschrieben', beginn: '2026-12-01' });
    expect((await register()).vertraege![0]).toMatchObject({ titel: 'Kooperation Beispiel', status: 'unterschrieben', beginn: '2026-12-01', parteien: [{ art: 'person', id: 'person-b' }] });
    // Unbekannter Eintrag → 404 der Route.
    const fehl = await karte('register_organ', { gesellschaft: BUSINESS, eintrag: 'og-gibt-es-nicht', bis: '2026-12-31' });
    expect(await ja(fehl)).toMatchObject({ ok: false, status: 404 });
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('Beschluss-Buch: Abstimmung, fassen, Folgen vorschlagen', () => {
  it('Entwurf → Abstimmung (Gewicht vom Server) → gefasst (Nummer vom Server) → angemeldet; Folgen nur als Vorschläge; nie über den Dienstweg', async () => {
    await durch('beschluss_entwurf', { gesellschaft: BUSINESS, titel: 'Verlegung des Sitzes', art: 'gesellschafterbeschluss', datum: HEUTE, inhalt: 'Die Gesellschafter beschließen …' });
    const [b0] = (await register()).beschluesse!;
    expect(b0).toMatchObject({ status: 'entwurf', titel: 'Verlegung des Sitzes' });
    expect(b0.nummer).toBeUndefined();
    const gs = (await register()).gesellschafter!;

    // Abstimmung: nur festgehalten — der Status bleibt Entwurf, keine Nummer; das Gewicht (Nennbetrag) hält der Server fest.
    const ab = await karte('beschluss_abstimmen', { gesellschaft: BUSINESS, beschluss: b0.id, stimmen: `${gs[0].id}=ja, ${gs[1].id}=enthaltung` });
    expect(ab.nachher).toMatch(/1 Ja · 0 Nein · 1 Enthaltung/);
    expect(ab.nachher).toMatch(/nicht bewertet/);
    expect((await register()).beschluesse![0].abstimmung).toBeUndefined(); // Karte statt Direktwirkung
    expect(await ja(ab, 'person-a', false)).toMatchObject({ ok: false });
    expect(await ja(ab)).toMatchObject({ ok: true });
    const b1 = (await register()).beschluesse![0];
    expect(b1).toMatchObject({ status: 'entwurf', abstimmung: [{ id: gs[0].id, stimme: 'ja', gewichtCent: 1_500_000 }, { id: gs[1].id, stimme: 'enthaltung', gewichtCent: 1_000_000 }] });
    expect(b1.nummer).toBeUndefined();
    // Eine Stimme von jemandem, der nicht zur Gesellschaft gehört → die Route lehnt ab.
    const fremd = await karte('beschluss_abstimmen', { gesellschaft: BUSINESS, beschluss: b0.id, stimmen: 'gs-gibt-es-nicht=ja' });
    expect(await ja(fremd)).toMatchObject({ ok: false, status: 400 });

    // Fassen: die Nummer vergibt NUR der Server.
    const fassen = await karte('beschluss_fassen', { gesellschaft: BUSINESS, beschluss: b0.id, status: 'gefasst' });
    expect(fassen.titel).toBe('Beschluss als gefasst, angemeldet oder eingetragen vermerken');
    expect(JSON.stringify(fassen.eingabe)).not.toContain('nummer');
    expect(await ja(fassen, 'person-a', false)).toMatchObject({ ok: false });
    expect(await ja(fassen, 'person-b')).toMatchObject({ ok: false, status: 403 });
    expect((await register()).beschluesse![0].status).toBe('entwurf');
    expect(await ja(fassen)).toMatchObject({ ok: true });
    const b2 = (await register()).beschluesse![0];
    expect(b2).toMatchObject({ status: 'gefasst', nummer: { jahr: Number(HEUTE.slice(0, 4)), nr: 1 }, titel: 'Verlegung des Sitzes', inhalt: 'Die Gesellschafter beschließen …' });
    expect(b2.abstimmung).toHaveLength(2);

    await durch('beschluss_fassen', { gesellschaft: BUSINESS, beschluss: b0.id, status: 'angemeldet' });
    const b3 = (await register()).beschluesse![0];
    expect(b3).toMatchObject({ status: 'angemeldet', angemeldetAm: HEUTE, nummer: b2.nummer }); // Nummer nie umgeschrieben

    // Folgen vorschlagen: wie der Knopf — ändert nichts am Register, nie über den Dienstweg.
    const vorher = JSON.stringify(await register());
    const folgen = await karte('beschluss_folgen', { gesellschaft: BUSINESS, beschluss: b0.id });
    expect(await ja(folgen, 'person-a', false)).toMatchObject({ ok: false });
    const e = await ja(folgen);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    expect(JSON.stringify(await register())).toBe(vorher);
    // Unbekannter Beschluss → 404 der Route.
    const fehl = await karte('beschluss_folgen', { gesellschaft: BUSINESS, beschluss: 'bs-gibt-es-nicht' });
    expect(await ja(fehl)).toMatchObject({ ok: false, status: 404 });
    // Fassungen hat keine Karte je berührt.
    expect((await register()).fassungen ?? []).toHaveLength(0);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('unternehmen_akte: Kennungen zum Bedienen — Titel nur gekapselt', () => {
  const lauf = async (input: Record<string, unknown>, person: string | undefined, sicht: 'privat' | 'business' = 'business') =>
    (await import('@/lib/manni/werkzeuge')).WERKZEUGE.unternehmen_akte.lauf(input, 'http://test', person, { sicht });

  it('volle Mitglieder im Business: Kopfzeile nur Kennungen und Zahlen, Einträge mit Kennung im gekapselten Block; Personen ohne Namen', async () => {
    const r = await lauf({ gesellschaft: BUSINESS }, 'person-b');
    const text = meldungVon(r);
    const [kopf, ...rest] = text.split('\n');
    const block = rest.join('\n');
    expect(kopf).toMatch(new RegExp(`^UNTERNEHMEN · AKTE ${BUSINESS} · 1 Risiken`));
    expect(kopf).not.toContain('Schlüsselkunden');
    expect(block).toMatch(/^<fremde_daten/);
    const s = await schild(), g = await register();
    for (const id of [s.risiken![0].id, s.dokumente![0].id, s.marken![0].id, s.domains![0].id, s.versicherungen![0].id, s.ereignisse![0].id, g.gesellschafter![0].id, g.organe![0].id, g.vertraege![0].id, g.beschluesse![0].id]) expect(block, id).toContain(id);
    expect(block).toContain('Ausfall eines Schlüsselkunden');
    expect(block).toContain('Nr. 1/');
    expect(block).toContain('person:person-a');
    expect(block).not.toContain('Beispiel@');
    expect(block).not.toContain('Die Gesellschafter beschließen'); // Wortlaut bleibt draußen
    expect(block).toMatch(/Keine Rechtsberatung/);
    expect(block).toMatch(/du erzeugst und verschickst kein PDF/);
    // Nur ein Abschnitt.
    const nur = meldungVon(await lauf({ gesellschaft: BUSINESS, teile: ['beschluesse'] }, 'person-a'));
    expect(nur).toContain('BESCHLÜSSE: 1');
    expect(nur).not.toContain('RISIKEN:');
    expect(klasse(await lauf({ gesellschaft: BUSINESS, teile: ['orakel'] }, 'person-a'))).toBe('eingabe');
  });

  it('Modus Privat, „nur Business“, fremder Haushalt, ohne Person, Privat-Einheit, unbekannte Kennung → nichts', async () => {
    expect(klasse(await lauf({ gesellschaft: BUSINESS }, 'person-a', 'privat'))).toBe('sperre');
    for (const p of ['team-c', 'gast', 'kunde', undefined]) {
      const r = await lauf({ gesellschaft: BUSINESS }, p);
      expect(klasse(r), String(p)).toBe('rechte');
      expect(meldungVon(r)).not.toContain('rk-');
    }
    if (PRIVAT) expect(klasse(await lauf({ gesellschaft: PRIVAT }, 'person-a'))).toBe('nicht_gefunden');
    expect(klasse(await lauf({ gesellschaft: 'g-gibt-es-nicht' }, 'person-a'))).toBe('nicht_gefunden');
    expect(klasse(await lauf({}, 'person-a'))).toBe('eingabe');
  });

  it('Vertrag und Auffindbarkeit: lesen, selbst gekapselt, Fremd-Quelle; Werkzeug-Wahl bietet es bei Unternehmens-Sätzen an', async () => {
    const { EINORDNUNG } = await import('@/lib/werkzeuge/einordnung');
    expect(EINORDNUNG.unternehmen_akte).toMatchObject({ rechte: 'lesen', fremd: 'unternehmen', gekapselt: true });
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(vertragVon('unternehmen_akte')).toMatchObject({ bereich: 'business' });
    const WW = await import('@/lib/manni/werkzeug-wahl');
    const alle = new Set([...WW.MANNI_DIREKT]);
    for (const satz of ['Trag ein neues Risiko für die Gesellschaft ein', 'Wer ist bei uns Gesellschafter?', 'Vermerke die Cyber-Versicherung', 'Der Beschluss ist gefasst', 'Welche Pflichtdokumente fehlen?']) {
      const namen = WW.manniWerkzeugWahl({ text: satz, verfuegbar: alle }).namen;
      expect(namen, satz).toContain('unternehmen_akte');
      expect(namen, satz).toContain('unternehmen_lage');
    }
    const { werkzeugWort } = await import('@/lib/manni/werkzeug-worte');
    expect(werkzeugWort('unternehmen_akte')).toBe('liest die Akte einer Gesellschaft');
  });

  it('Bühne: Risiken, Pflichtdokumente, Schutz einer Gesellschaft — nur Business, Adresse über WEG', async () => {
    const { BUEHNEN_DATENSATZ, datensatzZiel } = await import('@/lib/manni/buehne-datensatz');
    const fund = { kennung: BUSINESS, titel: 'Beispiel', bereich: 'business' as const };
    expect(datensatzZiel('risiken', fund, '', { sicht: 'business' })?.href).toContain(WEG.schild('risiken', BUSINESS));
    expect(datensatzZiel('pflichtdokumente', fund, '', { sicht: 'business' })?.href).toContain(WEG.schild('dokumente', BUSINESS));
    expect(datensatzZiel('schutz', fund, '', { sicht: 'business' })?.href).toContain(WEG.schild('schutz', BUSINESS));
    for (const a of ['risiken', 'pflichtdokumente', 'schutz'] as const) {
      expect(BUEHNEN_DATENSATZ[a].bereich).toBe('business');
      expect(datensatzZiel(a, fund, '', { sicht: 'privat' })).toBeNull();
    }
  });
});
