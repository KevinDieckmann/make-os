// ─── Unternehmen › Überblick: Kopf „Antwort zuerst“ (18.12., Vision-Stil; Form lib/make-one/antwort-kopf.ts) ─────────────────────────────
// Rein. Nimmt NUR das, was der Blick schon rechnet (`lageBlick`: Ton, je Gesellschaft, das Wichtigste über alle) — keine zweite Regel. EINE Zahl
// „Offene Handgriffe“ (Ton des Schilds: rot nur bei drohender Folge), daneben „Im Lot“ und „Fristen“, darunter die höchstens drei wichtigsten Handgriffe.

import { antwortKopf, anzahl, type AntwortKopfDaten, type AntwortTon } from '@/lib/make-one/antwort-kopf';
import type { LageBlick, Ton } from './blick';

export type UnternehmenKopfId = 'unt.offen' | 'unt.lot' | 'unt.fristen';

/** Ton des Schilds → Ton des Kopfs (grau „ohne Eile“ bleibt ruhig, nie rot). */
export function kopfTon(t: Ton): AntwortTon | undefined {
  return t === 'rot' ? 'kritisch' : t === 'gelb' ? 'achtung' : t === 'gruen' ? 'gut' : undefined;
}

export function unternehmenKopf(lb: LageBlick): AntwortKopfDaten {
  const offen = lb.je.reduce((s, b) => s + b.handgriffe.length, 0);
  const verstrichen = lb.je.reduce((s, b) => s + b.mengen.verstrichen, 0);
  const bald = lb.je.reduce((s, b) => s + b.mengen.bald, 0);
  const ton = kopfTon(lb.ton);
  return antwortKopf(
    { id: 'unt.offen', wort: 'Offene Handgriffe', wert: String(offen), unter: lb.satz, ...(ton ? { ton } : {}) },
    [
      { id: 'unt.lot', wort: 'Im Lot', wert: `${lb.zaehler.gruen}/${lb.je.length}`, unter: anzahl(lb.je.length, 'Gesellschaft', 'Gesellschaften'), ...(lb.je.length && lb.zaehler.gruen === lb.je.length ? { ton: 'gut' as const } : {}) },
      { id: 'unt.fristen', wort: 'Fristen', wert: String(verstrichen + bald), unter: verstrichen ? `davon ${verstrichen} verstrichen` : 'bald fällig, nichts verstrichen', ...(verstrichen ? { ton: 'kritisch' as const } : bald ? { ton: 'achtung' as const } : {}) },
    ],
    lb.wichtigste.map(h => {
      const t = kopfTon(h.ton);
      return { id: h.id, text: `${h.gesellschaft}: ${h.titel}`, href: h.weg, ...(t && t !== 'gut' ? { ton: t } : {}) };
    }),
  );
}
