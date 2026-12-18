'use client';

// ─── Bühnen-Fassung des Rahmens (18.12., VISION_CONTROL_BAU.md › 1.2, Paket F2) ──────────────────────────────────────────────────────────
// `?fenster=1`: die Seite zeigt nur ihren Inhalt. Diese zwei Bausteine hängen im Software-Rahmen (app/os/layout.tsx):
//   · `OsHuelle`      die äußere Hülle `.os-shell` — trägt in der Fassung `data-fenster="an"` (und `data-fenster-titel="aus"`, wenn der einbettende
//                     Rahmen den Titel schon zeigt). Die Regeln in app/globals.css › Fenster hängen an diesem Merkmal.
//   · `NurMitRahmen`  alles, was Rahmen ist (Leiste, Kopf, Manni, Instrumente, Anwesenheit, Hinweise): in der Fassung gar nicht erst gebaut.
// Beides liest die Adresse schon auf dem Server (`useBuehnenFassung`, components/os/manni/fenster.ts) — nichts blitzt auf, und ein Fenster der
// Bühne lädt weder Leiste noch Glocke noch Taktgeber ein zweites Mal. Reine Darstellung: an Rechten ändert die Marke nichts.

import type { CSSProperties, ReactNode } from 'react';
import { useBuehnenFassung } from './manni/fenster';

export function OsHuelle({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  const { fassung, titelImRahmen } = useBuehnenFassung();
  return (
    <div className="os-shell" style={style} {...(fassung ? { 'data-fenster': 'an' } : {})} {...(fassung && titelImRahmen ? { 'data-fenster-titel': 'aus' } : {})}>
      {children}
    </div>
  );
}

/** Rahmen-Teile: nur außerhalb der Bühnen-Fassung. */
export function NurMitRahmen({ children }: { children?: ReactNode }) {
  return useBuehnenFassung().fassung ? null : <>{children}</>;
}
