// ─── Checks — was der Browser nach jedem Schritt bekommt (13.12., aus lib/check/server.ts herausgelöst) ─────────────────────────
// Rein und ohne Server-Importe: dieselben drei Funktionen nutzt die Route (über lib/check/server.ts) und die statische Fassung des
// Checks auf der Website (statisch/check/lokal.ts), die im Browser rechnet. EINE Stelle, damit beide Wege dieselbe Strecke zeigen.

import { naechsterSchritt, fortschritt, type AblaufStand } from './ablauf';
import type { CheckSitzung, CheckEinstellungen } from './speicher';
import type { CheckVorlage } from './typen';
import type { ErgebnisAnsicht } from './ergebnis';

export const ablaufStand = (s: CheckSitzung): AblaufStand => ({ antworten: s.antworten, uebersprungen: s.uebersprungen, kontakt: s.kontaktStand, ...(s.wahl ? { wahl: s.wahl } : {}), ...(s.umfang ? { umfang: s.umfang } : {}) });

/** Was der Browser nach jedem Schritt bekommt — nur eigene Angaben, nie Punkte, Bewertungen, Hash oder CRM-Verweis. */
export function stromFuerBrowser(v: CheckVorlage, s: CheckSitzung) {
  const stand = ablaufStand(s);
  const antworten: Record<string, { optionIds?: string[]; freitext?: string; zusatz?: boolean; optionText?: string; anmerkung?: string }> = {};
  for (const [id, a] of Object.entries(s.antworten)) antworten[id] = { ...(a.optionIds ? { optionIds: a.optionIds } : {}), ...(a.freitext ? { freitext: a.freitext } : {}), ...(typeof a.zusatz === 'boolean' ? { zusatz: a.zusatz } : {}), ...(a.optionText ? { optionText: a.optionText } : {}), ...(a.anmerkung ? { anmerkung: a.anmerkung } : {}) };
  return {
    schritt: naechsterSchritt(v, stand),
    fortschritt: fortschritt(v, stand),
    antworten,
    uebersprungen: s.uebersprungen,
    kontakt: s.kontaktStand,
    ...(s.kontakt ? { vorname: s.kontakt.vorname } : {}),
    ...(s.wahl ? { wahl: s.wahl } : {}),
    ...(s.umfang ? { umfang: s.umfang } : {}),
  };
}

/**
 * Zu jedem nächsten Schritt das Angebot der Instanz (Einstellungen, je Bereich) — nur Titel, Satz und Link, und jedes Angebot nur einmal (im
 * Vertriebscheck zeigen alle Bereiche auf das Vertriebs-Angebot). EINE Stelle für Ergebnis-Ansicht und Bericht per Mail.
 */
export function schritteMitAngeboten(schritte: ErgebnisAnsicht['schritte'], e: Pick<CheckEinstellungen, 'angebote'>) {
  const gezeigt = new Set<string>();
  return schritte.map(({ angebot: bereich, ...x }) => {
    const a = bereich && !gezeigt.has(bereich) ? e.angebote?.[bereich] : undefined;
    if (a && bereich) gezeigt.add(bereich);
    return { ...x, ...(a ? { angebot: a } : {}) };
  });
}
