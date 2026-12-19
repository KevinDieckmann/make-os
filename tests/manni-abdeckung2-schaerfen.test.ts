// ─── Manni bedient die Software · Runde 2, Paket S „Schärfen“ (19.12. abends, MANNI_ABDECKUNG.md) ─────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz. Vier Punkte:
//   (1) FEHLER: `fixkosten_markieren` mit `an: false` nimmt die Marke — das System-Feld `an` fällt nur noch dort weg, wo es ein System-Feld ist;
//   (2) der Katalog von `aktion_vorbereiten` ist je Zug nach Sicht geschnitten (Privat: nur Planung + Privat · sonst nie Privat — auch im `enum`),
//       volle Zeilen nur für die getroffenen Bereiche, „(Business)“ steht nicht mehr im Text; Felder einer kurz genannten Aktion über `nur_felder`;
//   (3) `liestAus`: jedes Lese-Werkzeug gibt es, es wohnt in einem Bereich der Werkzeug-Wahl und kommt mit, sobald der Bereich trifft; fehlende Wörter;
//   (4) Wirkung `loeschen` und `freigabe` („klick“ · „sitzung“): nie über Dienstweg oder Kanal, Löschen und „klick“ nie per Wort.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-schaerfen-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-schaerfen', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { AKTION, AKTIONEN, aktionenFuerSicht, aktionPruefen, katalogFuer, katalogText, katalogZeile, KATALOG_BEREICHE, OHNE_KATALOG, nurMitSitzung, nurPerKlick } from '@/lib/manni/aktionen';
import { liestAusVon, LIEST_AUS_BESTAND } from '@/lib/manni/aktionen/liest-aus';
import { AKTIONEN_VERTRIEB } from '@/lib/manni/aktionen/vertrieb';
import { AKTIONEN_MARKETING } from '@/lib/manni/aktionen/marketing';
import { AKTIONEN_FINANZEN } from '@/lib/manni/aktionen/finanzen';
import { AKTIONEN_PLANUNG } from '@/lib/manni/aktionen/planung';
import { AKTIONEN_UNTERNEHMEN } from '@/lib/manni/aktionen/unternehmen';
import { AKTIONEN_PRIVAT, PRIVAT_SYSTEM_FELD } from '@/lib/manni/aktionen/privat';
import { AKTION_NUR_BUSINESS, AKTION_NUR_PRIVAT, AKTION_WERKZEUGE, AKTION_WERKZEUG, AKTION_WERKZEUG_DEFS, aktionAusfuehren, aktionWerkzeugDef, MANNI_STAPEL_ART } from '@/lib/manni/aktion-werkzeug';
import { freigabeWegPruefen, brauchtSitzungsKlick, nurInSitzung, wortErlaubt, rechteVon } from '@/lib/manni/freigabe-schutz';
import { bereicheFuer, leseWerkzeugeFuer, manniWerkzeugWahl, MANNI_BEREICHE, MANNI_DIREKT, MANNI_GRENZE, MANNI_BUEHNE } from '@/lib/manni/werkzeug-wahl';
import { werkzeugDefs } from '@/lib/manni/werkzeug-defs';
import { vertragVon } from '@/lib/werkzeuge/register';
import { kontenSaeen } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
type Kontext = Parameters<typeof AKTION_WERKZEUGE[typeof AKTION_WERKZEUG]['lauf']>[3];
const PRIVAT = { sicht: 'privat' } as Kontext, BUSINESS = { sicht: 'business' } as Kontext;

const vorbereiten = (eingabe: Record<string, unknown>, kontext: Kontext, person = 'person-a') => AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf(eingabe, 'http://test', person, kontext);
const offene = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni' && v.status === 'offen');
async function karteFuer(aktion: string, felder: Record<string, unknown>, kontext: Kontext): Promise<Vorschlag> {
  const vorher = new Set((await offene()).map(v => v.id));
  const r = await vorbereiten({ aktion, felder }, kontext);
  expect(JSON.stringify(r), aktion).toMatch(/NICHT AUSGEFÜHRT/);
  const neu = (await offene()).filter(v => !vorher.has(v.id));
  expect(neu, `${aktion}: genau eine neue Karte`).toHaveLength(1);
  return neu[0];
}
const ablehnen = async (k: Vorschlag) => { const { entscheide } = await import('@/lib/manni/stapel'); await entscheide(k.id, 'abgelehnt', { von: k.person ?? 'person-a' }); };
/** Eine Karte, wie `aktion_vorbereiten` sie ablegt (für die reine Weg-Prüfung). */
const karte = (aktion: string, mehr: Record<string, unknown> = {}) => ({ werkzeug: AKTION_WERKZEUG, eingabe: { aktion, felder: {}, kennung: 'mk-test' }, ...mehr });

const RUNDE1 = [...AKTIONEN_VERTRIEB, ...AKTIONEN_MARKETING, ...AKTIONEN_FINANZEN, ...AKTIONEN_PLANUNG, ...AKTIONEN_UNTERNEHMEN, ...AKTIONEN_PRIVAT];
const LOESCHEND = ['event_gast_weg', 'kundenlink_widerrufen', 'formular_link_widerrufen'];
const NUR_KLICK = ['beschluss_fassen', 'register_gesellschafter'];
const NUR_SITZUNG = ['schild_risiko', 'schild_risiko_bewerten', 'schild_marke', 'schild_domain', 'schild_versicherung', 'schild_ereignis'];

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  await kontenSaeen();
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('(1) Fixkosten: „Marke wegnehmen“ nimmt die Marke', () => {
  it('an: false bleibt an der Karte und geht so an die Route; an: true und ohne Angabe setzen die Marke', async () => {
    const def = AKTION.get('fixkosten_markieren')!;
    const weg = await karteFuer('fixkosten_markieren', { name: 'Erfundener Anbieter', an: false }, PRIVAT);
    expect((weg.eingabe.felder as Record<string, unknown>).an).toBe(false);
    expect(weg.nachher).toMatch(/keine Fixkosten mehr/);
    expect(def.anfrage(weg.eingabe.felder as Record<string, unknown>, 'k')).toMatchObject({ aktion: 'fixkosten', name: 'Erfundener Anbieter', an: false });
    expect(await MANNI_STAPEL_ART.freigeben(weg, 'person-a', { sitzung: true })).toMatchObject({ ok: true });

    const hin = await karteFuer('fixkosten_markieren', { name: 'Erfundener Anbieter', an: true, turnus: 'jahr' }, PRIVAT);
    expect(def.anfrage(hin.eingabe.felder as Record<string, unknown>, 'k')).toMatchObject({ an: true, turnus: 'jahr' });
    await ablehnen(hin);
    const ohne = await karteFuer('fixkosten_markieren', { name: 'Erfundener Anbieter' }, PRIVAT);
    expect(def.anfrage(ohne.eingabe.felder as Record<string, unknown>, 'k')).toMatchObject({ an: true, turnus: 'monatlich' });
    expect(ohne.nachher).not.toMatch(/keine Fixkosten mehr/);
    await ablehnen(ohne);
  });

  it('wo `an` ein System-Feld ist, kommt es weiter nie vom Modell (Wertschätzung: Empfänger setzt der Server)', async () => {
    expect(AKTION.get('familie_wertschaetzung')!.felder.an.beschreibung).toBe(PRIVAT_SYSTEM_FELD);
    expect(AKTION.get('fixkosten_markieren')!.felder.an.beschreibung).not.toBe(PRIVAT_SYSTEM_FELD);
    const k = await karteFuer('familie_wertschaetzung', { text: 'Danke für den erfundenen Abend', an: 'gast', datum: '2020-01-01' }, PRIVAT);
    const f = k.eingabe.felder as Record<string, unknown>;
    expect(f.an).toBe('person-b');
    expect(f.datum).not.toBe('2020-01-01');
    await ablehnen(k);
    // System-Felder einer Aktion fallen weiter weg, auch wenn das Modell sie liefert.
    const r = await karteFuer('routine_privat_anlegen', { name: 'Erfundene Routine', kategorie: 'haushalt', owner: 'person-b' }, PRIVAT).catch(() => null);
    if (r) { expect((r.eingabe.felder as Record<string, unknown>).owner).toBe('person-a'); await ablehnen(r); }
  });

  it('jedes Feld mit der System-Marke steht in der Liste, die der Server entfernt', () => {
    const quelle = readFileSync('lib/manni/privat-aufloesen.ts', 'utf8');
    const liste = /const SYSTEM_FELDER = \[([^\]]+)\]/.exec(quelle)![1];
    for (const a of AKTIONEN_PRIVAT) for (const [n, f] of Object.entries(a.felder)) {
      if (f.beschreibung !== PRIVAT_SYSTEM_FELD) continue;
      // `datum` der Wertschätzung entfernt der Server gesondert.
      if (a.id === 'familie_wertschaetzung' && n === 'datum') { expect(quelle).toMatch(/familie_wertschaetzung'\) delete f\.datum/); continue; }
      expect(liste, `${a.id}.${n}`).toContain(`'${n}'`);
    }
  });
});

describe('(2) Katalog nach Modus und Bereich', () => {
  const text = (o: Parameters<typeof aktionWerkzeugDef>[0]) => aktionWerkzeugDef(o).description;
  const ids = (o: Parameters<typeof aktionWerkzeugDef>[0]) => aktionWerkzeugDef(o).input_schema.properties.aktion.enum;
  const kennungenIm = (t: string) => new Set([...t.matchAll(/^- ([a-z0-9_]+)[ :]/gm)].map(m => m[1]));

  it('Privat sieht nur Planung + Privat, Business nie Privat — in Text UND enum', () => {
    const privat = AKTIONEN.filter(a => a.bereich === 'privat').map(a => a.id);
    const nurBusiness = AKTIONEN.filter(a => a.bereich !== 'privat' && a.bereich !== 'planung').map(a => a.id);
    expect(privat.length).toBeGreaterThan(20);
    for (const bereiche of [[], ['familie', 'haushalt'], ['vertrieb', 'finanzen', 'business']]) {
      const p = { sicht: 'privat' as const, bereiche }, b = { sicht: 'business' as const, bereiche };
      expect([...ids(p)].sort()).toEqual(AKTIONEN.filter(a => a.bereich === 'privat' || a.bereich === 'planung').map(a => a.id).sort());
      expect([...ids(b)].sort()).toEqual(AKTIONEN.filter(a => a.bereich !== 'privat').map(a => a.id).sort());
      const imP = kennungenIm(text(p)), imB = kennungenIm(text(b));
      for (const id of nurBusiness) expect(imP.has(id), `Privat nennt ${id}`).toBe(false);
      for (const id of privat) expect(imB.has(id), `Business nennt ${id}`).toBe(false);
      // Jede Aktion der Sicht steht genau einmal im Text (voll oder kurz) — nichts geht verloren.
      expect([...imP].sort()).toEqual([...ids(p)].sort());
      expect([...imB].sort()).toEqual([...ids(b)].sort());
    }
    // Ohne Sicht (Chat außerhalb): wie Business — nie Privat (dieselbe Regel, mit der `aktion_vorbereiten` ablehnt).
    expect([...ids({ sicht: null })].sort()).toEqual([...ids({ sicht: 'business' })].sort());
    expect(aktionenFuerSicht('alle')).toHaveLength(AKTIONEN.length);
  });

  it('„(Business)“ ist raus; der Text nennt den Bereich der Sicht', () => {
    for (const sicht of ['privat', 'business', 'alle', null] as const) expect(text({ sicht })).not.toMatch(/\(Business\)/);
    expect(text({ sicht: 'privat' })).toMatch(/im Privat-Bereich/);
    expect(text({ sicht: 'privat' })).not.toMatch(/im Business/);
    expect(text({ sicht: 'business' })).toMatch(/im Business vor/);
  });

  it('volle Zeile nur für die getroffenen Bereiche, sonst „Kennung: Titel“ — und deutlich kürzer als der ganze Katalog', () => {
    const ganz = katalogText().length;
    const werkzeugeJeBereich = Object.fromEntries(MANNI_BEREICHE.map(b => [b.id, b.werkzeuge]));
    const k = (sicht: 'privat' | 'business', bereiche: string[]) => katalogFuer({ sicht, bereiche, werkzeugeJeBereich });
    // Nichts getroffen (bzw. nur das Lagebild): keine einzige volle Zeile.
    for (const bereiche of [[], ['lagebild'], ['wissen', 'agenten']]) {
      const leer = k('business', bereiche);
      expect(leer.voll).toEqual([]);
      expect(leer.text).not.toMatch(/Felder:/);
      expect(leer.text.length).toBeLessThan(ganz / 4);
    }
    expect(k('privat', ['lagebild-privat']).voll).toEqual([]);
    // Ein Bereich: genau dessen Aktionen voll.
    const finanzen = k('business', ['finanzen']);
    expect(finanzen.voll.length).toBeGreaterThan(5);
    for (const id of finanzen.voll) expect(AKTION.get(id)!.bereich === 'finanzen' || liestAusVon(AKTION.get(id)!) !== null, id).toBe(true);
    for (const a of AKTIONEN_FINANZEN) expect(finanzen.voll, a.id).toContain(a.id);
    for (const a of AKTIONEN_UNTERNEHMEN) expect(finanzen.voll, a.id).not.toContain(a.id);
    expect((finanzen.text.match(/ Felder: /g) ?? []).length).toBe(finanzen.voll.length);
    expect(finanzen.text.length).toBeLessThan(ganz / 2);
    // Privat teilt sich nach Thema: „Familie“ zeigt nicht den Haushalt oder die Erholung voll.
    const familie = k('privat', ['familie']);
    expect(familie.voll).toEqual(expect.arrayContaining(['familie_date', 'zielkarte_anlegen', 'mensch_notiz']));
    for (const id of ['haushalt_budget', 'fixkosten_markieren', 'erholung_einheit', 'koerper_eintrag', 'rezept_anlegen']) expect(familie.voll, id).not.toContain(id);
    expect(k('privat', ['haushalt']).voll).toEqual(expect.arrayContaining(['haushalt_budget', 'sparziel_einzahlen', 'fixkosten_markieren']));
    expect(k('privat', ['gesundheit']).voll).toEqual(expect.arrayContaining(['erholung_einheit', 'koerper_eintrag', 'alltag_einstellen']));
    expect(k('privat', ['ernaehrung']).voll).toEqual(expect.arrayContaining(['rezept_anlegen', 'einkauf_abhaken']));
    // Eine Aktion erscheint auch dort voll, wo ihr Lese-Werkzeug wohnt (Lieferschritt im Bereich „fulfillment“, Gast im Bereich „event“).
    expect(k('business', ['fulfillment']).voll).toEqual(expect.arrayContaining(['fall_starten', 'fall_schritt', 'fall_notiz']));
    expect(k('business', ['event']).voll).toEqual(expect.arrayContaining(['event_gast_weg', 'event_aendern', 'event_anlegen']));
    // Jede Aktion der Runde 1 ist über mindestens einen Bereich ihrer Sicht mit voller Zeile erreichbar.
    for (const a of RUNDE1) {
      const sicht = a.bereich === 'privat' ? 'privat' as const : 'business' as const;
      expect(Object.keys(KATALOG_BEREICHE).some(b => k(sicht, [b]).voll.includes(a.id)), `${a.id}: nie voll`).toBe(true);
    }
  });

  it('die Definition für Register und Vertrag: alle Kennungen im enum, Katalog kurz; je Zug schneidet /api/kimmi', () => {
    const d = AKTION_WERKZEUG_DEFS[0];
    expect([...d.input_schema.properties.aktion.enum].sort()).toEqual(AKTIONEN.map(a => a.id).sort());
    expect(d.description).not.toMatch(/ Felder: /);
    expect(d.description.length).toBeLessThan(katalogText().length / 3);
    expect(d.input_schema.properties.nur_felder.type).toBe('boolean');
    // Der Vertrag prüft weiter gegen ALLE Kennungen — den Modus setzt `vorbereiten` durch (eigener Satz statt Schema-Fehler).
    expect(JSON.stringify(vertragVon(AKTION_WERKZEUG)!.eingabe)).toContain('fixkosten_markieren');
    const route = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(route).toMatch(/aktionWerkzeugDef\(\{ sicht: werkzeugSicht, bereiche: wahl\.bereiche \}\)/);
    expect(werkzeugDefs().get(AKTION_WERKZEUG)!.description).toBe(d.description);
  });

  it('nur_felder: nennt die Felder ohne Karte — und nie die einer Aktion des anderen Modus', async () => {
    const vorher = (await offene()).length;
    const r = await vorbereiten({ aktion: 'rechnung_entwurf', felder: {}, nur_felder: true }, BUSINESS);
    expect(typeof r === 'string' ? r : JSON.stringify(r)).toContain(katalogZeile(AKTION.get('rechnung_entwurf')!));
    expect(typeof r === 'string' ? r : '').toMatch(/NICHTS VORBEREITET/);
    expect(JSON.stringify(await vorbereiten({ aktion: 'haushalt_budget', felder: {}, nur_felder: true }, BUSINESS))).toContain(AKTION_NUR_PRIVAT.slice(0, 40));
    expect(JSON.stringify(await vorbereiten({ aktion: 'haushalt_budget', felder: {}, nur_felder: true }, BUSINESS))).not.toContain('katId');
    expect(JSON.stringify(await vorbereiten({ aktion: 'rechnung_stellen', felder: {}, nur_felder: true }, PRIVAT))).toContain(AKTION_NUR_BUSINESS.slice(0, 40));
    expect(JSON.stringify(await vorbereiten({ aktion: 'gibt_es_nicht', felder: {}, nur_felder: true }, BUSINESS))).toMatch(/Unbekannte Aktion/);
    expect(JSON.stringify(await vorbereiten({ aktion: 'ziel_anlegen', felder: {}, nur_felder: true }, PRIVAT))).toMatch(/horizont\*/);
    expect((await offene()).length).toBe(vorher);
  });

  it('Feld-Fehler tragen die volle Zeile der Aktion; im anderen Modus nur den Modus-Satz, unbekannt nie die Liste aller Kennungen', async () => {
    const vorher = (await offene()).length;
    const f = JSON.stringify(await vorbereiten({ aktion: 'deal_stufe', felder: {} }, BUSINESS));
    expect(f).toMatch(/Es fehlt: id, stufe/);
    expect(f).toContain('Felder: id*, stufe*');
    const p = JSON.stringify(await vorbereiten({ aktion: 'deal_stufe', felder: {} }, PRIVAT));
    expect(p).toContain(AKTION_NUR_BUSINESS.slice(0, 40));
    expect(p).not.toContain('stufe*');
    const b = JSON.stringify(await vorbereiten({ aktion: 'haushalt_budget', felder: {} }, BUSINESS));
    expect(b).toContain(AKTION_NUR_PRIVAT.slice(0, 40));
    expect(b).not.toContain('kategorie*');
    const u = JSON.stringify(await vorbereiten({ aktion: 'gibt_es_nicht', felder: {} }, BUSINESS));
    expect(u).toMatch(/Unbekannte Aktion/);
    expect(u).not.toContain('fixkosten_markieren');
    expect((await offene()).length).toBe(vorher);
  });

  it('der Modus-Schnitt beim Vorbereiten selbst bleibt (Karte nie im falschen Modus)', async () => {
    const vorher = (await offene()).length;
    expect(JSON.stringify(await vorbereiten({ aktion: 'fixkosten_markieren', felder: { name: 'Erfundener Anbieter' } }, BUSINESS))).toContain(AKTION_NUR_PRIVAT.slice(0, 40));
    expect(JSON.stringify(await vorbereiten({ aktion: 'fixkosten_markieren', felder: { name: 'Erfundener Anbieter' } }, {} as Kontext))).toContain(AKTION_NUR_PRIVAT.slice(0, 40));
    expect(JSON.stringify(await vorbereiten({ aktion: 'kontakt_anlegen', felder: { nachname: 'Beispiel' } }, PRIVAT))).toContain(AKTION_NUR_BUSINESS.slice(0, 40));
    expect((await offene()).length).toBe(vorher);
  });
});

describe('(3) liestAus: das Lese-Werkzeug für die Kennungen', () => {
  const defs = werkzeugDefs();
  /** Ein Satz, der GENAU auf den Bereich zielt (für die Zusage „kommt mit, sobald der Bereich trifft“). */
  const SATZ: Record<string, string> = {
    vertrieb: 'Stell das Angebot für den Deal', marketing: 'Wie steht die Kampagne?', event: 'Wer steht auf der Gästeliste vom Event?', finanzen: 'Zeig mir die Rechnung',
    planung: 'Ändere das Quartalsziel', business: 'Was ist mit der Gesellschaft?', prozesse: 'Starte den Prozess', fulfillment: 'Wie läuft das Onboarding?',
    haushalt: 'Wie steht unser Haushalt?', gesundheit: 'Wie war meine Erholung?', ernaehrung: 'Was steht auf dem Essensplan?', familie: 'Was steht in der Familie an?',
  };

  it('jedes Lese-Werkzeug gibt es, es liest nur, und es wohnt in einem Bereich der Werkzeug-Wahl', () => {
    for (const id of LIEST_AUS_BESTAND) expect(AKTION.has(id), `${id}: Zeile ohne Aktion`).toBe(true);
    for (const a of AKTIONEN) {
      const n = liestAusVon(a);
      if (!n) continue;
      expect(defs.has(n), `${a.id}: ${n} gibt es nicht`).toBe(true);
      expect(vertragVon(n)?.rechteklasse, `${a.id}: ${n}`).toBe('lesen');
      expect(MANNI_DIREKT.has(n), `${a.id}: ${n} bekommt Manni nie direkt`).toBe(true);
      const wohnt = MANNI_BEREICHE.filter(b => b.werkzeuge.includes(n) && !OHNE_KATALOG.has(b.id)).map(b => b.id);
      expect(wohnt.length, `${a.id}: ${n} wohnt in keinem Bereich der Werkzeug-Wahl (außer dem Lagebild)`).toBeGreaterThan(0);
      expect(katalogZeile(a)).toContain(`Kennungen: ${n}`);
    }
  });

  it('Runde 1: jede Aktion auf einem bestehenden Eintrag (mit Stand) nennt ihr Lese-Werkzeug; jede Privat-Aktion ebenso', () => {
    // Ausnahmen mit Grund: die Kennung steht nur in der Oberfläche (kein Lese-Werkzeug nennt sie).
    const OHNE = new Set(['werkstatt_rendern_ohne']);
    for (const a of RUNDE1) if (a.stand && !OHNE.has(a.id)) expect(liestAusVon(a), `${a.id}: liestAus fehlt`).toBeTruthy();
    for (const a of AKTIONEN_PRIVAT) expect(liestAusVon(a), `${a.id}: liestAus fehlt`).toBeTruthy();
    // Das Feld an der Aktion gewinnt vor der Bestands-Zuordnung.
    expect(liestAusVon({ id: 'deal_stufe', liestAus: 'crm_suche' })).toBe('crm_suche');
    expect(liestAusVon({ id: 'deal_stufe' })).toBe('pipeline');
    expect(liestAusVon({ id: 'ziel_anlegen' })).toBeNull();
  });

  it('das Lese-Werkzeug kommt mit, sobald der Bereich trifft — im Modus der Aktion, nie im anderen; die Grenze bleibt', () => {
    const alle = new Set([...MANNI_DIREKT]);
    for (const [bereich, satz] of Object.entries(SATZ)) {
      expect(bereicheFuer(satz), satz).toContain(bereich);
      const modus = (['haushalt', 'gesundheit', 'ernaehrung', 'familie'].includes(bereich) ? 'privat' : 'business') as 'privat' | 'business';
      const lese = leseWerkzeugeFuer(bereich, modus);
      const w = manniWerkzeugWahl({ text: satz, verfuegbar: alle, modus });
      expect(w.bereiche, satz).toContain(bereich);
      // Der Vertrieb füllt allein schon alle Plätze neben dem Kern — dort kommen die Lese-Werkzeuge über den genannten Gegenstand (Angebot → angebote_lage).
      const erwartet = bereich === 'vertrieb' ? ['pipeline', 'crm_suche', 'angebote_lage'] : lese;
      if (w.bereiche.indexOf(bereich) < 2) for (const n of erwartet) expect(w.namen, `${bereich}: ${n} fehlt bei „${satz}“`).toContain(n);
      expect(w.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
    }
    expect(leseWerkzeugeFuer('finanzen', 'business')).toEqual(expect.arrayContaining(['rechnungen_lage', 'buchhaltung_lage', 'mandate_lage']));
    expect(leseWerkzeugeFuer('business', 'business')).toEqual(expect.arrayContaining(['unternehmen_lage', 'unternehmen_akte']));
    expect(leseWerkzeugeFuer('familie', 'privat')).toEqual(['familie_lage']);
    // Privat-Aktionen ziehen im Business nichts nach, Bereiche ohne Katalog-Bezug gar nichts.
    expect(leseWerkzeugeFuer('familie', 'business')).toEqual([]);
    expect(leseWerkzeugeFuer('lagebild', 'business')).toEqual([]);
    expect(leseWerkzeugeFuer('lagebild-privat', 'privat')).toEqual([]);
    expect(leseWerkzeugeFuer('wissen', 'business')).toEqual([]);
    // Mehrere Bereiche und kein Platz mehr: die Lese-Werkzeuge der vorderen Bereiche kommen trotzdem — es weicht ein hinteres Werkzeug eines später
    // getroffenen Bereichs, nie dessen erstes; die Grenze hält.
    const vier = manniWerkzeugWahl({ text: 'Gesellschaft Rechnung Kampagne Termin', verfuegbar: alle, modus: 'business' });
    expect(vier.bereiche.slice(0, 2)).toEqual(['business', 'finanzen']);
    expect(vier.namen).toEqual(expect.arrayContaining(['unternehmen_lage', 'unternehmen_akte', 'rechnungen_lage', 'buchhaltung_lage', 'mandate_lage', 'marketing_lage', 'termin_vorbereiten']));
    expect(vier.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n))).toHaveLength(MANNI_GRENZE);
    // Sehr viele Bereiche: jeder behält sein erstes Werkzeug, die Grenze hält, kein Kern-Werkzeug weicht.
    const voll = manniWerkzeugWahl({ text: 'Gesellschaft Rechnung Kampagne Event Termin Aufgabe Ziel Notiz Mail Prozess Agent Lead', verfuegbar: alle, modus: 'business' });
    expect(voll.namen).toEqual(expect.arrayContaining(['unternehmen_lage', 'rechnungen_lage', 'marketing_lage', 'events_lage', 'termin_vorbereiten', 'aufgaben_lage']));
    expect(voll.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n))).toHaveLength(MANNI_GRENZE);
    for (const k of ['an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit']) expect(voll.namen, k).toContain(k);
    // Ohne `aktion_vorbereiten` (Person darf es nicht) zieht nichts nach.
    const ohneAktion = new Set([...alle].filter(n => n !== AKTION_WERKZEUG));
    const o = manniWerkzeugWahl({ text: 'Gesellschaft Rechnung Kampagne Termin', verfuegbar: ohneAktion, modus: 'business' });
    expect(o.namen).not.toContain('buchhaltung_lage');
  });

  it('fehlende Wörter: Urlaub, Vertrag schicken, archivieren, Gast, Marke, Mitschrift', () => {
    const alle = new Set([...MANNI_DIREKT]);
    const b = (text: string) => manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'business' });
    expect(b('Ich habe nächste Woche Urlaub').bereiche).toContain('planung');
    expect(b('Ich habe nächste Woche Urlaub').namen).toContain('kapazitaet_lage');
    expect(manniWerkzeugWahl({ text: 'Trag meinen Urlaub ein', verfuegbar: alle, modus: 'privat' }).namen).toContain('kapazitaet_lage');
    expect(b('Ich arbeite jetzt 30 Stunden die Woche').bereiche).toContain('planung');
    expect(b('Schick den Vertrag raus').namen).toContain('marketing_stand');
    expect(b('Bitte den Vertragsentwurf fertigstellen').bereiche).toContain('marketing');
    expect(b('Archiviere den Kontakt').bereiche).toContain('vertrieb');
    expect(b('Archiviere das Ziel').namen).toContain('planung_lage');
    expect(b('Archiviere das Konto').namen).toContain('buchhaltung_lage');
    expect(b('Nimm den Gast von der Liste').bereiche).toContain('event');
    expect(b('Nimm den Gast von der Liste').namen).toContain('marketing_stand');
    expect(b('Widerruf den Kunden-Link').namen).toContain('marketing_stand');
    expect(b('Trag die Marke ein').namen).toContain('unternehmen_akte');
    expect(b('Halte das Ereignis fest: neue Geschäftsadresse').bereiche).toContain('business');
    expect(b('Halte eine Mitschrift zum Termin fest').namen).toContain('lieferung_lage');
    // Kein Fehlgriff durch die neuen Wörter.
    expect(bereicheFuer('Auf jeden Fall, kurz gefasst')).not.toContain('business');
    expect(bereicheFuer('Der Termin wurde abgesagt')).not.toContain('event');
    expect(manniWerkzeugWahl({ text: 'Nimm den Gast von der Liste', verfuegbar: alle, modus: 'privat' }).namen).not.toContain('marketing_stand');
  });
});

describe('(4) Wirkung „loeschen“ und der verschärfte Weg des Ja', () => {
  it('umgestellt: Gast weg, Kunden-Link und Formular-Link widerrufen = loeschen; Beschluss fassen und Gesellschafter = nur Klick; Schild mit Gewicht = nur Sitzung', () => {
    for (const id of LOESCHEND) expect(AKTION.get(id)!.wirkung, id).toBe('loeschen');
    for (const id of NUR_KLICK) expect(AKTION.get(id), id).toMatchObject({ wirkung: 'intern', freigabe: 'klick' });
    for (const id of NUR_SITZUNG) expect(AKTION.get(id), id).toMatchObject({ wirkung: 'intern', freigabe: 'sitzung' });
    // Leichte Vermerke bleiben, wie sie waren (auch über den Dienstweg, wie der Fristen-Durchgang).
    for (const id of ['schild_dokument', 'schild_pflicht']) expect(AKTION.get(id)!.freigabe, id).toBeUndefined();
    // Nie schwächer: wer nach außen ging oder Geld betraf, tut es weiter; `freigabe` verschärft nur.
    for (const a of AKTIONEN) {
      expect(['intern', 'aussen', 'geld', 'loeschen'], a.id).toContain(a.wirkung);
      if (a.wirkung !== 'intern') { expect(nurMitSitzung(a), a.id).toBe(true); expect(nurPerKlick(a), a.id).toBe(true); }
      if (a.freigabe) expect(nurMitSitzung(a), a.id).toBe(true);
      if (a.freigabe === 'klick') expect(nurPerKlick(a), a.id).toBe(true);
      if (a.freigabe === 'sitzung' && a.wirkung === 'intern') expect(nurPerKlick(a), a.id).toBe(false);
    }
    // Die Vorschau sagt, was wegfällt und dass es nicht rückholbar ist.
    expect(AKTION.get('event_gast_weg')!.vorschau({ id: 't-1' })).toMatch(/LÖSCHT.*nicht rückholbar/);
    expect(AKTION.get('kundenlink_widerrufen')!.vorschau({ linkId: 'kl-x' })).toMatch(/WIDERRUFT.*nicht rückholbar/);
    expect(katalogZeile(AKTION.get('event_gast_weg')!)).toContain('[loeschen]');
    expect(katalogZeile(AKTION.get('beschluss_fassen')!)).toContain('[intern, nur Klick]');
  });

  it('Löschen und „nur Klick“: nie Dienstweg, nie Kanal, nie per Wort, nie ohne Stand — nur der Klick aus der Sitzung', () => {
    for (const id of [...LOESCHEND, ...NUR_KLICK]) {
      const v = karte(id);
      expect(brauchtSitzungsKlick(v), id).toBe(true);
      expect(wortErlaubt(v), id).toBe(false);
      expect(freigabeWegPruefen(v, { dienst: true, per: 'klick', stand: 's' }), id).toMatchObject({ status: 403, code: 'nur-sitzung' });
      expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: 's', kanal: 'telegram' }), id).toMatchObject({ status: 403, code: 'nur-sitzung' });
      expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: 's', kanal: 'whatsapp' }), id).toMatchObject({ status: 403, code: 'nur-sitzung' });
      expect(freigabeWegPruefen(v, { dienst: false, per: 'wort', stand: 's' }), id).toMatchObject({ status: 409, code: 'nur-klick' });
      expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: null }), id).toMatchObject({ status: 409, code: 'stand-fehlt' });
      expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: 's' }), id).toBeNull();
    }
    for (const id of LOESCHEND) expect(rechteVon(karte(id)), id).toBe('loeschen');
    // Eine Rechteklasse an der Karte schwächt nie: „intern“ an einer Lösch-Karte ändert nichts.
    expect(brauchtSitzungsKlick(karte('event_gast_weg', { rechte: 'intern' }))).toBe(true);
    expect(brauchtSitzungsKlick(karte('beschluss_fassen', { rechte: 'intern' }))).toBe(true);
  });

  it('Schild mit Gewicht: nie über Dienstweg oder Kanal — in der eigenen Sitzung wie jede interne Karte; leichte Vermerke unverändert', () => {
    for (const id of NUR_SITZUNG) {
      const v = karte(id);
      expect(nurInSitzung(v), id).toBe(true);
      expect(brauchtSitzungsKlick(v), id).toBe(false);
      expect(freigabeWegPruefen(v, { dienst: true, per: 'klick', stand: 's' }), id).toMatchObject({ status: 403, code: 'nur-sitzung' });
      expect(freigabeWegPruefen(v, { dienst: false, per: 'wort', stand: null, kanal: 'telegram' }), id).toMatchObject({ status: 403, code: 'nur-sitzung' });
      expect(freigabeWegPruefen(v, { dienst: false, per: 'wort', stand: null, kanal: 'whatsapp' }), id).toMatchObject({ status: 403, code: 'nur-sitzung' });
      expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: null }), id).toBeNull();
      expect(freigabeWegPruefen(v, { dienst: false, per: 'wort', stand: null }), id).toBeNull();
      // Nach fremdem Text bleibt es beim Klick (Regel aus ja.ts).
      expect(freigabeWegPruefen({ ...v, eingabe: { ...v.eingabe, fremd: true } }, { dienst: false, per: 'wort', stand: null }), id).toMatchObject({ code: 'nur-klick' });
    }
    for (const id of ['schild_dokument', 'schild_pflicht', 'ziel_anlegen']) {
      expect(nurInSitzung(karte(id)), id).toBe(false);
      expect(freigabeWegPruefen(karte(id), { dienst: true, per: 'klick', stand: null }), id).toBeNull();
    }
    // Karten anderer Werkzeuge berührt die Regel nicht.
    expect(nurInSitzung({ werkzeug: 'create_task', eingabe: { aktion: 'beschluss_fassen' } })).toBe(false);
  });

  it('Ausführen: ohne Sitzung läuft keine dieser Aktionen — auch wenn die Weg-Prüfung umgangen würde', async () => {
    for (const id of [...LOESCHEND, ...NUR_KLICK, ...NUR_SITZUNG]) {
      const r = await aktionAusfuehren(AKTION.get(id)!, {}, 'mk-test', 'person-a', false, 's');
      expect(r.status, id).toBe(403);
      expect(String(r.json.fehler), id).toMatch(/eigenen Sitzung/);
    }
  });

  it('Ende zu Ende: die Karte „Formular-Link widerrufen“ trägt „loeschen“, der Satz verlangt den Klick, der Dienstweg führt nichts aus', async () => {
    expect(aktionPruefen('formular_link_widerrufen', { id: 'fl-abcd-1234' }).ok).toBe(true);
    const r = await vorbereiten({ aktion: 'formular_link_widerrufen', felder: { id: 'fl-abcd-1234' } }, BUSINESS);
    expect(JSON.stringify(r)).toMatch(/NICHT AUSGEFÜHRT/);
    expect(JSON.stringify(r)).toMatch(/löscht bzw\. entzieht.*per Klick/);
    const k = (await offene()).find(v => v.eingabe.aktion === 'formular_link_widerrufen')!;
    expect(k.rechte).toBe('loeschen');
    expect(freigabeWegPruefen(k, { dienst: true, per: 'klick', stand: 's' })).toMatchObject({ status: 403 });
    expect(freigabeWegPruefen(k, { dienst: false, per: 'wort', stand: 's' })).toMatchObject({ status: 409, code: 'nur-klick' });
    expect(await MANNI_STAPEL_ART.freigeben(k, 'person-a', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect((await offene()).some(v => v.id === k.id), 'Karte bleibt offen').toBe(true);
    await ablehnen(k);
    // Eine interne Karte ohne Gewicht trägt keine Rechteklasse (kein Chip, Ja per Taste bleibt möglich).
    const z = await karteFuer('ziel_anlegen', { horizont: 'woche', titel: 'Erfundenes Ziel' }, BUSINESS);
    expect(z.rechte).toBeUndefined();
    await ablehnen(z);
  });
});
