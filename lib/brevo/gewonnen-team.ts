// ─── „Projekt starten“ durch ein Team-Konto: nur innerhalb der Freigabe verknüpfen (14.11., Prüfung „Team-Konten: Sicherheit nachgeschärft“) ───
// Befund: der Start verknüpfte über Brevo-Kennung, Name/Domain (`firmaSichern`) bzw. die Mail (`personAnlegen`, Dublette) auch eine Firma oder Person,
// die das Team-Konto gar nicht sieht — durch das neue Mandat in seiner Gesellschaft wäre sie danach in seiner Sicht gelandet (`teamUmfang`).
// Regel: ein Team-Lauf verknüpft NUR mit Treffern innerhalb von `u.firmen` / `u.kontakte`; eine neue Firma bzw. Person darf entstehen. Ein Treffer
// außerhalb (auch eine Firma im Papierkorb) → 409 ohne Namen, NICHTS wird geschrieben, die Karte trägt den Vermerk „an Inhaber weitergegeben“
// und die Inhaber bekommen eine Glocke — sie starten die Karte selbst (ihr Lauf verknüpft wie bisher).
// Rein bis auf `teamStartPruefen` (liest CRM und Kartei).

import type { Firma, CrmBestand } from '@/lib/crm/typen';
import type { Kontakt } from '@/lib/make-one/crm';
import { teamUmfang } from '@/lib/crm/team-sicht';
import { firmaPlanen, dublettePruefen } from '@/lib/crm/person-anlegen';

export type TeamStartKonflikt = 'firma' | 'kontakt';

export interface TeamStartAngaben {
  firmaName: string; firmaBrevoId?: string; domain?: string;
  kontakt?: { vorname?: string; nachname?: string; email?: string };
}

/** Der neutrale Text an das Team-Konto (nie Namen der vorhandenen Firma/Person). */
export const TEAM_START_UEBERGEBEN = 'Firma oder Ansprechperson stehen schon in der Kartei, aber nicht in deiner Freigabe — an die Inhaberin bzw. den Inhaber weitergegeben. Nichts angelegt.';
/** Titel der Glocke (ohne Firma, Deal, Betrag). */
export const TEAM_START_GLOCKE = 'Team-Konto konnte „Projekt starten“ nicht ausführen — bitte selbst starten';

/**
 * Würde der Start etwas außerhalb der Freigabe verknüpfen? `firmenAlle` MIT Papierkorb (ein zurückgeholter Eintrag ist nie „neu“), `kartei` ohne
 * Art.-18-Personen (die verknüpft `personAnlegen` ohnehin nicht). `sichtbar` = die Sicht des Team-Kontos (`teamUmfang`).
 */
export function teamStartKonflikt(a: TeamStartAngaben, firmenAlle: readonly Firma[], kartei: readonly Kontakt[], sichtbar: { firmen: ReadonlySet<string>; kontakte: ReadonlySet<string> }, heute: string, jetzt: string): TeamStartKonflikt | null {
  const sicht = firmenAlle.filter(f => !f.geloeschtAm);
  const perBrevo = a.firmaBrevoId ? sicht.find(f => f.brevoId === a.firmaBrevoId) : undefined;
  if (perBrevo) { if (!sichtbar.firmen.has(perBrevo.id)) return 'firma'; }
  else {
    const plan = firmaPlanen(sicht, firmenAlle, a.firmaName, a.domain ? { webseite: `https://${a.domain}` } : {}, heute, jetzt);
    if (plan && plan.art !== 'neu' && !(plan.art === 'vorhanden' && sichtbar.firmen.has(plan.firma.id))) return 'firma';
  }
  const k = a.kontakt;
  if (k && (k.vorname || k.nachname || k.email)) {
    const d = dublettePruefen({ vorname: k.vorname, nachname: k.nachname, email: k.email }, kartei, '');
    if (d.gleich && !sichtbar.kontakte.has(d.gleich.kontakt.id)) return 'kontakt';
  }
  return null;
}

/** Dasselbe auf dem frischen Stand (CRM mit Papierkorb für die Firmen, Kartei ohne Art.-18-Personen). */
export async function teamStartPruefen(a: TeamStartAngaben, gesellschaften: readonly string[], person: string, heute: string, jetzt: string): Promise<TeamStartKonflikt | null> {
  const [{ ladeCrm, ladeCrmMitPapierkorb }, { kontakteFuerVerarbeitung }] = await Promise.all([import('@/lib/crm/speicher'), import('@/lib/crm/verarbeitung')]);
  const [crm, alle, kartei]: [CrmBestand, CrmBestand, Kontakt[]] = await Promise.all([ladeCrm(), ladeCrmMitPapierkorb(), kontakteFuerVerarbeitung()]);
  const u = teamUmfang(crm, kartei, { gesellschaften: [...gesellschaften] as never }, person);
  return teamStartKonflikt(a, alle.firmen, kartei, u, heute, jetzt);
}

/** Fehler im Schritt „firma“ (Wiederaufnahme): die Absicht endet „verworfen“ — es wurde nichts geschrieben. */
export class TeamStartUebergabe extends Error {
  constructor(readonly grund: TeamStartKonflikt) { super(TEAM_START_UEBERGEBEN); this.name = 'TeamStartUebergabe'; }
}
