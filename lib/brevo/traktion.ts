// ─── Brevo im Traktions-Index (rein, getestet — Paket B, 13.11.) ─────────────────────────────────────────────────────────────────
// Kevin 13.11.: „Alles passiert in Brevo — MAKE OS holt nur die Kennzahlen.“ Steht der Schalter `crmQuelle` (brevo-einstellungen) auf
// `brevo`, nimmt der Traktions-Index für die Kennungen, die Paket A aus Brevo rechnet, die Tageswerte aus Brevo (jüngster Tag; der Verlauf je
// Kennzahl aus den Tagen). Kennzahlen, die nur in der eigenen Kartei Sinn ergeben, fallen aus dem Modell (`BREVO_FAELLT_WEG`) — eine Lücke
// drückte sonst die Abdeckung. Website (Checks, Termine), MRR und die Event-Kennzahlen bleiben aus MAKE OS. EIN Kern, keine neue Punkte-Logik:
// hier werden nur die Kpi-Zeilen ersetzt, gerechnet wird in `traktionsIndex` wie immer. Ohne Schalter fehlt `brevo` im Bestand → nichts ändert sich.

import type { Kpi } from '@/lib/crm/kennzahlen';
import type { Wertelisten } from '@/lib/crm/typen';
import { alsKpis, type BrevoWerte } from './kennzahlen';

/** Ein Tag aus `brevo-kennzahlen` — nur, was der Index braucht (keine Rohdaten, keine Personen). */
export type BrevoTagKurz = Pick<BrevoWerte, 'werte' | 'gruende' | 'quellen'> & { am: string };

/** Was der Index aus Brevo bekommt (`TraktionBestand.brevo`) — nur gesetzt, wenn der Schalter auf `brevo` steht. */
export interface BrevoQuelle {
  /** Tage aufsteigend (YYYY-MM-DD); leer = noch kein Abgleich. */
  tage: BrevoTagKurz[];
  /** Zeitpunkt des letzten gelungenen Abgleichs (ISO). */
  letzterErfolg?: string;
  /** Zustand des Abgleichs (nie · ok · fehler · abgelehnt · pause) — nur für die Anzeige. */
  zustand?: string;
}

/** Allgemeiner Einstieg in Brevo (ohne Konto-Kennung — die Adresse ist für jede Instanz gleich). */
export const BREVO_LINK = 'https://app.brevo.com';

/** Diese Kennungen des Index kommen unter `brevo` aus Brevo. */
export const BREVO_IM_INDEX = [
  'sql_30', 'erstgespraeche', 'umsatz_ziel', 'zyklus', 'haengt_wert', 'ohne_schritt', 'win_rate', 'followup_puenktlich', 'ueberfaellig', 'gespraeche',
  'anfragen_90', 'newsletter_netto', 'abmeldequote', 'marketing_anteil',
] as const;

/**
 * Diese Kennzahlen fallen unter `brevo` aus dem Modell: sie messen die eigene Kartei (Datenreife, Art. 14, Ansprechbar), Arbeit, die jetzt in Brevo
 * läuft (Power Hour, Wirkung und Kosten am Redaktionsplan, Website-Anfragen in der Kartei) oder den eigenen Mail-Stapel (Kampagnen-Motor).
 */
export const BREVO_FAELLT_WEG = [
  'power_hours', 'content_gespraeche', 'kosten_je_anfrage', 'web_anfragen', 'motor_gesendet', 'motor_antworten', 'ansprechbar', 'reife', 'art14',
] as const;

/** Quoten liefert Brevo als Anteil (0–1) — im Index Prozent (wie `TRAKTION_KENNZAHLEN_SKALA`). */
export const BREVO_SKALA: Partial<Record<string, number>> = { marketing_anteil: 100, abmeldequote: 100 };

const IM_INDEX = new Set<string>(BREVO_IM_INDEX);
export const istBrevoKennzahl = (id: string): boolean => IM_INDEX.has(id);
const WEG = new Set<string>(BREVO_FAELLT_WEG);
export const faelltUnterBrevoWeg = (id: string): boolean => WEG.has(id);

/** „TT.MM. HH:MM“ in Berliner Zeit — der Stand des letzten Abgleichs. */
export function brevoStandText(iso: string | undefined): string {
  if (!iso) return 'noch kein Abgleich';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return 'noch kein Abgleich';
  const t = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const v = (art: string) => t.find(p => p.type === art)?.value ?? '';
  return `Stand ${v('day')}.${v('month')}. ${v('hour')}:${v('minute')}`;
}

/** Der jüngste Tag (oder null). */
export const juengsterTag = (q: BrevoQuelle): BrevoTagKurz | null => (q.tage.length ? q.tage[q.tage.length - 1] : null);

/**
 * Die Kpi-Zeilen aus Brevo für die Kennungen des Index — mit Quelle „aus Brevo · Stand …“. Ohne Abgleich: jede Kennzahl grau mit dem Grund
 * „Noch kein Abgleich mit Brevo“ (nie eine erfundene Null).
 */
export function brevoKpis(q: BrevoQuelle, w?: Pick<Wertelisten, 'ziele'> | null): Kpi[] {
  const t = juengsterTag(q);
  const stand = brevoStandText(q.letzterErfolg);
  const leer: Pick<BrevoWerte, 'werte' | 'gruende' | 'quellen'> = { werte: {}, gruende: {}, quellen: {} };
  return alsKpis(t ?? leer, w).filter(k => IM_INDEX.has(k.id)).map(k => ({
    ...k,
    quelle: t ? `aus Brevo · ${stand} · ${k.quelle.replace(/^Brevo · /, '')}` : 'Noch kein Abgleich mit Brevo',
  }));
}

/** Ersetzt in `kpis` die Brevo-Kennungen (in place, rein für den Aufrufer). */
export function brevoAnwenden(kpis: Record<string, Kpi>, q: BrevoQuelle, w?: Pick<Wertelisten, 'ziele'> | null): void {
  for (const k of brevoKpis(q, w)) kpis[k.id] = k;
}

interface Punkt { tag: string; index: number | null; saeulen: Record<string, number | null>; werte: Record<string, number | null> }

/**
 * Der Verlauf je Kennzahl aus den Brevo-Tagen: in den Schnappschüssen des Index stehen die Brevo-Werte erst ab dem Umschalten — hier tragen die
 * Tage aus `brevo-kennzahlen` die Werte nach (im Fenster des Verlaufs, ohne Index/Säulen zu erfinden). Reihenfolge nach Tag.
 */
export function brevoVerlaufMischen<P extends Punkt>(verlauf: readonly P[], q: BrevoQuelle): P[] {
  if (!q.tage.length) return [...verlauf];
  const ab = verlauf.length ? verlauf[0].tag : q.tage[0].am;
  const je = new Map<string, P>(verlauf.map(p => [p.tag, { ...p, werte: { ...p.werte } }]));
  for (const t of q.tage) {
    if (t.am < ab) continue;
    const p = je.get(t.am) ?? ({ tag: t.am, index: null, saeulen: {}, werte: {} } as unknown as P);
    for (const id of BREVO_IM_INDEX) {
      const v = t.werte[id];
      p.werte[id] = typeof v === 'number' && Number.isFinite(v) ? v * (BREVO_SKALA[id] ?? 1) : null;
    }
    je.set(t.am, p);
  }
  return Array.from(je.values()).sort((a, b) => a.tag.localeCompare(b.tag));
}
