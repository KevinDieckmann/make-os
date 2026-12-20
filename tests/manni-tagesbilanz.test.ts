// ─── Vision Control › Tagesbilanz am Abend (19.12.) — erfundene Beispiele ────────────────────────────────────────────────────────────────
// Rein: die 17-Uhr-Grenze in Berliner Zeit, gezählt wird nur, was DIESE Person heute getan hat, „offen“ = heute fällig und nicht erledigt, „morgen“ = die
// ersten drei (der Rest als Zahl). Leser: Privat liest keine CRM-Quelle und liefert keine CRM-Zahlen; vor 17 Uhr wird nichts gelesen. Route im Register.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ABEND_AB, BILANZ_ZAHLEN, MORGEN_ZEIGEN, bilanzSatz, bilanzWegSchluessel, eigeneAktivitaetHeute, heuteVonPersonErledigt, istAbend, tagesbilanz,
  type BilanzAufgabe, type TagesFakten,
} from '@/lib/manni/tagesbericht';
import { EINSTELLUNGEN } from '@/lib/erklaerungen';
import { ROUTEN_REGISTER } from '@/lib/zugang/routen-register';

const H = '2027-01-20', GESTERN = '2027-01-19', MORGEN = '2027-01-21';
const ICH = 'p-eins', ANDERE = 'p-zwei';
const am = (tag: string, uhr = '10:00') => `${tag}T${uhr}:00.000Z`;
const aufgabe = (o: Partial<BilanzAufgabe> & { id: string }): BilanzAufgabe => ({ titel: `Titel ${o.id}`, status: 'todo', zustaendig: ICH, href: `/os/aufgaben?offen=${o.id}`, ...o });
const erledigtVon = (wer: string, tag = H) => ({ status: 'done', erledigtAm: am(tag), verlauf: [{ am: am(tag), von: wer, was: 'status', nachher: 'done' }] });
const fakten = (o: Partial<TagesFakten> = {}): TagesFakten => ({
  person: ICH, heute: H, modus: 'business', aufgaben: [],
  wege: { aufgaben: '/os/aufgaben', crm: '/os/markttraktion', ablaeufe: '/os/manni', freigaben: '/os/stapel', followup: '/os/markttraktion?s=followup', nachbereiten: '/os' }, ...o,
});
const zeilen = (b: ReturnType<typeof tagesbilanz>, art: string) => b.bloecke.find(x => x.art === art)?.zeilen ?? [];
const zahlVon = (b: ReturnType<typeof tagesbilanz>, schluessel: string) => b.bloecke.flatMap(x => x.zeilen).find(z => z.schluessel === schluessel)?.anzahl ?? 0;

describe('17-Uhr-Grenze in Berliner Zeit', () => {
  it(`ab ${ABEND_AB} Uhr Berliner Wandzeit — Winter (UTC+1) und Sommer (UTC+2)`, () => {
    expect(istAbend(new Date('2027-01-20T15:59:00Z'))).toBe(false); // 16:59 in Berlin
    expect(istAbend(new Date('2027-01-20T16:00:00Z'))).toBe(true); // 17:00
    expect(istAbend(new Date('2027-07-20T14:59:00Z'))).toBe(false); // 16:59 Sommerzeit
    expect(istAbend(new Date('2027-07-20T15:00:00Z'))).toBe(true); // 17:00 Sommerzeit
    expect(istAbend(new Date('2027-01-20T22:30:00Z'))).toBe(true); // 23:30
    expect(istAbend(new Date('2027-01-20T23:30:00Z'))).toBe(false); // 00:30 am nächsten Tag
  });
  it('vor dem Abend gibt es keine Bilanz (keine Blöcke, kein Satz)', () => {
    const b = tagesbilanz(fakten({ aufgaben: [aufgabe({ id: 't1', ...erledigtVon(ICH) })] }), false);
    expect(b).toMatchObject({ abend: false, bloecke: [], satz: '' });
  });
});

describe('gezählt wird nur, was DIESE Person heute getan hat', () => {
  it('Aufgaben: Verlauf entscheidet, wer erledigt hat; ohne Verlauf die zuständige Person; gestern zählt nicht', () => {
    expect(heuteVonPersonErledigt(aufgabe({ id: 'a', ...erledigtVon(ICH) }), ICH, H)).toBe(true);
    expect(heuteVonPersonErledigt(aufgabe({ id: 'b', ...erledigtVon(ANDERE) }), ICH, H)).toBe(false);
    expect(heuteVonPersonErledigt(aufgabe({ id: 'c', ...erledigtVon(ICH, GESTERN) }), ICH, H)).toBe(false);
    expect(heuteVonPersonErledigt(aufgabe({ id: 'd', status: 'done', erledigtAm: am(H) }), ICH, H)).toBe(true);
    expect(heuteVonPersonErledigt(aufgabe({ id: 'e', status: 'done', erledigtAm: am(H), zustaendig: ANDERE }), ICH, H)).toBe(false);
    expect(heuteVonPersonErledigt(aufgabe({ id: 'f', status: 'done', erledigtAm: am(H), zustaendig: 'both' }), ICH, H)).toBe(true);
    // Zuletzt wieder geöffnet und von der anderen Person erledigt → zählt für die andere.
    const hin = aufgabe({ id: 'g', status: 'done', erledigtAm: am(H, '15:00'), verlauf: [
      { am: am(H, '09:00'), von: ICH, was: 'status', nachher: 'done' }, { am: am(H, '11:00'), von: ICH, was: 'status', nachher: 'todo' },
      { am: am(H, '15:00'), von: ANDERE, was: 'status', nachher: 'done' },
    ] });
    expect(heuteVonPersonErledigt(hin, ICH, H)).toBe(false);
    expect(heuteVonPersonErledigt(hin, ANDERE, H)).toBe(true);
  });

  it('Aktivitäten: eigene von heute; nicht die der anderen Person, nicht gestern, nicht automatische oder eingehende — Manni-Karten nur mit eigenem Ja', () => {
    expect(eigeneAktivitaetHeute({ art: 'anruf', am: am(H), von: ICH }, ICH, H)).toBe(true);
    expect(eigeneAktivitaetHeute({ art: 'anruf', am: am(H), von: ANDERE }, ICH, H)).toBe(false);
    expect(eigeneAktivitaetHeute({ art: 'anruf', am: am(GESTERN), von: ICH }, ICH, H)).toBe(false);
    for (const art of ['stufe', 'system', 'antwort']) expect(eigeneAktivitaetHeute({ art, am: am(H), von: ICH }, ICH, H)).toBe(false);
    expect(eigeneAktivitaetHeute({ art: 'mail', am: am(H), von: 'zoe', freigegebenVon: ICH }, ICH, H)).toBe(true);
    expect(eigeneAktivitaetHeute({ art: 'mail', am: am(H), von: 'zoe', freigegebenVon: ANDERE }, ICH, H)).toBe(false);
    // Spät abends in Berlin ist in UTC schon/noch ein anderer Tag — es zählt der Berliner Tag.
    expect(eigeneAktivitaetHeute({ art: 'anruf', am: '2027-01-19T23:30:00.000Z', von: ICH }, ICH, H)).toBe(true);
  });

  it('die ganze Bilanz: Zählung je Zeile, Abläufe nur eigene und heute fertige, mit den Zahlen ihrer Bilanz', () => {
    const b = tagesbilanz(fakten({
      aufgaben: [aufgabe({ id: 't1', ...erledigtVon(ICH) }), aufgabe({ id: 't2', ...erledigtVon(ICH) }), aufgabe({ id: 't3', ...erledigtVon(ANDERE) })],
      aktivitaeten: [
        { art: 'anruf', am: am(H), von: ICH }, { art: 'anruf', am: am(H, '11:00'), von: ICH }, { art: 'termin', am: am(H), von: ICH },
        { art: 'mail', am: am(H), von: ANDERE }, { art: 'stufe', am: am(H), von: ICH },
      ],
      ablaeufe: [
        { art: 'power-hour', titel: 'Power Hour', person: ICH, zustand: 'fertig', ende: am(H, '12:00'), daten: { bilanz: { versuche: 6, gespraeche: 2, termine: 1 } } },
        { art: 'power-hour', titel: 'Power Hour', person: ICH, zustand: 'fertig', ende: am(H, '16:00'), daten: { bilanz: { versuche: 4, gespraeche: 1, termine: 0 } } },
        { art: 'power-hour', titel: 'Power Hour', person: ANDERE, zustand: 'fertig', ende: am(H), daten: { bilanz: { gespraeche: 9 } } },
        { art: 'followup-runde', titel: 'Follow-up-Runde', person: ICH, zustand: 'abgebrochen', ende: am(H) },
        { art: 'pipeline-review', titel: 'Pipeline-Review', person: ICH, zustand: 'fertig', ende: am(GESTERN) },
      ],
    }), true);
    expect(zahlVon(b, 'aufgaben')).toBe(2);
    expect(zahlVon(b, 'crm:anruf')).toBe(2);
    expect(zahlVon(b, 'crm:gespraech')).toBe(1);
    expect(zahlVon(b, 'crm:mail')).toBe(0);
    const ph = zeilen(b, 'erledigt').find(z => z.schluessel === 'ablauf:power-hour')!;
    expect(ph).toMatchObject({ anzahl: 2, wort: 'Power Hour abgeschlossen', href: '/os/manni' });
    expect(ph.zahlen).toEqual([{ wort: 'Versuche', anzahl: 10 }, { wort: 'Gespräche', anzahl: 3 }, { wort: 'Termine', anzahl: 1 }]);
    expect(ph.mindestens).toBeUndefined();
    expect(zeilen(b, 'erledigt').some(z => z.schluessel.includes('followup-runde') || z.schluessel.includes('pipeline-review'))).toBe(false);
    expect(zeilen(b, 'erledigt').every(z => z.anzahl > 0 && !!z.wort && !!z.href)).toBe(true);
    // Kennt der Leser nicht alle beendeten Abläufe von heute, steht „mindestens“ — nie still als vollständig.
    const mehr = tagesbilanz(fakten({ ablaeufeMehr: true, ablaeufe: [{ art: 'power-hour', titel: 'Power Hour', person: ICH, zustand: 'fertig', ende: am(H) }] }), true);
    expect(zeilen(mehr, 'erledigt')[0].mindestens).toBe(true);
    expect(Object.keys(BILANZ_ZAHLEN)).toEqual(expect.arrayContaining(['power-hour', 'followup-runde', 'pipeline-review', 'qualifizierung-runde']));
  });
});

describe('offen und morgen', () => {
  it('offen = heute fällig bzw. überfällig, eigene, nicht erledigt; dazu Freigaben, im Business Follow-ups und Nachbereitung', () => {
    const b = tagesbilanz(fakten({
      aufgaben: [
        aufgabe({ id: 'h1', faellig: H }), aufgabe({ id: 'h2', faellig: H, zustaendig: 'both' }), aufgabe({ id: 'h3', faellig: H, zustaendig: ANDERE }),
        aufgabe({ id: 'u1', faellig: GESTERN }), aufgabe({ id: 'x1', faellig: H, status: 'cancelled' }), aufgabe({ id: 'x2', faellig: H, ...erledigtVon(ICH) }),
      ],
      freigaben: 2, followupsFaellig: 3, nachbereiten: 1,
    }), true);
    expect(Object.fromEntries(zeilen(b, 'offen').map(z => [z.schluessel, z.anzahl]))).toEqual({ 'heute-faellig': 2, ueberfaellig: 1, followups: 3, nachbereiten: 1, freigaben: 2 });
    expect(b.satz).toBe('1 Sache erledigt · 9 noch offen · morgen noch nichts fällig.');
  });

  it(`morgen: die ersten ${MORGEN_ZEIGEN} (mit Uhrzeit zuerst, dann Priorität), der Rest als Zahl — nie still gekürzt`, () => {
    const b = tagesbilanz(fakten({
      aufgaben: [
        aufgabe({ id: 'm1', faellig: MORGEN, prioritaet: 'low' }), aufgabe({ id: 'm2', faellig: MORGEN, uhrzeit: '14:00' }),
        aufgabe({ id: 'm3', faellig: MORGEN, prioritaet: 'critical' }), aufgabe({ id: 'm4', faellig: MORGEN, uhrzeit: '09:00' }),
        aufgabe({ id: 'm5', faellig: MORGEN, zustaendig: ANDERE }), aufgabe({ id: 'm6', faellig: '2027-01-22' }),
      ],
      followupsMorgen: [{ id: 'fu-1', titel: 'Angebot nachfassen', faellig: MORGEN, href: '/os/markttraktion?s=followup' }],
    }), true);
    const m = b.bloecke.find(x => x.art === 'morgen')!;
    expect(m.zeilen.map(z => z.schluessel)).toEqual(['a:m4', 'a:m2', 'a:m3']);
    expect(m.zeilen[0]).toMatchObject({ zeit: '09:00', anzahl: 1, href: '/os/aufgaben?offen=m4' });
    expect(m.weitere).toBe(2);
    expect(b.satz).toContain('morgen 5 fällig');
  });

  it('Privat: keine CRM-Zeilen, auch wenn Werte da wären; leere Blöcke fallen weg', () => {
    const b = tagesbilanz(fakten({
      modus: 'privat', aufgaben: [aufgabe({ id: 'p1', ...erledigtVon(ICH) })],
      aktivitaeten: [{ art: 'anruf', am: am(H), von: ICH }], followupsFaellig: 4, nachbereiten: 2,
      followupsMorgen: [{ id: 'fu-1', titel: 'x', faellig: MORGEN, href: '/f' }],
    }), true);
    expect(b.bloecke.map(x => x.art)).toEqual(['erledigt']);
    expect(b.bloecke.flatMap(x => x.zeilen).map(z => z.schluessel)).toEqual(['aufgaben']);
    expect(tagesbilanz(fakten(), true)).toMatchObject({ bloecke: [], satz: bilanzSatz([]) });
  });

  it('Schlüssel fürs Wegklicken: nur Person, Tag, Modus', () => {
    expect(bilanzWegSchluessel(ICH, H, 'privat')).toBe(`manni-bilanz-weg:${ICH}:${H}:privat`);
  });
});

// ── Leser: Sicht serverseitig getrennt ─────────────────────────────────────────────────────────────────────────────────────────────────
const aufgabenSicht = vi.fn(async () => ({ tasks: [
  { id: 't-bus', title: 'Business erledigt', status: 'done', completedAt: am(H), assignee: ICH, space: 'business', projectId: 'p', priority: 'medium', verlauf: [{ am: am(H), von: ICH, was: 'status', nachher: 'done' }] },
  { id: 't-priv', title: 'Privat erledigt', status: 'done', completedAt: am(H), assignee: ICH, space: 'privat', projectId: 'p', priority: 'medium', verlauf: [{ am: am(H), von: ICH, was: 'status', nachher: 'done' }] },
  { id: 't-priv-offen', title: 'Privat offen', status: 'todo', dueDate: H, assignee: ICH, space: 'privat', projectId: 'p', priority: 'medium' },
] }));
const crmSicht = vi.fn(async () => ({
  person: ICH, haushalt: 'h', heute: H, eingeschraenkt: new Set<string>(), crm: { wertelisten: {} }, kontakt: () => undefined, name: (id?: string) => String(id),
  kontakte: [{ id: 'c-1', aktivitaeten: [{ art: 'anruf', am: am(H), von: ICH }, { art: 'anruf', am: am(H), von: ANDERE }] }],
}));
const anstehend = vi.fn(async () => ({
  heute: H, termine: [], buchungen: [], geburtstage: [], fristen: [], vorschlaege: { gesamt: 0, kalender: 0 },
  followups: [{ id: 'fu-a', text: 'x', name: 'y', faellig: H, tageUeber: 0, quelle: 'hand', href: '/f' }],
  nachbereiten: [{ kontaktId: 'c-1', name: 'y', titel: 'z', tag: GESTERN, href: '/n' }],
}));
const faelligeMock = vi.fn(() => [
  { id: 'fu-m', virtuell: false, quelle: 'hand', art: 'anruf', text: 'Rückruf zusagen', faellig: MORGEN, name: 'y', bezug: { art: 'kontakt', id: 'c-1' }, zustaendig: ICH, tageUeber: -1, gruppe: 'spaeter', kontaktId: 'c-1' },
  { id: 'fu-k', virtuell: true, quelle: 'kadenz', art: 'anruf', text: 'Kadenz', faellig: MORGEN, name: 'y', bezug: { art: 'kontakt', id: 'c-1' }, zustaendig: ICH, tageUeber: -1, gruppe: 'spaeter' },
]);
const ablaeufe = vi.fn(async (_p: string, bereich: string) => ({ ok: true as const, laufend: [], weitereBeendet: 0, beendet: bereich === 'privat'
  ? [{ id: 'ab-p', art: 'tages-check-in', bereich, person: ICH, titel: 'x', zustand: 'fertig', daten: {}, start: am(H), geaendert: am(H), ende: am(H), schritte: [], stelle: 0, stand: 's' }]
  : [{ id: 'ab-b', art: 'power-hour', bereich, person: ICH, titel: 'x', zustand: 'fertig', daten: { bilanz: { versuche: 3, gespraeche: 1, termine: 1 } }, start: am(H), geaendert: am(H), ende: am(H), schritte: [], stelle: 0, stand: 's' }] }));
const vorschlaege = vi.fn(async () => [{ id: 'zv-1', titel: 'K', zeit: am(H) }]);
vi.mock('@/lib/aufgaben/sicht', () => ({ ladeAufgabenSicht: () => aufgabenSicht() }));
vi.mock('@/lib/manni/crm-sicht', () => ({ crmSicht: () => crmSicht() }));
vi.mock('@/lib/heute/anstehend-server', () => ({ anstehendLesen: () => anstehend() }));
vi.mock('@/lib/crm/followup', () => ({ faellige: () => faelligeMock(), fuerPerson: <T,>(l: T[]) => l }));
vi.mock('@/lib/ablauf/server', () => ({ ablaeufeLesen: (p: string, b: string) => ablaeufe(p, b) }));
vi.mock('@/lib/ablauf/arten', () => ({ ablaufArt: (a: string) => ({ titel: a === 'power-hour' ? 'Power Hour' : 'Tages-Check-in' }) }));
vi.mock('@/lib/manni/stapel', () => ({ vorschlaegeFuer: () => vorschlaege() }));

const ABEND = new Date('2027-01-20T17:30:00Z'); // 18:30 in Berlin
const MITTAG = new Date('2027-01-20T11:00:00Z');

describe('Leser: je Sicht getrennt, nur über die vorhandenen Leser', () => {
  beforeEach(() => { for (const f of [aufgabenSicht, crmSicht, anstehend, faelligeMock, ablaeufe, vorschlaege]) f.mockClear(); });

  it('vor 17 Uhr wird nichts gelesen', async () => {
    const { tagesbilanzLesen } = await import('@/lib/manni/tagesbericht-server');
    const r = await tagesbilanzLesen(ICH, 'business', MITTAG);
    expect(r).toMatchObject({ abend: false, bloecke: [], ausKartei: 0 });
    expect(aufgabenSicht).not.toHaveBeenCalled();
    expect(crmSicht).not.toHaveBeenCalled();
  });

  it('Business: Aufgaben des Bereichs, eigene CRM-Aktivitäten, Abläufe, Follow-ups (ohne Kadenz) — nie eine private Aufgabe', async () => {
    const { tagesbilanzLesen } = await import('@/lib/manni/tagesbericht-server');
    const r = await tagesbilanzLesen(ICH, 'business', ABEND);
    expect(r.abend).toBe(true);
    const z = Object.fromEntries(r.bloecke.flatMap(b => b.zeilen).map(x => [x.schluessel, x.anzahl]));
    expect(z).toEqual({ aufgaben: 1, 'crm:anruf': 1, 'ablauf:power-hour': 1, followups: 1, nachbereiten: 1, freigaben: 1, 'f:fu-m': 1 });
    expect(r.ausKartei).toBe(1);
    expect(ablaeufe).toHaveBeenCalledWith(ICH, 'business');
    expect(JSON.stringify(r)).not.toMatch(/t-priv|Privat erledigt|Privat offen|Kadenz/);
  });

  it('Privat: keine CRM-, Follow-up- oder Anstehend-Quelle, keine CRM-Zahlen — nur private Aufgaben, Abläufe und Freigaben', async () => {
    const { tagesbilanzLesen } = await import('@/lib/manni/tagesbericht-server');
    const r = await tagesbilanzLesen(ICH, 'privat', ABEND);
    expect(crmSicht).not.toHaveBeenCalled();
    expect(anstehend).not.toHaveBeenCalled();
    expect(faelligeMock).not.toHaveBeenCalled();
    expect(ablaeufe).toHaveBeenCalledWith(ICH, 'privat');
    const schluessel = r.bloecke.flatMap(b => b.zeilen).map(x => x.schluessel);
    expect(schluessel.sort()).toEqual(['ablauf:tages-check-in', 'aufgaben', 'freigaben', 'heute-faellig']);
    expect(schluessel.some(s => s.startsWith('crm:') || s === 'followups' || s === 'nachbereiten' || s.startsWith('f:'))).toBe(false);
    expect(r.ausKartei).toBe(0);
    expect(JSON.stringify(r)).not.toMatch(/t-bus|Business erledigt|power-hour/);
  });
});

describe('Route, Register, Oberfläche', () => {
  const route = readFileSync('app/api/manni/tagesbilanz/route.ts', 'utf8');
  it('Route: Tor Haushalt, Modus aus der Anfrage, frisch, ETag — und im Register als haushalt', () => {
    expect(route).toContain('imHaushaltDesInhabers(req)');
    expect(route).toContain('modusDerAnfrage(req, zugang.person)');
    expect(route).toContain("export const dynamic = 'force-dynamic'");
    expect(route).toMatch(/etagAus\(/);
    expect(route).toMatch(/unveraendert\(req, etag\) \?\? jsonAntwort\(req, daten, etag\)/);
    expect(route).not.toMatch(/askText|askJson|updateJson|saveJson/);
    expect(ROUTEN_REGISTER['manni/tagesbilanz']?.methoden.GET).toBe('haushalt');
    expect(readFileSync('tests/sicht-business-privat.test.ts', 'utf8')).toMatch(/const VC = \[[^\]]*'manni\/tagesbilanz'/);
  });

  it('Oberfläche: „i“-Erklärung, kein Farb-Literal, kein Abruf öfter als alle 30 s, Merker ohne Inhalte; ab 17 Uhr statt des Briefings', () => {
    const ui = readFileSync('components/os/manni/AbendBilanz.tsx', 'utf8');
    expect(ui).toContain('erklaerung="manni.tagesbilanz"');
    expect(EINSTELLUNGEN['manni.tagesbilanz']).toBeTruthy();
    expect(ui.replace(/\/\/.*$/gm, '')).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    const takt = Number(/BILANZ_TAKT_MS = ([0-9_]+)/.exec(ui)?.[1].replace(/_/g, ''));
    expect(takt).toBeGreaterThanOrEqual(30_000);
    expect(ui).toMatch(/localStorage\.setItem\(daten\.weg, '1'\)/);
    const start = readFileSync('components/os/manni/MissionStart.tsx', 'utf8');
    expect(start).toMatch(/\{abend \? <div className="vision-tagesbilanz"[^>]*><AbendBilanz modus=\{modus\} \/><\/div> : <MorgenBriefing modus=\{modus\}/);
    expect(start).toContain('istAbend(jetzt) && !briefing');
  });
});
