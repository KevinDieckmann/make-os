// ─── Produkte & Mandate: Antwort zuerst (19.12., Vision-Stil; Form lib/make-one/antwort-kopf.ts) ───────────────────────────────────────
// Rein. Für wen arbeiten wir gerade (aktive Mandate + Monatshonorar), was läuft bald aus, welches Review ist fällig — und höchstens drei
// Handgriffe. Liest nur, was die Seite schon geladen hat (der Server filtert die Sicht).

import { antwortKopf, anzahl, euroKopf, zahlText, type AntwortKopfDaten, type Handgriff } from '@/lib/make-one/antwort-kopf';
import { WEG } from '@/lib/wege';

export interface KopfMandat { id: string; kunde: string; status: string; ende?: string; naechstesReview?: string; honorar?: { betrag: number; basis: string } }

/** Tage von `a` bis `b` (JJJJ-MM-TT). */
const tage = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export const MANDAT_ENDET_TAGE = 60;

export function mandateKopf(mandate: readonly KopfMandat[], gewonnenOhneMandat: number, heute: string): AntwortKopfDaten {
  const aktiv = mandate.filter(m => m.status === 'aktiv');
  const monat = aktiv.reduce((s, m) => s + (m.honorar?.basis === 'monat' && Number.isFinite(m.honorar.betrag) ? m.honorar.betrag : 0), 0);
  const endet = aktiv.filter(m => m.ende && tage(heute, m.ende) >= 0 && tage(heute, m.ende) <= MANDAT_ENDET_TAGE).sort((a, b) => (a.ende ?? '').localeCompare(b.ende ?? ''));
  const review = aktiv.filter(m => m.naechstesReview && m.naechstesReview <= heute).sort((a, b) => (a.naechstesReview ?? '').localeCompare(b.naechstesReview ?? ''));
  const griffe: Handgriff[] = [
    gewonnenOhneMandat > 0 && { id: 'man.ohne', text: `${anzahl(gewonnenOhneMandat, 'gewonnener Deal', 'gewonnene Deals')} ohne Mandat — Mandat anlegen`, href: WEG.deals(), ton: 'achtung' as const },
    ...review.map(m => ({ id: `man.review.${m.id}`, text: `Review fällig: ${m.kunde}`, href: WEG.mandat(m.id), ton: 'achtung' as const })),
    ...endet.map(m => ({ id: `man.endet.${m.id}`, text: `Läuft in ${anzahl(tage(heute, m.ende!), 'Tag', 'Tagen')} aus: ${m.kunde} — Verlängerung klären`, href: WEG.mandat(m.id) })),
  ].filter(Boolean) as Handgriff[];
  return antwortKopf(
    { id: 'man.aktiv', wort: 'Aktive Mandate', wert: zahlText(aktiv.length), unter: monat > 0 ? `${euroKopf(monat)} Honorar im Monat` : aktiv.length ? 'kein Monatshonorar eingetragen' : 'noch kein aktives Mandat' },
    // Klarheit 22.12. (Inhaber: „das Wichtigste, nicht Masse“): eine Kachel mit 0 steht nicht da — nur, was es gibt.
    [
      ...(endet.length ? [{ id: 'man.endet', wort: `Laufen in ${MANDAT_ENDET_TAGE} Tagen aus`, wert: zahlText(endet.length), ton: 'achtung' as const }] : []),
      ...(review.length ? [{ id: 'man.review', wort: 'Review fällig', wert: zahlText(review.length), ton: 'achtung' as const }] : []),
    ],
    griffe,
  );
}
