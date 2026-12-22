// Wächter Paket A1 „Mail ganz“ (22.12., MANNI_5X_PLAN.md): Manni sucht Mails und liest einen Faden ganz — gekapselt, nur in der Sicht der Person.
// Hält fest: Person X sieht nie Mails von Y · ein Privat-Postfach erscheint nie in der Sicht Business · Art.-18-Gespräche fehlen (gezählt, nie genannt)
// · Text Dritter steht nur im fremd()-Block · kein Versand und kein Ablegen ohne Karte · lange Fäden in Teilen, nie gekürzt.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Gespraech } from '@/lib/inbox/strom';
import type { NachrichtAnsicht } from '@/lib/inbox/gespraech-server';

const mocks = vi.hoisted(() => ({
  // Person → Sicht → Gespräche (die EINE Filterstelle `stromFuer` ist hier nachgebaut: nie die Post einer anderen Person).
  strom: {} as Record<string, Record<string, Gespraech[]>>,
  faden: {} as Record<string, NachrichtAnsicht[]>,
  lesen: vi.fn(),
  ablegen: vi.fn(async (_req: Request) => new Response(JSON.stringify({ ok: true }), { status: 200 })),
  senden: vi.fn(async () => { throw new Error('darf nie senden'); }),
}));

vi.mock('@/lib/inbox/strom-server', () => ({
  stromFuer: async (p: string, o?: { space?: string }) => {
    const je = mocks.strom[p] ?? {};
    const gespraeche = o?.space ? je[o.space] ?? [] : Object.values(je).flat();
    return { gespraeche, postfaecher: [{ id: 'pf' }], bereiche: [], lage: [], zoe: { text: '' } };
  },
}));
vi.mock('@/lib/inbox/gespraech-server', () => ({
  gespraechLesen: async (p: string, id: string) => {
    mocks.lesen(p, id);
    const alle = Object.values(mocks.strom[p] ?? {}).flat();
    const g = alle.find(x => x.id === id);
    if (!g) return null;
    return { gespraech: g, nachrichten: mocks.faden[id] ?? [], kontext: { deals: [], ...(g.zuordnung ? { kontakt: { id: g.zuordnung.kontaktId, name: g.zuordnung.name, ...(g.zuordnung.sperre ? { sperre: g.zuordnung.sperre } : {}) } } : {}) }, vorschlaege: [], antwort: {} };
  },
}));
vi.mock('@/app/api/inbox/ablegen/route', () => ({ POST: mocks.ablegen }));
vi.mock('@/lib/inbox/senden-server', () => ({ inboxSenden: mocks.senden }));
vi.mock('@/lib/zugang/haushalt-inhaber', () => ({ personImHaushaltDesInhabers: async (p: string) => p === 'anna' || p === 'bert' }));

import {
  anhangListe, fadenTeile, gespraechHandle, INBOX_REGISTER, INBOX_WERKZEUGE, INBOX_WERKZEUG_DEFS, mailsFiltern, manniDarfGespraech, zeitraumAb,
} from '@/lib/manni/inbox-werkzeuge';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { MANNI_BEREICHE, MANNI_KERN, MANNI_BUEHNE, manniWerkzeugWahl } from '@/lib/manni/werkzeug-wahl';
import { WERKZEUG_WORTE } from '@/lib/manni/werkzeug-worte';
import { postfachFuerManni } from '@/lib/inbox/manni-sicht';

const g = (id: string, mehr: Partial<Gespraech> = {}): Gespraech => ({
  id, quelle: 'gmail', postfachId: 'pf', bereich: null, betreff: `BETREFF-${id}`, gegenueber: { name: `NAME-${id}`, email: `${id}@beispiel.invalid` } as never,
  anzahl: 2, am: '2026-12-22T09:00:00Z', ausschnitt: `AUSSCHNITT-${id}`, vonUns: false, ungelesen: true, offen: true, anhaenge: 1, fach: 'antworten',
  absender: `${id}@beispiel.invalid`, juengste: `${id}-m2`, nachrichten: [`${id}-m1`, `${id}-m2`], inArbeit: true, ...mehr,
} as Gespraech);
const n = (id: string, am: string, text: string, mehr: Partial<NachrichtAnsicht> = {}): NachrichtAnsicht => ({
  id, am, von: { email: 'absender@beispiel.invalid', name: 'Herr Muster' }, an: [{ email: 'wir@beispiel.invalid' }], cc: [], betreff: 'Angebot', text, vonUns: false, ungelesen: false, anhaenge: [], ...mehr,
});
const sicht = (s: 'business' | 'privat') => ({ sicht: s }) as never;
const suchen = INBOX_WERKZEUGE.mails_suchen.lauf;
const faden = INBOX_WERKZEUGE.mail_faden_lesen.lauf;
const aktion = INBOX_WERKZEUGE.inbox_aktion.lauf;
const text = (r: unknown) => JSON.stringify(r);
const meldung = (r: unknown) => String((r as { meldung?: string }).meldung ?? r);

beforeEach(() => {
  mocks.strom = {
    anna: {
      business: [
        g('a-b1', { zuordnung: { kontaktId: 'c-0000aaaa', name: 'Herr Muster', firma: 'Beispiel GmbH', firmaId: 'f-beispiel', dealId: 'd-1' } as never }),
        g('a-b2', { am: '2026-12-21T09:00:00Z', vonUns: true, fach: 'warten' }),
        g('a-art18', { zuordnung: { kontaktId: 'c-0000bbbb', name: 'Gesperrt', sperre: 'eingeschraenkt' } as never }),
        g('a-info', { fach: 'info', inArbeit: true, am: '2026-12-10T09:00:00Z' }),
      ],
      privat: [g('a-p1', { betreff: 'BETREFF-privat-urlaub' })],
    },
    bert: { business: [g('b-b1', { betreff: 'BETREFF-bert-angebot' })] },
  };
  mocks.faden = {
    'a-b1': [
      n('a-b1-m1', '2026-12-20T08:00:00Z', 'Erste Nachricht mit Link /kunde/kl-0123456789abcdef01234567#t=GEHEIMESTOKEN', { anhaenge: [{ teil: '1.2', name: 'angebot.pdf', typ: 'application/pdf', groesse: 20480 }, { teil: '1.3', name: 'logo.png', typ: 'image/png', groesse: 100, eingebettet: true }] }),
      n('a-b1-m2', '2026-12-22T09:00:00Z', 'Zweite Nachricht', { anhaenge: [{ teil: '2', name: 'vertrag.pdf', typ: 'application/pdf', groesse: 40960 }] }),
    ],
  };
  mocks.lesen.mockClear(); mocks.ablegen.mockClear(); mocks.senden.mockClear();
});

describe('rein', () => {
  it('Zeitraum: heute, gestern, Woche, Monat (Berliner Tag)', () => {
    expect(zeitraumAb('heute', '2026-12-22')).toBe('2026-12-22');
    expect(zeitraumAb('gestern', '2026-12-22')).toBe('2026-12-21');
    expect(zeitraumAb('woche', '2026-12-22')).toBe('2026-12-16');
    expect(zeitraumAb('monat', '2026-12-22')).toBe('2026-11-22');
  });
  it('mailsFiltern: Kontakt, Firma, Zeitraum, Eingang, offen — Art. 18 und Geblocktes fallen immer heraus', () => {
    const liste = mocks.strom.anna.business;
    expect(mailsFiltern(liste, { kontakt: 'c-0000aaaa' }, '2026-12-22').treffer.map(x => x.id)).toEqual(['a-b1']);
    expect(mailsFiltern(liste, { firma: 'beispiel gmbh' }, '2026-12-22').treffer.map(x => x.id)).toEqual(['a-b1']);
    expect(mailsFiltern(liste, { firma: 'f-beispiel' }, '2026-12-22').treffer.map(x => x.id)).toEqual(['a-b1']);
    const heute = mailsFiltern(liste, { zeitraum: 'heute', eingang: true }, '2026-12-22');
    expect(heute.treffer.map(x => x.id)).toEqual(['a-b1']);
    expect(heute.ausgeblendet).toBe(1);
    expect(mailsFiltern(liste, { zeitraum: 'gestern' }, '2026-12-22').treffer.map(x => x.id)).toEqual(['a-b2']);
    expect(mailsFiltern(liste, { offen: true }, '2026-12-22').treffer.map(x => x.id)).not.toContain('a-info');
    expect(mailsFiltern(liste, { suche: 'gesperrt' }, '2026-12-22')).toEqual({ treffer: [], ausgeblendet: 1 });
    expect(manniDarfGespraech(liste[2])).toBe(false);
    expect(manniDarfGespraech(g('x', { fach: 'geblockt' }))).toBe(false);
  });
  it('anhangListe: nummeriert, älteste zuerst, eingebettete Bilder nie', () => {
    const l = anhangListe(mocks.faden['a-b1']);
    expect(l.map(a => [a.nr, a.name, a.teil])).toEqual([[1, 'angebot.pdf', '1.2'], [2, 'vertrag.pdf', '2']]);
  });
  it('fadenTeile: Teil 1 = die jüngsten Nachrichten, nichts geht verloren, nie gekürzt', () => {
    const lang = Array.from({ length: 6 }, (_, i) => n(`m${i}`, `2026-12-${10 + i}T08:00:00Z`, `TEXT${i} ${'x'.repeat(9_000)}`));
    const teile = fadenTeile(lang, 20_000);
    expect(teile.length).toBeGreaterThan(1);
    expect(teile[0]).toContain('TEXT5');
    expect(teile[teile.length - 1]).toContain('TEXT0');
    for (let i = 0; i < 6; i++) expect(teile.join('\n').split(`TEXT${i} `).length - 1).toBe(1);
    for (const t of teile) expect(t.length).toBeLessThanOrEqual(20_000);
    // Eine einzelne Nachricht über der Grenze → Stücke, zusammen der ganze Text.
    const riesig = fadenTeile([n('r', '2026-12-01T08:00:00Z', 'y'.repeat(50_000))], 20_000);
    expect(riesig.join('').split('y').length - 1).toBe(50_000);
    expect(riesig[0]).toMatch(/Stück \d von \d/);
  });
});

describe('mails_suchen: Sicht X bekommt nichts aus Y', () => {
  it('Person X sieht nie die Mails von Y', async () => {
    const a = text(await suchen({ suche: 'betreff' }, '', 'anna', sicht('business')));
    expect(a).toContain(gespraechHandle('a-b1'));
    expect(a).not.toContain('bert');
    expect(a).not.toContain(gespraechHandle('b-b1'));
    const b = text(await suchen({ suche: 'betreff' }, '', 'bert', sicht('business')));
    expect(b).toContain(gespraechHandle('b-b1'));
    expect(b).not.toContain(gespraechHandle('a-b1'));
    expect(text(await suchen({ suche: 'betreff' }, '', 'fremd', sicht('business')))).toMatch(/Haushalt des Inhabers/);
  });
  it('Privat-Postfach erscheint nie in der Sicht Business (und umgekehrt)', async () => {
    const r = text(await suchen({ suche: 'privat-urlaub' }, '', 'anna', sicht('business')));
    expect(r).not.toContain(gespraechHandle('a-p1'));
    expect(r).not.toContain('urlaub');
    const p = text(await suchen({ suche: 'betreff' }, '', 'anna', sicht('privat')));
    expect(p).toContain(gespraechHandle('a-p1'));
    expect(p).not.toContain(gespraechHandle('a-b1'));
  });
  it('ohne Sicht nichts; Kontakt-Kennung nur im Business', async () => {
    expect(text(await suchen({ suche: 'x' }, '', 'anna', {} as never))).toMatch(/keiner gesetzt/);
    expect(text(await suchen({ kontakt: 'c-0000aaaa' }, '', 'anna', sicht('privat')))).toMatch(/Business/);
  });
  it('Art. 18 fehlt ganz — nur gezählt, nie genannt', async () => {
    // 23.12.: die Beispielmails liegen am 22.12. — „heute“ hängt am Kalender, also Uhr festhalten (sonst wird der Test mit jedem Tag rot).
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
    let r: string;
    try { r = text(await suchen({ zeitraum: 'heute' }, '', 'anna', sicht('business'))); } finally { vi.useRealTimers(); }
    expect(r).not.toContain(gespraechHandle('a-art18'));
    expect(r).not.toContain('Gesperrt');
    expect(r).toMatch(/1 wegen eingeschränkter Verarbeitung/);
  });
  it('Text Dritter steht NUR im fremd()-Block; die Kopfzeile trägt nur Zahlen', async () => {
    const m = meldung(await suchen({ kontakt: 'c-0000aaaa' }, '', 'anna', sicht('business')));
    const [kopf] = m.split('\n');
    expect(kopf).not.toMatch(/BETREFF|NAME-|AUSSCHNITT|Muster/);
    const block = m.slice(m.indexOf('<fremde_daten'), m.indexOf('</fremde_daten>'));
    expect(block).toContain('BETREFF-a-b1');
    expect(m.replace(block, '')).not.toMatch(/BETREFF-a-b1|AUSSCHNITT/);
  });
});

describe('mail_faden_lesen', () => {
  it('liest den Faden ganz, gekapselt, mit Anhang-Liste und Quelle — Tokens geschwärzt', async () => {
    const m = meldung(await faden({ gespraech: gespraechHandle('a-b1') }, '', 'anna', sicht('business')));
    const [kopf] = m.split('\n');
    expect(kopf).toContain(gespraechHandle('a-b1'));
    expect(kopf).toMatch(/2 Nachrichten.*2 Anhänge/);
    expect(kopf).not.toMatch(/Muster|angebot\.pdf|Erste Nachricht/);
    expect(m).toMatch(/<fremde_daten quelle="postfach">[\s\S]*#1 angebot\.pdf[\s\S]*Erste Nachricht[\s\S]*#2 vertrag\.pdf[\s\S]*Zweite Nachricht[\s\S]*<\/fremde_daten>/);
    expect(m).not.toContain('GEHEIMESTOKEN');
    expect(m).not.toContain('logo.png');
  });
  it('Gespräch einer anderen Person oder der anderen Sicht: nie gelesen', async () => {
    expect(text(await faden({ gespraech: gespraechHandle('b-b1') }, '', 'anna', sicht('business')))).toMatch(/nicht_gefunden/);
    expect(text(await faden({ gespraech: gespraechHandle('a-p1') }, '', 'anna', sicht('business')))).toMatch(/nicht_gefunden/);
    expect(mocks.lesen).not.toHaveBeenCalled();
  });
  it('Art. 18: abgelehnt, ohne zu lesen', async () => {
    const r = text(await faden({ gespraech: gespraechHandle('a-art18') }, '', 'anna', sicht('business')));
    expect(r).toMatch(/Art\. 18/);
    expect(r).not.toContain('Gesperrt');
    expect(mocks.lesen).not.toHaveBeenCalled();
  });
});

describe('Anhang ablegen — nur als Karte, nur am Bezug des Gesprächs', () => {
  it('Register: ablegen ist immer Karte; Lese-Werkzeuge frei und gekapselt', () => {
    expect(INBOX_REGISTER.inbox_aktion.risikoFuer!({ aktion: 'ablegen', ablage: 'kontakt', anhang: 1 })).toBe('freigabe');
    expect(INBOX_REGISTER.mails_suchen.risiko).toBe('frei');
    for (const w of ['mails_suchen', 'mail_faden_lesen']) expect(EINORDNUNG[w], w).toMatchObject({ rechte: 'lesen', fremd: 'postfach', gekapselt: true });
  });
  it('nach dem Ja: Anhang #2 an den Kontakt DIESES Gesprächs (Teil aus dem Faden, nie vom Modell)', async () => {
    const r = await aktion({ aktion: 'ablegen', gespraech: gespraechHandle('a-b1'), anhang: 2, ablage: 'kontakt' }, '', 'anna', { sicht: 'business', vorschlagId: 'v-1' } as never);
    expect(text(r)).toMatch(/Anhang #2/);
    const body = JSON.parse(await (mocks.ablegen.mock.calls[0][0] as Request).text());
    expect(body).toMatchObject({ gespraech: 'a-b1', nachricht: 'a-b1-m2', teil: '2', ziel: { art: 'crm', kontaktId: 'c-0000aaaa' }, anfrageId: 'inbox-ablegen-v-1' });
  });
  it('CRM-Ablage nie im Modus Privat, nie ohne Anhang, nie bei Art. 18, unbekannte Nummer → nichts', async () => {
    expect(text(await aktion({ aktion: 'ablegen', gespraech: gespraechHandle('a-p1'), anhang: 1, ablage: 'firma' }, '', 'anna', sicht('privat')))).toMatch(/Business/);
    expect(text(await aktion({ aktion: 'ablegen', gespraech: gespraechHandle('a-b1'), ablage: 'deal' }, '', 'anna', sicht('business')))).toMatch(/ANHANG/);
    expect(text(await aktion({ aktion: 'ablegen', gespraech: gespraechHandle('a-art18'), anhang: 1, ablage: 'kontakt' }, '', 'anna', sicht('business')))).toMatch(/Art\. 18/);
    expect(text(await aktion({ aktion: 'ablegen', gespraech: gespraechHandle('a-b1'), anhang: 9, ablage: 'kontakt' }, '', 'anna', sicht('business')))).toMatch(/keinen Anhang #9/);
    expect(mocks.ablegen).not.toHaveBeenCalled();
  });
  it('kein Versand: Lesen und Ablegen rufen nie die Sende-Stelle', async () => {
    await suchen({ offen: true }, '', 'anna', sicht('business'));
    await faden({ gespraech: gespraechHandle('a-b1') }, '', 'anna', sicht('business'));
    await aktion({ aktion: 'ablegen', gespraech: gespraechHandle('a-b1'), anhang: 1, ablage: 'firma' }, '', 'anna', sicht('business'));
    expect(mocks.senden).not.toHaveBeenCalled();
  });
});

describe('lies_postfach (Manni-Sicht): Art. 18 nie an das Modell', () => {
  it('postfachFuerManni blendet eingeschränkte Gespräche aus', async () => {
    const r = await postfachFuerManni('anna', 'gesperrt');
    expect(r.treffer).toBe(0);
    expect(r.text).not.toContain('Gesperrt');
  });
});

describe('Verdrahtung', () => {
  it('Schema, Worte, Werkzeug-Wahl', () => {
    const namen = INBOX_WERKZEUG_DEFS.map(d => d.name);
    expect(namen).toEqual(expect.arrayContaining(['mails_suchen', 'mail_faden_lesen']));
    expect(WERKZEUG_WORTE.mails_suchen).toBeTruthy();
    expect(WERKZEUG_WORTE.mail_faden_lesen).toBeTruthy();
    const alle = new Set<string>([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge)]);
    const wahl = (t: string, modus: 'business' | 'privat' = 'business') => manniWerkzeugWahl({ text: t, verfuegbar: alle, modus }).namen;
    expect(wahl('Was kam heute rein?')).toContain('mails_suchen');
    expect(wahl('Fass den Faden zusammen')).toContain('mail_faden_lesen');
    expect(wahl('Zeig mir die Mails von Herrn Muster')).toContain('mails_suchen');
    expect(wahl('Was ist offen in meinen Mails?', 'privat')).toContain('mails_suchen');
  });
});
