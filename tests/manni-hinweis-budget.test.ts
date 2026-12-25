// Wächter Hinweis-Budget + „Weniger davon“ (25.12., lib/meldungen/hinweis-budget.ts): höchstens N nicht-dringende Hinweise von Manni je Tag einzeln,
// der Rest gesammelt — nie verworfen, nie Telegram/Push; „Weniger davon“ je Art nur für die eigene Person.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  HINWEIS_BUDGET_VORGABE, hinweisEinordnen, hinweisEinstellungAendern, hinweisEinstellungenSaeubern, hinweiseFalten, hinweiseId, type HinweisEintrag,
} from '@/lib/meldungen/hinweis-budget';
import { hinweiseInSicht, einstellungenSaeubern, pruefeEingabe, type Meldung } from '@/lib/meldungen/regeln';


const HEUTE = '2026-12-25';
const tag = (iso: string) => iso.slice(0, 10);
const e = (n: number, x: Partial<HinweisEintrag> = {}): HinweisEintrag => ({ id: `m-${n}`, art: 'prozess', am: `${HEUTE}T0${n}:00:00Z`, hinweis: 'vertrieb', bezug: { art: 'prozess', id: `b${n}` }, ...x });

describe('Einordnen (rein)', () => {
  it('Vorgabe 3 einzeln, der vierte wird gesammelt', () => {
    expect(HINWEIS_BUDGET_VORGABE).toBe(3);
    const drei = [e(1), e(2), e(3)];
    expect(hinweisEinordnen(drei.slice(0, 2), e(3), HEUTE, tag)).toBeNull();
    expect(hinweisEinordnen(drei, e(4), HEUTE, tag)).toBe(HEUTE);
  });
  it('Dringendes und Nicht-Hinweise zählen nicht und kommen immer einzeln', () => {
    const drei = [e(1), e(2), e(3)];
    expect(hinweisEinordnen(drei, e(4, { dringend: true }), HEUTE, tag)).toBeNull();
    expect(hinweisEinordnen(drei, e(4, { hinweis: undefined }), HEUTE, tag)).toBeNull();
    expect(hinweisEinordnen([...drei.map(x => ({ ...x, dringend: true as const }))], e(4), HEUTE, tag)).toBeNull();
  });
  it('gestrige Hinweise zählen nicht; Ersatz desselben Bezugs verbraucht kein neues Budget', () => {
    const gestern = [1, 2, 3].map(n => e(n, { am: `2026-12-24T0${n}:00:00Z` }));
    expect(hinweisEinordnen(gestern, e(4), HEUTE, tag)).toBeNull();
    const drei = [e(1), e(2), e(3)];
    expect(hinweisEinordnen(drei, { ...e(9), bezug: { art: 'prozess', id: 'b2' } }, HEUTE, tag)).toBeNull();
  });
  it('„Weniger davon“ sammelt die Art sofort, andere Arten bleiben einzeln; Budget 0 sammelt alles', () => {
    const ein = hinweisEinstellungAendern(undefined, { weniger: { art: 'vertrieb', an: true } });
    expect(hinweisEinordnen([], e(1), HEUTE, tag, ein)).toBe(HEUTE);
    expect(hinweisEinordnen([], e(1, { hinweis: 'lead' }), HEUTE, tag, ein)).toBeNull();
    expect(hinweisEinordnen([], e(1), HEUTE, tag, { budget: 0 })).toBe(HEUTE);
    expect(hinweisEinstellungAendern(ein, { weniger: { art: 'vertrieb', an: false } })).toBeUndefined();
  });
  it('Einstellungen tolerant: Unbekanntes fällt weg, ohne Angaben bleibt der Bestand bit-gleich', () => {
    expect(hinweisEinstellungenSaeubern({ weniger: ['vertrieb', 'erfunden'], budget: 99 })).toEqual({ weniger: ['vertrieb'] });
    expect(hinweisEinstellungenSaeubern({})).toBeUndefined();
    expect(einstellungenSaeubern({ telegram: false })).toEqual({ telegram: false });
    expect(einstellungenSaeubern({ telegram: false, hinweise: { budget: 2 } })).toEqual({ telegram: false, hinweise: { budget: 2 } });
  });
  it('Eingabe der Meldestelle: unbekannte Hinweis-Art abgelehnt', () => {
    const basis = { an: 'p1', art: 'prozess' as const, titel: 't', link: '/os' };
    expect(pruefeEingabe({ ...basis, hinweis: 'vertrieb' }).ok).toBe(true);
    expect(pruefeEingabe({ ...basis, hinweis: 'quatsch' as never }).ok).toBe(false);
  });
});

describe('Falten in der Sicht — nichts geht verloren', () => {
  const m = (n: number, x: Partial<Meldung> = {}): Meldung => ({ id: `m-${n}`, art: 'prozess', titel: `T${n}`, link: '/os', am: `${HEUTE}T0${n}:00:00Z`, gelesen: false, ...x });
  it('gesammelte Hinweise eines Tages → EINE Meldung „+N weitere“, die einzelnen darin', () => {
    const liste = [m(1), m(2, { gesammelt: HEUTE, hinweis: 'vertrieb' }), m(3, { gesammelt: HEUTE, hinweis: 'lead' })];
    const s = hinweiseInSicht(liste);
    expect(s).toHaveLength(2);
    const f = s.find(x => x.id === hinweiseId(HEUTE))!;
    expect(f.art).toBe('hinweise');
    expect(f.titel).toMatch(/^\+2 weitere Hinweise/);
    expect(f.enthalten?.map(x => x.id)).toEqual(['m-3', 'm-2']);
    expect(f.gelesen).toBe(false);
  });
  it('gelesen erst, wenn alle darin gelesen sind; ohne Gesammeltes bleibt die Liste gleich', () => {
    const liste = [m(2, { gesammelt: HEUTE, gelesen: true }), m(3, { gesammelt: HEUTE, gelesen: true })];
    expect(hinweiseInSicht(liste)[0].gelesen).toBe(true);
    const ohne = [m(1)];
    expect(hinweiseInSicht(ohne)).toBe(ohne);
    expect(hinweiseFalten([m(1)], () => m(0)).gruppen.size).toBe(0);
  });
});

describe('Speicher: Budget im Schreibweg, gesammelt nie an Telegram/Push, nur eigene Einstellung', () => {
  const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-hinweise-'));
  beforeAll(() => { process.env.MAKE_OS_DATEN_DIR = ordner; });
  afterAll(() => { rmSync(ordner, { recursive: true, force: true }); });
  it('Quelle: Telegram und Push überspringen Gesammeltes; Route nimmt nur die eigene Person', () => {
    const sp = readFileSync('lib/meldungen/speicher.ts', 'utf8');
    expect(sp).toContain('!neu.ruheBis && !neu.gesammelt) await telegramHaken');
    expect(sp).toContain('if (!neu.gesammelt) void pushHaken');
    expect(sp).toContain('hinweisEinordnen(b.eintraege, neu,');
    const route = readFileSync('app/api/meldungen/route.ts', 'utf8');
    expect(route).toContain("body.aktion === 'hinweise'");
    expect(route).toContain('hinweiseEinstellen(person, aenderung');
  });
  it('Einstellungen je Person: A setzt „weniger“, B bleibt unberührt', async () => {
    const db = await import('@/lib/store/local-db');
    const regeln = await import('@/lib/meldungen/regeln');
    const { hinweisEinstellungAendern: aendern } = await import('@/lib/meldungen/hinweis-budget');
    // dieselbe Änderung wie `hinweiseEinstellen`, ohne die Sicht (die liest Aufgaben/Kalender) — geprüft ist der Bestand je Person
    await db.updateJson('meldungen--p1', cur => { const b = regeln.bestandSaeubern(cur); return { ...b, einstellungen: { ...b.einstellungen, hinweise: aendern(b.einstellungen.hinweise, { weniger: { art: 'runde', an: true } }) } }; });
    const a = regeln.bestandSaeubern(await db.loadJson('meldungen--p1'));
    const b = regeln.bestandSaeubern(await db.loadJson('meldungen--p2'));
    expect(a.einstellungen.hinweise?.weniger).toEqual(['runde']);
    expect(b.einstellungen.hinweise).toBeUndefined();
  });
  it('die Manni-Läufe von selbst tragen ihre Hinweis-Art; Wächter-Meldungen nicht (selbst bestellt)', () => {
    expect(readFileSync('lib/manni/runde-server.ts', 'utf8')).toContain("hinweis: 'runde'");
    expect(readFileSync('lib/manni/vertrieb-assist-server.ts', 'utf8').match(/hinweis: 'vertrieb'/g)?.length).toBe(4);
    expect(readFileSync('lib/manni/ausloeser-server.ts', 'utf8')).toContain("hinweis: 'lead'");
    expect(readFileSync('lib/manni/meeting-automatik-server.ts', 'utf8')).toContain("hinweis: 'meeting'");
    expect(readFileSync('lib/manni/waechter-server.ts', 'utf8')).not.toContain('hinweis:');
  });
  it('Glocke: Knopf „Weniger davon“ mit Erklärung', () => {
    const g = readFileSync('components/os/Glocke.tsx', 'utf8');
    expect(g).toContain('Weniger davon');
    expect(g).toContain('erklaerung="glocke.weniger"');
    expect(g).toContain("aktion: 'hinweise'");
  });
});
