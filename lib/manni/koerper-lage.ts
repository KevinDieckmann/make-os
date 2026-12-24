// ─── Körperwerte und Tagesform für Manni (24.12.) — rein, Server UND Browser ────────────────────────────────────────────────────────
// Rechnet aus den EIGENEN Tageswerten einer Person (WHOOP-Spiegel über `tageswerte`, sonst die Vitalwerte) — nie gegen Normwerte, immer nur
// gegen die eigene Grundlinie: „über/unter deinem Schnitt“. Keine medizinische Bewertung, keine Diagnose; die Tagesform ist ein Vorschlag
// für die Planung des Tages. Geliefert nur über `gesundheit_lage` (Teile „koerper“ und „heute“, lib/manni/gesundheit-werkzeuge.ts —
// Modus Privat, Einwilligung (b) der Person selbst). Keine Werte, Schwellen oder Sätze, die eine Person beschreiben.

/** Die Größen in fester Reihenfolge. `besser` = welche Richtung im eigenen Vergleich als „gut“ gilt (null = keine Wertung, z. B. Belastung). */
export const KOERPER_GROESSEN = ['rec', 'hrv', 'rhr', 'sleep', 'strain'] as const;
export type KoerperGroesse = (typeof KOERPER_GROESSEN)[number];

export const KOERPER_GROESSE: Readonly<Record<KoerperGroesse, { wort: string; einheit: string; stellen: number; max: number; besser: 'hoch' | 'tief' | null }>> = {
  rec: { wort: 'Recovery', einheit: '%', stellen: 0, max: 100, besser: 'hoch' },
  hrv: { wort: 'HRV', einheit: 'ms', stellen: 0, max: 400, besser: 'hoch' },
  rhr: { wort: 'Ruhepuls', einheit: 'S/min', stellen: 0, max: 250, besser: 'tief' },
  sleep: { wort: 'Schlaf', einheit: 'h', stellen: 1, max: 24, besser: 'hoch' },
  strain: { wort: 'Belastung (Strain)', einheit: '', stellen: 1, max: 21, besser: null },
};

/** Fenster und Mindestmengen — EINE Stelle. */
export const KOERPER = {
  /** Tage im Blick (heute eingeschlossen). */
  tage: 30,
  /** Vergleichsfenster davor (Trend). */
  vorher: 30,
  /** Erst ab so vielen Werten im Fenster gibt es einen Schnitt bzw. eine Einordnung. */
  mindest: 7,
  /** Trend erst ab so vielen Werten im Fenster davor. */
  mindestVorher: 5,
  /** Trainings der letzten Tage. */
  trainingTage: 14,
  /** Schlafschuld über die letzten Nächte. */
  schuldNaechte: 7,
  /** Höchstens so viele Trainings in der Antwort. */
  trainingsMax: 20,
} as const;

export type Tageswerte = Record<string, Partial<Record<string, number>>>;

const zwei = (n: number) => String(n).padStart(2, '0');
/** Tag + n Tage (UTC-Mittag, ohne Zeitzone der Maschine). */
export function tagPlus(tag: string, n: number): string { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`; }
const rund = (n: number, stellen: number) => Math.round(n * 10 ** stellen) / 10 ** stellen;
const mittel = (xs: readonly number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
function streuung(xs: readonly number[]): number | null {
  const m = mittel(xs);
  if (m === null || xs.length < 2) return null;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}
const gueltig = (g: KoerperGroesse, v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= KOERPER_GROESSE[g].max;

/** Lage des letzten Werts gegen den eigenen Schnitt: im Band ±½ Streuung (mindestens 3 % des Schnitts) gilt „im Schnitt“. */
export type Lage = 'ueber' | 'unter' | 'im';
export type Trend = 'steigt' | 'faellt' | 'gleich';
export type KTon = 'gut' | 'achtung' | 'neutral';

export interface GroesseLage {
  groesse: KoerperGroesse;
  /** Je Tag des Fensters (älteste zuerst) der Wert oder null. */
  werte: (number | null)[];
  anzahl: number;
  mittel: number | null;
  letzter: number | null;
  letzterTag: string | null;
  lage: Lage | null;
  vorherMittel: number | null;
  trend: Trend | null;
  /** Ton NUR aus dem eigenen Vergleich (nie Rot). */
  ton: KTon;
}

function band(m: number, sd: number | null): number { return Math.max((sd ?? 0) / 2, Math.abs(m) * 0.03); }
function tonFuer(g: KoerperGroesse, lage: Lage | null): KTon {
  const b = KOERPER_GROESSE[g].besser;
  if (!b || !lage || lage === 'im') return 'neutral';
  return (lage === 'ueber') === (b === 'hoch') ? 'gut' : 'achtung';
}

/** Je Größe: Werte der letzten 30 Tage, Schnitt, letzter Wert, Lage gegen den Schnitt, Trend gegen die 30 Tage davor. */
export function groessenLage(t: Tageswerte, heute: string): GroesseLage[] {
  const fenster = Array.from({ length: KOERPER.tage }, (_, i) => tagPlus(heute, i - KOERPER.tage + 1));
  const davor = Array.from({ length: KOERPER.vorher }, (_, i) => tagPlus(heute, i - KOERPER.tage - KOERPER.vorher + 1));
  return KOERPER_GROESSEN.map(g => {
    const { stellen } = KOERPER_GROESSE[g];
    const werte = fenster.map(d => (gueltig(g, t[d]?.[g]) ? rund(t[d]![g]!, stellen) : null));
    const da = werte.filter((x): x is number => x !== null);
    const vor = davor.map(d => t[d]?.[g]).filter((x): x is number => gueltig(g, x));
    const m = da.length >= KOERPER.mindest ? mittel(da) : null;
    let letzterTag: string | null = null, letzter: number | null = null;
    for (let i = werte.length - 1; i >= 0; i--) if (werte[i] !== null) { letzter = werte[i]; letzterTag = fenster[i]; break; }
    const lage: Lage | null = m === null || letzter === null ? null : Math.abs(letzter - m) <= band(m, streuung(da)) ? 'im' : letzter > m ? 'ueber' : 'unter';
    const vm = m !== null && vor.length >= KOERPER.mindestVorher ? mittel(vor) : null;
    const trend: Trend | null = m === null || vm === null ? null : Math.abs(m - vm) <= Math.abs(vm) * 0.03 ? 'gleich' : m > vm ? 'steigt' : 'faellt';
    return {
      groesse: g, werte, anzahl: da.length, mittel: m === null ? null : rund(m, stellen), letzter, letzterTag, lage,
      vorherMittel: vm === null ? null : rund(vm, stellen), trend, ton: tonFuer(g, lage),
    };
  });
}

/** Schlaf gegen Bedarf über die letzten Nächte (nur Nächte mit beiden Werten). */
export interface SchlafSchuld { naechte: number; schuldStunden: number; schlafMittel: number; bedarfMittel: number }
export function schlafSchuld(t: Tageswerte, heute: string): SchlafSchuld | null {
  const tage = Array.from({ length: KOERPER.schuldNaechte }, (_, i) => tagPlus(heute, -i));
  const paare = tage.flatMap(d => {
    const s = t[d]?.sleep, b = t[d]?.schlafBedarf;
    return gueltig('sleep', s) && typeof b === 'number' && Number.isFinite(b) && b > 0 && b <= 24 ? [[s, b] as const] : [];
  });
  if (!paare.length) return null;
  return {
    naechte: paare.length,
    schuldStunden: rund(paare.reduce((a, [s, b]) => a + Math.max(0, b - s), 0), 1),
    schlafMittel: rund(mittel(paare.map(p => p[0]))!, 1),
    bedarfMittel: rund(mittel(paare.map(p => p[1]))!, 1),
  };
}

// ── Trainings ───────────────────────────────────────────────────────────────

export interface Training { tag: string; art: string; minuten: number; strain?: number; quelle: 'whoop' | 'hand' }
/** Sortiert (neueste zuerst), nur die letzten 14 Tage, ohne Doppel (gleicher Tag + Art + Dauer), höchstens `trainingsMax`. */
export function trainingsDerTage(alle: readonly Training[], heute: string): { liste: Training[]; anzahl: number; minuten: number; strainSumme: number; weitere: number } {
  const ab = tagPlus(heute, -(KOERPER.trainingTage - 1));
  const gesehen = new Set<string>();
  const liste = alle
    .filter(x => x.tag >= ab && x.tag <= heute && Number.isFinite(x.minuten) && x.minuten > 0 && x.minuten <= 1440)
    .sort((a, b) => b.tag.localeCompare(a.tag))
    .filter(x => { const k = `${x.tag}|${x.art}|${Math.round(x.minuten)}`; if (gesehen.has(k)) return false; gesehen.add(k); return true; });
  return {
    liste: liste.slice(0, KOERPER.trainingsMax), anzahl: liste.length, weitere: Math.max(0, liste.length - KOERPER.trainingsMax),
    minuten: Math.round(liste.reduce((a, x) => a + x.minuten, 0)),
    strainSumme: rund(liste.reduce((a, x) => a + (x.strain ?? 0), 0), 1),
  };
}

// ── Tagesform ───────────────────────────────────────────────────────────────

export const TAGESFORM_STUFEN = ['ruhig', 'normal', 'kraeftig'] as const;
export type TagesformStufe = (typeof TAGESFORM_STUFEN)[number];
export const TAGESFORM_WORT: Readonly<Record<TagesformStufe, string>> = { ruhig: 'ruhig', normal: 'normal', kraeftig: 'kräftig' };
/** Der Vorschlag für die Planung — fest, ohne Deutung als Ursache. */
export const TAGESFORM_SATZ: Readonly<Record<TagesformStufe, string>> = {
  ruhig: 'Heute eher ruhig planen — weniger Last, Raum für Erholung.',
  normal: 'Ein normaler Tag — so planen wie gewohnt.',
  kraeftig: 'Heute ist Luft für mehr — ein guter Tag für einen fordernden Block oder ein kräftiges Training.',
};
export const TAGESFORM_HINWEIS = 'Keine medizinische Bewertung — nur der Vergleich mit deinen eigenen Werten der letzten 30 Tage; wie du dich fühlst, zählt mehr.';

export interface Tagesform {
  tag: string;
  recovery: number | null;
  recMittel: number | null;
  schlaf: number | null;
  bedarf: number | null;
  schlafMittel: number | null;
  strainGestern: number | null;
  strainMittel: number | null;
  /** null = zu wenige eigene Werte für eine Einordnung. */
  stufe: TagesformStufe | null;
  gruende: string[];
}

/**
 * Tagesform gegen die eigene Grundlinie (rein): Grundlinie = die 30 Tage VOR heute. Punkte: Recovery deutlich unter/über dem Schnitt (± ¾ bzw.
 * ½ Streuung) −1/+1; Schlaf unter 85 % des Bedarfs (ohne Bedarf: über eine Stunde unter dem Schnitt) −1; Strain gestern über Schnitt + 1 Streuung −1.
 * Summe ≤ −1 → ruhig, ≥ +1 ohne Minuspunkt → kräftig, sonst normal. Ohne Recovery UND ohne Schlaf heute → keine Einordnung.
 */
export function tagesform(t: Tageswerte, heute: string): Tagesform {
  const gestern = tagPlus(heute, -1);
  const basisTage = Array.from({ length: KOERPER.tage }, (_, i) => tagPlus(heute, -1 - i));
  const reihe = (g: KoerperGroesse) => basisTage.map(d => t[d]?.[g]).filter((x): x is number => gueltig(g, x));
  const werte = (g: KoerperGroesse, d: string) => (gueltig(g, t[d]?.[g]) ? rund(t[d]![g]!, KOERPER_GROESSE[g].stellen) : null);
  const rec = werte('rec', heute), schlaf = werte('sleep', heute), strain = werte('strain', gestern);
  const b = t[heute]?.schlafBedarf;
  const bedarf = typeof b === 'number' && Number.isFinite(b) && b > 0 && b <= 24 ? rund(b, 1) : null;
  const rR = reihe('rec'), rS = reihe('sleep'), rT = reihe('strain');
  const mR = rR.length >= KOERPER.mindest ? mittel(rR) : null, mS = rS.length >= KOERPER.mindest ? mittel(rS) : null, mT = rT.length >= KOERPER.mindest ? mittel(rT) : null;
  const sdR = streuung(rR), sdT = streuung(rT);
  let plus = 0, minus = 0;
  const gruende: string[] = [];
  if (rec !== null && mR !== null) {
    const s = Math.max(sdR ?? 0, 1);
    if (rec <= mR - 0.75 * s) { minus++; gruende.push('Recovery unter deinem Schnitt'); }
    else if (rec >= mR + 0.5 * s) { plus++; gruende.push('Recovery über deinem Schnitt'); }
    else gruende.push('Recovery im Bereich deines Schnitts');
  }
  if (schlaf !== null) {
    if (bedarf !== null) {
      if (schlaf < bedarf * 0.85) { minus++; gruende.push('weniger geschlafen als dein Bedarf'); }
      else if (schlaf >= bedarf) gruende.push('Schlafbedarf gedeckt');
    } else if (mS !== null && schlaf < mS - 1) { minus++; gruende.push('Schlaf über eine Stunde unter deinem Schnitt'); }
  }
  if (strain !== null && mT !== null && strain > mT + Math.max(sdT ?? 0, 1)) { minus++; gruende.push('gestern deutlich mehr Belastung als sonst'); }
  const genug = (rec !== null && mR !== null) || (schlaf !== null && (bedarf !== null || mS !== null));
  const summe = plus - minus;
  const stufe: TagesformStufe | null = !genug ? null : summe <= -1 ? 'ruhig' : summe >= 1 && minus === 0 ? 'kraeftig' : 'normal';
  return {
    tag: heute, recovery: rec, recMittel: mR === null ? null : Math.round(mR), schlaf, bedarf, schlafMittel: mS === null ? null : rund(mS, 1),
    strainGestern: strain, strainMittel: mT === null ? null : rund(mT, 1), stufe, gruende,
  };
}

// ── Wörter ──────────────────────────────────────────────────────────────────

const komma = (n: number) => String(n).replace('.', ',');
export function wertMitEinheit(g: KoerperGroesse, n: number): string { const e = KOERPER_GROESSE[g].einheit; return e ? `${komma(n)} ${e}` : komma(n); }
export const LAGE_WORT: Readonly<Record<Lage, string>> = { ueber: 'über deinem Schnitt', unter: 'unter deinem Schnitt', im: 'im Bereich deines Schnitts' };
export const TREND_WORT: Readonly<Record<Trend, string>> = { steigt: 'höher als in den 30 Tagen davor', faellt: 'niedriger als in den 30 Tagen davor', gleich: 'etwa wie in den 30 Tagen davor' };
