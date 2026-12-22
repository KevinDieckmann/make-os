// ─── Wächter: „Morgen mit Manni“ (22.12., MANNI_5X_PLAN.md › A4) ───────────────────────────────────────────────────────────────────────
// (1) Schritte je Bereich: Business-Morgen enthält nichts Privates (Routinen, Familie), Privat-Morgen keinen Vertrieb — in Schritten, Seiten UND gelesenen Quellen.
// (2) Lage ohne Text Dritter (keine Überschriften), Börse nur Lage. (3) Ablauf-Schritte: ansehen, überspringen, abschließen — nichts wird geschrieben.
// (4) Einmal am Tag anbieten. (5) Per Satz: „Guten Morgen“ startet die Art des Modus, „morgen“ als Zeitangabe nie.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  welt: vi.fn(), tag: vi.fn(), vertrieb: vi.fn(), crm: vi.fn(), deals: vi.fn(),
  einwilligung: vi.fn(), routinen: vi.fn(), ki: vi.fn(), haushalt: vi.fn(), laden: vi.fn(),
}));
const UEBERSCHRIFT = 'Geheime Überschrift einer Redaktion';
vi.mock('@/lib/welt-briefing/server', () => ({ briefingLesen: m.welt }));
vi.mock('@/lib/heute/briefing-server', () => ({ briefingZahlen: m.tag }));
vi.mock('@/lib/ablauf/vertrieb-handgriffe', () => ({ vertriebZahlenLesen: m.vertrieb }));
vi.mock('@/lib/manni/crm-sicht', () => ({ crmSicht: m.crm }));
vi.mock('@/lib/crm/deal-gesundheit', () => ({ dealsInGefahr: m.deals }));
vi.mock('@/lib/datenschutz/gesundheit-einwilligung', () => ({ gesundheitAnKi: m.einwilligung }));
vi.mock('@/lib/manni/privat-werkzeuge', () => ({ privatRoutinenHeute: m.routinen }));
vi.mock('@/lib/datenschutz/ki-einstellungen', () => ({ kiSchalterFuer: m.ki }));
vi.mock('@/lib/finanzen/haushalt/zugriff', () => ({ haushaltFuer: m.haushalt }));
vi.mock('@/lib/store/local-db', () => ({ loadJson: m.laden }));
vi.mock('@/lib/familie/speicher', () => ({ familieName: (h: string) => `familie--${h}` }));
vi.mock('@/lib/familie/logik', () => ({
  familieFuerPerson: (f: unknown) => f,
  wichtigeTage: (tage: { am: string; erledigt?: boolean }[]) => tage.map(t => ({ erledigt: !!t.erledigt })),
}));

import { MORGEN_BUSINESS, morgenFamilieZahlen, morgenLageText } from '@/lib/ablauf/arten/morgen';
import { MORGEN_PRIVAT } from '@/lib/ablauf/arten/morgen-privat';
import { ablaufArt } from '@/lib/ablauf/arten';
import { ABLAUF_ZUEGE } from '@/lib/ablauf/zuege';
import { NACH_ABLAUF } from '@/lib/ablauf/naechstes';
import {
  MORGEN_SCHRITTE, MORGEN_SEITEN, NUR_BUSINESS_SCHRITTE, NUR_PRIVAT_SCHRITTE, morgenAnbieten, morgenSchritte, salesTop3,
  type MorgenTag, type MorgenWelt,
} from '@/lib/ablauf/morgen-regeln';
import { befehlErkennen, BEFEHL_ARTEN } from '@/lib/manni/befehle';
import { BEFEHLS_KATALOG } from '@/lib/manni/befehls-katalog';
import type { Ablauf } from '@/lib/ablauf/typen';

const WELT: MorgenWelt = { geholt: '2026-12-22T05:30:00.000Z', kapitel: [
  { id: 'boerse', titel: 'Börse', meldungen: 3, ton: 'ruhig', ort: 'Frankfurt' },
  { id: 'welt', titel: 'Weltlage', meldungen: 4, ton: 'achtung', ort: 'Brüssel' },
] };
const TAG: MorgenTag = { termine: 3, ersterUhr: '09:00', ueberfaellig: 1, heuteFaellig: 2, kritisch: 0, top3: 'vorschlag', fokus: true, freigaben: 4 };
const SALES = { followups: 5, termine: 3, angeboteOhneSchritt: 2, neueLeads: 1, dealsRot: 2, dealsGelb: 1 };
const PRIVAT_WORTE = /routine|familie|dates?\b|vereinbarung|gesundheit|erholung/i;
const SALES_WORTE = /follow|deal|lead|angebot|sales|vertrieb|pipeline|qualifizier/i;

const start = (bereich: 'business' | 'privat') => ({ person: 'anna', haushalt: 'haus', bereich, heute: '2026-12-22', jetzt: '', eingabe: {} });
const kontext = { person: 'anna', haushalt: 'haus', heute: '2026-12-22', jetzt: '' };
const ablaufAus = (art: typeof MORGEN_BUSINESS, schritte: { id: string; titel: string; zusatz?: string }[], stelle = 0, zustaende: Record<string, string> = {}): Ablauf => ({
  id: 'ab-test-0001', art: art.art, bereich: art.bereich, person: 'anna', titel: 't', zustand: 'laeuft', stelle, daten: { tag: '2026-12-22' }, start: '', geaendert: '',
  schritte: schritte.map((s, i) => ({ ...s, zustand: (zustaende[s.id] ?? (i === stelle ? 'laeuft' : 'offen')) as never })),
});

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.welt.mockResolvedValue({ geholt: WELT.geholt, kapitel: [
    { id: 'boerse', titel: 'Börse', ton: 'ruhig', meldungen: [{ titel: UEBERSCHRIFT, link: 'https://x', zeit: null, quelle: 'q', ort: { id: 'frankfurt', name: 'Frankfurt', lat: 0, lon: 0 } }] },
    { id: 'tech', titel: 'Innovation & Tech', ton: 'ruhig', meldungen: [{ titel: `${UEBERSCHRIFT} 2`, link: 'https://y', zeit: null, quelle: 'q', ort: null }] },
  ] });
  m.tag.mockResolvedValue({ tag: '2026-12-22', zahlen: { sicht: 'business', termine: { anzahl: 2, erster: { uhr: '10:30', titel: 'Termin mit Muster' } }, ueberfaellig: 1, heuteFaellig: 1, kritisch: 1, followups: 3, freigaben: 2, top3: { art: 'festgelegt', titel: ['Aufgabe geheim'], erledigt: 0 }, fokus: { text: 'Fokus-Satz', wann: 'tag' } } });
  m.vertrieb.mockResolvedValue({ followups: 3, termine: 2, angeboteOhneSchritt: 0, neueLeads: 4 });
  m.crm.mockResolvedValue({ crm: { chancen: [], angebote: [] }, kontakte: [], heute: '2026-12-22', eingeschraenkt: new Set() });
  m.deals.mockReturnValue([{ id: 'd1', ampel: 'rot' }, { id: 'd2', ampel: 'gelb' }]);
  m.einwilligung.mockResolvedValue(true);
  m.routinen.mockResolvedValue([{ id: 'r1', erledigt: true }, { id: 'r2', erledigt: false }]);
  m.ki.mockResolvedValue({ bereiche: { familie: true } });
  m.haushalt.mockResolvedValue({ haushalt: 'haus' });
  m.laden.mockResolvedValue({ dates: [{ datum: '2026-12-22', status: 'geplant' }], tage: [{ am: '2026-12-24' }], menschen: [], vereinbarungen: [{ status: 'offen', faellig: '2026-12-20' }, { status: 'offen', faellig: null }] });
});

describe('1 · Schritte je Bereich — nie gemischt', () => {
  it('Reihenfolge: Welt → Tag → Sales-Top-3 → Freigaben (Business) bzw. Welt → Tag → Routinen → Familie → Freigaben (Privat)', () => {
    expect(MORGEN_SCHRITTE.business).toEqual(['welt', 'tag', 'sales', 'freigaben', 'abschluss']);
    expect(MORGEN_SCHRITTE.privat).toEqual(['welt', 'tag', 'routinen', 'familie', 'freigaben', 'abschluss']);
    for (const id of NUR_PRIVAT_SCHRITTE) expect(MORGEN_SCHRITTE.business).not.toContain(id);
    for (const id of NUR_BUSINESS_SCHRITTE) expect(MORGEN_SCHRITTE.privat).not.toContain(id);
  });

  it('Business-Morgen: keine Privat-Schritte, keine Privat-Seiten, keine Privat-Worte', () => {
    const s = morgenSchritte({ bereich: 'business', welt: WELT, tag: TAG, sales: SALES });
    expect(s.map(x => x.id)).toEqual(MORGEN_SCHRITTE.business);
    expect(s.map(x => x.ziel?.seite).filter(Boolean)).toEqual(['heute', 'followup', 'stapel']);
    expect(JSON.stringify(s)).not.toMatch(PRIVAT_WORTE);
    expect(s.find(x => x.id === 'welt')?.ziel).toBeUndefined(); // die Erde in der Ruhe, keine Seite
  });

  it('Privat-Morgen: kein Vertrieb, keine Business-Seiten', () => {
    const s = morgenSchritte({ bereich: 'privat', welt: WELT, tag: TAG, routinen: { offen: 1, gesamt: 3 }, familie: { datesHeute: 1, tageBald: 0, vereinbarungenFaellig: 2 } });
    expect(s.map(x => x.id)).toEqual(MORGEN_SCHRITTE.privat);
    expect(s.map(x => x.ziel?.seite).filter(Boolean)).toEqual(['heute', 'routinen', 'familie', 'stapel']);
    expect(JSON.stringify(s)).not.toMatch(SALES_WORTE);
    expect(MORGEN_SEITEN.sales).toBe('followup');
  });

  it('Server: Business liest NIE Routinen/Familie, Privat NIE den Vertrieb (Wächter „Sicht X bekommt nichts aus Y“)', async () => {
    const b = await MORGEN_BUSINESS.schritteFuer(start('business'));
    expect(b.ok).toBe(true);
    expect(m.vertrieb).toHaveBeenCalled();
    for (const f of [m.einwilligung, m.routinen, m.ki, m.haushalt, m.laden]) expect(f).not.toHaveBeenCalled();
    expect(m.tag.mock.calls.every(c => c[1] === 'business')).toBe(true);
    for (const f of Object.values(m)) f.mockClear();
    const p = await MORGEN_PRIVAT.schritteFuer(start('privat'));
    expect(p.ok).toBe(true);
    for (const f of [m.vertrieb, m.crm, m.deals]) expect(f).not.toHaveBeenCalled();
    expect(m.tag.mock.calls.every(c => c[1] === 'privat')).toBe(true);
    if (p.ok) expect(JSON.stringify(p.schritte)).not.toMatch(SALES_WORTE);
    if (b.ok) expect(JSON.stringify(b.schritte)).not.toMatch(PRIVAT_WORTE);
  });

  it('Bereich gehört nicht zur Person → 403; in `daten` nur der Tag', async () => {
    m.tag.mockResolvedValue(null);
    const r = await MORGEN_PRIVAT.schritteFuer(start('privat'));
    expect(r).toMatchObject({ ok: false, status: 403 });
    m.tag.mockResolvedValue({ tag: '2026-12-22', zahlen: { termine: { anzahl: 0 }, ueberfaellig: 0, heuteFaellig: 0, kritisch: 0, followups: 0, freigaben: 0, top3: { art: 'keine', titel: [], erledigt: 0 }, fokus: null } });
    const ok = await MORGEN_BUSINESS.schritteFuer(start('business'));
    expect(ok.ok && ok.daten).toEqual({ tag: '2026-12-22' });
  });

  it('Privat ohne Einwilligung bzw. ohne KI-Bereich Familie: keine Zahl, kein Lesen', async () => {
    m.einwilligung.mockResolvedValue(false);
    m.ki.mockResolvedValue({ bereiche: { familie: false } });
    const p = await MORGEN_PRIVAT.schritteFuer(start('privat'));
    expect(m.routinen).not.toHaveBeenCalled();
    expect(m.laden).not.toHaveBeenCalled();
    expect(p.ok && p.schritte.find(s => s.id === 'routinen')?.zusatz).toMatch(/Einwilligung/);
    expect(p.ok && p.schritte.find(s => s.id === 'familie')?.zusatz).toMatch(/KI-Bereich/);
  });

  it('Familien-Zahlen aus der Sicht: Dates heute, wichtige Tage, fällige Vereinbarungen — Archiviertes zählt nie', () => {
    const f = morgenFamilieZahlen({
      dates: [{ datum: '2026-12-22', status: 'geplant' }, { datum: '2026-12-22', status: 'geplant', archiviertAm: 'x' }, { datum: '2026-12-23', status: 'geplant' }],
      tage: [{ am: '2026-12-24' }, { am: '2026-12-25', erledigt: true }], menschen: [],
      vereinbarungen: [{ status: 'offen', faellig: '2026-12-22' }, { status: 'offen', faellig: '2026-12-30' }, { status: 'erledigt', faellig: '2026-12-01' }],
    } as never, '2026-12-22', ((t: { erledigt?: boolean }[]) => t.map(x => ({ erledigt: !!x.erledigt }))) as never);
    expect(f).toEqual({ datesHeute: 1, tageBald: 1, vereinbarungenFaellig: 1 });
  });
});

describe('2 · Lage ohne Text Dritter', () => {
  it('Welt: Kapitel, Zahl, Ton, Ort — nie eine Überschrift; Börse nur Lage', async () => {
    const b = await MORGEN_BUSINESS.schritteFuer(start('business'));
    if (!b.ok) throw new Error('kein Start');
    const l = await MORGEN_BUSINESS.lage!(ablaufAus(MORGEN_BUSINESS, b.schritte), kontext);
    expect(l.ok).toBe(true);
    if (!l.ok) return;
    expect(l.text).toContain('Börse: 1 Meldungen');
    expect(l.text).toContain('Ort Frankfurt');
    expect(l.text).not.toContain(UEBERSCHRIFT);
    expect(l.text).not.toMatch(/fremde_daten/);
    expect(l.text).toMatch(/nie eine Anlageempfehlung/);
    expect(JSON.stringify(b.schritte)).not.toContain(UEBERSCHRIFT);
  });

  it('Tag: Zahlen ohne Termin-/Aufgabentitel, ohne Fokus-Satz; Sales-Top-3 nur Zahlen mit Ablauf', async () => {
    const b = await MORGEN_BUSINESS.schritteFuer(start('business'));
    if (!b.ok) throw new Error('kein Start');
    const tag = await MORGEN_BUSINESS.lage!(ablaufAus(MORGEN_BUSINESS, b.schritte, 1), kontext);
    const sales = await MORGEN_BUSINESS.lage!(ablaufAus(MORGEN_BUSINESS, b.schritte, 2), kontext);
    for (const l of [tag, sales]) {
      if (!l.ok) throw new Error('keine Lage');
      expect(l.text).not.toMatch(/Termin mit Muster|Aufgabe geheim|Fokus-Satz/);
    }
    if (!sales.ok) return;
    expect(sales.text).toMatch(/1\. 3 Follow-ups fällig → Ablauf followup-runde · 2\. 1 Deals in Gefahr \(rot\) → Ablauf pipeline-review · 3\. 2 Termine/);
    expect(sales.text).not.toMatch(PRIVAT_WORTE);
  });

  it('Privat-Lage nennt nie den Vertrieb; Business-Lage nie Routinen/Familie', () => {
    const p = { bereich: 'privat' as const, welt: WELT, tag: TAG, routinen: { offen: 1, gesamt: 2 }, familie: { datesHeute: 0, tageBald: 1, vereinbarungenFaellig: 0 } };
    const b = { bereich: 'business' as const, welt: WELT, tag: TAG, sales: SALES };
    for (const s of MORGEN_SCHRITTE.privat) expect(morgenLageText(s, p)).not.toMatch(SALES_WORTE);
    for (const s of MORGEN_SCHRITTE.business) expect(morgenLageText(s, b)).not.toMatch(PRIVAT_WORTE);
    // Ein fremder Schritt im falschen Bereich liefert nichts aus dem anderen Bereich.
    expect(morgenLageText('sales', p)).not.toMatch(/Follow-ups fällig/);
    expect(morgenLageText('routinen', b)).not.toMatch(/Routinen heute/);
  });
});

describe('3 · Ablauf-Schritte', () => {
  it('erledigt · ueberspringen rücken weiter, abschliessen zählt nach — nichts wirkt, fremde Aktion 400', async () => {
    const b = await MORGEN_BUSINESS.schritteFuer(start('business'));
    if (!b.ok) throw new Error('kein Start');
    const a = ablaufAus(MORGEN_BUSINESS, b.schritte);
    const e = await MORGEN_BUSINESS.weiter(a, { aktion: 'erledigt' }, kontext);
    expect(e).toMatchObject({ ok: true, schritt: 'fertig' });
    expect((e as { wirkt?: true }).wirkt).toBeUndefined();
    expect(await MORGEN_BUSINESS.weiter(a, { aktion: 'ueberspringen' }, kontext)).toMatchObject({ ok: true, schritt: 'uebersprungen' });
    expect(await MORGEN_BUSINESS.weiter(a, { aktion: 'festlegen' }, kontext)).toMatchObject({ ok: false, status: 400 });
    const ende = ablaufAus(MORGEN_BUSINESS, b.schritte, b.schritte.length - 1, { welt: 'fertig', tag: 'fertig', sales: 'uebersprungen', freigaben: 'fertig' });
    expect(await MORGEN_BUSINESS.weiter(ende, { aktion: 'erledigt' }, kontext)).toMatchObject({ ok: false, status: 409 });
    const z = await MORGEN_BUSINESS.weiter(ende, { aktion: 'abschliessen' }, kontext);
    expect(z).toMatchObject({ ok: true, fertig: true, abschlussSchritt: 'abschluss' });
    expect(z.ok && z.meldung).toContain('3 von 4');
  });

  it('eingetragen: Arten je Bereich, Züge an der Leiste, „Als Nächstes“ im selben Bereich', () => {
    expect(ablaufArt('morgen')?.bereich).toBe('business');
    expect(ablaufArt('morgen-privat')?.bereich).toBe('privat');
    for (const art of ['morgen', 'morgen-privat']) {
      expect(ABLAUF_ZUEGE[art].map(z => z.id)).toEqual(['erledigt', 'ueberspringen', 'durchgehen', 'abschliessen']);
      expect(ABLAUF_ZUEGE[art].find(z => z.id === 'durchgehen')?.weg).toBe('manni');
    }
    expect(NACH_ABLAUF.morgen).toContain('freigaben-durchgang');
    expect(NACH_ABLAUF['morgen-privat']).toEqual(['freigaben-durchgang-privat', 'inbox-durchgang-privat']);
  });

  it('Sales-Top-3: höchstens drei, Reihenfolge der Dringlichkeit, Nullen fallen weg', () => {
    expect(salesTop3(SALES).map(g => g.was)).toEqual(['followups', 'dealsRot', 'termine']);
    expect(salesTop3({ ...SALES, followups: 0, dealsRot: 0 }).map(g => g.was)).toEqual(['termine', 'angeboteOhneSchritt', 'neueLeads']);
    expect(salesTop3({ followups: 0, termine: 0, angeboteOhneSchritt: 0, neueLeads: 0, dealsRot: 0, dealsGelb: 3 })).toEqual([]);
    expect(salesTop3(null)).toEqual([]);
  });
});

describe('4 · Einmal am Tag anbieten', () => {
  const basis = { bereich: 'business' as const, heute: '2026-12-22', stunde: 7, ablaeufe: [] as { art: string; startTag: string; zustand: string }[] };
  it('morgens ja, nachmittags/nachts nein', () => {
    expect(morgenAnbieten(basis)).toBe(true);
    expect(morgenAnbieten({ ...basis, stunde: 12 })).toBe(false);
    expect(morgenAnbieten({ ...basis, stunde: 2 })).toBe(false);
  });
  it('heute schon gestartet (egal wie beendet) → nein; gestern oder im anderen Bereich → ja', () => {
    expect(morgenAnbieten({ ...basis, ablaeufe: [{ art: 'morgen', startTag: '2026-12-22', zustand: 'abgebrochen' }] })).toBe(false);
    expect(morgenAnbieten({ ...basis, ablaeufe: [{ art: 'morgen', startTag: '2026-12-21', zustand: 'fertig' }] })).toBe(true);
    expect(morgenAnbieten({ ...basis, ablaeufe: [{ art: 'morgen-privat', startTag: '2026-12-22', zustand: 'fertig' }] })).toBe(true);
    expect(morgenAnbieten({ ...basis, bereich: 'privat', ablaeufe: [{ art: 'morgen-privat', startTag: '2026-12-22', zustand: 'fertig' }] })).toBe(false);
  });
  it('nicht aufdrängen: läuft schon ein Ablauf oder „Heute nicht“ → nein', () => {
    expect(morgenAnbieten({ ...basis, ablaeufe: [{ art: 'power-hour', startTag: '2026-12-22', zustand: 'laeuft' }] })).toBe(false);
    expect(morgenAnbieten({ ...basis, neinAm: '2026-12-22' })).toBe(false);
    expect(morgenAnbieten({ ...basis, neinAm: '2026-12-21' })).toBe(true);
  });
});

describe('5 · Per Satz', () => {
  it('„Guten Morgen“ startet die Art des Modus — der Satz wählt nie den Bereich', () => {
    for (const satz of ['Guten Morgen', 'Guten Morgen, Manni!', 'Moin', 'Starte die Morgenrunde', 'Morgen mit Manni', 'Hey Manni, guten Morgen']) {
      expect(befehlErkennen(satz, 'business'), satz).toEqual({ art: 'morgen' });
      expect(befehlErkennen(satz, 'privat'), satz).toEqual({ art: 'morgen-privat' });
    }
  });
  it('„morgen“ als Zeitangabe oder Frage startet nie', () => {
    for (const satz of ['Was ist morgen?', 'Morgen Power Hour', 'Guten Morgen, wie lief gestern', 'Morgen', 'Guten Morgen, keine Runde heute', 'Plane morgen die Woche']) {
      expect(befehlErkennen(satz, 'business'), satz).toBeNull();
    }
  });
  it('Liste und Katalog kennen den Morgen; Tag starten bleibt die eigene Art', () => {
    expect(BEFEHL_ARTEN.business.find(a => a.art === 'morgen')?.satz).toBe('Guten Morgen');
    expect(BEFEHL_ARTEN.privat.find(a => a.art === 'morgen-privat')?.satz).toBe('Guten Morgen');
    expect(BEFEHLS_KATALOG.find(b => b.id === 'morgen')).toMatchObject({ runde: 'morgen', wirkung: 'runde' });
    expect(befehlErkennen('Tag starten', 'business')).toEqual({ art: 'tag-starten' });
  });
});
