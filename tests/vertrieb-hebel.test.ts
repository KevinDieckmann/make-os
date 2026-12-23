// ─── Vertriebs-Hebel (23.12., Manni führt den Vertrieb) ──────────────────────────────────────────────────────────────────────────────────
// Rein: Anruf-Vorbereitung (Art. 18 ausgenommen, letzter Kontakt, Deal, letzter Einwand nur als Art, zwei Fragen, keine Namen/Notizen),
// Deal-Gründe (gezählt, Präfix, ohne Grund, nie Freitext), Nachlauf (Empfehlung nach N Tagen, Gewinngrund offen, Angebot ohne Reaktion, Stufen ≥ heute),
// Rangfolge der nächsten Schritte (je Kontakt einer, Top 3, Art. 18 raus, geplanter Schritt zählt nicht). Werkzeuge: Privat lehnt ab, Antworten ohne
// Namen, Einordnung + Schemas. Kein Netz, kein Modell, kein Datenordner — alle Daten erfunden (`@example.invalid`).
import { describe, expect, it, vi } from 'vitest';
import type { Kontakt } from '@/lib/make-one/crm';
import type { Angebot, Chance, CrmBestand } from '@/lib/crm/typen';

const umfeld = vi.hoisted(() => ({
  konto: { imHaushalt: true, operativ: false, business: true },
  sicht: null as unknown,
}));
vi.mock('@/lib/zugang/konto-sicht-server', () => ({ kontoSicht: async () => umfeld.konto }));
vi.mock('@/lib/manni/crm-sicht', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/crm-sicht')>()), crmSicht: async () => umfeld.sicht }));
vi.mock('@/lib/datenschutz/ki-werkzeuge', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/datenschutz/ki-werkzeuge')>()), werkzeugSperreFuer: async () => null }));
vi.mock('@/lib/crm/followup-regel-server', () => ({ regelnLageFuer: async () => [] }));

import { sichtAus } from '@/lib/manni/crm-sicht';
import { leererBestand } from '@/lib/crm/speicher';
import { EINWAND_NAME } from '@/lib/crm/einwaende';
import { ANRUF_VORBEREITUNG, anrufVorbereitung, anrufVorbereitungZeilen, fragenAus, letzterEinwandAus } from '@/lib/crm/anruf-vorbereitung';
import { ANDERER_GRUND, DEAL_GRUENDE, GEWINNGRUENDE, OHNE_GRUND, dealGruende, dealGruendeZeilen, grundArt } from '@/lib/crm/deal-gruende';
import {
  ANGEBOT_NACHFASSEN, EMPFEHLUNG, GEWINNGRUND_FRAGE, angebotNachfassStufen, angeboteWarten, empfehlungFaellig, gewinngrundOffen, nachlaufKennung,
} from '@/lib/crm/vertrieb-nachlauf';
import { NAECHSTE_AKTION, naechsteAktionen, type AktionEingang } from '@/lib/crm/naechste-aktion';
import type { LeadZeile } from '@/lib/crm/leads';
import type { Faellig } from '@/lib/crm/followup';
import { tagPlus } from '@/lib/kalender/zeit';
import {
  ANRUF_VORBEREITEN, DEAL_GRUENDE_WERKZEUG, VERTRIEB_HEBEL_REGISTER, VERTRIEB_HEBEL_WERKZEUG_DEFS, VERTRIEB_HEBEL_WERKZEUGE, VERTRIEB_NAECHSTE_SCHRITTE,
  anrufVorbereiten, dealGruendeWerkzeug, vertriebNaechsteSchritte,
} from '@/lib/manni/vertrieb-hebel-werkzeuge';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { istWerkzeugErgebnis, meldungVon, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';

const HEUTE = '2026-12-23';
const NAME_A = 'Beispielperson-Eins';
const NAME_X = 'Gesperrt-Beispiel';
const FIRMA = 'Beispielfirma Musterhaus';
const NOTIZ = 'Vertrauliche Notiz: das ist uns zu teuer, sagt die Person';

const kontakt = (id: string, extra: Partial<Kontakt> = {}): Kontakt => ({
  id, vorname: id === 'c-a' ? NAME_A : id === 'c-x' ? NAME_X : `Person-${id}`, nachname: 'Muster', email: `${id}@example.invalid`, aktivitaeten: [], ...extra,
} as unknown as Kontakt);
const deal = (id: string, extra: Partial<Chance> = {}): Chance => ({
  id, titel: 'Deal', kontaktIds: ['c-a'], firmaId: 'f-1', art: 'projekt', wert: { betrag: 0, basis: 'einmalig' }, stufe: 'angebot', historie: [], ...extra,
} as unknown as Chance);

function bestand(): { kontakte: Kontakt[]; crm: CrmBestand } {
  const crm = leererBestand();
  crm.firmen.push({ id: 'f-1', name: FIRMA } as never);
  crm.chancen.push(deal('ch-1', { naechsterSchritt: { text: NOTIZ, datum: '2026-12-29' } }));
  const kontakte = [
    kontakt('c-a', { firmaId: 'f-1', aktivitaeten: [
      { am: '2026-11-02T10:00:00Z', art: 'gespraech', von: 'anna', text: 'Gutes Gespräch' },
      { am: '2026-12-10T10:00:00Z', art: 'anruf', von: 'anna', text: NOTIZ },
      { am: '2026-12-11T10:00:00Z', art: 'system', von: 'system', text: 'x' },
    ] as never }),
    kontakt('c-b'),
    kontakt('c-x', { eingeschraenkt: { seit: '2026-11-01', grund: 'Antrag', von: 'anna' } } as never),
  ];
  return { kontakte, crm };
}
const sicht = () => { const b = bestand(); return sichtAus('anna', b.kontakte, b.crm, HEUTE, 'haus'); };
const klasse = (r: WerkzeugRueckgabe) => (istWerkzeugErgebnis(r) && !r.ok ? r.klasse : null);

describe('Anruf-Vorbereitung', () => {
  it('Blatt: letzter Kontakt, Deal, letzter Einwand (nur Art), Ziel, Eröffnung, zwei Fragen', () => {
    const r = anrufVorbereitung(sicht(), 'c-a');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.v.letzterKontakt).toEqual({ art: 'Anruf', tag: '2026-12-10' });
    expect(r.v.deal).toMatchObject({ id: 'ch-1', stufe: 'angebot', naechsterSchrittAm: '2026-12-29' });
    expect(r.v.letzterEinwand).toEqual({ art: 'preis', tag: '2026-12-10' });
    expect(r.v.ziel).toBe('entscheidung');
    expect(r.v.eroeffnung).toContain('2026-12-10');
    expect(r.v.fragen).toHaveLength(ANRUF_VORBEREITUNG.fragen);
    const text = anrufVorbereitungZeilen(r.v, a => EINWAND_NAME[a]).join('\n');
    for (const geheim of [NAME_A, FIRMA, NOTIZ, 'Gutes Gespräch']) expect(text).not.toContain(geheim);
  });
  it('Art. 18 und Unbekannte bekommen kein Blatt', () => {
    expect(anrufVorbereitung(sicht(), 'c-x')).toEqual({ ok: false, grund: 'ausgenommen' });
    expect(anrufVorbereitung(sicht(), 'c-zz')).toEqual({ ok: false, grund: 'nicht-gefunden' });
  });
  it('ohne Verlauf: keine Eröffnung mit Tag, Fragen aus den Vorlagen', () => {
    const r = anrufVorbereitung(sicht(), 'c-b');
    expect(r.ok && r.v.letzterKontakt).toBeFalsy();
    expect(r.ok && r.v.eroeffnung).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(fragenAus([], 'qualifizieren')).toHaveLength(2);
    expect(fragenAus([{ id: 'budget', name: 'Budget' }, { id: 'x-eigen', name: 'Eigenes Kriterium' }], 'qualifizieren')[1]).toContain('Eigenes Kriterium');
  });
  it('Einwand älter als die Frist zählt nicht, eine Abmeldung ist kein Einwand', () => {
    const alt = { aktivitaeten: [{ am: '2025-01-01T10:00:00Z', art: 'anruf', von: 'anna', text: 'zu teuer' }] } as never;
    expect(letzterEinwandAus(alt, HEUTE)).toBeUndefined();
    const ab = { aktivitaeten: [{ am: '2026-12-01T10:00:00Z', art: 'antwort', von: 'anna', text: 'Bitte rufen Sie mich nicht mehr an, das ist zu teuer' }] } as never;
    expect(letzterEinwandAus(ab, HEUTE)).toBeUndefined();
  });
});

describe('Deal-Gründe', () => {
  const entschieden = (id: string, stufe: 'gewonnen' | 'verloren', grund: string | undefined, am = '2026-12-01', betrag = 1000) =>
    deal(id, { stufe, ...(grund !== undefined ? { grund } : {}), wert: { betrag, basis: 'einmalig' }, historie: [{ stufe, am: `${am}T10:00:00Z`, von: 'anna' }] } as never);
  it('zählt je Grund-Art, Präfix mit Ergänzung zählt, Freitext = anderer Grund, ohne Grund eigens', () => {
    const g = dealGruende([
      entschieden('d1', 'verloren', 'Preis'), entschieden('d2', 'verloren', 'Preis — zu hoch für dieses Jahr'), entschieden('d3', 'verloren', 'Zeitpunkt'),
      entschieden('d4', 'verloren', 'Ein Freitext mit Namen'), entschieden('d5', 'verloren', undefined),
      entschieden('d6', 'gewonnen', 'Empfehlung'), entschieden('d7', 'gewonnen', undefined),
      entschieden('d8', 'verloren', 'Preis', '2024-01-01'), // außerhalb des Zeitraums
      deal('d9', { stufe: 'angebot' }),
    ], HEUTE);
    expect(g.tage).toBe(DEAL_GRUENDE.tage);
    expect(g.verloren.anzahl).toBe(5);
    expect(g.verloren.ohneGrund).toBe(1);
    expect(g.verloren.gruende[0]).toEqual({ grund: 'Preis', anzahl: 2, wert: 2000 });
    expect(g.verloren.gruende.map(x => x.grund)).toContain(ANDERER_GRUND);
    expect(g.gewonnen).toMatchObject({ anzahl: 2, ohneGrund: 1, gruende: [{ grund: 'Empfehlung', anzahl: 1 }] });
    const text = dealGruendeZeilen(g).join('\n');
    expect(text).toContain('Häufigster Grund: Preis (2 von 4)');
    expect(text).not.toContain('Freitext');
    expect(text).toContain('Zu wenige Deals mit Grund');
  });
  it('grundArt: leer · fest · eigene Werteliste', () => {
    expect(grundArt('', GEWINNGRUENDE)).toBe(OHNE_GRUND);
    expect(grundArt('vertrauen', GEWINNGRUENDE)).toBe('Vertrauen');
    expect(grundArt('Eigenes', ['Eigenes'])).toBe('Eigenes');
  });
});

describe('Nachlauf: Empfehlung, Gewinngrund, Angebot ohne Antwort', () => {
  const gewonnen = (id: string, tage: number, grund?: string) => deal(id, { stufe: 'gewonnen', ...(grund ? { grund } : {}), historie: [{ stufe: 'gewonnen', am: `${tagPlus(HEUTE, -tage)}T10:00:00Z`, von: 'anna' }] } as never);
  it('Empfehlung erst ab N Tagen und nur im Fenster', () => {
    const ids = empfehlungFaellig([gewonnen('a', EMPFEHLUNG.nachTagen - 1), gewonnen('b', EMPFEHLUNG.nachTagen), gewonnen('c', EMPFEHLUNG.nachTagen + EMPFEHLUNG.fensterTage + 1), deal('d')], HEUTE).map(c => c.id);
    expect(ids).toEqual(['b']);
    expect(nachlaufKennung('empfehlung', 'b')).toBe('vt:empfehlung:b');
  });
  it('Gewinngrund offen nur für frische Gewinne ohne Grund', () => {
    expect(gewinngrundOffen([gewonnen('a', 1), gewonnen('b', 1, 'Empfehlung'), gewonnen('c', GEWINNGRUND_FRAGE.fensterTage + 1)], HEUTE).map(c => c.id)).toEqual(['a']);
  });
  it('Angebot wartet: gestellt, ohne eingehende Reaktion seit dem Versand, Kontakt in der Sicht', () => {
    const ang = (id: string, tage: number, extra: Partial<Angebot> = {}) => ({ id, status: 'gestellt', kontaktId: 'c-a', gestelltAm: `${tagPlus(HEUTE, -tage)}T09:00:00Z`, ...extra } as unknown as Angebot);
    const akt = new Map<string, never[]>([['c-a', [] as never[]], ['c-b', [{ am: `${tagPlus(HEUTE, -2)}T10:00:00Z`, art: 'antwort', von: 'anna' }] as never[]]]);
    const w = angeboteWarten([
      ang('a1', ANGEBOT_NACHFASSEN.nachTagen), ang('a2', ANGEBOT_NACHFASSEN.nachTagen - 1), ang('a3', 10, { kontaktId: 'c-b' }),
      ang('a4', 10, { status: 'angenommen' } as never), ang('a5', 10, { kontaktId: 'c-x' }),
    ], akt, HEUTE);
    expect(w.map(x => x.angebotId)).toEqual(['a1']);
  });
  it('Nachfass-Stufen liegen nie in der Vergangenheit', () => {
    const basis = tagPlus(HEUTE, -9);
    const st = angebotNachfassStufen(basis, HEUTE);
    expect(tagPlus(basis, st[0].tage) > HEUTE).toBe(true);
    expect(st.map(s => s.art)).toEqual(['mail', 'anruf']);
    expect(st[1].tage - st[0].tage).toBe(ANGEBOT_NACHFASSEN.anrufNachTagen);
  });
});

describe('Nächste Schritte: Rangfolge', () => {
  const lead = (id: string, kontakt: string, extra: Partial<LeadZeile> = {}): LeadZeile => ({
    id, hauptKontaktId: kontakt, personen: [{ id: kontakt, name: '', stufe: 'x' }], status: 'im_gespraech', score: { punkte: 85, temperatur: 'heiss' }, ...extra,
  } as unknown as LeadZeile);
  const fu = (id: string, kontakt: string, tageUeber: number, art = 'anruf'): Faellig => ({ id, kontaktId: kontakt, tageUeber, art, faellig: tagPlus(HEUTE, -tageUeber), bezug: { art: 'kontakt', id: kontakt } } as unknown as Faellig);
  const eingang = (x: Partial<AktionEingang> = {}): AktionEingang => ({
    heute: HEUTE, chancen: [], leads: [], faellige: [], angeboteWarten: [], mitOffenemFollowup: new Set(), kontaktFrei: id => !!id && id !== 'c-x', ...x,
  });
  it('Abschluss nah vor Angebot vor heißem Lead vor Follow-up, je Kontakt einer, Top 3', () => {
    const r = naechsteAktionen(eingang({
      chancen: [deal('d1', { stufe: 'abschluss', erwartetAm: tagPlus(HEUTE, 3), kontaktIds: ['c-1'] })],
      angeboteWarten: [{ angebotId: 'an1', kontaktId: 'c-2', basis: tagPlus(HEUTE, -8), tage: 8 }],
      leads: [lead('l1', 'c-3'), lead('l2', 'c-1')],
      faellige: [fu('fu1', 'c-4', 2), fu('fu2', 'c-2', 30)],
    }));
    expect(r).toHaveLength(NAECHSTE_AKTION.top);
    expect(r.map(a => a.art)).toEqual(['abschluss_nah', 'angebot_wartet', 'heisser_lead']);
    expect(new Set(r.map(a => a.kontaktId)).size).toBe(3);
    expect(r[1].karte).toMatchObject({ werkzeug: 'followup_regel_vorbereiten', eingabe: { ab: 'angebot:an1' } });
    expect(r[0].karte.eingabe).toMatchObject({ art: 'followup', followup_art: 'anruf', faellig: HEUTE });
  });
  it('geplanter Schritt, Art. 18, Regel am Angebot, offenes Follow-up nehmen Kandidaten heraus', () => {
    const r = naechsteAktionen(eingang({
      chancen: [deal('d1', { stufe: 'abschluss', erwartetAm: tagPlus(HEUTE, 3), kontaktIds: ['c-1'], naechsterSchritt: { text: '', datum: tagPlus(HEUTE, 1) } })],
      angeboteWarten: [{ angebotId: 'an1', kontaktId: 'c-2', basis: HEUTE, tage: 6 }],
      angeboteMitRegel: new Set(['an1']),
      leads: [lead('l1', 'c-x'), lead('l2', 'c-3')],
      mitOffenemFollowup: new Set(['c-3']),
      faellige: [fu('fu1', 'c-4', 0)],
    }));
    expect(r).toEqual([]);
  });
  it('überfälliges Mail-Follow-up → Text zum Kopieren, Anruf → Leitfaden', () => {
    const r = naechsteAktionen(eingang({ faellige: [fu('fu1', 'c-4', 5, 'mail'), fu('fu2', 'c-5', 3)] }));
    expect(r.map(a => a.karte.eingabe.art)).toEqual(['nachricht_entwurf', 'anruf_leitfaden']);
  });
});

describe('Werkzeuge', () => {
  it('Privat lehnt ab, Team-Konto bekommt nichts', async () => {
    umfeld.sicht = sicht();
    expect(klasse(await anrufVorbereiten({ kontakt: 'c-a' }, '', 'anna', { sicht: 'privat' }))).toBe('sperre');
    umfeld.konto = { imHaushalt: true, operativ: true, business: true };
    expect(klasse(await dealGruendeWerkzeug({}, '', 'anna', { sicht: 'business' }))).toBe('rechte');
    umfeld.konto = { imHaushalt: true, operativ: false, business: true };
  });
  it('anruf_vorbereiten: per Name eindeutig, Antwort ohne Namen und Notizen; Art. 18 per Kennung abgelehnt', async () => {
    umfeld.sicht = sicht();
    const r = await anrufVorbereiten({ kontakt: NAME_A }, '', 'anna', { sicht: 'business' });
    const t = meldungVon(r);
    expect(t).toContain('Kontakt c-a');
    for (const geheim of [NAME_A, FIRMA, NOTIZ]) expect(t).not.toContain(geheim);
    expect(klasse(await anrufVorbereiten({ kontakt: 'c-x' }, '', 'anna', { sicht: 'business' }))).toBe('sperre');
    expect(klasse(await anrufVorbereiten({ kontakt: 'Person-' }, '', 'anna', { sicht: 'business' }))).toBe('eingabe');
  });
  it('vertrieb_naechste_schritte ohne Karten: nur Liste, ohne Namen', async () => {
    umfeld.sicht = sicht();
    const t = meldungVon(await vertriebNaechsteSchritte({ karten: false }, '', 'anna', { sicht: 'business' }));
    expect(t).toContain('NÄCHSTE SCHRITTE');
    for (const geheim of [NAME_A, FIRMA, NOTIZ]) expect(t).not.toContain(geheim);
  });
  it('deal_gruende: nur gezählte Zahlen', async () => {
    umfeld.sicht = sicht();
    const t = meldungVon(await dealGruendeWerkzeug({ nur: 'verloren' }, '', 'anna', { sicht: 'business' }));
    expect(t).toContain('Verloren: keine Deals');
    expect(t).not.toContain('Gewonnen:');
  });
  it('Einordnung, Register und Schemas passen zusammen', () => {
    const namen = [ANRUF_VORBEREITEN, VERTRIEB_NAECHSTE_SCHRITTE, DEAL_GRUENDE_WERKZEUG];
    expect(Object.keys(VERTRIEB_HEBEL_WERKZEUGE)).toEqual(namen);
    expect(Object.keys(VERTRIEB_HEBEL_REGISTER)).toEqual(namen);
    expect(VERTRIEB_HEBEL_WERKZEUG_DEFS.map(d => d.name)).toEqual(namen);
    expect(EINORDNUNG[ANRUF_VORBEREITEN]?.rechte).toBe('lesen');
    expect(EINORDNUNG[DEAL_GRUENDE_WERKZEUG]?.rechte).toBe('lesen');
    expect(EINORDNUNG[VERTRIEB_NAECHSTE_SCHRITTE]?.rechte).toBe('vorschlag');
  });
});
