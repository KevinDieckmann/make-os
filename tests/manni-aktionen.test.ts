// ─── Manni handelt — Aktions-Katalog, Karte zum Ja, Ausführung wie ein Klick (13.12., MANNI_PLAN.md › 12, F1) ──────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz. Geprüft:
//   · Katalog: jede Route steht im Routen-Register mit ihrer Methode und ist für die Ausführung freigeschaltet; nichts Persönliches im Katalog.
//   · Prüfung der Felder (unbekannt, Pflicht, Typ, Länge — nie still gekürzt).
//   · Ablauf: vorbereiten legt NUR eine Karte (nichts geschrieben) → Ja aus der eigenen Sitzung schreibt über die Route → Ziel im Bestand.
//   · Grenzen: andere Person gibt nicht frei · fremder Haushalt bereitet nichts vor · außen/Geld nie über den Dienstweg.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-aktionen-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-aktionen', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { AKTIONEN, AKTION, aktionPruefen, katalogText, nurMitSitzung } from '@/lib/manni/aktionen';
import { AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_REGISTER, AKTION_WERKZEUG, MANNI_STAPEL_ART, aktionAusfuehren } from '@/lib/manni/aktion-werkzeug';
import { ROUTEN_REGISTER, registerSchluesselFuer } from '@/lib/zugang/routen-register';
import { kontenSaeen } from './fixtures/agenten-kern';

afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Katalog', () => {
  it('jede Aktion: Route im Routen-Register mit dieser Methode, zur Ausführung freigeschaltet, Kennung eindeutig', () => {
    expect(new Set(AKTIONEN.map(a => a.id)).size).toBe(AKTIONEN.length);
    for (const a of AKTIONEN) {
      const schluessel = registerSchluesselFuer(a.route);
      const eintrag = schluessel ? ROUTEN_REGISTER[schluessel] : undefined;
      expect(eintrag, `${a.id}: ${a.route} fehlt im Routen-Register`).toBeTruthy();
      expect(JSON.stringify(eintrag), `${a.id}: Methode ${a.methode}`).toContain(a.methode);
      expect(AKTION_ROUTEN[a.route], `${a.id}: Route nicht in AKTION_ROUTEN`).toBeTypeOf('function');
      for (const p of a.pflicht) expect(a.felder[p], `${a.id}: Pflichtfeld ${p}`).toBeTruthy();
      // Mit Stand: die Route muss ihn per GET liefern können.
      if (a.stand) { expect(JSON.stringify(eintrag), `${a.id}: GET für den Stand`).toContain('GET'); expect(a.felder[a.stand.idFeld], `${a.id}: idFeld`).toBeTruthy(); }
    }
  });

  it('außen und Geld nur mit Sitzung; Planung bleibt intern', () => {
    expect(nurMitSitzung(AKTION.get('rechnung_mahnen')!)).toBe(true);
    expect(nurMitSitzung(AKTION.get('ziel_anlegen')!)).toBe(false);
  });

  it('nichts Persönliches im Katalog (Plattform-Regel)', () => {
    const roh = readFileSync('lib/manni/aktionen.ts', 'utf8') + katalogText();
    expect(roh).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation/i);
  });

  it('Werkzeug ist eingehängt: frei (legt nur eine Karte), Beschreibung trägt den Katalog', () => {
    expect(AKTION_REGISTER[AKTION_WERKZEUG].risiko).toBe('frei');
    expect(typeof AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf).toBe('function');
  });
});

describe('Felder prüfen', () => {
  it('unbekannte Aktion, fehlende Pflicht, falscher Typ, zu lang → Fehler; nie gekürzt', () => {
    expect(aktionPruefen('gibt_es_nicht', {}).ok).toBe(false);
    expect(aktionPruefen('ziel_anlegen', { titel: 'X' })).toMatchObject({ ok: false, fehler: expect.stringContaining('horizont') });
    expect(aktionPruefen('ziel_anlegen', { horizont: 'jahrzehnt', titel: 'X' }).ok).toBe(false);
    expect(aktionPruefen('ziel_anlegen', { horizont: 'jahr', titel: 'x'.repeat(201) }).ok).toBe(false);
    expect(aktionPruefen('meilenstein_anlegen', { titel: 'M', faellig: '01.02.2027' }).ok).toBe(false);
  });
  it('gültig: Zahl auch als deutscher Text, unbekannte Felder fallen weg', () => {
    const p = aktionPruefen('ziel_anlegen', { horizont: 'jahr', titel: 'Umsatz', zielwert: '1.500', fremd: 'weg' });
    expect(p.ok).toBe(true);
    if (p.ok) { expect(p.felder).toEqual({ horizont: 'jahr', titel: 'Umsatz', zielwert: 1500 }); expect(p.def.anfrage(p.felder, 'z-1')).toMatchObject({ horizont: 'jahr', ops: [{ op: 'upsert', eintrag: { id: 'z-1', space: 'business', zielwert: 1500 } }] }); }
  });
});

describe('Ablauf: vorbereiten → Ja → über die Route', () => {
  let db: typeof import('@/lib/store/local-db');
  beforeAll(async () => {
    await kontenSaeen();
    db = await import('@/lib/store/local-db');
  });

  const vorbereiten = (eingabe: Record<string, unknown>, person?: string) => AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf(eingabe, 'http://test', person);
  const offeneKarte = async () => ((await stapelRoh<{ vorschlaege: import('@/lib/manni/stapel').Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni' && v.status === 'offen');

  it('fremder Haushalt und ohne Person: keine Karte', async () => {
    expect(JSON.stringify(await vorbereiten({ aktion: 'ziel_anlegen', felder: { horizont: 'jahr', titel: 'Z' } }, 'gast'))).toMatch(/Haushalt/);
    expect(JSON.stringify(await vorbereiten({ aktion: 'ziel_anlegen', felder: { horizont: 'jahr', titel: 'Z' } }))).toMatch(/Keine Person/);
    expect(await offeneKarte()).toHaveLength(0);
  });

  it('vorbereiten schreibt NICHTS ins Ziel — erst das Ja aus der Sitzung', async () => {
    const r = await vorbereiten({ aktion: 'ziel_anlegen', felder: { horizont: 'jahr', titel: 'Wiederkehrender Umsatz', zielwert: 1000, messgroesse: 'mrr', jahr: 2027 } }, 'person-a');
    expect(JSON.stringify(r)).toMatch(/NICHT AUSGEFÜHRT/);
    const [karte] = await offeneKarte();
    expect(karte).toBeTruthy();
    const kennung = String(karte.eingabe.kennung);
    const vorher = JSON.stringify(await db.loadJson('ziele'));
    expect(vorher).not.toContain(kennung);

    // Eine andere Person des Haushalts gibt nicht frei.
    expect(await MANNI_STAPEL_ART.freigeben(karte, 'person-b', { sitzung: true })).toMatchObject({ ok: false, status: 403 });

    const ja = await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    expect(JSON.stringify(await db.loadJson('ziele'))).toContain(kennung);
    const nachher = ((await stapelRoh<{ vorschlaege: import('@/lib/manni/stapel').Vorschlag[] }>())?.vorschlaege ?? []).find(v => v.id === karte.id);
    expect(nachher?.status).toBe('freigegeben');

    // Rechte-Prüfung 13.12. (R6): ein zweites Ja auf dieselbe Karte führt nichts noch einmal aus.
    const zweites = await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: true });
    expect(zweites).toMatchObject({ ok: false, status: 409 });
    const ziele = JSON.stringify(await db.loadJson('ziele'));
    expect(ziele.split(kennung).length - 1).toBe(1);
  });

  it('nach fremdem Text: Karte heißt „Prüfen · …“ und trägt die Marke (außen/Geld dann nur per Klick)', async () => {
    const { AKTION_WERKZEUGE: W } = await import('@/lib/manni/aktion-werkzeug');
    const r = await W.aktion_vorbereiten.lauf({ aktion: 'ziel_anlegen', felder: { horizont: 'jahr', titel: 'Nach fremdem Text', zielwert: 5, jahr: 2027 } }, 'test', 'person-a', { zoe: { fremdGelesen: true } } as never);
    expect(JSON.stringify(r)).toMatch(/NICHT AUSGEFÜHRT/);
    const karte = (await offeneKarte()).find(k => String(k.titel).includes('Nach fremdem Text') || JSON.stringify(k.eingabe).includes('Nach fremdem Text'))!;
    expect(karte.titel).toMatch(/^Prüfen · /);
    expect(karte.eingabe).toMatchObject({ fremd: true, wirkung: 'intern' });
  });

  it('Angebot/Rechnung: unbekannte Kennung → keine Karte; ohne festgehaltenen Stand nie ausgeführt', async () => {
    const vorher = (await offeneKarte()).length;
    expect(JSON.stringify(await vorbereiten({ aktion: 'angebot_stellen', felder: { id: 'ang-gibt-es-nicht' } }, 'person-a'))).toMatch(/Nicht gefunden/);
    expect((await offeneKarte()).length).toBe(vorher);
    expect(await aktionAusfuehren(AKTION.get('rechnung_stellen')!, { id: 're-x' }, 'mk-test-0002', 'person-a', true)).toMatchObject({ status: 409 });
    expect(nurMitSitzung(AKTION.get('angebot_stellen')!) && nurMitSitzung(AKTION.get('rechnung_stellen')!) && nurMitSitzung(AKTION.get('angebot_annehmen')!)).toBe(true);
  });

  it('CRM-Bestand (14.12.): Manni findet Deal und Kampagne über die echte Antwort von GET /api/crm/bestand — Kampagne pausieren auf Ja', async () => {
    const leer = { firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] };
    await db.saveJson('crm', { ...leer,
      chancen: [{ id: 'ch-manni', titel: 'Beispiel-Deal', kontaktIds: [], stufe: 'angebot', historie: [], wert: { betrag: 1, basis: 'monat' }, art: 'retainer', gesellschaft: 'offen', besitzer: 'person-a', angelegt: 'x', geaendert: 'x' }],
      kampagnen: [{ id: 'kp-manni', name: 'Beispiel-Kampagne', playbook: 'eigen', ziel: 'Test', zielgruppe: {}, kanal: 'mail', status: 'aktiv', schritte: [], kontaktIds: [], ergebnisse: [] }] });
    // Deal: der Stand wird gefunden (vorher scheiterte das am Pfad der Liste).
    expect(JSON.stringify(await vorbereiten({ aktion: 'deal_stufe', felder: { id: 'ch-manni', stufe: 'geparkt', wiedervorlage: '2027-02-01' } }, 'person-a'))).toMatch(/NICHT AUSGEFÜHRT/);
    // Kampagne: Karte, dann Ja aus der Sitzung → Status „entwurf“ (= pausiert).
    expect(JSON.stringify(await vorbereiten({ aktion: 'kampagne_status', felder: { id: 'kp-manni', status: 'entwurf' } }, 'person-a'))).toMatch(/NICHT AUSGEFÜHRT/);
    const karte = (await offeneKarte()).find(k => JSON.stringify(k.eingabe).includes('kp-manni'))!;
    expect(karte).toBeTruthy();
    // „aussen“: nie über den Dienstweg.
    expect(await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: false })).toMatchObject({ ok: false });
    const ja = await MANNI_STAPEL_ART.freigeben(karte, 'person-a', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    const crm = await db.loadJson<{ kampagnen: { id: string; status: string }[] }>('crm');
    expect(crm?.kampagnen.find(k => k.id === 'kp-manni')?.status).toBe('entwurf');
  });

  it('Deal-Stufen laufen gleich mit der Pipeline', async () => {
    const { STUFEN } = await import('@/lib/crm/pipeline');
    const { DEAL_STUFEN } = await import('@/lib/manni/aktionen');
    expect([...DEAL_STUFEN]).toEqual(STUFEN.map(s => s.id));
    const a = AKTION.get('deal_stufe')!.anfrage({ id: 'd-1', stufe: 'bedarf', schritt: 'Termin', schrittDatum: '2027-01-10' }, 'mk-x', 'st-1');
    expect(a).toEqual({ ops: [{ liste: 'chancen', op: 'teil', id: 'd-1', felder: { stufe: 'bedarf', naechsterSchritt: { text: 'Termin', datum: '2027-01-10' } }, stand: 'st-1' }] });
  });

  it('außen/Geld über den Dienstweg → 403, ohne die Route zu treffen', async () => {
    const def = AKTION.get('rechnung_mahnen')!;
    expect(await aktionAusfuehren(def, { id: 're-x', stufe: '1' }, 'mk-test-0001', 'person-a', false)).toMatchObject({ status: 403 });
  });
});
