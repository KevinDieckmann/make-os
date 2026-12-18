// ─── Vision Control › Bühne — welche Ansicht Manni zeigen darf (13.12., MANNI_PLAN.md › E5) ──────────────────────────────────────────
// Rein, client- und serversicher. Manni öffnet Ansichten nur aus der Seitenliste der Schnellsuche (`SEITEN_SUCHE`, lib/make-one/seiten.ts) —
// nie eine Adresse, die das Modell selbst schreibt. Dieselben Schranken wie die Schnellsuche (`seitenFuer`: Instanz-Art, „nur volle Mitglieder“)
// plus die Sicht des Gesprächs: in Business keine Privat-Seite und umgekehrt. Das ist nur Navigation; die Seite selbst prüft weiter serverseitig,
// was die Person sehen darf (eine verbotene Seite antwortet dort ohnehin mit 403).

import { SEITEN_SUCHE, seitenFuer, type SeitenTreffer } from '@/lib/make-one/seiten';

export interface BuehnenZiel { id: string; titel: string; href: string; warum: string }

/** Alle Kennungen, die Manni nennen darf (für das Schema des Werkzeugs). */
export const BUEHNEN_KENNUNGEN: readonly string[] = Array.from(new Set(SEITEN_SUCHE.map(s => s.id)));

/** Die Adresse mit dem Bereich der Sicht (`?space=`), damit die Seite im richtigen Bereich aufgeht. */
export function mitSicht(href: string, sicht: 'privat' | 'business' | null): string {
  if (!sicht || /[?&]space=/.test(href)) return href;
  return `${href}${href.includes('?') ? '&' : '?'}space=${sicht}`;
}

/**
 * Die Seite zu einer Kennung — oder null, wenn es sie nicht gibt oder sie nicht zur Sicht bzw. zum Konto passt.
 * `nurBusiness` = Konto „nur Business“ (bzw. unbekannt → `null`, wie die Schnellsuche).
 */
export function buehnenZiel(id: unknown, warum: unknown, k: { sicht: 'privat' | 'business' | null; nurBusiness: boolean | null }): BuehnenZiel | null {
  if (typeof id !== 'string') return null;
  const s: SeitenTreffer | undefined = SEITEN_SUCHE.find(x => x.id === id);
  if (!s) return null;
  if (!seitenFuer([s], { nurBusiness: k.nurBusiness }).length) return null;
  if (k.sicht && s.space && s.space !== k.sicht) return null;
  const grund = typeof warum === 'string' ? warum.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  return { id: s.id, titel: s.titel, href: mitSicht(s.href, k.sicht), warum: grund };
}
