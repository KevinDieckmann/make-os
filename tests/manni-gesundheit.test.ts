// ─── Manni berät privat zur eigenen Gesundheit (24.12.) — Wächter ────────────────────────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz. Geprüft:
//   · Gesundheitsplan (Reha · Wiedereinstieg · Ziel) als Karte → erst das Ja schreibt in den EIGENEN Erholungs-Bestand; Stufe, Check-in, Status ebenso;
//   · Programm anpassen, Behandlungsserie und Termin als Karte; unbekannte Kennungen → keine Karte;
//   · gesundheit_lage (Woche · Pläne · Routinen · Behandlungen) mit Bild — nur Modus Privat, nur die eigene Person, nur mit Einwilligung (b);
//   · Sicht Business bekommt nichts davon; Person X sieht nichts von Person Y; kein Bild-Feld trägt einen Titel oder Namen;
//   · jede Plan-Karte trägt den Hinweis „mit Ärztin/Arzt bzw. Therapie abstimmen“.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-gesundheit-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-gesundheit', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { AKTION } from '@/lib/manni/aktionen';
import { AKTION_WERKZEUGE, AKTION_WERKZEUG, AKTION_NUR_PRIVAT, MANNI_STAPEL_ART } from '@/lib/manni/aktion-werkzeug';
import { PRIVAT_OHNE_EINWILLIGUNG } from '@/lib/manni/privat-aufloesen';
import { GESUNDHEIT_WERKZEUGE, GESUNDHEIT_OHNE_EINWILLIGUNG } from '@/lib/manni/gesundheit-werkzeuge';
import { antwortBildAus, bildSatz, bildTitel, bildZiel } from '@/lib/manni/antwort-bild';
import { gesundheitBildZiel, planStufenPunkte, rasterZellen, wocheTeile, type GesundheitsplanBild, type RasterBild, type GesundheitWocheBild } from '@/lib/manni/antwort-bild-gesundheit';
import { WEG } from '@/lib/wege';
import { kontenSaeen } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
type Kontext = Parameters<typeof AKTION_WERKZEUGE[typeof AKTION_WERKZEUG]['lauf']>[3];
const PRIVAT = { sicht: 'privat' } as Kontext, BUSINESS = { sicht: 'business' } as Kontext;
const lage = GESUNDHEIT_WERKZEUGE.gesundheit_lage.lauf;

let HEUTE = '';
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
const ja = (k: Vorschlag, person = 'person-a', sitzung = true) => MANNI_STAPEL_ART.freigeben(k, person, { sitzung });
const daten = (r: unknown) => (r as { daten?: { bild?: unknown } }).daten;
const erholungVon = async (p: string) => (await (await import('@/lib/gesundheit/erholung-server')).erholungLaden(p)).erholung;

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  await kontenSaeen();
  HEUTE = (await import('@/lib/zeit')).localDay();
  const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
  for (const p of ['person-a', 'person-b']) await e.gesundheitErklaeren(p, 'verarbeiten', true, e.GESUNDHEIT_FASSUNG);
  await e.gesundheitErklaeren('person-a', 'ki', true, e.GESUNDHEIT_FASSUNG); // nur person-a gibt ihre Gesundheit an die KI
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Gesundheitsplan als Karte', () => {
  it('anlegen: Karte mit Hinweis zur Abstimmung, vorbereiten schreibt nichts, erst das Ja; nie bei der anderen Person', async () => {
    const k = await karteFuer('gesundheitsplan_anlegen', { titel: 'Zurück in Bewegung', art: 'wiedereinstieg', start: HEUTE, checkinAlleTage: 7, stufen: 'Stufe A | 2099-01-10 | ohne Pause\nStufe B\nStufe C' });
    expect(k.nachher).toMatch(/mit Ärztin\/Arzt bzw\. Therapie abstimmen/);
    expect(k.nachher).toMatch(/3 Stufen/);
    expect(await erholungVon('person-a')).toBeNull();
    expect(await ja(k, 'person-b')).toMatchObject({ ok: false });
    expect(await ja(k)).toMatchObject({ ok: true });
    const p = (await erholungVon('person-a'))!.plaene![0];
    expect(p).toMatchObject({ titel: 'Zurück in Bewegung', art: 'wiedereinstieg', checkinAlleTage: 7 });
    expect(p.stufen.map(s => s.name)).toEqual(['Stufe A', 'Stufe B', 'Stufe C']);
    expect(await erholungVon('person-b')).toBeNull();
  });

  it('Stufe abhaken, Check-in, Status — jeweils Karte, Ja schreibt; unbekannte Kennung → keine Karte', async () => {
    const p = (await erholungVon('person-a'))!.plaene![0];
    expect(JSON.stringify(await vorbereiten('gesundheitsplan_stufe', { plan: 'gp-gibt-es-nicht', stufe: p.stufen[0].id, erledigt: true }))).toMatch(/gibt es nicht/);
    expect(JSON.stringify(await vorbereiten('gesundheitsplan_stufe', { plan: p.id, stufe: 'gs-gibt-es-nicht', erledigt: true }))).toMatch(/Stufe gibt es/);
    expect(await offene()).toHaveLength(0);
    const s = await karteFuer('gesundheitsplan_stufe', { plan: p.id, stufe: p.stufen[0].id, erledigt: true });
    expect(await ja(s)).toMatchObject({ ok: true });
    expect((await erholungVon('person-a'))!.plaene![0].stufen[0].erledigtAm).toBe(HEUTE);

    expect(JSON.stringify(await vorbereiten('gesundheitsplan_checkin', { plan: p.id, tag: HEUTE }))).toMatch(/Befinden, Belastbarkeit oder eine Notiz/);
    const c = await karteFuer('gesundheitsplan_checkin', { plan: p.id, tag: HEUTE, befinden: 4, belastbar: 3 });
    expect(await ja(c)).toMatchObject({ ok: true });
    expect((await erholungVon('person-a'))!.plaene![0].checkins[0]).toMatchObject({ tag: HEUTE, befinden: 4, belastbar: 3 });

    const st = await karteFuer('gesundheitsplan_status', { plan: p.id, abgestimmt: true });
    expect(await ja(st)).toMatchObject({ ok: true });
    expect((await erholungVon('person-a'))!.plaene![0].abgestimmt).toBe(true);
  });

  it('Programm anpassen, Behandlung und Termin: Karten, Ja schreibt; ein Termin am selben Tag wird abgehakt statt verdoppelt', async () => {
    const pr = await karteFuer('erholung_programm', { name: 'Übungen', proWoche: 3 });
    expect(await ja(pr)).toMatchObject({ ok: true });
    const prog = (await erholungVon('person-a'))!.programme[0];
    expect(JSON.stringify(await vorbereiten('erholung_programm_aendern', { programm: prog.id, tage: 'irgendwann' }))).toMatch(/Wochentage/);
    const pa = await karteFuer('erholung_programm_aendern', { programm: prog.id, stufe: 'Phase 2', tage: 'mo, mi, fr' });
    expect(await ja(pa)).toMatchObject({ ok: true });
    expect((await erholungVon('person-a'))!.programme[0]).toMatchObject({ stufe: 'Phase 2', tage: [1, 3, 5] });

    const b = await karteFuer('erholung_behandlung', { art: 'Therapie', geplant: 6 });
    expect(await ja(b)).toMatchObject({ ok: true });
    const bid = (await erholungVon('person-a'))!.behandlungen[0].id;
    const t1 = await karteFuer('erholung_behandlung_termin', { behandlung: bid, tag: HEUTE, uhr: '09:00' });
    expect(await ja(t1)).toMatchObject({ ok: true });
    const t2 = await karteFuer('erholung_behandlung_termin', { behandlung: bid, tag: HEUTE, erledigt: true });
    expect(await ja(t2)).toMatchObject({ ok: true });
    const termine = (await erholungVon('person-a'))!.behandlungen[0].termine;
    expect(termine).toHaveLength(1);
    expect(termine[0].erledigt).toBe(true);
  });

  it('ohne eigene Einwilligung (b) keine Karte; im Modus Business keine Karte', async () => {
    for (const [a, f] of [['gesundheitsplan_anlegen', { titel: 'P', art: 'reha', start: HEUTE }], ['erholung_behandlung', { art: 'T' }]] as const) {
      expect(JSON.stringify(await vorbereiten(a, f, 'person-b')), a).toContain(PRIVAT_OHNE_EINWILLIGUNG.slice(0, 40));
      expect(JSON.stringify(await vorbereiten(a, f, 'person-a', BUSINESS)), a).toContain(AKTION_NUR_PRIVAT.slice(0, 40));
    }
    expect(await offene()).toHaveLength(0);
  });

  it('jede neue Karte zählt als Gesundheit (Art. 9) und nennt bei Plänen die Abstimmung', () => {
    for (const id of ['gesundheitsplan_anlegen', 'gesundheitsplan_stufe']) expect(AKTION.get(id)!.beschreibung, id).toMatch(/Ärztin\/Arzt bzw\. Therapie abstimmen/);
  });
});

describe('gesundheit_lage — eigene Gesundheit mit Bild', () => {
  it('Woche: Bild mit sieben Tagen, eigene Werte; Pläne: Stufen-Bild; Routinen: Raster; Behandlungen: Kennung', async () => {
    const db = await import('@/lib/store/local-db');
    const { speicherFuer } = await import('@/lib/manni/raum');
    await db.saveJson(speicherFuer('vitals', 'person-a'), { [HEUTE]: { sleep: 7.4, rec: 66, strain: 9.2 } });
    await db.saveJson(speicherFuer('vitals', 'person-b'), { [HEUTE]: { sleep: 4.1, rec: 12 } });
    const w = await lage({}, 'http://test', 'person-a', PRIVAT);
    const bw = antwortBildAus(daten(w)?.bild) as GesundheitWocheBild;
    expect(bw?.art).toBe('gesundheit-woche');
    expect(bw.tage).toHaveLength(7);
    expect(bw.tage.find(t => t.tag === HEUTE)).toMatchObject({ schlaf: 7.4, recovery: 66 });
    expect(JSON.stringify(w)).not.toContain('4.1');
    expect(wocheTeile(bw).leer).toBe(false);
    expect(bildSatz(bw)).toMatch(/Schlaf im Schnitt/);

    const p = await lage({ teil: 'plaene' }, 'http://test', 'person-a', PRIVAT);
    const bp = antwortBildAus(daten(p)?.bild) as GesundheitsplanBild;
    expect(bp).toMatchObject({ art: 'gesundheitsplan', planArt: 'wiedereinstieg', abgestimmt: true });
    expect(planStufenPunkte(bp).map(s => s.wort)).toEqual(['geschafft', 'dran', 'kommt']);
    expect(JSON.stringify(p)).toMatch(/Zurück in Bewegung/); // Text an die Person selbst nennt den Titel …
    expect(JSON.stringify(daten(p)?.bild)).not.toMatch(/Zurück|Stufe A|ohne Pause/); // … das Bild nie.

    const r = await lage({ teil: 'routinen' }, 'http://test', 'person-a', PRIVAT);
    expect(JSON.stringify(r)).toMatch(/keine aktiven|Routinen dieser Woche/);

    const b = await lage({ teil: 'behandlungen' }, 'http://test', 'person-a', PRIVAT);
    expect(JSON.stringify(b)).toMatch(/Therapie \(ep-|Therapie \(/);
  });

  it('Sicht Business bekommt nichts; ohne Einwilligung nichts; ohne Person nichts; unbekannter Teil abgelehnt', async () => {
    for (const teil of ['woche', 'plaene', 'routinen', 'behandlungen']) {
      const r = JSON.stringify(await lage({ teil }, 'http://test', 'person-a', BUSINESS));
      expect(r, teil).not.toMatch(/bild|Zurück|Therapie|66/);
    }
    // 24.12. (Sicherheitsprüfung): ohne festen Bereich ebenfalls nichts — „nur Privat“ streng.
    for (const k of [undefined, {} as Kontext]) expect(JSON.stringify(await lage({ teil: 'woche' }, 'http://test', 'person-a', k))).not.toMatch(/bild|Zurück|Therapie|66/);
    expect(JSON.stringify(await lage({}, 'http://test', 'person-b', PRIVAT))).toContain(GESUNDHEIT_OHNE_EINWILLIGUNG.slice(0, 40));
    expect(JSON.stringify(await lage({}, 'http://test', undefined, PRIVAT))).toMatch(/angemeldete Person/);
    expect(JSON.stringify(await lage({ teil: 'alles' }, 'http://test', 'person-a', PRIVAT))).toMatch(/teil ist/);
  });

  it('Person X sieht nichts von Person Y: auch mit eigener Einwilligung nur die eigenen Pläne', async () => {
    const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
    await e.gesundheitErklaeren('person-b', 'ki', true, e.GESUNDHEIT_FASSUNG);
    const r = JSON.stringify(await lage({ teil: 'plaene' }, 'http://test', 'person-b', PRIVAT));
    expect(r).not.toMatch(/Zurück in Bewegung|gp-/);
    expect(r).toMatch(/noch keiner angelegt/);
    await e.gesundheitErklaeren('person-b', 'ki', false, e.GESUNDHEIT_FASSUNG);
  });
});

describe('Bilder: Prüfstelle, Wege, Erklärung', () => {
  it('Prüfstelle lässt keinen Text durch; Wege zeigen auf die Erholung bzw. die Routinen', () => {
    expect(antwortBildAus({ art: 'gesundheitsplan', plan: 'mit leerzeichen', planArt: 'reha', stufen: [] })).toBeNull();
    expect(antwortBildAus({ art: 'gesundheitsplan', plan: 'gp-1', planArt: 'reha', stufen: [{ id: 'gs-1', lage: 'erledigt', name: 'Geheim' }] })).toEqual({ art: 'gesundheitsplan', plan: 'gp-1', planArt: 'reha', stufen: [{ id: 'gs-1', lage: 'erledigt' }], checkinUeberfaellig: false, abgestimmt: false, weitere: 0 });
    expect(antwortBildAus({ art: 'raster', von: '2026-12-21', heute: '2026-12-24', routinen: [{ id: 'r-1', tage: ['erledigt'], streak: 1 }] })).toBeNull();
    const raster = antwortBildAus({ art: 'raster', von: '2026-12-21', heute: '2026-12-24', routinen: [{ id: 'r-1', tage: ['erledigt', 'erledigt', 'offen', 'erledigt', 'kommt', 'frei', 'frei'], streak: 2, label: 'Geheim' }] }) as RasterBild;
    expect(JSON.stringify(raster)).not.toContain('Geheim');
    expect(rasterZellen(raster).kopf.map(k => k.wt)).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    expect(rasterZellen(raster).kopf[3].heute).toBe(true);
    expect(bildTitel(raster)).toMatch(/Routinen dieser Woche/);
    expect(bildZiel(raster).href).toBe(WEG.routinen());
    const plan = antwortBildAus({ art: 'gesundheitsplan', plan: 'gp-1', planArt: 'ziel', stufen: [] })!;
    expect(gesundheitBildZiel(plan as GesundheitsplanBild).href).toBe(WEG.erholung());
    expect(bildSatz(plan)).toMatch(/abstimmen/);
    const leer = antwortBildAus({ art: 'gesundheit-woche', von: '2026-12-21', heute: '2026-12-24', tage: Array.from({ length: 7 }, (_, i) => ({ tag: `2026-12-2${i + 1}`, routinen: 0, faellig: 0, erholung: 0 })) })!;
    expect(bildSatz(leer)).toMatch(/noch keine Werte/);
  });

  it('nichts Persönliches in den neuen Dateien', () => {
    const roh = ['lib/manni/gesundheit-werkzeuge.ts', 'lib/manni/antwort-bild-gesundheit.ts', 'lib/gesundheit/plan-lage.ts', 'lib/manni/aktionen/privat.ts'].map(p => readFileSync(p, 'utf8')).join('\n');
    expect(roh).not.toMatch(/kevin|malin|psoria|bandscheibe|cannabis|knie|rücken|ruecken|schulter/i);
  });
});
