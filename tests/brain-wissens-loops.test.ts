// Wissens-Loops des Brains (22.12., lib/brain/wissens-loops.ts + -server.ts, Route /api/brain/loops).
// Regeln rein; Läufer mit erfundenem Mini-Vault (MAKE_VAULT_DIR Temp) und gefälschtem Modell — nie der echte Vault, nie ein echter Aufruf.
import { describe, it, expect, afterAll, vi, beforeEach } from 'vitest';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';

const zustand = vi.hoisted(() => ({
  hintergrund: true, websuche: true,
  antwort: '' as string, webUsed: true, aufrufe: [] as { system: string; user: string; ki?: unknown; model?: string; web: boolean }[],
}));
vi.mock('@/lib/datenschutz/ki-einstellungen', async orig => {
  const echt = await orig<typeof import('@/lib/datenschutz/ki-einstellungen')>();
  return { ...echt, kiSchalterFuer: async () => ({ hintergrund: zustand.hintergrund, websuche: zustand.websuche, bereiche: {} }) };
});
vi.mock('@/lib/anthropic', async orig => {
  const echt = await orig<typeof import('@/lib/anthropic')>();
  const antworte = (web: boolean) => async (o: { system: string; user: string; ki?: unknown; model?: string }) => {
    zustand.aufrufe.push({ system: o.system, user: o.user, ki: o.ki, model: o.model, web });
    return { ok: true, text: zustand.antwort, status: 200, webUsed: web && zustand.webUsed };
  };
  return { ...echt, hasAnthropicKey: () => true, guthabenLeer: () => false, askText: antworte(false), askWithSearch: antworte(true) };
});

const wurzel = await fs.mkdtemp(path.join(os.tmpdir(), 'make-os-loops-'));
const vault = path.join(wurzel, 'Make.Claude');
await fs.mkdir(path.join(wurzel, '.obsidian'), { recursive: true });
await fs.mkdir(path.join(vault, '60. Wissen', 'Köpfe'), { recursive: true });
await fs.writeFile(path.join(vault, '60. Wissen', 'Köpfe', 'Erfundene Pionierin.md'), '---\ntype: wissen\nscope: intern\nstand: 2026-12-01\n---\n# Erfundene Pionierin\n\n**Wer:** Beispiel.\n**Leitsätze:**\n1. Erst zuhören.\n**Fundstelle:** https://example.org/a\n');
await fs.writeFile(path.join(vault, 'Notiz A.md'), '---\ntype: wissen\nscope: intern\n---\n# Notiz A\n\nSiehe [[Gibt es nicht]] und [[Notiz B]].\n');
await fs.writeFile(path.join(vault, 'Notiz B.md'), '# Notiz B\n\nohne Kopf\n');
await fs.writeFile(path.join(vault, 'Geheim.md'), '---\nscope: privat\nowner: kevin\n---\n# Geheim\n\n[[Privat Ziel fehlt]]\n');
const daten = await fs.mkdtemp(path.join(os.tmpdir(), 'make-os-loops-daten-'));
process.env.MAKE_VAULT_DIR = vault; process.env.MAKE_OS_DOKU_WURZEL = 'aus'; process.env.MAKE_OS_DATEN_DIR = daten;

const L = await import('../lib/brain/wissens-loops');
const S = await import('../lib/brain/wissens-loops-server');
const I = await import('../lib/brain/inbox');
const db = await import('@/lib/store/local-db');
await (await import('./fixtures/konten')).haushaltKonten(db);
const HH = 'test-haus';
afterAll(async () => { await fs.rm(wurzel, { recursive: true, force: true }); await fs.rm(daten, { recursive: true, force: true }); });
beforeEach(() => { zustand.hintergrund = true; zustand.websuche = true; zustand.webUsed = true; zustand.aufrufe.length = 0; });

const lage = (x: Partial<import('../lib/brain/wissens-loops').LaufLage> = {}): import('../lib/brain/wissens-loops').LaufLage =>
  ({ heute: '2026-12-22', jetzt: new Date('2026-12-22T10:00:00Z'), hintergrundKi: true, websuche: true, art: 'voll', modellDa: true, ...x });
const mitAn = (ids: string[], b = L.leererBestand()) => ({ ...b, einstellung: { ...b.einstellung, loops: { ...b.einstellung.loops, ...Object.fromEntries(ids.map(i => [i, { an: true }])) } } });

describe('Katalog und Regeln (rein)', () => {
  it('mindestens 22 Loops, feste eindeutige Kennungen, Pflichtfelder, Pflicht-Themen dabei', () => {
    expect(L.WISSENS_LOOPS.length).toBeGreaterThanOrEqual(22);
    expect(new Set(L.LOOP_IDS).size).toBe(L.LOOP_IDS.length);
    for (const l of L.WISSENS_LOOPS) {
      expect(l.id).toMatch(/^[a-z0-9-]{1,40}$/);
      expect(l.auftrag.length).toBeGreaterThan(40);
      expect(l.zielOrdner).toMatch(/^60\. Wissen\//);
      expect(l.kategorien).toContain('brain');
      expect(l.kategorien.includes('web')).toBe(l.mitWeb);
    }
    for (const id of ['ki-entwicklung', 'robotik', 'boerse-maerkte', 'gesundheitsforschung', 'sport-leistung', 'recht-regulierung', 'foerderprogramme', 'koepfe', 'vault-pflege', 'leitsaetze-synthese'])
      expect(L.loopVon(id), id).not.toBeNull();
    expect(L.loopVon('gesundheitsforschung')!.bereich).toBe('privat');
    expect(L.loopVon('vault-pflege')!.mitWeb).toBe(false);
  });
  it('Aufträge ohne Persönliches; Börse nie Empfehlung, Gesundheit nie Heilsversprechen, Recht nie Beratung', () => {
    const alle = L.WISSENS_LOOPS.map(l => l.auftrag).join('\n');
    expect(alle).not.toMatch(/kevin|malin|dieckmann|kemaris|make innovation|berlin|hyrox|psoriasis/i);
    expect(L.loopVon('boerse-maerkte')!.auftrag).toMatch(/NIE eine Anlageempfehlung/);
    expect(L.loopVon('gesundheitsforschung')!.auftrag).toMatch(/Keine Heilsversprechen/);
    expect(L.loopVon('recht-regulierung')!.auftrag).toMatch(/Keine Rechtsberatung/);
    expect(L.systemText(L.loopVon('ki-entwicklung')!, '2026-12-22', 'REGEL')).not.toMatch(/kevin|malin/i);
  });
  it('Vorgabe: alles aus außer Vault-Pflege', () => {
    const e = L.vorgabeEinstellung();
    expect(Object.entries(e.loops).filter(([, s]) => s.an).map(([id]) => id)).toEqual(['vault-pflege']);
  });
  it('Zeiträume: Tag, Montag der Woche, Monatserster', () => {
    expect(L.zeitraumVon('taeglich', '2026-12-22')).toBe('2026-12-22');
    expect(L.zeitraumVon('woechentlich', '2026-12-22')).toBe('2026-12-21');
    expect(L.zeitraumVon('woechentlich', '2026-12-27')).toBe('2026-12-21');
    expect(L.zeitraumVon('monatlich', '2026-12-22')).toBe('2026-12-01');
    expect(L.zeitraumName('woechentlich', '2026-12-21')).toBe('KW 52/2026');
  });
  it('Sperren: Hintergrund-KI aus sperrt Modell-Loops, nicht die Vault-Pflege; Web-Suche aus sperrt Web-Loops; Budget; Zeitraum', () => {
    const b = mitAn(['ki-entwicklung', 'leitsaetze-synthese']);
    const ki = L.loopVon('ki-entwicklung')!;
    expect(L.sperreFuer(ki, b, lage())).toBeNull();
    expect(L.sperreFuer(ki, b, lage({ hintergrundKi: false }))).toMatch(/Hintergrund-KI/);
    expect(L.sperreFuer(L.loopVon('vault-pflege')!, b, lage({ hintergrundKi: false, modellDa: false }))).toBeNull();
    expect(L.sperreFuer(ki, b, lage({ websuche: false }))).toMatch(/Web-Suche/);
    expect(L.sperreFuer(L.loopVon('leitsaetze-synthese')!, b, lage({ websuche: false }))).toBeNull();
    expect(L.sperreFuer(ki, { ...b, heute: { tag: '2026-12-22', laeufe: 6, zeichen: 0 } }, lage())).toMatch(/Tagesbudget \(Läufe\)/);
    expect(L.sperreFuer(ki, { ...b, heute: { tag: '2026-12-22', laeufe: 0, zeichen: 60_000 } }, lage())).toMatch(/Tagesbudget \(Zeichen\)/);
    expect(L.sperreFuer(ki, { ...b, heute: { tag: '2026-12-21', laeufe: 99, zeichen: 0 } }, lage())).toBeNull(); // gestern zählt nicht
    expect(L.sperreFuer(ki, { ...b, laeufe: { 'ki-entwicklung': { zeitraum: '2026-12-22' } } }, lage())).toMatch(/schon gelaufen/);
    expect(L.sperreFuer(L.loopVon('robotik')!, b, lage())).toBe('ausgeschaltet');
    expect(L.sperreFuer(L.loopVon('robotik')!, b, lage(), true)).toBeNull(); // „Jetzt laufen“
    expect(L.sperreFuer(L.loopVon('robotik')!, b, lage({ websuche: false }), true)).toMatch(/Web-Suche/); // auch von Hand nie ohne Web-Suche
    expect(L.sperreFuer(L.loopVon('standort')!, mitAn(['standort']), lage())).toMatch(/Standort fehlt/);
  });
  it('Pause nach Fehler wie der Takt (5 · 3^(n−1) Min.), nach drei Fehlern ruht er bis morgen', () => {
    const ki = L.loopVon('ki-entwicklung')!;
    const b = (anzahl: number, vor: number) => ({ ...mitAn(['ki-entwicklung']), laeufe: { 'ki-entwicklung': { fehler: { tag: '2026-12-22', anzahl, zuletzt: new Date(Date.parse('2026-12-22T10:00:00Z') - vor * 60_000).toISOString() } } } });
    expect(L.sperreFuer(ki, b(1, 3), lage())).toMatch(/Pause/);
    expect(L.sperreFuer(ki, b(1, 6), lage())).toBeNull();
    expect(L.sperreFuer(ki, b(2, 10), lage())).toMatch(/15 Min/);
    expect(L.sperreFuer(ki, b(3, 999), lage())).toMatch(/zu oft/);
  });
  it('höchstens ein Loop je Slot: täglich zuerst, Abstand zum letzten Takt', () => {
    const b = mitAn(['robotik', 'ki-entwicklung', 'raumfahrt']);
    expect(L.naechsterLoop(b, lage())!.id).toBe('ki-entwicklung');
    expect(L.naechsterLoop({ ...b, letzterTakt: '2026-12-22T09:55:00Z' }, lage())).toBeNull();
    expect(L.naechsterLoop({ ...b, letzterTakt: '2026-12-22T09:30:00Z' }, lage())!.id).toBe('ki-entwicklung');
  });
  it('Sicht: Business nie Privat-Loops, Privat nie Business-Loops', () => {
    const biz = L.WISSENS_LOOPS.filter(l => L.loopInSicht(l, 'business'));
    const priv = L.WISSENS_LOOPS.filter(l => L.loopInSicht(l, 'privat'));
    expect(biz.some(l => l.bereich === 'privat')).toBe(false);
    expect(priv.some(l => l.bereich === 'business')).toBe(false);
    expect(L.loopInArt(L.loopVon('gesundheitsforschung')!, 'business')).toBe(false);
  });
  it('Einstellung: Fassung → 409, unbekannte Loops → 400, Budget über der Grenze → 413, nie geklemmt', () => {
    const b = L.leererBestand();
    expect(L.einstellungAnwenden(b, { fassung: 3, loops: {} }, 'kevin', 'x')).toMatchObject({ ok: false, status: 409 });
    expect(L.einstellungAnwenden(b, { fassung: 0, loops: { gibtsnicht: { an: true } } }, 'kevin', 'x')).toMatchObject({ ok: false, status: 400 });
    expect(L.einstellungAnwenden(b, { fassung: 0, budget: { laeufeJeTag: 999, zeichenJeTag: 1 } }, 'kevin', 'x')).toMatchObject({ ok: false, status: 413 });
    const ok = L.einstellungAnwenden(b, { fassung: 0, loops: { robotik: { an: true, takt: 'monatlich' } } }, 'kevin', 'x');
    expect(ok.ok && ok.bestand.einstellung.loops.robotik).toEqual({ an: true, takt: 'monatlich' });
    expect(ok.ok && ok.bestand.fassung).toBe(1);
  });
  it('Antwort des Modells: Web-Loops nur mit Fundstelle, zu lang wird verworfen (nicht gekürzt), Doppelte raus', () => {
    const ki = L.loopVon('ki-entwicklung')!;
    const r = L.notizenAusAntwort(ki, { notizen: [{ titel: 'Ohne Beleg', text: 'x' }, { titel: 'Mit', text: 'Neu. https://example.org/x.', quellen: [] }] }, []);
    expect(r.notizen).toHaveLength(1); expect(r.notizen[0].quellen).toEqual(['https://example.org/x']); expect(r.verworfen).toBe(1);
    expect(L.notizenAusAntwort(ki, { notizen: [{ titel: 'Lang', text: 'a'.repeat(8000), quellen: ['https://example.org'] }] }, []).notizen).toHaveLength(0);
    const k = L.loopVon('koepfe')!;
    expect(L.notizenAusAntwort(k, { notizen: [{ titel: 'Erfundene Pionierin', text: 't', quellen: ['https://example.org'] }] }, ['Erfundene Pionierin']).notizen).toHaveLength(0);
    expect(L.quellenSaeubern(['javascript:alert(1)', 'ftp://x', 'https://a.example/b'])).toEqual(['https://a.example/b']);
  });
  it('Brain-Chat erkennt Fragen nach neuen Funden', () => {
    expect(L.istLoopFrage('Was ist neu im Brain?')).toBe(true);
    expect(L.istLoopFrage('Was haben die Loops gefunden?')).toBe(true);
    expect(L.istLoopFrage('Wer ist im Team?')).toBe(false);
  });
});

describe('Läufer (Server, Temp-Vault, gefälschtes Modell)', () => {
  it('Vault-Pflege ohne Modell: Befunde als Vorschlag in _inbox — privat bleibt draußen, kein Modellaufruf, idempotent je Woche', async () => {
    zustand.hintergrund = false;
    const r = await S.loopImTakt(new Date());
    expect(r).toMatchObject({ ok: true, loop: 'vault-pflege', status: 'ok' });
    expect(zustand.aufrufe).toHaveLength(0);
    const offen = await I.vorschlaegeLesen({ person: 'kevin' });
    const v = offen.find(x => x.quelle.startsWith('wissens-loop:vault-pflege'))!;
    expect(v.text).toContain('Gibt es nicht');
    expect(v.text).toContain('Notiz B');
    expect(v.text).not.toMatch(/Geheim|Privat Ziel/);
    // Gleicher Zeitraum: kein zweiter Lauf im Takt; „Jetzt laufen“ legt nichts doppelt an (einmalig).
    expect((await S.loopImTakt(new Date())).status).toBe('uebersprungen');
    const nochmal = await S.loopJetzt(HH, 'vault-pflege');
    expect(nochmal.ok).toBe(true);
    expect((await I.vorschlaegeLesen({ person: 'kevin' })).filter(x => x.quelle.startsWith('wissens-loop:vault-pflege'))).toHaveLength(1);
  });
  it('Hintergrund-KI aus: Modell-Loop gesperrt, nichts ans Modell', async () => {
    zustand.hintergrund = false;
    await db.saveJson(S.bestandName(HH), { ...mitAn(['ki-entwicklung'], await S.loopsLesen(HH)), letzterTakt: undefined });
    const r = await S.loopImTakt(new Date(), 'ki-entwicklung');
    expect(r.status).toBe('gesperrt');
    expect(zustand.aufrufe).toHaveLength(0);
  });
  it('Recherche-Loop: Web-Suche, günstiges Modell, Kategorien web+brain, Ergebnis nur als Vorschlag mit Fundstellen, nie in Notizen; Budget zählt', async () => {
    const vorher = (await fs.readdir(vault)).sort();
    zustand.antwort = JSON.stringify({ notizen: [{ titel: 'Neues Modell', text: '## Neu\nEin erfundenes Modell erschien.', quellen: ['https://example.org/news'] }] });
    const r = await S.loopJetzt(HH, 'ki-entwicklung');
    expect(r).toMatchObject({ ok: true, status: 'ok' });
    expect(zustand.aufrufe).toHaveLength(1);
    expect(zustand.aufrufe[0].web).toBe(true);
    expect(zustand.aufrufe[0].ki).toMatchObject({ person: null, kategorien: ['web', 'brain'] });
    expect(zustand.aufrufe[0].model).toMatch(/haiku/i);
    expect(zustand.aufrufe[0].system + zustand.aufrufe[0].user).not.toMatch(/kevin|malin/i);
    const v = (await I.vorschlaegeLesen({ person: 'kevin' })).find(x => x.quelle.startsWith('wissens-loop:ki-entwicklung'))!;
    expect(v.text).toContain('## Fundstellen');
    expect(v.text).toContain('https://example.org/news');
    expect(v.zielOrdner).toBe('60. Wissen/Radar/KI');
    // Nichts außerhalb von _inbox geschrieben.
    expect((await fs.readdir(vault)).sort()).toEqual(vorher);
    const b = await S.loopsLesen(HH);
    expect(b.heute?.laeufe).toBe(1);
    expect(b.heute!.zeichen).toBeGreaterThan(0);
    expect(b.laeufe['ki-entwicklung'].vorschlaege).toEqual([v.id]);
  });
  it('ohne Web-Beleg nichts abgelegt; Web-Suche nicht genutzt → Fehler mit Pause', async () => {
    zustand.antwort = JSON.stringify({ notizen: [{ titel: 'Behauptung', text: 'ohne Quelle' }] });
    const r = await S.loopJetzt(HH, 'robotik');
    expect(r.status).toBe('leer');
    zustand.webUsed = false;
    const f = await S.loopJetzt(HH, 'raumfahrt');
    expect(f.status).toBe('fehler');
    expect((await S.loopsLesen(HH)).laeufe.raumfahrt.fehler?.anzahl).toBe(1);
  });
  it('Köpfe: vorhandene Köpfe und Beispiel gehen gekapselt mit, doppelte Köpfe fallen weg', async () => {
    zustand.antwort = JSON.stringify({ notizen: [
      { titel: 'Erfundene Pionierin', text: 'doppelt', quellen: ['https://example.org/1'] },
      { titel: 'Erfundener Forscher', text: '**Wer:** Beispiel.', quellen: ['https://example.org/2'] },
    ] });
    const r = await S.loopJetzt(HH, 'koepfe');
    expect(r).toMatchObject({ ok: true, status: 'ok' });
    expect(zustand.aufrufe[0].user).toContain('<fremde_daten');
    expect(zustand.aufrufe[0].user).toContain('Erfundene Pionierin');
    const titel = (await I.vorschlaegeLesen({ person: 'kevin' })).map(x => x.titel);
    expect(titel).toContain('Erfundener Forscher');
    expect(titel).not.toContain('Erfundene Pionierin');
  });
  it('Brain-Chat-Material: Funde mit Loop, Status und Fundstelle', async () => {
    const t = await S.loopFundeFuerChat();
    expect(t).toContain('KI-Entwicklung');
    expect(t).toContain('OFFEN');
    expect(t).toContain('https://example.org/news');
  });
  it('Leitsätze verdichten die Funde ohne Web-Suche', async () => {
    zustand.antwort = JSON.stringify({ notizen: [{ titel: 'Prüffragen', text: '1. Frage? [Neues Modell]', quellen: [] }] });
    const r = await S.loopJetzt(HH, 'leitsaetze-synthese');
    expect(r).toMatchObject({ ok: true, status: 'ok' });
    expect(zustand.aufrufe[0].web).toBe(false);
    expect(zustand.aufrufe[0].user).toContain('Neues Modell');
    expect(zustand.aufrufe[0].user).not.toContain('Kaputte Links'); // nur Recherche-Funde, nie die Vault-Pflege
  });
});

describe('Route /api/brain/loops', () => {
  const kopf = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
  it('GET filtert nach Sicht; POST nur Inhaber, Fassung/409', async () => {
    const R = await import('../app/api/brain/loops/route');
    const biz = await (await R.GET(new Request('http://x/api/brain/loops?space=business', { headers: kopf('malin') }))).json();
    expect(biz.ok).toBe(true);
    expect(biz.loops.some((l: { bereich: string }) => l.bereich === 'privat')).toBe(false);
    const priv = await (await R.GET(new Request('http://x/api/brain/loops?space=privat', { headers: kopf('malin') }))).json();
    expect(priv.loops.some((l: { bereich: string }) => l.bereich === 'business')).toBe(false);
    expect(priv.loops.some((l: { id: string }) => l.id === 'gesundheitsforschung')).toBe(true);
    const mitglied = await R.POST(new Request('http://x/api/brain/loops', { method: 'POST', headers: kopf('malin'), body: JSON.stringify({ fassung: biz.fassung, loops: { robotik: { an: true } } }) }));
    expect(mitglied.status).toBe(403);
    const alt = await R.POST(new Request('http://x/api/brain/loops', { method: 'POST', headers: kopf('kevin'), body: JSON.stringify({ fassung: biz.fassung + 5, loops: { robotik: { an: true } } }) }));
    expect(alt.status).toBe(409);
    const ok = await R.POST(new Request('http://x/api/brain/loops', { method: 'POST', headers: kopf('kevin'), body: JSON.stringify({ fassung: biz.fassung, loops: { robotik: { an: true } } }) }));
    expect(ok.status).toBe(200);
    expect((await S.loopsLesen(HH)).einstellung.loops.robotik.an).toBe(true);
  });
});
