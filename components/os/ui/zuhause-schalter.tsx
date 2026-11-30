'use client';
// ─── Schalter im Zuhause-Stil (private Instanz, 30.11.) ─────────────────────────────────────────────────────────────────────────────────────
// Dieselbe Bedeutung wie `Schalter` (an/aus, `onChange` bekommt den NEUEN Zustand), aber in der warmen Optik der privaten App (Klasse
// `zh-schalter` aus app/globals.css) und mit dem Zustand als Wort daneben. Liegt hier, damit es weiterhin genau EINE Quelle für
// `role="switch"` gibt (Wächter tests/schalter-eine-quelle.test.ts) — die privaten Räume bauen keinen eigenen.
import type { CSSProperties } from 'react';

export interface ZuhauseSchalterProps {
  an: boolean;
  onChange: (an: boolean) => void;
  /** Wort für den Zustand „an“ bzw. „aus“ — steht sichtbar neben dem Knopf. */
  textAn: string;
  textAus: string;
  /** Kurzer Name für Vorleseprogramme, wenn die Wörter allein nicht sagen, worum es geht. */
  ariaLabel?: string;
  disabled?: boolean;
  style?: CSSProperties;
}

export function ZuhauseSchalter({ an, onChange, textAn, textAus, ariaLabel, disabled, style }: ZuhauseSchalterProps) {
  return (
    <button type="button" role="switch" aria-checked={an} aria-label={ariaLabel} disabled={disabled}
      className={`zh-schalter${an ? ' zh-an' : ''}`} style={{ alignSelf: 'flex-start', ...style }} onClick={() => onChange(!an)}>
      <span aria-hidden />{an ? textAn : textAus}
    </button>
  );
}
