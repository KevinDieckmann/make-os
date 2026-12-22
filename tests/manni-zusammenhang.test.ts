// ─── Vision Control › Zusammenhänge — Wächter (22.12., MANNI_5X_PLAN.md › A2) ────────────────────────────────────────────────────────────
// „Zeig mir alles zu …“ / „Mach den Deal … mit Angebot und letzter Mail auf“ → 2–4 zusammengehörende Ansichten, Hauptobjekt links.
//   · rein: Bezüge auswählen (Reihenfolge, Wunsch zuerst, höchstens vier, Rest gezählt), Satz zerlegen, Antwort-Satz ohne Titel,
//     Raster-Lage der Gruppe, Plan der Bühne (Gruppe bleibt ganz, auch im klaren Bildschirm), Wischen am Handy;
//   · Server: nur über die Prüfer der Bühne — Art.-18-Kontakt und alles, was an ihm hängt, nie; Privat nie; anderer Haushalt nie; Team-Konto nie
//     („Sicht X bekommt nichts aus Y“); ans Modell nur Art-Namen.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ZUSAMMENHANG_MAX, bezuegeVon, zusammenhangSatz, zusammenhangWaehlen, zusammenhangWunsch, type ZNetz } from '@/lib/manni/zusammenhang';
import { ansichtenPlan, gruppenLage } from '@/components/os/manni/buehne-staffel';
import { istGruppe } from '@/components/os/manni/fenster';
import { blattGewischt } from '@/components/os/manni/handy';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_BUEHNE, MANNI_KERN } from '@/lib/manni/werkzeug-wahl';
import { gespraechHandle } from '@/lib/manni/inbox-werkzeuge';

// ── rein ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const NETZ: ZNetz = {
  kontakte: [{ id: 'k-1', firmaId: 'f-1' }, { id: 'k-3' }],
  firmen: [{ id: 'f-1' }],
  deals: [
    { id: 'd-alt', kontaktIds: ['k-1'], firmaId: 'f-1', stufe: 'gewonnen', geaendert: '2026-09-30' },
    { id: 'd-1', kontaktIds: ['k-1'], firmaId: 'f-1', stufe: 'angebot', geaendert: '2026-09-01' },
    { id: 'd-3', kontaktIds: ['k-3'], stufe: 'kontakt', geaendert: '2026-09-20' },
  ],
  angebote: [
    { id: 'ang-alt', dealId: 'd-1', kontaktId: 'k-1', status: 'ersetzt', geaendert: '2026-09-25' },
    { id: 'ang-1', dealId: 'd-1', kontaktId: 'k-1', status: 'gestellt', geaendert: '2026-09-10' },
  ],
  mandate: [{ id: 'mand-1', kontaktIds: ['k-1'], firmaId: 'f-1', chanceId: 'd-alt', status: 'aktiv', geaendert: '2026-09-30' }],
  faelle: ['mand-1'],
  gespraeche: [{ kennung: 'ig-alt', kontaktId: 'k-1', am: '2026-09-01' }, { kennung: 'ig-neu', kontaktId: 'k-1', dealId: 'd-1', am: '2026-10-01' }],
  termine: [{ kennung: 'u-vorbei', tag: '2026-09-01', kontaktIds: ['k-1'] }, { kennung: 'u-bald', tag: '2026-10-07', kontaktIds: ['k-1'], dealId: 'd-1' }],
};
const HEUTE = '2026-10-05';

describe('Zusammenhang — Auswahl (rein)', () => {
  it('Deal: Hauptobjekt zuerst, dann Kontakt, Angebot (nicht das ersetzte), letztes Gespräch — höchstens vier, Rest gezählt', () => {
    const w = zusammenhangWaehlen(NETZ, { art: 'deal', kennung: 'd-1' }, { heute: HEUTE })!;
    expect(w.ziele[0]).toEqual({ art: 'deal', kennung: 'd-1' });
    expect(w.ziele.length).toBe(ZUSAMMENHANG_MAX);
    expect(w.ziele.map(z => z.kennung)).toContain('ang-1');
    expect(w.ziele.map(z => z.kennung)).not.toContain('ang-alt');
    expect(w.mehr).toBeGreaterThan(0);
  });
  it('Wunsch zuerst: „mit Angebot und letzter Mail“ → Angebot, dann das JÜNGSTE Gespräch', () => {
    const w = zusammenhangWaehlen(NETZ, { art: 'deal', kennung: 'd-1' }, { heute: HEUTE, wunsch: ['angebot', 'gespraech'] })!;
    expect(w.ziele.slice(0, 3)).toEqual([{ art: 'deal', kennung: 'd-1' }, { art: 'angebot', kennung: 'ang-1' }, { art: 'gespraech', kennung: 'ig-neu' }]);
  });
  it('Kontakt: offene Deals vor gewonnenen, der nächste Termin vor vergangenen; fremde Kontakte nie', () => {
    const b = bezuegeVon(NETZ, { art: 'kontakt', kennung: 'k-1' }, HEUTE)!;
    expect(b.deal).toEqual(['d-1', 'd-alt']);
    expect(b.termin).toEqual(['u-bald', 'u-vorbei']);
    expect(b.deal).not.toContain('d-3');
    expect(b.kontakt).toEqual([]);
  });
  it('unsichtbares Hauptobjekt → null; max wird eingehalten', () => {
    expect(zusammenhangWaehlen(NETZ, { art: 'deal', kennung: 'd-gibts-nicht' }, { heute: HEUTE })).toBeNull();
    expect(zusammenhangWaehlen(NETZ, { art: 'firma', kennung: 'f-1' }, { heute: HEUTE, max: 2 })!.ziele.length).toBe(2);
  });
  it('Satz zerlegen: „alles zu“, „mit … und …“, „mit allem“, „im Zusammenhang“ — andere Sätze nicht', () => {
    expect(zusammenhangWunsch('Zeig mir alles zur Beispiel GmbH')).toEqual({ name: 'Beispiel GmbH', wunsch: [] });
    expect(zusammenhangWunsch('Mach den Deal Beispiel GmbH mit Angebot und letzter Mail auf')).toEqual({ art: 'deal', name: 'Beispiel GmbH', wunsch: ['angebot', 'gespraech'] });
    expect(zusammenhangWunsch('Öffne den Kontakt Herr Muster mit allem')?.art).toBe('kontakt');
    expect(zusammenhangWunsch('Zeig Kontakt Herr Muster im Zusammenhang')?.art).toBe('kontakt');
    expect(zusammenhangWunsch('Öffne Kalender mit Termin')).toBeNull();
    expect(zusammenhangWunsch('Öffne den Kontakt Herr Muster')).toBeNull();
    expect(zusammenhangWunsch('alles zu Deals')).toBeNull();
  });
  it('Antwort-Satz trägt nur Art-Namen und die Zahl der übrigen', () => {
    expect(zusammenhangSatz(['Deal', 'Angebot', 'Gespräch'], 2)).toBe('Geöffnet: Deal mit Angebot und Gespräch. +2 weitere — sag, welche du sehen willst.');
    expect(zusammenhangSatz(['Kontakt'], 0)).toMatch(/keine weiteren Bezüge/);
  });
  it('Werkzeug-Wahl: ein Zusammenhangs-Satz bekommt im Business die Suche, im Privat nicht', () => {
    const alle = new Set<string>([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge)]);
    expect(manniWerkzeugWahl({ text: 'Zeig mir alles zur Beispiel GmbH', verfuegbar: alle, modus: 'business' }).namen).toContain('crm_suche');
    expect(manniWerkzeugWahl({ text: 'Zeig mir alles zur Beispiel GmbH', verfuegbar: alle, modus: 'privat' }).namen).not.toContain('crm_suche');
  });
});

describe('Zusammenhang — Bühne (rein)', () => {
  const g = [{ titel: 'Deal', href: '/os/a', rolle: 'haupt' as const, mehr: 2 }, { titel: 'Angebot', href: '/os/b', rolle: 'bezug' as const }, { titel: 'Mail', href: '/os/c', rolle: 'bezug' as const }];
  it('der Plan hält eine Gruppe ganz (auch über die Grenze des klaren Bildschirms), Hauptobjekt zuerst', () => {
    const p = ansichtenPlan([{ titel: 'Alt', href: '/os/x' }, ...g], 2);
    expect(p.art).toBe('raster');
    expect(p.fenster.map(f => f.href)).toEqual(['/os/a', '/os/b', '/os/c']);
    expect(p.fenster[0].mehr).toBe(2);
    expect(istGruppe(p.fenster)).toBe(true);
    // Ohne Rollen wie bisher: die jüngsten, ohne Zusatzfelder.
    expect(ansichtenPlan([{ titel: 'A', href: '/os/a' }, { titel: 'B', href: '/os/b' }, { titel: 'C', href: '/os/c' }], 2).fenster).toEqual([{ titel: 'B', href: '/os/b' }, { titel: 'C', href: '/os/c' }]);
  });
  it('Lage: Fokus links über alle Zeilen, die anderen rechts; eingeklappt = nur Kopfzeile; Fokus-Wechsel tauscht nur Plätze', () => {
    const l = gruppenLage(['/os/a', '/os/b', '/os/c'], '/os/a');
    expect(l.platz.get('/os/a')).toEqual({ spalte: '1', zeile: '1 / -1' });
    expect(l.platz.get('/os/c')).toEqual({ spalte: '2', zeile: '2' });
    expect(gruppenLage(['/os/a', '/os/b', '/os/c'], '/os/b').platz.get('/os/a')).toEqual({ spalte: '2', zeile: '1' });
    expect(gruppenLage(['/os/a', '/os/b'], '/os/a', new Set(['/os/b'])).zeilen).toBe('auto minmax(0, 1fr)');
  });
  it('Handy: Wischen wechselt nur bei deutlich waagerechter Bewegung, bleibt am Rand stehen', () => {
    expect(blattGewischt(0, 3, -80, 5)).toBe(1);
    expect(blattGewischt(1, 3, 80, 5)).toBe(0);
    expect(blattGewischt(2, 3, -80, 5)).toBe(2);
    expect(blattGewischt(0, 3, -30, 0)).toBe(0);
    expect(blattGewischt(0, 3, -60, 60)).toBe(0);
  });
});

// ── Server: Sicht X bekommt nichts aus Y ─────────────────────────────────────────────────────────────────────────────────────────────────
const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-zusammenhang-'));
process.env.MAKE_OS_DATEN_DIR = path.join(ordner, 'daten');
process.env.MAKE_OS_KEY = 'pruef-schluessel-zusammenhang';
process.env.MAKE_VAULT_DIR = path.join(ordner, 'vault');
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

vi.mock('@/lib/zeit', async orig => ({ ...(await orig<typeof import('@/lib/zeit')>()), localDay: () => '2026-10-05' }));
vi.mock('@/lib/inbox/strom-server', () => ({
  stromFuer: async (person: string, o: { space: string }) => ({
    postfaecher: [], bereiche: [],
    gespraeche: person === 'anna' && o.space === 'business' ? [
      { id: 'm-biz', quelle: 'gmail', fach: 'antworten', betreff: 'Beispiel-Betreff', am: '2026-10-02', zuordnung: { kontaktId: 'k-1', name: 'x', firmaId: 'f-1', dealId: 'd-1' } },
      { id: 'm-sperre', quelle: 'gmail', fach: 'antworten', betreff: 'Gesperrt', am: '2026-10-03', zuordnung: { kontaktId: 'k-2', name: 'x', firmaId: 'f-1', sperre: 'eingeschraenkt' } },
    ] : [],
  }),
}));
vi.mock('@/lib/kalender/manni-sicht-server', () => ({
  termineFuerManni: async () => ({
    stand: null, quelle: 'icloud', einstellungen: { space: { Arbeit: 'business', Privat: 'privat' } },
    termine: [
      { id: 'u-kunde', titel: 'Kundentermin Beispiel', start: '2026-10-07T10:00:00', ende: '2026-10-07T11:00:00', ganztags: false, kalender: 'Arbeit', wer: 'anna' },
      { id: 'u-sperre', titel: 'Termin Sperrfeld', start: '2026-10-08T10:00:00', ende: '2026-10-08T11:00:00', ganztags: false, kalender: 'Arbeit', wer: 'anna' },
    ],
  }),
}));

type Server = typeof import('@/lib/manni/zusammenhang-server');
let S: Server;

beforeAll(async () => {
  mkdirSync(process.env.MAKE_OS_DATEN_DIR!, { recursive: true });
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, haushalt: string, extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [], ziele: false }, haushalt, ...extra });
  await db.saveJson('konten', { konten: [
    k('k1', 'anna', 'inhaber', 'test-haus'), k('k3', 'gast', 'mitglied', 'anderer-haus'),
    k('k5', 'team', 'mitglied', 'test-haus', { finanzRecht: 'business', operativ: true }),
  ], einladungen: [] });
  const kontakt = (id: string, vor: string, nach: string, extra: Record<string, unknown> = {}) => ({ id, vorname: vor, nachname: nach, eignung: 'offen', prio: 'mittel', stufe: 'neu', aktivitaeten: [], importiertAm: '2026-01-01', geaendertAm: '2026-09-20', ...extra });
  await db.saveJson('kontakte', { kontakte: [
    kontakt('k-1', 'Erika', 'Beispiel', { firmaId: 'f-1' }),
    kontakt('k-2', 'Gunda', 'Sperrfeld', { firmaId: 'f-1', eingeschraenkt: { seit: '2026-09-01', grund: 'Art. 18', von: 'anna' } }),
  ] });
  const deal = (id: string, titel: string, extra: Record<string, unknown> = {}) => ({ id, titel, kontaktIds: ['k-1'], firmaId: 'f-1', art: 'beratung', wert: { betrag: 9000, basis: 'einmalig' }, stufe: 'angebot', historie: [], qualifizierung: {}, gesellschaft: 'kdv', besitzer: 'anna', angelegt: '2026-09-01', geaendert: '2026-09-28', ...extra });
  const angebot = (id: string, extra: Record<string, unknown>) => ({ id, gesellschaft: 'kdv', titel: 'Paket', positionen: [], einleitung: '', schluss: '', gueltigBis: '2026-11-01', zahlungszielTage: 14, status: 'entwurf', version: 1, angelegt: '2026-09-01', geaendert: '2026-09-29', ...extra });
  await db.saveJson('crm', {
    firmen: [{ id: 'f-1', name: 'Beispiel GmbH', rolle: 'kunde', geaendert: '2026-09-15' }],
    chancen: [deal('d-1', 'Retainer Beispiel'), deal('d-sperre', 'Workshop Sperre', { kontaktIds: ['k-2'] })],
    mandate: [{ id: 'mand-1', kunde: 'Beispiel GmbH', firmaId: 'f-1', kontaktIds: ['k-1'], titel: 'Sprint', art: 'beratung', gesellschaft: 'kdv', status: 'aktiv', start: '2026-08-01', chanceId: 'd-1', geaendert: '2026-09-30' }],
    angebote: [angebot('ang-1', { kontaktId: 'k-1', firmaId: 'f-1', dealId: 'd-1' }), angebot('ang-sperre', { kontaktId: 'k-2', firmaId: 'f-1' })],
    leistungen: [], kampagnen: [], events: [], beitraege: [],
  });
  await db.saveJson('kalender-bezug', { bezuege: { 'u-kunde': { kontaktId: 'k-1', dealId: 'd-1' }, 'u-sperre': { kontaktId: 'k-2', firmaId: 'f-1' } } });
  S = await import('@/lib/manni/zusammenhang-server');
});
afterAll(() => { rmSync(ordner, { recursive: true, force: true }); vi.restoreAllMocks(); });

const B = (person: string) => ({ person, sicht: 'business' as const });
const kennungen = (z: Awaited<ReturnType<Server['zusammenhangZiele']>>) => (z?.ziele ?? []).map(x => x.ziel.href).join(' ');

describe('Zusammenhang — Server (Sicht X bekommt nichts aus Y)', () => {
  it('Inhaberin, Business: Firma links, Bezüge rechts; nur Art-Namen als neutral', async () => {
    const z = (await S.zusammenhangZiele({ art: 'firma', kennung: 'f-1' }, B('anna')))!;
    expect(z.ziele[0].rolle).toBe('haupt');
    expect(z.ziele[0].art).toBe('firma');
    expect(z.ziele.length).toBeGreaterThanOrEqual(2);
    expect(z.ziele.length).toBeLessThanOrEqual(4);
    expect(z.ziele.slice(1).every(x => x.rolle === 'bezug')).toBe(true);
    for (const x of z.ziele) expect(x.neutral).not.toMatch(/Beispiel|Erika|Retainer/);
  });
  it('Art. 18: nie der eingeschränkte Kontakt, nie Deal/Angebot/Gespräch/Termin an ihm', async () => {
    const n = (await S.zusammenhangNetz(B('anna')))!;
    expect(n.netz.kontakte.map(k => k.id)).not.toContain('k-2');
    expect(n.netz.deals.map(d => d.id)).not.toContain('d-sperre');
    expect(n.netz.angebote.map(a => a.id)).not.toContain('ang-sperre');
    expect(n.netz.gespraeche.map(g => g.kennung)).not.toContain(gespraechHandle('m-sperre'));
    expect(n.netz.gespraeche.map(g => g.kennung)).toContain(gespraechHandle('m-biz'));
    expect(n.netz.termine.map(t => t.kennung)).not.toContain('u-sperre');
    expect(n.netz.termine.map(t => t.kennung)).toContain('u-kunde');
    const z = await S.zusammenhangZiele({ art: 'firma', kennung: 'f-1' }, B('anna'), { wunsch: ['deal', 'angebot', 'kontakt'] });
    expect(kennungen(z)).not.toMatch(/k-2|d-sperre|ang-sperre/);
    // Der gesperrte Deal ist auch als Hauptobjekt kein Zusammenhang.
    expect(await S.zusammenhangZiele({ art: 'deal', kennung: 'd-sperre' }, B('anna'))).toBeNull();
  });
  it('Deal mit Angebot und letzter Mail — über den Satz, ohne Modell', async () => {
    const z = (await S.zusammenhangAufloesen('Mach den Deal Retainer Beispiel mit Angebot und letzter Mail auf', B('anna')))!;
    expect(z.ziele.map(x => x.art)).toEqual(['deal', 'angebot', 'gespraech']);
  });
  it('Privat bekommt nichts; anderer Haushalt nichts; Team-Konto nichts; ohne Person nichts', async () => {
    expect(await S.zusammenhangZiele({ art: 'firma', kennung: 'f-1' }, { person: 'anna', sicht: 'privat' })).toBeNull();
    expect(await S.zusammenhangAufloesen('Zeig mir alles zur Beispiel GmbH', { person: 'anna', sicht: 'privat' })).toBeNull();
    expect(await S.zusammenhangZiele({ art: 'firma', kennung: 'f-1' }, B('gast'))).toBeNull();
    expect(await S.zusammenhangZiele({ art: 'firma', kennung: 'f-1' }, B('team'))).toBeNull();
    expect(await S.zusammenhangZiele({ art: 'firma', kennung: 'f-1' }, { person: null, sicht: 'business' })).toBeNull();
  });
  it('nicht eindeutig oder kein Zusammenhangs-Satz → null (Manni antwortet wie bisher)', async () => {
    expect(await S.zusammenhangAufloesen('Zeig mir alles zu Niemand Bekanntes', B('anna'))).toBeNull();
    expect(await S.zusammenhangAufloesen('Öffne den Deal Retainer Beispiel', B('anna'))).toBeNull();
  });
});
