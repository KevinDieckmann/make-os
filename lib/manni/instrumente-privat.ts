// ─── Vision Control › Instrumente im Modus Privat (18.12., VISION_CONTROL_BAU.md › 1.3) — rein, client-sicher ──────────────────────────
// Fünf Instrumente: Privat-Score · Routinen heute · Erholung · Haushalt · Familie. Sie rechnen NICHTS selbst — jede Zahl kommt aus der
// vorhandenen Rechenstelle (Privat-Score lib/scores, Fälligkeit lib/planung/routinen, Gesundheits-Index lib/gesundheit, Privat-Index lib/privat,
// Familie lib/familie). Fehlt ein Wert oder ein Recht, sagt das Instrument, was fehlt — es schätzt nie. Der Server-Teil
// (./instrumente-privat-server.ts) liest nur, was die Person selbst sehen darf: Erholung NUR mit ihrer eigenen Art.-9-Einwilligung (a),
// Haushalt NUR mit privatem Finanzzugang, Familie und Privat-Score nur als volles Mitglied. Keine Namen, keine Titel, keine Texte Dritter —
// nur Zahlen, Daten und feste Wörter.

import { WEG } from '@/lib/wege';
import type { PrivatInstrumentId } from './modus';
import type { InstrumentTon } from './instrumente';

export interface PrivatInstrument {
  id: PrivatInstrumentId;
  titel: string;
  /** Die Zahl als Text (schon formatiert) — oder null, wenn sie fehlt. */
  anzeige: string | null;
  /** Fehlt sie: der Satz, was fehlt. */
  luecke?: string;
  /** Zweite, kleine Zeile (nur Zahlen/Datum/feste Wörter). */
  zusatz?: string;
  ton: InstrumentTon;
  /** 0…1 für einen Ring (Privat-Score, Routinen). */
  anteil?: number;
  href: string;
}

/** Die festen Sätze, was fehlt — EINE Stelle (Tests und Oberfläche lesen sie von hier). */
export const PRIVAT_LUECKE = {
  keinMitglied: 'Nur für volle Mitglieder des Haushalts.',
  scoreLeer: 'Noch nichts gemessen.',
  routinenKeine: 'Heute ist keine Routine dran.',
  erholungOhneEinwilligung: 'Erst mit deiner Einwilligung „In MAKE OS verarbeiten“ (Einstellungen › Datenschutz › Gesundheit).',
  erholungLeer: 'Noch keine Werte zu Erholung und Schlaf.',
  haushaltOhneZugang: 'Kein Zugang zu den Haushaltsfinanzen.',
  haushaltLeer: 'Noch nicht messbar — es fehlen Buchungen der letzten Monate.',
  familieLeer: 'Nichts offen und nichts geplant.',
  nichtGeladen: 'Konnte gerade nicht geladen werden — gleich noch einmal.',
} as const;

const ton = (a: unknown): InstrumentTon => (a === 'gruen' || a === 'gelb' || a === 'rot' ? a : 'grau');
const punkteTon = (n: number): InstrumentTon => (n >= 70 ? 'gruen' : n >= 45 ? 'gelb' : 'rot');
const datumKurz = (tag: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(tag) ? `${tag.slice(8, 10)}.${tag.slice(5, 7)}.` : '');

/** Was der Server je Instrument gelesen hat. `undefined` = Quelle scheiterte (nicht geladen); `null`/Marke = bewusst nicht da. */
export interface PrivatInstrumentQuellen {
  /** Privat-Score: Recht aus dem Konto, Zahl 0–100 (null = noch nichts gemessen). */
  score: { erlaubt: boolean; index?: number | null } | undefined;
  /** Routinen heute (nur Privat-Bereich, eigene und gemeinsame): fällig und davon erledigt. */
  routinen: { faellig: number; erledigt: number } | undefined;
  /** Erholung: eigene Einwilligung (a) und die Punkte der Säule „Erholung & Schlaf“ des EIGENEN Gesundheits-Index. */
  erholung: { einwilligung: boolean; punkte?: number | null } | undefined;
  /** Haushalt: privater Finanzzugang und die Kennzahl „Luft pro Monat“ des Privat-Index (fertig formatiert, mit Ampel). */
  haushalt: { zugang: boolean; kennzahl?: { gemessen?: unknown; anzeige?: unknown; ampel?: unknown; quelle?: unknown } | null } | undefined;
  /** Familie: volles Mitglied, offene Vereinbarungen (Zahl), nächster gemeinsamer Termin (Tag). */
  familie: { mitglied: boolean; vereinbarungenOffen?: number; naechsterTermin?: string | null } | undefined;
}

/** Die fünf Instrumente des Privat-Modus — immer alle fünf, in fester Reihenfolge; was fehlt, trägt seinen Satz. */
export function privatInstrumenteAus(q: PrivatInstrumentQuellen): PrivatInstrument[] {
  const fehlt = (id: PrivatInstrumentId, titel: string, href: string, luecke: string): PrivatInstrument => ({ id, titel, anzeige: null, luecke, ton: 'grau', href });

  const score = ((): PrivatInstrument => {
    const href = WEG.score('privat');
    if (!q.score) return fehlt('privat-score', 'Privat-Score', href, PRIVAT_LUECKE.nichtGeladen);
    if (!q.score.erlaubt) return fehlt('privat-score', 'Privat-Score', href, PRIVAT_LUECKE.keinMitglied);
    const n = q.score.index;
    if (typeof n !== 'number' || !Number.isFinite(n)) return fehlt('privat-score', 'Privat-Score', href, PRIVAT_LUECKE.scoreLeer);
    return { id: 'privat-score', titel: 'Privat-Score', anzeige: String(Math.round(n)), anteil: Math.max(0, Math.min(1, n / 100)), ton: punkteTon(n), href };
  })();

  const routinen = ((): PrivatInstrument => {
    const href = WEG.routinen();
    if (!q.routinen) return fehlt('routinen', 'Routinen heute', href, PRIVAT_LUECKE.nichtGeladen);
    const { faellig, erledigt } = q.routinen;
    if (!faellig) return fehlt('routinen', 'Routinen heute', href, PRIVAT_LUECKE.routinenKeine);
    const anteil = Math.max(0, Math.min(1, erledigt / faellig));
    return { id: 'routinen', titel: 'Routinen heute', anzeige: `${erledigt} von ${faellig}`, anteil, ton: anteil >= 1 ? 'gruen' : 'grau', href };
  })();

  const erholung = ((): PrivatInstrument => {
    const href = WEG.erholung();
    if (!q.erholung) return fehlt('erholung', 'Erholung', href, PRIVAT_LUECKE.nichtGeladen);
    if (!q.erholung.einwilligung) return fehlt('erholung', 'Erholung', WEG.datenschutz('gesundheit'), PRIVAT_LUECKE.erholungOhneEinwilligung);
    const p = q.erholung.punkte;
    if (typeof p !== 'number' || !Number.isFinite(p)) return fehlt('erholung', 'Erholung', href, PRIVAT_LUECKE.erholungLeer);
    return { id: 'erholung', titel: 'Erholung', anzeige: String(Math.round(p)), ton: punkteTon(p), href };
  })();

  const haushalt = ((): PrivatInstrument => {
    const href = WEG.privat();
    if (!q.haushalt) return fehlt('haushalt', 'Haushalt · frei im Monat', href, PRIVAT_LUECKE.nichtGeladen);
    if (!q.haushalt.zugang) return fehlt('haushalt', 'Haushalt · frei im Monat', href, PRIVAT_LUECKE.haushaltOhneZugang);
    const k = q.haushalt.kennzahl;
    if (!k || k.gemessen !== true || typeof k.anzeige !== 'string') return fehlt('haushalt', 'Haushalt · frei im Monat', href, PRIVAT_LUECKE.haushaltLeer);
    return { id: 'haushalt', titel: 'Haushalt · frei im Monat', anzeige: k.anzeige, ton: ton(k.ampel), href };
  })();

  const familie = ((): PrivatInstrument => {
    const href = WEG.familie();
    if (!q.familie) return fehlt('familie', 'Familie', href, PRIVAT_LUECKE.nichtGeladen);
    if (!q.familie.mitglied) return fehlt('familie', 'Familie', href, PRIVAT_LUECKE.keinMitglied);
    const offen = Math.max(0, Math.round(q.familie.vereinbarungenOffen ?? 0));
    const termin = q.familie.naechsterTermin ? datumKurz(q.familie.naechsterTermin) : '';
    if (!offen && !termin) return fehlt('familie', 'Familie', href, PRIVAT_LUECKE.familieLeer);
    return {
      id: 'familie', titel: 'Familie',
      anzeige: offen ? `${offen} offen` : `Termin ${termin}`,
      ...(offen && termin ? { zusatz: `nächster Termin ${termin}` } : offen ? { zusatz: offen === 1 ? 'Vereinbarung' : 'Vereinbarungen' } : {}),
      ton: 'grau', href,
    };
  })();

  return [score, routinen, erholung, haushalt, familie];
}
