// ─── „Unser Jahr“ — Rückblick, rein abgeleitet (28.11., rein, client-/server-sicher) ──
// Aus vorhandenen Beständen: Wertschätzungen, Dates mit Nachklang, gute Nachrichten, erfüllte Wünsche, gelebte Rituale.
// NUR geteilte Einträge — „nur ich“ zählt nie mit, auch nicht die eigenen (ein Rückblick ist ein gemeinsamer Blick). Die Eingabe ist
// schon durch `familieFuerPerson` gefiltert (Sicht), hier fällt zusätzlich jedes „nur ich“ weg. Keine Zahl, keine Bewertung, kein Ranking.

import type { Familie } from './typen';

export type RueckblickArt = 'wertschaetzung' | 'date' | 'gute-nachricht' | 'wunsch' | 'ritual';
export interface RueckblickEintrag { art: RueckblickArt; datum: string; text: string; von?: string }
export interface RueckblickMonat { monat: string; eintraege: RueckblickEintrag[] }

export const ART_NAME: Record<RueckblickArt, string> = { wertschaetzung: 'Wertschätzung', date: 'Zeit zu zweit', 'gute-nachricht': 'Gute Nachricht', wunsch: 'Erfüllter Wunsch', ritual: 'Ritual' };

const geteilt = (x: { sichtbarkeit?: string; archiviertAm?: string }) => x.sichtbarkeit !== 'nur-ich';
const tag = (s: string | undefined) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '');

/** Alle Einträge eines Zeitraums (`praefix` = „JJJJ“ oder „JJJJ-MM“), neueste zuerst. */
export function rueckblickEintraege(f: Familie, praefix: string): RueckblickEintrag[] {
  const im = (d: string) => !!d && d.startsWith(praefix);
  const aus: RueckblickEintrag[] = [];
  for (const w of f.wertschaetzungen) if (geteilt(w) && im(tag(w.datum))) aus.push({ art: 'wertschaetzung', datum: tag(w.datum), text: w.text, von: w.von });
  for (const d of f.dates) {
    if (!geteilt(d) || d.status !== 'stattgefunden' || !im(tag(d.datum))) continue;
    const nachklang = d.nachklang.map(n => n.text).filter(Boolean);
    aus.push({ art: 'date', datum: tag(d.datum), text: nachklang.length ? `${d.titel} — ${nachklang.join(' · ')}` : d.titel });
  }
  for (const g of f.guteNachrichten ?? []) if (geteilt(g) && im(tag(g.datum))) aus.push({ art: 'gute-nachricht', datum: tag(g.datum), text: g.text, von: g.von });
  for (const w of f.wuensche) if (geteilt(w) && w.status === 'erfuellt' && im(tag(w.am))) aus.push({ art: 'wunsch', datum: tag(w.am), text: w.text });
  // Rituale: ein Eintrag je Ritual und Monat (wann zuletzt gelebt) — kein Zähler.
  const rituale = new Map(f.rituale.filter(geteilt).map(r => [r.id, r.titel]));
  const gesehen = new Map<string, string>();
  for (const t of f.ritualtage) {
    if (!im(t.datum)) continue;
    for (const id of t.erledigt) {
      if (!rituale.has(id)) continue;
      const s = `${id}|${t.datum.slice(0, 7)}`;
      if (!gesehen.has(s) || gesehen.get(s)! < t.datum) gesehen.set(s, t.datum);
    }
  }
  for (const [s, datum] of gesehen) aus.push({ art: 'ritual', datum, text: rituale.get(s.split('|')[0])! });
  return aus.sort((a, b) => b.datum.localeCompare(a.datum) || a.art.localeCompare(b.art));
}

/** Ein Monat. */
export function monatsRueckblick(f: Familie, monat: string): RueckblickMonat {
  return { monat, eintraege: rueckblickEintraege(f, monat) };
}

/** „Was wir dieses Jahr hatten“ — nach Monaten, neueste zuerst; leere Monate fallen weg (kein „nichts passiert“). */
export function jahresRueckblick(f: Familie, jahr: number): RueckblickMonat[] {
  const alle = rueckblickEintraege(f, String(jahr));
  const je = new Map<string, RueckblickEintrag[]>();
  for (const e of alle) { const m = e.datum.slice(0, 7); je.set(m, [...(je.get(m) ?? []), e]); }
  return [...je.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([monat, eintraege]) => ({ monat, eintraege }));
}
