// ─── „Was hängt“ vollständig — offene Fäden (19.12.) — erfundene Beispiele ───────────────────────────────────────────────────────────────
// Rein: neue Arten (Antwort ohne Reaktion, Zusage offen, Termin ohne Nachbereitung, Deal still, Freigabe wartet), Zählung je Art IMMER vollständig,
// gezeigt die ältesten fünf mit Link, an das Modell nur Arten/Zahlen/Kennungen/Links. Server: Business liest die Vertriebs-Quellen, Privat nie.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  antwortOffenSeit, DEAL_STILL_TAGE, FADEN_BEISPIELE, offeneFaeden, rundeAuswahl, rundePunkte, rundePunktePrivat, RUNDE_MAX, wasHaengtText,
} from '@/lib/manni/runde';
import { MODUS_INHALT } from '@/lib/manni/modus';
import { OFFENE_STUFEN } from '@/lib/crm/pipeline';
import { TEAM } from '@/lib/crm/team-liste';

const H = '2027-01-20';
const tag = (n: number) => new Date(Date.parse(`${H}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const leer = { heute: H, aufgaben: [], deals: [], followups: [], fristen: [] };

// ── Server-Quellen (nur für den Teil „rundeLesen“; die reinen Regeln oben sind echt) ─────────────────────────────────────────────────────
const ICH = TEAM[0]?.id ?? 'p-eins';
const ANDERE = TEAM.find(t => t.id !== ICH)?.id;
const aufgabenSicht = vi.fn(async () => ({ tasks: [
  { id: 't-bus', title: 'Business-Aufgabe', status: 'todo', dueDate: tag(-2), assignee: ICH, space: 'business', projectId: 'p' },
  { id: 't-priv', title: 'Private Aufgabe', status: 'todo', dueDate: tag(-1), assignee: ICH, space: 'privat', projectId: 'p' },
] }));
const ladeCrm = vi.fn(async () => ({ chancen: [
  { id: 'd-still', titel: 'Deal A', stufe: OFFENE_STUFEN[0], naechsterSchritt: { datum: tag(3), text: 'Termin' }, letzteAktivitaet: tag(-20), historie: [], angelegt: tag(-40), kontaktIds: [] },
  { id: 'd-frisch', titel: 'Deal B', stufe: OFFENE_STUFEN[0], naechsterSchritt: { datum: tag(3), text: 'Termin' }, letzteAktivitaet: tag(-2), historie: [], angelegt: tag(-40), kontaktIds: [] },
  { id: 'd-ueber', titel: 'Deal C', stufe: OFFENE_STUFEN[0], naechsterSchritt: { datum: tag(-3), text: 'Anruf' }, letzteAktivitaet: tag(-30), historie: [], angelegt: tag(-40), kontaktIds: [] },
] }));
const anstehend = vi.fn(async () => ({
  heute: H, termine: [], buchungen: [], geburtstage: [], vorschlaege: { gesamt: 0, kalender: 0 },
  followups: [
    { id: 'v:schritt:c-z', text: 'Unterlagen schicken', name: 'Person Z', faellig: tag(-2), tageUeber: 2, quelle: 'schritt', href: '/z' },
    { id: 'fu-1', text: 'Nachfassen', name: 'Person F', faellig: H, tageUeber: 0, quelle: 'hand', href: '/f' },
    { id: 'v:dealschritt:d-ueber', text: 'Anruf', name: 'Person C', faellig: tag(-3), tageUeber: 3, quelle: 'dealschritt', href: '/d' },
  ],
  nachbereiten: [{ kontaktId: 'c-n', name: 'Person N', titel: 'Kennenlernen', tag: tag(-1), href: '/n' }],
  fristen: [{ id: 'fr-b', titel: 'Frist Firma', inTagen: 1, business: true, href: '/fb' }, { id: 'fr-p', titel: 'Frist Haushalt', inTagen: 0, business: false, href: '/fp' }],
}));
const vorschlaege = vi.fn(async (_p: string, _nur?: string, space?: string | null) => (space === 'privat'
  ? [{ id: 'zv-p', titel: 'Privat-Karte', zeit: `${tag(-1)}T09:00:00.000Z` }]
  : [{ id: 'zv-1', titel: 'Karte 1', zeit: `${tag(-4)}T09:00:00.000Z` }, { id: 'zv-2', titel: 'Karte 2', zeit: `${H}T08:00:00.000Z` }]));
const gespraeche = vi.fn(async (_p: string, _sicht: string) => ({ ok: true as const, postfaecher: 1, namen: {}, liste: [
  { id: 'mail:pf:t1', inArbeit: true, fach: 'antworten', vonUns: false, wartetAufUns: 3, zuordnung: { kontaktId: 'c-mail', name: 'Person M' } },
  { id: 'mail:pf:t2', inArbeit: true, fach: 'antworten', vonUns: false, wartetAufUns: 2, zuordnung: { kontaktId: 'c-sperre', name: 'Person S', sperre: 'werbesperre' } },
  { id: 'mail:pf:t3', inArbeit: true, fach: 'antworten', vonUns: false, wartetAufUns: 4 },
  { id: 'mail:pf:t4', inArbeit: false, fach: 'antworten', vonUns: false, wartetAufUns: 5, zuordnung: { kontaktId: 'c-erledigt', name: 'Person E' } },
] }));
const akt = (art: string, n: number) => ({ art, am: `${tag(n)}T10:00:00.000Z`, text: '' });
const crmSicht = vi.fn(async () => ({
  person: ICH, haushalt: 'h', heute: H, eingeschraenkt: new Set<string>(), crm: {}, kontakt: () => undefined, name: (id?: string) => `Name ${id}`,
  kontakte: [
    { id: 'c-meins', besitzer: 'beide', aktivitaeten: [akt('mail', -6), akt('antwort', -3)] },
    { id: 'c-mail', besitzer: 'beide', aktivitaeten: [akt('antwort', -3)] }, // schon über das Postfach gezählt
    { id: 'c-reagiert', besitzer: 'beide', aktivitaeten: [akt('antwort', -3), akt('anruf', -1)] },
    { id: 'c-werbesperre', besitzer: 'beide', werbesperre: true, aktivitaeten: [akt('antwort', -3)] },
    ...(ANDERE ? [{ id: 'c-fremd', besitzer: ANDERE, aktivitaeten: [akt('antwort', -3)] }] : []),
  ],
}));
vi.mock('@/lib/aufgaben/sicht', () => ({ ladeAufgabenSicht: () => aufgabenSicht() }));
vi.mock('@/lib/crm/speicher', () => ({ ladeCrm: () => ladeCrm() }));
vi.mock('@/lib/heute/anstehend-server', () => ({ anstehendLesen: () => anstehend() }));
vi.mock('@/lib/manni/stapel', () => ({ vorschlaegeFuer: (...a: [string, string?, string?]) => vorschlaege(...a) }));
vi.mock('@/lib/manni/inbox-werkzeuge', () => ({ gespraecheDerSicht: (...a: [string, string]) => gespraeche(...a), gespraechHandle: (id: string) => `ig-${id.replace(/\W/g, '')}` }));
vi.mock('@/lib/manni/crm-sicht', () => ({ crmSicht: () => crmSicht() }));
vi.mock('@/lib/manni/instrumente-privat-server', () => ({
  routinenHeutePrivat: async () => ({ faellig: 2, erledigt: 1 }),
  familieLage: async () => ({ vereinbarungen: [] }),
}));

describe('Neue Arten (rein)', () => {
  it('Zusage offen: Quellen der Kategorie „Versprechen“ werden `versprechen`, Deal-Schritte eines schon gezählten Deals nie doppelt, der Rest bleibt Follow-up', () => {
    const p = rundePunkte({ ...leer, deals: [{ id: 'd1', titel: 'Deal-Eins', schrittDatum: tag(-4), href: '/d1', stillTage: 4 }], followups: [
      { id: 'v:schritt:c1', text: 'Text-Zusage', name: 'Name-Zusage', tageUeber: 2, href: '/1', quelle: 'schritt' },
      { id: 'v:wiedervorlage:c2', text: 'x', name: 'n', tageUeber: 0, href: '/2', quelle: 'wiedervorlage' },
      { id: 'v:nachfassen:t3', text: 'x', name: 'n', tageUeber: 1, href: '/3', quelle: 'nachfassen' },
      { id: 'v:dealschritt:d1', text: 'x', name: 'n', tageUeber: 4, href: '/4', quelle: 'dealschritt' },
      // Schritt heute fällig: der Deal selbst ist kein Punkt — dann bleibt der Schritt als Follow-up sichtbar (nie still verschwinden).
      { id: 'v:dealschritt:d9', text: 'x', name: 'n', tageUeber: 0, href: '/9', quelle: 'dealschritt' },
      { id: 'fu-5', text: 'x', name: 'n', tageUeber: 1, href: '/5', quelle: 'hand' },
      { id: 'fu-6', text: 'x', name: 'n', tageUeber: 1, href: '/6' },
    ] }, Infinity);
    expect(p.filter(x => x.art === 'versprechen').map(x => x.id).sort()).toEqual(['z:v:nachfassen:t3', 'z:v:schritt:c1', 'z:v:wiedervorlage:c2']);
    expect(p.filter(x => x.art === 'followup').map(x => x.id).sort()).toEqual(['f:fu-5', 'f:fu-6', 'f:v:dealschritt:d9']);
    expect(p.some(x => x.id.includes('dealschritt:d1'))).toBe(false);
    expect(p.filter(x => x.art === 'deal').map(x => x.id)).toEqual(['d:d1']);
    // Die Frage an Manni trägt nur die Kennung, keinen Namen und keinen Text.
    const z = p.find(x => x.id === 'z:v:schritt:c1')!;
    expect(z.frage).toContain('v:schritt:c1');
    expect(z.frage).not.toMatch(/Text-Zusage|Name-Zusage/);
  });

  it(`Deal still: aktueller Schritt, aber ≥ ${DEAL_STILL_TAGE} Tage ohne Bewegung — nie zugleich „Deal“`, () => {
    const p = rundePunkte({ ...leer, deals: [
      { id: 'd1', titel: 'Titel-Eins', schrittDatum: tag(2), href: '/d1', stillTage: DEAL_STILL_TAGE },
      { id: 'd2', titel: 'Titel-Zwei', schrittDatum: tag(2), href: '/d2', stillTage: DEAL_STILL_TAGE - 1 },
      { id: 'd3', titel: 'Titel-Drei', schrittDatum: tag(-1), href: '/d3', stillTage: 40 },
      { id: 'd4', titel: 'Titel-Vier', href: '/d4', stillTage: 40 },
    ] }, Infinity);
    expect(p.map(x => `${x.art}:${x.id}`).sort()).toEqual(['deal:d:d3', 'deal:d:d4', 'deal_still:ds:d1']);
    expect(p.find(x => x.art === 'deal_still')!.frage).not.toContain('Titel-Eins');
  });

  it('Antwort ohne Reaktion: ab dem Folgetag, höchstens 14 Tage zurück', () => {
    const p = rundePunkte({ ...leer, antworten: [
      { id: 'c-0', titel: 'Kontakt-Null', tage: 0, href: '/0' }, { id: 'c-1', titel: 'Kontakt-Eins', tage: 1, href: '/1' },
      { id: 'c-14', titel: 'Kontakt-Vierzehn', tage: 14, href: '/14' }, { id: 'c-15', titel: 'Kontakt-Fuenfzehn', tage: 15, href: '/15' },
    ] }, Infinity);
    expect(p.map(x => x.id).sort()).toEqual(['w:c-1', 'w:c-14']);
    expect(p.every(x => x.ton === 'achtung' && !x.frage.includes(x.titel))).toBe(true);
  });

  it('antwortOffenSeit: nur, wenn die letzte echte Aktivität eine Antwort ist (Notiz/Stufe/System zählen nicht)', () => {
    expect(antwortOffenSeit([akt('mail', -5), akt('antwort', -2)], H)).toBe(2);
    expect(antwortOffenSeit([akt('antwort', -2), akt('notiz', -1), akt('stufe', 0)], H)).toBe(2);
    expect(antwortOffenSeit([akt('antwort', -2), akt('mail', -1)], H)).toBeNull();
    expect(antwortOffenSeit([], H)).toBeNull();
    expect(antwortOffenSeit(undefined, H)).toBeNull();
  });

  it('Termin ohne Nachbereitung und wartende Freigaben werden Punkte; die Liste oben fasst Freigaben zu EINEM zusammen', () => {
    const alle = rundePunkte({ ...leer,
      nachbereiten: [{ kontaktId: 'c-n', titel: 'Kennenlernen', tag: tag(-2), href: '/n' }],
      freigaben: [{ id: 'v1', titel: 'K1', tage: 4, href: '/os/stapel' }, { id: 'v2', titel: 'K2', tage: 0, href: '/os/stapel' }, { id: 'v3', titel: 'K3', tage: 1, href: '/os/stapel' }],
    }, Infinity);
    expect(alle.filter(x => x.art === 'freigabe')).toHaveLength(3);
    expect(alle.find(x => x.art === 'nachbereitung')!.warum).toBe('Termin vor 2 Tagen ohne Nachbereitung');
    const oben = rundeAuswahl(alle, RUNDE_MAX, '/os/stapel?space=business');
    const fg = oben.filter(x => x.art === 'freigabe');
    expect(fg).toHaveLength(1);
    expect(fg[0]).toMatchObject({ id: 'fg:offen', titel: '3 Freigaben warten', warum: 'die älteste seit 4 Tagen', href: '/os/stapel?space=business', ton: 'achtung' });
    expect(offeneFaeden(alle).find(f => f.art === 'freigabe')!.anzahl).toBe(3);
  });
});

describe('Zählung je Art vollständig, die ältesten fünf mit Link', () => {
  const aufgaben = Array.from({ length: 12 }, (_, i) => ({ id: `t${String(i).padStart(2, '0')}`, titel: `Aufgabe ${i}`, faellig: tag(-i), href: `/os/aufgaben?offen=t${i}` }));
  const alle = rundePunkte({ ...leer, aufgaben, fristen: [{ id: 'f1', titel: 'F', inTagen: 2, href: '/f1' }] }, Infinity);
  const faeden = offeneFaeden(alle, { aufgabe: '/os/aufgaben' });

  it('nie still gekürzt: anzahl = alle, gezeigt höchstens FADEN_BEISPIELE, älteste zuerst, jede mit Link', () => {
    const a = faeden.find(f => f.art === 'aufgabe')!;
    expect(a.anzahl).toBe(12);
    expect(a.punkte).toHaveLength(FADEN_BEISPIELE);
    expect(a.punkte.map(p => p.id)).toEqual(['a:t11', 'a:t10', 'a:t09', 'a:t08', 'a:t07']);
    expect(a.punkte.every(p => p.href.startsWith('/os/'))).toBe(true);
    expect(a.href).toBe('/os/aufgaben');
    expect(faeden.reduce((s, f) => s + f.anzahl, 0)).toBe(alle.length);
  });

  it('leere Arten fehlen; die Reihenfolge ist fest (wer auf uns wartet zuerst)', () => {
    expect(faeden.map(f => f.art)).toEqual(['aufgabe', 'frist']);
    const mehr = offeneFaeden(rundePunkte({ ...leer, aufgaben, antworten: [{ id: 'c-1', titel: 'x', tage: 2, href: '/k' }] }, Infinity));
    expect(mehr[0].art).toBe('antwort');
  });

  it('an das Modell: nur Arten, Zahlen, Kennungen, Links — nie Titel; der Rest als „und n weitere“ mit dem Link der Art', () => {
    const t = wasHaengtText(faeden);
    expect(t).toContain('WAS HÄNGT (Business): 13 offene Fäden in 2 Arten');
    expect(t).toContain('- aufgabe (Aufgabe fällig): 12 — t11 · 11 Tage (/os/aufgaben?offen=t11)');
    expect(t).toContain('; und 7 weitere (/os/aufgaben)');
    expect(t).toContain('- frist (Frist nah): 1 — f1 · Frist in 2 Tagen (/f1)');
    expect(t).not.toMatch(/Aufgabe \d/);
    expect(wasHaengtText([], 'privat')).toBe('WAS HÄNGT (Privat): nichts.');
  });
});

describe('Modus: Vertriebs-Arten nur im Business', () => {
  it('MODUS_INHALT kennt die neuen Arten; Privat nur Freigaben dazu', () => {
    for (const a of ['antwort', 'versprechen', 'nachbereitung', 'deal_still', 'freigabe'] as const) expect(MODUS_INHALT.business.runde).toContain(a);
    for (const a of ['antwort', 'versprechen', 'nachbereitung', 'deal_still', 'deal', 'followup'] as const) expect(MODUS_INHALT.privat.runde).not.toContain(a);
    expect(MODUS_INHALT.privat.runde).toContain('freigabe');
  });

  it('rundePunktePrivat nimmt nur private Quellen und die Freigaben des Privat-Fachs', () => {
    const p = rundePunktePrivat({ heute: H, aufgaben: [{ id: 't', titel: 'x', faellig: H, href: '/t' }], fristen: [], vereinbarungen: [],
      freigaben: [{ id: 'v', titel: 'K', tage: 1, href: '/os/stapel?space=privat' }] }, Infinity);
    expect(p.map(x => x.art).sort()).toEqual(['aufgabe', 'freigabe']);
    expect(p.every(x => MODUS_INHALT.privat.runde.includes(x.art))).toBe(true);
  });
});

describe('rundeLesen: je Modus nur die Quellen des Bereichs', () => {
  beforeEach(() => { for (const f of [aufgabenSicht, ladeCrm, anstehend, vorschlaege, gespraeche, crmSicht]) f.mockClear(); });

  it('Business: alle Arten, Zahlen vollständig, Freigaben oben als ein Punkt, Antworten aus Postfach UND Kartei ohne Doppel', async () => {
    const { rundeLesen } = await import('@/lib/manni/runde-server');
    const r = await rundeLesen(ICH, H, 'business');
    const zahl = Object.fromEntries(r.arten.map(f => [f.art, f.anzahl]));
    expect(zahl).toEqual({ antwort: 2, nachbereitung: 1, versprechen: 1, followup: 1, aufgabe: 1, frist: 1, deal: 1, deal_still: 1, freigabe: 2 });
    expect(r.gesamt).toBe(11);
    expect(r.punkte.length).toBeLessThanOrEqual(RUNDE_MAX);
    expect(r.arten.every(f => MODUS_INHALT.business.runde.includes(f.art) && !!f.href)).toBe(true);
    // Antworten: Postfach (neutrale Kennung, keine gesperrte, keine ohne Kontakt, keine erledigte) + Kartei (nur eigene, ohne Werbesperre, ohne Reaktion danach).
    const antworten = r.arten.find(f => f.art === 'antwort')!.punkte.map(p => p.id).sort();
    expect(antworten).toEqual(['w:c-meins', 'w:ig-mailpft1']);
    expect(vorschlaege).toHaveBeenCalledWith(ICH, 'offen', 'business');
    expect(gespraeche).toHaveBeenCalledWith(ICH, 'business');
    // Freigaben: die älteste zuerst, mit dem Weg in den Stapel des Bereichs.
    expect(r.arten.find(f => f.art === 'freigabe')!.punkte.map(p => p.id)).toEqual(['fg:zv-1', 'fg:zv-2']);
    expect(r.punkte.filter(p => p.art === 'freigabe').every(p => p.id === 'fg:offen')).toBe(true);
  });

  it('Privat: keine CRM-, Postfach- oder Deal-Quelle; nur private Aufgaben, Fristen, Routinen und das Privat-Fach des Stapels', async () => {
    const { rundeLesen } = await import('@/lib/manni/runde-server');
    const r = await rundeLesen(ICH, H, 'privat');
    expect(crmSicht).not.toHaveBeenCalled();
    expect(gespraeche).not.toHaveBeenCalled();
    expect(ladeCrm).not.toHaveBeenCalled();
    expect(vorschlaege).toHaveBeenCalledWith(ICH, 'offen', 'privat');
    expect(r.arten.every(f => MODUS_INHALT.privat.runde.includes(f.art))).toBe(true);
    expect(Object.fromEntries(r.arten.map(f => [f.art, f.anzahl]))).toEqual({ aufgabe: 1, frist: 1, freigabe: 1, routine: 1 });
    expect(JSON.stringify(r)).not.toMatch(/t-bus|fr-b|d-still|c-meins|zv-1/);
  });

  it('die Route und der Server bleiben rein lesend; der Werkzeug-Text kommt aus `wasHaengtText`', () => {
    const server = readFileSync('lib/manni/runde-server.ts', 'utf8');
    expect(server).not.toMatch(/askText|askJson|updateJson|saveJson|\blege\(/);
    expect(server).toContain("vorschlaegeFuer(person, 'offen', modus)");
    expect(server).toContain("gespraecheDerSicht(person, 'business')");
    const privat = server.slice(server.indexOf('async function rundeLesenPrivat'), server.indexOf('export const rundeGlockenTitel'));
    expect(privat).not.toMatch(/crmSicht|antwortenOhneReaktion|ladeCrm|gespraecheDerSicht|'business'/);
    expect(readFileSync('lib/manni/lage-werkzeuge.ts', 'utf8')).toContain("wasHaengtText(r.arten ?? [], 'business')");
  });
});
