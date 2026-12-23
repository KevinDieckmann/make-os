// Manni-Auslöser im Takt (22.12.): Termin-Push, Angebot → Follow-up-Regel-Karte, Antwort → Deal-Karte, Website-Lead → Antwort-Karte.
// Je Auslöser: feuert einmal, nicht doppelt, nicht für Privat/fremden Haushalt, nicht bei Art. 18/Werbesperre, nichts verlässt das System.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUSLOESER, angebotStufen, ausloeserKennung, ereignisFrisch, istWebsiteLead, terminImFenster, terminVorMinAus, werktageAlsTage, zustaendigAus, LEAD_ANTWORT, ANGEBOT_NACHFASS,
} from '@/lib/manni/ausloeser-regeln';
import { stufenPruefen } from '@/lib/crm/followup-regel';

// ── Zustand der Attrappen ─────────────────────────────────────────────────────────────────────────────────────────────────────────
type V = { id: string; werkzeug: string; einmalig?: string; eingabe: Record<string, unknown>; person?: string; bezug?: { art: string; id: string }; status: string };
const z = {
  instanz: 'business' as string,
  lesbar: true, notAus: false, budget: false,
  konten: [] as { speicher: string; rolle: string; haushalt?: string }[],
  sicht: {} as Record<string, { imHaushalt: boolean; business: boolean; operativ: boolean }>,
  ereignisse: [] as Record<string, unknown>[],
  stapel: [] as V[],
  kontakte: [] as Record<string, unknown>[],
  eingeschraenkt: new Set<string>(),
  crm: { chancen: [] as Record<string, unknown>[], angebote: [] as Record<string, unknown>[] },
  regeln: [] as { ab?: { id: string } }[],
  termine: {} as Record<string, { schluessel: string; tag: string; uhr: string; kontaktId?: string }[]>,
  glocke: {} as Record<string, { link: string }[]>,
  meldungen: [] as { an: string; art: string; titel: string; link: string }[],
  regelLauf: vi.fn(),
  planen: vi.fn(),
};

vi.mock('@/lib/instanz/art', () => ({ instanzArt: () => z.instanz }));
vi.mock('@/lib/agenten/einstellung', () => ({ agentenEinstellungLesbar: async () => z.lesbar }));
vi.mock('@/lib/zugang/konten', () => ({ ladeKonten: async () => ({ konten: z.konten }) }));
vi.mock('@/lib/store/local-db', () => ({ loadJson: async () => ({ notAus: z.notAus }) }));
vi.mock('@/lib/ki/tor', () => ({ budgetSperre: async () => z.budget }));
vi.mock('@/lib/zugang/konto-sicht-server', () => ({ kontoSicht: async (p: string) => z.sicht[p] ?? null }));
vi.mock('@/lib/zugang/haushalt-inhaber', () => ({ inhaberSpeicher: async () => 'p-a' }));
vi.mock('@/lib/zeit', async orig => ({ ...(await orig<object>()), localDay: () => '2026-12-22' }));
vi.mock('@/lib/ereignisse/server', () => ({ ereignisHaushalt: async () => 'h1', ereignisseLaden: async () => ({ v: 1, nr: 0, eintraege: z.ereignisse, cursor: {} }) }));
vi.mock('@/lib/manni/stapel', () => ({
  lies: async () => z.stapel,
  lege: async (v: Omit<V, 'id' | 'status'>) => {
    const da = v.einmalig ? z.stapel.find(x => x.einmalig === v.einmalig) : undefined;
    if (da) return da;
    const neu = { ...v, id: `v-${z.stapel.length + 1}`, status: 'offen' } as V;
    z.stapel.push(neu);
    return neu;
  },
}));
vi.mock('@/lib/manni/crm-sicht', () => ({
  crmSicht: async (person: string) => (z.sicht[person]?.imHaushalt ? {
    person, haushalt: 'h1', heute: '2026-12-22', kontakte: z.kontakte, eingeschraenkt: z.eingeschraenkt, crm: z.crm,
    kontakt: (id: string | undefined) => z.kontakte.find(k => k.id === id && !z.eingeschraenkt.has(id ?? '')), name: (id: string) => id,
  } : null),
}));
vi.mock('@/lib/manni/crm-vorschlag', () => ({
  CRM_VORSCHLAG_WERKZEUG: 'crm_vorschlag',
  crmVorschlagPlanen: async (eingabe: Record<string, unknown>, person: string) => { z.planen(eingabe, person); return { plan: { titel: `Karte ${String(eingabe.art)}`, nachher: 'n', eingabe } }; },
}));
vi.mock('@/lib/manni/followup-regel-werkzeuge', () => ({
  FOLLOWUP_REGEL_WERKZEUG: 'followup_regel_vorbereiten',
  FOLLOWUP_REGEL_WERKZEUGE: { followup_regel_vorbereiten: { gruppe: 'kontakte', lauf: async (input: Record<string, unknown>, _o: string, person: string) => {
    z.regelLauf(input, person);
    z.stapel.push({ id: `v-${z.stapel.length + 1}`, werkzeug: 'followup_regel_vorbereiten', eingabe: { _ab: String(input.ab).slice(8) }, person, status: 'offen' });
    return { werkzeugErgebnis: 1, ok: true, art: 'braucht_freigabe', meldung: 'ok' };
  } } },
}));
vi.mock('@/lib/crm/followup-regel-server', () => ({ regelnLageFuer: async () => z.regeln }));
vi.mock('@/lib/crm/termin-brief-server', () => ({
  businessTermineMitBezug: async (p: string) => z.termine[p] ?? [],
  terminBriefe: async () => ({ ok: true, eintraege: [{ ergebnis: { ok: true } }] }),
}));
vi.mock('@/lib/meldungen/speicher', () => ({ meldungenSicht: async (p: string) => ({ meldungen: z.glocke[p] ?? [] }) }));
vi.mock('@/lib/meldungen/melden', () => ({
  melde: async (m: { an: string; art: string; titel: string; link: string }) => { z.meldungen.push(m); (z.glocke[m.an] ??= []).push({ link: m.link }); },
}));
const senden = vi.fn();
vi.mock('@/lib/inbox/senden-server', () => ({ inboxSenden: (...a: unknown[]) => senden(...a) }));

const JETZT = new Date('2026-12-22T09:00:00Z'); // 10:00 Berlin
const am = (minVorher: number) => new Date(JETZT.getTime() - minVorher * 60_000).toISOString();

async function lauf() {
  const { manniAusloeserImTakt } = await import('@/lib/manni/ausloeser-server');
  return manniAusloeserImTakt(JETZT, { sofort: true });
}

beforeEach(() => {
  Object.assign(z, {
    instanz: 'business', lesbar: true, notAus: false, budget: false,
    konten: [{ speicher: 'p-a', rolle: 'inhaber', haushalt: 'h1' }, { speicher: 'p-b', rolle: 'mitglied', haushalt: 'h1' }, { speicher: 'p-x', rolle: 'inhaber', haushalt: 'h-fremd' }],
    sicht: { 'p-a': { imHaushalt: true, business: true, operativ: false }, 'p-b': { imHaushalt: true, business: true, operativ: false }, 'p-x': { imHaushalt: false, business: true, operativ: false } },
    ereignisse: [], stapel: [], kontakte: [{ id: 'c-1', besitzer: 'p-b' }, { id: 'c-2', werbesperre: true }, { id: 'c-3' }],
    eingeschraenkt: new Set(['c-3']),
    crm: { chancen: [{ id: 'ch-1', stufe: 'angebot', besitzer: 'p-b', kontaktIds: ['c-1'] }, { id: 'ch-2', stufe: 'verloren', kontaktIds: ['c-1'] }], angebote: [{ id: 'ang-1', status: 'gestellt', kontaktId: 'c-1', dealId: 'ch-1', gestelltVon: 'p-a', gestelltAm: '2026-12-22T08:00:00Z' }] },
    regeln: [], termine: {}, glocke: {}, meldungen: [],
  });
  z.regelLauf.mockClear(); z.planen.mockClear(); senden.mockClear();
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => { throw new Error('kein Netz im Auslöser'); });
});
afterEach(() => { vi.restoreAllMocks(); });

describe('Regeln (rein)', () => {
  it('Termin-Fenster: nur (jetzt, jetzt + 30 Min.]', () => {
    expect(terminImFenster({ tag: '2026-12-22', uhr: '10:30' }, '2026-12-22T10:00:00', 30)).toBe(true);
    expect(terminImFenster({ tag: '2026-12-22', uhr: '10:31' }, '2026-12-22T10:00:00', 30)).toBe(false);
    expect(terminImFenster({ tag: '2026-12-22', uhr: '10:00' }, '2026-12-22T10:00:00', 30)).toBe(false);
    expect(terminImFenster({ tag: 'x', uhr: '10:10' }, '2026-12-22T10:00:00', 30)).toBe(false);
  });
  it('Einstellung der Minuten aus der Umgebung, sonst 30', () => {
    expect(terminVorMinAus(undefined)).toBe(30);
    expect(terminVorMinAus('45')).toBe(45);
    expect(terminVorMinAus('2')).toBe(30);
    expect(terminVorMinAus('abc')).toBe(30);
  });
  it('3 Werktage → Kalendertage (über das Wochenende)', () => {
    expect(werktageAlsTage('2026-12-21', 3)).toBe(3); // Mo → Do
    expect(werktageAlsTage('2026-12-25', 3)).toBe(5); // Fr → Mi
  });
  it('Angebots-Stufen: Mail nach 3 Werktagen, Anruf eine Woche später — ohne Platzhalter, besteht die Prüfung der Regel', () => {
    const st = angebotStufen('2026-12-25');
    expect(st.map(s => [s.art, s.tage])).toEqual([['mail', 5], ['anruf', 12]]);
    expect(stufenPruefen(st).ok).toBe(true);
    expect(`${ANGEBOT_NACHFASS.text}${LEAD_ANTWORT.text}`).not.toMatch(/\{\{|\[\[/);
  });
  it('Kennungen, Frische, Website-Lead, Zuständig', () => {
    expect(ausloeserKennung('lead', 'e1')).toBe('ausl:lead:e1');
    expect(ereignisFrisch(am(60), JETZT.getTime())).toBe(true);
    expect(ereignisFrisch(am(AUSLOESER.ereignisStunden * 60 + 1), JETZT.getTime())).toBe(false);
    expect(istWebsiteLead({ art: 'neuer-lead', quelle: 'anfrage', stufe: 'webseite-formular' })).toBe(true);
    expect(istWebsiteLead({ art: 'neuer-lead', quelle: 'kartei', stufe: 'kartei' })).toBe(false);
    expect(istWebsiteLead({ art: 'neuer-lead', quelle: 'anfrage', stufe: 'vertrieb' })).toBe(false);
    expect(zustaendigAus(['p-x', 'p-b'], new Set(['p-a', 'p-b']), 'p-a')).toBe('p-b');
    expect(zustaendigAus([undefined], new Set(['p-a']), 'p-a')).toBe('p-a');
    expect(zustaendigAus([undefined], new Set(['p-b']), 'p-a')).toBeNull();
  });
});

describe('Sperren (fail-closed)', () => {
  const ereignis = () => { z.ereignisse = [{ nr: 1, id: 'e-ang', art: 'angebot-gestellt', quelle: 'crm', bereich: 'business', bezug: { angebotId: 'ang-1', kontaktId: 'c-1' }, am: am(10) }]; };
  it.each([['lesbar', false, 'unlesbar'], ['notAus', true, 'not-aus'], ['budget', true, 'budget'], ['instanz', 'privat', 'privat-instanz']] as const)('%s → nichts', async (k, wert, sperre) => {
    ereignis();
    (z as Record<string, unknown>)[k] = wert;
    const b = await lauf();
    expect(b.sperre).toBe(sperre);
    expect(z.stapel).toHaveLength(0);
    expect(z.meldungen).toHaveLength(0);
  });
});

describe('2. Angebot gestellt → Follow-up-Regel-Karte', () => {
  beforeEach(() => { z.ereignisse = [{ nr: 1, id: 'e-ang', art: 'angebot-gestellt', quelle: 'crm', bereich: 'business', bezug: { angebotId: 'ang-1', kontaktId: 'c-1', dealId: 'ch-1' }, am: am(10) }]; });
  it('feuert einmal — für den Deal-Besitzer, mit Anker am Angebot und Vorlage', async () => {
    const b = await lauf();
    expect(b.karten.angebot).toBe(1);
    expect(z.regelLauf).toHaveBeenCalledTimes(1);
    const [input, person] = z.regelLauf.mock.calls[0];
    expect(person).toBe('p-b');
    expect(input).toMatchObject({ kontakt: 'c-1', ab: 'angebot:ang-1' });
    expect((input as { stufen: { art: string }[] }).stufen.map(s => s.art)).toEqual(['mail', 'anruf']);
  });
  it('nicht doppelt (zweiter Lauf, auch nach Entscheidung)', async () => {
    await lauf();
    z.stapel.forEach(v => { v.status = 'abgelehnt'; });
    await lauf();
    expect(z.regelLauf).toHaveBeenCalledTimes(1);
  });
  it('nicht, wenn es schon eine Regel an diesem Angebot gibt', async () => {
    z.regeln = [{ ab: { id: 'ang-1' } }];
    await lauf();
    expect(z.regelLauf).not.toHaveBeenCalled();
  });
  it('nicht bei Werbesperre bzw. Art. 18', async () => {
    (z.crm.angebote[0] as Record<string, unknown>).kontaktId = 'c-2';
    z.ereignisse[0] = { ...z.ereignisse[0], bezug: { angebotId: 'ang-1', kontaktId: 'c-2' } };
    await lauf();
    z.ereignisse[0] = { ...z.ereignisse[0], bezug: { angebotId: 'ang-1', kontaktId: 'c-3' } };
    await lauf();
    expect(z.regelLauf).not.toHaveBeenCalled();
  });
  it('nicht für Privat-Ereignisse und nicht, wenn das Angebot nicht mehr gestellt ist', async () => {
    z.ereignisse[0] = { ...z.ereignisse[0], bereich: 'privat' };
    await lauf();
    z.ereignisse[0] = { ...z.ereignisse[0], bereich: 'business' };
    (z.crm.angebote[0] as Record<string, unknown>).status = 'angenommen';
    await lauf();
    expect(z.regelLauf).not.toHaveBeenCalled();
  });
});

describe('3. Antwort kam → Deal-Karte', () => {
  beforeEach(() => { z.ereignisse = [{ nr: 2, id: 'e-mail', art: 'neue-mail', quelle: 'gmail', bereich: 'business', person: 'p-a', bezug: { kontaktId: 'c-1', dealId: 'ch-1', gespraech: 'g-1' }, am: am(5) }]; });
  it('feuert einmal — deal_aendern „Antwort bearbeiten“, heute, Hinweis auf mail_antwort_vorbereiten, nur Kennungen', async () => {
    const b = await lauf();
    expect(b.karten.antwort).toBe(1);
    expect(z.planen).toHaveBeenCalledWith({ art: 'deal_aendern', deal: 'ch-1', naechster_schritt: 'Antwort bearbeiten', faellig: '2026-12-22' }, 'p-a');
    const v = z.stapel[0] as V & { anlass?: string };
    expect(v.einmalig).toBe('ausl:antwort:ch-1:2026-12-22');
    expect(v.anlass).toContain('mail_antwort_vorbereiten');
    expect(v.bezug).toEqual({ art: 'crm', id: 'deal:ch-1' });
  });
  it('nicht doppelt (zweite Mail am selben Tag)', async () => {
    z.ereignisse.push({ ...z.ereignisse[0], nr: 3, id: 'e-mail-2' });
    await lauf(); await lauf();
    expect(z.stapel).toHaveLength(1);
  });
  it('ohne Deal im Ereignis: der Deal des offenen Angebots', async () => {
    z.ereignisse[0] = { ...z.ereignisse[0], bezug: { kontaktId: 'c-1' } };
    await lauf();
    expect(z.planen.mock.calls[0][0]).toMatchObject({ deal: 'ch-1' });
  });
  it('nicht bei geschlossenem Deal, Privat, fremdem Haushalt, Werbesperre, Art. 18', async () => {
    z.ereignisse = [
      { ...z.ereignisse[0], id: 'a', bezug: { kontaktId: 'c-1', dealId: 'ch-2' } },
      { ...z.ereignisse[0], id: 'b', bereich: 'privat' },
      { ...z.ereignisse[0], id: 'c', person: 'p-x' },
      { ...z.ereignisse[0], id: 'd', bezug: { kontaktId: 'c-2', dealId: 'ch-1' } },
      { ...z.ereignisse[0], id: 'e', bezug: { kontaktId: 'c-3', dealId: 'ch-1' } },
    ];
    (z.crm.angebote[0] as Record<string, unknown>).status = 'angenommen';
    await lauf();
    expect(z.stapel).toHaveLength(0);
  });
});

describe('4. Neuer Website-Lead → Meldung + Antwort-Karte', () => {
  beforeEach(() => { z.ereignisse = [{ nr: 4, id: 'e-lead', art: 'neuer-lead', quelle: 'anfrage', stufe: 'webseite-formular', bereich: 'business', bezug: { kontaktId: 'c-1', followupId: 'fu-1' }, am: am(3) }]; });
  it('feuert einmal — Vorlage V02 als Text zum Kopieren, Meldung neutral an die Zuständige', async () => {
    const b = await lauf();
    expect(b.karten.lead).toBe(1);
    expect(z.planen.mock.calls[0]).toEqual([{ art: 'nachricht_entwurf', kontakt: 'c-1', kanal: 'mail', betreff: LEAD_ANTWORT.betreff, text: LEAD_ANTWORT.text }, 'p-b']);
    expect(z.meldungen).toEqual([expect.objectContaining({ an: 'p-b', art: 'zoe' })]);
    expect(z.meldungen[0].titel).not.toMatch(/c-1|p-b/);
    await lauf();
    expect(z.stapel).toHaveLength(1);
    expect(z.meldungen).toHaveLength(1);
  });
  it('nicht bei Werbesperre, Art. 18, Kartei-Lead, Privat', async () => {
    z.ereignisse = [
      { ...z.ereignisse[0], id: 'a', bezug: { kontaktId: 'c-2' } },
      { ...z.ereignisse[0], id: 'b', bezug: { kontaktId: 'c-3' } },
      { ...z.ereignisse[0], id: 'c', quelle: 'kartei', stufe: 'kartei' },
      { ...z.ereignisse[0], id: 'd', bereich: 'privat' },
    ];
    await lauf();
    expect(z.stapel).toHaveLength(0);
    expect(z.meldungen).toHaveLength(0);
  });
});

describe('1. Termin-Push', () => {
  it('feuert einmal 30 Min. vorher, nur für Personen mit Business-Sicht im Haushalt; Text ohne Namen', async () => {
    z.termine = { 'p-a': [{ schluessel: 't-1', tag: '2026-12-22', uhr: '10:20', kontaktId: 'c-1' }, { schluessel: 't-2', tag: '2026-12-22', uhr: '11:30', kontaktId: 'c-1' }], 'p-x': [{ schluessel: 't-9', tag: '2026-12-22', uhr: '10:10' }] };
    const b = await lauf();
    expect(b.karten.termin).toBe(1);
    expect(z.meldungen).toHaveLength(1);
    expect(z.meldungen[0]).toMatchObject({ an: 'p-a', art: 'kalender' });
    expect(z.meldungen[0].link).toContain('termin=t-1');
    expect(z.meldungen[0].titel).toContain('10:20');
    // Auch nach dem Lesen nicht noch einmal (die Meldung bleibt in der Glocke und wird an ihrem Link erkannt).
    await lauf();
    expect(z.meldungen).toHaveLength(1);
  });
  it('nicht für ein Konto „nur Team“ (operativ)', async () => {
    z.sicht['p-a'] = { imHaushalt: true, business: true, operativ: true };
    z.termine = { 'p-a': [{ schluessel: 't-1', tag: '2026-12-22', uhr: '10:20' }] };
    await lauf();
    expect(z.meldungen).toHaveLength(0);
  });
});

describe('Nichts verlässt das System', () => {
  it('alle Auslöser zusammen: kein Netz, kein Versand', async () => {
    z.ereignisse = [
      { nr: 1, id: 'e-ang', art: 'angebot-gestellt', quelle: 'crm', bereich: 'business', bezug: { angebotId: 'ang-1', kontaktId: 'c-1' }, am: am(10) },
      { nr: 2, id: 'e-mail', art: 'neue-mail', quelle: 'gmail', bereich: 'business', person: 'p-a', bezug: { kontaktId: 'c-1', dealId: 'ch-1' }, am: am(5) },
      { nr: 3, id: 'e-lead', art: 'neuer-lead', quelle: 'anfrage', stufe: 'webseite', bereich: 'business', bezug: { kontaktId: 'c-1' }, am: am(3) },
    ];
    z.termine = { 'p-a': [{ schluessel: 't-1', tag: '2026-12-22', uhr: '10:20' }] };
    const b = await lauf();
    expect(b.karten).toEqual({ termin: 1, angebot: 1, antwort: 1, lead: 1 });
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(senden).not.toHaveBeenCalled();
  });
  it('Wächter: die Auslöser-Dateien rufen keinen Sendeweg und kein Modell', () => {
    for (const f of ['lib/manni/ausloeser-server.ts', 'lib/manni/ausloeser-regeln.ts']) {
      const q = readFileSync(join(process.cwd(), f), 'utf8');
      expect(q).not.toMatch(/inboxSenden|askText|askStream|fetch\(|sendeAnPerson|brevo|whatsapp\/senden/);
    }
  });
});

describe('WhatsApp-Antworten zählen wie Mail-Antworten (23.12.)', () => {
  it('antwortKanal kennt Mail und WhatsApp, sonst nichts', async () => {
    const { antwortKanal, ANTWORT_ARTEN } = await import('@/lib/manni/ausloeser-regeln');
    expect(antwortKanal('neue-mail')?.entwurf).toBe('mail_antwort_vorbereiten');
    expect(antwortKanal('neue-whatsapp')?.entwurf).toContain('kanal_nachricht_vorbereiten');
    expect(antwortKanal('neuer-lead')).toBeNull();
    expect([...ANTWORT_ARTEN]).toEqual(['neue-mail', 'neue-whatsapp']);
  });
  it('der Auslöser wertet beide Arten aus, die Warte-Schritte der Kundengewinnung warten auf beide', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('lib/manni/ausloeser-server.ts', 'utf8')).toMatch(/else if \(antwortKanal\(e\.art\)\) await antwortKam/);
    for (const [datei, id] of [['welle1', 'a8'], ['welle2', 'a2'], ['welle3', 'd4']]) {
      const z = readFileSync(`lib/prozesse/kundengewinnung/${datei}.ts`, 'utf8').split('\n').find(l => l.includes(`S.wartenEreignis('${id}', 'Reaktion abwarten'`)) ?? '';
      expect(z, datei).toContain("'neue-whatsapp'");
    }
  });
});
