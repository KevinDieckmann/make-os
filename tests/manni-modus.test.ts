// ─── Wächter: Vision Control in zwei Modi — Business und Privat (18.12., VISION_CONTROL_BAU.md › 1.3, lib/manni/modus.ts) ─────────────────
// Entscheidung des Inhabers 18.12.: Schalter Privat · Business; „das muss aber immer bewusst gewechselt werden“. Geprüft wird je Baustein und je
// Route: Business bekommt nichts Privates, Privat nichts aus dem Business; ein Konto „nur Business“ bekommt den Modus Privat nie; Erholung nur
// mit der eigenen Art.-9-Einwilligung; fremder Haushalt 403; der Assistent kann den Modus nicht wechseln. Erfundene Daten, kein Netz, kein Modell.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-modus-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-manni-modus', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ICLOUD_APPLE_ID;
  delete process.env.ICLOUD_APP_PASSWORT;
  return o;
});

import {
  MISSION_MODI, MODUS_INHALT, MODUS_WECHSEL_WERKZEUGE, KEIN_PRIVAT_MODUS, andererModusSatz, gespraechModus, modiFuer, modusAus, modusErlaubt, modusRegelSatz,
  rollePrivatSatz, buehnePrivatSatz, werkzeugBereichImModus,
} from '@/lib/manni/modus';
import { rundePunkte, rundePunktePrivat } from '@/lib/manni/runde';
import { MANNI_EINSTIEGE, MANNI_EINSTIEGE_PRIVAT, einstiegeFuer } from '@/lib/manni/einstiege';
import { tickerImModus, tickerZeilen, TICKER_LEER } from '@/lib/manni/ticker';
import { PRIVAT_LUECKE, privatInstrumenteAus, type PrivatInstrument } from '@/lib/manni/instrumente-privat';
import { istManniAuftrag, type AuftragKopf } from '@/lib/manni/auftraege-anzeige';
import { MANNI_BEREICHE, manniWerkzeugWahl } from '@/lib/manni/werkzeug-wahl';
import { buehnenZiel } from '@/lib/manni/buehne';
import { SEITEN_SUCHE } from '@/lib/make-one/seiten';
import { ROUTEN_BEREICH, routenBereich } from '@/lib/zugang/sicht-bereich';
import { ROUTEN_REGISTER } from '@/lib/zugang/routen-register';
import { CEO_HEAD, CEO_LAEUFE } from '@/lib/manni/ceo-laeufe';
import { headBereichVon } from '@/lib/agenten/sicht';
import type { Ereignis } from '@/lib/ereignisse/typen';

afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten();
  rmSync(ordner, { recursive: true, force: true, maxRetries: 3 });
});

// ── (1) Die EINE Regel ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Modus als EINE Regel (lib/manni/modus.ts)', () => {
  it('es gibt genau zwei Modi; alles andere ist kein Modus', () => {
    expect([...MISSION_MODI].sort()).toEqual(['business', 'privat']);
    expect([modusAus('business'), modusAus('privat'), modusAus('alles'), modusAus(''), modusAus(null), modusAus(undefined), modusAus('PRIVAT'), modusAus(1)]).toEqual(['business', 'privat', null, null, null, null, null, null]);
  });

  it('Konto „nur Business“ (und alles außerhalb des Haushalts) bekommt den Modus Privat nie', () => {
    const voll = { imHaushalt: true, nurBusiness: false }, nurB = { imHaushalt: true, nurBusiness: true }, fremd = { imHaushalt: false, nurBusiness: false };
    expect(modiFuer(voll)).toEqual(['business', 'privat']);
    expect(modiFuer(nurB)).toEqual(['business']);
    expect(modiFuer(fremd)).toEqual([]);
    expect(modiFuer(null)).toEqual([]);
    expect(modusErlaubt('privat', nurB)).toBe(false);
    // Server-Entscheid des Gesprächs: „nur Business“ bleibt Business, egal was der Browser schickt; ohne gültige Angabe Business.
    expect(gespraechModus('privat', { nurBusiness: true })).toBe('business');
    expect(gespraechModus('privat', { nurBusiness: false })).toBe('privat');
    expect(gespraechModus(undefined, { nurBusiness: false })).toBe('business');
    expect(gespraechModus('alles', { nurBusiness: false })).toBe('business');
  });

  it('je Modus eigene Instrumente und Runden-Arten; feste Läufe, Regeln und Cockpit nur im Business', () => {
    const b = MODUS_INHALT.business, p = MODUS_INHALT.privat;
    expect(b.instrumente.filter(i => p.instrumente.includes(i))).toEqual([]);
    expect(p.instrumente).toEqual(['privat-score', 'routinen', 'erholung', 'haushalt', 'familie']);
    expect(p.runde).not.toContain('deal');
    expect(p.runde).not.toContain('followup');
    expect(b.runde).not.toContain('routine');
    expect(b.runde).not.toContain('vereinbarung');
    expect([b.festeLaeufe, b.regeln, b.cockpit]).toEqual([true, true, true]);
    expect([p.festeLaeufe, p.regeln, p.cockpit]).toEqual([false, false, false]);
  });

  it('Werkzeug-Bereiche: jeder Bereich der Werkzeug-Wahl gehört in mindestens einen Modus; Privat nie Vertrieb/Firmenfinanzen, Business nie Haushalt/Gesundheit', () => {
    for (const x of MANNI_BEREICHE) expect(MISSION_MODI.some(m => werkzeugBereichImModus(x.id, m)), x.id).toBe(true);
    for (const id of ['lagebild', 'vertrieb', 'marketing', 'event', 'crm-pflege', 'finanzen', 'fulfillment', 'prozesse', 'business']) expect(werkzeugBereichImModus(id, 'privat'), id).toBe(false);
    for (const id of ['haushalt', 'gesundheit', 'ernaehrung']) expect(werkzeugBereichImModus(id, 'business'), id).toBe(false);
    for (const id of ['haushalt', 'gesundheit', 'ernaehrung', 'kalender', 'aufgaben']) expect(werkzeugBereichImModus(id, 'privat'), id).toBe(true);
    // Ohne Modus (Chat außerhalb von Vision Control) wie bisher.
    expect(werkzeugBereichImModus('vertrieb', null)).toBe(true);
  });

  it('Werkzeug-Wahl im Modus: Privat wählt Haushalt/Gesundheit, nie Lagebild oder Vertrieb — und umgekehrt', () => {
    const alle = new Set(MANNI_BEREICHE.flatMap(x => x.werkzeuge));
    const privat = manniWerkzeugWahl({ text: 'Was ist los mit dem Haushalt, den Rechnungen und meinem Schlaf? Und was macht die Pipeline?', verfuegbar: alle, modus: 'privat' });
    expect(privat.bereiche).toEqual(expect.arrayContaining(['haushalt', 'gesundheit']));
    for (const nie of ['lagebild', 'vertrieb', 'finanzen']) expect(privat.bereiche, nie).not.toContain(nie);
    for (const nie of ['pipeline', 'rechnungen_lage', 'business_index', 'crm_lage']) expect(privat.namen, nie).not.toContain(nie);
    expect(privat.namen).toContain('haushalt_stand');
    const business = manniWerkzeugWahl({ text: 'Was ist los mit dem Haushalt, den Rechnungen und meinem Schlaf? Und was macht die Pipeline?', verfuegbar: alle, modus: 'business' });
    for (const nie of ['haushalt', 'gesundheit', 'ernaehrung']) expect(business.bereiche, nie).not.toContain(nie);
    for (const nie of ['haushalt_stand', 'gesundheits_index', 'setze_vitalwerte']) expect(business.namen, nie).not.toContain(nie);
    expect(business.namen).toContain('pipeline');
  });
});

// ── (2) Bewusster Wechsel: der Assistent kann den Modus nicht wechseln ───────────────────────────────────────────────────────────────

describe('Bewusster Wechsel — nur der Mensch über den Schalter', () => {
  it('es gibt kein Werkzeug für den Wechsel, und kein Werkzeug-Schema trägt ein Feld für den Modus', async () => {
    expect(MODUS_WECHSEL_WERKZEUGE).toEqual([]);
    const { werkzeugDefs, ansichtZeigenDef } = await import('@/lib/manni/werkzeug-defs');
    const defs = [...werkzeugDefs({ personen: ['person-a'], agenten: [], heads: [{ id: 'sales', kurz: 'Sales', name: 'Head of Sales' }] }).values(), ansichtZeigenDef()];
    expect(defs.length).toBeGreaterThan(40);
    for (const d of defs) {
      expect(d.name, d.name).not.toMatch(/modus|bereich_wechsel|space_wechsel|schalter/i);
      const felder = Object.keys((d.input_schema as { properties?: Record<string, unknown> }).properties ?? {});
      expect(felder, d.name).not.toContain('modus');
      expect(felder, d.name).not.toContain('missionModus');
    }
    // Die Bühne nimmt nur eine Kennung aus der Seitenliste — nie eine Adresse (und damit nie `?space=`) aus dem Modell.
    expect(buehnenZiel('/os/manni?space=privat', '', { sicht: 'business', nurBusiness: false })).toBeNull();
    expect(buehnenZiel('manni', '', { sicht: 'business', nurBusiness: false })?.href).toBe('/os/manni?space=business');
  });

  it('die Gesprächs-Route entscheidet den Modus auf dem Server aus Konto und Schalter — nie aus einer Werkzeug-Eingabe', () => {
    const route = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(route).toContain('const buehnenModus = buehne ? gespraechModus(payload.space, { nurBusiness }) : null;');
    expect(route).toContain("const werkzeugSicht = nurBusiness ? 'business' : buehnenModus ?? bereichAus(payload.space);");
    expect(route).toContain("const gespraechBereich = nurBusiness ? 'business' : buehnenModus ??");
    // Der Modus wird nach seiner Festlegung nirgends neu gesetzt und nie aus `a.input` (Eingabe des Modells) gelesen.
    expect(route.match(/buehnenModus\s*=[^=]/g)?.length).toBe(1);
    expect(route.match(/werkzeugSicht\s*=[^=]/g)?.length).toBe(1);
    expect(route).not.toMatch(/gespraechModus\([^)]*input/);
    expect(route).not.toMatch(/input\??\.(space|modus|sicht)\b/);
    // Bühne: dieselbe Sicht prüft jede Ansicht — im Modus Privat gehen Privat-Seiten, keine Business-Seiten.
    expect(route).toMatch(/sicht: werkzeugSicht, nurBusiness/);
  });

  it('andererModusSatz: neutral, nennt nur die zwei Modi und den Schalter — keinen Inhalt', () => {
    for (const m of MISSION_MODI) {
      const s = andererModusSatz(m);
      expect(s).toContain(m === 'business' ? 'Modus Privat' : 'Modus Business');
      expect(s).toMatch(/schalte oben/);
      expect(s).not.toMatch(/Gesundheit|Familie|Haushalt|Kunde|Umsatz|Rechnung|Deal|€|\d/);
      // Der Prompt-Satz gibt ihn wörtlich vor und sagt, dass nur der Mensch wechselt.
      const regel = modusRegelSatz(m, 'Person A');
      expect(regel).toContain(s);
      expect(regel).toMatch(/wechselt NUR Person A selbst/);
      expect(regel).toMatch(/du nie/);
      expect(regel).toMatch(/kein Werkzeug/);
    }
    expect(andererModusSatz('business')).not.toBe(andererModusSatz('privat'));
  });

  it('Rolle im Privat-Modus: Begleiter statt CEO, nie Geschäftliches, ohne Namen und ohne Gesundheitsangaben einer Person im festen Text', () => {
    const t = rollePrivatSatz('Person A') + buehnePrivatSatz('Person A');
    expect(t).toMatch(/persönliche Begleiter/);
    expect(t).toMatch(/Nie Geschäftliches/);
    expect(t).toMatch(/nur auf Zuruf/);
    expect(t).not.toMatch(/digitale[rn]? CEO|Mahnung|Deal|Pipeline|Markttraktion/);
    // Keine Diagnose, kein Wert, kein Betrag, kein fester Name außer dem übergebenen Vornamen.
    expect(t).not.toMatch(/Psoriasis|Bandscheibe|Whoop|Hyrox|Recovery \d|€|\bKevin\b|\bMalin\b/i);
    const route = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(route).toContain("hat('ansicht_zeigen') && space === 'privat' ? rollePrivatSatz(n)");
    expect(route).toContain("hat('ansicht_zeigen') && space ? modusRegelSatz(space, n) : ''");
    // Im Privat-Modus steht die CEO-Rolle nicht im Prompt (der Zweig davor gewinnt).
    expect(route.indexOf("space === 'privat' ? rollePrivatSatz(n)")).toBeLessThan(route.indexOf('Hier bist du der digitale CEO'));
  });

  it('Oberfläche: der Modus kommt aus dem Kopf-Schalter (useSpace), kein Baustein schickt mehr fest „business“ an Runde, Ticker, Aufträge', () => {
    const mission = readFileSync('components/os/manni/useMission.ts', 'utf8');
    expect(mission).toContain('const { wahl } = useSpace();');
    expect(mission).toContain("modusAus(wahl) ?? 'business'");
    for (const f of ['ManniDock.tsx', 'MissionRechts.tsx', 'Auftraege.tsx']) {
      const q = readFileSync(`components/os/manni/${f}`, 'utf8');
      expect(q, f).not.toMatch(/\/api\/manni\/(runde|ticker|laufend)\?space=business/);
    }
    const dock = readFileSync('components/os/manni/ManniDock.tsx', 'utf8');
    expect(dock).toContain('`/api/manni/runde?space=${space}`');
    expect(dock).toContain('einstiegeFuer(space)');
    expect(dock).not.toContain("sicht: 'business'");
    expect(readFileSync('components/os/manni/MissionInstrumente.tsx', 'utf8')).toContain("/api/manni/instrumente?space=privat");
  });
});

// ── (3) Bausteine rein ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Bausteine je Modus (rein)', () => {
  it('Einstiege: Privat neutral — kein Business-Wort, keine Gesundheitsangabe; Business unverändert', () => {
    expect(einstiegeFuer('business')).toBe(MANNI_EINSTIEGE);
    expect(einstiegeFuer(null)).toBe(MANNI_EINSTIEGE);
    expect(einstiegeFuer('privat')).toBe(MANNI_EINSTIEGE_PRIVAT);
    expect(MANNI_EINSTIEGE_PRIVAT.map(e => e.etikett)).toEqual(['Wie war meine Woche?', 'Was steht privat an?', 'Routinen heute', 'Haushalt diesen Monat']);
    const p = JSON.stringify(MANNI_EINSTIEGE_PRIVAT), b = JSON.stringify(MANNI_EINSTIEGE);
    expect(p).not.toMatch(/Firma|Vertrieb|Pipeline|Angebot|Kunde|Mandat|Liquidität|Business|€|\bKevin\b|\bMalin\b|Diagnose|Schmerz/i);
    expect(b).not.toMatch(/Routine|Haushalt|Familie|Gesundheit|privat/i);
  });

  it('Runde Privat: private Aufgaben, Routinen (nur Zahl), Fristen, Vereinbarungen — Fragen ohne Routinen-Namen, ohne Vereinbarungs-Text, ohne Werte', () => {
    const heute = '2026-12-18';
    const p = rundePunktePrivat({
      heute,
      aufgaben: [{ id: 'a1', titel: 'PRIVATAUFGABE Steuer', faellig: '2026-12-16', prioritaet: 'high', href: '/os/aufgaben?a=a1' }, { id: 'a2', titel: 'Später', faellig: '2026-12-30', href: '/x' }],
      routinen: { faellig: 4, erledigt: 1, href: '/os/planung/routinen' },
      fristen: [{ id: 'f1', titel: 'PRIVATFRIST Versicherung', inTagen: 1, href: '/os/kalender' }, { id: 'f2', titel: 'weit weg', inTagen: 9, href: '/y' }],
      vereinbarungen: [{ id: 'v1', titel: 'VEREINBARUNGSTEXT geheim', faellig: '2026-12-17', href: '/os/familie' }, { id: 'v2', titel: 'ohne Datum', faellig: null, href: '/os/familie' }],
    });
    expect(p.map(x => x.art).sort()).toEqual(['aufgabe', 'frist', 'routine', 'vereinbarung']);
    for (const x of p) expect(MODUS_INHALT.privat.runde, x.art).toContain(x.art);
    const routine = p.find(x => x.art === 'routine')!;
    expect(routine.titel).toBe('3 Routinen sind heute noch offen');
    expect(routine.warum).toBe('1 von 4 erledigt');
    const v = p.find(x => x.art === 'vereinbarung')!;
    expect(v.titel).toContain('VEREINBARUNGSTEXT'); // die Zeile zeigt ihn der Person …
    expect(v.frage).not.toContain('VEREINBARUNGSTEXT'); // … die Frage an das Modell trägt ihn nie
    expect(v.ton).toBe('achtung');
    expect(routine.frage).not.toMatch(/\d/);
    // Alle Routinen erledigt bzw. keine fällig → kein Punkt.
    expect(rundePunktePrivat({ heute, aufgaben: [], routinen: { faellig: 2, erledigt: 2, href: '/r' }, fristen: [], vereinbarungen: [] })).toEqual([]);
    expect(rundePunktePrivat({ heute, aufgaben: [], routinen: null, fristen: [], vereinbarungen: [] })).toEqual([]);
    // Die Business-Runde kennt weder Routinen noch Vereinbarungen.
    const b = rundePunkte({ heute, aufgaben: [], deals: [{ id: 'd1', titel: 'D', href: '/d' }], followups: [], fristen: [] });
    for (const x of b) expect(MODUS_INHALT.business.runde, x.art).toContain(x.art);
  });

  it('Ticker: GENAU der Bereich — ohne Bereich in keinem Modus; Privat nie Arbeit, nie mit Bezug in die Markttraktion', () => {
    let nr = 0;
    const e = (x: Partial<Ereignis>): Ereignis => ({ nr: ++nr, id: `e-${nr}`, art: 'neue-aufgabe', quelle: 'aufgaben', bezug: {}, bereich: null, am: '2026-12-18T08:00:00.000Z', ...x } as Ereignis);
    const liste = [
      e({ bereich: 'business', art: 'neuer-lead', bezug: { kontaktId: 'c-1' } }),
      e({ bereich: 'privat', bezug: { aufgabeId: 't-privat' } }),
      e({ bereich: null, bezug: { aufgabeId: 't-ohne' } }),
      e({ bereich: 'privat', arbeit: true, art: 'mandat-angelegt', bezug: { mandatId: 'm-1' } }),
      e({ bereich: 'privat', bezug: { dealId: 'd-1' } }),
      e({ bereich: 'privat', art: 'neue-mail' }),
    ];
    const b = tickerZeilen(liste, 20, 'business'), p = tickerZeilen(liste, 20, 'privat');
    expect(b.map(z => z.id)).toEqual(['e-1']);
    expect(p.map(z => z.id)).toEqual(['e-2']);
    expect(p[0].href).toContain('t-privat');
    expect(tickerZeilen(liste).map(z => z.id)).toEqual(['e-1']); // Vorgabe bleibt Business
    expect(tickerImModus({ bereich: null, bezug: {} }, 'privat')).toBe(false);
    expect(TICKER_LEER.privat).not.toMatch(/Firma/);
  });

  it('Aufträge: je Modus nur die an Heads GENAU dieses Bereichs', () => {
    const k = (headId: string, bereich: string | undefined): AuftragKopf => ({ id: `fd-${headId}`, besitzer: 'anna', agent: { art: 'head', headId } as AuftragKopf['agent'], bereich, titel: 't', status: 'laeuft', kette: ['zoe', `head:${headId}`], aktualisiert: '2026-12-18T08:00:00.000Z' });
    expect(headBereichVon('sales')).toBe('business');
    expect(headBereichVon('assistenz')).toBe('privat');
    expect(istManniAuftrag(k('sales', 'business'), 'anna')).toBe(true);
    expect(istManniAuftrag(k('sales', 'business'), 'anna', 'privat')).toBe(false);
    expect(istManniAuftrag(k('assistenz', 'privat'), 'anna', 'privat')).toBe(true);
    expect(istManniAuftrag(k('assistenz', 'privat'), 'anna', 'business')).toBe(false);
    expect(istManniAuftrag(k('assistenz', 'privat'), 'bernd', 'privat')).toBe(false);
  });

  it('Bühne: im Modus Privat gehen Privat-Seiten auf, keine Business-Seite — und umgekehrt', () => {
    const privat = SEITEN_SUCHE.find(s => s.space === 'privat' && !s.nur)!;
    const business = SEITEN_SUCHE.find(s => s.space === 'business' && !s.nur)!;
    expect(buehnenZiel(privat.id, '', { sicht: 'privat', nurBusiness: false })?.href).toContain('space=privat');
    expect(buehnenZiel(business.id, '', { sicht: 'privat', nurBusiness: false })).toBeNull();
    expect(buehnenZiel(privat.id, '', { sicht: 'business', nurBusiness: false })).toBeNull();
  });

  it('Instrumente Privat: immer fünf; ohne Recht oder Einwilligung steht der Satz, was fehlt — nie eine Zahl', () => {
    const alles = privatInstrumenteAus({
      score: { erlaubt: true, index: 72 }, routinen: { faellig: 4, erledigt: 3 }, erholung: { einwilligung: true, punkte: 58 },
      haushalt: { zugang: true, kennzahl: { gemessen: true, anzeige: '640 €', ampel: 'gruen' } }, familie: { mitglied: true, vereinbarungenOffen: 2, naechsterTermin: '2026-12-24' },
    });
    expect(alles.map(i => i.id)).toEqual([...MODUS_INHALT.privat.instrumente]);
    expect(alles.map(i => i.anzeige)).toEqual(['72', '3 von 4', '58', '640 €', '2 offen']);
    expect(alles[4].zusatz).toBe('nächster Termin 24.12.');
    for (const i of alles) expect(i.href.startsWith('/os')).toBe(true);
    const nichts = privatInstrumenteAus({ score: { erlaubt: false }, routinen: { faellig: 0, erledigt: 0 }, erholung: { einwilligung: false, punkte: 99 }, haushalt: { zugang: false, kennzahl: { gemessen: true, anzeige: '640 €' } }, familie: { mitglied: false, vereinbarungenOffen: 3 } });
    expect(nichts.every(i => i.anzeige === null && !!i.luecke)).toBe(true);
    expect(nichts[2].luecke).toBe(PRIVAT_LUECKE.erholungOhneEinwilligung); // selbst wenn ein Wert mitkäme: ohne Einwilligung keine Zahl
    expect(nichts[3].luecke).toBe(PRIVAT_LUECKE.haushaltOhneZugang);
    expect(JSON.stringify(nichts)).not.toMatch(/99|640/);
    const kaputt = privatInstrumenteAus({ score: undefined, routinen: undefined, erholung: undefined, haushalt: undefined, familie: undefined });
    expect(kaputt.map(i => i.luecke)).toEqual(Array(5).fill(PRIVAT_LUECKE.nichtGeladen));
  });

  it('CEO-Läufe bleiben Business; für Privat gibt es keine festen Läufe', () => {
    expect(headBereichVon(CEO_HEAD)).toBe('business');
    expect(CEO_LAEUFE.length).toBe(4);
    expect(MODUS_INHALT.privat.festeLaeufe).toBe(false);
    const server = readFileSync('lib/manni/runde-server.ts', 'utf8');
    // Der Morgenlauf (Glocke) ruft die Runde ohne Modus — also Business; privat meldet nichts von selbst.
    expect(server).toContain('const r = await rundeLesen(k.speicher, heute);');
    expect(readFileSync('components/os/manni/MissionStart.tsx', 'utf8')).toContain('{!privat && <CeoLaeufe />}');
  });
});

// ── (4) Routen: je Modus gefiltert, `?space=` Pflicht, Rechte aus dem Konto ──────────────────────────────────────────────────────────

describe('Routen von Vision Control je Modus', () => {
  type H = (r: Request) => Promise<Response>;
  const ROUTEN = ['runde', 'ticker', 'laufend', 'instrumente'] as const;
  const handler: Partial<Record<typeof ROUTEN[number], H>> = {};
  const hole = async (route: typeof ROUTEN[number], person: string | null, abfrage: string) => {
    const r = await handler[route]!(new Request(`http://test/api/manni/${route}${abfrage}`, { headers: person ? { 'x-make-user': person } : {} }));
    return { status: r.status, text: await r.text() };
  };
  const P = { aufgabe: 'MODUSMARKE-PRIVAT-AUFGABE', vereinbarung: 'MODUSMARKE-PRIVAT-VEREINBARUNG', auftrag: 'MODUSMARKE-PRIVAT-AUFTRAG', routine: 'MODUSMARKE-PRIVAT-ROUTINE' };
  const B = { aufgabe: 'MODUSMARKE-BUSINESS-AUFGABE', deal: 'MODUSMARKE-BUSINESS-DEAL', auftrag: 'MODUSMARKE-BUSINESS-AUFTRAG' };
  const echtesFetch = globalThis.fetch;

  beforeAll(async () => {
    globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
    const db = await import('@/lib/store/local-db');
    const { localDay, tagePlus } = await import('@/lib/zeit');
    const { fadenBestand } = await import('@/lib/agenten/typen');
    const H = localDay(), J = new Date().toISOString();
    const konto = (id: string, speicher: string, rolle: string, haushalt: string | null, extra: Record<string, unknown> = {}) =>
      ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, ...(haushalt ? { haushalt } : {}), ...extra });
    await db.saveJson('konten', { konten: [
      konto('k1', 'anna', 'inhaber', 'haus'), konto('k2', 'bernd', 'mitglied', 'haus'),
      konto('k3', 'nurb', 'mitglied', 'haus', { finanzRecht: 'business' }), konto('k4', 'fremd', 'mitglied', 'anderes-haus'),
    ], einladungen: [] });
    // Einwilligung (a) nur für anna — bernd hat dieselben Körperwerte auf der Platte, hat die Einwilligung aber ausdrücklich NICHT (widerrufen).
    await db.saveJson('gesundheit-einwilligungen', { ereignisse: [
      { zeit: '2026-10-01T08:00:00.000Z', person: 'anna', zweck: 'verarbeiten', an: true, fassung: 'x', wortlaut: 'y', von: 'anna' },
      { zeit: '2026-10-01T08:00:00.000Z', person: 'bernd', zweck: 'verarbeiten', an: false, fassung: 'x', wortlaut: 'y', von: 'bernd' },
    ] });
    const tage = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [tagePlus(H, -i), { rec: 55, sleep: 7.2, hrv: 60, rhr: 55 }]));
    await db.saveJson('vitals--anna', tage);
    await db.saveJson('vitals--bernd', tage);
    const T0 = '2026-10-01T08:00:00.000Z';
    const a = (id: string, title: string, spaceId: string, projectId: string) => ({ id, projectId, title, description: title, status: 'todo', priority: 'high', assignee: 'anna', tags: [], subTasks: [], dependencies: [], sortOrder: 0, createdAt: T0, updatedAt: T0, spaceId, dueDate: tagePlus(H, -2) });
    await db.saveJson('tasks', {
      projects: [
        { id: 'p-privat', title: 'Haus', category: 'joint', owner: 'both', color: '#58D9CD', tags: [], archived: false, createdAt: T0, updatedAt: T0, spaceId: 'privat' },
        { id: 'p-business', title: 'Vertrieb', category: 'joint', owner: 'both', color: '#58D9CD', tags: [], archived: false, createdAt: T0, updatedAt: T0, spaceId: 'ug' },
      ],
      listen: [], statusEigen: [], vorlagen: [],
      tasks: [a('t-privat', P.aufgabe, 'privat', 'p-privat'), a('t-business', B.aufgabe, 'ug', 'p-business')],
    });
    await db.saveJson('routinen', { routinen: [
      { id: 'r-privat', label: P.routine, wann: 'abend', kategorie: 'leben', dauerMin: 20, aktiv: true, owner: 'beide', space: 'privat' },
      { id: 'r-business', label: 'Wochenplanung', wann: 'morgen', kategorie: 'business', dauerMin: 20, aktiv: true, owner: 'beide', space: 'business' },
    ], bloecke: [] });
    const crm: Record<string, unknown> = Object.fromEntries((await import('@/lib/crm/typen')).CRM_LISTEN.map(l => [l, []]));
    const offen = { schmerz: 'unklar', entscheider: 'unklar', budget: 'unklar', zeitpunkt: 'unklar', wirkung: 'unklar', alternative: 'unklar' };
    crm.chancen = [{ id: 'd-modus', titel: B.deal, kontaktIds: [], art: 'projekt', wert: { betrag: 1000, basis: 'einmalig' }, stufe: 'angebot', historie: [{ stufe: 'angebot', am: J, von: 'anna' }],
      naechsterSchritt: { text: 'Nachfassen', datum: tagePlus(H, -3) }, qualifizierung: offen, erwartetAm: tagePlus(H, 30), gesellschaft: 'ug', besitzer: 'anna', angelegt: J, geaendert: J }];
    await db.saveJson('crm', crm);
    // Familie über den Schreibweg: eine fällige Vereinbarung und ein geplantes Date.
    const familie = (await import('@/app/api/familie/route')) as unknown as { PATCH: H };
    const fa = await familie.PATCH(new Request('http://test/api/familie', { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-make-user': 'anna' }, body: JSON.stringify({ ops: [
      { liste: 'vereinbarungen', op: 'upsert', eintrag: { id: 'fv-modus', text: P.vereinbarung, wer: 'anna', faellig: tagePlus(H, -1), status: 'offen' } },
      { liste: 'dates', op: 'upsert', eintrag: { id: 'fd-modus', titel: 'Abend zu zweit', ideeId: null, datum: tagePlus(H, 5), planer: 'anna', status: 'geplant', neuesErlebnis: false, nachklang: [] } },
    ] }) }));
    expect(fa.status, await fa.clone().text()).toBe(200);
    // Aufträge: einer an einen Business-Head, einer an einen Privat-Head — beide über Manni (Kette beginnt mit „zoe“).
    const faden = (id: string, headId: string, bereich: 'privat' | 'business', titel: string) => ({ id, besitzer: 'anna', agent: { art: 'head', headId }, bereich, titel, status: 'laeuft', fremdGelesen: false, vertraulich: false, nachrichten: [], erstellt: J, aktualisiert: J, kette: ['zoe', `head:${headId}`] });
    await db.saveJson(fadenBestand('anna'), { v: 1, faeden: [faden('fd-anna-business1', 'sales', 'business', B.auftrag), faden('fd-anna-privat001', 'assistenz', 'privat', P.auftrag)] });
    // Ereignisse: je eines je Bereich und eines ohne Bereich.
    const { ereignis } = await import('@/lib/ereignisse/server');
    const erg = await ereignis([
      { id: 'ev-modus-business', art: 'neuer-lead', quelle: 'crm', bezug: { dealId: 'd-modus' }, bereich: 'business' },
      { id: 'ev-modus-privat', art: 'neue-aufgabe', quelle: 'aufgaben', bezug: { aufgabeId: 't-privat' }, bereich: 'privat' },
      { id: 'ev-modus-ohne', art: 'neue-aufgabe', quelle: 'aufgaben', bezug: { aufgabeId: 't-ohne' }, bereich: null },
    ] as never, { haushalt: 'haus' });
    expect(erg.neu).toBe(3);
    for (const r of ROUTEN) handler[r] = ((await import(`@/app/api/manni/${r}/route`)) as { GET: H }).GET;
  }, 120_000);
  afterAll(() => { globalThis.fetch = echtesFetch; });

  it('`?space=` ist Pflicht: ohne Modus (oder mit einem dritten) 400 — nie eine Antwort mit Inhalt', async () => {
    for (const r of ROUTEN) for (const q of ['', '?space=alles', '?space=quatsch']) {
      const a = await hole(r, 'anna', q);
      expect(a.status, `${r}${q}`).toBe(400);
      expect(a.text, `${r}${q}`).not.toMatch(/MODUSMARKE/);
    }
  });

  it('fremder Haushalt und ohne Person → 403, in beiden Modi, ohne Inhalt', async () => {
    for (const r of ROUTEN) for (const m of MISSION_MODI) {
      for (const person of ['fremd', null]) {
        const a = await hole(r, person, `?space=${m}`);
        expect(a.status, `${r} ${m} ${person}`).toBe(403);
        expect(a.text).not.toMatch(/MODUSMARKE/);
      }
    }
  });

  it('Konto „nur Business“: Modus Privat → 403 mit dem neutralen Satz; Business geht', async () => {
    for (const r of ROUTEN) {
      const p = await hole(r, 'nurb', '?space=privat');
      expect(p.status, r).toBe(403);
      expect(JSON.parse(p.text).fehler, r).toBe(KEIN_PRIVAT_MODUS);
      expect(p.text, r).not.toMatch(/MODUSMARKE|Routine|Erholung|Haushalt/);
      expect((await hole(r, 'nurb', '?space=business')).status, r).toBe(200);
    }
  });

  it('Runde: Business ohne Privates, Privat ohne Business — und jede Marke kommt in ihrem Modus an', async () => {
    const b = await hole('runde', 'anna', '?space=business'), p = await hole('runde', 'anna', '?space=privat');
    expect([b.status, p.status]).toEqual([200, 200]);
    expect(JSON.parse(b.text).modus).toBe('business');
    expect(JSON.parse(p.text).modus).toBe('privat');
    for (const m of [B.aufgabe, B.deal]) { expect(b.text, m).toContain(m); expect(p.text, m).not.toContain(m); }
    for (const m of [P.aufgabe, P.vereinbarung]) { expect(p.text, m).toContain(m); expect(b.text, m).not.toContain(m); }
    const pp = JSON.parse(p.text).punkte as { art: string; titel: string; frage: string }[];
    expect(pp.map(x => x.art).sort()).toEqual(['aufgabe', 'routine', 'vereinbarung']);
    // Routinen nur als Zahl, die Vereinbarung nie in der Frage an das Modell.
    expect(p.text).not.toContain(P.routine);
    expect(pp.find(x => x.art === 'vereinbarung')!.frage).not.toContain(P.vereinbarung);
    expect((JSON.parse(b.text).punkte as { art: string }[]).every(x => x.art !== 'routine' && x.art !== 'vereinbarung')).toBe(true);
    // Eine andere Person im Haushalt sieht annas eigene Aufgabe nicht in ihrer Runde.
    expect((await hole('runde', 'bernd', '?space=privat')).text).not.toContain(P.aufgabe);
  });

  it('Ticker: je Modus nur Ereignisse GENAU dieses Bereichs; mit ehrlichem Leerzustand', async () => {
    const b = JSON.parse((await hole('ticker', 'anna', '?space=business')).text) as { zeilen: { id: string }[]; leer: string };
    const p = JSON.parse((await hole('ticker', 'anna', '?space=privat')).text) as { zeilen: { id: string }[]; leer: string };
    expect(b.zeilen.map(z => z.id)).toEqual(['ev-modus-business']);
    expect(p.zeilen.map(z => z.id)).toEqual(['ev-modus-privat']);
    expect(p.leer).toBe(TICKER_LEER.privat);
    expect(b.leer).toBe(TICKER_LEER.business);
  });

  it('Laufende Aufträge: Business nur Business-Heads (mit Regeln), Privat nur Privat-Heads (ohne Regeln)', async () => {
    const b = await hole('laufend', 'anna', '?space=business'), p = await hole('laufend', 'anna', '?space=privat');
    expect(b.text).toContain(B.auftrag); expect(b.text).not.toContain(P.auftrag);
    expect(p.text).toContain(P.auftrag); expect(p.text).not.toContain(B.auftrag);
    expect(JSON.parse(p.text).regeln).toMatchObject({ anzahl: 0, aktiv: 0 });
    // Eine andere Person sieht annas Privat-Auftrag nicht.
    expect((await hole('laufend', 'bernd', '?space=privat')).text).not.toContain(P.auftrag);
  });

  it('Instrumente: Business leer (nichts Privates); Privat die fünf der Person — Erholung nur mit eigener Einwilligung', async () => {
    const b = JSON.parse((await hole('instrumente', 'anna', '?space=business')).text) as { modus: string; instrumente: unknown[] };
    expect(b).toMatchObject({ modus: 'business', instrumente: [] });
    const anna = JSON.parse((await hole('instrumente', 'anna', '?space=privat')).text) as { instrumente: PrivatInstrument[] };
    expect(anna.instrumente.map(i => i.id)).toEqual([...MODUS_INHALT.privat.instrumente]);
    const von = (l: PrivatInstrument[], id: string) => l.find(i => i.id === id)!;
    expect(von(anna.instrumente, 'erholung').anzeige).toMatch(/^\d+$/); // mit Einwilligung (a): die Zahl der Säule
    expect(von(anna.instrumente, 'routinen').anzeige).toBe('0 von 1'); // nur die Privat-Routine zählt
    expect(von(anna.instrumente, 'familie').anzeige).toBe('1 offen');
    expect(von(anna.instrumente, 'privat-score').luecke).not.toBe(PRIVAT_LUECKE.keinMitglied);
    // bernd: dieselben Werte liegen auf der Platte, aber OHNE seine Einwilligung gibt es keine Zahl — nur den Satz, was fehlt.
    const bernd = JSON.parse((await hole('instrumente', 'bernd', '?space=privat')).text) as { instrumente: PrivatInstrument[] };
    expect(von(bernd.instrumente, 'erholung')).toMatchObject({ anzeige: null, luecke: PRIVAT_LUECKE.erholungOhneEinwilligung });
    // Keine Texte in den Instrumenten: weder Aufgaben- noch Vereinbarungs- noch Routinen-Namen, und es gibt keinen Parameter für eine andere Person.
    const fuer = await hole('instrumente', 'bernd', '?space=privat&person=anna&fuer=anna');
    expect(von((JSON.parse(fuer.text) as { instrumente: PrivatInstrument[] }).instrumente, 'erholung').anzeige).toBeNull();
    expect(JSON.stringify(anna) + fuer.text).not.toMatch(/MODUSMARKE/);
  });

  it('Verdrahtung: die vier Routen filtern selbst (nicht mehr in ROUTEN_BEREICH), stehen im Register, prüfen Tor VOR Modus; Cockpit bleibt nur Business', () => {
    for (const r of ROUTEN) {
      expect(ROUTEN_BEREICH[`manni/${r}`], r).toBeUndefined();
      expect(routenBereich(`/api/manni/${r}`), r).toBeNull();
      expect(ROUTEN_REGISTER[`manni/${r}`]?.methoden.GET, r).toBe('haushalt');
      const q = readFileSync(`app/api/manni/${r}/route.ts`, 'utf8');
      expect(q, r).toContain("export const dynamic = 'force-dynamic'");
      expect(q.indexOf('imHaushaltDesInhabers(req)'), r).toBeGreaterThan(-1);
      expect(q.indexOf('imHaushaltDesInhabers(req)'), r).toBeLessThan(q.indexOf('modusDerAnfrage(req, zugang.person)'));
      expect(q, r).not.toMatch(/askText|askJson|askStream/);
      expect(q, r).not.toMatch(/export async function (POST|PUT|PATCH|DELETE)/);
    }
    expect(ROUTEN_BEREICH['manni/cockpit']).toBe('business');
    expect(ROUTEN_BEREICH['manni/hoeren']).toBe('business');
    const server = readFileSync('lib/manni/modus-server.ts', 'utf8');
    expect(server).toContain('sichtDerAnfrage(req)');
    expect(server).toContain('kontoSicht(person)');
    expect(server).not.toMatch(/jsonBegrenzt|req\.json\(|headers\.get/); // der Modus kommt nur aus `?space=`
  });
});
