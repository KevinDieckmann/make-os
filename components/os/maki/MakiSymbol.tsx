'use client';

// ─── Maki als Symbol in der Leiste (28.11., Private App) ────────────────────────────────────────────────────────────────────────
// Strich-Symbol im Stil der übrigen Leisten-Symbole (lucide: 24er Raster, `currentColor`, `size`, `strokeWidth`): Orb, Visier, ^ ^, Ring.
// Gleiche Schnittstelle wie ein lucide-Symbol, damit die Leiste es ohne Sonderweg zeichnet.

import { forwardRef } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

const Symbol = forwardRef<SVGSVGElement, LucideProps>(function MakiSymbol({ size = 24, strokeWidth = 2, color = 'currentColor', ...rest }, ref) {
  return (
    <svg ref={ref} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="7.2" />
      <path d="M7.6 13.4h0M5.1 13.2c-2.6.9-3.6 1.9-2.6 2.6 1.6 1.1 8 .3 13.8-1.9 5.8-2.2 7.2-4.3 5.2-4.7-.6-.1-1.4 0-2.4.2" />
      <path d="M8.9 11.6a1.4 1.4 0 0 1 2.4 0M12.7 11.6a1.4 1.4 0 0 1 2.4 0" />
    </svg>
  );
});

export const MakiSymbol = Symbol as unknown as LucideIcon;
