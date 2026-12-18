// ─── Paket A6 (18.12.): Unternehmen, Agenten und Freigaben — Lesen, Fristen-Durchgang, Freigaben-Durchgang ──────────────────────────────────
// Hält fest:
//   · unternehmen_lage: nur Business, nur volle Mitglieder des Haushalts (nie „nur Business“, nie ein fremder Haushalt); Risiko- und Beschluss-Titel
//     (Text des Haushalts, kann Dritte nennen) gehen NIE ans Modell; „keine Rechtsberatung“ steht dabei,
//   · freigaben_lage: nur Kennung, Werkzeug, Wirkung, Alter — nie der Kartentitel; nur das Fach der Sicht; ohne Sicht nichts,
//   · Fristen-Durchgang: friert nur Kennungen ein; „erledigt“ schreibt den Vermerk über die EINE Schreibstelle des Schilds (Route, Stand) — einmal;
//     nach fremdem Text nur als Karte,
//   · Freigaben-Durchgang: schreibt nichts, legt keine Karte; „zeigen“ zeigt auf die VORHANDENE Karte; „erledigt“ erst nach dem Klick der Person.
// Eigener Datenordner, kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-a6-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-manni-a6', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { ablaeufeName, type Ablauf } from '@/lib/ablauf/typen';
import { ablaufArt } from '@/lib/ablauf/arten';
import { FRISTEN_DURCHGANG, fdPostenAus } from '@/lib/ablauf/arten/fristen-durchgang';
import { FREIGABEN_DURCHGANG, fgKartenAus } from '@/lib/ablauf/arten/freigaben-durchgang';
import { freigabenLageText, unternehmenLageText, A6, FREIGABEN_LAGE, UNTERNEHMEN_LAGE, KEINE_RECHTSBERATUNG } from '@/lib/manni/unternehmen-werkzeuge';
import { lageAus } from '@/lib/gesellschaften/schild/ampel';
import { tagePlus } from '@/lib/gesellschaften/schild/zeit';
import type { RegisterDatei } from '@/lib/gesellschaften/modell';
import type { SchildDatei } from '@/lib/gesellschaften/schild/typen';
import { localDay } from '@/lib/zeit';
import { stapelLeeren } from './stapel-hilfe';

const HEUTE = localDay();
const RISIKO_TITEL = 'MARKE-RISIKO-DRITTER';
const BESCHLUSS_TITEL = 'MARKE-BESCHLUSS-TITEL';
const KARTE_TITEL = 'MARKE-KARTE-MIT-NAMEN';
const REGISTER = (): RegisterDatei => ({ gesellschaften: [
  { id: 'ug', rechtsform: 'gmbh', status: 'eingetragen', gegruendetAm: '2023-01-10', stammkapitalCent: 2_500_000, firmierung: 'Beispiel GmbH',
    beschluesse: [{ id: 'bs-a6-beispiel-1', datum: tagePlus(HEUTE, -40), art: 'satzungsaenderung', titel: BESCHLUSS_TITEL, status: 'gefasst', aenderungen: [{ merkmal: 'sitz', text: 'Beispielstadt' }] }] },
] } as unknown as RegisterDatei);
const SCHILD = (): SchildDatei => ({ gesellschaften: [{
  id: 'ug', profil: { beschaeftigte: 25, groessenklasse: 'klein' },
  ereignisse: [{ id: 'ev-00000000-0000-4000-8000-0000000000e1', art: 'gf-wechsel', datum: tagePlus(HEUTE, -3) }],
  risiken: [{ id: 'rk-00000000-0000-4000-8000-0000000000a1', titel: RISIKO_TITEL, kategorie: 'recht', status: 'offen', bewertungen: [{ am: '2026-01-15', von: 'anna', eintritt: 3, wirkung: 3, art: 'brutto' }] }],
}] } as unknown as SchildDatei);

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
let W: typeof import('@/lib/manni/werkzeuge');
const echtesFetch = globalThis.fetch;
const text = (r: unknown) => JSON.stringify(r);

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  kern = await import('@/lib/ablauf/server');
  W = await import('@/lib/manni/werkzeuge');
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'partner', 'mitglied', { finanzRecht: 'business' }), konto('k3', 'fremd', 'mitglied', { haushalt: 'anderes-haus' })], einladungen: [] });
  await db.saveJson('gesellschaften--haus', REGISTER());
  await db.saveJson('unternehmen-schild--haus', SCHILD());
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
  await stapelLeeren();
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  await (await import('@/lib/agenten/spur-server')).spurWarten().catch(() => {});
  rmSync(ordner, { recursive: true, force: true });
});

describe('rein', () => {
  it('Katalog: beide Arten Business, ihre Aktionen und Schritt-Ziele', () => {
    expect(ablaufArt('fristen-durchgang')).toBe(FRISTEN_DURCHGANG);
    expect(ablaufArt('freigaben-durchgang')).toBe(FREIGABEN_DURCHGANG);
    expect(FRISTEN_DURCHGANG.bereich).toBe('business');
    expect(FREIGABEN_DURCHGANG.bereich).toBe('business');
    expect(FREIGABEN_DURCHGANG.aktionen).toEqual(['zeigen', 'erledigt', 'ueberspringen', 'abschliessen']);
  });
  it('unternehmen_lage: Pflichten mit Kennung, Risiken nur als Zahl, Beschluss nur mit Kennung — keine Titel des Haushalts', () => {
    const lage = lageAus(REGISTER(), SCHILD(), HEUTE);
    const offen = [{ gesellschaftId: 'ug' as const, gesellschaft: 'Beispiel GmbH', beschlussId: 'bs-a6-beispiel-1', titel: BESCHLUSS_TITEL, nummer: '2026/1', status: 'gefasst' as const, seit: HEUTE, tage: 40, text: BESCHLUSS_TITEL }];
    const t = unternehmenLageText(lage, offen);
    expect(t).toContain('PFLICHTEN & FRISTEN');
    expect(t).toContain('bs-a6-beispiel-1');
    expect(t).toContain(KEINE_RECHTSBERATUNG);
    expect(t).not.toContain(RISIKO_TITEL);
    expect(t).not.toContain(BESCHLUSS_TITEL);
    expect(fdPostenAus(lage.gesellschaften).length).toBeGreaterThan(0);
    for (const p of fdPostenAus(lage.gesellschaften)) expect(Object.keys(p).sort()).toEqual(['frist', 'g', 'periode', 'regel', 'status']);
    expect(unternehmenLageText(lage, [], { gesellschaft: 'g-gibt-es-nicht-1' })).toMatch(/führt das Schild nicht/);
  });
  it('freigaben_lage: Kennung, Werkzeug, Wirkung — nie ein Titel; über der Grenze gezählt', () => {
    const karten = Array.from({ length: A6.karten + 2 }, (_, i) => ({ id: `v-${i}`, werkzeug: 'crm_vorschlag', gruppe: 'crm', rechte: i % 2 ? 'aussen' : 'intern', zeit: '2026-12-01T10:00:00Z' }));
    const t = freigabenLageText(karten, [{ status: 'laeuft' }, { status: 'wartet', wartetAuf: 'ja' }], 'business', new Date('2026-12-18T10:00:00Z'));
    expect(t).toContain('v-0');
    expect(t).toContain('geht nach außen');
    expect(t).toContain('… und 2 weitere');
    expect(t).toMatch(/NUR die Person per Klick/);
    expect(fgKartenAus([{ id: 'a', werkzeug: 'ablauf_weiter', zeit: '1' }, { id: 'b', werkzeug: 'x', zeit: '2' }])).toEqual([{ id: 'b', werkzeug: 'x' }]);
  });
});

describe('Werkzeuge', () => {
  it('Werkzeug-Wahl: Unternehmens-Frage → unternehmen_lage, Freigaben-Frage → freigaben_lage; Durchgänge über das Ablauf-Wort', async () => {
    const WW = await import('@/lib/manni/werkzeug-wahl');
    const alle = new Set([...WW.MANNI_DIREKT]);
    expect(WW.manniWerkzeugWahl({ text: 'Welche Fristen hat die Gesellschaft?', verfuegbar: alle }).namen).toContain('unternehmen_lage');
    expect(WW.manniWerkzeugWahl({ text: 'Was wartet auf meine Freigabe?', verfuegbar: alle }).namen).toContain('freigaben_lage');
    expect(WW.manniWerkzeugWahl({ text: 'Lass uns den Fristen-Durchgang machen', verfuegbar: alle }).namen).toContain('ablauf_starten');
  });
  it('unternehmen_lage: Business-Inhaberin bekommt die Lage ohne Titel; Privat, „nur Business“ und fremder Haushalt nicht', async () => {
    const ok = await W.WERKZEUGE[UNTERNEHMEN_LAGE].lauf({}, '', 'anna', { sicht: 'business' });
    expect(text(ok)).toContain('Ampel');
    expect(text(ok)).not.toContain(RISIKO_TITEL);
    expect(text(ok)).not.toContain(BESCHLUSS_TITEL);
    for (const [p, sicht] of [['anna', 'privat'], ['partner', 'business'], ['fremd', 'business']] as const) {
      const r = await W.WERKZEUGE[UNTERNEHMEN_LAGE].lauf({}, '', p, { sicht });
      expect(text(r), `${p} ${sicht}`).not.toContain('PFLICHTEN');
    }
  });
  it('freigaben_lage: nur das Fach der Sicht, nie der Titel; ohne Sicht nichts', async () => {
    const { lege } = await import('@/lib/manni/stapel');
    await lege({ werkzeug: 'crm_vorschlag', gruppe: 'crm', titel: KARTE_TITEL, nachher: 'x', eingabe: {}, person: 'anna', quelle: 'gespraech', rechte: 'aussen' }, { gespraech: 'business' });
    await lege({ werkzeug: 'journal_eintrag', gruppe: 'gesundheit', titel: 'MARKE-PRIVAT-KARTE', nachher: 'x', eingabe: {}, person: 'anna', quelle: 'gespraech', rechte: 'intern' }, { gespraech: 'privat' });
    const b = text(await W.WERKZEUGE[FREIGABEN_LAGE].lauf({}, '', 'anna', { sicht: 'business' }));
    expect(b).toContain('crm_vorschlag');
    expect(b).not.toContain('journal_eintrag');
    expect(b).not.toContain(KARTE_TITEL);
    const p = text(await W.WERKZEUGE[FREIGABEN_LAGE].lauf({}, '', 'anna', { sicht: 'privat' }));
    expect(p).toContain('journal_eintrag');
    expect(p).not.toContain('crm_vorschlag');
    expect(text(await W.WERKZEUGE[FREIGABEN_LAGE].lauf({}, '', 'anna', {}))).not.toContain('FREIGABEN ·');
  });
});

describe('Fristen-Durchgang', () => {
  it('starten friert nur Kennungen ein; erledigt schreibt den Vermerk über die Route — einmal', async () => {
    const s = await kern.ablaufStarten('anna', 'business', 'fristen-durchgang');
    expect(s.ok, text(s)).toBe(true);
    if (!s.ok) return;
    const roh = (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))!.ablaeufe.find(a => a.id === s.ablauf.id)!;
    expect(text(roh.daten)).not.toMatch(/Beispiel GmbH|MARKE-/);
    expect(roh.schritte[0].ziel).toEqual({ seite: 'pflichten', kennung: 'ug' });
    const erstes = (roh.daten as { posten: { regel: string; periode: string }[] }).posten[0];
    const z = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'erledigt' }, { sitzung: true });
    expect(z.ok, text(z)).toBe(true);
    const schild = (await db.loadJson<SchildDatei>('unternehmen-schild--haus'))!;
    const vermerke = (schild.gesellschaften.find(g => g.id === 'ug') as unknown as { vermerke?: { regelId: string; periode: string; status: string }[] }).vermerke ?? [];
    expect(vermerke.filter(v => v.regelId === erstes.regel && v.periode === erstes.periode && v.status === 'erledigt')).toHaveLength(1);
    const ende = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'abschliessen' }, { sitzung: true });
    expect(ende.ok, text(ende)).toBe(true);
  });
  it('nach fremdem Text nur als Karte; „nur Business“ und Privat starten nicht', async () => {
    const s = await kern.ablaufStarten('anna', 'business', 'fristen-durchgang');
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    const vorher = text(await db.loadJson('unternehmen-schild--haus'));
    const z = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'erledigt' }, { fremdGelesen: true });
    expect(z.ok && z.vorschlagId, text(z)).toBeTruthy();
    expect(text(await db.loadJson('unternehmen-schild--haus'))).toBe(vorher);
    await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'abbrechen' }, { sitzung: true });
    expect((await kern.ablaufStarten('partner', 'business', 'fristen-durchgang')).ok).toBe(false);
    expect((await kern.ablaufStarten('anna', 'privat', 'fristen-durchgang')).ok).toBe(false);
  });
});

describe('Freigaben-Durchgang', () => {
  it('zeigen zeigt auf die vorhandene Karte, legt keine neue; erledigt erst nach dem Klick', async () => {
    const { vorschlaegeFuer } = await import('@/lib/manni/stapel');
    const offenVorher = (await vorschlaegeFuer('anna', 'offen', 'business')).length;
    const s = await kern.ablaufStarten('anna', 'business', 'freigaben-durchgang');
    expect(s.ok, text(s)).toBe(true);
    if (!s.ok) return;
    const roh = (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))!.ablaeufe.find(a => a.id === s.ablauf.id)!;
    expect(text(roh)).not.toContain(KARTE_TITEL);
    const karte = (roh.daten as { karten: { id: string }[] }).karten[0].id;
    const z = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'zeigen' }, { sitzung: true });
    expect(z.ok && z.ablauf.schritte[0].vorschlagId, text(z)).toBe(karte);
    expect((await vorschlaegeFuer('anna', 'offen', 'business')).length).toBe(offenVorher);
    const nochNicht = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'erledigt' }, { sitzung: true });
    expect(nochNicht.ok).toBe(false);
    // Die Person lehnt per Klick ab (Stapel) — erst dann ist der Schritt erledigt.
    const { entscheide } = await import('@/lib/manni/stapel');
    await entscheide(karte, 'abgelehnt', { von: 'anna', grund: 'Test' });
    const jetzt = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'erledigt' }, { sitzung: true });
    expect(jetzt.ok, text(jetzt)).toBe(true);
    const ende = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'abschliessen' }, { sitzung: true });
    expect(ende.ok, text(ende)).toBe(true);
  });
});
