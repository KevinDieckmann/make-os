// ─── Antwort-Bild „Lebensrad“ (24.12.) — rein, Server UND Browser ───────────────────────────────────────────────────────────────────────
// Geliefert NUR von `leben_lage` (lib/manni/leben-server.ts, Modus Privat). Ein Ring aus sieben Segmenten (je Lebensbereich Ampel + Zahl mit festem
// Wort) und darunter höchstens drei Handgriffe. Regeln wie lib/manni/antwort-bild.ts: EINE Prüfstelle `lebenBildAus` — unbekannte Felder und Werte
// fallen weg, ein Verstoß an einer Pflichtstelle → kein Bild. Im Bild stehen NUR Kennungen aus festen Listen und ganze Zahlen — nie ein Titel, Name,
// Betrag oder Text. Wörter, Wege, Winkel und Töne rechnen die Helfer hier; der Zeichner (components/os/manni/AntwortBildLeben.tsx) rechnet nichts.

import {
  LEBEN_BEREICHE, LEBEN_DRAN, LEBEN_DRAN_WORT, LEBEN_GRENZEN, LEBEN_MASSE, LEBEN_MASS_WORT, LEBEN_NAME, LEBEN_WEG, LEBEN_WEG_EINWILLIGUNG, LEBEN_WEG_KI, LEBEN_LUECKE_SATZ,
  type LebenAmpel, type LebenBereich, type LebenDran, type LebenLage, type LebenLuecke, type LebenMass,
} from './leben';

export const LEBEN_BILD_ARTEN = ['lebensrad'] as const;
export type LebenBildArt = (typeof LEBEN_BILD_ARTEN)[number];
export const LEBEN_BILD_TITEL = 'Dein Leben im Überblick';
const AMPELN: readonly LebenAmpel[] = ['rot', 'gelb', 'gruen', 'grau'];
const LUECKEN: readonly LebenLuecke[] = ['gesperrt', 'aus', 'kein', 'fehler'];
const ZAHL_MAX = 100_000;

export interface LebenradSegment { id: LebenBereich; ampel: LebenAmpel; zahl: number | null; mass: LebenMass; luecke?: LebenLuecke }
export interface LebenradGriff { bereich: LebenBereich; ampel: 'rot' | 'gelb'; dran: LebenDran }
export interface LebenradBild { art: 'lebensrad'; tag: string; segmente: LebenradSegment[]; handgriffe: LebenradGriff[]; weitere: number }

const TAG = /^\d{4}-\d{2}-\d{2}$/;
const istObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const aus = <T extends string>(liste: readonly T[], x: unknown): T | null => (typeof x === 'string' && (liste as readonly string[]).includes(x) ? x as T : null);
const ganz = (x: unknown, max: number): number | null => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max ? x : null);

/** Rein (getestet): das Bild aus der Lage — nur Kennungen und Zahlen. */
export function lebenradBild(l: LebenLage): LebenradBild {
  return {
    art: 'lebensrad',
    tag: l.heute,
    segmente: l.felder.map(f => ({ id: f.id, ampel: f.ampel, zahl: f.zahl, mass: f.mass, ...(f.luecke ? { luecke: f.luecke } : {}) })),
    handgriffe: l.handgriffe.map(h => ({ bereich: h.bereich, ampel: h.ampel, dran: h.dran })),
    weitere: l.weitere,
  };
}

/** DIE Prüfstelle des Lebensrads (Route UND Browser). Genau sieben Segmente in fester Reihenfolge, sonst kein Bild. */
export function lebenBildAus(x: unknown): LebenradBild | null {
  if (!istObj(x) || x.art !== 'lebensrad' || typeof x.tag !== 'string' || !TAG.test(x.tag)) return null;
  if (!Array.isArray(x.segmente) || x.segmente.length !== LEBEN_BEREICHE.length) return null;
  const segmente: LebenradSegment[] = [];
  for (let i = 0; i < LEBEN_BEREICHE.length; i++) {
    const s = x.segmente[i];
    if (!istObj(s) || s.id !== LEBEN_BEREICHE[i]) return null;
    const ampel = aus(AMPELN, s.ampel); const mass = aus(LEBEN_MASSE, s.mass);
    if (!ampel || !mass) return null;
    const zahl = s.zahl === null ? null : ganz(s.zahl, ZAHL_MAX);
    if (zahl === null && s.zahl !== null) return null;
    const luecke = s.luecke === undefined ? undefined : aus(LUECKEN, s.luecke) ?? undefined;
    // Eine Lücke trägt nie eine Zahl und ist immer grau.
    if (luecke && (zahl !== null || ampel !== 'grau')) return null;
    segmente.push({ id: LEBEN_BEREICHE[i], ampel, zahl, mass, ...(luecke ? { luecke } : {}) });
  }
  const handgriffe: LebenradGriff[] = [];
  for (const h of Array.isArray(x.handgriffe) ? x.handgriffe : []) {
    if (handgriffe.length >= LEBEN_GRENZEN.handgriffe) break;
    if (!istObj(h)) continue;
    const bereich = aus(LEBEN_BEREICHE, h.bereich); const ampel = aus(['rot', 'gelb'] as const, h.ampel); const dran = aus(LEBEN_DRAN, h.dran);
    if (bereich && ampel && dran) handgriffe.push({ bereich, ampel, dran });
  }
  return { art: 'lebensrad', tag: x.tag, segmente, handgriffe, weitere: ganz(x.weitere, 99) ?? 0 };
}

export type LebenTon = 'gut' | 'achtung' | 'kritisch' | 'neutral';
const TON: Record<LebenAmpel, LebenTon> = { rot: 'kritisch', gelb: 'achtung', gruen: 'gut', grau: 'neutral' };

export interface LebenradTeil {
  id: LebenBereich; name: string; ton: LebenTon;
  /** Winkel in Grad (0 = oben, im Uhrzeigersinn) — Anfang und Ende des Segments, mit kleiner Fuge. */
  von: number; bis: number;
  /** „3 überfällig“ bzw. „Luft im Plus“ bzw. der Satz der Lücke. */
  text: string; weg: string;
}

/** Rein (getestet): die Segmente zum Zeichnen — gleiche Größe je Bereich (das Rad zeigt Balance, nicht Gewicht). */
export function lebenradTeile(b: LebenradBild): LebenradTeil[] {
  const schritt = 360 / b.segmente.length;
  const fuge = 3;
  return b.segmente.map((s, i) => ({
    id: s.id, name: LEBEN_NAME[s.id], ton: TON[s.ampel],
    von: i * schritt + fuge / 2, bis: (i + 1) * schritt - fuge / 2,
    text: s.luecke ? LEBEN_LUECKE_SATZ[s.luecke].split(' — ')[0] : s.zahl !== null ? `${s.zahl} ${LEBEN_MASS_WORT[s.mass]}` : LEBEN_MASS_WORT[s.mass],
    weg: s.luecke === 'gesperrt' ? LEBEN_WEG_EINWILLIGUNG : s.luecke === 'aus' ? LEBEN_WEG_KI : LEBEN_WEG[s.id],
  }));
}

/** Rein (getestet): die Handgriffe zum Zeichnen. */
export function lebenradGriffe(b: LebenradBild): { nr: number; bereich: string; text: string; ton: LebenTon; weg: string }[] {
  return b.handgriffe.map((h, i) => ({ nr: i + 1, bereich: LEBEN_NAME[h.bereich], text: LEBEN_DRAN_WORT[h.dran], ton: TON[h.ampel], weg: LEBEN_WEG[h.bereich] }));
}

/** Rein: die Zählung in der Mitte — wie viele Bereiche im Lot, wie viele brauchen etwas. */
export function lebenradMitte(b: LebenradBild): { gut: number; achtung: number; kritisch: number } {
  return {
    gut: b.segmente.filter(s => s.ampel === 'gruen').length,
    achtung: b.segmente.filter(s => s.ampel === 'gelb').length,
    kritisch: b.segmente.filter(s => s.ampel === 'rot').length,
  };
}

export function lebenBildZiel(b: LebenradBild): { href: string; titel: string } {
  const erster = b.handgriffe[0];
  return erster ? { href: LEBEN_WEG[erster.bereich], titel: LEBEN_NAME[erster.bereich] } : { href: LEBEN_WEG.aufgaben, titel: LEBEN_NAME.aufgaben };
}
export const lebenBildTitel = (_b: LebenradBild): string => LEBEN_BILD_TITEL;
export function lebenBildSatz(b: LebenradBild): string {
  const m = lebenradMitte(b);
  const dran = m.kritisch + m.achtung;
  return dran ? `${m.gut} von ${b.segmente.length} Bereichen im Lot · ${dran} brauchen etwas${m.kritisch ? ` (${m.kritisch} dringend)` : ''}` : `${m.gut} von ${b.segmente.length} Bereichen im Lot`;
}
