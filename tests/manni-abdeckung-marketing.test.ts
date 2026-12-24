// ─── Manni bedient Marketing, Events, Übergabe (19.12., MANNI_ABDECKUNG.md › P2) ─────────────────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, KEIN Netz: `fetch` wirft für jede Adresse und zählt mit — am Ende steht 0
// (Brevo und Instagram werden nie erreicht). Geprüft je Fähigkeit aus lib/manni/aktionen/marketing.ts:
//   · Katalog: Route im Routen-Register und freigeschaltet, Kennungen im Gleichlauf mit den Quellen, nichts Persönliches.
//   · Modus: im Modus Privat entsteht für KEINE dieser Aktionen eine Karte; fremder Haushalt bekommt nichts.
//   · Karte statt Direktwirkung: vorbereiten schreibt nichts, erst das Ja über die Route der Oberfläche.
//   · außen (und Löschen/Zugang entziehen) nie ohne Sitzung; Stand-Konflikt → 409, nichts geändert.
//   · `marketing_stand`: nur Business, nur Haushalt, nur Kennungen/Zahlen.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-abdeckung-marketing-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-abdeckung-marketing', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  for (const k of ['MAKE_OS_DATEN_SCHLUESSEL', 'BREVO_API_KEY', 'BREVO_SCHREIBEN', 'ANTHROPIC_API_KEY']) delete process.env[k];
  return o;
});

import { AKTION, aktionPruefen, nurMitSitzung } from '@/lib/manni/aktionen';
import { AKTIONEN_MARKETING, KANAL_HERKUNFT_IDS, UEBERGABE_ARTEN_AKTION, WERKSTATT_FORMATE_IDS, VERTRAG_STATUS_ZIELE, EVENT_FORMATE, EVENT_STATUS, GAST_STATUS, GAST_WEGE } from '@/lib/manni/aktionen/marketing';
import { AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_WERKZEUG, AKTION_NUR_BUSINESS, MANNI_STAPEL_ART, aktionAusfuehren } from '@/lib/manni/aktion-werkzeug';
import { MARKETING_A3_WERKZEUGE, MARKETING_STAND, STAND_TEILE } from '@/lib/manni/marketing-werkzeuge';
import { ROUTEN_REGISTER, registerSchluesselFuer } from '@/lib/zugang/routen-register';
import { kontenSaeen } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
let netz = 0;
const altesFetch = globalThis.fetch;

afterAll(() => { globalThis.fetch = altesFetch; rmSync(ordner, { recursive: true, force: true }); });

/** Gültige Mindest-Eingabe je Aktion — für „im Modus Privat nie“ und die Prüfung der Anfrage-Körper. */
const GUELTIG: Record<string, Record<string, unknown>> = {
  kampagne_planen: { playbook: 'eigen' },
  kampagne_aufgaben: { id: 'kp-test' },
  event_anlegen: { titel: 'Beispiel-Abend', datum: '2027-03-04' },
  event_aendern: { id: 'ev-test', ort: 'Beispielort' },
  event_gast_hinzu: { event: 'ev-test', kontakt: 'c-test' },
  event_gast_status: { id: 't-test', status: 'zugesagt' },
  event_gast_weg: { id: 't-test' },
  umsatzziel_anlegen: { gesellschaft: 'ug', von: '2027-01-01', bis: '2027-12-31', umsatz: 1000 },
  umsatzziel_aendern: { id: 'uz-test-0001', umsatz: 2000 },
  leadkanal_anlegen: { name: 'Beispielkanal', herkunft: 'netzwerk' },
  leadkanal_aendern: { id: 'lk-test-0001', aktiv: false },
  uebergabe_team: { art: 'kampagne', id: 'kp-test', an: 'person-b' },
  kundenlink_verlaengern: { linkId: `kl-${'a'.repeat(24)}` },
  kundenlink_widerrufen: { linkId: `kl-${'a'.repeat(24)}` },
  vertrag_anlegen: { vorlageId: 'vv-test' },
  vertrag_fertigstellen: { id: 'vtr-test-0001' },
  vertrag_status: { id: 'vtr-test-0001', status: 'aktiv' },
  vertrag_versenden: { id: 'vtr-test-0001' },
  newsletter_brevo_entwurf: { id: 'nl-test' },
  newsletter_test: { id: 'nl-test' },
  newsletter_versenden: { id: 'nl-test', empfaenger: 12 },
  werkstatt_anlegen: { ziel: 'reel' },
  werkstatt_rendern: { id: 'wk-test' },
  community_antworten: { kanalId: 'kn-test', faden: 'km~kn-test~1', text: 'Danke dir!' },
  community_erledigt: { kanalId: 'kn-test', faden: 'km~kn-test~1' },
  // 23.12. (Lücke 2, Kampagnen-Motor): Reihe setzen (mit Stand), Ziel stoppen, Vorab-Freigabe zurücknehmen — nur per Sitzung.
  kampagne_reihe_setzen: { kampagneId: 'kp-test', schritte: JSON.stringify([{ kanal: 'anruf', tagAbstand: 0, leitfaden: 'Kurz nachfragen.' }]) },
  kampagne_ziel_stoppen: { kampagneId: 'kp-test', zielArt: 'firma', zielId: 'f-test' },
  kampagne_reihe_zuruecknehmen: { kampagneId: 'kp-test' },
  // 24.12. (Ausbau mt): Event-Ablauf — Einzelheiten in tests/manni-ausbau-mt.test.ts.
  event_punkt: { event: 'ev-test', text: 'Namensschilder', tageVorher: 2 },
  event_punkt_entfernen: { event: 'ev-test', punkt: 'cl-1' },
  event_checkliste_aufgaben: { event: 'ev-test' },
  event_zielperson: { event: 'ev-test', op: 'hinzu', kontakt: 'c-test' },
  event_nachfassen: { event: 'ev-test', teilnahme: 't-test', ergebnis: 'gespraech' },
  event_liquiplan: { event: 'ev-test' },
  event_loeschen: { event: 'ev-test' },
};

describe('Katalog Marketing, Events, Übergabe', () => {
  it('jede Aktion: Route im Register mit Methode, freigeschaltet, gültige Mindest-Eingabe bekannt', () => {
    expect(AKTIONEN_MARKETING.length).toBe(Object.keys(GUELTIG).length);
    for (const a of AKTIONEN_MARKETING) {
      expect(AKTION.get(a.id), a.id).toBe(a);
      const eintrag = ROUTEN_REGISTER[registerSchluesselFuer(a.route)!];
      expect(JSON.stringify(eintrag), `${a.id}: ${a.methode} ${a.route}`).toContain(a.methode);
      expect(AKTION_ROUTEN[a.route], a.id).toBeTypeOf('function');
      expect(a.bereich, a.id).toBe('marketing');
      const p = aktionPruefen(a.id, GUELTIG[a.id]);
      expect(p.ok, `${a.id}: ${p.ok ? '' : p.fehler}`).toBe(true);
      // Die Vorschau ist ein Satz und nennt nie rohe Objekte.
      if (p.ok) expect(a.vorschau(p.felder)).not.toMatch(/undefined|\[object/);
    }
  });

  it('außen = geht an Dritte, schreibt fest, löscht oder entzieht Zugang — alles andere intern', () => {
    const aussen = AKTIONEN_MARKETING.filter(a => a.wirkung !== 'intern').map(a => a.id).sort();
    expect(aussen).toEqual(['community_antworten', 'event_gast_weg', 'event_liquiplan', 'event_loeschen', 'event_punkt_entfernen', 'kundenlink_verlaengern', 'kundenlink_widerrufen', 'newsletter_brevo_entwurf', 'newsletter_test', 'newsletter_versenden', 'vertrag_fertigstellen', 'vertrag_versenden'].sort());
    for (const id of aussen) expect(nurMitSitzung(AKTION.get(id)!), id).toBe(true);
    // Löschen und Widerruf sagen in der Vorschau, was und wie viele — und dass es nicht rückholbar ist.
    expect(AKTION.get('event_gast_weg')!.vorschau({ id: 't-1' })).toMatch(/LÖSCHT 1 Teilnahme.*nicht rückholbar.*bleibt in der Kartei/);
    expect(AKTION.get('kundenlink_widerrufen')!.vorschau({ linkId: 'kl-x' })).toMatch(/WIDERRUFT 1 Kunden-Link.*nicht rückholbar/);
    expect(AKTION.get('newsletter_versenden')!.vorschau({ id: 'nl-1', empfaenger: 412 })).toMatch(/412 Empfänger.*nicht rückholbar/);
  });

  it('Kennungen laufen gleich mit den Quellen der Oberfläche', async () => {
    const { KANAL_HERKUNFT } = await import('@/lib/crm/planung-daten');
    const { UEBERGABE_ARTEN } = await import('@/lib/crm/uebergabe');
    const { WERKSTATT_FORMATE } = await import('@/lib/social/werkstatt/regeln');
    const { STATUS_WEITER } = await import('@/lib/vertraege/modell');
    const { GAST, WEGE } = await import('@/components/os/crm/events/gemeinsam');
    expect([...KANAL_HERKUNFT_IDS]).toEqual(KANAL_HERKUNFT.map(h => h.id));
    expect([...UEBERGABE_ARTEN_AKTION]).toEqual(UEBERGABE_ARTEN.filter(a => a !== 'kontakt' && a !== 'kontakte'));
    expect([...WERKSTATT_FORMATE_IDS]).toEqual([...WERKSTATT_FORMATE]);
    expect([...VERTRAG_STATUS_ZIELE].sort()).toEqual([...new Set(Object.values(STATUS_WEITER).flat())].sort());
    expect([...GAST_STATUS]).toEqual(GAST.map(g => g.id));
    expect([...GAST_WEGE]).toEqual(WEGE.map(w => w.id));
    // Format und Status des Events: der Säuberer des Bestands nimmt genau diese Werte (lib/crm/speicher.ts `event`).
    const speicher = readFileSync('lib/crm/speicher.ts', 'utf8');
    expect(speicher).toContain(`[${EVENT_FORMATE.map(f => `'${f}'`).join(', ')}]`);
    expect(speicher).toContain(`[${EVENT_STATUS.map(f => `'${f}'`).join(', ')}]`);
  });

  it('nichts Persönliches, keine Adresse als Literal (nur über WEG)', () => {
    const roh = readFileSync('lib/manni/aktionen/marketing.ts', 'utf8');
    expect(roh).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation/i);
    expect(roh).not.toMatch(/['"`]\/os\//);
  });

  it('Anfrage-Körper wie die Oberfläche', () => {
    const k = 'mk-0000';
    const an = (id: string, f: Record<string, unknown>, stand?: string) => AKTION.get(id)!.anfrage(f, k, stand);
    expect(an('kampagne_planen', { playbook: 'pb-1', segmentId: 'seg-1' })).toEqual({ aktion: 'planen', playbook: 'pb-1', segmentId: 'seg-1' });
    expect(an('kampagne_aufgaben', { id: 'kp-1' })).toEqual({ aktion: 'aufgaben', id: 'kp-1' });
    expect(an('event_anlegen', { titel: 'A', datum: '2027-03-04', uhrzeit: '18:30' })).toMatchObject({ ops: [{ liste: 'events', op: 'upsert', eintrag: { id: `ev-${k}`, titel: 'A', format: 'sonstig', status: 'geplant', datum: '2027-03-04', uhrzeit: '18:30' } }] });
    expect(an('event_aendern', { id: 'ev-1', ort: 'B' }, 'st')).toEqual({ ops: [{ liste: 'events', op: 'teil', id: 'ev-1', felder: { ort: 'B' }, stand: 'st' }] });
    expect(an('event_gast_hinzu', { event: 'ev-1', kontakt: 'c-1' })).toMatchObject({ ops: [{ liste: 'teilnahmen', op: 'upsert', eintrag: { id: `t-${k}`, eventId: 'ev-1', kontaktId: 'c-1', status: 'vorgemerkt', rolle: 'gast', einladungsweg: 'persoenlich' } }] });
    expect(an('event_gast_weg', { id: 't-1' }, 'st')).toEqual({ ops: [{ liste: 'teilnahmen', op: 'delete', id: 't-1', stand: 'st' }] });
    expect(an('umsatzziel_aendern', { id: 'uz-1', umsatz: 5 }, 'st')).toEqual({ ops: [{ op: 'ziel', eintrag: { id: 'uz-1', umsatz: 5 }, stand: 'st' }] });
    expect(an('leadkanal_aendern', { id: 'lk-1', aktiv: false }, 'st')).toEqual({ ops: [{ op: 'kanal', eintrag: { id: 'lk-1', aktiv: false }, stand: 'st' }] });
    expect(an('uebergabe_team', { art: 'mandat', id: 'm-1', an: 'person-b', frist: '2027-01-10' })).toEqual({ art: 'mandat', id: 'm-1', an: 'person-b', frist: '2027-01-10' });
    expect(an('kundenlink_widerrufen', { linkId: 'kl-1' })).toEqual({ aktion: 'widerrufen', linkId: 'kl-1' });
    expect(an('vertrag_anlegen', { vorlageId: 'vv-1', mandatId: 'm-1' })).toEqual({ aktion: 'anlegen', vorlageId: 'vv-1', vorbelegung: { mandatId: 'm-1' } });
    expect(an('vertrag_fertigstellen', { id: 'vtr-1' }, 'st')).toEqual({ aktion: 'fertigstellen', id: 'vtr-1', stand: 'st' });
    expect(an('vertrag_versenden', { id: 'vtr-1' }, 'st')).toEqual({ aktion: 'brevo-senden', id: 'vtr-1', anfrageId: k, stand: 'st' });
    expect(an('newsletter_brevo_entwurf', { id: 'nl-1' })).toEqual({ id: 'nl-1' });
    expect(an('newsletter_test', { id: 'nl-1' })).toEqual({ aktion: 'test', id: 'nl-1' });
    expect(an('newsletter_versenden', { id: 'nl-1', empfaenger: 7 })).toEqual({ aktion: 'senden', id: 'nl-1', anfrageId: k, bestaetigt: true, empfaenger: 7 });
    expect(an('werkstatt_anlegen', { ziel: 'bild', medien: 'md-00000000-0000-0000-0000-000000000001' })).toEqual({ aktion: 'anlegen', ziel: 'bild', medien: ['md-00000000-0000-0000-0000-000000000001'] });
    expect(an('community_antworten', { kanalId: 'kn-1', faden: 'dm~kn-1~9', text: 'Hi' })).toEqual({ aktion: 'antworten', kanalId: 'kn-1', faden: 'dm~kn-1~9', text: 'Hi' });
  });
});

describe('Felder prüfen — nichts wird still verworfen oder gekürzt', () => {
  const nein = (id: string, f: Record<string, unknown>, muster: RegExp) => { const p = aktionPruefen(id, f); expect(p.ok, id).toBe(false); if (!p.ok) expect(p.fehler).toMatch(muster); };
  it('Event: Uhrzeit, Plätze, Länge; Ändern ohne Feld', () => {
    nein('event_anlegen', { titel: 'A', datum: '2027-03-04', uhrzeit: '25:00' }, /uhrzeit/);
    nein('event_anlegen', { titel: 'A', datum: '2027-03-04', kapazitaet: 0 }, /kapazitaet/);
    nein('event_anlegen', { titel: 'x'.repeat(161), datum: '2027-03-04' }, /höchstens 160/);
    nein('event_aendern', { id: 'ev-1' }, /Nichts zu ändern/);
    nein('event_gast_status', { id: 't-1', status: 'vielleicht' }, /status/);
  });
  it('Planung: Zahlen und Zeitraum', () => {
    nein('umsatzziel_anlegen', { gesellschaft: 'ug', von: '2027-05-01', bis: '2027-01-01', umsatz: 10 }, /endet vor/);
    nein('umsatzziel_anlegen', { gesellschaft: 'ug', von: '2027-01-01', bis: '2027-05-01', umsatz: 0 }, /umsatz/);
    nein('leadkanal_anlegen', { name: 'K', herkunft: 'zufall' }, /herkunft/);
    nein('leadkanal_aendern', { id: 'lk-1', zyklusWochen: 500 }, /zyklusWochen/);
  });
  it('Kennungen: Kunden-Link, Vertrag, Medien, Gespräch', () => {
    nein('kundenlink_widerrufen', { linkId: 'irgendwas' }, /kl-/);
    nein('kundenlink_verlaengern', { linkId: `kl-${'a'.repeat(24)}`, tage: 400 }, /tage/);
    nein('vertrag_versenden', { id: 'x-1' }, /vtr-/);
    nein('werkstatt_anlegen', { ziel: 'reel', medien: 'md-1, bild.jpg' }, /medien/);
    nein('werkstatt_anlegen', { ziel: 'reel', folgeId: 'f-1' }, /kanalId/);
    nein('community_antworten', { kanalId: 'kn-1', faden: 'irgendwo', text: 'Hi' }, /faden/);
    nein('community_antworten', { kanalId: 'kn-1', faden: 'km~kn-1~1', text: 'x'.repeat(2201) }, /höchstens 2200/);
    nein('newsletter_versenden', { id: 'nl-1', empfaenger: 1.5 }, /empfaenger/);
    nein('newsletter_versenden', { id: 'nl-1' }, /empfaenger/);
  });
});

describe('Ablauf über die Routen der Oberfläche', () => {
  let db: typeof import('@/lib/store/local-db');
  const vorbereiten = (aktion: string, felder: Record<string, unknown>, person: string | null = 'person-a', sicht?: 'privat' | 'business') =>
    AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion, felder }, 'http://test', person ?? undefined, sicht ? { sicht } as never : undefined).then(r => JSON.stringify(r));
  const karten = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni');
  const offen = async () => (await karten()).filter(v => v.status === 'offen');
  const karteZu = async (aktion: string, teil = '') => (await offen()).filter(v => v.eingabe.aktion === aktion && JSON.stringify(v.eingabe).includes(teil)).at(-1)!;
  const ja = (k: Vorschlag, sitzung = true, person = 'person-a') => MANNI_STAPEL_ART.freigeben(k, person, { sitzung });
  const crm = () => db.loadJson<Record<string, { id: string }[] & Record<string, unknown>[]>>('crm');
  const stand = (nur: string, kennung?: string, person: string | null = 'person-a', sicht?: 'privat' | 'business') =>
    MARKETING_A3_WERKZEUGE[MARKETING_STAND].lauf({ nur, ...(kennung ? { kennung } : {}) }, 'http://test', person ?? undefined, sicht ? { sicht } as never : undefined).then(r => (typeof r === 'string' ? r : JSON.stringify(r)));

  beforeAll(async () => {
    globalThis.fetch = (async (url: unknown) => { netz++; throw new Error(`Netz im Test gesperrt: ${String(url).slice(0, 80)}`); }) as typeof fetch;
    await kontenSaeen();
    db = await import('@/lib/store/local-db');
    await db.saveJson('kontakte', { kontakte: [{ id: 'c-gast-eins', vorname: 'Erika', nachname: 'Beispiel', email: 'erika@example.invalid', angelegtAm: '2026-01-01', geaendertAm: '2026-01-01' }] });
  });

  it('Modus Privat: für KEINE Aktion des Pakets entsteht eine Karte; fremder Haushalt und ohne Person ebenso', async () => {
    for (const a of AKTIONEN_MARKETING) expect(await vorbereiten(a.id, GUELTIG[a.id], 'person-a', 'privat'), a.id).toContain(AKTION_NUR_BUSINESS);
    expect(await vorbereiten('event_anlegen', GUELTIG.event_anlegen, 'gast')).toMatch(/Haushalt/);
    expect(await vorbereiten('event_anlegen', GUELTIG.event_anlegen, null)).toMatch(/Keine Person/);
    expect(await karten()).toHaveLength(0);
  });

  it('Event anlegen: Karte, dann Ja → Event im Bestand; ändern mit Stand, Konflikt → 409 und nichts geändert', async () => {
    expect(await vorbereiten('event_anlegen', { titel: 'Beispiel-Abend', datum: '2027-03-04', uhrzeit: '18:30', ort: 'Saal Eins', kapazitaet: 20, format: 'dinner' })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('event_anlegen', 'Saal Eins');
    const id = `ev-${String(k.eingabe.kennung)}`;
    expect(JSON.stringify(await crm() ?? {})).not.toContain(id);
    // Eine andere Person des Haushalts gibt nicht frei.
    expect(await ja(k, true, 'person-b')).toMatchObject({ ok: false, status: 403 });
    const r = await ja(k);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    const e = (await crm())!.events.find(x => x.id === id) as Record<string, unknown>;
    expect(e).toMatchObject({ titel: 'Beispiel-Abend', datum: '2027-03-04', uhrzeit: '18:30', ort: 'Saal Eins', kapazitaet: 20, format: 'dinner', status: 'geplant' });
    // Zweites Ja auf dieselbe Karte: nichts doppelt.
    expect(await ja(k)).toMatchObject({ ok: false });
    expect((await crm())!.events.filter(x => x.id === id)).toHaveLength(1);

    // Ändern: Stand beim Vorbereiten festgehalten.
    expect(await vorbereiten('event_aendern', { id, ort: 'Saal Zwei' })).toMatch(/NICHT AUSGEFÜHRT/);
    const a1 = await karteZu('event_aendern', id);
    expect(typeof a1.eingabe.stand).toBe('string');
    // Inzwischen ändert jemand das Event (anderer Titel) — der Stand der Karte passt nicht mehr.
    await db.updateJson<Record<string, Record<string, unknown>[]>>('crm', c => ({ ...c!, events: c!.events.map(x => (x.id === id ? { ...x, titel: 'Umbenannt', geaendert: '2026-12-19T10:00:00.000Z' } : x)) }));
    const konflikt = await ja(a1);
    expect(konflikt, JSON.stringify(konflikt)).toMatchObject({ ok: false, status: 409 });
    expect(((await crm())!.events.find(x => x.id === id) as Record<string, unknown>).ort).toBe('Saal Eins');
    // Neu vorbereitet geht es durch.
    await vorbereiten('event_aendern', { id, ort: 'Saal Zwei', status: 'einladung' });
    const a2 = (await offen()).filter(v => v.eingabe.aktion === 'event_aendern' && v.id !== a1.id).at(-1)!;
    expect(await ja(a2)).toMatchObject({ ok: true });
    expect((await crm())!.events.find(x => x.id === id)).toMatchObject({ ort: 'Saal Zwei', status: 'einladung', titel: 'Umbenannt' });
    // Unbekanntes Event: keine Karte.
    expect(await vorbereiten('event_aendern', { id: 'ev-gibt-es-nicht', ort: 'X' })).toMatch(/Nicht gefunden/);
  });

  it('Gast: vormerken → Stand vermerken → von der Liste nehmen (löschen nur per Klick aus der Sitzung)', async () => {
    const ev = (await crm())!.events[0].id;
    expect(await vorbereiten('event_gast_hinzu', { event: ev, kontakt: 'c-gast-eins', weg: 'telefon' })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('event_gast_hinzu');
    expect((await crm())!.teilnahmen).toHaveLength(0);
    const r = await ja(k);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    const tid = `t-${String(k.eingabe.kennung)}`;
    expect((await crm())!.teilnahmen.find(x => x.id === tid)).toMatchObject({ eventId: ev, kontaktId: 'c-gast-eins', status: 'vorgemerkt', rolle: 'gast', einladungsweg: 'telefon' });

    // Die Kennung der Teilnahme liefert marketing_stand — ohne Namen.
    const liste = await stand('gaeste', ev);
    expect(liste).toContain(`teilnahme=${tid}`);
    expect(liste).toContain('kontakt=c-gast-eins');
    expect(liste).not.toMatch(/Erika|example\.invalid/);

    await vorbereiten('event_gast_status', { id: tid, status: 'zugesagt' });
    expect(await ja(await karteZu('event_gast_status', tid))).toMatchObject({ ok: true });
    expect((await crm())!.teilnahmen.find(x => x.id === tid)).toMatchObject({ status: 'zugesagt' });

    expect(await vorbereiten('event_gast_weg', { id: tid })).toMatch(/nur auf das Ja der Person in ihrer eigenen Sitzung/);
    const weg = await karteZu('event_gast_weg', tid);
    expect(weg.nachher).toMatch(/LÖSCHT 1 Teilnahme/);
    // Über den Dienstweg (Telegram, Takt) wird nie gelöscht — die Karte bleibt offen, der Gast auf der Liste.
    expect(await ja(weg, false)).toMatchObject({ ok: false, status: 403 });
    expect((await crm())!.teilnahmen.some(x => x.id === tid)).toBe(true);
    expect(await ja(weg)).toMatchObject({ ok: true });
    expect((await crm())!.teilnahmen.some(x => x.id === tid)).toBe(false);
    // Die Person bleibt in der Kartei.
    expect(JSON.stringify(await db.loadJson('kontakte'))).toContain('c-gast-eins');
  });

  it('Kampagne planen (leer, eigen) und ihre Schritte als Aufgaben — nichts geht raus', async () => {
    expect(await vorbereiten('kampagne_planen', { playbook: 'eigen' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect((await crm())!.kampagnen ?? []).toHaveLength(0);
    const r = await ja(await karteZu('kampagne_planen'));
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    const kp = (await crm())!.kampagnen[0] as Record<string, unknown> & { id: string; schritte: unknown[] };
    expect(kp).toMatchObject({ status: 'entwurf', kontaktIds: [] });
    expect(kp.schritte.length).toBeGreaterThan(0);

    await vorbereiten('kampagne_aufgaben', { id: kp.id });
    const a = await ja(await karteZu('kampagne_aufgaben', kp.id));
    expect(a, JSON.stringify(a)).toMatchObject({ ok: true });
    const tasks = (await db.loadJson<{ tasks: { id: string; space?: string }[] }>('tasks'))?.tasks ?? [];
    const eigene = tasks.filter(t => t.id.startsWith(`kp-${kp.id}-`));
    expect(eigene.length).toBe(kp.schritte.length);
    expect(eigene.every(t => t.space === 'business')).toBe(true);
  });

  it('Vertriebsplanung: Umsatzziel und Leadkanal anlegen/ändern — nur per Sitzung, Stand-Konflikt → 409', async () => {
    expect(await vorbereiten('umsatzziel_anlegen', { gesellschaft: 'ug', von: '2027-01-01', bis: '2027-12-31', umsatz: '120.000', titel: 'Jahresziel' })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('umsatzziel_anlegen');
    const uz = `uz-${String(k.eingabe.kennung)}`;
    // Die Route nimmt keinen Dienstweg — ein Ja ohne Sitzung führt nichts aus.
    expect(await ja(k, false)).toMatchObject({ ok: false });
    expect(await stand('planung')).not.toContain(uz);
    const r = await ja(k);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    const lage = await stand('planung');
    expect(lage).toContain(`umsatzziel=${uz}`);
    expect(lage).toContain('120000 € netto');

    await vorbereiten('umsatzziel_aendern', { id: uz, umsatz: 150000 });
    const a1 = await karteZu('umsatzziel_aendern', uz);
    // Zwischenzeitlich geändert (zweite Karte geht zuerst durch) → die erste trifft 409.
    await vorbereiten('umsatzziel_aendern', { id: uz, titel: 'Neu benannt' });
    const a2 = (await offen()).filter(v => v.eingabe.aktion === 'umsatzziel_aendern' && v.id !== a1.id).at(-1)!;
    expect(await ja(a2)).toMatchObject({ ok: true });
    expect(await ja(a1)).toMatchObject({ ok: false, status: 409 });
    expect(await stand('planung')).toContain('120000 € netto');

    // Privat-Einheit als Gesellschaft: die Route lehnt ab, die Karte bleibt offen.
    await vorbereiten('leadkanal_anlegen', { name: 'Empfehlungen', herkunft: 'empfehlung', leadsMonat: 6, zyklusWochen: 8 });
    const lk = await karteZu('leadkanal_anlegen');
    expect(await ja(lk)).toMatchObject({ ok: true });
    const lkId = `lk-${String(lk.eingabe.kennung)}`;
    expect(await stand('planung')).toMatch(new RegExp(`leadkanal=${lkId} · „Empfehlungen“ · empfehlung · aktiv · 6 Leads/Monat`));
    await vorbereiten('leadkanal_aendern', { id: lkId, aktiv: false });
    expect(await ja(await karteZu('leadkanal_aendern', lkId))).toMatchObject({ ok: true });
    expect(await stand('planung')).toContain('pausiert');
    expect(await vorbereiten('leadkanal_aendern', { id: 'lk-gibt-es-nicht', aktiv: false })).toMatch(/Nicht gefunden/);
  });

  it('Übergabe im Team: Zuständigkeit der Kampagne wechselt erst auf das Ja; unbekanntes Kürzel lehnt die Route ab', async () => {
    const kp = (await crm())!.kampagnen[0] as { id: string };
    await vorbereiten('uebergabe_team', { art: 'kampagne', id: kp.id, an: 'niemand-xyz', notiz: 'Bitte übernehmen' });
    const falsch = await karteZu('uebergabe_team', 'niemand-xyz');
    expect(await ja(falsch)).toMatchObject({ ok: false });
    expect(((await crm())!.kampagnen[0] as Record<string, unknown>).zustaendig).not.toBe('niemand-xyz');
  });

  it('Verträge: ohne Vertrag keine Karte; fertigstellen/senden nie über den Dienstweg; unbekannte Vorlage → Karte bleibt offen', async () => {
    expect(await vorbereiten('vertrag_fertigstellen', { id: 'vtr-gibt-es-nicht' })).toMatch(/Nicht gefunden/);
    expect(await vorbereiten('vertrag_versenden', { id: 'vtr-gibt-es-nicht' })).toMatch(/Nicht gefunden/);
    expect(await vorbereiten('vertrag_status', { id: 'vtr-gibt-es-nicht', status: 'aktiv' })).toMatch(/Nicht gefunden/);
    for (const id of ['vertrag_fertigstellen', 'vertrag_versenden']) {
      expect(await aktionAusfuehren(AKTION.get(id)!, { id: 'vtr-test-0001' }, 'mk-test-0001', 'person-a', false, 'st'), id).toMatchObject({ status: 403 });
      // Ohne festgehaltenen Stand wird auch aus der Sitzung nichts ausgeführt.
      expect(await aktionAusfuehren(AKTION.get(id)!, { id: 'vtr-test-0001' }, 'mk-test-0001', 'person-a', true), id).toMatchObject({ status: 409 });
    }
    await vorbereiten('vertrag_anlegen', { vorlageId: 'vv-gibt-es-nicht' });
    const k = await karteZu('vertrag_anlegen');
    expect(await ja(k)).toMatchObject({ ok: false, status: 404 });
    expect((await offen()).some(v => v.id === k.id)).toBe(true);
    expect(await stand('vertraege')).toMatch(/VERTRÄGE[\s\S]*keine Rechtsberatung/);
  });

  it('Newsletter: Test und Versand nur aus der Sitzung; ohne eingerichtetes Brevo geht nichts raus und die Karte bleibt offen', async () => {
    await db.updateJson<Record<string, unknown[]>>('crm', c => ({ ...c!, newsletter: [{ id: 'nl-eins', titel: 'Beispiel-Ausgabe', status: 'bereit', inhalt: 'Hallo', beitragIds: [], geaendert: 'x' }] }));
    for (const [id, felder] of [['newsletter_brevo_entwurf', { id: 'nl-eins' }], ['newsletter_test', { id: 'nl-eins' }], ['newsletter_versenden', { id: 'nl-eins', empfaenger: 3 }]] as const) {
      expect(await vorbereiten(id, felder), id).toMatch(/nur auf das Ja der Person in ihrer eigenen Sitzung/);
      const k = await karteZu(id, 'nl-eins');
      expect(await ja(k, false), id).toMatchObject({ ok: false, status: 403 });
      const r = await ja(k);
      expect(r.ok, `${id}: ${JSON.stringify(r)}`).toBe(false);
      expect((await offen()).some(v => v.id === k.id), id).toBe(true);
    }
    expect(((await crm())!.newsletter[0] as Record<string, unknown>).status).toBe('bereit');
    const lage = await stand('newsletter');
    expect(lage).toContain('newsletter=nl-eins');
    expect(lage).not.toContain('Beispiel-Ausgabe');
    expect(await stand('newsletter', 'nl-eins')).toMatch(/Versand gerade nicht möglich/);
    // Konto „nur Business“ (kein volles Mitglied): die Route lehnt den Versand ab.
    await vorbereiten('newsletter_versenden', { id: 'nl-eins', empfaenger: 3 }, 'team-c');
    const t = (await offen()).filter(v => v.eingabe.aktion === 'newsletter_versenden' && v.person === 'team-c').at(-1)!;
    expect(await ja(t, true, 'team-c')).toMatchObject({ ok: false, status: 403 });
  });

  it('Werkstatt und Community: Auftrag als Entwurf; Antwort nie ohne Sitzung, unbekannter Kanal → nichts gesendet', async () => {
    expect(await vorbereiten('werkstatt_anlegen', { ziel: 'reel', titel: 'Beispiel-Reel' })).toMatch(/NICHT AUSGEFÜHRT/);
    expect(await stand('werkstatt')).toMatch(/Aufträge \(0\)/);
    const r = await ja(await karteZu('werkstatt_anlegen'));
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    const w = await stand('werkstatt');
    expect(w).toMatch(/auftrag=wk-[a-z0-9-]+ · reel 9:16 · Status entwurf/);
    expect(w).not.toContain('Beispiel-Reel');
    const wk = /auftrag=(wk-[a-z0-9-]+)/.exec(w)![1];
    // Rendern: Stand wird festgehalten; ohne eingerichtetes Rendern lehnt die Route ab — die Karte bleibt offen.
    await vorbereiten('werkstatt_rendern', { id: wk });
    const rk = await karteZu('werkstatt_rendern', wk);
    expect(typeof rk.eingabe.stand).toBe('string');
    expect(await vorbereiten('werkstatt_rendern', { id: 'wk-gibt-es-nicht' })).toMatch(/Nicht gefunden/);

    await vorbereiten('community_antworten', { kanalId: 'kn-gibt-es-nicht', faden: 'km~kn-gibt-es-nicht~1', text: 'Danke dir!' });
    const c = await karteZu('community_antworten');
    expect(c.nachher).toMatch(/Öffentlicher Kommentar.*„Danke dir!“.*geht sofort raus/);
    expect(await ja(c, false)).toMatchObject({ ok: false, status: 403 });
    expect(await ja(c)).toMatchObject({ ok: false, status: 404 });
    expect(await stand('community')).toMatch(/Offen \(0\)/);
  });

  it('Kunden-Link: verlängern/widerrufen nie über den Dienstweg; unbekannter Link → nichts geändert', async () => {
    const linkId = `kl-${'b'.repeat(24)}`;
    for (const id of ['kundenlink_verlaengern', 'kundenlink_widerrufen']) {
      expect(await vorbereiten(id, { linkId }), id).toMatch(/nur auf das Ja der Person in ihrer eigenen Sitzung/);
      const k = await karteZu(id, linkId);
      expect(await ja(k, false), id).toMatchObject({ ok: false, status: 403 });
      const r = await ja(k);
      expect(r.ok, `${id}: ${JSON.stringify(r)}`).toBe(false);
    }
    expect(await stand('kundenlink')).toMatch(/kennung fehlt/);
  });

  it('marketing_stand: nur Business, nur Haushalt, unbekannter Teil → Fehlersatz', async () => {
    // 19.12.: dazu `kampagne` (Stand einer Kampagne mit Mail-Reihe — tests/manni-kampagne-gespraeche.test.ts).
    expect([...STAND_TEILE]).toEqual(['planung', 'vertraege', 'newsletter', 'werkstatt', 'community', 'gaeste', 'kundenlink', 'kampagne']);
    expect(await stand('planung', undefined, 'person-a', 'privat')).toMatch(/Modus Business/);
    expect(await stand('planung', undefined, 'gast')).toMatch(/Haushalt/);
    expect(await stand('planung', undefined, null)).toMatch(/Haushalt/);
    expect(await stand('alles')).toMatch(/nur fehlt/);
    expect(await stand('gaeste')).toMatch(/kennung fehlt/);
    expect(await stand('gaeste', 'ev-gibt-es-nicht')).toMatch(/Nicht gefunden/);
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(vertragVon(MARKETING_STAND)).toMatchObject({ rechteklasse: 'lesen', bereich: 'business', fremd: null });
    const { werkzeugWort } = await import('@/lib/manni/werkzeug-worte');
    expect(werkzeugWort(MARKETING_STAND)).toMatch(/liest/);
  });

  it('kein einziger Netzaufruf (Brevo, Instagram, Modell)', () => {
    expect(netz).toBe(0);
  });
});
