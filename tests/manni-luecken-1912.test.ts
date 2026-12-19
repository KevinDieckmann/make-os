// ─── Manni: drei Lücken aus dem Funktions-Check (19.12.) — Produkte, Beschluss-Entwurf, Social sichtbar ───────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz, kein Modell. Je Punkt geprüft:
//   · geht im Modus Business — als KARTE (Stapel), nichts wird direkt geschrieben; erst das Ja schreibt über die offizielle Route
//   · im Modus Privat abgelehnt (keine Karte, kein Inhalt aus dem Business)
//   · fremder Haushalt bekommt nichts; Konto „nur Business“ nach den Regeln der Route
//   · Stand-Konflikt (seit der Karte geändert) → 409, nichts übernommen; Grenzen → Fehlersatz, nie still gekürzt
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { stapelRoh } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-luecken-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-luecken', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { kontenSaeen, sitzung } from './fixtures/agenten-kern';
import { meldungVon, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { GESELLSCHAFTEN, bereichVonGesellschaft } from '@/lib/einheiten';
import { WEG } from '@/lib/wege';
import type { Vorschlag } from '@/lib/manni/stapel';
import type { Leistung } from '@/lib/crm/typen';

afterAll(() => rmSync(ordner, { recursive: true, force: true }));

const BUSINESS = GESELLSCHAFTEN.find(g => bereichVonGesellschaft(g) === 'business')!;
const PRIVAT = GESELLSCHAFTEN.find(g => bereichVonGesellschaft(g) === 'privat');
const karten = async (art: string) => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === art && v.status === 'offen');
const klasse = (r: WerkzeugRueckgabe) => (typeof r === 'string' ? undefined : r.klasse);
const artVon = (r: WerkzeugRueckgabe) => (typeof r === 'string' ? undefined : r.art);

let db: typeof import('@/lib/store/local-db');
beforeAll(async () => {
  await kontenSaeen();
  db = await import('@/lib/store/local-db');
});

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('1 · Produkte: anlegen und Preis/Preis-Teile ändern (crm_vorschlag)', () => {
  const LEER = { firmen: [], chancen: [], mandate: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] };
  const produkt = (id: string, name: string, extra: Partial<Leistung> = {}): Leistung => ({
    id, name, typ: 'retainer', stufe: 'kern', preis: { betrag: 1000, einheit: 'Monat netto', basis: 'monat' }, preise: [{ id: 'pt-1', art: 'monatlich', betragCent: 100_000, rolle: 'grund' }],
    lieferumfang: [], gesellschaft: BUSINESS, status: 'entwurf', geaendert: '2026-12-01T08:00:00.000Z', ...extra,
  });
  const leistungen = async () => (await (await import('@/lib/crm/speicher')).ladeCrmMitPapierkorb()).leistungen;
  const vorschlag = async (eingabe: Record<string, unknown>, person: string | undefined, sicht: 'privat' | 'business' = 'business') =>
    (await import('@/lib/manni/crm-vorschlag')).crmVorschlag(eingabe, 'http://test', person, { sicht });
  const freigeben = async (v: Vorschlag, person: string) => (await import('@/lib/manni/crm-vorschlag')).CRM_STAPEL_ART.freigeben(v, person, { sitzung: true });

  beforeAll(async () => {
    await db.saveJson('crm', { ...LEER, leistungen: [
      produkt('l-eins', 'Begleitung Beispiel'),
      produkt('l-kombi', 'Paket Beispiel', { preise: [{ id: 'pt-1', art: 'fest', betragCent: 250_000, rolle: 'grund' }, { id: 'pt-2', art: 'je_einheit', betragCent: 50_000, einheit: 'Termin', rolle: 'option' }], preis: { betrag: 2500, einheit: 'pauschal netto', basis: 'einmalig' }, typ: 'sprint' }),
      produkt('l-alt', 'Altpreis Beispiel', { preise: undefined }),
      ...(PRIVAT ? [produkt('l-privat', 'Privat-Einheit Beispiel', { gesellschaft: PRIVAT })] : []),
    ] });
  });

  describe('Regeln (rein)', () => {
    it('Preis-Teile aus der Eingabe: Euro → Cent, Kennungen vom Server, Prüfung wie der Schreibweg — zu viel bzw. zu lang → Fehlersatz, nie gekürzt', async () => {
      const P = await import('@/lib/manni/produkt-vorschlag');
      const ok = P.teileAusEingabe([{ art: 'monatlich', betrag: 2500 }, { art: 'je_einheit', betrag: '1.500,50', einheit: 'Termin', rolle: 'option' }, { art: 'erfolg', text: 'Bonus bei erreichtem Ziel' }], new Set());
      expect(ok).toMatchObject({ ok: true, teile: [{ id: 'pt-1', art: 'monatlich', betragCent: 250_000, rolle: 'grund' }, { id: 'pt-2', art: 'je_einheit', betragCent: 150_050, einheit: 'Termin', rolle: 'option' }, { id: 'pt-3', art: 'erfolg', rolle: 'grund' }] });
      expect(P.teileAusEingabe(Array.from({ length: 13 }, () => ({ art: 'fest', betrag: 1 })), new Set())).toMatchObject({ ok: false, klasse: 'grenze' });
      expect(P.teileAusEingabe([{ art: 'fest', betrag: 1, text: 'x'.repeat(301) }], new Set())).toMatchObject({ ok: false, klasse: 'grenze' });
      expect(P.teileAusEingabe([{ art: 'kostenlos', betrag: 5 }], new Set())).toMatchObject({ ok: false, klasse: 'eingabe' });
      expect(P.teileAusEingabe([{ art: 'geschenkt' }], new Set())).toMatchObject({ ok: false, klasse: 'eingabe' });
      expect(P.teileAusEingabe([{ art: 'fest', betrag: 'viel' }], new Set())).toMatchObject({ ok: false, klasse: 'eingabe' });
      expect(P.teileAusEingabe([], new Set())).toMatchObject({ ok: false, klasse: 'eingabe' });
    });

    it('neues Produkt: immer Entwurf, altes Preisfeld = Hauptpreis; gleicher Name → Konflikt; Privat-Einheit → abgelehnt; Name zu lang → Grenze', async () => {
      const P = await import('@/lib/manni/produkt-vorschlag');
      const r = P.produktNeuPlanen({ name: '  Workshop   Beispiel ', preise: [{ art: 'fest', betrag: 1800 }, { art: 'monatlich', betrag: 400 }], status: 'aktiv' }, []);
      expect(r).toMatchObject({ ok: true, produkt: { name: 'Workshop Beispiel', status: 'entwurf', gesellschaft: 'offen', typ: 'retainer', preis: { betrag: 400, basis: 'monat' } } });
      if (r.ok) { expect(r.produkt.preise).toHaveLength(2); expect(r.nachher).toMatch(/Entwurf/); expect(r.nachher).toMatch(/400 € netto\/Monat/); }
      expect(P.produktNeuPlanen({ name: 'workshop beispiel', preise: [{ art: 'fest', betrag: 1 }] }, [{ id: 'l-x', name: 'Workshop Beispiel' }])).toMatchObject({ ok: false, klasse: 'konflikt' });
      expect(P.produktNeuPlanen({ name: 'x'.repeat(161), preise: [{ art: 'fest', betrag: 1 }] }, [])).toMatchObject({ ok: false, klasse: 'grenze' });
      expect(P.produktNeuPlanen({ name: 'Ohne Preis' }, [])).toMatchObject({ ok: false, klasse: 'eingabe' });
      expect(P.produktNeuPlanen({ name: 'Nur Option', preise: [{ art: 'fest', betrag: 1, rolle: 'option' }] }, [])).toMatchObject({ ok: false, klasse: 'eingabe' });
      if (PRIVAT) expect(P.produktNeuPlanen({ name: 'Privat', gesellschaft: PRIVAT, preise: [{ art: 'fest', betrag: 1 }] }, [])).toMatchObject({ ok: false, klasse: 'rechte', fehler: P.PRODUKT_PRIVAT_EINHEIT });
    });

    it('Preis ändern: ein Teil direkt, mehrere nur mit preis_teil; dazunehmen und entfernen; der letzte Teil bleibt; Altpreis ändert nur das alte Feld', async () => {
      const P = await import('@/lib/manni/produkt-vorschlag');
      const eins = produkt('l-a', 'A');
      expect(P.preisAendernPlanen(eins, { betrag: 1200 })).toMatchObject({ ok: true, felder: { preise: [{ id: 'pt-1', betragCent: 120_000 }] }, vorher: expect.stringContaining('1.000 €'), nachher: expect.stringContaining('1.200 €') });
      expect(P.preisAendernPlanen(eins, { betrag: 1000 })).toMatchObject({ ok: false });
      expect(P.preisAendernPlanen(eins, {})).toMatchObject({ ok: false, klasse: 'eingabe' });
      expect(P.preisAendernPlanen(eins, { teil_weg: 'pt-1' })).toMatchObject({ ok: false, klasse: 'eingabe' });
      const kombi = produkt('l-b', 'B', { preise: [{ id: 'pt-1', art: 'fest', betragCent: 250_000, rolle: 'grund' }, { id: 'pt-2', art: 'je_einheit', betragCent: 50_000, einheit: 'Termin', rolle: 'option' }] });
      const ohne = P.preisAendernPlanen(kombi, { betrag: 3000 });
      expect(ohne).toMatchObject({ ok: false, klasse: 'eingabe' });
      if (!ohne.ok) expect(ohne.fehler).toMatch(/pt-1 = .*pt-2 = /);
      expect(P.preisAendernPlanen(kombi, { betrag: 600, preis_teil: 'pt-2' })).toMatchObject({ ok: true, felder: { preise: [{ id: 'pt-1', betragCent: 250_000 }, { id: 'pt-2', betragCent: 60_000 }] } });
      expect(P.preisAendernPlanen(kombi, { teil_weg: 'pt-2', preise: [{ art: 'monatlich', betrag: 300 }] })).toMatchObject({ ok: true, felder: { preise: [{ id: 'pt-1' }, { id: 'pt-3', art: 'monatlich', betragCent: 30_000 }] } });
      expect(P.preisAendernPlanen(kombi, { teil_weg: 'pt-1' })).toMatchObject({ ok: false }); // kein Teil mehr, der immer gilt
      const alt = produkt('l-c', 'C', { preise: undefined });
      const nurBetrag = P.preisAendernPlanen(alt, { betrag: 1500 });
      expect(nurBetrag).toMatchObject({ ok: true, felder: { preis: { betrag: 1500, basis: 'monat' } } });
      if (nurBetrag.ok) expect(nurBetrag.felder.preise).toBeUndefined();
      expect(P.preisAendernPlanen(alt, { preise: [{ art: 'erfolg', text: 'Bonus' }] })).toMatchObject({ ok: true, felder: { preise: [{ id: 'pt-1', art: 'monatlich', betragCent: 100_000 }, { id: 'pt-2', art: 'erfolg' }] } });
      if (PRIVAT) expect(P.preisAendernPlanen(produkt('l-p', 'P', { gesellschaft: PRIVAT }), { betrag: 5 })).toMatchObject({ ok: false, klasse: 'rechte' });
    });
  });

  it('Schema: die neuen Arten und Felder gehen durch die Hülle (fuehreAus) — und legen NUR eine Karte', async () => {
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    const vorher = JSON.stringify(await leistungen());
    const r = await fuehreAus('crm_vorschlag', { art: 'produkt_anlegen', name: 'Sprint Beispiel', preise: [{ art: 'fest', betrag: 4800 }, { art: 'je_einheit', betrag: 600, einheit: 'Zusatztag', rolle: 'option' }], text: 'Fünf Tage gemeinsam am Ergebnis.' }, 'http://test', { person: 'person-a', sicht: 'business' });
    expect(r.ergebnis, r.text).toMatchObject({ ok: true, art: 'braucht_freigabe' });
    expect(r.text).toMatch(/NICHT AUSGEFÜHRT/);
    expect(JSON.stringify(await leistungen())).toBe(vorher); // Karte statt Direktwirkung
    const [karte] = (await karten('crm')).filter(v => v.eingabe.art === 'produkt_anlegen');
    expect(karte).toMatchObject({ werkzeug: 'crm_vorschlag', person: 'person-a', vorher: 'noch nicht im Katalog' });
    expect(karte.nachher).toMatch(/4\.800 € netto einmalig/);
    expect(karte.nachher).toMatch(/optional: 600 € netto je Zusatztag/);
    expect(karte.bereich).toBe('business');

    // Eine andere Person des Haushalts gibt nicht frei; das Ja der Person schreibt über die Route (Säuberer, Entwurf, gespiegelter Preis).
    expect(await freigeben(karte, 'person-b')).toMatchObject({ ok: false, status: 403 });
    const ja = await freigeben(karte, 'person-a');
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    const neu = (await leistungen()).find(l => l.name === 'Sprint Beispiel')!;
    expect(neu).toMatchObject({ id: `l-${karte.id}`, status: 'entwurf', typ: 'sprint', preis: { betrag: 4800, basis: 'einmalig' }, angebot: { leistungstext: 'Fünf Tage gemeinsam am Ergebnis.' }, geaendertVon: 'person-a' });
    expect(neu.preise).toHaveLength(2);
    // Zweites Ja: nichts doppelt.
    expect(await freigeben(karte, 'person-a')).toMatchObject({ ok: false, status: 409 });
    expect((await leistungen()).filter(l => l.name === 'Sprint Beispiel')).toHaveLength(1);
    // Derselbe Name noch einmal → keine zweite Karte.
    const doppelt = await vorschlag({ art: 'produkt_anlegen', name: 'sprint beispiel', preise: [{ art: 'fest', betrag: 1 }] }, 'person-a');
    expect(klasse(doppelt)).toBe('konflikt');
  });

  it('Preis ändern: Karte zeigt vorher → nachher; seit der Karte geändert → 409, nichts übernommen; danach neu vorbereitet → übernommen', async () => {
    const r = await vorschlag({ art: 'produkt_preis', leistung: 'Begleitung Beispiel', betrag: 1200 }, 'person-a');
    expect(artVon(r), meldungVon(r)).toBe('braucht_freigabe');
    expect(meldungVon(r)).toMatch(/1\.000 € netto\/Monat → 1\.200 € netto\/Monat/);
    const karte = (await karten('crm')).find(v => v.eingabe.art === 'produkt_preis' && v.eingabe.leistungId === 'l-eins')!;
    expect(karte.vorher).toMatch(/1\.000 €/);
    expect(karte.nachher).toMatch(/1\.200 €/);
    expect((await leistungen()).find(l => l.id === 'l-eins')!.preise![0].betragCent).toBe(100_000); // noch nichts geschrieben

    // Inzwischen ändert jemand das Produkt von Hand (über die Route, wie die Oberfläche).
    const route = await import('@/app/api/crm/bestand/route');
    const hand = await route.PATCH(new Request('http://test/api/crm/bestand', { method: 'PATCH', headers: sitzung('person-b'), body: JSON.stringify({ ops: [{ liste: 'leistungen', op: 'teil', id: 'l-eins', felder: { beschreibung: 'Von Hand ergänzt.' } }] }) }));
    expect(hand.status).toBe(200);
    expect(await freigeben(karte, 'person-a')).toMatchObject({ ok: false, status: 409 });
    expect((await leistungen()).find(l => l.id === 'l-eins')!.preise![0].betragCent).toBe(100_000);
    expect((await karten('crm')).some(v => v.id === karte.id)).toBe(true); // die Karte bleibt offen

    // Neu vorbereitet (frischer Stand) → übernommen; das alte Preisfeld folgt der Karte.
    await (await import('@/lib/manni/stapel')).entscheide(karte.id, 'abgelehnt', { von: 'person-a', grund: 'veraltet' });
    const r2 = await vorschlag({ art: 'produkt_preis', leistung: 'l-eins', betrag: 1200 }, 'person-a');
    expect(artVon(r2), meldungVon(r2)).toBe('braucht_freigabe');
    const karte2 = (await karten('crm')).find(v => v.eingabe.art === 'produkt_preis' && v.eingabe.leistungId === 'l-eins')!;
    expect(await freigeben(karte2, 'person-a')).toMatchObject({ ok: true });
    expect((await leistungen()).find(l => l.id === 'l-eins')).toMatchObject({ preise: [{ id: 'pt-1', betragCent: 120_000 }], preis: { betrag: 1200 }, beschreibung: 'Von Hand ergänzt.' });
  });

  it('mehrere Preis-Teile: ohne preis_teil ein Fehlersatz mit den Kennungen (keine Karte); Teil dazu über die Route gespeichert', async () => {
    const vorher = (await karten('crm')).length;
    const r = await vorschlag({ art: 'produkt_preis', leistung: 'l-kombi', betrag: 2800 }, 'person-a');
    expect(klasse(r)).toBe('eingabe');
    expect(meldungVon(r)).toMatch(/pt-1 = .*pt-2 = /);
    expect((await karten('crm')).length).toBe(vorher);
    const r2 = await vorschlag({ art: 'produkt_preis', leistung: 'l-alt', preise: [{ art: 'erfolg', text: 'Bonus bei erreichtem Ziel' }] }, 'person-a');
    expect(artVon(r2), meldungVon(r2)).toBe('braucht_freigabe');
    const karte = (await karten('crm')).find(v => v.eingabe.leistungId === 'l-alt')!;
    expect(await freigeben(karte, 'person-a')).toMatchObject({ ok: true });
    expect((await leistungen()).find(l => l.id === 'l-alt')!.preise).toMatchObject([{ id: 'pt-1', art: 'monatlich', betragCent: 100_000 }, { id: 'pt-2', art: 'erfolg', text: 'Bonus bei erreichtem Ziel' }]);
  });

  it('Modus Privat: abgelehnt — keine Karte, kein Name, kein Preis in der Antwort', async () => {
    const { PRODUKT_NUR_BUSINESS } = await import('@/lib/manni/produkt-vorschlag');
    const vorher = (await karten('crm')).length;
    for (const eingabe of [{ art: 'produkt_preis', leistung: 'l-kombi', betrag: 2800, preis_teil: 'pt-1' }, { art: 'produkt_anlegen', name: 'Privat gefragt', preise: [{ art: 'fest', betrag: 10 }] }]) {
      const r = await vorschlag(eingabe, 'person-a', 'privat');
      expect(r).toMatchObject({ ok: false, art: 'abgelehnt', klasse: 'rechte', meldung: PRODUKT_NUR_BUSINESS });
      expect(meldungVon(r)).not.toMatch(/Paket Beispiel|2\.500|2\.800/);
    }
    // Auch durch die Hülle (wie im Gespräch): nichts im Stapel.
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    const h = await fuehreAus('crm_vorschlag', { art: 'produkt_preis', leistung: 'l-kombi', betrag: 2800, preis_teil: 'pt-1' }, 'http://test', { person: 'person-a', sicht: 'privat' });
    expect(h.ok).toBe(false);
    expect(h.gestapelt).toBe(false);
    expect((await karten('crm')).length).toBe(vorher);
  });

  it('fremder Haushalt und ohne Person: nichts; Konto „nur Business“: Business-Produkt ja (Regel der Route), Privat-Einheit nie', async () => {
    const vorher = (await karten('crm')).length;
    expect(klasse(await vorschlag({ art: 'produkt_preis', leistung: 'l-kombi', betrag: 2800, preis_teil: 'pt-1' }, 'gast'))).toBe('rechte');
    expect(klasse(await vorschlag({ art: 'produkt_preis', leistung: 'l-kombi', betrag: 2800, preis_teil: 'pt-1' }, undefined))).toBe('rechte');
    expect((await karten('crm')).length).toBe(vorher);
    if (PRIVAT) {
      for (const person of ['person-a', 'team-c']) expect(klasse(await vorschlag({ art: 'produkt_preis', leistung: 'l-privat', betrag: 5 }, person)), person).toBe('rechte');
      expect((await karten('crm')).length).toBe(vorher);
    }
    const r = await vorschlag({ art: 'produkt_preis', leistung: 'l-kombi', betrag: 2800, preis_teil: 'pt-1' }, 'team-c');
    expect(artVon(r), meldungVon(r)).toBe('braucht_freigabe');
    const karte = (await karten('crm')).find(v => v.person === 'team-c')!;
    // Nur die Person, für die vorbereitet wurde.
    expect(await freigeben(karte, 'person-a')).toMatchObject({ ok: false, status: 403 });
    expect(await freigeben(karte, 'team-c')).toMatchObject({ ok: true });
    expect((await leistungen()).find(l => l.id === 'l-kombi')!.preise![0].betragCent).toBe(280_000);
  });

  it('Grenzen kommen als Satz — nie gekürzt, keine Karte', async () => {
    const vorher = (await karten('crm')).length;
    expect(klasse(await vorschlag({ art: 'produkt_anlegen', name: 'N'.repeat(161), preise: [{ art: 'fest', betrag: 1 }] }, 'person-a'))).toBe('grenze');
    expect(klasse(await vorschlag({ art: 'produkt_anlegen', name: 'Zu viel Text', preise: [{ art: 'fest', betrag: 1 }], text: 'x'.repeat(6001) }, 'person-a'))).toBe('grenze');
    expect(klasse(await vorschlag({ art: 'produkt_preis', leistung: 'l-kombi', preise: Array.from({ length: 11 }, () => ({ art: 'fest', betrag: 1 })) }, 'person-a'))).toBe('grenze');
    expect((await karten('crm')).length).toBe(vorher);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('2 · Beschluss-Entwurf anlegen (aktion_vorbereiten › beschluss_entwurf)', () => {
  const FELDER = { gesellschaft: BUSINESS, titel: 'Bestellung einer weiteren Geschäftsführung', art: 'gesellschafterbeschluss', datum: '2026-12-19', inhalt: 'Die Gesellschafter beschließen …' };
  const vorbereiten = async (felder: Record<string, unknown>, person?: string, sicht: 'privat' | 'business' = 'business') =>
    (await import('@/lib/manni/aktion-werkzeug')).AKTION_WERKZEUGE.aktion_vorbereiten.lauf({ aktion: 'beschluss_entwurf', felder }, 'http://test', person, { sicht });
  const ja = async (v: Vorschlag, person: string, sitzungJa = true) => (await import('@/lib/manni/aktion-werkzeug')).MANNI_STAPEL_ART.freigeben(v, person, { sitzung: sitzungJa });
  const beschluesse = async (g = BUSINESS) => {
    const { ladeRegister } = await import('@/lib/gesellschaften/server');
    const { gesellschaftVon } = await import('@/lib/gesellschaften/modell');
    return gesellschaftVon(await ladeRegister('haus-a'), g)?.beschluesse ?? [];
  };

  it('Katalog: dieselben Arten und Gremien wie das Register; Status steht fest auf „entwurf“, eine Nummer kommt nie aus der Eingabe', async () => {
    const { AKTION, aktionPruefen, BESCHLUSS_ARTEN_IDS, BESCHLUSS_GREMIEN_IDS, BESCHLUSS_NUR_BUSINESS } = await import('@/lib/manni/aktionen');
    const { BESCHLUSS_ARTEN, GREMIEN } = await import('@/lib/gesellschaften/modell');
    expect([...BESCHLUSS_ARTEN_IDS]).toEqual(BESCHLUSS_ARTEN.map(a => a.id));
    expect([...BESCHLUSS_GREMIEN_IDS]).toEqual(GREMIEN.map(g => g.id));
    const def = AKTION.get('beschluss_entwurf')!;
    expect(def).toMatchObject({ bereich: 'unternehmen', wirkung: 'intern', route: '/api/gesellschaften', methode: 'PATCH', stand: { liste: 'gesellschaften', feld: 'stand', idFeld: 'gesellschaft' } });
    const p = aktionPruefen('beschluss_entwurf', { ...FELDER, status: 'gefasst', nummer: { jahr: 2026, nr: 1 } });
    expect(p.ok).toBe(true);
    if (p.ok) {
      const body = p.def.anfrage(p.felder, 'mk-x', 'stand-x') as { eintrag: Record<string, unknown> };
      expect(body).toMatchObject({ id: BUSINESS, stand: 'stand-x', liste: 'beschluesse', eintrag: { status: 'entwurf', datum: '2026-12-19', art: 'gesellschafterbeschluss' } });
      expect(body.eintrag.nummer).toBeUndefined();
      expect(p.def.vorschau(p.felder)).toMatch(/keine Rechtsberatung/);
      expect(p.def.zeigen?.(p.felder, 'mk-x')).toBe(WEG.beschluss(BUSINESS));
    }
    // Nichts still gekürzt: zu lang → Fehlersatz.
    expect(aktionPruefen('beschluss_entwurf', { ...FELDER, titel: 'x'.repeat(161) })).toMatchObject({ ok: false, fehler: expect.stringContaining('höchstens 160') });
    expect(aktionPruefen('beschluss_entwurf', { ...FELDER, inhalt: 'x'.repeat(6001) })).toMatchObject({ ok: false, fehler: expect.stringContaining('höchstens 6000') });
    expect(aktionPruefen('beschluss_entwurf', { ...FELDER, art: 'orakel' }).ok).toBe(false);
    expect(aktionPruefen('beschluss_entwurf', { ...FELDER, datum: undefined })).toMatchObject({ ok: false, fehler: expect.stringContaining('datum') });
    if (PRIVAT) expect(aktionPruefen('beschluss_entwurf', { ...FELDER, gesellschaft: PRIVAT })).toMatchObject({ ok: false, fehler: BESCHLUSS_NUR_BUSINESS });
  });

  it('Business: vorbereiten legt NUR eine Karte; das Ja aus der Sitzung schreibt den Entwurf über die Route — ohne Nummer', async () => {
    expect(await beschluesse()).toHaveLength(0);
    const r = await vorbereiten(FELDER, 'person-a');
    expect(artVon(r), meldungVon(r)).toBe('braucht_freigabe');
    expect(meldungVon(r)).toMatch(/NICHT AUSGEFÜHRT/);
    expect(meldungVon(r)).toMatch(/keine Rechtsberatung/);
    expect(await beschluesse()).toHaveLength(0); // Karte statt Direktwirkung
    const [karte] = (await karten('manni')).filter(v => v.eingabe.aktion === 'beschluss_entwurf');
    expect(karte).toMatchObject({ person: 'person-a', bereich: 'business', titel: 'Beschluss-Entwurf anlegen' });
    expect(typeof karte.eingabe.stand).toBe('string');

    // Über den Dienstweg (z. B. Telegram) läuft es nicht durch; eine andere Person gibt nicht frei.
    expect(await ja(karte, 'person-a', false)).toMatchObject({ ok: false });
    expect(await ja(karte, 'person-b')).toMatchObject({ ok: false, status: 403 });
    expect(await beschluesse()).toHaveLength(0);

    const e = await ja(karte, 'person-a');
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    if (e.ok) expect(e.text).toContain(WEG.beschluss(BUSINESS));
    const l = await beschluesse();
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ status: 'entwurf', titel: FELDER.titel, art: 'gesellschafterbeschluss', datum: '2026-12-19', inhalt: FELDER.inhalt });
    expect(l[0].nummer).toBeUndefined();
    expect(l[0].id).toMatch(/^bs-/);
    // Zweites Ja: nichts doppelt.
    expect(await ja(karte, 'person-a')).toMatchObject({ ok: false, status: 409 });
    expect(await beschluesse()).toHaveLength(1);
  });

  it('Stand-Konflikt: die Gesellschaft wurde seit der Karte geändert → 409, kein Beschluss angelegt, Karte bleibt offen', async () => {
    const r = await vorbereiten({ ...FELDER, titel: 'Zweiter Entwurf' }, 'person-a');
    expect(artVon(r), meldungVon(r)).toBe('braucht_freigabe');
    const karte = (await karten('manni')).find(v => (v.eingabe.felder as Record<string, unknown>)?.titel === 'Zweiter Entwurf')!;
    // Jemand ändert den Steckbrief (wie in der Oberfläche).
    const route = await import('@/app/api/gesellschaften/route');
    const lesen = await (await route.GET(new Request('http://test/api/gesellschaften', { headers: sitzung('person-b') }))).json() as { gesellschaften: { id: string; stand: string }[] };
    const stand = lesen.gesellschaften.find(g => g.id === BUSINESS)!.stand;
    const hand = await route.PATCH(new Request('http://test/api/gesellschaften', { method: 'PATCH', headers: sitzung('person-b'), body: JSON.stringify({ id: BUSINESS, stand, felder: { sitz: 'Beispielstadt' } }) }));
    expect(hand.status, JSON.stringify(await hand.clone().json())).toBe(200);
    expect(await ja(karte, 'person-a')).toMatchObject({ ok: false, status: 409 });
    expect((await beschluesse()).some(b => b.titel === 'Zweiter Entwurf')).toBe(false);
    expect((await karten('manni')).some(v => v.id === karte.id)).toBe(true);
  });

  it('Modus Privat: abgelehnt, keine Karte', async () => {
    const { AKTION_NUR_BUSINESS } = await import('@/lib/manni/aktion-werkzeug');
    const vorher = (await karten('manni')).length;
    expect(await vorbereiten({ ...FELDER, titel: 'Aus dem Privat-Modus' }, 'person-a', 'privat')).toMatchObject({ ok: false, klasse: 'rechte', meldung: AKTION_NUR_BUSINESS });
    expect((await karten('manni')).length).toBe(vorher);
  });

  it('nur volle Mitglieder des eigenen Haushalts: Konto „nur Business“, fremder Haushalt, ohne Person → keine Karte; unbekannte bzw. Privat-Gesellschaft → Fehlersatz', async () => {
    const vorher = (await karten('manni')).length;
    const nurBusiness = await vorbereiten({ ...FELDER, titel: 'Von team-c' }, 'team-c');
    expect(artVon(nurBusiness)).not.toBe('braucht_freigabe');
    expect(meldungVon(nurBusiness)).toMatch(/nicht freigegeben|Haushalt/);
    expect(meldungVon(await vorbereiten({ ...FELDER, titel: 'Vom Gast' }, 'gast'))).toMatch(/Haushalt/);
    expect(meldungVon(await vorbereiten({ ...FELDER, titel: 'Ohne Person' }))).toMatch(/Keine Person/);
    expect(meldungVon(await vorbereiten({ ...FELDER, gesellschaft: 'g-gibt-es-nicht' }, 'person-a'))).toMatch(/Nicht gefunden/);
    if (PRIVAT) expect(meldungVon(await vorbereiten({ ...FELDER, gesellschaft: PRIVAT }, 'person-a'))).toMatch(/Privat-Einheit/);
    expect((await karten('manni')).length).toBe(vorher);
    // Volles Mitglied (nicht Inhaberin) darf.
    expect(artVon(await vorbereiten({ ...FELDER, titel: 'Von person-b' }, 'person-b'))).toBe('braucht_freigabe');
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('3 · Social sichtbar in marketing_lage', () => {
  const lesen = async (person: string | undefined, sicht?: 'privat' | 'business') =>
    meldungVon(await (await import('@/lib/manni/werkzeuge')).WERKZEUGE.marketing_lage.lauf({}, 'http://test', person, sicht ? { sicht } : undefined));
  const ids = { offen: '', geheim: '' };

  beforeAll(async () => {
    const S = await import('@/lib/social/server');
    const anlegen = async (ops: unknown[], person: string) => { const r = await S.socialSchreiben(ops, person); expect(r.ok, JSON.stringify(r)).toBe(true); };
    await anlegen([{ op: 'kanal', eintrag: { name: 'Offener Kanal (Beispiel)', plattformen: ['linkedin'] } }], 'person-a');
    await anlegen([{ op: 'kanal', eintrag: { name: 'Nur-ich-Marke (Beispiel)', art: 'person', person: 'person-a', sichtbarkeit: 'person', plattformen: ['linkedin'] } }], 'person-a');
    const d = await S.ladeSocial();
    ids.offen = d.kanaele.find(k => k.name.startsWith('Offener'))!.id;
    ids.geheim = d.kanaele.find(k => k.name.startsWith('Nur-ich'))!.id;
    await anlegen([{ op: 'folge', eintrag: { kanalId: ids.offen, titel: 'Drei Fehler beim Start (Beispiel)', skript: 'SKRIPT-INHALT bleibt draußen.', hooks: [{ text: 'Hook.' }], status: 'entwurf' } }], 'person-a');
    await anlegen([{ op: 'folge', eintrag: { kanalId: ids.geheim, titel: 'Mein persönlicher Beitrag (Beispiel)', skript: 'Text.', hooks: [{ text: 'Hook.' }], status: 'idee' } }], 'person-a');
  });

  it('Business: Zahlen je Kanal und die Titel der eigenen Beiträge — im gekapselten Block, ohne Skript', async () => {
    const t = await lesen('person-a', 'business');
    const [kopf, ...rest] = t.split('\n');
    expect(kopf).toMatch(/^MARKETING · .*Social 2 Kanäle/);
    const block = rest.join('\n');
    expect(block).toMatch(/<fremde_daten/);
    expect(block).toMatch(/Social \(Modul\)/);
    expect(block).toContain(`kanal=${ids.offen} · Offener Kanal (Beispiel) · linkedin · aktiv`);
    expect(block).toMatch(/Beiträge: Entwurf 1 .* 1 warten auf Freigabe · 0 offene Kommentare · 0 offene Nachrichten/);
    expect(block).toContain('„Drei Fehler beim Start (Beispiel)“');
    expect(block).toContain('„Mein persönlicher Beitrag (Beispiel)“'); // die eigene „nur ich“-Marke sieht die Person selbst
    expect(t).not.toContain('SKRIPT-INHALT');
    // Der Titel steht NUR im gekapselten Teil (nie in der Kopfzeile, die als eigene Worte gilt).
    expect(kopf).not.toContain('Drei Fehler');
  });

  it('„nur ich“-Kanal einer Personenmarke: eine andere Person des Haushalts sieht weder Kanal noch Titel', async () => {
    const t = await lesen('person-b', 'business');
    expect(t).toMatch(/Social 1 Kanal/);
    expect(t).toContain('Offener Kanal (Beispiel)');
    expect(t).not.toContain('Nur-ich-Marke');
    expect(t).not.toContain('Mein persönlicher Beitrag');
  });

  it('Modus Privat: die Hülle lehnt das Werkzeug ab; selbst der Leser lädt Social dort nicht', async () => {
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    const r = await fuehreAus('marketing_lage', {}, 'http://test', { person: 'person-a', sicht: 'privat' });
    expect(r.ok).toBe(false);
    expect(r.ergebnis).toMatchObject({ art: 'abgelehnt', klasse: 'rechte' });
    expect(r.text).not.toMatch(/Social|Offener Kanal|Drei Fehler/);
    const direkt = await lesen('person-a', 'privat');
    expect(direkt).not.toMatch(/Social|Offener Kanal|Drei Fehler/);
    // Im Business geht es durch die Hülle.
    const b = await fuehreAus('marketing_lage', {}, 'http://test', { person: 'person-a', sicht: 'business' });
    expect(b.ok, b.text).toBe(true);
    expect(b.text).toContain('Offener Kanal (Beispiel)');
  });

  it('fremder Haushalt und ohne Person: nichts', async () => {
    for (const person of ['gast', 'kunde', undefined]) {
      const t = await lesen(person, 'business');
      expect(t, String(person)).not.toMatch(/Social|Offener Kanal|Drei Fehler/);
    }
  });

  it('rein: Älteres und Verworfenes wird gezählt und gesagt, nie still weggelassen; ohne Kanal ein Satz mit Weg', async () => {
    const { socialBeitraege, socialText, SOCIAL_TAGE_ZURUECK } = await import('@/lib/manni/social-lage');
    const folge = (id: string, status: string, extra: Record<string, unknown> = {}) => ({ id, kanalId: 'sk-1', titel: `Titel ${id}`, skript: 'GEHEIM', hooks: [], quellen: [], kiInhalt: false, status, veroeffentlicht: [], messungen: [], geaendert: 'x', ...extra }) as never;
    const d = { folgen: [
      folge('f-neu', 'veroeffentlicht', { veroeffentlicht: [{ plattform: 'linkedin', am: '2026-12-10T09:00:00.000Z' }] }),
      folge('f-alt', 'veroeffentlicht', { veroeffentlicht: [{ plattform: 'linkedin', am: '2026-09-01T09:00:00.000Z' }] }),
      folge('f-weg', 'verworfen'),
      folge('f-plan', 'geplant', { geplantAm: '2026-12-22', geplantUm: '09:00' }),
      folge('f-idee', 'idee'),
    ] };
    const b = socialBeitraege(d, '2026-12-19');
    expect(b.liste.map(x => x.id)).toEqual(['f-plan', 'f-idee', 'f-neu']);
    expect(b).toMatchObject({ aelter: 1, verworfen: 1 });
    expect(SOCIAL_TAGE_ZURUECK).toBe(30);
    const lage = { kanaele: [{ id: 'sk-1', name: 'Kanal Beispiel', plattformen: ['linkedin'], aktiv: true, agent: false, folgen: { geplant: 1, idee: 1, veroeffentlicht: 2, verworfen: 1 }, geplant_7_tage: 1, luecken_7_tage: 2, wartet_freigabe: 0, offene_kommentare: 3, offene_dms: 1 }] };
    const t = socialText(lage, d, '2026-12-19');
    expect(t).toMatch(/nächste 7 Tage: 1 geplant, 2 freie Plätze/);
    expect(t).toMatch(/3 offene Kommentare · 1 offene Nachricht/);
    expect(t).toMatch(/folge=f-plan · „Titel f-plan“ · kanal=sk-1 · Geplant · Termin 2026-12-22 09:00/);
    expect(t).toMatch(/Dazu nur gezählt: 1 älterer veröffentlichter Beitrag · 1 verworfener/);
    expect(t).not.toContain('GEHEIM');
    expect(t).not.toContain('Titel f-alt');
    expect(socialText({ kanaele: [] }, { folgen: [] }, '2026-12-19')).toContain(WEG.marketing('social'));
  });
});
