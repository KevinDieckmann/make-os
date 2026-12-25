'use client';

// ─── Die Kennzahlen einer Säule — Gemessenes zuerst, Messlücken eingeklappt (11.10.) ─────────────────────────────────────────
// Kevin 11.10.: „So ist es sehr unübersichtlich.“ Im Cockpit standen je Säule bis zu 13 Kacheln, die meisten mit „—“. Jetzt: die gemessenen
// Kennzahlen als Kacheln (nach Gruppe, wie bisher), darunter EINE leise Zeile „n Kennzahlen noch ohne Daten — Namen …“, die die übrigen Kacheln
// aufklappt (jede mit ihrem Weg „… pflegen ›“). Nichts fällt weg, nichts wird anders gerechnet — eine Stelle für Business-, Privat-,
// Gesundheits-Index und den Traktions-Index (IndexAnsicht, BusinessCockpit).

import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { KennzahlKachel } from '../business/teile';
import type { KennzahlStand } from '@/lib/kennzahlen/kern';

const RASTER = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))', gap: 10 } as const;

/** Die Namen der Messlücken in einer Zeile (höchstens drei, dann „+ n“). */
export function lueckenText(offen: readonly Pick<KennzahlStand, 'label'>[]): string {
  if (!offen.length) return '';
  const namen = offen.slice(0, 3).map(k => k.label).join(' · ');
  return offen.length > 3 ? `${namen} + ${offen.length - 3}` : namen;
}

export function SaeuleKacheln({ kennzahlen, onOeffnen, offenStart = false, fuss }: {
  kennzahlen: readonly KennzahlStand[];
  onOeffnen: (id: string) => void;
  /** Eigener Inhalt unter einer gemessenen Kachel (Brevo, 13.11.: „Verbesserung planen“) — ohne ihn rendert alles wie bisher. */
  fuss?: (k: KennzahlStand) => ReactNode;
  /** Messlücken gleich aufgeklappt zeigen (z. B. wenn ein Link auf eine von ihnen zeigt). */
  offenStart?: boolean;
}) {
  const [luecken, setLuecken] = useState(offenStart);
  const gemessen = kennzahlen.filter(k => k.gemessen);
  const offen = kennzahlen.filter(k => !k.gemessen);
  const gruppen = Array.from(new Set(gemessen.map(k => k.gruppe)));
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {/* Gruppen nebeneinander, so breit wie ihre Kacheln (25.12., Graphit): kleine Gruppen (Ausgaben, Kapital mit je einer Kachel) teilen sich
          eine Reihe, statt jede eine fast leere Zeile zu belegen. Eine Gruppe allein nimmt wie bisher die ganze Breite. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 10px' }}>
      {gruppen.map(g => { const n = gemessen.filter(k => k.gruppe === g).length; return (
        <div key={g} style={{ display: 'grid', gap: 8, alignContent: 'start', flex: `${n} 1 ${n * 230}px`, minWidth: 'min(100%, 220px)' }}>
          {gruppen.length > 1 && <span style={{ fontSize: TYP.mikro, fontWeight: 700, color: C.inkLeise, letterSpacing: '.08em', textTransform: 'uppercase' }}>{g}</span>}
          <div style={RASTER}>
            {gemessen.filter(k => k.gruppe === g).map(k => { const f = fuss?.(k); const kachel = <KennzahlKachel key={k.id} k={k} onOeffnen={() => onOeffnen(k.id)} />; return f ? <div key={k.id} style={{ display: 'grid', gap: 6, alignContent: 'start' }}>{kachel}{f}</div> : kachel; })}
          </div>
        </div>
      ); })}
      </div>
      {offen.length > 0 && (
        <div style={{ display: 'grid', gap: 10 }}>
          <button type="button" onClick={() => setLuecken(!luecken)} aria-expanded={luecken} className="fassbar"
            style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 2px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: SCHRIFT.text, fontSize: TYP.bedien, color: C.inkDim, minWidth: 0 }}>
            <ChevronDown size={16} aria-hidden style={{ flex: '0 0 auto', color: C.inkLeise, transform: luecken ? 'rotate(180deg)' : undefined, transition: 'transform .2s ease' }} />
            <span style={{ fontWeight: 600, color: C.ink, whiteSpace: 'nowrap' }}>{offen.length} {offen.length === 1 ? 'Kennzahl' : 'Kennzahlen'} noch ohne Daten</span>
            {!luecken && <span style={{ color: C.inkLeise, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>— {lueckenText(offen)}</span>}
            {luecken && <span style={{ color: C.inkLeise }}>— je Kachel steht, wie ihr die Lücke schließt</span>}
          </button>
          {luecken && <div style={RASTER}>{offen.map(k => <KennzahlKachel key={k.id} k={k} onOeffnen={() => onOeffnen(k.id)} />)}</div>}
        </div>
      )}
    </div>
  );
}
