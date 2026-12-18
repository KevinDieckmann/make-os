// ─── Manni: Heute, Aufgaben und Projekte, Inbox (18.12., Vision Control, Paket A5b) ─────────────────────────────────────────────────────────
// Hält fest: inbox_lage trägt nie Betreff/Absender/Nummer (nur neutrale Kennungen) · Sicht X bekommt nichts aus Y (Inbox, Ablauf) · die Abläufe
// „Tag starten“ und „Inbox-Durchgang“ wirken über die vorhandenen Schreibwege und nach fremdem Text nur als Karte · Antworten nur als Karte ·
// Projekt-Baum und Umhängen rein · Werkzeuge mit Vertrag, in der Wahl und auf der Bühne. Erfundene Daten, kein Netz, kein Modell.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Gespraech } from '@/lib/inbox/strom';
import type { TasksState } from '@/types/tasks';

const mocks = vi.hoisted(() => ({
  strom: {} as Record<string, Gespraech[]>,
  aktion: vi.fn(async (_p: string, _id: string, aktion: string) => ({ text: `ok ${aktion}` })),
  karte: vi.fn(async (_b: string, _g: string, _k: unknown, z: { meldung: (v: string) => string }) => ({ ok: true as const, schritt: 'wartet_ja' as const, vorschlagId: 'v-karte', meldung: z.meldung('v-karte') })),
  festlegen: vi.fn(async (_p: string, o: { bereich: string; ids: string[] | null }) => ({ ok: true as const, block: { festgelegt: { zeilen: (o.ids ?? []).map(id => ({ id, erledigt: false })) } } })),
  mail: vi.fn(async () => ({ art: 'braucht_freigabe', vorschlagId: 'v-mail', meldung: 'Karte' })),
}));

vi.mock('@/lib/inbox/strom-server', () => ({
  stromFuer: async (_p: string, o: { space: string }) => ({ gespraeche: mocks.strom[o.space] ?? [], postfaecher: [{ id: 'pf' }], bereiche: [{ id: o.space, name: o.space === 'privat' ? 'Privat' : 'Business' }] }),
}));
vi.mock('@/lib/inbox/aktionen', () => ({ aktionAusfuehren: mocks.aktion }));
vi.mock('@/lib/ablauf/zug-karte-bereich', () => ({ zugAlsKarteIm: mocks.karte }));
vi.mock('@/lib/zugang/haushalt-inhaber', () => ({ personImHaushaltDesInhabers: async (p: string) => p === 'anna' }));
vi.mock('@/lib/manni/mail-entwurf', async orig => {
  const echt = await orig<typeof import('@/lib/manni/mail-entwurf')>();
  return { ...echt, MAIL_WERKZEUGE: { [echt.MAIL_WERKZEUG]: { gruppe: 'inbox', lauf: mocks.mail } } };
});
vi.mock('@/lib/heute/top3-server', () => ({
  tagesDaten: async (_p: string, _j: Date, bereiche: string[]) => ({
    tag: '2026-12-18',
    bloecke: Object.fromEntries(bereiche.map(b => [b, { bereich: b, vorschlag: [{ id: `t-${b}-1`, quadrant: 'q1', kritisch: true, grund: 'überfällig', erledigt: false }], festgelegt: null, auswahl: [], stand: 's' }])),
    zahlen: Object.fromEntries(bereiche.map(b => [b, { ueberfaellig: 1, heuteFaellig: 2, kritisch: 1 }])),
  }),
  top3Festlegen: mocks.festlegen,
}));

import { arbeitsliste, gespraechHandle, inboxZeile, INBOX_WERKZEUGE } from '@/lib/manni/inbox-werkzeuge';
import { top3ZeileText } from '@/lib/manni/heute-werkzeuge';
import { anOrtVerschieben, fehlendeListen, projektBaum } from '@/lib/manni/projekt-werkzeuge';
import { INBOX_DURCHGANG, durchgangAuswahl } from '@/lib/ablauf/arten/inbox-durchgang';
import { INBOX_DURCHGANG_PRIVAT } from '@/lib/ablauf/arten/inbox-durchgang-privat';
import { TAG_STARTEN, top3Eingabe } from '@/lib/ablauf/arten/tag-starten';
import { TAG_STARTEN_PRIVAT } from '@/lib/ablauf/arten/tag-starten-privat';
import { ablaufArt } from '@/lib/ablauf/arten';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { MANNI_BEREICHE, manniWerkzeugWahl } from '@/lib/manni/werkzeug-wahl';
import { BUEHNEN_DATENSATZ } from '@/lib/manni/buehne-datensatz';

const g = (id: string, mehr: Partial<Gespraech> = {}): Gespraech => ({
  id, quelle: 'gmail', postfachId: 'pf', bereich: null, betreff: `GEHEIM-BETREFF-${id}`, gegenueber: { name: 'GEHEIM-NAME', email: 'geheim@example.invalid' } as never,
  anzahl: 2, am: '2026-12-15T10:00:00Z', ausschnitt: 'GEHEIM-AUSSCHNITT', vonUns: false, ungelesen: true, offen: true, anhaenge: 0, fach: 'antworten',
  absender: 'geheim@example.invalid', juengste: 'm1', nachrichten: ['m1'], inArbeit: true, ...mehr,
} as Gespraech);
const GEHEIM = /GEHEIM|example\.invalid|\+49|4915/;
const k = (mehr: Record<string, unknown> = {}) => ({ person: 'anna', haushalt: 'haus', heute: '2026-12-18', jetzt: '2026-12-18T08:00:00Z', ...mehr });
const ablauf = (art: { art: string; bereich: string }, a: { schritte: { id: string; titel: string }[]; daten: Record<string, unknown> }, stelle = 0) => ({
  id: 'ab-1', art: art.art, bereich: art.bereich, person: 'anna', titel: 't', zustand: 'laeuft', stelle, daten: a.daten, start: '', geaendert: '',
  schritte: a.schritte.map((s, i) => ({ ...s, zustand: i === stelle ? 'laeuft' : 'offen' })),
}) as never;

beforeEach(() => {
  mocks.strom = {
    business: [g('b-1'), g('b-2', { fach: 'info' }), g('b-3', { fach: 'warten', nachfassen: true, wartetAufUns: undefined }), g('wa~pf~4915100000000', { quelle: 'whatsapp', fach: 'termine' })],
    privat: [g('p-1')],
  };
  mocks.aktion.mockClear(); mocks.karte.mockClear(); mocks.festlegen.mockClear(); mocks.mail.mockClear();
});

describe('rein', () => {
  it('inboxZeile: nur neutrale Kennung, nie Betreff, Absender oder Nummer', () => {
    for (const x of mocks.strom.business) {
      const z = inboxZeile(x, '2026-12-18');
      expect(z).not.toMatch(GEHEIM);
      expect(z.startsWith(gespraechHandle(x.id))).toBe(true);
    }
    expect(gespraechHandle('wa~pf~4915100000000')).toMatch(/^ig-[0-9a-f]{16}$/);
  });
  it('Arbeitsliste: Antworten zuerst, Info bleibt im Durchgang draußen, Warten nur mit nachfassen', () => {
    expect(arbeitsliste(mocks.strom.business)[0].id).toBe('b-1');
    expect(durchgangAuswahl(mocks.strom.business, arbeitsliste).map(x => x.id)).toEqual(['b-1', 'wa~pf~4915100000000', 'b-3']);
  });
  it('top3ZeileText trägt Kennung und Quadrant; top3Eingabe nimmt 1–3 Kennungen', () => {
    expect(top3ZeileText({ id: 't1', titel: 'X', bereich: 'business', quadrant: 'q1', kritisch: true, grund: 'g', erledigt: false } as never)).toContain('aufgabe=t1');
    expect(top3Eingabe(['aufgabe=a', 'b'])).toEqual({ ok: true, ids: ['a', 'b'] });
    expect(top3Eingabe(['a', 'b', 'c', 'd']).ok).toBe(false);
    expect(top3Eingabe([]).ok).toBe(false);
  });
  it('Projekt-Baum, Umhängen (Teilbaum folgt) und fehlende Listen', () => {
    const t = (id: string, mehr: Record<string, unknown> = {}) => ({ id, title: id, status: 'todo', projectId: 'p1', createdAt: '', updatedAt: '', ...mehr });
    const state = { tasks: [t('a'), t('b', { parentId: 'a' }), t('c', { projectId: 'p2' })], projects: [{ id: 'p1', title: 'P1', spaceId: 'kdc' }, { id: 'p2', title: 'P2', spaceId: 'kdc' }], listen: [] } as unknown as TasksState;
    const baum = projektBaum(state, 'p1').join('\n');
    expect(baum).toContain('a'); expect(baum).toContain('b');
    const r = anOrtVerschieben(state, 'a', { projekt: 'p2', liste: null, space: 'kdc' }, '2026-12-18T08:00:00Z');
    expect('state' in r).toBe(true);
    if ('state' in r) expect(r.state.tasks.filter(x => x.projectId === 'p2').map(x => x.id).sort()).toEqual(['a', 'b', 'c']);
    expect(fehlendeListen([{ titel: 'Offen' }] as never, ['offen', 'Neu'])).toEqual(['Neu']);
  });
});

describe('inbox_lage / inbox_aktion: Sicht X bekommt nichts aus Y', () => {
  const lage = INBOX_WERKZEUGE.inbox_lage.lauf;
  it('Business sieht nur Business-Kennungen, ohne Text Dritter', async () => {
    const r = JSON.stringify(await lage({}, '', 'anna', { sicht: 'business' } as never));
    expect(r).toContain(gespraechHandle('b-1'));
    expect(r).not.toContain(gespraechHandle('p-1'));
    expect(r).not.toMatch(GEHEIM);
  });
  it('ohne Sicht, ohne Person → abgelehnt', async () => {
    expect(JSON.stringify(await lage({}, '', 'anna', {} as never))).toMatch(/keiner gesetzt/);
    expect(JSON.stringify(await lage({}, '', undefined, { sicht: 'business' } as never))).toMatch(/angemeldete Person/);
  });
  it('Handgriff auf ein Gespräch der anderen Sicht wirkt nie', async () => {
    const r = JSON.stringify(await INBOX_WERKZEUGE.inbox_aktion.lauf({ aktion: 'erledigt', gespraech: gespraechHandle('p-1') }, '', 'anna', { sicht: 'business' } as never));
    expect(mocks.aktion).not.toHaveBeenCalled();
    expect(r).not.toMatch(GEHEIM);
  });
  it('Handgriff in der eigenen Sicht geht über aktionAusfuehren; fremder Haushalt nie', async () => {
    await INBOX_WERKZEUGE.inbox_aktion.lauf({ aktion: 'erledigt', gespraech: gespraechHandle('b-1') }, '', 'anna', { sicht: 'business' } as never);
    expect(mocks.aktion).toHaveBeenCalledWith('anna', 'b-1', 'erledigt', {}, expect.anything());
    mocks.aktion.mockClear();
    await INBOX_WERKZEUGE.inbox_aktion.lauf({ aktion: 'erledigt', gespraech: gespraechHandle('b-1') }, '', 'fremd', { sicht: 'business' } as never);
    expect(mocks.aktion).not.toHaveBeenCalled();
  });
});

describe('Ablauf „Inbox-Durchgang“', () => {
  it('ist eingetragen, je Bereich eigene Art', () => {
    expect(ablaufArt('inbox-durchgang')?.bereich).toBe('business');
    expect(ablaufArt('inbox-durchgang-privat')?.bereich).toBe('privat');
  });
  it('friert nur neutrale Kennungen ein, nur aus der eigenen Sicht', async () => {
    const a = await INBOX_DURCHGANG.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: '2026-12-18', jetzt: '', eingabe: {} } as never);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(JSON.stringify(a)).not.toMatch(GEHEIM);
    expect(JSON.stringify(a)).not.toContain(gespraechHandle('p-1'));
    expect(a.schritte.at(-1)?.id).toBe('abschluss');
    const p = await INBOX_DURCHGANG_PRIVAT.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'privat', heute: '2026-12-18', jetzt: '', eingabe: {} } as never);
    expect(p.ok && JSON.stringify(p).includes(gespraechHandle('p-1')) && !JSON.stringify(p).includes(gespraechHandle('b-1'))).toBe(true);
  });
  it('erledigt wirkt im eigenen Gespräch, nach fremdem Text nur als Karte; Lage ohne Text Dritter', async () => {
    const a = await INBOX_DURCHGANG.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: '2026-12-18', jetzt: '', eingabe: {} } as never);
    if (!a.ok) throw new Error('kein Start');
    const ab = ablauf(INBOX_DURCHGANG, a);
    const lage = await INBOX_DURCHGANG.lage!(ab, k());
    expect(lage.ok && lage.text).toBeTruthy();
    expect(JSON.stringify(lage)).not.toMatch(/GEHEIM|example\.invalid|<fremde_daten/);
    const z = await INBOX_DURCHGANG.weiter(ab, { aktion: 'erledigt' } as never, k());
    expect(z.ok && z.schritt).toBe('fertig');
    expect(mocks.aktion).toHaveBeenCalledWith('anna', 'b-1', 'erledigt', {}, expect.anything());
    mocks.aktion.mockClear();
    const kz = await INBOX_DURCHGANG.weiter(ab, { aktion: 'erledigt' } as never, k({ fremdGelesen: true }));
    expect(kz.ok && kz.schritt).toBe('wartet_ja');
    expect(mocks.aktion).not.toHaveBeenCalled();
    expect(mocks.karte.mock.calls[0][0]).toBe('business');
  });
  it('antworten legt nur eine Karte (nie gesendet); WhatsApp nie', async () => {
    const a = await INBOX_DURCHGANG.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: '2026-12-18', jetzt: '', eingabe: {} } as never);
    if (!a.ok) throw new Error('kein Start');
    const z = await INBOX_DURCHGANG.weiter(ablauf(INBOX_DURCHGANG, a), { aktion: 'antworten', hinweis: 'Danke, passt.' } as never, k());
    expect(z.ok && z.schritt).toBe('wartet_ja');
    expect(z.ok && z.meldung).toMatch(/NICHT GESENDET/);
    const wa = await INBOX_DURCHGANG.weiter(ablauf(INBOX_DURCHGANG, a, 1), { aktion: 'antworten', hinweis: 'x' } as never, k());
    expect(wa.ok).toBe(false);
    expect(mocks.mail).toHaveBeenCalledTimes(1);
  });
  it('falsche Gegenprobe ändert nichts', async () => {
    const a = await INBOX_DURCHGANG.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: '2026-12-18', jetzt: '', eingabe: {} } as never);
    if (!a.ok) throw new Error('kein Start');
    const z = await INBOX_DURCHGANG.weiter(ablauf(INBOX_DURCHGANG, a), { aktion: 'erledigt', gespraech: gespraechHandle('p-1') } as never, k());
    expect(z.ok).toBe(false);
    expect(mocks.aktion).not.toHaveBeenCalled();
  });
});

describe('Ablauf „Tag starten“', () => {
  it('eingetragen je Bereich; Top 3 über top3Festlegen im eigenen Bereich, nach fremdem Text Karte', async () => {
    expect(ablaufArt('tag-starten')?.bereich).toBe('business');
    expect(ablaufArt('tag-starten-privat')?.bereich).toBe('privat');
    const a = await TAG_STARTEN_PRIVAT.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'privat', heute: '2026-12-18', jetzt: '', eingabe: {} } as never);
    if (!a.ok) throw new Error('kein Start');
    expect(a.schritte.map(s => s.id)).toEqual(['briefing', 'top3', 'inbox', 'abschluss']);
    const ab = ablauf(TAG_STARTEN_PRIVAT, a, 1);
    const z = await TAG_STARTEN_PRIVAT.weiter(ab, { aktion: 'uebernehmen' } as never, k());
    expect(z.ok && z.schritt).toBe('fertig');
    expect(mocks.festlegen).toHaveBeenCalledWith('anna', { bereich: 'privat', ids: ['t-privat-1'] });
    mocks.festlegen.mockClear();
    const kz = await TAG_STARTEN_PRIVAT.weiter(ab, { aktion: 'festlegen', aufgaben: ['x1'] } as never, k({ fremdGelesen: true }));
    expect(kz.ok && kz.schritt).toBe('wartet_ja');
    expect(mocks.festlegen).not.toHaveBeenCalled();
    expect(mocks.karte.mock.calls[0][0]).toBe('privat');
  });
  it('Lage der Top 3 ohne Titel', async () => {
    const a = await TAG_STARTEN.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: '2026-12-18', jetzt: '', eingabe: {} } as never);
    if (!a.ok) throw new Error('kein Start');
    const l = await TAG_STARTEN.lage!(ablauf(TAG_STARTEN, a, 1), k());
    expect(l.ok && l.text).toContain('aufgabe=t-business-1');
  });
});

describe('Verdrahtung', () => {
  it('Verträge', () => {
    expect(EINORDNUNG.inbox_lage).toMatchObject({ rechte: 'lesen' });
    expect(EINORDNUNG.inbox_lage.fremd).toBeUndefined();
    for (const n of ['top3_festlegen', 'aufgabe_verschieben', 'projekt_anlegen', 'inbox_aktion']) expect(EINORDNUNG[n], n).toMatchObject({ rechte: 'intern' });
    for (const n of ['heute_lage', 'projekt_struktur']) expect(EINORDNUNG[n], n).toMatchObject({ rechte: 'lesen', fremd: 'aufgaben' });
  });
  it('Werkzeug-Wahl: höchstens 20, Heute/Inbox/Projekt werden getroffen', () => {
    for (const b of MANNI_BEREICHE) expect(b.werkzeuge.length, b.id).toBeLessThanOrEqual(20);
    const alle = new Set(MANNI_BEREICHE.flatMap(b => b.werkzeuge).concat(['an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit']));
    expect(manniWerkzeugWahl({ text: 'Was sind meine Top 3 heute?', verfuegbar: alle, modus: 'privat' }).namen).toContain('heute_lage');
    expect(manniWerkzeugWahl({ text: 'Wie sieht die Inbox aus?', verfuegbar: alle, modus: 'business' }).namen).toContain('inbox_lage');
    expect(manniWerkzeugWahl({ text: 'Häng die Aufgabe ins Projekt Website um', verfuegbar: alle }).namen).toContain('aufgabe_verschieben');
    expect(manniWerkzeugWahl({ text: 'Lass uns den Inbox-Durchgang machen', verfuegbar: alle }).namen).toContain('ablauf_starten');
  });
  it('Bühne: Gespräch öffnet nur Mail mit Auswahl, WhatsApp ohne Kennung in der Adresse', () => {
    const d = BUEHNEN_DATENSATZ.gespraech;
    expect(d.weg({ kennung: 'ig-0', titel: '', offen: 'm-1' } as never)).toBe('/os/inbox?offen=m-1&g=ig-0');
    expect(d.weg({ kennung: 'ig-0', titel: '' } as never)).toBe('/os/inbox?g=ig-0');
  });
});
