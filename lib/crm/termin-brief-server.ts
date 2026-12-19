// ─── Termin-Brief lesen (19.12., Vertrieb mit Manni) — nur lesen, nichts gespeichert ─────────────────────────────────────────────────────
// Die eigenen Termine der Person (dieselbe Sicht wie `termine_lesen`: `termineFuerManni` — abgesagte, „Belegt“ und Termine anderer fallen weg)
// NUR aus Kalendern des Bereichs Business (`spaceVonKalender`), nicht ganztägig, ab heute, mit Bezug — eingefroren wie im Ablauf „Termine vorbereiten“
// (`tvTermineAus`: Schlüssel, Tag, Uhrzeit, Bezugs-Kennungen; nie Titel, Ort, Gäste). Zu jedem rechnet `terminBrief` (rein) aus der Sicht der
// Markttraktion (`crmSicht`: Art. 18 ausgeblendet, private Notizen nur eigene, IBAN maskiert) den Brief. Team-Konten, Konten ohne Business und
// Personen außerhalb des Haushalts bekommen nichts.

import { crmSicht, type CrmSicht } from '@/lib/manni/crm-sicht';
import { terminBrief, type TerminBriefErgebnis } from './termin-brief';
import type { TvTermin } from '@/lib/ablauf/arten/termin-vorbereiten';

export const TERMIN_BRIEF_TAGE = { vorgabe: 7, max: 14 } as const;
export const TERMIN_BRIEF_NUR_BUSINESS = 'Termin-Briefe gibt es nur im Business des Haushalts (eigene Business-Termine mit Bezug zur Markttraktion).';

type TerminRoh = { id: string; start: string; ganztags?: boolean; kalender: string; maskiert?: true; bezug?: Partial<Record<string, string>> };
export interface BriefEintrag { termin: TvTermin; ergebnis: TerminBriefErgebnis }
export type TerminBriefeAntwort = { ok: true; sicht: CrmSicht; tage: number; eintraege: BriefEintrag[] } | { ok: false; status: number; fehler: string };

/** Die eigenen Business-Termine der nächsten `tage` mit Bezug — nur Kennungen (wie der Ablauf). */
export async function businessTermineMitBezug(person: string, heute: string, tage: number): Promise<TvTermin[]> {
  const [{ termineFuerManni }, { spaceVonKalender }, { tagePlus }, { tvTermineAus }] = await Promise.all([
    import('@/lib/kalender/manni-sicht-server'), import('@/lib/kalender/space'), import('@/lib/zeit'), import('@/lib/ablauf/arten/termin-vorbereiten'),
  ]);
  const r = await termineFuerManni(person, heute, tagePlus(heute, tage));
  const einst = r.einstellungen;
  // Ohne Kalender-Einstellungen gilt kein Kalender als Business (nie still ein privater Termin im Brief).
  const eigene = (r.termine as unknown as TerminRoh[]).filter(t => (einst ? spaceVonKalender(einst, t.kalender) : 'privat') === 'business');
  return tvTermineAus(eigene, `${heute}T00:00:00`);
}

/** Briefe zu den eigenen Business-Terminen (oder zu GENAU einem, `termin` = Kennung aus termine_lesen). */
export async function terminBriefe(person: string | undefined, o: { termin?: string; tage?: number } = {}): Promise<TerminBriefeAntwort> {
  if (!person) return { ok: false, status: 401, fehler: 'Keine Person — Termin-Briefe gibt es nur für eine angemeldete Person.' };
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  const k = await kontoSicht(person).catch(() => null);
  if (!k?.imHaushalt || k.operativ || !k.business) return { ok: false, status: 403, fehler: TERMIN_BRIEF_NUR_BUSINESS };
  const sicht = await crmSicht(person);
  if (!sicht) return { ok: false, status: 403, fehler: TERMIN_BRIEF_NUR_BUSINESS };
  const tage = Math.min(TERMIN_BRIEF_TAGE.max, Math.max(1, Math.round(o.tage ?? TERMIN_BRIEF_TAGE.vorgabe)));
  const termine = await businessTermineMitBezug(person, sicht.heute, tage);
  const gewaehlt = o.termin ? termine.filter(t => t.schluessel === o.termin) : termine;
  if (o.termin && !gewaehlt.length) {
    return { ok: false, status: 404, fehler: `Keinen eigenen Business-Termin mit dieser Kennung und Bezug in den nächsten ${tage} Tagen gefunden (Kennung aus termine_lesen; private Termine und Termine ohne Bezug haben keinen Brief).` };
  }
  return {
    ok: true, sicht, tage,
    eintraege: gewaehlt.map(t => ({ termin: t, ergebnis: terminBrief(sicht, { kontaktId: t.kontaktId, firmaId: t.firmaId, dealId: t.dealId, mandatId: t.mandatId }) })),
  };
}
