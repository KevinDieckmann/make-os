// ─── Schmerz je Einheit und Schub-Protokoll (24.12.) — Wächter ───────────────────────────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz. Geprüft:
//   · Modell: Schmerz 0–10 / Schwierigkeit 1–5 / Umfang optional an der Einheit, Schub-Schritt anlegen/ändern/beenden, Prüfung (nie still geklemmt), 413 über der Grenze;
//   · additiv: ein Altbestand ohne die neuen Felder liest bit-gleich, der Fingerabdruck bleibt;
//   · Karten nur im Modus Privat, nur mit Einwilligung (b), erst das Ja schreibt; Sicht Business bekommt nichts;
//   · Gesprächszettel zeigt Schübe und Schmerz je Einheit; geteilte Ansicht ohne eigene Worte.
// Bereiche sind bewusst neutral („Bereich A“) — keine Körperstellen in Code oder Tests.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-schmerz-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-schmerz', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { AKTION_WERKZEUGE, AKTION_WERKZEUG, MANNI_STAPEL_ART } from '@/lib/manni/aktion-werkzeug';
import { aktionPruefen } from '@/lib/manni/aktionen';
import { PRIVAT_OHNE_EINWILLIGUNG } from '@/lib/manni/privat-aufloesen';
import { PRIVAT_GESUNDHEIT } from '@/lib/manni/aktionen/privat';
import { GESUNDHEIT_WERKZEUGE } from '@/lib/manni/gesundheit-werkzeuge';
import { gespraechszettel, schmerzZuletzt, schuebeAktuell, tagebuchZeile } from '@/lib/gesundheit/reha';
import { ERHOLUNG_GRENZEN, erholungAnwenden, erholungFuerBetrachter, erholungSaeubern, type ErholungStand } from '@/lib/gesundheit/erholung';
import { erholungFingerabdruck } from '@/lib/gesundheit/erholung-server';
import { kontenSaeen } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
type Kontext = Parameters<typeof AKTION_WERKZEUGE[typeof AKTION_WERKZEUG]['lauf']>[3];
const PRIVAT = { sicht: 'privat' } as Kontext, BUSINESS = { sicht: 'business' } as Kontext;
const JETZT = '2026-12-20T10:00:00.000Z';
const lage = GESUNDHEIT_WERKZEUGE.gesundheit_lage.lauf;

const stand = (ops: unknown[], basis: ErholungStand | null = null) => erholungAnwenden(basis, ops, JETZT);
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

describe('Modell (rein)', () => {
  const basis = () => stand([{ op: 'programm', programm: { name: 'Programm A', proWoche: 3, tage: [] } }]);

  it('Einheit: Schmerz 0–10, Schwierigkeit 1–5, Umfang — geprüft, nie geklemmt; Einheit des Tages wird ergänzt, nicht verdoppelt', () => {
    const s = basis(); const id = s.programme[0].id;
    const a = stand([{ op: 'einheit', einheit: { tag: '2026-12-20', programmId: id, schmerz: 0, schwierigkeit: 2, umfang: '3 × 12' } }], s);
    expect(a.einheiten[0]).toMatchObject({ schmerz: 0, schwierigkeit: 2, umfang: '3 × 12' });
    const b = stand([{ op: 'einheit', einheit: { tag: '2026-12-20', programmId: id, schmerz: 4 } }], a);
    expect(b.einheiten).toHaveLength(1);
    expect(b.einheiten[0]).toMatchObject({ schmerz: 4, schwierigkeit: 2 });
    expect(stand([{ op: 'einheit', einheit: { tag: '2026-12-20', programmId: id } }], b).einheiten[0].schmerz).toBe(4); // bloßes Abhaken ändert nichts
    for (const e of [{ schmerz: 11 }, { schmerz: -1 }, { schmerz: 3.5 }, { schwierigkeit: 0 }, { schwierigkeit: 6 }])
      expect(() => stand([{ op: 'einheit', einheit: { tag: '2026-12-21', programmId: id, ...e } }], s), JSON.stringify(e)).toThrow(/ganze Zahl/);
    expect(() => stand([{ op: 'einheit', einheit: { tag: '2026-12-21', umfang: 'x'.repeat(ERHOLUNG_GRENZEN.umfang + 1) } }], s)).toThrow(/höchstens/);
    expect(schmerzZuletzt(b, id)).toEqual([{ tag: '2026-12-20', schmerz: 4, schwierigkeit: 2 }]);
  });

  it('Schub: anlegen, ändern, beenden, wieder öffnen; Prüfung von Tag, Stärke, Seite, Ende vor Beginn', () => {
    const s = stand([{ op: 'schub', schub: { beginn: '2026-12-18', bereich: 'Bereich A', seite: 'links', staerke: 6, ausloeser: 'eigene Worte' } }]);
    const x = s.schuebe![0];
    expect(x.id).toMatch(/^sb-/);
    expect(x).toMatchObject({ beginn: '2026-12-18', bereich: 'Bereich A', seite: 'links', staerke: 6, ausloeser: 'eigene Worte' });
    expect(x).not.toHaveProperty('ende');
    const zu = stand([{ op: 'schub', id: x.id, schub: { ende: '2026-12-20' } }], s);
    expect(zu.schuebe![0]).toMatchObject({ ende: '2026-12-20', staerke: 6, bereich: 'Bereich A' });
    expect(stand([{ op: 'schub', id: x.id, schub: { ende: null } }], zu).schuebe![0]).not.toHaveProperty('ende');
    expect(() => stand([{ op: 'schub', id: x.id, schub: { ende: '2026-12-01' } }], s)).toThrow(/vor dem Beginn/);
    expect(() => stand([{ op: 'schub', schub: { beginn: '2026-12-18', bereich: 'Bereich A', staerke: 11 } }])).toThrow(/0 bis 10/);
    expect(() => stand([{ op: 'schub', schub: { beginn: '2026-12-18', bereich: 'Bereich A' } }])).toThrow(/Stärke fehlt/);
    expect(() => stand([{ op: 'schub', schub: { beginn: '2026-12-18', staerke: 2 } }])).toThrow(/Bereich fehlt/);
    expect(() => stand([{ op: 'schub', schub: { beginn: '18.12.', bereich: 'Bereich A', staerke: 2 } }])).toThrow(/JJJJ-MM-TT/);
    expect(() => stand([{ op: 'schub', schub: { beginn: '2026-12-18', bereich: 'Bereich A', staerke: 2, seite: 'oben' } }])).toThrow(/Seite/);
    expect(() => stand([{ op: 'schub', id: 'sb-gibt-es-nicht', schub: { ende: '2026-12-20' } }], s)).toThrow(/nicht gefunden/);
    const weg = stand([{ op: 'weg', liste: 'schuebe', id: x.id }], s);
    expect(weg).not.toHaveProperty('schuebe');
  });

  it('Grenze: über ERHOLUNG_GRENZEN.schuebe → 413, nichts gekürzt', () => {
    const voll = erholungSaeubern({ v: 1, programme: [], einheiten: [], behandlungen: [], ziele: [], fokus: '', einstellungen: {},
      schuebe: Array.from({ length: ERHOLUNG_GRENZEN.schuebe }, (_, i) => ({ id: `sb-${i}`, beginn: '2026-01-01', bereich: 'Bereich A', staerke: 1, am: JETZT })) })!;
    expect(voll.schuebe).toHaveLength(ERHOLUNG_GRENZEN.schuebe);
    try { stand([{ op: 'schub', schub: { beginn: '2026-12-18', bereich: 'Bereich A', staerke: 2 } }], voll); throw new Error('kein Fehler'); }
    catch (e) { expect((e as { status?: number }).status).toBe(413); }
  });

  it('additiv: Altbestand ohne neue Felder liest bit-gleich, Fingerabdruck bleibt; unbekannte Werte fallen beim Lesen nicht in den Stand', () => {
    const alt = { v: 1, programme: [{ id: 'ep-1', name: 'Programm A', art: 'eigene', uebungen: [], proWoche: 2, tage: [], status: 'aktiv', angelegt: JETZT }],
      einheiten: [{ id: 'ee-1', tag: '2026-12-01', programmId: 'ep-1', art: 'eigene', am: JETZT }], behandlungen: [], ziele: [], fokus: '', einstellungen: {} };
    const gelesen = erholungSaeubern(alt)!;
    expect(gelesen).not.toHaveProperty('schuebe');
    expect(gelesen.einheiten[0]).not.toHaveProperty('schmerz');
    expect(JSON.stringify(erholungSaeubern(JSON.parse(JSON.stringify(gelesen))))).toBe(JSON.stringify(gelesen));
    expect(erholungFingerabdruck(gelesen)).toBe(erholungFingerabdruck(erholungSaeubern(JSON.parse(JSON.stringify(alt)))));
    // Gespeicherte neue Felder überstehen das Lesen; ungültige Werte werden nicht in Zahlen verwandelt.
    const neu = erholungSaeubern({ ...alt, einheiten: [{ ...alt.einheiten[0], schmerz: 3, schwierigkeit: 9 }], schuebe: [{ id: 'sb-1', beginn: '2026-12-01', bereich: 'Bereich A', staerke: 5, am: JETZT }] })!;
    expect(neu.einheiten[0]).toMatchObject({ schmerz: 3 });
    expect(neu.einheiten[0]).not.toHaveProperty('schwierigkeit');
    expect(neu.schuebe).toHaveLength(1);
  });

  it('geteilte Ansicht: Schübe ohne Auslöser und Notiz', () => {
    const s = stand([{ op: 'schub', schub: { beginn: '2026-12-18', bereich: 'Bereich A', staerke: 6, ausloeser: 'eigene Worte', notiz: 'Notiz X' } }]);
    const b = JSON.stringify(erholungFuerBetrachter(s));
    expect(b).toContain('Bereich A');
    expect(b).not.toMatch(/eigene Worte|Notiz X/);
  });

  it('Gesprächszettel: Abschnitt „Schübe im Zeitraum“ und Schmerz je Einheit; Tagebuchzeile mit Schmerz', () => {
    let s = basis(); const id = s.programme[0].id;
    s = stand([
      { op: 'einheit', einheit: { tag: '2026-12-10', programmId: id, schmerz: 5, schwierigkeit: 3 } },
      { op: 'einheit', einheit: { tag: '2026-12-12', programmId: id, schmerz: 3 } },
      { op: 'schub', schub: { beginn: '2026-12-11', ende: '2026-12-13', bereich: 'Bereich A', seite: 'rechts', staerke: 7, ausloeser: 'eigene Worte' } },
      { op: 'schub', schub: { beginn: '2026-12-15', bereich: 'Bereich B', staerke: 4 } },
      { op: 'schub', schub: { beginn: '2026-10-01', ende: '2026-10-05', bereich: 'Bereich C', staerke: 2 } },
    ], s);
    const z = gespraechszettel(s, '2026-12-20', { seit: '2026-12-01' });
    expect(z.schuebe).toBe(2);
    expect(z.text).toMatch(/## Schübe im Zeitraum/);
    expect(z.text).toMatch(/2026-12-11 bis 2026-12-13 · Bereich A \(rechts\) · Stärke 7\/10 · Auslöser \(eigene Worte\): eigene Worte/);
    expect(z.text).toMatch(/2026-12-15 bis offen · Bereich B · Stärke 4\/10/);
    expect(z.text).not.toContain('Bereich C');
    expect(z.text).toMatch(/2026-12-10: Schmerz 5\/10 · Schwierigkeit 3\/5/);
    expect(z.text).not.toMatch(/solltest|empfehl|zu viel|zu hoch|bedenklich/i);
    const leer = gespraechszettel(basis(), '2026-12-20');
    expect(leer.text).toMatch(/## Schübe im Zeitraum\n- keine eingetragen/);
    const sa = schuebeAktuell(s, '2026-12-20');
    expect(sa.offen.map(x => x.bereich)).toEqual(['Bereich B']);
    expect(sa.kuerzlich.map(x => x.bereich)).toEqual(['Bereich A']);
    expect(tagebuchZeile({ tag: '2026-12-20', schmerz: 2, schwierigkeit: 4 }, () => undefined)).toBe('- **2026-12-20** Schmerz 2/10 · Schwierigkeit 4/5');
  });
});

describe('Karten', () => {
  it('Katalog: reha_schub ist Gesundheit (Einwilligung b), Prüfung der Felder ohne Raten', () => {
    expect(PRIVAT_GESUNDHEIT.has('reha_schub')).toBe(true);
    expect(aktionPruefen('reha_schub', { beginn: '2026-12-20', bereich: 'Bereich A' })).toMatchObject({ ok: false, fehler: expect.stringMatching(/staerke/) });
    expect(aktionPruefen('reha_schub', { beginn: '2026-12-20', bereich: 'Bereich A', staerke: 12 })).toMatchObject({ ok: false });
    expect(aktionPruefen('reha_schub', { beginn: '2026-12-20', ende: '2026-12-19', bereich: 'Bereich A', staerke: 3 })).toMatchObject({ ok: false });
    expect(aktionPruefen('reha_schub', { schub: 'sb-1' })).toMatchObject({ ok: false });
    expect(aktionPruefen('reha_schub', { beginn: '2026-12-20', bereich: 'Bereich A', staerke: 0, seite: 'links' })).toMatchObject({ ok: true });
    expect(aktionPruefen('erholung_einheit', { tag: '2026-12-20', schmerz: 11 })).toMatchObject({ ok: false });
    expect(aktionPruefen('reha_tagebuch', { tag: '2026-12-20', programme: 'ep-a, ep-b', schmerz: 3 })).toMatchObject({ ok: false, fehler: expect.stringMatching(/genau ein Programm/) });
  });

  it('reha_schub: Karte, erst das Ja schreibt; beenden über die Kennung; unbekannte Kennung → keine Karte', async () => {
    const k = await karteFuer('reha_schub', { beginn: HEUTE, bereich: 'Bereich A', seite: 'beidseits', staerke: 6, ausloeser: 'eigene Worte' });
    expect(k.nachher).toMatch(/Neuer Schub · ab .* · Bereich A \(beidseits\) · Stärke 6\/10 · mit Auslöser/);
    expect((await erholungVon('person-a'))?.schuebe).toBeUndefined();
    expect(await ja(k)).toMatchObject({ ok: true });
    const x = (await erholungVon('person-a'))!.schuebe![0];
    expect(x).toMatchObject({ beginn: HEUTE, bereich: 'Bereich A', staerke: 6 });
    expect(JSON.stringify(await vorbereiten('reha_schub', { schub: 'sb-gibt-es-nicht', ende: HEUTE }))).toMatch(/gibt es nicht/);
    expect(JSON.stringify(await vorbereiten('reha_schub', { schub: x.id, ende: '2020-01-01' }))).toMatch(/vor dem Beginn/);
    expect(await offene()).toHaveLength(0);
    const zu = await karteFuer('reha_schub', { schub: x.id, ende: HEUTE });
    expect(await ja(zu)).toMatchObject({ ok: true });
    expect((await erholungVon('person-a'))!.schuebe![0]).toMatchObject({ ende: HEUTE, staerke: 6 });
  });

  it('erholung_einheit und reha_tagebuch tragen Schmerz/Schwierigkeit erst nach dem Ja ein', async () => {
    await aendern('person-a', [{ op: 'programm', programm: { name: 'Programm A', proWoche: 3, tage: [] } }]);
    const prog = (await erholungVon('person-a'))!.programme[0].id;
    const k = await karteFuer('reha_tagebuch', { tag: HEUTE, programme: prog, schmerz: 3, schwierigkeit: 2, umfang: '3 × 10' });
    expect(k.nachher).toMatch(/1 Übung erledigt · Schmerz 3\/10 · Schwierigkeit 2\/5/);
    expect((await erholungVon('person-a'))!.einheiten).toHaveLength(0);
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await erholungVon('person-a'))!.einheiten[0]).toMatchObject({ programmId: prog, schmerz: 3, schwierigkeit: 2, umfang: '3 × 10' });
    const e = await karteFuer('erholung_einheit', { tag: HEUTE, programm: prog, schmerz: 1 });
    expect(e.nachher).toMatch(/Schmerz 1\/10/);
    expect(await ja(e)).toMatchObject({ ok: true });
    const n = (await erholungVon('person-a'))!;
    expect(n.einheiten).toHaveLength(1); // dieselbe Einheit des Tages, ergänzt
    expect(n.einheiten[0]).toMatchObject({ schmerz: 1, schwierigkeit: 2 });
  });

  it('nur Modus Privat, nur mit Einwilligung (b)', async () => {
    const rb = JSON.stringify(await vorbereiten('reha_schub', { beginn: HEUTE, bereich: 'Bereich A', staerke: 2 }, 'person-a', BUSINESS));
    expect(rb).not.toMatch(/NICHT AUSGEFÜHRT/);
    const ohne = JSON.stringify(await vorbereiten('reha_schub', { beginn: HEUTE, bereich: 'Bereich A', staerke: 2 }, 'person-b'));
    expect(ohne).toContain(PRIVAT_OHNE_EINWILLIGUNG.slice(0, 40));
    expect(await offene()).toHaveLength(0);
    expect((await erholungVon('person-b'))?.schuebe).toBeUndefined();
  });
});

describe('Lage (gesundheit_lage teil „reha“)', () => {
  it('nennt Schmerz je Einheit und offene/beendete Schübe mit Kennung — ohne eigene Worte, ohne Rat', async () => {
    await aendern('person-a', [{ op: 'schub', schub: { beginn: HEUTE, bereich: 'Bereich B', staerke: 4, ausloeser: 'Geheime Worte' } }]);
    const text = JSON.stringify(await lage({ teil: 'reha' }, 'http://test', 'person-a', PRIVAT));
    expect(text).toMatch(/Schmerz je Einheit/);
    expect(text).toMatch(/Offene Schübe/);
    expect(text).toMatch(/Bereich B · Stärke 4\/10 \(sb-/);
    expect(text).toMatch(/beendet: .*Bereich A/);
    expect(text).toMatch(/reha_schub/);
    expect(text).not.toContain('Geheime Worte');
    expect(text).not.toMatch(/du solltest|empfehle/i);
  });

  it('Sicht Business und andere Person ohne Einwilligung bekommen nichts', async () => {
    const rb = JSON.stringify(await lage({ teil: 'reha' }, 'http://test', 'person-a', BUSINESS));
    expect(rb).not.toMatch(/Bereich A|Bereich B|Schub/);
    expect(JSON.stringify(await lage({ teil: 'reha' }, 'http://test', 'person-b', PRIVAT))).not.toMatch(/Bereich A|Bereich B/);
  });
});
