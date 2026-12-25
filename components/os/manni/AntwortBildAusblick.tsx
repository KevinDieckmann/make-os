'use client';

// ─── Manni zeigt die nächsten 14 Tage (25.12.) — Zeichner des Ausblicks ─────────────────────────────────────────────────────────
// Zeichnet nur: Tage, Stunden, Punkte und Töne kommen geprüft aus lib/manni/antwort-bild-ausblick.ts. Rot NUR bei „brennt“.

import { BEDEUTUNG_FARBE, FARBE, AKZENT_MODUS, toenung } from '@/lib/make-one/design';
import { ausblickWt, type AusblickBild } from '@/lib/manni/antwort-bild-ausblick';
import type { AusblickTon } from '@/lib/heute/ausblick';

const TON: Record<AusblickTon, string> = { ruhig: 'transparent', voll: FARBE.inkDim, eng: BEDEUTUNG_FARBE.achtung, brennt: BEDEUTUNG_FARBE.kritisch };

export function AusblickBildInhalt({ b }: { b: AusblickBild }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${b.tage.length}, minmax(0, 1fr))`, gap: 3, alignItems: 'end' }}>
      {b.tage.map((t, n) => {
        const wt = ausblickWt(t.tag), we = wt === 'Sa' || wt === 'So';
        const hoehe = Math.min(1, t.stunden / 8);
        return (
          <div key={t.tag} title={`${wt} ${t.tag.slice(8, 10)}.${t.tag.slice(5, 7)}.: ${t.stunden} h Termine${t.punkte ? `, ${t.punkte} fällig` : ''}`}
            style={{ display: 'grid', justifyItems: 'center', gap: 3, fontSize: 11, color: n === 0 ? FARBE.ink : we ? FARBE.inkLeise : FARBE.inkDim }}>
            <span aria-hidden style={{ width: '64%', maxWidth: 16, height: 48, display: 'flex', alignItems: 'flex-end', borderBottom: `1px solid ${FARBE.linie}` }}>
              {hoehe > 0 && <span style={{ width: '100%', height: `${Math.max(8, hoehe * 100)}%`, borderRadius: '3px 3px 0 0', background: toenung(AKZENT_MODUS, t.ton === 'eng' || t.ton === 'brennt' ? 45 : 80) }} />}
            </span>
            <span aria-hidden style={{ width: 6, height: 6, borderRadius: '50%', background: TON[t.ton], border: t.ton === 'ruhig' ? `1px solid ${FARBE.linie}` : 'none' }} />
            <span style={{ fontWeight: n === 0 ? 700 : 500 }}>{wt}</span>
          </div>
        );
      })}
    </div>
  );
}
