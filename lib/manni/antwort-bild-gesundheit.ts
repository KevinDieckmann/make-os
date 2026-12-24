// ─── Antwort-Bilder für die eigene Gesundheit (24.12.) — rein, Server UND Browser ───────────────────────────────────────────────────
// Drei Bilder im Modus Privat, geliefert NUR von `gesundheit_lage` (lib/manni/gesundheit-werkzeuge.ts — Art. 9, Einwilligung (b) der Person selbst):
//   gesundheitsplan   Reha/Wiedereinstieg als Stufen-Leiste, Gesundheitsziel als Pfad mit Datum — Lage je Stufe, nächster Check-in, abgestimmt ja/nein
//   raster            Routinen der Woche: je Routine sieben Tage (erledigt · offen · frei · kommt) und die Serie
//   gesundheit-woche  Wie geht es mir diese Woche: je Tag Schlaf (h), Recovery (%), Strain, Routinen erledigt/fällig, Erholung (Min.)
//   koerper           Körperwerte der letzten 30 Tage (WHOOP-Spiegel bzw. eigene Vitalwerte): je Größe Verlaufslinie + eigene Grundlinie (24.12.)
//   tagesform         Tagesform heute: Recovery, Schlaf gegen Bedarf, Strain gestern — je gegen die eigene Grundlinie, Stufe ruhig · normal · kräftig
//   reha-woche        Reha-Woche (24.12.): Übungen je Tag gegen das Soll, Check-ins (Befinden/Belastbarkeit), Stufe n von m, nächster Termin, Rezept-Rest,
//                     Erinnerungen an/aus — Rot nur für Überfälliges (Check-in vorbei, Termin vorbei ohne Haken)
//   wirkung           „Was hing mit meiner Erholung zusammen?“ (24.12.): je eigenes Ja/Nein-Verhalten Recovery am Morgen danach an Ja- gegen Nein-Tage,
//                     ab 5/5 Tagen, feste Schwellen (lib/gesundheit/wirkung.ts) — Zusammenhang, keine Ursache; nie Rot, nie ein Rat
//   jahr              Jahres-Raster (24.12.): 364 Felder (52 Wochen), Einheiten je Tag bzw. Recovery — Pausen ruhig grau, nie Rot, keine Serie
// Regeln wie lib/manni/antwort-bild.ts: Prüfstelle `gesundheitBildAus` (unbekannte Felder fallen weg), Texte nur aus festen Listen, KEINE Titel, Namen
// oder Notizen — Stufen heißen im Bild „Stufe 1 …“, Routinen „Routine 1 …“; die Namen stehen nur in der Antwort an die Person selbst. Ohne Werte: Leerbild
// mit dem Weg zum Eintragen. Rot nur für Überfälliges (Stufe vorbei, Check-in vorbei). Nie in Telegram (die Route gibt Bilder dort nicht weiter).

import { WIRKUNG, WIRKUNG_KLASSEN, WIRKUNG_KLASSE_WORT, WIRKUNG_SATZ, VERHALTEN_ARTEN, JAHR, jahrStufe, tagPlus as wTagPlus, type WirkungKlasse, type VerhaltenArt, type WirkungListe, type JahrDaten } from '@/lib/gesundheit/wirkung';
import { ERHOLUNG_ARTEN, erholungArtName, type ErholungArt } from '@/lib/gesundheit/erholung';
import { KOERPER, KOERPER_GROESSEN, KOERPER_GROESSE, TAGESFORM_STUFEN, TAGESFORM_WORT, LAGE_WORT, tagPlus as kTagPlus, wertMitEinheit, type KoerperGroesse, type Lage, type Trend, type TagesformStufe, type GroesseLage, type Tagesform } from './koerper-lage';

export const GESUNDHEIT_BILD_ARTEN = ['gesundheitsplan', 'raster', 'gesundheit-woche', 'koerper', 'tagesform', 'reha-woche', 'wirkung', 'jahr'] as const;
export type GesundheitBildArt = (typeof GESUNDHEIT_BILD_ARTEN)[number];

export const GESUNDHEIT_BILD_GRENZEN = { stufen: 12, routinen: 8, tage: 7, streak: 3650, minuten: 1440, schlaf: 24, rezept: 4 } as const;

export const GESUNDHEIT_BILD_TITEL: Readonly<Record<GesundheitBildArt, string>> = {
  gesundheitsplan: 'Gesundheitsplan',
  raster: 'Routinen dieser Woche',
  'gesundheit-woche': 'Wie geht es mir diese Woche?',
  koerper: 'Körperwerte · 30 Tage',
  tagesform: 'Tagesform heute',
  'reha-woche': 'Reha-Woche',
  wirkung: 'Was hing mit meiner Erholung zusammen?',
  jahr: 'Übungen & Training · 52 Wochen',
};

export const PLAN_ART_BILD: Readonly<Record<string, string>> = { reha: 'Reha', wiedereinstieg: 'Wiedereinstieg', ziel: 'Gesundheitsziel' };
export const STUFE_LAGE_WORT: Readonly<Record<string, string>> = { erledigt: 'geschafft', aktuell: 'dran', offen: 'kommt', ueberfaellig: 'überfällig' };
export const RASTER_WORT: Readonly<Record<string, string>> = { erledigt: 'erledigt', offen: 'offen', frei: 'nicht dran', kommt: 'kommt noch' };
const RASTER_ZUSTAENDE = Object.keys(RASTER_WORT);

export interface GesundheitsplanBild {
  art: 'gesundheitsplan';
  plan: string;
  planArt: 'reha' | 'wiedereinstieg' | 'ziel';
  stufen: { id: string; lage: 'erledigt' | 'aktuell' | 'offen' | 'ueberfaellig'; bis?: string }[];
  checkin?: string;
  checkinUeberfaellig: boolean;
  abgestimmt: boolean;
  weitere: number;
}
export interface RasterBild {
  art: 'raster';
  /** Montag der Woche. */
  von: string;
  heute: string;
  routinen: { id: string; tage: ('erledigt' | 'offen' | 'frei' | 'kommt')[]; streak: number }[];
  weitere: number;
}
export interface WocheTag { tag: string; schlaf?: number; recovery?: number; strain?: number; routinen: number; faellig: number; erholung: number }
export interface GesundheitWocheBild { art: 'gesundheit-woche'; von: string; heute: string; tage: WocheTag[] }
export interface KoerperLinie { g: KoerperGroesse; werte: (number | null)[]; mittel: number | null; lage: Lage | null; trend: Trend | null }
export interface KoerperBild {
  art: 'koerper';
  /** Erster Tag des Fensters (30 Tage bis heute). */
  von: string;
  heute: string;
  quelle: 'whoop' | 'eigene';
  groessen: KoerperLinie[];
  schuld?: { naechte: number; stunden: number };
  trainings: { anzahl: number; minuten: number };
}
export interface TagesformBild {
  art: 'tagesform';
  tag: string;
  stufe: TagesformStufe | null;
  recovery?: number; recMittel?: number;
  schlaf?: number; bedarf?: number; schlafMittel?: number;
  strain?: number; strainMittel?: number;
}
/** Reha-Woche (24.12.) — nur Zahlen, Tage, Kennungen und Ja/Nein; nie Titel, Behandlungsart oder Notizen. */
export interface RehaWocheBild {
  art: 'reha-woche';
  von: string;
  heute: string;
  /** Mo–So: erledigte Übungen gegen Programme mit festem Tag. */
  tage: { tag: string; ist: number; soll: number }[];
  woche: { ist: number; soll: number };
  plan?: { id: string; stufe: number | null; stufen: number; checkins: { tag: string; befinden?: number; belastbar?: number }[]; checkin?: string; checkinUeberfaellig: boolean };
  termin?: { tag: string; uhr?: string };
  termineVorbei: number;
  rezept: { id: string; offen: number; geplant: number }[];
  erinnerungen: { uebungen: boolean; checkin: boolean; termin: boolean };
  /** Wochen in Folge geschafft (nur gezählt). */
  serie?: { wochen: number; laufend: boolean };
  /** Eigene Angaben (24.12.): Schmerz-Mittel der Woche mit Anzahl, offener Schub (Beginn, Stärke) — nur Zahlen. */
  schmerz?: { mittel: number; n: number };
  schub?: { offen: number; seit: string; staerke: number };
}
/** Wirkungs-Liste (24.12.) — nur Zahlen, feste Wörter; Routinen heißen „Routine 1 …“ in der Reihenfolge der Antwort, nie mit Namen. */
export interface WirkungBildZeile { art: VerhaltenArt; nr: number; erholung?: ErholungArt; ja: number; nein: number; mittelJa: number; mittelNein: number; klasse: WirkungKlasse }
export interface WirkungBild { art: 'wirkung'; von: string; bis: string; tage: number; zeilen: WirkungBildZeile[]; zuWenig: number; weitere: number }
/** Jahres-Raster (24.12.) — 364 Felder ab einem Montag; `null` = nach heute bzw. kein Wert. */
export interface JahrBild { art: 'jahr'; von: string; heute: string; einheiten: (number | null)[]; recovery: (number | null)[] }
export type GesundheitBild = GesundheitsplanBild | RasterBild | GesundheitWocheBild | KoerperBild | TagesformBild | RehaWocheBild | WirkungBild | JahrBild;

const TAG = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:~-]{0,89}$/;
const istObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const ganz = (x: unknown, max: number): number | null => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max ? x : null);
const dezimal = (x: unknown, max: number): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max ? Math.round(x * 10) / 10 : null);

/** DIE Prüfstelle der Gesundheitsbilder (aufgerufen aus `antwortBildAus`). Verstoß an einer Pflichtstelle → null (kein Bild). */
export function gesundheitBildAus(x: unknown): GesundheitBild | null {
  if (!istObj(x) || !GESUNDHEIT_BILD_ARTEN.includes(x.art as GesundheitBildArt)) return null;
  switch (x.art as GesundheitBildArt) {
    case 'gesundheitsplan': {
      if (typeof x.plan !== 'string' || !ID.test(x.plan) || !PLAN_ART_BILD[String(x.planArt)] || !Array.isArray(x.stufen) || x.stufen.length > GESUNDHEIT_BILD_GRENZEN.stufen) return null;
      const weitere = ganz(x.weitere ?? 0, 1000);
      if (weitere === null || (x.checkin !== undefined && (typeof x.checkin !== 'string' || !TAG.test(x.checkin)))) return null;
      const stufen: GesundheitsplanBild['stufen'] = [];
      for (const s of x.stufen) {
        if (!istObj(s) || typeof s.id !== 'string' || !ID.test(s.id) || !STUFE_LAGE_WORT[String(s.lage)]) return null;
        if (s.bis !== undefined && (typeof s.bis !== 'string' || !TAG.test(s.bis))) return null;
        stufen.push({ id: s.id, lage: s.lage as GesundheitsplanBild['stufen'][number]['lage'], ...(typeof s.bis === 'string' ? { bis: s.bis } : {}) });
      }
      return {
        art: 'gesundheitsplan', plan: x.plan, planArt: x.planArt as GesundheitsplanBild['planArt'], stufen,
        ...(typeof x.checkin === 'string' ? { checkin: x.checkin } : {}), checkinUeberfaellig: x.checkinUeberfaellig === true && typeof x.checkin === 'string', abgestimmt: x.abgestimmt === true, weitere,
      };
    }
    case 'raster': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || typeof x.heute !== 'string' || !TAG.test(x.heute) || !Array.isArray(x.routinen) || x.routinen.length > GESUNDHEIT_BILD_GRENZEN.routinen) return null;
      const weitere = ganz(x.weitere ?? 0, 1000);
      if (weitere === null) return null;
      const routinen: RasterBild['routinen'] = [];
      for (const r of x.routinen) {
        if (!istObj(r) || typeof r.id !== 'string' || !ID.test(r.id) || !Array.isArray(r.tage) || r.tage.length !== 7 || !r.tage.every(t => RASTER_ZUSTAENDE.includes(String(t)))) return null;
        const streak = ganz(r.streak, GESUNDHEIT_BILD_GRENZEN.streak);
        if (streak === null) return null;
        routinen.push({ id: r.id, tage: r.tage as RasterBild['routinen'][number]['tage'], streak });
      }
      return { art: 'raster', von: x.von, heute: x.heute, routinen, weitere };
    }
    case 'gesundheit-woche': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || typeof x.heute !== 'string' || !TAG.test(x.heute) || !Array.isArray(x.tage) || x.tage.length !== 7) return null;
      const tage: WocheTag[] = [];
      for (const t of x.tage) {
        if (!istObj(t) || typeof t.tag !== 'string' || !TAG.test(t.tag)) return null;
        const routinen = ganz(t.routinen, 100), faellig = ganz(t.faellig, 100), erholung = ganz(t.erholung, GESUNDHEIT_BILD_GRENZEN.minuten);
        if (routinen === null || faellig === null || erholung === null) return null;
        const schlaf = t.schlaf === undefined ? undefined : dezimal(t.schlaf, GESUNDHEIT_BILD_GRENZEN.schlaf);
        const recovery = t.recovery === undefined ? undefined : ganz(t.recovery, 100);
        const strain = t.strain === undefined ? undefined : dezimal(t.strain, 21);
        if (schlaf === null || recovery === null || strain === null) return null;
        tage.push({ tag: t.tag, ...(schlaf !== undefined ? { schlaf } : {}), ...(recovery !== undefined ? { recovery } : {}), ...(strain !== undefined ? { strain } : {}), routinen, faellig, erholung });
      }
      return { art: 'gesundheit-woche', von: x.von, heute: x.heute, tage };
    }
    case 'koerper': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || typeof x.heute !== 'string' || !TAG.test(x.heute) || (x.quelle !== 'whoop' && x.quelle !== 'eigene')) return null;
      if (!Array.isArray(x.groessen) || x.groessen.length > KOERPER_GROESSEN.length || !istObj(x.trainings)) return null;
      const groessen: KoerperLinie[] = [];
      for (const l of x.groessen) {
        if (!istObj(l) || !KOERPER_GROESSEN.includes(l.g as KoerperGroesse) || !Array.isArray(l.werte) || l.werte.length !== KOERPER.tage) return null;
        const g = l.g as KoerperGroesse, max = KOERPER_GROESSE[g].max;
        const werte: (number | null)[] = [];
        for (const w of l.werte) { if (w === null) { werte.push(null); continue; } const d = dezimal(w, max); if (d === null) return null; werte.push(d); }
        const mittel = l.mittel === null || l.mittel === undefined ? null : dezimal(l.mittel, max);
        if (l.mittel !== null && l.mittel !== undefined && mittel === null) return null;
        const lage = ['ueber', 'unter', 'im'].includes(String(l.lage)) ? (l.lage as Lage) : null;
        const trend = ['steigt', 'faellt', 'gleich'].includes(String(l.trend)) ? (l.trend as Trend) : null;
        groessen.push({ g, werte, mittel, lage, trend });
      }
      const anzahl = ganz(x.trainings.anzahl, 1000), minuten = ganz(x.trainings.minuten, 14 * 1440);
      if (anzahl === null || minuten === null) return null;
      let schuld: KoerperBild['schuld'];
      if (x.schuld !== undefined) {
        if (!istObj(x.schuld)) return null;
        const n = ganz(x.schuld.naechte, 31), st = dezimal(x.schuld.stunden, 31 * 24);
        if (n === null || st === null) return null;
        schuld = { naechte: n, stunden: st };
      }
      return { art: 'koerper', von: x.von, heute: x.heute, quelle: x.quelle as KoerperBild['quelle'], groessen, ...(schuld ? { schuld } : {}), trainings: { anzahl, minuten } };
    }
    case 'tagesform': {
      if (typeof x.tag !== 'string' || !TAG.test(x.tag)) return null;
      const stufe = x.stufe === null || x.stufe === undefined ? null : TAGESFORM_STUFEN.includes(x.stufe as TagesformStufe) ? (x.stufe as TagesformStufe) : undefined;
      if (stufe === undefined) return null;
      const opt = (k: string, max: number): Record<string, number> | null => {
        if (x[k] === undefined || x[k] === null) return {};
        const d = dezimal(x[k], max);
        return d === null ? null : { [k]: d };
      };
      const teile = [opt('recovery', 100), opt('recMittel', 100), opt('schlaf', 24), opt('bedarf', 24), opt('schlafMittel', 24), opt('strain', 21), opt('strainMittel', 21)];
      if (teile.some(t => t === null)) return null;
      return Object.assign({ art: 'tagesform', tag: x.tag, stufe }, ...teile) as TagesformBild;
    }
    case 'reha-woche': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || typeof x.heute !== 'string' || !TAG.test(x.heute) || !Array.isArray(x.tage) || x.tage.length !== 7) return null;
      if (!istObj(x.woche) || !istObj(x.erinnerungen) || !Array.isArray(x.rezept) || x.rezept.length > GESUNDHEIT_BILD_GRENZEN.rezept) return null;
      const tage: RehaWocheBild['tage'] = [];
      for (const t of x.tage) {
        if (!istObj(t) || typeof t.tag !== 'string' || !TAG.test(t.tag)) return null;
        const ist = ganz(t.ist, 100), soll = ganz(t.soll, 100);
        if (ist === null || soll === null) return null;
        tage.push({ tag: t.tag, ist, soll });
      }
      const wIst = ganz(x.woche.ist, 700), wSoll = ganz(x.woche.soll, 700), vorbei = ganz(x.termineVorbei ?? 0, 1000);
      if (wIst === null || wSoll === null || vorbei === null) return null;
      let plan: RehaWocheBild['plan'];
      if (x.plan !== undefined) {
        const p = x.plan;
        if (!istObj(p) || typeof p.id !== 'string' || !ID.test(p.id) || !Array.isArray(p.checkins) || p.checkins.length > 5) return null;
        const stufen = ganz(p.stufen, GESUNDHEIT_BILD_GRENZEN.stufen * 2), stufe = p.stufe === null || p.stufe === undefined ? null : ganz(p.stufe, GESUNDHEIT_BILD_GRENZEN.stufen * 2);
        if (stufen === null || (p.stufe !== null && p.stufe !== undefined && stufe === null)) return null;
        if (p.checkin !== undefined && (typeof p.checkin !== 'string' || !TAG.test(p.checkin))) return null;
        const checkins: NonNullable<RehaWocheBild['plan']>['checkins'] = [];
        for (const c of p.checkins) {
          if (!istObj(c) || typeof c.tag !== 'string' || !TAG.test(c.tag)) return null;
          const bef = c.befinden === undefined ? undefined : ganz(c.befinden, 5), bel = c.belastbar === undefined ? undefined : ganz(c.belastbar, 5);
          if (bef === null || bel === null || bef === 0 || bel === 0) return null;
          checkins.push({ tag: c.tag, ...(bef !== undefined ? { befinden: bef } : {}), ...(bel !== undefined ? { belastbar: bel } : {}) });
        }
        plan = { id: p.id, stufe, stufen, checkins, ...(typeof p.checkin === 'string' ? { checkin: p.checkin } : {}), checkinUeberfaellig: p.checkinUeberfaellig === true && typeof p.checkin === 'string' };
      }
      let termin: RehaWocheBild['termin'];
      if (x.termin !== undefined) {
        if (!istObj(x.termin) || typeof x.termin.tag !== 'string' || !TAG.test(x.termin.tag)) return null;
        if (x.termin.uhr !== undefined && (typeof x.termin.uhr !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.termin.uhr))) return null;
        termin = { tag: x.termin.tag, ...(typeof x.termin.uhr === 'string' ? { uhr: x.termin.uhr } : {}) };
      }
      const rezept: RehaWocheBild['rezept'] = [];
      for (const r of x.rezept) {
        if (!istObj(r) || typeof r.id !== 'string' || !ID.test(r.id)) return null;
        const offen = ganz(r.offen, 1000), geplant = ganz(r.geplant, 1000);
        if (offen === null || geplant === null) return null;
        rezept.push({ id: r.id, offen, geplant });
      }
      const e = x.erinnerungen;
      let serie: { wochen: number; laufend: boolean } | undefined;
      if (x.serie !== undefined) {
        if (!istObj(x.serie) || typeof x.serie.laufend !== 'boolean') return null;
        const sw = ganz(x.serie.wochen, 52);
        if (sw === null) return null;
        serie = { wochen: sw, laufend: x.serie.laufend };
      }
      let schmerz: { mittel: number; n: number } | undefined;
      if (x.schmerz !== undefined) {
        if (!istObj(x.schmerz) || typeof x.schmerz.mittel !== 'number' || !Number.isFinite(x.schmerz.mittel) || x.schmerz.mittel < 0 || x.schmerz.mittel > 10) return null;
        const n = ganz(x.schmerz.n, 50);
        if (!n) return null;
        schmerz = { mittel: Math.round(x.schmerz.mittel * 10) / 10, n };
      }
      let schub: { offen: number; seit: string; staerke: number } | undefined;
      if (x.schub !== undefined) {
        if (!istObj(x.schub) || typeof x.schub.seit !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.schub.seit)) return null;
        const o = ganz(x.schub.offen, 20); const st = ganz(x.schub.staerke, 10);
        if (!o || st === null) return null;
        schub = { offen: o, seit: x.schub.seit, staerke: st };
      }
      return {
        ...(serie ? { serie } : {}), ...(schmerz ? { schmerz } : {}), ...(schub ? { schub } : {}),
        art: 'reha-woche', von: x.von, heute: x.heute, tage, woche: { ist: wIst, soll: wSoll }, ...(plan ? { plan } : {}), ...(termin ? { termin } : {}),
        termineVorbei: vorbei, rezept, erinnerungen: { uebungen: e.uebungen === true, checkin: e.checkin === true, termin: e.termin === true },
      };
    }
    case 'wirkung': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || typeof x.bis !== 'string' || !TAG.test(x.bis) || x.von > x.bis || !Array.isArray(x.zeilen) || x.zeilen.length > WIRKUNG.zeilenMax) return null;
      const tage = ganz(x.tage, 400), zuWenig = ganz(x.zuWenig ?? 0, 1000), weitere = ganz(x.weitere ?? 0, 1000);
      if (tage === null || zuWenig === null || weitere === null) return null;
      const zeilen: WirkungBildZeile[] = [];
      for (const z of x.zeilen) {
        if (!istObj(z) || !VERHALTEN_ARTEN.includes(z.art as VerhaltenArt) || !WIRKUNG_KLASSEN.includes(z.klasse as WirkungKlasse)) return null;
        const nr = ganz(z.nr ?? 0, 100), ja = ganz(z.ja, 400), nein = ganz(z.nein, 400), mJ = dezimal(z.mittelJa, 100), mN = dezimal(z.mittelNein, 100);
        if (nr === null || ja === null || nein === null || mJ === null || mN === null || ja < WIRKUNG.mindestJa || nein < WIRKUNG.mindestNein) return null;
        if (z.art === 'routine' && nr < 1) return null;
        if (z.art === 'erholung' && !ERHOLUNG_ARTEN.includes(z.erholung as ErholungArt)) return null;
        zeilen.push({ art: z.art as VerhaltenArt, nr: z.art === 'routine' ? nr : 0, ...(z.art === 'erholung' ? { erholung: z.erholung as ErholungArt } : {}), ja, nein, mittelJa: mJ, mittelNein: mN, klasse: z.klasse as WirkungKlasse });
      }
      return { art: 'wirkung', von: x.von, bis: x.bis, tage, zeilen, zuWenig, weitere };
    }
    case 'jahr': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || typeof x.heute !== 'string' || !TAG.test(x.heute) || new Date(`${x.von}T12:00:00Z`).getUTCDay() !== 1) return null;
      if (!Array.isArray(x.einheiten) || x.einheiten.length !== JAHR.zellen || !Array.isArray(x.recovery) || x.recovery.length !== JAHR.zellen) return null;
      const einheiten: (number | null)[] = [], recovery: (number | null)[] = [];
      for (const v of x.einheiten) { if (v === null) { einheiten.push(null); continue; } const n = ganz(v, JAHR.einheitenMax); if (n === null) return null; einheiten.push(n); }
      for (const v of x.recovery) { if (v === null) { recovery.push(null); continue; } const n = ganz(v, 100); if (n === null) return null; recovery.push(n); }
      return { art: 'jahr', von: x.von, heute: x.heute, einheiten, recovery };
    }
  }
  return null;
}

// ── Bauer (nur Zahlen, Tage, Kennungen) ──────────────────────────────────────────────────────────────────────────────────────────

export function gesundheitsplanBild(l: { id: string; art: string; stufen: readonly { id: string; lage: string; bis?: string }[]; naechsterCheckin: string | null; checkinUeberfaellig: boolean; abgestimmt: boolean }): GesundheitsplanBild | null {
  const st = l.stufen.slice(0, GESUNDHEIT_BILD_GRENZEN.stufen).map(s => ({ id: s.id, lage: s.lage, ...(s.bis ? { bis: s.bis } : {}) }));
  return gesundheitBildAus({ art: 'gesundheitsplan', plan: l.id, planArt: l.art, stufen: st, ...(l.naechsterCheckin ? { checkin: l.naechsterCheckin } : {}), checkinUeberfaellig: l.checkinUeberfaellig, abgestimmt: l.abgestimmt, weitere: l.stufen.length - st.length }) as GesundheitsplanBild | null;
}

export function rasterBild(von: string, heute: string, routinen: readonly { id: string; tage: readonly string[]; streak: number }[]): RasterBild | null {
  const r = routinen.slice(0, GESUNDHEIT_BILD_GRENZEN.routinen).map(x => ({ id: x.id, tage: [...x.tage], streak: Math.min(GESUNDHEIT_BILD_GRENZEN.streak, Math.max(0, Math.round(x.streak))) }));
  return gesundheitBildAus({ art: 'raster', von, heute, routinen: r, weitere: routinen.length - r.length }) as RasterBild | null;
}

export function gesundheitWocheBild(von: string, heute: string, tage: readonly WocheTag[]): GesundheitWocheBild | null {
  return gesundheitBildAus({ art: 'gesundheit-woche', von, heute, tage }) as GesundheitWocheBild | null;
}

export function koerperBild(heute: string, quelle: 'whoop' | 'eigene', lagen: readonly GroesseLage[], schuld: { naechte: number; schuldStunden: number } | null, trainings: { anzahl: number; minuten: number }): KoerperBild | null {
  const groessen = lagen.filter(l => l.anzahl > 0).map(l => ({ g: l.groesse, werte: l.werte, mittel: l.mittel, lage: l.lage, trend: l.trend }));
  return gesundheitBildAus({
    art: 'koerper', von: kTagPlus(heute, -(KOERPER.tage - 1)), heute, quelle, groessen,
    ...(schuld ? { schuld: { naechte: schuld.naechte, stunden: schuld.schuldStunden } } : {}), trainings: { anzahl: Math.min(1000, trainings.anzahl), minuten: Math.min(14 * 1440, trainings.minuten) },
  }) as KoerperBild | null;
}

export function tagesformBild(f: Tagesform): TagesformBild | null {
  const z = (k: string, v: number | null) => (v === null ? {} : { [k]: v });
  return gesundheitBildAus({
    art: 'tagesform', tag: f.tag, stufe: f.stufe, ...z('recovery', f.recovery), ...z('recMittel', f.recMittel), ...z('schlaf', f.schlaf), ...z('bedarf', f.bedarf),
    ...z('schlafMittel', f.schlafMittel), ...z('strain', f.strainGestern), ...z('strainMittel', f.strainMittel),
  }) as TagesformBild | null;
}

/** Reha-Woche aus der reinen Lage (lib/gesundheit/reha.ts `rehaWoche`) — nur Zahlen, Tage, Kennungen. */
export function rehaWocheBild(w: import('@/lib/gesundheit/reha').RehaWoche): RehaWocheBild | null {
  return gesundheitBildAus({
    art: 'reha-woche', von: w.von, heute: w.heute, tage: w.tage, woche: w.woche,
    ...(w.plan ? { plan: { id: w.plan.id, stufe: w.plan.stufe, stufen: w.plan.stufen, checkins: w.plan.checkins.slice(-5), ...(w.plan.naechsterCheckin ? { checkin: w.plan.naechsterCheckin } : {}), checkinUeberfaellig: w.plan.checkinUeberfaellig } } : {}),
    ...(w.naechsterTermin ? { termin: { tag: w.naechsterTermin.tag, ...(w.naechsterTermin.uhr ? { uhr: w.naechsterTermin.uhr } : {}) } } : {}),
    termineVorbei: w.termineOffenVorbei, rezept: w.rezept.slice(0, GESUNDHEIT_BILD_GRENZEN.rezept).map(r => ({ id: r.id, offen: r.offen, geplant: r.geplant })), erinnerungen: w.erinnerungen,
    ...(w.serie ? { serie: w.serie } : {}),
    ...(w.koerper && w.koerper.schmerzMittel !== null && w.koerper.schmerzN > 0 ? { schmerz: { mittel: w.koerper.schmerzMittel, n: w.koerper.schmerzN } } : {}),
    ...(w.koerper && w.koerper.schubOffen > 0 && w.koerper.schubSeit && w.koerper.schubStaerke !== null ? { schub: { offen: w.koerper.schubOffen, seit: w.koerper.schubSeit, staerke: w.koerper.schubStaerke } } : {}),
  }) as RehaWocheBild | null;
}

/** Nummer je Routine in der Reihenfolge der Liste (1, 2, …) — dieselbe Nummer nennt die Antwort an die Person („Routine 1 = …“). */
export function wirkungRoutinenNummern(l: Pick<WirkungListe, 'zeilen'>): Map<string, number> {
  const m = new Map<string, number>();
  for (const z of l.zeilen) if (z.art === 'routine' && !m.has(z.schluessel)) m.set(z.schluessel, m.size + 1);
  return m;
}

/** Wirkungs-Liste aus der reinen Rechnung (lib/gesundheit/wirkung.ts `wirkungListe`) — ohne Namen und Kennungen. */
export function wirkungBild(l: WirkungListe): WirkungBild | null {
  const nr = wirkungRoutinenNummern(l);
  return gesundheitBildAus({
    art: 'wirkung', von: l.von, bis: l.bis, tage: l.tageMitRecovery, zuWenig: l.zuWenig, weitere: l.weitere,
    zeilen: l.zeilen.map(z => ({ art: z.art, nr: z.art === 'routine' ? nr.get(z.schluessel) : 0, ...(z.art === 'erholung' ? { erholung: z.schluessel } : {}), ja: z.ja, nein: z.nein, mittelJa: z.mittelJa, mittelNein: z.mittelNein, klasse: z.klasse })),
  }) as WirkungBild | null;
}

export function jahrBild(d: JahrDaten): JahrBild | null {
  return gesundheitBildAus({ art: 'jahr', von: d.von, heute: d.heute, einheiten: d.einheiten, recovery: d.recovery }) as JahrBild | null;
}

// ── Wörter, Wege, Zeichen-Werte (rein — die Zeichner setzen sie nur ein) ───────────────────────────────────────────────────────────

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const wt = (tag: string) => WT[new Date(`${tag}T12:00:00Z`).getUTCDay()];
const zwei = (n: number) => String(n).padStart(2, '0');
/** Tag + n Tage (Kalenderrechnung in UTC-Mittag, ohne Zeitzone der Maschine). */
function plusTage(tag: string, n: number): string { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`; }
const kurzTag = (tag: string) => `${Number(tag.slice(8, 10))}.${Number(tag.slice(5, 7))}.`;

export function gesundheitBildZiel(b: GesundheitBild): { href: string; titel: string } {
  // Feste Wege (wie WEG.erholung/WEG.routinen) — hier ohne Import, damit die Datei rein und klein bleibt; Wächter prüft den Gleichlauf.
  switch (b.art) {
    case 'gesundheitsplan': return { href: '/os/gesundheit?s=erholung', titel: 'Erholung' };
    case 'raster': return { href: '/os/planung/routinen', titel: 'Routinen' };
    case 'gesundheit-woche': return { href: '/os/gesundheit?s=erholung', titel: 'Erholung' };
    case 'koerper': case 'tagesform': return { href: '/os/gesundheit', titel: 'Gesundheit' };
    case 'reha-woche': case 'jahr': return { href: '/os/gesundheit?s=erholung', titel: 'Erholung' };
    case 'wirkung': return { href: '/os/gesundheit', titel: 'Gesundheit' };
  }
}

export function gesundheitBildTitel(b: GesundheitBild): string {
  if (b.art === 'gesundheitsplan') return PLAN_ART_BILD[b.planArt];
  if (b.art === 'raster') return `${GESUNDHEIT_BILD_TITEL.raster} · ab ${kurzTag(b.von)}`;
  if (b.art === 'wirkung') return `${GESUNDHEIT_BILD_TITEL.wirkung} · ${kurzTag(b.von)}–${kurzTag(b.bis)}`;
  if (b.art === 'koerper') return `${GESUNDHEIT_BILD_TITEL.koerper} ab ${kurzTag(b.von)}${b.quelle === 'whoop' ? ' · WHOOP' : ''}`;
  return GESUNDHEIT_BILD_TITEL[b.art];
}

export function gesundheitBildSatz(b: GesundheitBild): string {
  switch (b.art) {
    case 'gesundheitsplan': {
      const n = (l: string) => b.stufen.filter(s => s.lage === l).length;
      const ck = b.checkin ? ` Nächster Check-in am ${kurzTag(b.checkin)}${b.checkinUeberfaellig ? ' — überfällig' : ''}` : '';
      return `${b.stufen.length} ${b.planArt === 'ziel' ? 'Meilensteine' : 'Stufen'}: ${n('erledigt')} geschafft, ${n('aktuell')} dran, ${n('ueberfaellig')} überfällig, ${n('offen')} kommen noch.${ck ? `${ck}${ck.endsWith('.') ? '' : '.'}` : ''} ${b.abgestimmt ? 'Mit Ärztin/Arzt bzw. Therapie abgestimmt.' : 'Mit Ärztin/Arzt bzw. Therapie abstimmen.'}`;
    }
    case 'raster': {
      const erledigt = b.routinen.reduce((a, r) => a + r.tage.filter(t => t === 'erledigt').length, 0);
      const offen = b.routinen.reduce((a, r) => a + r.tage.filter(t => t === 'offen').length, 0);
      return `${b.routinen.length} Routinen über sieben Tage: ${erledigt}× erledigt, ${offen}× offen geblieben${b.weitere ? `; ${b.weitere} weitere Routinen` : ''}. Jede Zeile ist eine Routine, jedes Feld ein Tag; die Zahl rechts ist die Serie in Tagen.`;
    }
    case 'gesundheit-woche': {
      const t = wocheTeile(b);
      if (t.leer) return 'Für diese Woche gibt es noch keine Werte — Morgen-Check, Routinen oder Erholung eintragen, dann füllt sich das Bild.';
      const kern = t.schnitt.map(s => `${s.wort} ${s.text}`).join(' · ');
      return `${kern}${kern.endsWith('.') ? '' : '.'} Jede Spalte ist ein Tag; die Punkte zeigen Schlaf, Recovery und Routinen, der helle Balken die Erholung in Minuten.`;
    }
    case 'koerper': {
      if (!b.groessen.length) return 'Noch keine Körperwerte in den letzten 30 Tagen — WHOOP verbinden oder den Morgen-Check eintragen, dann füllt sich das Bild.';
      const teile = b.groessen.filter(l => l.mittel !== null).map(l => `${KOERPER_GROESSE[l.g].wort} im Schnitt ${wertMitEinheit(l.g, l.mittel!)}`);
      const schuld = b.schuld ? ` Schlafschuld ${String(b.schuld.stunden).replace('.', ',')} h über ${b.schuld.naechte} Nächte.` : '';
      return `${teile.join(' · ') || 'Noch zu wenige Werte für einen Schnitt'}.${schuld} ${b.trainings.anzahl} Trainings in 14 Tagen (${b.trainings.minuten} Min.). Jede Linie ist eine Größe über 30 Tage; die gestrichelte Linie ist dein eigener Schnitt — kein Normwert.`;
    }
    case 'tagesform': {
      const t = tagesformTeile(b);
      const kern = t.teile.filter(x => x.text !== '—').map(x => `${x.wort} ${x.text}`).join(' · ');
      return `${b.stufe ? `Tagesform ${TAGESFORM_WORT[b.stufe]}` : 'Noch keine Einordnung'}${kern ? ` — ${kern}` : ''}. Verglichen nur mit deinen eigenen 30 Tagen; keine medizinische Bewertung.`;
    }
    case 'reha-woche': {
      const r = rehaTeile(b);
      return `${r.satz} Jede Spalte ist ein Tag (erledigte Übungen gegen das Soll); darunter Check-ins, Stufe, Termin und Rezept-Rest. Keine medizinische Bewertung — mit Ärztin/Arzt bzw. Therapie abstimmen.`;
    }
    case 'wirkung': return wirkungTeile(b).satz;
    case 'jahr': return jahrTeile(b, 'einheiten').satz;
  }
}

export type GTon = 'gut' | 'achtung' | 'kritisch' | 'neutral';

/** Stufen für den Zeichner: Position (0–1), Wort, Ton (Rot nur überfällig), Datum. */
export function planStufenPunkte(b: GesundheitsplanBild): { id: string; nr: number; x: number; wort: string; ton: GTon; datum: string | null; aktuell: boolean }[] {
  const n = b.stufen.length;
  return b.stufen.map((s, i) => ({
    id: s.id, nr: i + 1, x: n <= 1 ? 0.5 : i / (n - 1), wort: STUFE_LAGE_WORT[s.lage],
    ton: s.lage === 'ueberfaellig' ? 'kritisch' : s.lage === 'erledigt' ? 'gut' : s.lage === 'aktuell' ? 'achtung' : 'neutral',
    datum: s.bis ? kurzTag(s.bis) : null, aktuell: s.lage === 'aktuell',
  }));
}
export function planFortschritt(b: GesundheitsplanBild): number {
  return b.stufen.length ? b.stufen.filter(s => s.lage === 'erledigt').length / b.stufen.length : 0;
}

/** Raster für den Zeichner: Kopf (Wochentage), Zeilen mit Ton je Feld. */
export function rasterZellen(b: RasterBild): { kopf: { tag: string; wt: string; heute: boolean }[]; zeilen: { id: string; nr: number; felder: { zustand: string; wort: string; ton: GTon }[]; streak: string }[] } {
  const tage = Array.from({ length: 7 }, (_, i) => plusTage(b.von, i));
  const TON: Record<string, GTon> = { erledigt: 'gut', offen: 'achtung', frei: 'neutral', kommt: 'neutral' };
  return {
    kopf: tage.map(t => ({ tag: t, wt: wt(t), heute: t === b.heute })),
    zeilen: b.routinen.map((r, i) => ({ id: r.id, nr: i + 1, felder: r.tage.map(z => ({ zustand: z, wort: RASTER_WORT[z], ton: TON[z] })), streak: r.streak ? `${r.streak} T.` : '—' })),
  };
}

/** Woche für den Zeichner: je Tag Anteile 0–1, Schnitt der Woche mit Wort. */
export function wocheTeile(b: GesundheitWocheBild): {
  leer: boolean;
  tage: { tag: string; wt: string; heute: boolean; zukunft: boolean; schlaf: number | null; recovery: number | null; routinen: number | null; erholung: number; text: string }[];
  schnitt: { wort: string; text: string }[];
} {
  const maxEr = Math.max(30, ...b.tage.map(t => t.erholung));
  const tage = b.tage.map(t => ({
    tag: t.tag, wt: wt(t.tag), heute: t.tag === b.heute, zukunft: t.tag > b.heute,
    schlaf: t.schlaf !== undefined ? Math.min(1, t.schlaf / 10) : null,
    recovery: t.recovery !== undefined ? t.recovery / 100 : null,
    routinen: t.faellig && t.tag <= b.heute ? Math.min(1, t.routinen / t.faellig) : null,
    erholung: Math.min(1, t.erholung / maxEr),
    text: [t.schlaf !== undefined ? `${String(t.schlaf).replace('.', ',')} h Schlaf` : '', t.recovery !== undefined ? `Recovery ${t.recovery} %` : '', t.faellig ? `${t.routinen}/${t.faellig} Routinen` : '', t.erholung ? `${t.erholung} Min. Erholung` : ''].filter(Boolean).join(', ') || 'keine Werte',
  }));
  const mittel = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
  const schlaf = mittel(b.tage.flatMap(t => (t.schlaf !== undefined ? [t.schlaf] : [])));
  const rec = mittel(b.tage.flatMap(t => (t.recovery !== undefined ? [t.recovery] : [])));
  const strain = mittel(b.tage.flatMap(t => (t.strain !== undefined ? [t.strain] : [])));
  // Routinen nur bis heute: was noch kommt, zählt nicht als „nicht geschafft“.
  const bisHeute = b.tage.filter(t => t.tag <= b.heute);
  const r = bisHeute.reduce((a, t) => a + t.routinen, 0), f = bisHeute.reduce((a, t) => a + t.faellig, 0);
  const er = b.tage.reduce((a, t) => a + t.erholung, 0);
  const schnitt = [
    schlaf !== null ? { wort: 'Schlaf im Schnitt', text: `${(Math.round(schlaf * 10) / 10).toString().replace('.', ',')} h` } : null,
    rec !== null ? { wort: 'Recovery im Schnitt', text: `${Math.round(rec)} %` } : null,
    strain !== null ? { wort: 'Belastung (Strain) im Schnitt', text: (Math.round(strain * 10) / 10).toString().replace('.', ',') } : null,
    f ? { wort: 'Routinen', text: `${r} von ${f}` } : null,
    er ? { wort: 'Erholung', text: `${er} Min.` } : null,
  ].filter((x): x is { wort: string; text: string } => !!x);
  return { leer: !schnitt.length, tage, schnitt };
}

/** Körper für den Zeichner: je Größe Punkte (x 0–1, y 0–1 von oben) in Abschnitten ohne Lücken, Höhe der eigenen Grundlinie, Wörter. */
export function koerperLinien(b: KoerperBild): { g: KoerperGroesse; wort: string; abschnitte: { x: number; y: number }[][]; grundlinie: number | null; text: string; lageText: string; ton: GTon }[] {
  const n = KOERPER.tage;
  return b.groessen.map(l => {
    const da = l.werte.filter((x): x is number => x !== null);
    const alle = l.mittel === null ? da : [...da, l.mittel];
    const lo = Math.min(...alle), hi = Math.max(...alle);
    const span = hi - lo || Math.max(1, Math.abs(hi) * 0.1);
    const y = (v: number) => 0.9 - ((v - lo) / span) * 0.8;
    const abschnitte: { x: number; y: number }[][] = [];
    let akt: { x: number; y: number }[] = [];
    l.werte.forEach((v, i) => { if (v === null) { if (akt.length) abschnitte.push(akt); akt = []; } else akt.push({ x: n <= 1 ? 0.5 : i / (n - 1), y: y(v) }); });
    if (akt.length) abschnitte.push(akt);
    const letzter = [...l.werte].reverse().find((v): v is number => v !== null);
    const besser = KOERPER_GROESSE[l.g].besser;
    const ton: GTon = !besser || !l.lage || l.lage === 'im' ? 'neutral' : (l.lage === 'ueber') === (besser === 'hoch') ? 'gut' : 'achtung';
    return {
      g: l.g, wort: KOERPER_GROESSE[l.g].wort, abschnitte, grundlinie: l.mittel === null ? null : y(l.mittel),
      text: [letzter !== undefined ? `zuletzt ${wertMitEinheit(l.g, letzter)}` : '', l.mittel !== null ? `Schnitt ${wertMitEinheit(l.g, l.mittel)}` : ''].filter(Boolean).join(' · '),
      lageText: l.lage ? LAGE_WORT[l.lage] : 'noch zu wenige Werte', ton,
    };
  });
}

/** Tagesform für den Zeichner: drei Größen mit Anteil (0–1), Grundlinie (0–1) und Wort; Ton nur aus dem eigenen Vergleich (nie Rot). */
export function tagesformTeile(b: TagesformBild): { stufe: string | null; teile: { id: 'recovery' | 'schlaf' | 'strain'; wort: string; text: string; anteil: number | null; grundlinie: number | null; ton: GTon }[] } {
  const k = (n: number) => String(n).replace('.', ',');
  const schlafSkala = Math.max(b.bedarf ?? 0, b.schlafMittel ?? 0, b.schlaf ?? 0, 8);
  const recTon: GTon = b.recovery === undefined || b.recMittel === undefined ? 'neutral' : b.recovery >= b.recMittel ? 'gut' : 'achtung';
  const schlafTon: GTon = b.schlaf === undefined ? 'neutral' : b.bedarf !== undefined ? (b.schlaf >= b.bedarf ? 'gut' : b.schlaf < b.bedarf * 0.85 ? 'achtung' : 'neutral') : 'neutral';
  const strainTon: GTon = b.strain === undefined || b.strainMittel === undefined ? 'neutral' : b.strain > b.strainMittel + 2 ? 'achtung' : 'neutral';
  return {
    stufe: b.stufe ? TAGESFORM_WORT[b.stufe] : null,
    teile: [
      { id: 'recovery', wort: 'Recovery heute', text: b.recovery !== undefined ? `${Math.round(b.recovery)} %${b.recMittel !== undefined ? ` (Schnitt ${Math.round(b.recMittel)} %)` : ''}` : '—', anteil: b.recovery !== undefined ? b.recovery / 100 : null, grundlinie: b.recMittel !== undefined ? b.recMittel / 100 : null, ton: recTon },
      { id: 'schlaf', wort: 'Schlaf letzte Nacht', text: b.schlaf !== undefined ? `${k(b.schlaf)} h${b.bedarf !== undefined ? ` von ${k(b.bedarf)} h Bedarf` : b.schlafMittel !== undefined ? ` (Schnitt ${k(b.schlafMittel)} h)` : ''}` : '—', anteil: b.schlaf !== undefined ? Math.min(1, b.schlaf / schlafSkala) : null, grundlinie: b.bedarf !== undefined ? Math.min(1, b.bedarf / schlafSkala) : b.schlafMittel !== undefined ? Math.min(1, b.schlafMittel / schlafSkala) : null, ton: schlafTon },
      { id: 'strain', wort: 'Strain gestern', text: b.strain !== undefined ? `${k(b.strain)}${b.strainMittel !== undefined ? ` (Schnitt ${k(b.strainMittel)})` : ''}` : '—', anteil: b.strain !== undefined ? b.strain / 21 : null, grundlinie: b.strainMittel !== undefined ? b.strainMittel / 21 : null, ton: strainTon },
    ],
  };
}

export interface RehaZeile { id: 'serie' | 'schub' | 'schmerz' | 'woche' | 'checkin' | 'stufe' | 'termin' | 'rezept' | 'erinnerung'; wort: string; text: string; ton: GTon }
/** Reha-Woche für den Zeichner: Spalten (Anteil, Ton), Zeilen (Wort, Text, Ton) — Rot NUR für Überfälliges. */
export function rehaTeile(b: RehaWocheBild): {
  leer: boolean;
  tage: { tag: string; wt: string; heute: boolean; zukunft: boolean; anteil: number | null; text: string; ton: GTon }[];
  zeilen: RehaZeile[];
  checkins: { tag: string; befinden: number | null; belastbar: number | null }[];
  satz: string;
} {
  const tage = b.tage.map(t => ({
    tag: t.tag, wt: wt(t.tag), heute: t.tag === b.heute, zukunft: t.tag > b.heute,
    anteil: t.soll ? Math.min(1, t.ist / t.soll) : t.ist ? 1 : null,
    text: t.soll ? `${t.ist} von ${t.soll}` : t.ist ? `${t.ist} erledigt` : 'nichts geplant',
    ton: (t.soll && t.ist >= t.soll ? 'gut' : t.soll && t.tag < b.heute ? 'achtung' : 'neutral') as GTon,
  }));
  const er = (['uebungen', 'checkin', 'termin'] as const).filter(k => b.erinnerungen[k]);
  const ER_WORT = { uebungen: 'Übungen', checkin: 'Check-in', termin: 'Termin' } as const;
  const knapp = b.rezept.filter(r => r.offen <= 2);
  const zeilen: RehaZeile[] = [
    ...(b.serie && b.serie.wochen > 0 ? [{ id: 'serie' as const, wort: 'In Folge geschafft', text: `${b.serie.wochen} ${b.serie.wochen === 1 ? 'Woche' : 'Wochen'}`, ton: 'neutral' as GTon }] : []),
    ...(b.schub ? [{ id: 'schub' as const, wort: 'Schub offen', text: `seit ${kurzTag(b.schub.seit)} · Stärke ${b.schub.staerke}/10${b.schub.offen > 1 ? ` · ${b.schub.offen} offen` : ''}`, ton: 'neutral' as GTon }] : []),
    ...(b.schmerz ? [{ id: 'schmerz' as const, wort: 'Schmerz bei Übungen', text: `Mittel ${String(b.schmerz.mittel).replace('.', ',')}/10 aus ${b.schmerz.n} ${b.schmerz.n === 1 ? 'Angabe' : 'Angaben'}`, ton: 'neutral' as GTon }] : []),
    { id: 'woche', wort: 'Übungen diese Woche', text: b.woche.soll ? `${b.woche.ist} von ${b.woche.soll}` : `${b.woche.ist} erledigt`, ton: b.woche.soll && b.woche.ist >= b.woche.soll ? 'gut' : 'neutral' },
    ...(b.plan ? [
      { id: 'stufe' as const, wort: 'Stufe', text: b.plan.stufe ? `${b.plan.stufe} von ${b.plan.stufen}` : b.plan.stufen ? 'alle geschafft' : 'keine Stufen', ton: 'neutral' as GTon },
      { id: 'checkin' as const, wort: 'Nächster Check-in', text: b.plan.checkin ? `${kurzTag(b.plan.checkin)}${b.plan.checkinUeberfaellig ? ' · überfällig' : ''}` : 'kein Abstand eingestellt', ton: (b.plan.checkinUeberfaellig ? 'kritisch' : 'neutral') as GTon },
    ] : []),
    { id: 'termin', wort: 'Nächster Termin', text: `${b.termin ? `${kurzTag(b.termin.tag)}${b.termin.uhr ? ` ${b.termin.uhr}` : ''}` : 'keiner eingetragen'}${b.termineVorbei ? ` · ${b.termineVorbei} vorbei ohne Haken` : ''}`, ton: b.termineVorbei ? 'kritisch' : 'neutral' },
    { id: 'rezept', wort: 'Rezept-Rest', text: b.rezept.length ? b.rezept.map((r, i) => `Serie ${i + 1}: ${r.offen} von ${r.geplant} offen`).join(' · ') : 'keine Serie mit Anzahl', ton: knapp.length ? 'achtung' : 'neutral' },
    { id: 'erinnerung', wort: 'Erinnerungen', text: er.length ? er.map(k => ER_WORT[k]).join(', ') : 'aus', ton: 'neutral' },
  ];
  const checkins = (b.plan?.checkins ?? []).map(c => ({ tag: c.tag, befinden: c.befinden ?? null, belastbar: c.belastbar ?? null }));
  const leer = !b.woche.soll && !b.woche.ist && !b.plan && !b.termin && !b.rezept.length;
  const satz = leer
    ? 'Für die Reha gibt es noch keine Einträge — Programm, Gesundheitsplan oder Behandlungsserie anlegen, dann füllt sich das Bild.'
    : [zeilen[0], ...zeilen.slice(1).filter(z => z.id !== 'erinnerung')].map(z => `${z.wort} ${z.text}`).join(' · ') + '.';
  return { leer, tage, zeilen, checkins, satz };
}

// ── Wirkungs-Liste und Jahres-Raster (24.12.) ─────────────────────────────────────────────────────────────────────────────────────

export const WIRKUNG_ART_WORT: Readonly<Record<Exclude<VerhaltenArt, 'routine' | 'erholung'>, string>> = { reha: 'Reha-Übungen', training: 'Training' };
export const wirkungZeileWort = (z: Pick<WirkungBildZeile, 'art' | 'nr' | 'erholung'>): string =>
  z.art === 'routine' ? `Routine ${z.nr}` : z.art === 'erholung' ? erholungArtName(z.erholung) : WIRKUNG_ART_WORT[z.art];

const KLASSE_TON: Readonly<Record<WirkungKlasse, GTon>> = { 'deutlich-hoeher': 'gut', hoeher: 'gut', kaum: 'neutral', niedriger: 'achtung', 'deutlich-niedriger': 'achtung' };
const komma = (n: number) => String(n).replace('.', ',');

/** Zeilen für den Zeichner: zwei Balken (Ja/Nein, Anteil 0–1), Unterschied, Wort der Klasse, Ton (nie Rot) — und der Satz mit `WIRKUNG_SATZ`. */
export function wirkungTeile(b: WirkungBild): {
  leer: boolean;
  zeilen: { schluessel: string; wort: string; ja: number; nein: number; anteilJa: number; anteilNein: number; textJa: string; textNein: string; diffText: string; klasseWort: string; ton: GTon }[];
  hinweis: string;
  satz: string;
} {
  const zeilen = b.zeilen.map((z, i) => {
    const diff = Math.round((z.mittelJa - z.mittelNein) * 10) / 10;
    return {
      schluessel: `${z.art}-${z.nr}-${z.erholung ?? ''}-${i}`, wort: wirkungZeileWort(z), ja: z.ja, nein: z.nein,
      anteilJa: z.mittelJa / 100, anteilNein: z.mittelNein / 100,
      textJa: `${komma(z.mittelJa)} % an ${z.ja} Ja-Tagen`, textNein: `${komma(z.mittelNein)} % an ${z.nein} Nein-Tagen`,
      diffText: `${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${komma(Math.abs(diff))} Punkte`, klasseWort: WIRKUNG_KLASSE_WORT[z.klasse], ton: KLASSE_TON[z.klasse],
    };
  });
  const leer = !zeilen.length;
  const zuWenig = b.zuWenig ? ` ${b.zuWenig === 1 ? 'Ein Verhalten hat' : `${b.zuWenig} Verhalten haben`} noch zu wenige Tage (mindestens ${WIRKUNG.mindestJa} mit und ${WIRKUNG.mindestNein} ohne).` : '';
  // Der feste Satz steht IMMER einmal: im Bild (`hinweis`), ohne Zeilen im Satz der Karte.
  const hinweis = `Verglichen wird die Recovery am Morgen danach — an Tagen mit gegen Tage ohne. ${WIRKUNG_SATZ}`;
  const satz = leer
    ? `Noch nicht genug eigene Tage für einen Vergleich: je Verhalten braucht es mindestens ${WIRKUNG.mindestJa} Tage mit und ${WIRKUNG.mindestNein} ohne, jeweils mit Recovery am Folgetag.${zuWenig} ${WIRKUNG_SATZ}`
    : `${zeilen.slice(0, 3).map(z => `${z.wort}: ${z.klasseWort} (${z.diffText})`).join(' · ')}.${b.weitere ? ` Und ${b.weitere} weitere.` : ''}${zuWenig} Jede Zeile vergleicht deine Recovery am Morgen danach — der volle Balken an Tagen mit, der helle an Tagen ohne; ${b.tage} Tage mit Recovery in den letzten ${WIRKUNG.tage} Tagen.`;
  return { leer, zeilen, hinweis, satz };
}

const MONAT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

/** Jahres-Raster für den Zeichner: 52 Spalten × 7 Felder, Stufe 0–4 (0 = ruhig grau), Ton nie Rot/Gelb; Monats-Beschriftung je erster Spalte des Monats. */
export interface JahrZelle { tag: string; stufe: 0 | 1 | 2 | 3 | 4; zukunft: boolean; heute: boolean; ton: GTon; text: string }
export function jahrTeile(b: JahrBild, sicht: 'einheiten' | 'recovery'): {
  wochen: { zellen: JahrZelle[] }[];
  monate: { spalte: number; wort: string }[];
  leer: boolean;
  satz: string;
} {
  const werte = sicht === 'einheiten' ? b.einheiten : b.recovery;
  const wochen: { zellen: JahrZelle[] }[] = [];
  const monate: { spalte: number; wort: string }[] = [];
  let letzterMonat = -1;
  for (let w = 0; w < JAHR.wochen; w++) {
    const zellen: JahrZelle[] = [];
    for (let t = 0; t < 7; t++) {
      const i = w * 7 + t, tag = wTagPlus(b.von, i), v = werte[i] ?? null, zukunft = tag > b.heute;
      const stufe = zukunft ? 0 : jahrStufe(sicht, v);
      const text = zukunft ? `${kurzTag(tag)} kommt noch` : sicht === 'einheiten' ? `${kurzTag(tag)}: ${v ? `${v} ${v === 1 ? 'Einheit' : 'Einheiten'}` : 'Pause'}` : `${kurzTag(tag)}: ${v === null ? 'kein Wert' : `Recovery ${v} %`}`;
      zellen.push({ tag, stufe, zukunft, heute: tag === b.heute, ton: stufe ? 'gut' : 'neutral', text });
    }
    const m = Number(zellen[0].tag.slice(5, 7)) - 1;
    if (m !== letzterMonat) { monate.push({ spalte: w, wort: MONAT[m] }); letzterMonat = m; }
    wochen.push({ zellen });
  }
  const bisher = b.einheiten.filter(v => v !== null).length;
  let satz: string, leer: boolean;
  if (sicht === 'einheiten') {
    const tage = b.einheiten.filter(v => !!v).length, summe = b.einheiten.reduce<number>((a, v) => a + (v ?? 0), 0);
    leer = !summe;
    satz = leer
      ? 'Im letzten Jahr ist noch keine Übung und kein Training eingetragen — sobald du welche einträgst (oder WHOOP Trainings meldet), füllt sich das Raster.'
      : `An ${tage} von ${bisher} Tagen mindestens eine Einheit, zusammen ${summe}. Jedes Feld ist ein Tag, jede Spalte eine Woche (Mo oben); kräftiger heißt mehr Einheiten, graue Felder sind Pausen — keine Bewertung.`;
  } else {
    const r = b.recovery.filter((v): v is number => v !== null);
    leer = !r.length;
    satz = leer
      ? 'Für das letzte Jahr gibt es noch keine Recovery-Werte — mit WHOOP oder dem Morgen-Check füllt sich das Raster.'
      : `Recovery an ${r.length} Tagen erfasst, im Schnitt ${Math.round(r.reduce((a, x) => a + x, 0) / r.length)} %. Jedes Feld ist ein Tag; kräftiger heißt höhere Recovery, graue Felder haben keinen Wert — verglichen wird nur mit dir selbst.`;
  }
  return { wochen, monate, leer, satz };
}
