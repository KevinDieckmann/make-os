// ─── Antwort zuerst: der Kopf einer Seite im Vision-Stil (18.12., DESIGN_STANDARD.md › Vision-Stil · Übersichtlichkeit) ───────────────────
// Rein und client-sicher. Oben auf einer Seite steht EINE große Zahl mit Wort („wo stehen wir“), daneben höchstens zwei kleine Zahlen und darunter
// höchstens drei Handgriffe („was kommt als Nächstes · was hängt“) — der Rest wird nur gezählt. Gerechnet wird je Bereich in einem eigenen reinen
// Modul (lib/finanzen/antwort-kopf.ts, lib/kalender/antwort-kopf.ts …); hier stehen nur Form, Grenzen und die Reihenfolge der Handgriffe.
// Vorbild: lib/crm/vertrieb-kopf.ts (Vertrieb, gleiche Form). Gezeichnet von components/os/ui/antwort-kopf.tsx.

/** Farbe = Bedeutung. Rot (`kritisch`) nur für echte Dringlichkeit. */
export type AntwortTon = 'gut' | 'achtung' | 'kritisch';

export interface AntwortKachel { id: string; wort: string; wert: string; unter?: string; ton?: AntwortTon }
/** Ein Handgriff: ein Satz und der Weg dorthin (interne Adresse). */
export interface Handgriff { id: string; text: string; href: string; ton?: AntwortTon }

export interface AntwortKopfDaten {
  haupt: AntwortKachel;
  neben: AntwortKachel[];
  handgriffe: Handgriff[];
  /** Weitere Handgriffe, die nicht mehr oben stehen (nur gezählt). */
  mehr: number;
}

export const NEBEN_MAX = 2;
export const HANDGRIFFE_MAX = 3;

const RANG: Record<AntwortTon | 'ruhig', number> = { kritisch: 0, achtung: 1, ruhig: 2, gut: 3 };

/** Baut den Kopf: höchstens zwei Zahlen daneben, höchstens drei Handgriffe (dringende zuerst, sonst in der gegebenen Reihenfolge). */
export function antwortKopf(haupt: AntwortKachel, neben: readonly (AntwortKachel | null | undefined | false)[], handgriffe: readonly (Handgriff | null | undefined | false)[] = []): AntwortKopfDaten {
  const n = neben.filter((k): k is AntwortKachel => !!k).slice(0, NEBEN_MAX);
  const alle = handgriffe.filter((h): h is Handgriff => !!h)
    .map((h, i) => ({ h, i }))
    .sort((a, b) => RANG[a.h.ton ?? 'ruhig'] - RANG[b.h.ton ?? 'ruhig'] || a.i - b.i)
    .map(x => x.h);
  return { haupt, neben: n, handgriffe: alle.slice(0, HANDGRIFFE_MAX), mehr: Math.max(0, alle.length - HANDGRIFFE_MAX) };
}

/** „1.234“ */
export const zahlText = (n: number) => Math.round(n).toLocaleString('de-DE');
/** „1.234 €“ ohne Cent (Kopfzahl); negativ mit Minus. Beträge sind Euro-Dezimalzahlen wie im Rechenkern. */
export const euroKopf = (eur: number) => `${Math.round(eur).toLocaleString('de-DE')} €`;
/** „1 Termin“ / „3 Termine“. */
export const anzahl = (n: number, eins: string, viele: string) => `${zahlText(n)} ${n === 1 ? eins : viele}`;
