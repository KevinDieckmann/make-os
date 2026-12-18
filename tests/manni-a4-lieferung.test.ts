// Paket A4 (18.12., Vision Control): Produkte, Mandate, Lieferung, Prozesse im Gespräch mit Manni.
// Rein geprüft: Textformen ohne Text Dritter, Auswahl der Lieferwoche, Schritte der Abläufe, Aktions-Katalog, Werkzeug-Wahl, Bühnen-Art.
import { describe, expect, it } from 'vitest';
import {
  ausloeserText, fallText, landkarteText, lieferGewicht, lieferLageText, lieferZeilen, offeneSchritte, prozessText, startKandidaten,
  LIEFERUNG_WERKZEUG_DEFS, LIEFERUNG_LAGE, PROZESS_ANSEHEN, lieferungLage, prozessAnsehen,
} from '@/lib/manni/lieferung-werkzeuge';
import { lwPostenAus, LW, LIEFERWOCHE } from '@/lib/ablauf/arten/lieferwoche';
import { msSchritte, MS_ONBOARDING, MANDAT_START } from '@/lib/ablauf/arten/mandat-start';
import { pvSchritte, PROZESS_VORBEREITEN } from '@/lib/ablauf/arten/prozess-vorbereiten';
import { ABLAUF_ARTEN } from '@/lib/ablauf/arten';
import { AKTION, aktionPruefen, knotenListe } from '@/lib/manni/aktionen';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { MANNI_BEREICHE, MANNI_BUEHNE, MANNI_GRENZE, manniWerkzeugWahl } from '@/lib/manni/werkzeug-wahl';
import { BUEHNEN_DATENSATZ } from '@/lib/manni/buehne-datensatz';
import { ABLAUF_WERKZEUG_DEFS } from '@/lib/manni/ablauf-werkzeuge';
import { istWerkzeugErgebnis } from '@/lib/werkzeuge/vertrag';

const FREMD = 'Kunde Beispiel GmbH';

describe('lieferung_lage — Text ohne Kunde, Titel, Hänger-Text', () => {
  const zeilen = lieferZeilen([
    { mandatId: 'm-1', kunde: FREMD, titel: FREMD, paket: FREMD, status: 'laeuft', phaseNr: 2, phasenAnzahl: 5, fortschritt: 40.4,
      schrittLage: { wartetAuf: 'intern', faelligAm: '2026-12-10', ueberfaellig: true },
      naechster: { id: 'k-1', aktion: { art: 'abhaken', knotenId: 'k-1', ids: ['k-1', 'k-1a'], kunde: FREMD } },
      onboarding: { erledigt: 3, gesamt: 8, fertig: false }, haengt: [{ schwere: 'rot', text: FREMD }], health: 'gelb' },
    { mandatId: 'm-2', kunde: FREMD, status: 'onboarding', fortschritt: 5 },
  ]);
  const text = lieferLageText(zeilen, startKandidaten([{ mandatId: 'm-3', kunde: FREMD, vorlage: { id: 'fp-paket', titel: FREMD } }]), [{ id: 'fp-paket', titel: 'Paket A' }]);
  it('trägt Kennungen, Zahlen, nächsten Schritt — nie den Kunden', () => {
    expect(text).not.toContain(FREMD);
    expect(text).toContain('Mandat m-1');
    expect(text).toContain('Phase 2/5');
    expect(text).toContain('[k-1] abhaken');
    expect(text).toContain('ÜBERFÄLLIG');
    expect(text).toContain('hängt 1 (rot 1)');
    expect(text).toContain('Mandat m-3 · Vorschlag Vorlage fp-paket');
  });
  it('überfällig zuerst', () => {
    expect(lieferGewicht(zeilen[0])).toBeGreaterThan(lieferGewicht(zeilen[1]));
    expect(text.indexOf('m-1')).toBeLessThan(text.indexOf('m-2'));
  });
  it('Fall im Detail: Zusatz-Schritte ohne Titel, Bausteine und Phasen nicht als Schritt', () => {
    const kn = [
      { id: 'ph-1', titel: 'Phase', status: 'offen' },
      { id: 'k-1', elternId: 'ph-1', titel: 'Eigener Schritt', status: 'offen', faelligAm: '2026-12-20' },
      { id: 'b-1', elternId: 'k-1', titel: 'Baustein', status: 'offen', bausteinId: 'x' },
      { id: 'x-1', elternId: 'ph-1', titel: FREMD, status: 'offen', extra: true },
      { id: 'fk-ob-willkommen', elternId: 'ph-1', titel: 'Willkommen', status: 'offen' },
      { id: 'k-2', elternId: 'ph-1', titel: 'Fertig', status: 'erledigt' },
    ];
    expect(offeneSchritte(kn).map(k => k.id)).toEqual(['k-1', 'x-1', 'fk-ob-willkommen']);
    const t = fallText('m-1', { status: 'laeuft', vorlageId: 'fp-paket', knoten: kn }, { schritte: [{ schluessel: 'willkommen', erfuellt: false }] });
    expect(t).not.toContain(FREMD);
    expect(t).toContain('[k-1] „Eigener Schritt“ offen · fällig 2026-12-20');
    expect(t).toContain('[x-1] offen · Zusatz-Schritt');
    expect(t).toContain('Onboarding — wird abgeleitet');
    expect(fallText('m-9', null, null, { mandatId: 'm-9', vorlage: 'fp-a' })).toContain('Vorgeschlagene Vorlage fp-a');
  });
});

describe('prozess_ansehen — Landkarte mit Auslösern', () => {
  it('Auslöser in eigenen Worten', () => {
    expect(ausloeserText({ art: 'hand' } as never)).toBe('von Hand');
    expect(ausloeserText({ art: 'zeitplan', rhythmus: 'woche', uhrzeit: '08:00', tage: [1] } as never)).toContain('Zeitplan woche 08:00');
    expect(ausloeserText({ art: 'datum', feld: 'mandat.start', versatzTage: -3 } as never)).toContain('mandat.start -3 Tage');
    expect(ausloeserText(undefined)).toBe('ohne Auslöser');
  });
  it('Landkarte und Prozess', () => {
    const l = landkarteText([{ id: 'pz-abcd', titel: 'Onboarding', status: 'aktiv', quelle: 'werkstatt', version: 2, ausloeser: ['von Hand'] }, { id: 'fp-x', titel: 'Paket', status: null, quelle: 'fulfillment', version: 1, ausloeser: [] }]);
    expect(l).toContain('1 aktiv');
    expect(l).toContain('startet: von Hand');
    expect(l).toContain('Paket des Fulfillments');
    const d = { knoten: [{ id: 'a', titel: 'Start', rang: 0, form: 'ausloeser', ausloeser: { art: 'hand' } }] } as never;
    const t = prozessText({ id: 'pz-abcd', titel: 'Onboarding', status: 'aktiv', version: 2, ausEntwurf: false }, d,
      [{ schritt: { id: 's1', titel: 'Kick-off', rang: 1, form: 'schritt', dauerTage: 2 } as never, phase: { id: 'p', titel: 'Phase 1', rang: 0 } as never }],
      [{ id: 'pl-1', status: 'fertig', start: '2026-12-01T10:00:00Z', aktuell: null }]);
    expect(t).toContain('AUSLÖSER: von Hand');
    expect(t).toContain('1. [s1] Kick-off — schritt · 2 Tage (Phase „Phase 1“)');
    expect(t).toContain('LÄUFE (1): fertig 1');
  });
});

describe('Ablauf-Arten A4', () => {
  it('sind eingetragen, Business, mit Aktionen', () => {
    for (const a of [LIEFERWOCHE, MANDAT_START, PROZESS_VORBEREITEN]) {
      expect(ABLAUF_ARTEN).toContain(a);
      expect(a.bereich).toBe('business');
    }
  });
  it('Lieferwoche friert nur Fälliges/Überfälliges/Hängendes ein, nur Kennungen', () => {
    const z = lieferZeilen([
      { mandatId: 'a', naechster: { id: 'k', aktion: { art: 'abhaken', knotenId: 'k', ids: ['k'] } }, schrittLage: { faelligAm: '2026-12-20' } },
      { mandatId: 'b', naechster: { id: 'k', aktion: { art: 'ja-nein', knotenId: 'k' } }, schrittLage: { faelligAm: '2027-02-01' } },
      { mandatId: 'c', naechster: { id: 'k', aktion: { art: 'entwurf', knotenId: 'k' } }, schrittLage: { ueberfaellig: true } },
      { mandatId: 'd', haengt: [{ schwere: 'gelb' }] },
    ]);
    const p = lwPostenAus(z, '2026-12-18', lieferGewicht);
    expect(p.map(x => x.mandat)).toEqual(['c', 'a']);
    expect(p[1]).toEqual({ mandat: 'a', knoten: 'k', ids: ['k'], art: 'abhaken', ueberfaellig: false, faellig: '2026-12-20', haengt: 0 });
    expect(p[0].ids).toEqual([]);
    expect(LW.maxPosten).toBeLessThanOrEqual(58);
  });
  it('Mandat starten: Start + acht Onboarding-Punkte + Abschluss, Ziel Fall', () => {
    const s = msSchritte('m-1', {});
    expect(s).toHaveLength(MS_ONBOARDING.length + 2);
    expect(s[1]).toMatchObject({ id: 'ob-willkommen', ziel: { seite: 'fall', kennung: 'm-1' } });
    expect(s.at(-1)?.id).toBe('abschluss');
  });
  it('Prozess vorbereiten: je Schritt einer, Grenze mit Satz statt kürzen', () => {
    const s = pvSchritte('pz-abcd', [{ id: 'a', form: 'schritt' }, { id: 'b', form: 'entscheidung' }]);
    expect(Array.isArray(s) && s.map(x => x.id)).toEqual(['p1', 'p2', 'start', 'abschluss']);
    const zuViel = pvSchritte('pz-abcd', Array.from({ length: 59 }, (_, i) => ({ id: `k${i}`, form: 'schritt' })));
    expect('fehler' in zuViel && zuViel.fehler).toContain('höchstens 58');
    expect('fehler' in pvSchritte('pz-abcd', [])).toBe(true);
  });
  it('Schemas der Ablauf-Werkzeuge tragen die neuen Felder additiv', () => {
    const start = ABLAUF_WERKZEUG_DEFS[0].input_schema.properties as Record<string, unknown>;
    const weiter = ABLAUF_WERKZEUG_DEFS[1].input_schema.properties as unknown as Record<string, { enum?: string[] }>;
    expect(Object.keys(start)).toEqual(expect.arrayContaining(['mandat', 'vorlage', 'prozess']));
    expect(weiter.aktion.enum).toContain('starten');
    for (const a of [LIEFERWOCHE, MANDAT_START, PROZESS_VORBEREITEN]) for (const x of a.aktionen) expect(weiter.aktion.enum).toContain(x);
    expect(JSON.stringify(ABLAUF_WERKZEUG_DEFS)).not.toMatch(/space|bereich"\s*:/);
  });
});

describe('Aktions-Katalog: Lieferung', () => {
  it('fall_schritt baut die Ops wie der Haken im Fall', () => {
    const p = aktionPruefen('fall_schritt', { mandat: 'm-1', knoten: 'k-1, k-1a, k-1' });
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.def.anfrage(p.felder, 'kenn-12345678')).toEqual({ mandatId: 'm-1', ops: [{ op: 'knoten-status', id: 'k-1', status: 'erledigt' }, { op: 'knoten-status', id: 'k-1a', status: 'erledigt' }] });
    expect(knotenListe(' , a,b ,a')).toEqual(['a', 'b']);
  });
  it('fall_starten ist wiederholbar (anfrageId = Kennung der Karte), fall_notiz verlangt alle Pflichtfelder', () => {
    const p = aktionPruefen('fall_starten', { mandat: 'm-1', vorlage: 'fp-x' });
    expect(p.ok && p.def.anfrage(p.felder, 'kenn-12345678')).toEqual({ aktion: 'starten', mandatId: 'm-1', vorlageId: 'fp-x', anfrageId: 'kenn-12345678' });
    expect(aktionPruefen('fall_notiz', { mandat: 'm-1', anlass: 'x' }).ok).toBe(false);
    for (const id of ['fall_starten', 'fall_schritt', 'fall_notiz']) expect(AKTION.get(id)?.wirkung).toBe('intern');
  });
});

describe('Verdrahtung', () => {
  it('Werkzeuge mit Vertrag lesen, Schema ohne Bereich-Feld', () => {
    expect(EINORDNUNG[LIEFERUNG_LAGE]?.rechte).toBe('lesen');
    expect(EINORDNUNG[PROZESS_ANSEHEN]?.rechte).toBe('lesen');
    for (const d of LIEFERUNG_WERKZEUG_DEFS) expect(Object.keys(d.input_schema.properties)).not.toContain('space');
  });
  it('Werkzeug-Wahl: Lieferung und Prozesse im Bereich, Abläufe per Satz, ≤ 20', () => {
    expect(MANNI_BEREICHE.find(b => b.id === 'fulfillment')?.werkzeuge).toContain(LIEFERUNG_LAGE);
    expect(MANNI_BEREICHE.find(b => b.id === 'prozesse')?.werkzeuge).toContain(PROZESS_ANSEHEN);
    for (const text of ['Wie läuft die Lieferung bei den Mandaten?', 'Lass uns die Lieferwoche durchgehen', 'Bereite den Prozess Onboarding vor']) {
      const alle = new Set(MANNI_BEREICHE.flatMap(x => x.werkzeuge).concat(['an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit', 'ansicht_zeigen', 'aktion_vorbereiten']));
      const w = manniWerkzeugWahl({ text, modus: 'business', verfuegbar: alle } as never);
      expect(w.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
      if (/Lieferung bei/.test(text)) expect(w.namen).toContain(LIEFERUNG_LAGE);
      if (/Lieferwoche|Prozess/.test(text)) expect(w.namen).toContain('ablauf_starten');
    }
  });
  it('Bühne kennt die Lieferung (Fall) mit Adresse', () => {
    expect(BUEHNEN_DATENSATZ.fall?.bereich).toBe('business');
    expect(BUEHNEN_DATENSATZ.fall?.weg({ kennung: 'm-1' } as never)).toContain('m-1');
  });
  it('Modus Privat: beide Werkzeuge lehnen ab, ohne zu lesen', async () => {
    for (const f of [lieferungLage, prozessAnsehen]) {
      const r = await f({}, '', 'anna', { sicht: 'privat' });
      expect(istWerkzeugErgebnis(r) && !r.ok && r.klasse).toBe('sperre');
    }
  });
});
