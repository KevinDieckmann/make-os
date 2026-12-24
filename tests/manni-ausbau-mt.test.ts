// ─── Manni-Ausbau 24.12. · Marketing/Finanzen/Lieferung/Buchung (Kürzel mt) ─────────────────────────────────────────────────────────────
// Je neuer Aktion: Route freigeschaltet und im Register, Lese-Werkzeug da, Körper GENAU wie die Oberfläche (Quelle der Oberfläche mitgelesen),
// Modus Privat sieht keine Business-Aktion und umgekehrt, Geld/Löschen/`freigabe` nie über den Dienstweg (403, ohne die Route zu treffen).
// Erfundene Kennungen, eigener Datenordner, kein Netz.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-ausbau-mt-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-ausbau-mt', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  for (const k of ['MAKE_OS_DATEN_SCHLUESSEL', 'ANTHROPIC_API_KEY', 'BREVO_API_KEY']) delete process.env[k];
});

import { AKTION, aktionPruefen, aktionenFuerSicht, nurMitSitzung } from '@/lib/manni/aktionen';
import { AKTION_ROUTEN, aktionAusfuehren } from '@/lib/manni/aktion-werkzeug';
import { ROUTEN_REGISTER, registerSchluesselFuer } from '@/lib/zugang/routen-register';
import { MANNI_BEREICHE } from '@/lib/manni/werkzeug-wahl';
import { vertragVon } from '@/lib/werkzeuge/register';
import { neuerPunktId } from '@/lib/manni/aktionen/marketing';
import { HAUSHALT_PRUEF_AKTIONEN } from '@/lib/manni/aktionen/privat';
import { BUCHUNG_KARTEN, BUCHUNGSSEITE_KARTEN } from '@/lib/manni/aktionen/buchung';
import { buchungsseiteKarte, buchungsanfragenText } from '@/lib/manni/buchungsanfragen';
import { personenKartenText } from '@/lib/manni/lieferung-lesen';
import { ZUORDNUNGEN } from '@/lib/finanzen/haushalt/entflechtung';

/** Gültige Eingabe je neuer Aktion. */
const GUELTIG: Record<string, Record<string, unknown>> = {
  event_punkt: { event: 'ev-test', text: 'Namensschilder', tageVorher: 2 },
  event_punkt_entfernen: { event: 'ev-test', punkt: 'cl-1' },
  event_checkliste_aufgaben: { event: 'ev-test' },
  event_zielperson: { event: 'ev-test', op: 'hinzu', kontakt: 'c-test' },
  event_nachfassen: { event: 'ev-test', teilnahme: 't-test', ergebnis: 'gespraech' },
  event_liquiplan: { event: 'ev-test' },
  event_loeschen: { event: 'ev-test' },
  mandat_liquiplan: { id: 'm-test', art: 'verknuepfen', postenId: 'lp-test' },
  rechnung_entwurf_aendern: { id: 're-test-0001', titel: 'Beispiel-Leistung', zahlungszielTage: 14 },
  rechnung_entwurf_loeschen: { id: 're-test-0001' },
  haushalt_pruefliste: { quelle: 'zahlung', id: 'z-test', aktion: 'uebernehmen' },
  mandat_person_pruefen: { mandat: 'm-1', karte: 'pk-1' },
  mandat_person_art14: { mandat: 'm-1', karte: 'pk-1', gegebenAm: '2027-01-10', wie: 'kickoff' },
  mandat_person_verknuepfen: { mandat: 'm-1', karte: 'pk-1', kontakt: 'c-test' },
  buchungsseite_loeschen: { id: 'bs-seite-test1' },
};
const NEU = Object.keys(GUELTIG);
const K = 'mk-ausbau-mt-0001';
const an = (id: string, f: Record<string, unknown>, stand?: string) => {
  const p = aktionPruefen(id, f);
  if (!p.ok) throw new Error(`${id}: ${p.fehler}`);
  return AKTION.get(id)!.anfrage(p.felder, K, stand);
};
const quelle = (pfad: string) => readFileSync(pfad, 'utf8');

describe('Katalog', () => {
  it('jede neue Aktion: Route freigeschaltet und im Register, Lese-Werkzeug lesend und in einem Bereich, gültige Eingabe', () => {
    const bereichsWerkzeuge = new Set(MANNI_BEREICHE.flatMap(b => b.werkzeuge));
    for (const id of NEU) {
      const a = AKTION.get(id);
      expect(a, id).toBeTruthy();
      expect(AKTION_ROUTEN[a!.route], `${id}: ${a!.route}`).toBeTypeOf('function');
      expect(JSON.stringify(ROUTEN_REGISTER[registerSchluesselFuer(a!.route)!]), id).toContain(a!.methode);
      expect(a!.liestAus, id).toBeTruthy();
      expect(vertragVon(a!.liestAus!)?.rechteklasse, `${id}: ${a!.liestAus}`).toBe('lesen');
      expect(bereichsWerkzeuge.has(a!.liestAus!), `${id}: ${a!.liestAus}`).toBe(true);
      expect(a!.vorschau(aktionPruefen(id, GUELTIG[id]).ok ? (aktionPruefen(id, GUELTIG[id]) as { felder: Record<string, unknown> }).felder : {}), id).not.toMatch(/undefined|\[object/);
    }
  });

  it('nicht gebaut (mit Grund): kampagne_ergebnis (crm_vorschlag Art kampagnen_ergebnis), buchungslink_senden (buchungslinks_lesen + mail_neu_vorbereiten), buchungsseite_speichern, visitenkarte_aendern', () => {
    for (const id of ['kampagne_ergebnis', 'buchungslink_senden', 'buchungsseite_speichern', 'visitenkarte_aendern']) expect(AKTION.has(id), id).toBe(false);
    expect(quelle('lib/manni/crm-vorschlag.ts')).toContain("'kampagnen_ergebnis'");
    const wahl = quelle('lib/manni/werkzeug-wahl.ts');
    expect(wahl).toMatch(/'buchungslinks_lesen', 'mail_neu_vorbereiten'/);
  });

  it('Modus: Privat sieht nur die Prüfliste, Business nie die Prüfliste', () => {
    const privat = new Set(aktionenFuerSicht('privat').map(a => a.id));
    const business = new Set(aktionenFuerSicht('business').map(a => a.id));
    for (const id of NEU) {
      if (id === 'haushalt_pruefliste') { expect(privat.has(id)).toBe(true); expect(business.has(id)).toBe(false); }
      else { expect(privat.has(id), id).toBe(false); expect(business.has(id), id).toBe(true); }
    }
  });

  it('Gewicht: Geld/Löschen/freigabe nur mit Sitzung — über den Dienstweg 403, ohne die Route zu treffen', async () => {
    const mitSitzung = NEU.filter(id => nurMitSitzung(AKTION.get(id)!)).sort();
    expect(mitSitzung).toEqual(['buchungsseite_loeschen', 'event_checkliste_aufgaben', 'event_liquiplan', 'event_loeschen', 'event_punkt_entfernen', 'haushalt_pruefliste', 'mandat_liquiplan',
      'mandat_person_art14', 'mandat_person_pruefen', 'mandat_person_verknuepfen', 'rechnung_entwurf_aendern', 'rechnung_entwurf_loeschen'].sort());
    const fetchSpion = vi.spyOn(globalThis, 'fetch');
    for (const id of mitSitzung) {
      const p = aktionPruefen(id, GUELTIG[id]);
      expect(p.ok && await aktionAusfuehren(AKTION.get(id)!, p.felder, K, 'person-a', false, 'stand-x'), id).toMatchObject({ status: 403 });
    }
    expect(fetchSpion).not.toHaveBeenCalled();
    fetchSpion.mockRestore();
  });
});

describe('Körper wie die Oberfläche', () => {
  it('Events: Checkliste, Aufgaben, Zielperson, Nachfassen, Budget — eventsPost(id, …) schickt { eventId, ...body }', () => {
    const ui = quelle('components/os/crm/events/gemeinsam.tsx');
    expect(ui).toContain('JSON.stringify({ eventId, ...body })');
    expect(quelle('components/os/crm/events/Checkliste.tsx')).toContain("post({ aktion: 'checkliste-aufgaben' })");
    expect(quelle('components/os/crm/events/Budget.tsx')).toContain("eventsPost(id, { aktion: 'liquiplan' })");
    expect(ui).toContain("{ aktion: 'nachfassen', teilnahmeId: t.id, ergebnis }");
    expect(quelle('components/os/crm/besuche/gemeinsam.tsx')).toContain("{ aktion: 'ziel', aenderung: a }");

    expect(an('event_punkt', GUELTIG.event_punkt)).toEqual({ aktion: 'punkt', eventId: 'ev-test', aenderung: { op: 'neu', punkt: { id: neuerPunktId(K), text: 'Namensschilder', tageVorher: 2 } } });
    expect(an('event_punkt', { event: 'ev-test', punkt: 'cl-1', erledigt: true })).toEqual({ aktion: 'punkt', eventId: 'ev-test', aenderung: { op: 'aendern', id: 'cl-1', felder: { erledigt: true } } });
    // 24.12.: Entfernen = das „×“ der Checkliste (`op: 'weg'`), Wirkung `loeschen` (nur Klick).
    expect(quelle('components/os/crm/events/Checkliste.tsx')).toContain("schicke({ op: 'weg', id: p.id })");
    expect(an('event_punkt_entfernen', GUELTIG.event_punkt_entfernen)).toEqual({ aktion: 'punkt', eventId: 'ev-test', aenderung: { op: 'weg', id: 'cl-1' } });
    expect(AKTION.get('event_punkt_entfernen')!.wirkung).toBe('loeschen');
    expect(aktionPruefen('event_punkt_entfernen', { event: 'ev-test' }).ok).toBe(false);
    expect(an('event_checkliste_aufgaben', GUELTIG.event_checkliste_aufgaben)).toEqual({ aktion: 'checkliste-aufgaben', eventId: 'ev-test' });
    expect(an('event_zielperson', GUELTIG.event_zielperson)).toEqual({ aktion: 'ziel', eventId: 'ev-test', aenderung: { op: 'hinzu', kontaktId: 'c-test' } });
    expect(an('event_zielperson', { event: 'ev-test', op: 'getroffen', firma: 'f-test', getroffen: true })).toEqual({ aktion: 'ziel', eventId: 'ev-test', aenderung: { op: 'getroffen', firmaId: 'f-test', wert: true } });
    expect(an('event_nachfassen', GUELTIG.event_nachfassen)).toEqual({ aktion: 'nachfassen', eventId: 'ev-test', teilnahmeId: 't-test', ergebnis: 'gespraech' });
    expect(an('event_liquiplan', GUELTIG.event_liquiplan)).toEqual({ aktion: 'liquiplan', eventId: 'ev-test' });
  });

  it('Event in den Papierkorb: derselbe Teil-Schritt wie lib/crm/ablage.ts (geloeschtAm + Stand), kein endgültiges Löschen', () => {
    const b = an('event_loeschen', GUELTIG.event_loeschen, 'st-1') as { ops: { liste: string; op: string; id: string; felder: Record<string, unknown>; stand: string }[] };
    expect(b.ops).toHaveLength(1);
    expect(b.ops[0]).toMatchObject({ liste: 'events', op: 'teil', id: 'ev-test', stand: 'st-1' });
    expect(Object.keys(b.ops[0].felder)).toEqual(['geloeschtAm']);
    expect(JSON.stringify(b)).not.toContain("'loeschen'");
  });

  it('Mandat ↔ Liquiplan: { mandatId, aktion, postenId } wie Kunden.tsx — ohne Stand', () => {
    expect(quelle('components/os/crm/Kunden.tsx')).toContain('JSON.stringify({ mandatId: m.id, aktion, postenId })');
    expect(an('mandat_liquiplan', GUELTIG.mandat_liquiplan, 'st')).toEqual({ mandatId: 'm-test', aktion: 'verknuepfen', postenId: 'lp-test' });
    expect(an('mandat_liquiplan', { id: 'm-test', art: 'anlegen' })).toEqual({ mandatId: 'm-test', aktion: 'anlegen' });
  });

  it('Rechnungs-Entwurf: speichern/loeschen wie der Editor — nie Betrag, Positionen, Empfänger; nie die Nummer', () => {
    const ed = quelle('components/os/rechnung/Editor.tsx');
    expect(ed).toContain("aktion: 'speichern', id: start.id, stand: standRef.current, felder:");
    expect(ed).toContain("aktion: 'loeschen', id: start.id, stand: standRef.current");
    expect(an('rechnung_entwurf_aendern', GUELTIG.rechnung_entwurf_aendern, 'f-1')).toEqual({ aktion: 'speichern', id: 're-test-0001', stand: 'f-1', felder: { titel: 'Beispiel-Leistung', zahlungszielTage: 14 } });
    expect(an('rechnung_entwurf_loeschen', GUELTIG.rechnung_entwurf_loeschen, 'f-1')).toEqual({ aktion: 'loeschen', id: 're-test-0001', stand: 'f-1' });
    const felder = Object.keys(AKTION.get('rechnung_entwurf_aendern')!.felder);
    for (const f of ['positionen', 'betrag', 'empfaenger', 'kunde', 'steuerHinweis', 'mandatId']) expect(felder, f).not.toContain(f);
    expect(aktionPruefen('rechnung_entwurf_aendern', { id: 'RE-2026-001', titel: 'x' }).ok).toBe(false);
    expect(aktionPruefen('rechnung_entwurf_aendern', { id: 're-test-0001' }).ok).toBe(false);
    expect(aktionPruefen('rechnung_entwurf_aendern', { id: 're-test-0001', zahlungszielTage: 400 }).ok).toBe(false);
    expect(aktionPruefen('rechnung_entwurf_aendern', { id: 're-test-0001', leistungVon: '2027-02-01', leistungBis: '2027-01-01' }).ok).toBe(false);
    // Stand ist Pflicht (fassung, Business-Sicht) — ohne festgehaltenen Stand nichts ausgeführt.
    expect(AKTION.get('rechnung_entwurf_aendern')!.stand).toMatchObject({ feld: 'fassung', abfrage: 'bereich=business' });
  });

  it('Prüfliste: { entscheidungen: [{ quelle, id, aktion }] } wie Pruefliste.tsx; „behalten“ nie, Zuordnungen im Gleichlauf', () => {
    expect(quelle('components/os/haushalt/Pruefliste.tsx')).toContain('JSON.stringify({ entscheidungen })');
    expect(an('haushalt_pruefliste', GUELTIG.haushalt_pruefliste)).toEqual({ entscheidungen: [{ quelle: 'zahlung', id: 'z-test', aktion: 'uebernehmen' }] });
    expect(aktionPruefen('haushalt_pruefliste', { quelle: 'zahlung', id: 'z-test', aktion: 'behalten' }).ok).toBe(false);
    expect([...HAUSHALT_PRUEF_AKTIONEN].filter(a => !['uebernehmen', 'dublette', 'entfernen'].includes(a))).toEqual([...ZUORDNUNGEN]);
    // Die Prüfung gegen die Liste und den privaten Finanzzugang macht privat-aufloesen (Server).
    const auf = quelle('lib/manni/privat-aufloesen.ts');
    expect(auf).toMatch(/case 'haushalt_pruefliste'[\s\S]*privatFinanzZugangFuer[\s\S]*aktionen/);
  });

  it('Personenteil: { aktion, mandatId, id, stand, … } wie Personen.tsx; Stand der Karte aus ?m=<mandat>', () => {
    expect(quelle('components/os/fulfillment/analyse/Personen.tsx')).toContain("{ mandatId, id: k.id, stand: k.stand, ...body }");
    expect(an('mandat_person_pruefen', GUELTIG.mandat_person_pruefen, 's1')).toEqual({ aktion: 'pruefen', mandatId: 'm-1', id: 'pk-1', stand: 's1' });
    expect(an('mandat_person_art14', GUELTIG.mandat_person_art14, 's1')).toEqual({ aktion: 'art14', mandatId: 'm-1', id: 'pk-1', stand: 's1', gegebenAm: '2027-01-10', wie: 'kickoff' });
    expect(an('mandat_person_verknuepfen', GUELTIG.mandat_person_verknuepfen, 's1')).toEqual({ aktion: 'verknuepfen', mandatId: 'm-1', id: 'pk-1', stand: 's1', kontaktId: 'c-test' });
    expect(an('mandat_person_verknuepfen', { mandat: 'm-1', karte: 'pk-1', loesen: true }, 's1')).toMatchObject({ kontaktId: null });
    expect(aktionPruefen('mandat_person_verknuepfen', { mandat: 'm-1', karte: 'pk-1', kontakt: 'person@example.invalid' }).ok).toBe(false);
    expect(AKTION.get('mandat_person_pruefen')!.stand).toMatchObject({ liste: 'karten', idFeld: 'karte', abfrage: 'm={mandat}&space=business' });
    // Kein Löschen und kein Angabe-Entfernen aus dem Gespräch.
    expect(AKTION.has('mandat_person_loeschen')).toBe(false);
  });

  it('Buchungsseite löschen: { aktion: seite-loeschen, id, stand } wie Buchungsseiten.tsx; Stand = geaendert über den Buchungs-Haken', () => {
    expect(quelle('components/os/kalender/Buchungsseiten.tsx')).toContain("aktion: 'seite-loeschen', id: bearbeiten.id, ...(bearbeiten.geaendert ? { stand: bearbeiten.geaendert } : {})");
    expect(an('buchungsseite_loeschen', GUELTIG.buchungsseite_loeschen, '2027-01-01T10:00:00.000Z')).toEqual({ aktion: 'seite-loeschen', id: 'bs-seite-test1', stand: '2027-01-01T10:00:00.000Z' });
    // Ohne Stand schickt die Karte keinen — die Route lehnt dann ab (stand !== geaendert → 409).
    expect(an('buchungsseite_loeschen', GUELTIG.buchungsseite_loeschen)).toEqual({ aktion: 'seite-loeschen', id: 'bs-seite-test1' });
    expect(BUCHUNG_KARTEN.has('buchungsseite_loeschen') && BUCHUNGSSEITE_KARTEN.has('buchungsseite_loeschen')).toBe(true);
    // Die Route nimmt „seite-loeschen“ nie über den Dienstweg.
    expect(quelle('app/api/kalender/buchung/route.ts')).toMatch(/NUR_VON_HAND = new Set\(\[[^\]]*'seite-loeschen'/);
  });
});

describe('Lesen ohne Namen', () => {
  it('buchungsseiteKarte: Stand = geaendert, mit Buchungen keine Karte, aktive Seite sagt es', () => {
    expect(buchungsseiteKarte({ id: 'bs-1', titel: 'Erstgespräch', geaendert: 'g1', aktiv: true }, 0)).toMatchObject({ ok: true, stand: 'g1' });
    expect((buchungsseiteKarte({ id: 'bs-1', titel: 'Erstgespräch', geaendert: 'g1', aktiv: true }, 0) as { zeile: string }).zeile).toMatch(/AKTIV/);
    expect(buchungsseiteKarte({ id: 'bs-1', geaendert: 'g1' }, 2)).toMatchObject({ ok: false });
    expect(buchungsseiteKarte({ id: 'bs-1' }, 0)).toMatchObject({ ok: false });
  });

  it('buchungsanfragen_lage nennt die Business-Seiten mit Kennung', () => {
    expect(buchungsanfragenText([], [{ id: 'bs-1', titel: 'Erstgespräch', aktiv: false }])).toMatch(/BUCHUNGSSEITEN \(Business\): „Erstgespräch“ \[bs-1\] \(aus\)/);
  });

  it('Personenkarten in lieferung_lage: nur Kennung, Status, Mängel, Art.-14-Stufe — nie Name oder Funktion', () => {
    const t = personenKartenText({ karten: [{ id: 'pk-1', name: 'Erika Beispiel', funktion: 'Leitung Einkauf', status: 'entwurf', maengel: ['x'], art14Stand: { stufe: 'offen', faelligAm: '2027-02-01' }, kontaktId: 'c-1' }] });
    expect(t).toMatch(/karte=pk-1 · entwurf · Mängel 1 · Art\. 14 offen \(fällig 2027-02-01\) · Kontakt verknüpft/);
    expect(t).not.toMatch(/Erika|Einkauf/);
    expect(personenKartenText({ karten: [] })).toMatch(/keine/);
  });

  it('events_lage zeigt die Kennungen der Checklisten-Punkte', () => {
    expect(quelle('lib/manni/crm-werkzeuge.ts')).toContain('e.checkliste.map(c => `${c.id}: ${c.text}');
  });
});
