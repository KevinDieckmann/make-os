// ─── Reha mit Manni betreuen (24.12.) — Wächter ──────────────────────────────────────────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz. Geprüft:
//   · Erinnerungen: Riegel je Art und Tag (einmal je Tag), nur an die Person selbst, fester Titel ohne Werte, ohne Einwilligung (a) nichts,
//     der Riegel zählt nicht zum Stand und bleibt bei der Person (geteilte Ansicht);
//   · Rezept-Rest: offen = geplant − wahrgenommen, Hinweis ab ≤ 2 nur bei laufender Serie;
//   · Tagebuch-Karte schreibt Check-in UND Einheiten in EINEM Ja — oder nichts (409 bei geändertem Stand, unbekannte Kennung → keine Karte);
//   · Reha-Woche: Bild nur aus Zahlen, Tagen, Kennungen; Sicht Business, andere Person, ohne Einwilligung (b) bekommen nichts.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-reha-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-reha', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { AKTION_WERKZEUGE, AKTION_WERKZEUG, MANNI_STAPEL_ART } from '@/lib/manni/aktion-werkzeug';
import { PRIVAT_OHNE_EINWILLIGUNG } from '@/lib/manni/privat-aufloesen';
import { GESUNDHEIT_WERKZEUGE, GESUNDHEIT_OHNE_EINWILLIGUNG } from '@/lib/manni/gesundheit-werkzeuge';
import { gesundheitBildAus, gesundheitBildSatz, gesundheitBildZiel, rehaTeile, rehaWocheBild, type RehaWocheBild } from '@/lib/manni/antwort-bild-gesundheit';
import { REHA_ERINNERUNG_TITEL, REZEPT_REST_AB, REZEPT_AUFGABE_TITEL, rehaErinnerungenFaellig, rezeptReste, rehaWoche } from '@/lib/gesundheit/reha';
import { erholungSaeubern, erholungFuerBetrachter, erholungAnwenden, type ErholungStand } from '@/lib/gesundheit/erholung';
import { WEG } from '@/lib/wege';
import { kontenSaeen } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
type Kontext = Parameters<typeof AKTION_WERKZEUGE[typeof AKTION_WERKZEUG]['lauf']>[3];
const PRIVAT = { sicht: 'privat' } as Kontext, BUSINESS = { sicht: 'business' } as Kontext;
const lage = GESUNDHEIT_WERKZEUGE.gesundheit_lage.lauf;
const JETZT = '2026-12-20T10:00:00.000Z';

const vorbereiten = (aktion: string, felder: Record<string, unknown>, person = 'person-a', kontext: Kontext = PRIVAT) =>
  AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion, felder }, 'http://test', person, kontext);
const offene = async () => (((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni' && v.status === 'offen'));
async function karteFuer(aktion: string, felder: Record<string, unknown>, person = 'person-a'): Promise<Vorschlag> {
  expect(await offene(), 'vorher keine offene Karte').toHaveLength(0);
  const r = await vorbereiten(aktion, felder, person);
  expect(JSON.stringify(r), aktion).toMatch(/NICHT AUSGEFÜHRT/);
  const [k] = await offene();
  expect(k, `${aktion}: Karte`).toBeTruthy();
  return k;
}
const ja = (k: Vorschlag, person = 'person-a') => MANNI_STAPEL_ART.freigeben(k, person, { sitzung: true });
const srv = () => import('@/lib/gesundheit/erholung-server');
const erholungVon = async (p: string) => (await (await srv()).erholungLaden(p)).erholung;
async function aendern(person: string, ops: unknown[]) {
  const s = await srv();
  const r = await s.erholungAendern(person, (await s.erholungLaden(person)).stand, ops, JETZT);
  expect(r.ok, JSON.stringify(r)).toBe(true);
  return r;
}
const meldungen = async (p: string) => {
  const [{ loadJson }, { meldungenSpeicher }] = await Promise.all([import('@/lib/store/local-db'), import('@/lib/meldungen/speicher')]);
  return JSON.stringify((await loadJson<unknown>(meldungenSpeicher(p))) ?? {});
};

/** Reiner Stand für die Rechnungen (ohne Platte). */
function stand(ops: unknown[], basis: ErholungStand | null = null): ErholungStand {
  return erholungAnwenden(basis, ops, JETZT);
}

let HEUTE = '';
beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  await kontenSaeen();
  HEUTE = (await import('@/lib/zeit')).localDay();
  const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
  for (const p of ['person-a', 'person-b']) await e.gesundheitErklaeren(p, 'verarbeiten', true, e.GESUNDHEIT_FASSUNG);
  await e.gesundheitErklaeren('person-a', 'ki', true, e.GESUNDHEIT_FASSUNG); // nur person-a gibt ihre Gesundheit an die KI
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Erinnerungen (rein)', () => {
  const basis = () => stand([
    { op: 'programm', programm: { name: 'Übungen am Morgen', proWoche: 7, tage: [] } },
    { op: 'einstellungen', einstellungen: { erinnerungen: { uebungen: { an: true, um: '08:00', tage: [1, 3, 5] }, termin: { an: true, um: '18:00' } } } },
  ]);

  it('Übungen: nur an gewählten Wochentagen, im Fenster, solange etwas offen ist — Riegel sperrt den Tag', () => {
    const s = basis();
    expect(rehaErinnerungenFaellig(s, '2026-12-28T08:10')).toEqual([{ art: 'uebungen', tag: '2026-12-28' }]); // Montag
    expect(rehaErinnerungenFaellig(s, '2026-12-29T08:10')).toEqual([]); // Dienstag: nicht gewählt
    expect(rehaErinnerungenFaellig(s, '2026-12-28T07:50')).toEqual([]); // vor der Uhrzeit
    expect(rehaErinnerungenFaellig(s, '2026-12-28T11:00')).toEqual([]); // Fenster vorbei
    expect(rehaErinnerungenFaellig({ ...s, erinnert: { uebungen: '2026-12-28' } }, '2026-12-28T08:30')).toEqual([]);
    const erledigt = stand([{ op: 'einheit', einheit: { tag: '2026-12-28', programmId: s.programme[0].id } }], s);
    expect(rehaErinnerungenFaellig(erledigt, '2026-12-28T08:10')).toEqual([]); // nichts mehr offen
  });

  it('Termin am Vortag nur bei laufender Serie mit offenem Termin morgen; aus = nichts; ohne Einstellung bit-gleich', () => {
    let s = stand([{ op: 'behandlung', behandlung: { art: 'Therapie', geplant: 10 } }], basis());
    const id = s.behandlungen[0].id;
    s = stand([{ op: 'behandlung-termin', id, termin: { tag: '2026-12-29', uhr: '09:30' } }], s);
    expect(rehaErinnerungenFaellig(s, '2026-12-28T18:05').map(f => f.art)).toEqual(['termin']);
    const aus = stand([{ op: 'einstellungen', einstellungen: { erinnerungen: { termin: { an: false } } } }], s);
    expect(aus.einstellungen.erinnerungen?.termin).toEqual({ an: false, um: '18:00' });
    expect(rehaErinnerungenFaellig(aus, '2026-12-28T18:05')).toEqual([]);
    const weg = stand([{ op: 'einstellungen', einstellungen: { erinnerungen: { termin: null, uebungen: null } } }], aus);
    expect(weg.einstellungen).not.toHaveProperty('erinnerungen');
    // Ohne die neuen Felder liest der Säuberer bit-gleich (keine leeren Felder entstehen).
    const alt = { v: 1, programme: [], einheiten: [], behandlungen: [], ziele: [], einstellungen: { vorschlag: true } };
    expect(JSON.stringify(erholungSaeubern(alt))).toBe(JSON.stringify(erholungSaeubern(JSON.parse(JSON.stringify(erholungSaeubern(alt))))));
    expect(erholungSaeubern(alt)).not.toHaveProperty('erinnert');
    expect(erholungSaeubern(alt)!.einstellungen).toEqual({ vorschlag: true });
  });

  it('Titel fest und ohne Werte; ungültige Einstellungen werden abgelehnt (nie still)', () => {
    for (const t of Object.values(REHA_ERINNERUNG_TITEL)) expect(t).not.toMatch(/\d/);
    expect(() => stand([{ op: 'einstellungen', einstellungen: { erinnerungen: { uebungen: { an: true, um: '8 Uhr' } } } }])).toThrow(/HH:MM/);
    expect(() => stand([{ op: 'einstellungen', einstellungen: { erinnerungen: { checkin: { an: true, um: '08:00', tage: [1] } } } }])).toThrow(/Wochentage/);
    expect(() => stand([{ op: 'einstellungen', einstellungen: { erinnerungen: { morgens: { an: true, um: '08:00' } } } }])).toThrow(/Unbekannte Erinnerung/);
  });
});

describe('Erinnerungen im Takt', () => {
  it('einmal je Tag, nur an die Person selbst, fester Titel; Riegel zählt nicht zum Stand und bleibt bei der Person', async () => {
    await aendern('person-a', [
      { op: 'programm', programm: { name: 'Übungen am Morgen', proWoche: 7, tage: [] } },
      { op: 'einstellungen', einstellungen: { erinnerungen: { uebungen: { an: true, um: '08:00' } } } },
    ]);
    const vorher = (await (await srv()).erholungLaden('person-a')).stand;
    const { rehaErinnerungenImTakt } = await import('@/lib/gesundheit/reha-server');
    const montag = new Date('2026-12-28T07:10:00Z'); // 08:10 in Berlin
    expect(await rehaErinnerungenImTakt(montag)).toEqual({ erinnert: 1 });
    expect(await rehaErinnerungenImTakt(new Date('2026-12-28T07:20:00Z'))).toEqual({ erinnert: 0 });
    const m = await meldungen('person-a');
    expect(m).toContain(REHA_ERINNERUNG_TITEL.uebungen);
    expect(m).not.toMatch(/Übungen am Morgen|08:00/);
    expect(await meldungen('person-b')).not.toContain(REHA_ERINNERUNG_TITEL.uebungen);
    const nachher = await (await srv()).erholungLaden('person-a');
    expect(nachher.stand).toBe(vorher); // Riegel zählt nicht
    expect(nachher.erholung!.erinnert).toEqual({ uebungen: '2026-12-28' });
    expect(erholungFuerBetrachter(nachher.erholung!)).not.toHaveProperty('erinnert');
    expect(erholungFuerBetrachter(nachher.erholung!).einstellungen).not.toHaveProperty('erinnerungen');
    expect(await rehaErinnerungenImTakt(new Date('2026-12-30T07:10:00Z'))).toEqual({ erinnert: 1 }); // nächster Tag wieder
  });

  it('ohne Einwilligung (a) keine Meldung und kein Riegel', async () => {
    await aendern('person-b', [
      { op: 'programm', programm: { name: 'Eigene Übung', proWoche: 7, tage: [] } },
      { op: 'einstellungen', einstellungen: { erinnerungen: { uebungen: { an: true, um: '08:00' } } } },
    ]);
    const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
    await e.gesundheitErklaeren('person-b', 'verarbeiten', false, e.GESUNDHEIT_FASSUNG);
    const { rehaErinnerungenImTakt } = await import('@/lib/gesundheit/reha-server');
    await rehaErinnerungenImTakt(new Date('2026-12-31T07:10:00Z'));
    expect(await meldungen('person-b')).not.toContain(REHA_ERINNERUNG_TITEL.uebungen);
    expect((await erholungVon('person-b'))!.erinnert).toBeUndefined();
    await e.gesundheitErklaeren('person-b', 'verarbeiten', true, e.GESUNDHEIT_FASSUNG);
  });
});

describe('Rezept-Rest', () => {
  it('offen = geplant − wahrgenommen; Hinweis ab ≤ 2 nur bei laufender Serie mit Anzahl', () => {
    let s = stand([
      { op: 'behandlung', behandlung: { art: 'Serie A', geplant: 4 } },
      { op: 'behandlung', behandlung: { art: 'Serie B' } },
      { op: 'behandlung', behandlung: { art: 'Serie C', geplant: 2, status: 'pausiert' } },
    ]);
    const [a] = s.behandlungen;
    s = stand([1, 2].map(i => ({ op: 'behandlung-termin', id: a.id, termin: { tag: `2026-12-0${i}`, erledigt: true } })), s);
    expect(rezeptReste(s)).toEqual([{ id: a.id, geplant: 4, erledigt: 2, offen: 2, knapp: true }]);
    expect(REZEPT_REST_AB).toBe(2);
    s = stand([{ op: 'behandlung-termin', id: a.id, termin: { tag: '2026-12-03', erledigt: false } }], s);
    expect(rezeptReste(s)[0].offen).toBe(2); // geplant, aber nicht wahrgenommen zählt nicht als verbraucht
    const voll = stand([{ op: 'behandlung', behandlung: { art: 'Serie D', geplant: 10 } }]);
    expect(rezeptReste(voll)[0]).toMatchObject({ offen: 10, knapp: false });
  });
});

describe('Karten', () => {
  it('reha_erinnerung: Karte, erst das Ja schreibt die Einstellung; Wochentage nur bei den Übungen', async () => {
    expect(JSON.stringify(await vorbereiten('reha_erinnerung', { art: 'checkin', an: true, um: '19:00', tage: 'mo' }))).toMatch(/nur bei der Erinnerung an die Übungen/);
    const k = await karteFuer('reha_erinnerung', { art: 'checkin', an: true, um: '19:00' });
    expect(k.nachher).toMatch(/nur Glocke/);
    expect((await erholungVon('person-a'))!.einstellungen.erinnerungen?.checkin).toBeUndefined();
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await erholungVon('person-a'))!.einstellungen.erinnerungen?.checkin).toEqual({ an: true, um: '19:00' });
  });

  it('reha_tagebuch: Check-in UND Einheiten in einem Ja; unbekannte Kennung → keine Karte; Plan nötig für Check-in', async () => {
    await aendern('person-a', [{ op: 'plan', plan: { titel: 'Mein Plan', art: 'reha', start: '2026-12-01', checkinAlleTage: 7, stufen: [{ name: 'Stufe A' }, { name: 'Stufe B' }] } }]);
    const e = (await erholungVon('person-a'))!;
    const plan = e.plaene![0].id, prog = e.programme[0].id;
    expect(JSON.stringify(await vorbereiten('reha_tagebuch', { tag: HEUTE, programme: 'ep-gibt-es-nicht' }))).toMatch(/gibt es nicht/);
    expect(JSON.stringify(await vorbereiten('reha_tagebuch', { tag: HEUTE, befinden: 4 }))).toMatch(/Kennung des Gesundheitsplans/);
    expect(JSON.stringify(await vorbereiten('reha_tagebuch', { tag: HEUTE }))).toMatch(/braucht einen Check-in/);
    expect(JSON.stringify(await vorbereiten('reha_tagebuch', { tag: HEUTE, plan, befinden: 7 }))).toMatch(/1 bis 5/);
    expect(await offene()).toHaveLength(0);
    const k = await karteFuer('reha_tagebuch', { tag: HEUTE, plan, befinden: 4, belastbar: 3, notiz: 'lief gut', programme: prog });
    expect(k.nachher).toMatch(/Befinden 4\/5 · belastbar 3\/5 · mit Notiz · 1 Übung erledigt/);
    expect(await ja(k)).toMatchObject({ ok: true });
    const n = (await erholungVon('person-a'))!;
    expect(n.plaene![0].checkins.find(c => c.tag === HEUTE)).toMatchObject({ befinden: 4, belastbar: 3, notiz: 'lief gut' });
    expect(n.einheiten.filter(x => x.tag === HEUTE && x.programmId === prog)).toHaveLength(1);
  });

  it('reha_tagebuch: Stand geändert → 409, nichts geschrieben (beides oder nichts)', async () => {
    const e = (await erholungVon('person-a'))!;
    const plan = e.plaene![0].id, prog = e.programme[0].id;
    const k = await karteFuer('reha_tagebuch', { tag: '2026-12-02', plan, befinden: 2, programme: prog });
    await aendern('person-a', [{ op: 'fokus', fokus: 'Ein Satz' }]);
    const r = await ja(k);
    expect(r).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).toMatch(/409|geändert|Stand/i);
    const n = (await erholungVon('person-a'))!;
    expect(n.plaene![0].checkins.some(c => c.tag === '2026-12-02')).toBe(false);
    expect(n.einheiten.some(x => x.tag === '2026-12-02')).toBe(false);
    await (await import('@/lib/manni/stapel')).entscheide(k.id, 'abgelehnt', { grund: 'Test', von: 'person-a' });
  });

  it('reha_rezept_aufgabe: Karte, das Ja legt EINE private Aufgabe „nur ich“ mit festem Titel an', async () => {
    const k = await karteFuer('reha_rezept_aufgabe', { faellig: '2027-01-08' });
    expect(k.nachher).toContain(REZEPT_AUFGABE_TITEL);
    expect(await ja(k)).toMatchObject({ ok: true });
    const { loadJson } = await import('@/lib/store/local-db');
    const roh = await loadJson<{ tasks?: Record<string, unknown>[] } | Record<string, unknown>[]>('tasks');
    const liste = (Array.isArray(roh) ? roh : roh?.tasks ?? []) as Record<string, unknown>[];
    const t = liste.filter(x => x.title === REZEPT_AUFGABE_TITEL);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ space: 'privat', sichtbarkeit: 'nur-ich', dueDate: '2027-01-08' });
  });

  it('Sicht Business und ohne Einwilligung (b): keine Karte', async () => {
    const rb = JSON.stringify(await vorbereiten('reha_tagebuch', { tag: HEUTE, programme: 'ep-x' }, 'person-a', BUSINESS));
    expect(rb).not.toMatch(/NICHT AUSGEFÜHRT/);
    const ohne = JSON.stringify(await vorbereiten('reha_erinnerung', { art: 'uebungen', an: true, um: '08:00' }, 'person-b'));
    expect(ohne).toContain(PRIVAT_OHNE_EINWILLIGUNG.slice(0, 40));
  });
});

describe('Reha-Woche (gesundheit_lage teil „reha“)', () => {
  it('Text nennt Kennungen und Wege, Bild nur Zahlen, Tage, Kennungen', async () => {
    const r = await lage({ teil: 'reha' }, 'http://test', 'person-a', PRIVAT);
    const text = JSON.stringify(r);
    expect(text).toMatch(/erholung_behandlung_termin/);
    expect(text).toMatch(/freie_zeit/);
    expect(text).toMatch(/reha_tagebuch/);
    expect(text).toMatch(/Ärztin\/Arzt bzw\. Therapie/);
    const bild = (r as { daten?: { bild?: RehaWocheBild } }).daten?.bild;
    expect(bild?.art).toBe('reha-woche');
    expect(JSON.stringify(bild)).not.toMatch(/Übungen am Morgen|Mein Plan|lief gut|Stufe A|Therapie/);
    expect(gesundheitBildZiel(bild!).href).toBe(WEG.erholung());
    expect(gesundheitBildSatz(bild!)).toMatch(/abstimmen/);
  });

  it('Prüfstelle lässt keinen Freitext durch; Rot nur für Überfälliges', () => {
    const tage = Array.from({ length: 7 }, (_, i) => ({ tag: `2026-12-2${i + 1}`, ist: i === 0 ? 1 : 0, soll: 1, name: 'Geheim' }));
    const b = gesundheitBildAus({ art: 'reha-woche', von: '2026-12-21', heute: '2026-12-24', tage, woche: { ist: 1, soll: 7 }, termineVorbei: 0, rezept: [{ id: 'eb-1', offen: 2, geplant: 10, art: 'Geheim' }], erinnerungen: { uebungen: true, checkin: false, termin: false }, notiz: 'Geheim' }) as RehaWocheBild;
    expect(b).toBeTruthy();
    expect(JSON.stringify(b)).not.toContain('Geheim');
    expect(gesundheitBildAus({ art: 'reha-woche', von: '2026-12-21', heute: '2026-12-24', tage: tage.slice(1), woche: { ist: 0, soll: 0 }, rezept: [], erinnerungen: {} })).toBeNull();
    expect(gesundheitBildAus({ art: 'reha-woche', von: '2026-12-21', heute: '2026-12-24', tage, woche: { ist: 0, soll: 0 }, rezept: [{ id: 'mit leerzeichen', offen: 1, geplant: 2 }], erinnerungen: {} })).toBeNull();
    const t = rehaTeile(b);
    expect(t.zeilen.filter(z => z.ton === 'kritisch')).toHaveLength(0);
    expect(t.zeilen.find(z => z.id === 'rezept')!.ton).toBe('achtung');
    const ueber = rehaTeile({ ...b, termineVorbei: 1, plan: { id: 'gp-1', stufe: 1, stufen: 2, checkins: [], checkin: '2026-12-20', checkinUeberfaellig: true } });
    expect(ueber.zeilen.filter(z => z.ton === 'kritisch').map(z => z.id).sort()).toEqual(['checkin', 'termin']);
  });

  it('rehaWoche rechnet Soll je Tag aus festen Tagen; Termin vorbei ohne Haken zählt', () => {
    let s = stand([{ op: 'programm', programm: { name: 'A', proWoche: 2, tage: [1, 3] } }, { op: 'behandlung', behandlung: { art: 'B', geplant: 3 } }]);
    s = stand([{ op: 'behandlung-termin', id: s.behandlungen[0].id, termin: { tag: '2026-12-21' } }, { op: 'behandlung-termin', id: s.behandlungen[0].id, termin: { tag: '2026-12-26', uhr: '10:00' } }], s);
    const w = rehaWoche(s, '2026-12-24');
    expect(w.tage.map(t => t.soll)).toEqual([1, 0, 1, 0, 0, 0, 0]);
    expect(w.woche).toEqual({ ist: 0, soll: 2 });
    expect(w.naechsterTermin).toMatchObject({ tag: '2026-12-26', uhr: '10:00' });
    expect(w.termineOffenVorbei).toBe(1);
  });

  it('Serie: Wochen in Folge mit erfülltem Soll, die laufende erst wenn erfüllt; nur gezählt', () => {
    let s = stand([{ op: 'programm', programm: { name: 'A', proWoche: 2, tage: [] } }]);
    const pid = s.programme[0].id;
    s = { ...s, programme: s.programme.map(p => ({ ...p, angelegt: '2026-11-01T10:00:00.000Z' })) };
    const ein = (tag: string) => ({ op: 'einheit', einheit: { tag, programmId: pid } });
    // KW 49 (30.11.) zwei, KW 50 (07.12.) eine — Lücke, KW 51 (14.12.) zwei, KW 52 (21.12.) zwei
    s = stand([ein('2026-12-01'), ein('2026-12-02'), ein('2026-12-08'), ein('2026-12-15'), ein('2026-12-16'), ein('2026-12-21'), ein('2026-12-22')], s);
    expect(rehaWoche(s, '2026-12-24').serie).toEqual({ wochen: 2, laufend: true });
    const ohne22 = { ...s, einheiten: s.einheiten.filter(e => e.tag !== '2026-12-22') };
    expect(rehaWoche(ohne22, '2026-12-21').serie).toEqual({ wochen: 1, laufend: false });
    const b = rehaWocheBild(rehaWoche(s, '2026-12-24'))!;
    expect(b.serie).toEqual({ wochen: 2, laufend: true });
    expect(rehaTeile(b).zeilen.find(z => z.id === 'serie')).toMatchObject({ text: '2 Wochen', ton: 'neutral' });
    expect(gesundheitBildAus({ ...b, serie: { wochen: 99, laufend: true } })).toBeNull();
    // ohne Programm: nichts
    expect(rehaWoche({ ...s, programme: [] }, '2026-12-24').serie).toEqual({ wochen: 0, laufend: false });
  });

  it('Sicht Business, andere Person, ohne Einwilligung (b), ohne Person: nichts', async () => {
    const rb = JSON.stringify(await lage({ teil: 'reha' }, 'http://test', 'person-a', BUSINESS));
    expect(rb).not.toMatch(/bild|reha-woche|Mein Plan/);
    expect(JSON.stringify(await lage({ teil: 'reha' }, 'http://test', 'person-b', PRIVAT))).toContain(GESUNDHEIT_OHNE_EINWILLIGUNG.slice(0, 40));
    const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
    await e.gesundheitErklaeren('person-b', 'ki', true, e.GESUNDHEIT_FASSUNG);
    const rb2 = JSON.stringify(await lage({ teil: 'reha' }, 'http://test', 'person-b', PRIVAT));
    expect(rb2).not.toMatch(/Mein Plan|Übungen am Morgen/);
    await e.gesundheitErklaeren('person-b', 'ki', false, e.GESUNDHEIT_FASSUNG);
    expect(JSON.stringify(await lage({ teil: 'reha' }, 'http://test', undefined, PRIVAT))).toMatch(/angemeldete Person/);
  });

  it('nichts Persönliches in den neuen Dateien', () => {
    const roh = ['lib/gesundheit/reha.ts', 'lib/gesundheit/reha-server.ts', 'lib/manni/antwort-bild-gesundheit.ts', 'lib/manni/aktionen/privat.ts', 'lib/erklaerungen/manni-gesundheit.ts'].map(p => readFileSync(p, 'utf8')).join('\n');
    expect(roh).not.toMatch(/kevin|malin|psoria|bandscheibe|cannabis|knie|rücken|ruecken|schulter/i);
  });
});

describe('Reha-Woche: Schmerz und offener Schub (24.12.)', () => {
  it('zeigt nur Eingetragenes: Mittel der Woche, offener Schub mit Stärke', async () => {
    const { rehaKoerper } = await import('@/lib/gesundheit/reha');
    const { rehaTeile, rehaWocheBild } = await import('@/lib/manni/antwort-bild-gesundheit');
    const s = {
      einheiten: [
        { id: 'e1', tag: '2026-12-21', schmerz: 3 }, { id: 'e2', tag: '2026-12-22', schmerz: 4 }, { id: 'e3', tag: '2026-12-23' },
        { id: 'e4', tag: '2026-12-14', schmerz: 9 },
      ],
      schuebe: [{ id: 'sb-1', beginn: '2026-12-20', bereich: 'Rücken', staerke: 6 }, { id: 'sb-0', beginn: '2026-11-01', ende: '2026-11-05', bereich: 'Knie', staerke: 5 }],
    } as never;
    const tage = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];
    const k = rehaKoerper(s, tage);
    expect(k).toEqual({ schmerzMittel: 3.5, schmerzN: 2, schubOffen: 1, schubSeit: '2026-12-20', schubStaerke: 6 });
    const bild = rehaWocheBild({
      von: tage[0], heute: '2026-12-24', tage: tage.map(tag => ({ tag, ist: 0, soll: 0 })), woche: { ist: 0, soll: 0 }, programme: 0, plan: null,
      naechsterTermin: null, termineOffenVorbei: 0, rezept: [], erinnerungen: { uebungen: false, checkin: false, termin: false }, serie: { wochen: 0, laufend: false }, koerper: k,
    });
    expect(bild?.schmerz).toEqual({ mittel: 3.5, n: 2 });
    const z = rehaTeile(bild!).zeilen;
    expect(z.find(x => x.id === 'schub')?.text).toBe('seit 20.12. · Stärke 6/10');
    expect(z.find(x => x.id === 'schmerz')?.text).toBe('Mittel 3,5/10 aus 2 Angaben');
    expect(z.every(x => x.ton !== 'kritisch' || x.id !== 'schub')).toBe(true);
  });
  it('ohne Angaben keine Zeile, und unsinnige Bild-Werte werden abgelehnt', async () => {
    const { rehaKoerper } = await import('@/lib/gesundheit/reha');
    const { gesundheitBildAus } = await import('@/lib/manni/antwort-bild-gesundheit');
    expect(rehaKoerper({ einheiten: [], schuebe: [] } as never, ['2026-12-21'])).toEqual({ schmerzMittel: null, schmerzN: 0, schubOffen: 0, schubSeit: null, schubStaerke: null });
    const grund = { art: 'reha-woche', von: '2026-12-21', heute: '2026-12-24', tage: [], woche: { ist: 0, soll: 0 }, termineVorbei: 0, rezept: [], erinnerungen: {} };
    expect(gesundheitBildAus({ ...grund, schmerz: { mittel: 14, n: 2 } })).toBeNull();
    expect(gesundheitBildAus({ ...grund, schub: { offen: 1, seit: 'gestern', staerke: 5 } })).toBeNull();
  });
});
