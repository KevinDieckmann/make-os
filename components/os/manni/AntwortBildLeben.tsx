'use client';

// ─── Manni zeigt das ganze Privatleben (24.12.) — Zeichner des Lebensrads ────────────────────────────────────────────────────────────
// Zeichnet nur: Winkel, Töne, Wörter und Wege liefert lib/manni/antwort-bild-leben.ts (rein, getestet). Nur Modus Privat (das Bild kommt
// ausschließlich von `leben_lage`). Ruhig: Rot NUR bei echter Dringlichkeit; jede Zahl mit ihrem Wort; Ziele ≥ 44 px; „i“ mit Erklärung.

import Link from 'next/link';
import type { CSSProperties } from 'react';
import { BEDEUTUNG_FARBE, FARBE, AKZENT_MODUS, toenung } from '@/lib/make-one/design';
import { Erklaert } from '../ui';
import { lebenradGriffe, lebenradMitte, lebenradTeile, type LebenradBild, type LebenTon } from '@/lib/manni/antwort-bild-leben';

const TON: Record<LebenTon, string> = { gut: BEDEUTUNG_FARBE.gut, achtung: BEDEUTUNG_FARBE.achtung, kritisch: BEDEUTUNG_FARBE.kritisch, neutral: FARBE.inkDim };
const zahl: CSSProperties = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
const R = 52; const B = 14; const M = 64;

/** Ein Bogen von `von` bis `bis` Grad (0 = oben, im Uhrzeigersinn) — reine Geometrie fürs SVG, keine Bewertung. */
function bogen(von: number, bis: number): string {
  const p = (g: number) => { const w = ((g - 90) * Math.PI) / 180; return `${(M + R * Math.cos(w)).toFixed(2)} ${(M + R * Math.sin(w)).toFixed(2)}`; };
  return `M ${p(von)} A ${R} ${R} 0 ${bis - von > 180 ? 1 : 0} 1 ${p(bis)}`;
}

/** Das Lebensrad in der Antwort-Karte (components/os/manni/AntwortBild.tsx) — mit „i“ zur Erklärung. */
export function LebenBildInhalt({ b }: { b: LebenradBild }) {
  const teile = lebenradTeile(b);
  const griffe = lebenradGriffe(b);
  const mitte = lebenradMitte(b);
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 140px) minmax(0, 1fr)', gap: 12, alignItems: 'center' }}>
        <svg viewBox={`0 0 ${M * 2} ${M * 2}`} role="img" aria-label={`${mitte.gut} von ${teile.length} Bereichen im Lot`} style={{ width: '100%', height: 'auto' }}>
          {teile.map(t => (
            <path key={t.id} d={bogen(t.von, t.bis)} fill="none" stroke={t.ton === 'neutral' ? toenung(FARBE.ink, 14) : toenung(TON[t.ton], 85)} strokeWidth={B} strokeLinecap="butt" />
          ))}
          <text x={M} y={M - 2} textAnchor="middle" style={{ ...zahl, fontSize: 22, fill: FARBE.ink, fontWeight: 600 }}>{mitte.gut}</text>
          <text x={M} y={M + 14} textAnchor="middle" style={{ fontSize: 11, fill: FARBE.inkDim }}>{`von ${teile.length} im Lot`}</text>
        </svg>
        <div style={{ display: 'grid', gap: 2 }}>
          {teile.map(t => (
            <Link key={t.id} href={t.weg} style={{ display: 'grid', gridTemplateColumns: '10px minmax(0, 1fr) auto', gap: 8, alignItems: 'center', minHeight: 44, textDecoration: 'none', color: FARBE.ink, fontSize: 13 }}>
              <span aria-hidden style={{ width: 10, height: 10, borderRadius: 5, background: t.ton === 'neutral' ? toenung(FARBE.ink, 20) : TON[t.ton] }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</span>
              <span style={{ ...zahl, color: t.ton === 'neutral' ? FARBE.inkDim : TON[t.ton] }}>{t.text}</span>
            </Link>
          ))}
        </div>
      </div>
      {griffe.length > 0 && (
        <div style={{ display: 'grid', gap: 4 }}>
          <span style={{ fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', color: FARBE.inkLeise }}>Das Wichtigste jetzt</span>
          {griffe.map(g => (
            <Link key={g.nr} href={g.weg} style={{ display: 'grid', gridTemplateColumns: '22px minmax(0, 1fr)', gap: 8, alignItems: 'center', minHeight: 44, textDecoration: 'none', color: FARBE.ink, fontSize: 13 }}>
              <span style={{ ...zahl, width: 22, height: 22, borderRadius: 11, display: 'grid', placeItems: 'center', fontSize: 12, background: toenung(TON[g.ton], 20), color: TON[g.ton] }}>{g.nr}</span>
              <span><span style={{ color: AKZENT_MODUS }}>{g.bereich}</span> · {g.text}</span>
            </Link>
          ))}
          {b.weitere > 0 && <span style={{ fontSize: 12, color: FARBE.inkLeise }}>{`+${b.weitere} weitere`}</span>}
        </div>
      )}
      <Erklaert erklaerung="manni.bildlebensrad" name="dieses Bild"><span style={{ fontSize: 12, color: FARBE.inkLeise }}>Wie lese ich das?</span></Erklaert>
    </div>
  );
}
