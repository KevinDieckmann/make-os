// ─── Manni bedient die Kanäle (19.12., MANNI_ABDECKUNG.md › Runde 2 › K) ───────────────────────────────────────────────────────────────────
// Erfundene Konten und Kontakte (`@example.invalid`), eigener Datenordner, KEIN Netz: `fetch` wirft für jede Adresse; Brevo und Meta sind nachgebaut
// (`_fetchSetzen`) und zählen mit. Geprüft:
//   · Katalog lib/manni/aktionen/kanaele.ts: Route im Routen-Register und freigeschaltet, Kennungen im Gleichlauf mit den Quellen, Wirkung
//     festgeschrieben, nichts Persönliches, Anfrage-Körper wie die Oberfläche.
//   · Modus: im Modus Privat entsteht für KEINE Aktion eine Karte; fremder Haushalt nichts; Anwalts-Mappe nur volle Mitglieder.
//   · Karte statt Direktwirkung; außen/Löschen nie ohne Sitzung; Stand-Konflikt → 409, nichts geändert.
//   · `kanaele_stand`: nur Business, nur Haushalt, nur Kennungen — nie Adresse, Nummer, Name oder Text Dritter.
//   · `kanal_nachricht_vorbereiten`: Empfänger nur als Kontakt-Kennung, Art. 18/Werbesperre nie, gesendet nur per Klick aus der eigenen Sitzung,
//     einmal, über die Route der Oberfläche; geänderte Adresse/anderes Gespräch → 409.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const NR_ID = '100200300400500';
const KUNDE = '4915112345678';
const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-abdeckung2-kanaele-'));
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-abdeckung2-kanaele', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault'),
    BREVO_API_KEY: `xkeysib-${'a'.repeat(64)}-pruefung`, BREVO_SCHREIBEN: '1', NEXT_PUBLIC_MAKE_BAU: '',
    WHATSAPP_TELEFONNUMMER_ID: '100200300400500', WHATSAPP_WABA_ID: '200300400500600', WHATSAPP_ZUGRIFFSSCHLUESSEL: `EAAGtest${'Z'.repeat(120)}`,
    WHATSAPP_APP_GEHEIMNIS: 'f0e1d2c3b4a5f6e7d8c9b0a1f2e3d4c5', WHATSAPP_VERIFY_TOKEN: 'c'.repeat(48), WHATSAPP_BEREICH: 'ug', WHATSAPP_PERSONEN: '',
  });
  for (const k of ['MAKE_OS_DATEN_SCHLUESSEL', 'ANTHROPIC_API_KEY']) delete process.env[k];
  return o;
});

import { AKTION, aktionPruefen, nurMitSitzung } from '@/lib/manni/aktionen';
import { AKTIONEN_KANAELE, SOCIAL_PLATTFORM_IDS, SOCIAL_FORMAT_ARTEN, FOLGE_STATUS_INTERN, WEB_LISTEN_AKTION, MAPPE_ARTEN, mappeFragen } from '@/lib/manni/aktionen/kanaele';
import { AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_WERKZEUG, AKTION_NUR_BUSINESS, AKTION_NUR_VOLLE_MITGLIEDER, MANNI_STAPEL_ART } from '@/lib/manni/aktion-werkzeug';
import { KANAELE_WERKZEUGE, KANAELE_STAND, KANAL_NACHRICHT, KANAL_NUR_BUSINESS, KANAL_NUR_KONTAKT, KANAL_TEILE } from '@/lib/manni/kanaele-werkzeuge';
import { ROUTEN_REGISTER, registerSchluesselFuer } from '@/lib/zugang/routen-register';
import { kontenSaeen } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
let netz = 0;
const altesFetch = globalThis.fetch;
/** Was an Brevo bzw. Meta ging (nur Pfad und Körper). */
let gesendet: { ziel: 'brevo' | 'meta'; pfad: string; body?: Record<string, unknown> }[] = [];

const H = `${'a'.repeat(31)}1`;
const WQ = 'wq-00000000-0000-0000-0000-000000000001';
/** Gültige Mindest-Eingabe je Aktion — für „im Modus Privat nie“ und die Prüfung der Felder. */
const GUELTIG: Record<string, Record<string, unknown>> = {
  website_faq_anlegen: { frage: 'Wie läuft ein Erstgespräch ab?', antwort: 'In dreißig Minuten klären wir das Ziel.' },
  website_faq_aendern: { id: WQ, frage: 'Wie läuft es ab?', antwort: 'Kurz und klar.', sichtbar: false, rang: 0 },
  website_fakt_anlegen: { text: 'Gegründet im Beispieljahr.' },
  website_text_aendern: { id: 'start.titel', text: 'Neuer Titel' },
  website_eintrag_entfernen: { liste: 'faq', id: WQ },
  website_eingang_erneut: { id: 'we-test-0001' },
  website_eingang_uebernehmen: { id: 'we-test-0001' },
  website_eingang_verwerfen: { id: 'we-test-0001' },
  social_kanal_anlegen: { name: 'Beispielkanal', plattformen: 'instagram, linkedin' },
  social_kanal_aendern: { id: 'sk-test', name: 'Neu' },
  social_kanal_archiv: { id: 'sk-test', archiv: true },
  social_notaus: { id: 'sk-test' },
  social_notaus_loesen: { id: 'sk-test', posten: true },
  social_kontostand: { kanalId: 'sk-test', plattform: 'instagram', am: '2026-12-01', follower: 120 },
  social_format_anlegen: { kanalId: 'sk-test', name: 'Kurz erklärt' },
  social_format_freigeben: { id: 'sf-test', freigeben: true },
  social_folge_anlegen: { kanalId: 'sk-test', titel: 'Erste Folge' },
  social_folge_aendern: { id: 'sv-test', beschriftung: 'Neuer Text' },
  social_folge_freigeben: { id: 'sv-test' },
  social_folge_umplanen: { id: 'sv-test', geplantAm: '2027-01-10', geplantUm: '09:30' },
  social_veroeffentlicht: { folgeId: 'sv-test', plattform: 'linkedin', am: '2026-12-10' },
  rueckmeldung_zuordnen: { h: H, kontaktId: 'c-erika-01' },
  rueckmeldung_anlegen: { h: H, vorname: 'Erika' },
  rueckmeldung_ignorieren: { h: H },
  anwalts_mappe: { art: 'gesellschaft', gesellschaft: 'ug' },
};
const AUSSEN = ['social_folge_freigeben', 'social_folge_umplanen', 'social_format_freigeben', 'social_notaus_loesen', 'website_eingang_erneut', 'website_faq_aendern', 'website_faq_anlegen', 'website_fakt_anlegen', 'website_text_aendern'];
const LOESCHEN = ['website_eingang_verwerfen', 'website_eintrag_entfernen'];

afterAll(() => { globalThis.fetch = altesFetch; vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });

describe('Katalog Kanäle', () => {
  it('jede Aktion: Route im Register mit Methode, freigeschaltet, gültige Mindest-Eingabe, Lese-Werkzeug genannt', () => {
    expect(AKTIONEN_KANAELE.length).toBe(Object.keys(GUELTIG).length);
    for (const a of AKTIONEN_KANAELE) {
      expect(AKTION.get(a.id), a.id).toBe(a);
      const eintrag = ROUTEN_REGISTER[registerSchluesselFuer(a.route)!];
      expect(JSON.stringify(eintrag), `${a.id}: ${a.methode} ${a.route}`).toContain(a.methode);
      if (a.stand) expect(JSON.stringify(eintrag), `${a.id}: GET für den Stand`).toContain('GET');
      expect(AKTION_ROUTEN[a.route], a.id).toBeTypeOf('function');
      expect(a.bereich, a.id).toBe(a.id === 'anwalts_mappe' ? 'unternehmen' : 'marketing');
      expect((a as { liestAus?: string }).liestAus, a.id).toBe(a.id === 'anwalts_mappe' ? 'unternehmen_akte' : 'kanaele_stand');
      const p = aktionPruefen(a.id, GUELTIG[a.id]);
      expect(p.ok, `${a.id}: ${p.ok ? '' : p.fehler}`).toBe(true);
      if (p.ok) expect(a.vorschau(p.felder)).not.toMatch(/undefined|\[object/);
    }
  });

  it('Wirkung festgeschrieben: öffentlich/Freigabe = außen, endgültig weg = löschen — und NICHTS läuft ohne die eigene Sitzung', () => {
    expect(AKTIONEN_KANAELE.filter(a => a.wirkung === 'aussen').map(a => a.id).sort()).toEqual([...AUSSEN].sort());
    expect(AKTIONEN_KANAELE.filter(a => (a.wirkung as string) === 'loeschen').map(a => a.id).sort()).toEqual([...LOESCHEN].sort());
    // Alle Routen des Pakets nehmen Schreibendes nur per Sitzung — auch die internen Aktionen gehen nie über Dienstweg oder Kanal.
    for (const a of AKTIONEN_KANAELE) expect(nurMitSitzung(a), a.id).toBe(true);
    // Der Katalog hat KEINE Zeile, die eine Mail oder WhatsApp verschickt — das geht nur über kanal_nachricht_vorbereiten (Kontakt-Kennung, Server liest die Adresse).
    expect(AKTIONEN_KANAELE.some(a => /brevo\/senden|whatsapp\/senden/.test(a.route))).toBe(false);
    // Endgültiges sagt die Vorschau.
    expect(AKTION.get('website_eintrag_entfernen')!.vorschau({ liste: 'faq', id: WQ })).toMatch(/1 Eintrag.*ENDGÜLTIG.*nicht rückholbar/);
    expect(AKTION.get('website_eingang_verwerfen')!.vorschau({ id: 'we-test-0001' })).toMatch(/ENDGÜLTIG gelöscht.*nicht rückholbar/);
    expect(AKTION.get('anwalts_mappe')!.vorschau(GUELTIG.anwalts_mappe)).toMatch(/nichts wird verschickt.*keine Rechtsberatung/i);
  });

  it('Kennungen laufen gleich mit den Quellen', async () => {
    const { SOCIAL_PLATTFORMEN, INHALT_ARTEN, FOLGE_STATUS } = await import('@/lib/social/typen');
    const { WEB_LISTEN } = await import('@/lib/website/regeln');
    expect([...SOCIAL_PLATTFORM_IDS]).toEqual([...SOCIAL_PLATTFORMEN]);
    expect([...SOCIAL_FORMAT_ARTEN]).toEqual([...INHALT_ARTEN]);
    for (const s of FOLGE_STATUS_INTERN) expect(FOLGE_STATUS, s).toContain(s);
    // Manni setzt „freigegeben“ nur über die eigene Aktion (außen), „veröffentlicht“ nur als Vermerk — nie über social_folge_aendern.
    expect([...FOLGE_STATUS_INTERN]).not.toContain('freigegeben');
    expect([...FOLGE_STATUS_INTERN]).not.toContain('veroeffentlicht');
    for (const l of WEB_LISTEN_AKTION) expect(WEB_LISTEN, l).toContain(l);
    const mappe = readFileSync('lib/recht/mappe.ts', 'utf8');
    for (const a of MAPPE_ARTEN) expect(mappe, a).toContain(`o.art === '${a}'`);
  });

  it('nichts Persönliches, keine Adresse als Literal (nur über WEG)', () => {
    for (const datei of ['lib/manni/aktionen/kanaele.ts', 'lib/manni/kanaele-werkzeuge.ts']) {
      const roh = readFileSync(datei, 'utf8');
      expect(roh, datei).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation/i);
      expect(roh, datei).not.toMatch(/['"`]\/os\//);
    }
  });

  it('Anfrage-Körper wie die Oberfläche', () => {
    const k = 'mk-0000-1111';
    const an = (id: string, f: Record<string, unknown>, stand?: string) => AKTION.get(id)!.anfrage(f, k, stand);
    expect(an('website_faq_anlegen', { frage: 'F', antwort: 'A', sichtbar: true, gruppe: 'G' })).toEqual({ ops: [{ liste: 'faq', art: 'setze', id: 'wq-0000-1111', eintrag: { frage: 'F', antwort: 'A', sichtbar: true, rang: 0, gruppe: 'G' } }] });
    expect(an('website_faq_anlegen', { frage: 'F', antwort: 'A' })).toMatchObject({ ops: [{ eintrag: { sichtbar: false } }] });
    expect(an('website_faq_aendern', { id: WQ, frage: 'F', antwort: 'A', sichtbar: false, rang: 3 }, 'st')).toEqual({ ops: [{ liste: 'faq', art: 'setze', id: WQ, eintrag: { frage: 'F', antwort: 'A', sichtbar: false, rang: 3 }, stand: 'st' }] });
    expect(an('website_text_aendern', { id: 'start.titel', text: 'T' }, 'st')).toEqual({ ops: [{ liste: 'texte', art: 'setze', id: 'start.titel', eintrag: { text: 'T' }, stand: 'st' }] });
    expect(an('website_eintrag_entfernen', { liste: 'fakten', id: 'wf-abcd' }, 'st')).toEqual({ ops: [{ liste: 'fakten', art: 'weg', id: 'wf-abcd', stand: 'st' }] });
    expect(an('website_eingang_uebernehmen', { id: 'we-test-0001' })).toEqual({ aktion: 'uebernehmen', id: 'we-test-0001' });
    expect(an('social_kanal_anlegen', { name: 'K', plattformen: 'instagram, linkedin, instagram', art: 'firma' })).toEqual({ ops: [{ op: 'kanal', eintrag: { name: 'K', plattformen: ['instagram', 'linkedin'], art: 'firma' } }] });
    // Not-Aus: anhalten setzt nur true, lösen nur false — nie umgekehrt.
    expect(an('social_notaus', { id: 'sk-1' }, 'st')).toEqual({ ops: [{ op: 'notaus', id: 'sk-1', posten: true, antworten: true, stand: 'st' }] });
    expect(an('social_notaus', { id: 'sk-1', antworten: true }, 'st')).toEqual({ ops: [{ op: 'notaus', id: 'sk-1', antworten: true, stand: 'st' }] });
    expect(an('social_notaus_loesen', { id: 'sk-1', posten: true }, 'st')).toEqual({ ops: [{ op: 'notaus', id: 'sk-1', posten: false, stand: 'st' }] });
    expect(an('social_format_freigeben', { id: 'sf-1', freigeben: true }, 'st')).toEqual({ ops: [{ op: 'format-freigeben', id: 'sf-1', freigeben: true, stand: 'st' }] });
    expect(an('social_folge_anlegen', { kanalId: 'sk-1', titel: 'T', hook: 'H', geplantAm: '2027-01-10' })).toEqual({ ops: [{ op: 'folge', eintrag: { kanalId: 'sk-1', status: 'entwurf', titel: 'T', hooks: [{ text: 'H' }], geplantAm: '2027-01-10' } }] });
    expect(an('social_folge_aendern', { id: 'sv-1', status: 'verworfen' }, 'st')).toEqual({ ops: [{ op: 'folge', eintrag: { id: 'sv-1', status: 'verworfen' }, stand: 'st' }] });
    expect(an('social_folge_freigeben', { id: 'sv-1', geplantAm: '2027-01-10', geplantUm: '09:30' }, 'st')).toEqual({ ops: [{ op: 'folge', eintrag: { id: 'sv-1', status: 'freigegeben', geplantAm: '2027-01-10', geplantUm: '09:30' }, stand: 'st' }] });
    expect(an('social_veroeffentlicht', { folgeId: 'sv-1', plattform: 'linkedin', am: '2026-12-10' })).toEqual({ ops: [{ op: 'veroeffentlicht', folgeId: 'sv-1', plattform: 'linkedin', am: '2026-12-10' }] });
    expect(an('rueckmeldung_zuordnen', { h: H, kontaktId: 'c-erika-01' })).toEqual({ aktion: 'zuordnen', h: H, kontaktId: 'c-erika-01' });
    expect(an('rueckmeldung_anlegen', { h: H, vorname: 'E', firma: 'F' })).toEqual({ aktion: 'anlegen', h: H, vorname: 'E', firma: 'F' });
    expect(an('anwalts_mappe', { art: 'vertrag', gesellschaft: 'ug', vertrag: 'vt-test-0001', fragen: 'Erste Frage?\nZweite Frage?' })).toEqual({ aktion: 'mappe', thema: { art: 'vertrag', gesellschaftId: 'ug', vertragId: 'vt-test-0001' }, fragen: ['Erste Frage?', 'Zweite Frage?'] });
    expect(mappeFragen(' a ; b \n\n c ')).toEqual(['a', 'b', 'c']);
  });
});

describe('Felder prüfen — nichts wird still verworfen oder gekürzt', () => {
  const nein = (id: string, f: Record<string, unknown>, muster: RegExp) => { const p = aktionPruefen(id, f); expect(p.ok, id).toBe(false); if (!p.ok) expect(p.fehler).toMatch(muster); };
  it('Website: Länge, spitze Klammern, Kennungen, ganzer Eintrag beim Ändern', () => {
    nein('website_faq_anlegen', { frage: 'x'.repeat(301), antwort: 'A' }, /höchstens 300/);
    nein('website_faq_anlegen', { frage: 'F', antwort: '<b>A</b>' }, /ohne < und >/);
    nein('website_faq_aendern', { id: WQ, frage: 'F', antwort: 'A' }, /sichtbar/);
    nein('website_faq_aendern', { id: 'faq-1', frage: 'F', antwort: 'A', sichtbar: true, rang: 0 }, /wq-/);
    nein('website_eintrag_entfernen', { liste: 'bilder', id: WQ }, /liste/);
    nein('website_eintrag_entfernen', { liste: 'faq', id: 'start.titel' }, /Kennung/);
    nein('website_eingang_verwerfen', { id: 'c-erika-01' }, /we-/);
  });
  it('Social: Plattform, Kennung, Uhrzeit, Not-Aus-Richtung, kein „freigegeben“ über Ändern', () => {
    nein('social_kanal_anlegen', { name: 'K', plattformen: 'instagram, x' }, /plattformen/);
    nein('social_kanal_anlegen', { name: 'K', plattformen: 'instagram', art: 'person' }, /art/);
    nein('social_kanal_aendern', { id: 'sk-1' }, /Nichts zu ändern/);
    nein('social_notaus', { id: 'sk-1', posten: false }, /social_notaus_loesen/);
    nein('social_notaus_loesen', { id: 'sk-1' }, /posten=true/);
    nein('social_folge_anlegen', { kanalId: 'sk-1', titel: 'T', geplantUm: '09:30' }, /geplantAm/);
    nein('social_folge_anlegen', { kanalId: 'sk-1', titel: 'T', geplantAm: '2027-01-10', geplantUm: '25:00' }, /HH:MM/);
    nein('social_folge_anlegen', { kanalId: 'sk-1', titel: 'T', status: 'freigegeben' }, /status/);
    nein('social_folge_aendern', { id: 'sv-1', status: 'freigegeben' }, /status/);
    nein('social_folge_aendern', { id: 'sv-1', beschriftung: 'x'.repeat(2201) }, /höchstens 2200/);
    nein('social_folge_aendern', { id: 'sv-1' }, /Nichts zu ändern/);
    nein('social_veroeffentlicht', { folgeId: 'sv-1', plattform: 'linkedin', am: '2026-12-10', link: 'http://beispiel.invalid/a' }, /https/);
    nein('social_kontostand', { kanalId: 'sk-1', plattform: 'instagram', am: '2026-12-01', follower: 1.5 }, /follower/);
  });
  it('Rückmeldung und Mappe: Empfänger nur als Kontakt-Kennung, Fragen in der Grenze', () => {
    nein('rueckmeldung_zuordnen', { h: H, kontaktId: 'erika@example.invalid' }, /nie eine Adresse/);
    nein('rueckmeldung_zuordnen', { h: 'kurz', kontaktId: 'c-erika-01' }, /h:/);
    nein('anwalts_mappe', { art: 'vertrag', gesellschaft: 'ug' }, /vt-/);
    nein('anwalts_mappe', { art: 'gesellschaft', gesellschaft: 'ug', fragen: Array.from({ length: 21 }, (_, i) => `Frage ${i}`).join('\n') }, /höchstens 20/);
  });
});

describe('Ablauf über die Routen der Oberfläche', () => {
  let db: typeof import('@/lib/store/local-db');
  type Lauf = (i: Record<string, unknown>, o: string, p?: string, k?: never) => Promise<unknown>;
  const text = (r: unknown) => (typeof r === 'string' ? r : JSON.stringify(r));
  const vorbereiten = (aktion: string, felder: Record<string, unknown>, person: string | null = 'person-a', sicht?: 'privat' | 'business') =>
    (AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf as Lauf)({ aktion, felder }, 'http://test', person ?? undefined, (sicht ? { sicht } : undefined) as never).then(text);
  const alle = async () => (await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? [];
  const karten = async () => (await alle()).filter(v => v.bezug?.art === 'manni');
  const karteZu = async (aktion: string, teil = '') => (await karten()).filter(v => v.status === 'offen' && v.eingabe.aktion === aktion && JSON.stringify(v.eingabe).includes(teil)).at(-1)!;
  const ja = (k: Vorschlag, sitzung = true, person = 'person-a') => MANNI_STAPEL_ART.freigeben(k, person, { sitzung });
  const stand = (nur: string, kennung?: string, person: string | null = 'person-a', sicht?: 'privat' | 'business') =>
    (KANAELE_WERKZEUGE[KANAELE_STAND].lauf as Lauf)({ nur, ...(kennung ? { kennung } : {}) }, 'http://test', person ?? undefined, (sicht ? { sicht } : undefined) as never).then(text);
  const nachricht = (eingabe: Record<string, unknown>, person: string | null = 'person-a', kontext: Record<string, unknown> = {}) =>
    (KANAELE_WERKZEUGE[KANAL_NACHRICHT].lauf as Lauf)(eingabe, 'http://test', person ?? undefined, kontext as never).then(text);
  const nachrichtKarten = async () => (await alle()).filter(v => v.werkzeug === KANAL_NACHRICHT);
  const mailArt = async () => (await import('@/lib/manni/mail-neu')).MAIL_ARTEN;
  const kontakt = (id: string, extra: Record<string, unknown> = {}) => ({ id, vorname: 'Erika', nachname: 'Probe', email: `${id}@example.invalid`, stufe: 'gespraech', kreis: 'B', aktivitaeten: [], einwilligungen: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });
  const KONTAKTE = () => [
    kontakt('c-erika-01', { telefon: `+${KUNDE}` }),
    kontakt('c-sperre-01', { vorname: 'Sven', telefon: '+4915100000002', werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }),
    kontakt('c-art18-01', { vorname: 'Arne', telefon: '+4915100000003', eingeschraenkt: { seit: '2026-10-02', grund: 'Antrag', von: 'person-a' } }),
    kontakt('c-ohne-01', { vorname: 'Otto', telefon: '+4915100000004' }),
  ];
  const kartei = async (f: (k: Record<string, unknown>) => Record<string, unknown>) => db.saveJson('kontakte', { kontakte: KONTAKTE().map(f) });
  const waSpiegel = async (vorStunden = 1) => {
    const S = await import('@/lib/whatsapp/spiegel');
    const am = new Date(Date.now() - vorStunden * 3600_000).toISOString();
    const n = (nummer: string, i: number) => ({ id: `wamid.EIN${i}000001`, nummer, richtung: 'ein' as const, am, art: 'text' as const, text: 'Guten Tag, eine erfundene Nachricht.' });
    await S.aendereWaSpiegel(() => ({ v: 1, kontakte: Object.fromEntries([KUNDE, '4915100000002', '4915100000003'].map(x => [x, { nummer: x, name: 'Profil Beispiel', zuletztEingehend: am }])), nachrichten: Object.fromEntries([KUNDE, '4915100000002', '4915100000003'].map((x, i) => [`wamid.EIN${i}000001`, n(x, i)])) }) as never);
  };

  beforeAll(async () => {
    globalThis.fetch = (async (url: unknown) => { netz++; throw new Error(`Netz im Test gesperrt: ${String(url).slice(0, 80)}`); }) as typeof fetch;
    await kontenSaeen();
    db = await import('@/lib/store/local-db');
    await db.saveJson('kontakte', { kontakte: KONTAKTE() });
    await db.saveJson('tasks', { tasks: [], projects: [] });
    // Brevo und Meta nachgebaut — gezählt wird, was „hinausgeht“.
    const api = await import('@/lib/brevo/api');
    api._fetchSetzen((async (u: string | URL, init?: RequestInit) => {
      const pfad = new URL(String(u)).pathname.replace(/^\/v3/, '');
      const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
      if (pfad === '/smtp/templates') return new Response(JSON.stringify({ count: 2, templates: [
        { id: 11, name: 'TEST-01 Erste Probe', subject: 'Betreff elf', isActive: true, htmlContent: '<p>Hallo {{ params.vorname }}, Termin {{ params.meeting_name }}</p>', modifiedAt: '2026-11-01T10:00:00Z' },
        { id: 13, name: 'RECHT-01 Anwalt prüfen', subject: 'Betreff dreizehn', isActive: true, htmlContent: '<p>Hallo</p>', modifiedAt: '2026-11-01T10:00:00Z' },
      ] }), { status: 200 });
      if (pfad === '/smtp/email' && init?.method === 'POST') { gesendet.push({ ziel: 'brevo', pfad, ...(body ? { body } : {}) }); return new Response(JSON.stringify({ messageId: '<202612190001.abc@smtp-relay.example>' }), { status: 201 }); }
      return new Response('{}', { status: 404 });
    }) as typeof fetch);
    const G = await import('@/lib/whatsapp/graph');
    G._fetchSetzen((async (url: string, init: RequestInit) => {
      const u = new URL(url);
      const body = init.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
      if (u.pathname.endsWith(`/${NR_ID}/messages`)) { gesendet.push({ ziel: 'meta', pfad: u.pathname, ...(body ? { body } : {}) }); return new Response(JSON.stringify({ messaging_product: 'whatsapp', messages: [{ id: `wamid.OUT${gesendet.length}abcdef` }] }), { status: 200, headers: { 'content-type': 'application/json' } }); }
      return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as never);
    const r = await (await import('@/lib/brevo/vorlagen-server')).vorlagenAbholen({ person: 'person-a' });
    expect(r.ok, JSON.stringify(r)).toBe(true);
    await waSpiegel();
  });

  it('Modus Privat: für KEINE Aktion des Pakets entsteht eine Karte; fremder Haushalt und ohne Person ebenso; Mappe nur volle Mitglieder', async () => {
    for (const a of AKTIONEN_KANAELE) expect(await vorbereiten(a.id, GUELTIG[a.id], 'person-a', 'privat'), a.id).toContain(AKTION_NUR_BUSINESS);
    expect(await vorbereiten('website_faq_anlegen', GUELTIG.website_faq_anlegen, 'gast')).toMatch(/Haushalt/);
    expect(await vorbereiten('website_faq_anlegen', GUELTIG.website_faq_anlegen, null)).toMatch(/Keine Person/);
    expect(await vorbereiten('anwalts_mappe', GUELTIG.anwalts_mappe, 'team-c')).toContain(AKTION_NUR_VOLLE_MITGLIEDER);
    expect(await karten()).toHaveLength(0);
  });

  it('Website-FAQ: Karte → ohne Sitzung nichts → Klick legt an; Ändern hält den Stand, Konflikt → 409; Entfernen endgültig nur per Klick', async () => {
    const inhalt = async () => (await db.loadJson<{ faq?: Record<string, unknown>[] }>('website-inhalt'))?.faq ?? [];
    expect(await vorbereiten('website_faq_anlegen', { frage: 'Wie läuft ein Erstgespräch ab?', antwort: 'In dreißig Minuten klären wir das Ziel.', sichtbar: true })).toMatch(/NICHT AUSGEFÜHRT.*SICHTBAR auf der Website/);
    const k = await karteZu('website_faq_anlegen');
    expect(await inhalt()).toHaveLength(0);
    // Öffentlich = außen: über Dienstweg/Kanal wird nichts ausgeführt, eine andere Person gibt nicht frei.
    expect(await ja(k, false)).toMatchObject({ ok: false, status: 403 });
    expect(await ja(k, true, 'person-b')).toMatchObject({ ok: false, status: 403 });
    expect(await inhalt()).toHaveLength(0);
    const r = await ja(k);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    const [e] = await inhalt();
    expect(e).toMatchObject({ frage: 'Wie läuft ein Erstgespräch ab?', sichtbar: true });
    const id = String(e.id);
    expect(id).toMatch(/^wq-/);
    expect(await ja(k)).toMatchObject({ ok: false });
    expect(await inhalt()).toHaveLength(1);

    // kanaele_stand liefert die Kennung — damit ändern.
    expect(await stand('website')).toContain(`faq=${id} · sichtbar · rang 0`);
    expect(await vorbereiten('website_faq_aendern', { id, frage: 'Wie läuft ein Erstgespräch ab?', antwort: 'Neu gefasst.', sichtbar: false, rang: 0 })).toMatch(/NICHT AUSGEFÜHRT/);
    const a1 = await karteZu('website_faq_aendern');
    expect(typeof a1.eingabe.stand).toBe('string');
    // Inzwischen ändert jemand den Eintrag — der Stand der Karte passt nicht mehr.
    await db.updateJson<{ faq: Record<string, unknown>[] }>('website-inhalt', c => ({ ...c!, faq: c!.faq.map(x => ({ ...x, gruppe: 'Von Hand' })) }));
    expect(await ja(a1)).toMatchObject({ ok: false, status: 409 });
    expect((await inhalt())[0]).toMatchObject({ antwort: 'In dreißig Minuten klären wir das Ziel.', sichtbar: true });
    expect(await vorbereiten('website_faq_aendern', { id: 'wq-gibt-es-nicht', frage: 'F', antwort: 'A', sichtbar: false, rang: 0 })).toMatch(/Nicht gefunden/);

    expect(await vorbereiten('website_eintrag_entfernen', { liste: 'faq', id })).toMatch(/NICHT AUSGEFÜHRT.*ENDGÜLTIG/);
    const w = await karteZu('website_eintrag_entfernen');
    expect(await ja(w, false)).toMatchObject({ ok: false, status: 403 });
    expect(await inhalt()).toHaveLength(1);
    expect(await ja(w)).toMatchObject({ ok: true });
    expect(await inhalt()).toHaveLength(0);
  });

  it('Social: Kanal und Folge anlegen (intern, aber nie über den Dienstweg); Freigeben nur per Klick aus der Sitzung; Stand-Konflikt → 409', async () => {
    const haus = 'haus-a';
    const social = async () => (await db.loadJson<{ kanaele: Record<string, unknown>[]; folgen: Record<string, unknown>[] }>(`social--${haus}`)) ?? { kanaele: [], folgen: [] };
    expect(await vorbereiten('social_kanal_anlegen', { name: 'Beispielkanal', plattformen: 'linkedin' })).toMatch(/NICHT AUSGEFÜHRT/);
    const k = await karteZu('social_kanal_anlegen');
    expect(await ja(k, false)).toMatchObject({ ok: false, status: 403 });
    expect((await social()).kanaele).toHaveLength(0);
    const r = await ja(k);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    const kanal = (await social()).kanaele[0];
    expect(kanal).toMatchObject({ name: 'Beispielkanal', plattformen: ['linkedin'] });
    // Vorsichtige Leitplanken: ein von Manni angelegter Kanal veröffentlicht nichts von selbst.
    expect((kanal.leitplanken as { autonomie: number }).autonomie).toBeLessThan(2);
    const kid = String(kanal.id);

    expect(await vorbereiten('social_folge_anlegen', { kanalId: kid, titel: 'Erste Folge', hook: 'Drei Fehler beim Start', skript: 'Ein erfundenes Skript.', beschriftung: 'Ein erfundener Post-Text.' })).toMatch(/NICHT AUSGEFÜHRT.*nicht freigegeben/);
    expect(await ja(await karteZu('social_folge_anlegen'))).toMatchObject({ ok: true });
    const folge = (await social()).folgen[0];
    expect(folge).toMatchObject({ titel: 'Erste Folge', status: 'entwurf', kanalId: kid });
    expect(folge.freigegebenAm).toBeUndefined();
    const fid = String(folge.id);
    const lage = await stand('social', kid);
    expect(lage).toContain(`kanal=${kid}`);
    expect(lage).toMatch(new RegExp(`folge=${fid} .*entwurf.*Prüfung:`));

    // Freigeben = außen.
    expect(await vorbereiten('social_folge_freigeben', { id: fid, geplantAm: '2027-01-10', geplantUm: '09:30' })).toMatch(/NICHT AUSGEFÜHRT.*eigenen Sitzung/);
    const f1 = await karteZu('social_folge_freigeben');
    expect(await ja(f1, false)).toMatchObject({ ok: false, status: 403 });
    expect((await social()).folgen[0].status).toBe('entwurf');
    // Inhalt inzwischen geändert → die Person hätte etwas anderes freigegeben, als die Karte zeigt: 409.
    await db.updateJson<{ folgen: Record<string, unknown>[] }>(`social--${haus}`, c => ({ ...c!, folgen: c!.folgen.map(x => ({ ...x, beschriftung: 'Von Hand geändert.' })) }));
    expect(await ja(f1)).toMatchObject({ ok: false, status: 409 });
    expect((await social()).folgen[0].status).toBe('entwurf');
    await vorbereiten('social_folge_freigeben', { id: fid });
    const f2 = (await karten()).filter(v => v.status === 'offen' && v.eingabe.aktion === 'social_folge_freigeben' && v.id !== f1.id).at(-1)!;
    expect(await ja(f2)).toMatchObject({ ok: true });
    expect((await social()).folgen[0]).toMatchObject({ status: 'freigegeben', freigegebenVon: 'person-a' });

    // Not-Aus ziehen ist intern (aber nur per Sitzung), lösen ist außen.
    await vorbereiten('social_notaus', { id: kid });
    expect(await ja(await karteZu('social_notaus'))).toMatchObject({ ok: true });
    expect((await social()).kanaele[0].leitplanken).toMatchObject({ postenAus: true, antwortenAus: true });
    await vorbereiten('social_notaus_loesen', { id: kid, posten: true });
    const l = await karteZu('social_notaus_loesen');
    expect(await ja(l, false)).toMatchObject({ ok: false, status: 403 });
    expect((await social()).kanaele[0].leitplanken).toMatchObject({ postenAus: true });
    expect(await ja(l)).toMatchObject({ ok: true });
    expect((await social()).kanaele[0].leitplanken).toMatchObject({ postenAus: false, antwortenAus: true });
  });

  it('kanaele_stand: nur Business, nur Haushalt, nur Kennungen — nie Adresse, Nummer oder Name', async () => {
    for (const t of KANAL_TEILE) expect(await stand(t, t === 'whatsapp' ? 'c-erika-01' : undefined, 'person-a', 'privat'), t).toContain(KANAL_NUR_BUSINESS);
    expect(await stand('website', undefined, 'gast')).toMatch(/Haushalt/);
    expect(await stand('website', undefined, null)).toMatch(/Keine Person/);
    expect(await stand('irgendwas')).toMatch(/nur fehlt/);
    const b = await stand('brevo');
    expect(b).toContain('vorlage=11');
    expect(b).toMatch(/Platzhalter: .*vorname/);
    expect(await stand('whatsapp')).toMatch(/kennung fehlt/);
    expect(await stand('whatsapp', 'erika')).toContain(KANAL_NUR_KONTAKT);
    const w = await stand('whatsapp', 'c-erika-01');
    expect(w).toMatch(/Bestehendes Gespräch: ja · 24-Stunden-Fenster: offen/);
    expect(await stand('whatsapp', 'c-ohne-01')).toMatch(/kein bestehendes WhatsApp-Gespräch/);
    for (const antwort of [b, w, await stand('eingaenge'), await stand('social')]) {
      expect(antwort).not.toContain(KUNDE);
      expect(antwort).not.toMatch(/example\.invalid|Erika|Profil Beispiel|erfundene Nachricht/);
    }
  });

  it('WhatsApp: Empfänger nur als Kontakt-Kennung; Art. 18, Werbesperre, kein Gespräch, Fenster zu → keine Karte', async () => {
    for (const f of ['nummer', 'telefon', 'an', 'gespraech', 'empfaenger', 'trotzdem']) expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-erika-01', text: 'Hallo', [f]: `+${KUNDE}` }), f).toContain(KANAL_NUR_KONTAKT);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: `+${KUNDE}`, text: 'Hallo' })).toContain(KANAL_NUR_KONTAKT);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-erika-01', text: 'Hallo' }, 'person-a', { sicht: 'privat' })).toContain(KANAL_NUR_BUSINESS);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-erika-01', text: 'Hallo' }, 'gast')).toMatch(/Haushalt/);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-erika-01', text: 'Hallo' }, null)).toMatch(/Keine Person/);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-art18-01', text: 'Hallo' })).toMatch(/Art\. 18/);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-sperre-01', text: 'Hallo' })).toMatch(/Werbesperre/);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-ohne-01', text: 'Hallo' })).toMatch(/kein bestehendes WhatsApp-Gespräch/);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-erika-01', text: 'x'.repeat(4097) })).toMatch(/zu lang/);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-erika-01', vorlage: 'gibt_es_nicht', sprache: 'de' })).toMatch(/nicht unter den zuletzt geladenen/);
    await waSpiegel(30);
    expect(await nachricht({ kanal: 'whatsapp', kontakt: 'c-erika-01', text: 'Hallo' })).toMatch(/24-Stunden-Fenster.*zu/);
    await waSpiegel();
    expect(await nachrichtKarten()).toHaveLength(0);
    expect(gesendet).toHaveLength(0);
  });

  it('WhatsApp: Karte (außen) → nur der Klick der Person aus der eigenen Sitzung sendet, einmal, ins Gespräch der Akte; anderes Gespräch → 409', async () => {
    const antwort = await nachricht({ kanal: 'whatsapp', kontakt: 'c-erika-01', text: 'Danke für Ihre Nachricht — ich melde mich morgen.' }, 'person-a', { zoe: { fremdGelesen: true } });
    expect(antwort).toMatch(/VORBEREITET, NICHT GESENDET/);
    // An das Modell gehen nur Kennungen — keine Nummer, kein Name.
    expect(antwort).not.toContain(KUNDE);
    expect(antwort).not.toMatch(/Erika|Probe/);
    const [k] = await nachrichtKarten();
    expect(k).toMatchObject({ rechte: 'aussen', fremdGelesen: true, person: 'person-a', bezug: { art: 'mail', id: 'neu:c-erika-01' } });
    expect(k.titel).toMatch(/^Prüfen · WhatsApp senden$/);
    expect(String(k.nachher)).toMatch(/WhatsApp an: Erika Probe \(Nummer endet auf 678\)/);
    expect(String(k.eingabe._gespraech)).toMatch(new RegExp(`^wa~pf-[0-9a-f-]{36}~${KUNDE}$`));
    expect(gesendet).toHaveLength(0);
    const art = await mailArt();
    expect(await art.freigeben(k, 'person-a', {})).toMatchObject({ ok: false, status: 403 });
    expect(await art.freigeben(k, 'person-a', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(await art.freigeben(k, 'person-b', { sitzung: true })).toMatchObject({ ok: false, status: 403 });
    expect(gesendet).toHaveLength(0);
    // Die Stapel-Route selbst: Dienstweg nie, ein Ja per Wort nie (Freigabe-Schutz über `rechte: 'aussen'`).
    const s = await import('@/lib/manni/stapel');
    const { POST } = await import('@/app/api/manni/stapel/route');
    const stapelPost = async (headers: Record<string, string>, body: Record<string, unknown>) => { const res = await POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers, body: JSON.stringify(body) })); return { status: res.status, json: await res.json() as Record<string, unknown> }; };
    const st = s.vorschlagStand((await s.hole(k.id))!);
    expect(await stapelPost({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': 'person-a' }, { id: k.id, entscheidung: 'freigeben', stand: st })).toMatchObject({ status: 403 });
    expect(await stapelPost({ 'content-type': 'application/json', 'x-make-user': 'person-a' }, { id: k.id, entscheidung: 'freigeben', stand: st, per: 'wort' })).toMatchObject({ status: 409, json: { code: 'nur-klick' } });
    expect(gesendet).toHaveLength(0);

    // Die Akte bekommt inzwischen eine andere Nummer → das Gespräch der Karte gehört nicht mehr zu ihr: nichts gesendet.
    await kartei(c => (c.id === 'c-erika-01' ? { ...c, telefon: '+4915100000009' } : c));
    expect(await art.freigeben(k, 'person-a', { sitzung: true })).toMatchObject({ ok: false });
    expect(gesendet).toHaveLength(0);
    await kartei(c => c);

    (await import('@/lib/whatsapp/senden'))._bremseZuruecksetzen();
    const r = await art.freigeben(k, 'person-a', { sitzung: true, eingabe: { nachricht: 'Danke — ich melde mich morgen früh.', _gespraech: 'wa~pf-00000000-0000-0000-0000-000000000000~4915199999999', _kontakt: 'c-ohne-01' } });
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect(gesendet).toHaveLength(1);
    // „Ändern & freigeben“ ändert nur den Text — Empfänger und Gespräch bleiben die der Karte.
    expect(gesendet[0]).toMatchObject({ ziel: 'meta', body: { to: KUNDE, type: 'text', text: { body: 'Danke — ich melde mich morgen früh.' } } });
    expect((await s.hole(k.id))!.status).toBe('freigegeben');
    // Zweites Ja: nichts doppelt.
    expect(await art.freigeben(k, 'person-a', { sitzung: true })).toMatchObject({ ok: false, status: 409 });
    expect(gesendet).toHaveLength(1);
  });

  it('Brevo-Vorlage: Karte mit Adresse aus der Akte; Werbesperre, Art. 18, „Anwalt“-Vorlage, eigener Text → keine Karte; Klick sendet einmal, Adresse geändert → 409', async () => {
    gesendet = [];
    const vorher = (await nachrichtKarten()).length;
    expect(await nachricht({ kanal: 'brevo', kontakt: 'c-sperre-01', vorlage: '11' })).toMatch(/Werbesperre/);
    expect(await nachricht({ kanal: 'brevo', kontakt: 'c-art18-01', vorlage: '11' })).toMatch(/Art\. 18|eingeschränkt/);
    expect(await nachricht({ kanal: 'brevo', kontakt: 'c-erika-01', vorlage: '13' })).toMatch(/Anwalt.*selbst in der Oberfläche/);
    expect(await nachricht({ kanal: 'brevo', kontakt: 'c-erika-01', vorlage: '11', text: 'Eigener Text' })).toMatch(/kein eigener text/);
    expect(await nachricht({ kanal: 'brevo', kontakt: 'c-erika-01', vorlage: '99' })).toMatch(/Vorlage nicht gefunden/);
    expect(await nachricht({ kanal: 'brevo', kontakt: 'c-erika-01', vorlage: '11', email: 'jemand@example.invalid' })).toContain(KANAL_NUR_KONTAKT);
    // Konto „nur Business“ ist kein volles Mitglied — keine Karte.
    expect(await nachricht({ kanal: 'brevo', kontakt: 'c-erika-01', vorlage: '11' }, 'team-c')).toMatch(/volle Mitglieder/);
    expect(await nachrichtKarten()).toHaveLength(vorher);

    const antwort = await nachricht({ kanal: 'brevo', kontakt: 'c-erika-01', vorlage: '11', werte: { meeting_name: 'Erstgespräch' } });
    expect(antwort).toMatch(/VORBEREITET, NICHT GESENDET/);
    expect(antwort).not.toMatch(/example\.invalid|Erika/);
    const k = (await nachrichtKarten()).find(v => v.eingabe._kanal === 'brevo')!;
    expect(k).toMatchObject({ rechte: 'aussen', eingabe: { _kontakt: 'c-erika-01', _adresse: 'c-erika-01@example.invalid', _vorlage: 11 } });
    expect(String(k.nachher)).toMatch(/An: Erika Probe <c-erika-01@example\.invalid> · Vorlage „TEST-01 Erste Probe“ · Betreff: Betreff elf · Platzhalter: .*meeting_name = Erstgespräch/);
    const art = await mailArt();
    expect(await art.freigeben(k, 'person-a', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(gesendet).toHaveLength(0);
    // Adresse der Akte geändert → die Karte zeigt nicht mehr, wohin es ginge.
    await kartei(c => (c.id === 'c-erika-01' ? { ...c, email: 'neu@example.invalid' } : c));
    expect(await art.freigeben(k, 'person-a', { sitzung: true })).toMatchObject({ ok: false, status: 409 });
    expect(gesendet).toHaveLength(0);
    await kartei(c => c);
    const r = await art.freigeben(k, 'person-a', { sitzung: true });
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect(gesendet).toHaveLength(1);
    expect(gesendet[0]).toMatchObject({ ziel: 'brevo', body: { templateId: 11, to: [{ email: 'c-erika-01@example.invalid' }] } });
    expect(await art.freigeben(k, 'person-a', { sitzung: true })).toMatchObject({ ok: false, status: 409 });
    expect(gesendet).toHaveLength(1);
    // Die Aktivität am Kontakt schreibt die Route (nur Betreff, nie Text).
    const akte = (await db.loadJson<{ kontakte: { id: string; aktivitaeten: { art: string }[] }[] }>('kontakte'))!.kontakte.find(c => c.id === 'c-erika-01')!;
    expect(akte.aktivitaeten.some(a => a.art === 'mail')).toBe(true);
  });

  it('Werkzeug-Wahl und Vertrag: nur im Modus Business angeboten, Rechteklassen lesen bzw. vorschlag; kein echtes Netz', async () => {
    const { MODUS_INHALT } = await import('@/lib/manni/modus');
    const { EINORDNUNG } = await import('@/lib/werkzeuge/einordnung');
    expect(MODUS_INHALT.business.werkzeugBereiche.has('kanaele')).toBe(true);
    expect(MODUS_INHALT.privat.werkzeugBereiche.has('kanaele')).toBe(false);
    expect(EINORDNUNG.kanaele_stand.rechte).toBe('lesen');
    expect(EINORDNUNG.kanal_nachricht_vorbereiten.rechte).toBe('vorschlag');
    const { MANNI_BEREICHE } = await import('@/lib/manni/werkzeug-wahl');
    const b = MANNI_BEREICHE.find(x => x.id === 'kanaele')!;
    expect(b.werkzeuge).toEqual(expect.arrayContaining(['kanaele_stand', 'kanal_nachricht_vorbereiten']));
    for (const satz of ['Schreib der Kundin eine WhatsApp', 'Leg einen FAQ-Eintrag für die Website an', 'Gib die Folge für Instagram frei', 'Was ist mit den Rückmeldungen ohne Kontakt?']) expect(b.muster.test(satz.toLowerCase()), satz).toBe(true);
    expect(netz).toBe(0);
  });
});
