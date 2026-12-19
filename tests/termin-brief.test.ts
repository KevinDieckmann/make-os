// ─── Termin-Brief per Regel (19.12., Vertrieb mit Manni) ────────────────────────────────────────────────────────────────────────────────
// Rein: Ziel aus der Deal-Stufe, Verlauf gezählt + jüngste drei, offene Fragen, wahrscheinliche Einwände, Deal mit nächstem Schritt, Art. 18
// ausgenommen, ohne Bezug kein Brief, keine Namen in den Zeilen. Werkzeug `termin_brief`: nur Business-Kalender, nie private Termine, Antwort
// ohne Namen/Notizen, Modus Privat lehnt ab, Team-Konto bekommt nichts. Anzeige im Ablauf „Termine vorbereiten“ (Namen nur dort). Kein Netz,
// kein Modell, kein Datenordner — Konto, Kalender und Markttraktion sind erfundene Beispiele (`@example.invalid`).
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { Chance, CrmBestand, Mandat } from '@/lib/crm/typen';

const umfeld = vi.hoisted(() => ({
  konto: { imHaushalt: true, operativ: false, business: true },
  termine: [] as Record<string, unknown>[],
  sicht: null as unknown,
}));
vi.mock('@/lib/zugang/konto-sicht-server', () => ({ kontoSicht: async () => umfeld.konto }));
vi.mock('@/lib/manni/crm-sicht', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/crm-sicht')>()), crmSicht: async () => umfeld.sicht }));
vi.mock('@/lib/kalender/manni-sicht-server', () => ({ termineFuerManni: async () => ({ termine: umfeld.termine, stand: null, quelle: 'icloud', einstellungen: {} }) }));
vi.mock('@/lib/kalender/space', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/kalender/space')>()),
  spaceVonKalender: (_e: unknown, name: string) => (name === 'Arbeit' ? 'business' : 'privat'),
}));
vi.mock('@/lib/datenschutz/ki-werkzeuge', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/datenschutz/ki-werkzeuge')>()), werkzeugSperreFuer: async () => null }));

import { sichtAus } from '@/lib/manni/crm-sicht';
import { leererBestand } from '@/lib/crm/speicher';
import { briefZeilen, terminBrief, terminZiel, verlaufAus, TERMIN_BRIEF_GRENZEN } from '@/lib/crm/termin-brief';
import { EINWAND_NAME } from '@/lib/crm/einwaende';
import { TERMIN_BRIEF, VERTRIEB_HILFE_REGISTER, VERTRIEB_HILFE_WERKZEUG_DEFS, terminBriefWerkzeug } from '@/lib/manni/vertrieb-hilfe-werkzeuge';
import { terminBriefe } from '@/lib/crm/termin-brief-server';
import { TERMIN_VORBEREITEN, tvAuftrag } from '@/lib/ablauf/arten/termin-vorbereiten';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { MANNI_BEREICHE, MANNI_BUEHNE, MANNI_GRENZE, MANNI_KERN, manniWerkzeugWahl } from '@/lib/manni/werkzeug-wahl';
import { istWerkzeugErgebnis, meldungVon, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import type { Ablauf } from '@/lib/ablauf/typen';

const HEUTE = '2026-12-19';
const NAME_A = 'Beispielperson-Eins';
const NAME_B = 'Gesperrt-Beispiel';
const FIRMA = 'Beispielfirma Musterhaus';
const NOTIZ = 'Vertrauliche Notiz einer dritten Person';

const kontakt = (id: string, extra: Partial<Kontakt> = {}): Kontakt => ({
  id, vorname: id === 'c-a' ? NAME_A : id === 'c-x' ? NAME_B : `Person-${id}`, nachname: 'Muster', email: `${id}@example.invalid`, aktivitaeten: [], ...extra,
} as unknown as Kontakt);

function bestand(): { kontakte: Kontakt[]; crm: CrmBestand } {
  const crm = leererBestand();
  crm.firmen.push({ id: 'f-1', name: FIRMA } as never);
  const deal = { id: 'ch-1', titel: 'Deal', kontaktIds: ['c-a'], firmaId: 'f-1', art: 'projekt', wert: { betrag: 0, basis: 'einmalig' }, stufe: 'angebot', historie: [], naechsterSchritt: { text: NOTIZ, datum: '2026-12-22' } } as unknown as Chance;
  crm.chancen.push(deal);
  crm.mandate.push({ id: 'm-1', kunde: FIRMA, firmaId: 'f-2', kontaktIds: ['c-b'], status: 'aktiv' } as unknown as Mandat);
  const akt = (am: string, art: string) => ({ am: `${am}T10:00:00Z`, art, von: 'anna', text: NOTIZ });
  const kontakte = [
    kontakt('c-a', { firmaId: 'f-1', herkunft: 'veranstaltung', vorgestelltDurch: NAME_B,
      aktivitaeten: [akt('2026-10-01', 'mail'), akt('2026-11-02', 'gespraech'), akt('2026-11-20', 'anruf'), akt('2026-12-01', 'termin'), { am: '2026-12-02T10:00:00Z', art: 'system', von: 'system', text: 'x' }] as never }),
    kontakt('c-b', { firmaId: 'f-2' }),
    kontakt('c-c'),
    kontakt('c-x', { eingeschraenkt: { seit: '2026-11-01', grund: 'Antrag', von: 'anna' } } as never),
  ];
  return { kontakte, crm };
}
const sicht = () => { const b = bestand(); return sichtAus('anna', b.kontakte, b.crm, HEUTE, 'haus'); };
const klasse = (r: WerkzeugRueckgabe) => (istWerkzeugErgebnis(r) && !r.ok ? r.klasse : null);

describe('Ziel des Termins aus der Deal-Stufe', () => {
  it('qualifizieren · folgetermin · entscheidung · start', () => {
    expect(terminZiel({})).toBe('qualifizieren');
    expect(terminZiel({ sql: true })).toBe('folgetermin');
    expect(terminZiel({ stufe: 'bedarf' })).toBe('folgetermin');
    expect(terminZiel({ stufe: 'angebot' })).toBe('entscheidung');
    expect(terminZiel({ stufe: 'abschluss' })).toBe('entscheidung');
    expect(terminZiel({ stufe: 'gewonnen' })).toBe('start');
    expect(terminZiel({ mandatAktiv: true })).toBe('start');
  });
});

describe('Brief (rein)', () => {
  it('Kontakt mit offenem Deal im Angebot: Ziel Entscheidung, Preis zuerst, nächster Schritt, Verlauf gezählt', () => {
    const r = terminBrief(sicht(), { kontaktId: 'c-a' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const b = r.brief;
    expect(b.ziel).toBe('entscheidung');
    expect(b.deal).toMatchObject({ id: 'ch-1', stufe: 'angebot', offen: true, naechsterSchrittAm: '2026-12-22' });
    expect(b.einwaende[0]).toBe('preis');
    expect(b.einwaende.length).toBeLessThanOrEqual(TERMIN_BRIEF_GRENZEN.einwaende);
    expect(b.verlauf.anzahl).toBe(4); // System zählt nicht
    expect(b.verlauf.juengste.map(x => x.tag)).toEqual(['2026-12-01', '2026-11-20', '2026-11-02']);
    expect(b.anlass.herkunft).toBe('veranstaltung');
    expect(b.anlass.vorgestellt).toBe(true);
    expect(b.anlass.ersterKontakt).toBe('2026-10-01');
    expect(b.firmaId).toBe('f-1');
  });
  it('Mandat aktiv → Ziel Start, keine offenen Fragen, keine Einwände', () => {
    const r = terminBrief(sicht(), { mandatId: 'm-1' });
    expect(r.ok && r.brief.ziel).toBe('start');
    expect(r.ok && r.brief.offeneFragen).toEqual([]);
    expect(r.ok && r.brief.einwaende).toEqual([]);
  });
  it('ohne Deal: offene Qualifizierungsfragen aus den Kriterien', () => {
    const r = terminBrief(sicht(), { kontaktId: 'c-c' });
    if (!r.ok) throw new Error('kein Brief');
    expect(r.brief.ziel).toBe('qualifizieren');
    expect(r.brief.deal).toBeUndefined();
    expect(r.brief.offeneFragen.length).toBeGreaterThan(0);
    expect(r.brief.offeneFragen.length).toBeLessThanOrEqual(TERMIN_BRIEF_GRENZEN.fragen);
    // Kriterien offen → die Einwände dazu (Schmerz unklar → kein Bedarf, Entscheider unklar → zuständig ist jemand anderes).
    expect(r.brief.einwaende).toEqual(expect.arrayContaining(['kein_bedarf', 'zustaendig']));
  });
  it('Art. 18: eingeschränkter Kontakt → ausgenommen, nie ein Brief', () => {
    expect(terminBrief(sicht(), { kontaktId: 'c-x' })).toEqual({ ok: false, grund: 'ausgenommen' });
  });
  it('ohne Bezug / unbekannte Kennung → kein Brief', () => {
    expect(terminBrief(sicht(), {})).toEqual({ ok: false, grund: 'ohne-bezug' });
    expect(terminBrief(sicht(), { dealId: 'ch-weg' })).toEqual({ ok: false, grund: 'nicht-gefunden' });
  });
  it('Zeilen an das Modell: nur Kennungen, Zahlen, Tage, Arten — keine Namen, keine Notizen', () => {
    const r = terminBrief(sicht(), { kontaktId: 'c-a' });
    if (!r.ok) throw new Error('kein Brief');
    const t = briefZeilen(r.brief, a => EINWAND_NAME[a]).join('\n');
    for (const n of [NAME_A, NAME_B, FIRMA, NOTIZ, 'example.invalid']) expect(t).not.toContain(n);
    expect(t).toContain('Deal ch-1');
    expect(t).toContain('Ziel: entscheidung');
  });
  it('verlaufAus ohne Personen: null Aktivitäten', () => {
    expect(verlaufAus([])).toEqual({ anzahl: 0, gespraeche: 0, juengste: [] });
  });
});

describe('Werkzeug termin_brief', () => {
  const termin = (id: string, kalender: string, bezug: Record<string, string>, start = '2026-12-21T09:00:00') => ({ id, start, kalender, bezug, titel: `Treffen ${NAME_A}`, ort: FIRMA });
  it('nur eigene Business-Termine; private Termine nie; Art. 18 ohne Angaben; Antwort ohne Namen', async () => {
    umfeld.sicht = sicht();
    umfeld.konto = { imHaushalt: true, operativ: false, business: true };
    umfeld.termine = [
      termin('t-arbeit', 'Arbeit', { kontaktId: 'c-a' }),
      termin('t-privat', 'Zuhause', { kontaktId: 'c-a' }),
      termin('t-gesperrt', 'Arbeit', { kontaktId: 'c-x' }, '2026-12-22T09:00:00'),
      termin('t-ohne', 'Arbeit', {}, '2026-12-23T09:00:00'),
    ];
    const r = await terminBriefWerkzeug({}, '', 'anna', { sicht: 'business' });
    const t = meldungVon(r);
    expect(istWerkzeugErgebnis(r) && r.ok).toBe(true);
    expect(t).toContain('Termin t-arbeit');
    expect(t).not.toContain('t-privat');
    expect(t).not.toContain('t-ohne');
    expect(t).toContain('Termin t-gesperrt');
    expect(t).toMatch(/t-gesperrt[^\n]*\n\s+kein Brief: eingeschränkter Kontakt \(Art\. 18\)/);
    for (const n of [NAME_A, NAME_B, FIRMA, NOTIZ, 'example.invalid', 'Treffen']) expect(t).not.toContain(n);
  });
  it('ein bestimmter Termin; unbekannte Kennung → nicht_gefunden', async () => {
    expect(meldungVon(await terminBriefWerkzeug({ termin: 't-arbeit' }, '', 'anna', { sicht: 'business' }))).toContain('1 eigene Business-Termine');
    expect(klasse(await terminBriefWerkzeug({ termin: 't-privat' }, '', 'anna', { sicht: 'business' }))).toBe('nicht_gefunden');
  });
  it('Modus Privat lehnt ab (sperre); ohne Person rechte; Team-Konto/ohne Business → rechte', async () => {
    expect(klasse(await terminBriefWerkzeug({}, '', 'anna', { sicht: 'privat' }))).toBe('sperre');
    expect(klasse(await terminBriefWerkzeug({}, '', undefined, { sicht: 'business' }))).toBe('rechte');
    umfeld.konto = { imHaushalt: true, operativ: true, business: true };
    expect(klasse(await terminBriefWerkzeug({}, '', 'team', { sicht: 'business' }))).toBe('rechte');
    umfeld.konto = { imHaushalt: true, operativ: false, business: false };
    expect((await terminBriefe('anna')).ok).toBe(false);
    umfeld.konto = { imHaushalt: true, operativ: false, business: true };
  });
  it('Vertrag lesen, Gruppe markttraktion, Schema ohne Feld für den Bereich', () => {
    expect(EINORDNUNG[TERMIN_BRIEF]?.rechte).toBe('lesen');
    expect(VERTRIEB_HILFE_REGISTER[TERMIN_BRIEF].gruppe).toBe('markttraktion');
    const d = VERTRIEB_HILFE_WERKZEUG_DEFS.find(x => x.name === TERMIN_BRIEF)!;
    expect(Object.keys(d.input_schema.properties)).toEqual(['termin', 'tage']);
  });
  it('Werkzeug-Wahl: Gesprächsvorbereitung bringt termin_brief, ≤ 20 Fachwerkzeuge, im Modus Privat nicht über den Vertrieb', () => {
    const alle = new Set([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge)]);
    for (const text of ['Bereite mich auf den Termin morgen vor', 'Gesprächsvorbereitung für Donnerstag', 'Was muss ich für das Meeting mit dem Kunden wissen?']) {
      const w = manniWerkzeugWahl({ text, modus: 'business', verfuegbar: alle });
      expect(w.namen, text).toContain(TERMIN_BRIEF);
      expect(w.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
    }
  });
});

describe('Anzeige im Ablauf „Termine vorbereiten“', () => {
  const ablauf = (termine: Record<string, string>[]) => ({
    id: 'ab-1', art: 'termin-vorbereiten', stelle: 0, daten: { von: HEUTE, termine },
    schritte: [...termine.map((t, i) => ({ id: `t${i + 1}`, titel: `Termin ${i + 1}`, zustand: 'offen', zusatz: `${t.tag} ${t.uhr}` })), { id: 'abschluss', titel: 'Abschluss', zustand: 'offen' }],
  }) as unknown as Ablauf;
  it('Namen und Auftrag nur in der Anzeige; eingeschränkter Kontakt ohne Namen; daten unverändert', async () => {
    umfeld.sicht = sicht();
    const a = ablauf([{ schluessel: 't-1', tag: '2026-12-21', uhr: '09:00', kontaktId: 'c-a' }, { schluessel: 't-2', tag: '2026-12-22', uhr: '10:00', kontaktId: 'c-x' }]);
    const vorher = JSON.stringify(a.daten);
    const s = await TERMIN_VORBEREITEN.anzeige!(a, { person: 'anna', haushalt: 'haus' } as never);
    expect(s[0].titel).toContain(NAME_A);
    expect(s[0].auftrag).toMatch(/^Entscheidung herbeiführen/);
    expect(s[0].zusatz).toContain('2026-12-21 09:00');
    expect(s[1].titel).toBe('Eingeschränkter Kontakt');
    expect(JSON.stringify(s[1])).not.toContain(NAME_B);
    expect(s[2].id).toBe('abschluss');
    expect(JSON.stringify(a.daten)).toBe(vorher);
    expect(JSON.stringify(a.daten)).not.toContain(NAME_A);
  });
  it('tvAuftrag: Ziel, offene Fragen gekürzt sichtbar (+n), Einwände', () => {
    const t = tvAuftrag({ ziel: 'qualifizieren', offeneFragen: [1, 2, 3, 4].map(i => ({ id: `q${i}`, name: `Frage ${i}` })), einwaende: ['budget'] } as never, a => EINWAND_NAME[a]);
    expect(t).toBe(`Qualifizieren · offen: Frage 1, Frage 2, Frage 3 (+1) · Einwände: ${EINWAND_NAME.budget}`);
  });
});

describe('Keine Namen, Firmen, Beträge im Code', () => {
  for (const datei of ['lib/crm/termin-brief.ts', 'lib/crm/termin-brief-server.ts']) {
    it(datei, () => {
      const q = readFileSync(datei, 'utf8');
      expect(q).not.toMatch(/\b(kevin|malin|kemaris|dieckmann)\b/i);
      expect(q).not.toMatch(/\b(GmbH|UG|AG)\b/);
      expect(q).not.toMatch(/\d[\d.]*\s?(€|EUR|Euro)\b/);
      expect(q).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i);
    });
  }
});
