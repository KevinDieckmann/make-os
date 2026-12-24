// ─── Gesundheitspläne — die Lage (24.12.) — rein, Server UND Browser ─────────────────────────────────────────────────────────────
// Ein Plan (Reha · Wiedereinstieg · Gesundheitsziel, lib/gesundheit/erholung.ts `GesundheitsPlan`) trägt Stufen mit Datum und Check-ins im festen
// Abstand. Hier — und NUR hier — wird gerechnet, wo die Person steht: welche Stufe gerade dran ist, welche überfällig, wann der nächste Check-in
// fällig ist, wie sich Befinden und Belastbarkeit über die letzten Check-ins entwickeln. Gespeichert wird davon nichts (abgeleitet beim Lesen).
// Oberfläche (Gesundheit › Erholung), Manni (`gesundheit_lage`) und das Bild der Antwort (lib/manni/antwort-bild-gesundheit.ts) lesen nur das.
// Kein Rat: Die Lage beschreibt den eigenen Plan; was in einer Stufe geschieht, bestimmt die Person mit ihrer Therapie (`PLAN_HINWEIS`).

import { tagPlus } from '@/lib/zeit/kalender-kern';
import type { GesundheitsPlan, PlanStufe } from './erholung';

/** Lage einer Stufe: erledigt · aktuell (die erste offene) · offen · überfällig (Zieldatum vorbei, nicht erledigt). */
export type StufenLage = 'erledigt' | 'aktuell' | 'offen' | 'ueberfaellig';

export interface StufeLage { id: string; name: string; lage: StufenLage; bis?: string; kriterium?: string; programmId?: string; erledigtAm?: string }

export interface PlanLage {
  id: string;
  titel: string;
  art: GesundheitsPlan['art'];
  status: GesundheitsPlan['status'];
  stufen: StufeLage[];
  /** Index der aktuellen Stufe (erste nicht erledigte) — null, wenn alle erledigt oder keine da. */
  aktuell: number | null;
  erledigt: number;
  /** Anteil erledigter Stufen 0–1. */
  anteil: number;
  /** Nächster Check-in (Tag) — nur bei `checkinAlleTage` und aktivem Plan. */
  naechsterCheckin: string | null;
  checkinUeberfaellig: boolean;
  /** Tage seit dem letzten Check-in (null = noch keiner). */
  letzterCheckin: string | null;
  /** Befinden/Belastbarkeit der letzten bis zu fünf Check-ins (älteste zuerst). */
  verlauf: { tag: string; befinden?: number; belastbar?: number }[];
  abgestimmt: boolean;
}

/** Lage einer Stufe — rein. Die „aktuelle“ Stufe ist die erste nicht erledigte (Reihenfolge wie angelegt). */
function stufenLagen(stufen: readonly PlanStufe[], heute: string): { lagen: StufeLage[]; aktuell: number | null } {
  const aktuell = stufen.findIndex(s => !s.erledigtAm);
  const lagen = stufen.map((s, i): StufeLage => {
    const lage: StufenLage = s.erledigtAm ? 'erledigt' : s.bis && s.bis < heute ? 'ueberfaellig' : i === aktuell ? 'aktuell' : 'offen';
    return { id: s.id, name: s.name, lage, ...(s.bis ? { bis: s.bis } : {}), ...(s.kriterium ? { kriterium: s.kriterium } : {}), ...(s.programmId ? { programmId: s.programmId } : {}), ...(s.erledigtAm ? { erledigtAm: s.erledigtAm } : {}) };
  });
  return { lagen, aktuell: aktuell < 0 ? null : aktuell };
}

/** Der nächste fällige Check-in: letzter Check-in (sonst Start) + Abstand. Ein Check-in HEUTE oder später zählt als erledigt für diesen Abstand. */
export function naechsterCheckin(p: Pick<GesundheitsPlan, 'start' | 'checkins' | 'checkinAlleTage' | 'status'>, _heute?: string): string | null {
  if (!p.checkinAlleTage || p.status !== 'aktiv') return null;
  const letzter = p.checkins.length ? p.checkins[p.checkins.length - 1].tag : null;
  return tagPlus(letzter && letzter > p.start ? letzter : p.start, p.checkinAlleTage);
}

export function planLage(p: GesundheitsPlan, heute: string): PlanLage {
  const { lagen, aktuell } = stufenLagen(p.stufen, heute);
  const erledigt = lagen.filter(l => l.lage === 'erledigt').length;
  const naechster = naechsterCheckin(p, heute);
  return {
    id: p.id, titel: p.titel, art: p.art, status: p.status, stufen: lagen, aktuell, erledigt,
    anteil: lagen.length ? erledigt / lagen.length : 0,
    naechsterCheckin: naechster, checkinUeberfaellig: !!naechster && naechster < heute,
    letzterCheckin: p.checkins.length ? p.checkins[p.checkins.length - 1].tag : null,
    verlauf: p.checkins.slice(-5).map(c => ({ tag: c.tag, ...(c.befinden ? { befinden: c.befinden } : {}), ...(c.belastbar ? { belastbar: c.belastbar } : {}) })),
    abgestimmt: p.abgestimmt === true,
  };
}

/** Alle Pläne der Person, aktive zuerst, dann pausierte, dann abgeschlossene (je in Anlage-Reihenfolge). */
export function planLagen(plaene: readonly GesundheitsPlan[] | undefined, heute: string): PlanLage[] {
  const RANG = { aktiv: 0, pausiert: 1, abgeschlossen: 2 } as const;
  return (plaene ?? []).map(p => planLage(p, heute)).sort((a, b) => RANG[a.status] - RANG[b.status]);
}

/** Ein Satz je Plan für Manni und die Oberfläche — nur eigene Angaben, Zahlen und feste Wörter. */
export function planSatz(l: PlanLage): string {
  const st = l.aktuell !== null ? l.stufen[l.aktuell] : null;
  const teile = [
    `${l.erledigt} von ${l.stufen.length} Stufen erledigt`,
    st ? `dran: ${st.name}${st.bis ? ` (bis ${st.bis})` : ''}` : l.stufen.length ? 'alle Stufen erledigt' : 'noch keine Stufen',
    l.stufen.some(s => s.lage === 'ueberfaellig') ? `${l.stufen.filter(s => s.lage === 'ueberfaellig').length} überfällig` : '',
    l.naechsterCheckin ? `nächster Check-in ${l.naechsterCheckin}${l.checkinUeberfaellig ? ' (überfällig)' : ''}` : '',
  ];
  return teile.filter(Boolean).join(' · ');
}

/** Stufen aus einer Textliste (je Zeile „Name | JJJJ-MM-TT | Kriterium“, Datum und Kriterium optional) — für die Karte des Plans. Rein. */
export function stufenAusText(text: string): { name: string; bis?: string; kriterium?: string }[] {
  const TAG = /^\d{4}-\d{2}-\d{2}$/;
  return String(text ?? '').split(/\n|;/).map(z => z.trim()).filter(Boolean).map(z => {
    const teile = z.split('|').map(t => t.trim());
    const name = teile[0] ?? '';
    const bis = teile.slice(1).find(t => TAG.test(t));
    const kriterium = teile.slice(1).filter(t => !TAG.test(t) && t).join(' · ') || undefined;
    return { name, ...(bis ? { bis } : {}), ...(kriterium ? { kriterium } : {}) };
  }).filter(s => s.name);
}
