// ─── Manni · Lebens-Überblick im Modus Privat (24.12.) — rein, Server UND Browser ──────────────────────────────────────────────────────
// Wunsch des Inhabers: „Manni soll mein ganzes Leben im Überblick haben.“ EIN Bild über sieben Lebensbereiche, je Bereich eine Ampel, eine Zahl
// mit ihrem Wort und was als Nächstes dran ist — darüber höchstens drei Handgriffe („Das Wichtigste jetzt“). Teil `woche`: was lief, was blieb
// liegen, was kommt. Gerechnet wird hier NUR aus Zahlen, Tagen und Kennungen, die lib/manni/leben-server.ts über die vorhandenen Leser holt —
// nie Titel, Namen, Beträge oder Text Dritter (darum braucht das Werkzeug keine Fremd-Quelle).
//
// Ampel (DESIGN_STANDARD › „Rot nur für echte Dringlichkeit“):
//   rot   NUR drohende Folge — eine KRITISCHE eigene Privat-Aufgabe ist überfällig · ein wichtiger Tag der Familie ist heute/morgen und noch
//         nicht vorbereitet. Sonst nie (Gesundheit, Haushalt, Ziele, Routinen, Termine sind ein Spiegel, keine Alarmanlage).
//   gelb  bald/liegt: überfällig (nicht kritisch), heute fällig, offene Routinen, Vereinbarung über der Zeit, Meilenstein überfällig, Luft knapp/im
//         Minus, Index unter 70.
//   grün  alles im Lot · grau = nichts zu sagen ODER nicht freigegeben/ausgeschaltet/kein Zugang/nicht geladen (nie eine Zahl).

import { WEG } from '@/lib/wege';

export const LEBEN_BEREICHE = ['gesundheit', 'routinen', 'familie', 'haushalt', 'ziele', 'termine', 'aufgaben'] as const;
export type LebenBereich = (typeof LEBEN_BEREICHE)[number];
export type LebenAmpel = 'rot' | 'gelb' | 'gruen' | 'grau';
export type LebenTeil = 'ueberblick' | 'woche';
export const LEBEN_TEILE: readonly LebenTeil[] = ['ueberblick', 'woche'];

export const LEBEN_GRENZEN = { handgriffe: 3, tage: 7 } as const;

/** Namen der Bereiche — feste Wörter (gehen in Bild und Text). */
export const LEBEN_NAME: Readonly<Record<LebenBereich, string>> = {
  gesundheit: 'Gesundheit & Körper',
  routinen: 'Routinen',
  familie: 'Familie & Partnerschaft',
  haushalt: 'Haushalt & Finanzen',
  ziele: 'Ziele & Meilensteine',
  termine: 'Termine der Woche',
  aufgaben: 'Aufgaben privat',
};

/** Wege je Bereich — NUR über `WEG`. */
export const LEBEN_WEG: Readonly<Record<LebenBereich, string>> = {
  gesundheit: WEG.gesundheit(),
  routinen: WEG.routinen(),
  familie: WEG.familie(),
  haushalt: WEG.privat(),
  ziele: WEG.jahr(),
  termine: WEG.kalender(),
  aufgaben: WEG.aufgaben({ space: 'privat' }),
};
/** Weg zur Einwilligung „An die KI geben“ bzw. zu den KI-Schaltern. */
export const LEBEN_WEG_EINWILLIGUNG = WEG.datenschutz('gesundheit');
export const LEBEN_WEG_KI = WEG.datenschutz('ki');

/** Feste Reihenfolge — bei gleicher Ampel entscheidet sie die Handgriffe (das Dringliche des Alltags zuerst). */
export const LEBEN_REIHE: readonly LebenBereich[] = ['aufgaben', 'familie', 'termine', 'routinen', 'haushalt', 'ziele', 'gesundheit'];
const AMPEL_RANG: Record<LebenAmpel, number> = { rot: 0, gelb: 1, gruen: 2, grau: 3 };

/** Warum ein Bereich nichts zeigt. */
export type LebenLuecke = 'gesperrt' | 'aus' | 'kein' | 'fehler';
export const LEBEN_LUECKE_SATZ: Readonly<Record<LebenLuecke, string>> = {
  gesperrt: 'nicht freigegeben — Einstellungen › Datenschutz › Gesundheit („An die KI geben“)',
  aus: 'für Manni ausgeschaltet — Einstellungen › Datenschutz › KI',
  kein: 'kein Zugang',
  fehler: 'gerade nicht geladen',
};

export type Quelle<T> = { z: 'ok'; w: T } | { z: LebenLuecke };

export interface GesundheitRoh { index: number | null; erholung: number | null }
export interface RoutinenRoh { faellig: number; erledigt: number; routinen: number; haken7: number | null }
export interface FamilieRoh { offen: number; ueberfaellig: number; naechsterTermin: string | null; tagInTagen: number | null; tagVorbereiten: number; datesWar: number; datesKommt: number }
export interface HaushaltRoh { gemessen: boolean; ampel: 'gruen' | 'gelb' | 'rot' | 'grau' }
export interface ZieleRoh { jahr: number; jahrSchnitt: number | null; msOffen: number; msUeberfaellig: number; msNaechster: string | null; msWoche: number }
export interface TermineRoh { woche: number; belegt: number; naechster: string | null; letzte7: number }
export interface AufgabenRoh { offen: number; ueberfaellig: number; heute: number; woche: number; kritischUeberfaellig: number; kritischId: string | null; erledigt7: number }

export interface LebenRoh {
  heute: string;
  gesundheit: Quelle<GesundheitRoh>;
  routinen: Quelle<RoutinenRoh>;
  familie: Quelle<FamilieRoh>;
  haushalt: Quelle<HaushaltRoh>;
  ziele: Quelle<ZieleRoh>;
  termine: Quelle<TermineRoh>;
  aufgaben: Quelle<AufgabenRoh>;
}

/** Was die eine Zahl misst — feste Kennungen (das Bild trägt nur sie, die Wörter stehen in `LEBEN_MASS_WORT`). */
export const LEBEN_MASSE = ['index', 'routinen_offen', 'routinen_heute', 'vereinbarungen', 'luft_plus', 'luft_knapp', 'luft_minus', 'schnitt', 'meilensteine', 'termine', 'ueberfaellig', 'heute', 'offen', 'leer', 'luecke'] as const;
export type LebenMass = (typeof LEBEN_MASSE)[number];
export const LEBEN_MASS_WORT: Readonly<Record<LebenMass, string>> = {
  index: 'von 100', routinen_offen: 'heute offen', routinen_heute: 'heute dran', vereinbarungen: 'offene Vereinbarungen',
  luft_plus: 'Luft im Plus', luft_knapp: 'Luft knapp', luft_minus: 'Luft im Minus', schnitt: '% der Jahresziele', meilensteine: 'offene Meilensteine',
  termine: 'Termine in 7 Tagen', ueberfaellig: 'überfällig', heute: 'heute fällig', offen: 'offen', leer: 'noch nichts da', luecke: 'nicht freigegeben',
};
/** Was als Nächstes dran ist — feste Kennungen für Handgriffe (Bild und Text). */
export const LEBEN_DRAN = ['kritisch', 'ueberfaellig', 'heute', 'routinen', 'tag', 'vereinbarung', 'meilenstein', 'luft', 'gesundheit'] as const;
export type LebenDran = (typeof LEBEN_DRAN)[number];
export const LEBEN_DRAN_WORT: Readonly<Record<LebenDran, string>> = {
  kritisch: 'kritische Aufgabe überfällig — zuerst erledigen', ueberfaellig: 'Überfälliges neu planen oder erledigen', heute: 'heute Fälliges erledigen',
  routinen: 'Routinen von heute abhaken', tag: 'wichtigen Tag vorbereiten', vereinbarung: 'Vereinbarung über der Zeit ansprechen',
  meilenstein: 'überfälligen Meilenstein neu planen', luft: 'Ausgaben des Monats ansehen', gesundheit: 'Erholung einplanen',
};

export interface LebenFeld {
  id: LebenBereich;
  ampel: LebenAmpel;
  /** Die eine Zahl (ganzzahlig) — null, wenn der Bereich nichts zeigt. */
  zahl: number | null;
  mass: LebenMass;
  /** Das Wort zur Zahl („überfällig“, „von 100“ …) bzw. der Satz der Lücke — für den Text an Manni. */
  wort: string;
  /** Was als Nächstes dran ist (eigene Worte, nur Tage/Zahlen) — für den Text an Manni. */
  naechstes: string;
  /** Handgriff-Kennung, nur bei rot/gelb. */
  dran: LebenDran | null;
  weg: string;
  luecke?: LebenLuecke;
}
export interface LebenHandgriff { bereich: LebenBereich; ampel: 'rot' | 'gelb'; dran: LebenDran; satz: string; weg: string }
export interface LebenLage { heute: string; felder: LebenFeld[]; handgriffe: LebenHandgriff[]; weitere: number }

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const tagNr = (t: string) => Date.parse(`${t.slice(0, 10)}T12:00:00Z`);
/** „heute“ · „morgen“ · „Mi 14.01.“ — aus einem Tag bzw. Zeitstempel (Berliner Wandzeit), mit Uhrzeit wenn vorhanden. */
export function tagWort(iso: string, heute: string): string {
  const t = iso.slice(0, 10);
  const d = Math.round((tagNr(t) - tagNr(heute)) / 86_400_000);
  const zeit = /T\d{2}:\d{2}/.test(iso) && iso.slice(11, 16) !== '00:00' ? ` ${iso.slice(11, 16)}` : '';
  if (d === 0) return `heute${zeit}`;
  if (d === 1) return `morgen${zeit}`;
  const wt = WT[new Date(`${t}T12:00:00Z`).getUTCDay()];
  return `${wt} ${t.slice(8, 10)}.${t.slice(5, 7)}.${zeit}`;
}
const n = (x: number, eins: string, mehr: string) => `${x} ${x === 1 ? eins : mehr}`;
const ganz = (x: number | null | undefined): number | null => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : null);

function luecke(id: LebenBereich, l: LebenLuecke): LebenFeld {
  const weg = l === 'gesperrt' ? LEBEN_WEG_EINWILLIGUNG : l === 'aus' ? LEBEN_WEG_KI : LEBEN_WEG[id];
  return { id, ampel: 'grau', zahl: null, mass: 'luecke', wort: LEBEN_LUECKE_SATZ[l], naechstes: '', dran: null, weg, luecke: l };
}

type Teil = Pick<LebenFeld, 'ampel' | 'zahl' | 'mass' | 'wort' | 'naechstes' | 'dran'>;

/** Rein (getestet): EIN Feld je Bereich — Ampel, Zahl, Wort, Nächstes. */
export function lebenFeld(id: LebenBereich, roh: LebenRoh): LebenFeld {
  const q = roh[id];
  if (q.z !== 'ok') return luecke(id, q.z);
  const t = feldTeil(id, q.w, roh.heute);
  // Ein Handgriff nur bei rot/gelb — die Kennung hängt am Feld, damit Bild und Text dasselbe sagen.
  return { id, ...t, dran: t.ampel === 'rot' || t.ampel === 'gelb' ? t.dran : null, weg: LEBEN_WEG[id] };
}

function feldTeil(id: LebenBereich, w: unknown, heute: string): Teil {
  switch (id) {
    case 'gesundheit': {
      const g = w as GesundheitRoh;
      const i = ganz(g.index);
      if (i === null) return { ampel: 'grau', zahl: null, mass: 'leer', wort: 'noch keine Werte', naechstes: 'Werte eintragen oder WHOOP verbinden', dran: null };
      const er = ganz(g.erholung);
      return { ampel: i >= 70 ? 'gruen' : 'gelb', zahl: i, mass: 'index', wort: 'von 100 im Gesundheits-Index', naechstes: er !== null && er < 60 ? `Erholung bei ${er} von 100 — heute ruhiger planen` : 'Erholung im Blick behalten', dran: 'gesundheit' };
    }
    case 'routinen': {
      const r = w as RoutinenRoh;
      if (!r.faellig) return { ampel: 'grau', zahl: 0, mass: 'routinen_heute', wort: 'heute dran', naechstes: r.routinen ? 'heute ist keine Routine dran' : 'noch keine Privat-Routinen', dran: null };
      const offen = Math.max(0, r.faellig - r.erledigt);
      return { ampel: offen ? 'gelb' : 'gruen', zahl: offen, mass: 'routinen_offen', wort: `von ${r.faellig} heute offen`, naechstes: offen ? n(offen, 'Routine abhaken', 'Routinen abhaken') : 'alle Routinen von heute geschafft', dran: 'routinen' };
    }
    case 'familie': {
      const f = w as FamilieRoh;
      const tagDran = f.tagInTagen !== null && f.tagVorbereiten > 0;
      const rot = tagDran && (f.tagInTagen as number) <= 1;
      const ampel: LebenAmpel = rot ? 'rot' : (tagDran || f.ueberfaellig > 0) ? 'gelb' : (f.offen || f.naechsterTermin) ? 'gruen' : 'grau';
      const naechstes = tagDran
        ? `wichtiger Tag ${f.tagInTagen === 0 ? 'heute' : f.tagInTagen === 1 ? 'morgen' : `in ${f.tagInTagen} Tagen`} — noch vorbereiten`
        : f.ueberfaellig ? n(f.ueberfaellig, 'Vereinbarung über der Zeit', 'Vereinbarungen über der Zeit')
          : f.naechsterTermin ? `nächstes Date oder Gespräch ${tagWort(f.naechsterTermin, heute)}` : 'nichts geplant — vielleicht ein Date?';
      return { ampel, zahl: f.offen, mass: 'vereinbarungen', wort: f.offen === 1 ? 'offene Vereinbarung' : 'offene Vereinbarungen', naechstes, dran: tagDran ? 'tag' : 'vereinbarung' };
    }
    case 'haushalt': {
      const h = w as HaushaltRoh;
      if (!h.gemessen || h.ampel === 'grau') return { ampel: 'grau', zahl: null, mass: 'leer', wort: 'Luft pro Monat noch nicht messbar', naechstes: 'Einnahmen und feste Kosten eintragen', dran: null };
      // Bewusst nie Rot: eine knappe Luft ist kein Notfall — und nie ein Betrag (der steht auf der Seite).
      const mass: LebenMass = h.ampel === 'gruen' ? 'luft_plus' : h.ampel === 'gelb' ? 'luft_knapp' : 'luft_minus';
      return { ampel: h.ampel === 'gruen' ? 'gruen' : 'gelb', zahl: null, mass, wort: `Luft pro Monat ${LEBEN_MASS_WORT[mass].replace('Luft ', '')}`, naechstes: h.ampel === 'gruen' ? 'Rücklage im Blick behalten' : 'Ausgaben des Monats ansehen', dran: 'luft' };
    }
    case 'ziele': {
      const z = w as ZieleRoh;
      if (!z.jahr && !z.msOffen) return { ampel: 'grau', zahl: null, mass: 'leer', wort: 'noch keine Privat-Ziele', naechstes: 'ein Jahresziel festlegen', dran: null };
      const ampel: LebenAmpel = z.msUeberfaellig ? 'gelb' : 'gruen';
      const naechstes = z.msUeberfaellig ? n(z.msUeberfaellig, 'Meilenstein überfällig', 'Meilensteine überfällig')
        : z.msNaechster ? `nächster Meilenstein ${tagWort(z.msNaechster, heute)}` : 'Meilenstein zum nächsten Schritt anlegen';
      const s = ganz(z.jahrSchnitt);
      return s !== null
        ? { ampel, zahl: s, mass: 'schnitt', wort: `% im Schnitt über ${n(z.jahr, 'Jahresziel', 'Jahresziele')}`, naechstes, dran: 'meilenstein' }
        : { ampel, zahl: z.msOffen, mass: 'meilensteine', wort: z.msOffen === 1 ? 'offener Meilenstein' : 'offene Meilensteine', naechstes, dran: 'meilenstein' };
    }
    case 'termine': {
      const t = w as TermineRoh;
      const naechstes = t.naechster ? `nächster ${tagWort(t.naechster, heute)}` : 'die Woche ist frei';
      return { ampel: t.woche ? 'gruen' : 'grau', zahl: t.woche, mass: 'termine', wort: `${t.woche === 1 ? 'Termin' : 'Termine'} in ${LEBEN_GRENZEN.tage} Tagen${t.belegt ? ` · ${t.belegt} belegt` : ''}`, naechstes, dran: null };
    }
    case 'aufgaben': {
      const a = w as AufgabenRoh;
      const ampel: LebenAmpel = a.kritischUeberfaellig ? 'rot' : (a.ueberfaellig || a.heute) ? 'gelb' : a.offen ? 'gruen' : 'grau';
      if (a.ueberfaellig) {
        return { ampel, zahl: a.ueberfaellig, mass: 'ueberfaellig', wort: 'überfällig', naechstes: a.kritischUeberfaellig ? `zuerst die kritische${a.kritischId ? ` (Kennung ${a.kritischId})` : ''}` : (a.heute ? `dazu ${a.heute} heute fällig` : 'neu planen oder erledigen'), dran: a.kritischUeberfaellig ? 'kritisch' : 'ueberfaellig' };
      }
      if (a.heute) return { ampel, zahl: a.heute, mass: 'heute', wort: 'heute fällig', naechstes: a.woche ? `${a.woche} weitere bis in ${LEBEN_GRENZEN.tage} Tagen` : 'danach ist die Woche frei', dran: 'heute' };
      return { ampel, zahl: a.offen, mass: 'offen', wort: a.offen === 1 ? 'offene Aufgabe' : 'offene Aufgaben', naechstes: a.woche ? `${a.woche} fällig in ${LEBEN_GRENZEN.tage} Tagen` : 'nichts drängt', dran: null };
    }
  }
}

/** Rein (getestet): der Handgriff eines Felds — nur für rot/gelb, in eigenen Worten. */
function handgriff(f: LebenFeld): LebenHandgriff | null {
  if ((f.ampel !== 'rot' && f.ampel !== 'gelb') || !f.dran) return null;
  return { bereich: f.id, ampel: f.ampel, dran: f.dran, satz: `${LEBEN_NAME[f.id]}: ${f.naechstes || f.wort}`, weg: f.weg };
}

/** Rein (getestet): die ganze Lage — sieben Felder in fester Reihenfolge, höchstens drei Handgriffe (rot vor gelb, dann `LEBEN_REIHE`). */
export function lebenLage(roh: LebenRoh): LebenLage {
  const felder = LEBEN_BEREICHE.map(id => lebenFeld(id, roh));
  const alle = felder
    .map(handgriff).filter((h): h is LebenHandgriff => !!h)
    .sort((a, b) => AMPEL_RANG[a.ampel] - AMPEL_RANG[b.ampel] || LEBEN_REIHE.indexOf(a.bereich) - LEBEN_REIHE.indexOf(b.bereich));
  return { heute: roh.heute, felder, handgriffe: alle.slice(0, LEBEN_GRENZEN.handgriffe), weitere: Math.max(0, alle.length - LEBEN_GRENZEN.handgriffe) };
}

export interface LebenWoche { lief: string[]; liegen: string[]; kommt: string[] }

/** Rein (getestet): Wochenrückblick Privat aus denselben Zahlen — was lief, was blieb liegen, was kommt. Lücken stehen als eigene Zeile. */
export function lebenWoche(roh: LebenRoh): LebenWoche {
  const lief: string[] = []; const liegen: string[] = []; const kommt: string[] = [];
  const fehlt: string[] = [];
  const ok = <K extends LebenBereich>(id: K) => { const q = roh[id]; if (q.z !== 'ok') { fehlt.push(`${LEBEN_NAME[id]}: ${LEBEN_LUECKE_SATZ[q.z]}`); return null; } return q.w as LebenRoh[K] extends Quelle<infer T> ? T : never; };
  const a = ok('aufgaben');
  if (a) {
    if (a.erledigt7) lief.push(`${n(a.erledigt7, 'Privat-Aufgabe', 'Privat-Aufgaben')} erledigt`);
    if (a.ueberfaellig) liegen.push(`${n(a.ueberfaellig, 'Aufgabe', 'Aufgaben')} überfällig${a.kritischUeberfaellig ? ` (davon ${a.kritischUeberfaellig} kritisch)` : ''}`);
    if (a.heute + a.woche) kommt.push(`${n(a.heute + a.woche, 'Aufgabe', 'Aufgaben')} fällig in ${LEBEN_GRENZEN.tage} Tagen`);
  }
  const r = ok('routinen');
  if (r && r.routinen) {
    if (r.haken7 !== null) lief.push(`${n(r.haken7, 'Routinen-Haken', 'Routinen-Haken')} über ${n(r.routinen, 'Routine', 'Routinen')} in ${LEBEN_GRENZEN.tage} Tagen`);
    const offen = Math.max(0, r.faellig - r.erledigt);
    if (offen) liegen.push(`${n(offen, 'Routine', 'Routinen')} heute noch offen`);
  }
  const f = ok('familie');
  if (f) {
    if (f.datesWar) lief.push(`${n(f.datesWar, 'Date', 'Dates')} zusammen`);
    if (f.offen) liegen.push(`${n(f.offen, 'offene Vereinbarung', 'offene Vereinbarungen')}${f.ueberfaellig ? ` (${f.ueberfaellig} über der Zeit)` : ''}`);
    if (f.datesKommt) kommt.push(`${n(f.datesKommt, 'Date', 'Dates')} geplant`);
    if (f.tagInTagen !== null && f.tagInTagen <= LEBEN_GRENZEN.tage) kommt.push(`ein wichtiger Tag ${f.tagInTagen === 0 ? 'heute' : f.tagInTagen === 1 ? 'morgen' : `in ${f.tagInTagen} Tagen`}${f.tagVorbereiten ? ' — noch vorbereiten' : ''}`);
  }
  const t = ok('termine');
  if (t) {
    if (t.letzte7) lief.push(`${n(t.letzte7, 'Termin', 'Termine')} wahrgenommen`);
    if (t.woche) kommt.push(`${n(t.woche, 'Termin', 'Termine')}${t.naechster ? `, der nächste ${tagWort(t.naechster, roh.heute)}` : ''}`);
  }
  const z = ok('ziele');
  if (z) {
    if (z.msUeberfaellig) liegen.push(n(z.msUeberfaellig, 'Meilenstein überfällig', 'Meilensteine überfällig'));
    if (z.msWoche) kommt.push(`${n(z.msWoche, 'Meilenstein', 'Meilensteine')} fällig in ${LEBEN_GRENZEN.tage} Tagen`);
  }
  const g = ok('gesundheit');
  if (g && ganz(g.index) !== null) lief.push(`Gesundheits-Index bei ${ganz(g.index)} von 100`);
  ok('haushalt');
  return { lief, liegen: [...liegen, ...fehlt], kommt };
}

/**
 * Rein (getestet): die KI-Kategorien des Ergebnisses — NUR, was wirklich drinsteht (ein Bereich mit Lücke trägt keine Werte).
 * Die Werkzeug-Kategorie `aufgaben` (Einordnung) steht immer; hier kommen die weiteren dazu.
 */
export function lebenKategorien(roh: LebenRoh): ('aufgaben' | 'kalender' | 'familie' | 'finanzen-privat' | 'gesundheit')[] {
  const k: ('aufgaben' | 'kalender' | 'familie' | 'finanzen-privat' | 'gesundheit')[] = ['aufgaben'];
  if (roh.termine.z === 'ok') k.push('kalender');
  if (roh.familie.z === 'ok') k.push('familie');
  if (roh.haushalt.z === 'ok') k.push('finanzen-privat');
  if (roh.gesundheit.z === 'ok' || roh.routinen.z === 'ok') k.push('gesundheit');
  return k;
}

/** Rein (getestet): der Text an Manni — nur Zahlen, Tage, feste Wörter, Kennungen. */
export function lebenText(roh: LebenRoh, teil: LebenTeil): string {
  if (teil === 'woche') {
    const w = lebenWoche(roh);
    const block = (titel: string, l: string[]) => [`${titel}:`, ...(l.length ? l.map(x => `- ${x}`) : ['- nichts'])];
    return [`Wochenrückblick Privat (letzte ${LEBEN_GRENZEN.tage} Tage, Stand ${roh.heute}):`, ...block('Was lief', w.lief), ...block('Was blieb liegen', w.liegen), ...block('Was kommt', w.kommt),
      'Nenne zuerst das eine, was liegen blieb und jetzt am meisten bringt. Kein Urteil über die Woche.'].join('\n');
  }
  const l = lebenLage(roh);
  const zeile = (f: LebenFeld) => `- ${LEBEN_NAME[f.id]} [${f.ampel}]: ${f.zahl !== null ? `${f.zahl} ${f.wort}` : f.wort}${f.naechstes ? ` · als Nächstes: ${f.naechstes}` : ''}`;
  return [`Lebens-Überblick Privat (Stand ${roh.heute}) — Ampel je Bereich, rot nur bei echter Dringlichkeit:`,
    'Das Wichtigste jetzt:', ...(l.handgriffe.length ? l.handgriffe.map((h, i) => `${i + 1}. ${h.satz}`) : ['- nichts drängt']),
    ...(l.weitere ? [`(+${l.weitere} weitere)`] : []),
    'Bereiche:', ...l.felder.map(zeile),
    'Die Einzelheiten liest du über routinen_lage · familie_lage · haushalt_stand · planung_lage · termine_lesen · aufgaben_lage · gesundheits_index.'].join('\n');
}
