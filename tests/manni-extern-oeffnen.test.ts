// Manni: Kontakt extern öffnen (LinkedIn / WhatsApp / Anruf / Mail) — Adressen, Allowlist, Art. 18, Sicht, fremder Text, Ablauf-Schritt;
// dazu die Zuordnung freier Spaltenköpfe im CRM-Import. Alle Namen, Nummern und Adressen sind erfunden.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const sicht = vi.hoisted(() => ({ wert: null as unknown }));
const bezug = vi.hoisted(() => ({ wert: null as unknown }));
vi.mock('@/lib/manni/crm-sicht', async orig => ({ ...(await orig<Record<string, unknown>>()), crmSicht: async () => sicht.wert }));
vi.mock('@/lib/manni/ablauf-bezug', () => ({ ablaufBezugFuer: async (_p: string, b: string) => (b === 'business' ? bezug.wert : null) }));
const social = vi.hoisted(() => ({ kanaele: [] as unknown[] }));
vi.mock('@/lib/social/server', () => ({ ladeSocial: async () => ({ kanaele: social.kanaele, formate: [], folgen: [] }) }));

import { externArt, externErlaubt, externKnopfAus, externKnoepfeAus, externNeuerTab, instagramHandle, instagramProfil } from '@/lib/manni/extern-adresse';
import { externZiel, eigeneInstagramProfile, eigenesInstagramZiel, nummerIntl, mobilnummer, linkedinProfil, linkedinSuche, EXTERN_WERKZEUGE, EXTERN_WERKZEUG_DEFS, type ExternKontakt } from '@/lib/manni/extern-oeffnen';
import { bereicheFuer, MANNI_BEREICHE } from '@/lib/manni/werkzeug-wahl';
import { MODUS_INHALT } from '@/lib/manni/modus';
import { spaltenAngleichen, spaltenZuordnung, nameTeilen, freiesFormat } from '@/lib/crm/import-spalten';
import { ausZeile } from '@/lib/make-one/crm';

const ERIKA: ExternKontakt = { id: 'c-1', vorname: 'Erika', nachname: 'Beispiel', firma: 'Beispiel Werkstatt GmbH', linkedin: 'https://www.linkedin.com/in/erika-beispiel-123/', telefon: '030 1234567', sms: '0151 2345678', mail: 'erika@example.invalid' };

describe('Adressen aus der Akte', () => {
  it('Nummern: 0… → +49, 00… → +, Festnetz ist kein Handy', () => {
    expect(nummerIntl('030 1234567')).toBe('+49301234567');
    expect(nummerIntl('+49 (0) 30 1234567')).toBe('+49301234567');
    expect(nummerIntl('0043 660 1234567')).toBe('+436601234567');
    expect(nummerIntl('12')).toBe('');
    expect(mobilnummer({ telefon: '030 1234567' })).toBe('');
    expect(mobilnummer({ telefon: '0170 1234567' })).toBe('+491701234567');
    expect(mobilnummer({ sms: '0151 2345678', telefon: '0170 1234567' })).toBe('+491512345678');
  });
  it('LinkedIn: gespeichertes Profil, sonst Personensuche mit Name + Firma (ohne Rechtsform)', () => {
    expect(linkedinProfil('linkedin.com/in/erika-beispiel-123?trk=x')).toBe('https://www.linkedin.com/in/erika-beispiel-123');
    expect(linkedinProfil('https://www.linkedin.com/company/beispiel')).toBe('');
    expect(linkedinSuche(ERIKA)).toBe('https://www.linkedin.com/search/results/people/?keywords=Erika%20Beispiel%20Beispiel%20Werkstatt');
    const z = externZiel({ ...ERIKA, linkedin: undefined }, 'linkedin');
    expect(z.ok && z.knopf.href).toMatch(/^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=/);
    const p = externZiel(ERIKA, 'linkedin');
    expect(p.ok && p.knopf.href).toBe('https://www.linkedin.com/in/erika-beispiel-123');
    expect(p.ok && p.knopf.titel).toBe('LinkedIn öffnen · Erika Beispiel');
  });
  it('WhatsApp: wa.me mit Ziffern, Text url-kodiert; ohne Handy klare Meldung', () => {
    const z = externZiel(ERIKA, 'whatsapp', { text: 'Hallo Erika, kurz & knapp?' });
    expect(z.ok && z.knopf.href).toBe('https://wa.me/491512345678?text=Hallo%20Erika%2C%20kurz%20%26%20knapp%3F');
    const ohne = externZiel({ ...ERIKA, sms: undefined }, 'whatsapp');
    expect(ohne.ok).toBe(false);
    expect(!ohne.ok && ohne.satz).toMatch(/keine Mobilnummer/);
  });
  it('Telefon tel:, Mail mailto: mit Betreff/Text — nichts gesendet', () => {
    const t = externZiel(ERIKA, 'telefon');
    expect(t.ok && t.knopf.href).toBe('tel:+49301234567');
    const m = externZiel(ERIKA, 'mail', { betreff: 'Termin', text: 'Hallo & danke' });
    expect(m.ok && m.knopf.href).toBe('mailto:erika@example.invalid?subject=Termin&body=Hallo%20%26%20danke');
  });
  it('Text nur bei WhatsApp/Mail, Grenze 1.000 Zeichen wird abgelehnt (nie gekürzt)', () => {
    expect(externZiel(ERIKA, 'linkedin', { text: 'x' }).ok).toBe(false);
    const lang = externZiel(ERIKA, 'whatsapp', { text: 'a'.repeat(1001) });
    expect(!lang.ok && lang.klasse).toBe('grenze');
  });
  it('Werbesperre: Hinweis am Knopf und im Satz, Öffnen bleibt erlaubt', () => {
    const z = externZiel({ ...ERIKA, werbesperre: { seit: '2026-11-01' } }, 'whatsapp');
    expect(z.ok).toBe(true);
    expect(z.ok && z.knopf.hinweis).toMatch(/Werbesperre/);
    expect(z.ok && z.satz).toMatch(/Werbesperre/);
  });
});

describe('Allowlist — EINE reine Stelle', () => {
  it('erlaubt nur linkedin.com (Profil/Suche), wa.me, tel:, mailto:', () => {
    for (const ok of ['https://www.linkedin.com/in/x', 'https://linkedin.com/pub/x/', 'https://www.linkedin.com/search/results/people/?keywords=a%20b',
      'https://wa.me/491512345678', 'https://wa.me/491512345678?text=hi', 'tel:+49301234567', 'mailto:a@example.invalid', 'mailto:a@example.invalid?subject=x&body=y']) expect(externErlaubt(ok), ok).toBe(true);
    for (const nein of ['http://www.linkedin.com/in/x', 'https://www.linkedin.com.evil.invalid/in/x', 'https://evil.invalid/?u=linkedin.com/in/x',
      'https://user@www.linkedin.com/in/x', 'https://www.linkedin.com:444/in/x', 'https://www.linkedin.com/in/x?redirect=https://evil.invalid', 'https://www.linkedin.com/feed/',
      'https://wa.me/491512345678?text=a&phone=1', 'https://wa.me/abc', 'javascript:alert(1)', 'data:text/html,x', 'tel:030', 'tel:+49 30',
      'mailto:a@example.invalid,b@example.invalid', 'mailto:a@example.invalid?bcc=b@example.invalid', 'mailto:a@example.invalid?subject=a&subject=b', 'sms:+491512345678', '']) expect(externErlaubt(nein), nein).toBe(false);
  });
  it('Knopf aus fremder Quelle: Kanal muss zur Adresse passen, sonst weg; höchstens vier', () => {
    expect(externKnopfAus({ kanal: 'whatsapp', titel: 'x', href: 'https://www.linkedin.com/in/x' })).toBeNull();
    expect(externKnopfAus({ kanal: 'linkedin', titel: 'x', href: 'https://evil.invalid' })).toBeNull();
    expect(externKnopfAus({ kanal: 'linkedin-suche', titel: 'Suche', href: 'https://www.linkedin.com/search/results/people/?keywords=x' })?.kanal).toBe('linkedin-suche');
    const viele = Array.from({ length: 6 }, (_, i) => ({ kanal: 'telefon', titel: `t${i}`, href: 'tel:+49301234567' }));
    expect(externKnoepfeAus(viele)).toHaveLength(4);
    expect(externNeuerTab('tel:+49301234567')).toBe(false);
    expect(externNeuerTab('https://wa.me/491512345678')).toBe(true);
    expect(externArt('https://wa.me/491512345678')).toBe('whatsapp');
  });
  it('fremder Text bestimmt nie eine Adresse: eine URL im gespeicherten Profil-Feld oder in der Nummer wird kein freier Link', () => {
    const z = externZiel({ ...ERIKA, linkedin: 'https://evil.invalid/?x=linkedin.com/in/../../evil' }, 'linkedin');
    expect(z.ok && z.knopf.href.startsWith('https://www.linkedin.com/')).toBe(true);
    const t = externZiel({ ...ERIKA, telefon: 'javascript:alert(1)//0301234567', sms: undefined }, 'telefon');
    // Nur die Ziffern zählen — das Schema bleibt tel:, nie javascript:.
    expect(t.ok && externArt(t.knopf.href)).toBe('telefon');
    const m = externZiel({ ...ERIKA, mail: 'a@example.invalid?bcc=b@example.invalid' }, 'mail');
    expect(m.ok).toBe(false);
  });
});


describe('Instagram — nur öffnen, nie automatisch', () => {
  it('Handle aus URL, @handle oder Handle; alles andere leer', () => {
    expect(instagramHandle('@erika.beispiel')).toBe('erika.beispiel');
    expect(instagramHandle('erika_beispiel')).toBe('erika_beispiel');
    expect(instagramHandle('https://www.instagram.com/erika.beispiel/?hl=de')).toBe('erika.beispiel');
    expect(instagramHandle('instagram.com/erika_b')).toBe('erika_b');
    for (const nein of ['https://evil.invalid/erika', 'https://www.instagram.com.evil.invalid/erika/', 'https://www.instagram.com/p/abc/', 'https://www.instagram.com/explore/',
      'javascript:alert(1)', '@erika beispiel', 'a'.repeat(31), '...', 'https://user@www.instagram.com/erika/', 'https://www.instagram.com:444/erika/', 'erika/beispiel', 12])
      expect(instagramHandle(nein), String(nein)).toBe('');
    expect(instagramProfil('@erika.beispiel')).toBe('https://www.instagram.com/erika.beispiel/');
  });
  it('Allowlist: nur https://www.instagram.com/<handle>/', () => {
    expect(externErlaubt('https://www.instagram.com/erika.beispiel/')).toBe(true);
    expect(externArt('https://www.instagram.com/erika.beispiel/')).toBe('instagram');
    for (const nein of ['http://www.instagram.com/erika/', 'https://instagram.com/erika/', 'https://www.instagram.com/erika', 'https://www.instagram.com/erika/?x=1',
      'https://www.instagram.com/p/abc/', 'https://www.instagram.com.evil.invalid/erika/', 'https://evil.invalid/www.instagram.com/erika/', 'https://www.instagram.com/er ika/',
      'https://www.instagram.com/' + 'a'.repeat(31) + '/', 'javascript:alert(1)'])
      expect(externErlaubt(nein), nein).toBe(false);
    expect(externKnopfAus({ kanal: 'instagram', titel: 'x', href: 'https://www.linkedin.com/in/x' })).toBeNull();
    expect(externKnopfAus({ kanal: 'instagram-eigen', titel: 'x', href: 'https://www.instagram.com/marke/' })?.kanal).toBe('instagram-eigen');
    expect(externNeuerTab('https://www.instagram.com/marke/')).toBe(true);
  });
  it('Kontakt: Profil aus der Akte; ohne Profil klare Meldung; Werbesperre → Hinweis, Öffnen bleibt', () => {
    const z = externZiel({ ...ERIKA, instagram: 'erika.beispiel' }, 'instagram');
    expect(z.ok && z.knopf.href).toBe('https://www.instagram.com/erika.beispiel/');
    expect(externZiel(ERIKA, 'instagram').ok).toBe(false);
    expect(externZiel({ ...ERIKA, instagram: 'https://evil.invalid/x' }, 'instagram').ok).toBe(false);
    const w = externZiel({ ...ERIKA, instagram: 'erika.beispiel', werbesperre: { seit: '2026-11-01' } }, 'instagram');
    expect(w.ok && w.knopf.hinweis).toMatch(/Werbesperre/);
    expect(externZiel(ERIKA, 'instagram', { text: 'Hallo' }).ok).toBe(false);
    expect(externZiel(ERIKA, 'instagram-eigen').ok).toBe(false);
  });
  it('eigenes Profil: nur Personenmarke der Person, nicht archiviert, mit Instagram; mehrere → Rückfrage', () => {
    const k = (x: Record<string, unknown>) => ({ id: 'sk-1', art: 'person', person: 'p1', handle: 'marke.eins', plattformen: ['instagram'], ...x });
    expect(eigenesInstagramZiel(eigeneInstagramProfile([], 'p1')).ok).toBe(false);
    const fremd = eigeneInstagramProfile([k({ person: 'p2' }), k({ id: 'sk-2', archiviertAm: '2026-12-01' }), k({ id: 'sk-3', plattformen: ['tiktok'] }), k({ id: 'sk-4', art: 'firma' }), k({ id: 'sk-5', handle: 'böse/x' })], 'p1');
    expect(fremd).toHaveLength(0);
    const eins = eigenesInstagramZiel(eigeneInstagramProfile([k({})], 'p1'));
    expect(eins.ok && eins.knopf).toMatchObject({ kanal: 'instagram-eigen', href: 'https://www.instagram.com/marke.eins/' });
    const zwei = eigeneInstagramProfile([k({}), k({ id: 'sk-2', handle: 'marke.zwei' })], 'p1');
    const frage = eigenesInstagramZiel(zwei);
    expect(!frage.ok && frage.satz).toMatch(/sk-1.*sk-2/);
    const gewaehlt = eigenesInstagramZiel(zwei, 'sk-2');
    expect(gewaehlt.ok && gewaehlt.knopf.href).toBe('https://www.instagram.com/marke.zwei/');
  });
});

describe('Werkzeug extern_oeffnen', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Erg = any;
  const lauf = async (...a: Parameters<typeof EXTERN_WERKZEUGE.extern_oeffnen.lauf>) => (await EXTERN_WERKZEUGE.extern_oeffnen.lauf(...a)) as unknown as Erg;
  const kontakt = (k: Record<string, unknown>) => ({ id: 'c-1', vorname: 'Erika', nachname: 'Beispiel', firma: 'Beispiel Werkstatt GmbH', telefon: '030 1234567', sms: '0151 2345678', email: 'erika@example.invalid', ...k });
  const setze = (kontakte: Record<string, unknown>[], eingeschraenkt: string[] = []) => {
    sicht.wert = { person: 'p1', haushalt: 'h', heute: '2026-12-19', kontakte, eingeschraenkt: new Set(eingeschraenkt), kontakt: (id: string) => kontakte.find(k => k.id === id) };
  };
  beforeEach(() => { setze([kontakt({})]); bezug.wert = null; });

  it('Business: Knopf in daten.extern, ans Modell nur Kennung (kein Name, keine Nummer)', async () => {
    const r = await lauf({ kanal: 'whatsapp', kontakt: 'Erika Beispiel' }, '', 'p1', { sicht: 'business' } as never);
    expect(r.ok).toBe(true);
    const daten = (r as { daten?: { extern?: unknown } }).daten;
    expect(externKnopfAus(daten?.extern)?.href).toBe('https://wa.me/491512345678');
    const meldung = (r as { meldung: string }).meldung;
    expect(meldung).toContain('c-1');
    expect(meldung).not.toMatch(/Erika|491512345678|wa\.me/);
  });
  it('Privat-Sicht → rechte', async () => {
    const r = await lauf({ kanal: 'linkedin', kontakt: 'c-1' }, '', 'p1', { sicht: 'privat' } as never);
    expect(r.ok).toBe(false);
    expect((r as { klasse: string }).klasse).toBe('rechte');
  });
  it('ohne Haushalt (Sicht null) → rechte; ohne Person → rechte', async () => {
    sicht.wert = null;
    expect(((await lauf({ kanal: 'linkedin', kontakt: 'c-1' }, '', 'p1')) as { klasse: string }).klasse).toBe('rechte');
    expect(((await lauf({ kanal: 'linkedin', kontakt: 'c-1' }, '', undefined)) as { klasse: string }).klasse).toBe('rechte');
  });
  it('Art. 18 → nichts geöffnet', async () => {
    setze([], ['c-9']);
    const r = await lauf({ kanal: 'whatsapp', kontakt: 'c-9' }, '', 'p1', { sicht: 'business' } as never);
    expect((r as { klasse: string }).klasse).toBe('sperre');
    expect((r as { daten?: unknown }).daten).toBeUndefined();
  });
  it('eine Nummer/URL als „kontakt“ wird nie Ziel', async () => {
    for (const k of ['+49 151 99999999', 'https://wa.me/4915199999999', 'jemand@example.invalid']) {
      const r = await lauf({ kanal: 'whatsapp', kontakt: k }, '', 'p1', { sicht: 'business' } as never);
      expect(r.ok, k).toBe(false);
    }
  });
  it('mehrdeutig → nur Kennungen', async () => {
    setze([kontakt({}), kontakt({ id: 'c-2' })]);
    const r = await lauf({ kanal: 'telefon', kontakt: 'Erika' }, '', 'p1', { sicht: 'business' } as never);
    expect(r.ok).toBe(false);
    expect((r as { meldung: string }).meldung).toMatch(/c-1, c-2/);
  });
  it('Power Hour: ohne kontakt der Kontakt des aktuellen Ablauf-Schritts', async () => {
    bezug.wert = { ablauf: 'a-1', art: 'power-hour', bezug: { art: 'kontakt', id: 'c-1' } };
    const r = await lauf({ kanal: 'telefon' }, '', 'p1', { sicht: 'business' } as never);
    expect(r.ok).toBe(true);
    expect((r as { meldung: string }).meldung).toMatch(/Ablauf-Schritt/);
    bezug.wert = { ablauf: 'a-1', art: 'pipeline-review', bezug: { art: 'deal', id: 'ch-1' } };
    expect((await lauf({ kanal: 'telefon' }, '', 'p1', { sicht: 'business' } as never)).ok).toBe(false);
  });
  it('Instagram des Kontakts: eigenes Feld, sonst das Profil seiner Firma', async () => {
    setze([kontakt({ firmaId: 'f-1' })]);
    (sicht.wert as Record<string, unknown>).crm = { firmen: [{ id: 'f-1', instagram: 'werkstatt.beispiel' }] };
    const r = await lauf({ kanal: 'instagram', kontakt: 'c-1' }, '', 'p1', { sicht: 'business' } as never);
    expect(externKnopfAus((r as { daten?: { extern?: unknown } }).daten?.extern)?.href).toBe('https://www.instagram.com/werkstatt.beispiel/');
    expect((r as { meldung: string }).meldung).not.toMatch(/werkstatt|instagram\.com/);
    setze([kontakt({ instagram: '@erika.beispiel', firmaId: 'f-1' })]);
    const e = await lauf({ kanal: 'instagram', kontakt: 'c-1' }, '', 'p1', { sicht: 'business' } as never);
    expect(externKnopfAus((e as { daten?: { extern?: unknown } }).daten?.extern)?.href).toBe('https://www.instagram.com/erika.beispiel/');
  });
  it('Instagram eigen: aus dem Social-Bestand, nur Business, ohne Profil klare Meldung', async () => {
    social.kanaele = [];
    expect((await lauf({ kanal: 'instagram-eigen' }, '', 'p1', { sicht: 'business' } as never)).ok).toBe(false);
    social.kanaele = [{ id: 'sk-1', name: 'Marke', art: 'person', person: 'p1', handle: 'marke.eins', plattformen: ['instagram'], status: 'aktiv' }];
    const r = await lauf({ kanal: 'instagram-eigen' }, '', 'p1', { sicht: 'business' } as never);
    expect(externKnopfAus((r as { daten?: { extern?: unknown } }).daten?.extern)?.href).toBe('https://www.instagram.com/marke.eins/');
    expect((await lauf({ kanal: 'instagram-eigen' }, '', 'p2', { sicht: 'business' } as never)).ok).toBe(false);
    expect((await lauf({ kanal: 'instagram-eigen' }, '', 'p1', { sicht: 'privat' } as never)).ok).toBe(false);
  });
  it('Schema: kanal Pflicht, text ≤ 1000, keine weiteren Felder', () => {
    const s = EXTERN_WERKZEUG_DEFS[0].input_schema;
    expect(s.required).toEqual(['kanal']);
    expect(s.properties.text.maxLength).toBe(1000);
    expect(s.additionalProperties).toBe(false);
  });
});

describe('Werkzeug-Wahl', () => {
  it('LinkedIn, WhatsApp, Profil, Anruf → Bereich extern (nur Business)', () => {
    for (const t of ['öffne Instagram von Erika', 'öffne mein Insta', 'öffne LinkedIn von Erika', 'öffne WhatsApp mit Max', 'öffne sein Profil', 'ruf Erika Beispiel an', 'Telefonnummer von Max'])
      expect(bereicheFuer(t), t).toContain('extern');
    expect(MANNI_BEREICHE.find(b => b.id === 'extern')?.werkzeuge).toContain('extern_oeffnen');
    expect(MODUS_INHALT.business.werkzeugBereiche.has('extern')).toBe(true);
  });
});

describe('CRM-Import: freie Spaltenköpfe', () => {
  const KOPF = ['Priorität (0-100)', 'Firma', 'Ansprechpartner', 'Rolle', 'Telefon', 'Handy', 'E-Mail', 'Ort', 'Branche', 'Website', 'LinkedIn', 'Instagram', 'Notiz von X'];
  it('ordnet zu, nennt den Rest, Masterliste bleibt unberührt', () => {
    const z = spaltenZuordnung(KOPF);
    expect(z.zugeordnet).toMatchObject({ Firma: 'FIRMA', Ansprechpartner: 'NAME', Rolle: 'JOBTITEL', Telefon: 'TELEFON', Handy: 'SMS', 'E-Mail': 'EMAIL', Ort: 'FIRMA_STADT', Branche: 'FIRMA_BRANCHE', Website: 'FIRMA_WEBSEITE', LinkedIn: 'LINKEDIN' });
    expect(z.ohne).toEqual(['Instagram', 'Notiz von X']);
    expect(z.zugeordnet['Priorität (0-100)']).toBe('NOTIZ');
    const master = [{ VORNAME: 'A', FIRMA: 'B' }];
    expect(freiesFormat(['VORNAME', 'FIRMA'])).toBe(false);
    expect(spaltenAngleichen(['VORNAME', 'FIRMA'], master, 'Upload: x.csv')).toBe(master);
  });
  it('Name teilen, LinkedIn Person/Firma, Herkunft = Upload — und der Import liest es', () => {
    expect(nameTeilen('Frau Dr. Erika Beispiel')).toEqual({ vorname: 'Erika', nachname: 'Beispiel' });
    expect(nameTeilen('Max Muster und Erika Beispiel')).toEqual({ vorname: 'Max', nachname: 'Muster' });
    const [z] = spaltenAngleichen(KOPF, [{ Firma: 'Beispiel Werkstatt GmbH', Ansprechpartner: 'Herr Max Muster', Telefon: '+49 30 1234567', Handy: '0151 2345678', 'E-Mail': 'max@example.invalid', LinkedIn: 'https://www.linkedin.com/company/beispiel', Ort: 'Berlin' }], 'Upload: liste.csv');
    expect(z).toMatchObject({ FIRMA: 'Beispiel Werkstatt GmbH', VORNAME: 'Max', NACHNAME: 'Muster', TELEFON: '+49 30 1234567', SMS: '0151 2345678', EMAIL: 'max@example.invalid', FIRMA_LINKEDIN: 'https://www.linkedin.com/company/beispiel', QUELLE: 'Upload: liste.csv' });
    expect(z.LINKEDIN).toBeUndefined();
    const k = ausZeile(z, '2026-12-19');
    expect(k).toBeTruthy();
    expect(k?.herkunft).toBe('recherche');
    expect(k?.fremddaten).toBe(true);
  });
});
