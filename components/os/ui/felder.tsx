'use client';

// ─── Standard · Eingaben (03.10.) ────────────────────────────────────────────
// `eingabe` = Formularstil (Netzwerken): 48 px hoch, 16 px Schrift — kleiner zoomt iOS beim Antippen die Seite auf.
// `feld` = kompakter Stil für Zeilen, die beim Verlassen speichern (Kartei, Akte): 44 px, am Rechner 14 px. Beide mit sichtbarem Fokus (.ui-feld).

import { hauch } from '@/lib/make-one/hauch';
import { useId, type CSSProperties, type ReactNode } from 'react';
import { FARBE as C, SCHRIFT, TYP, LEUCHT, RAND, ECKE } from '@/lib/make-one/design';
import { abschnitteVon, type ErklaerungsQuelle } from '@/lib/erklaerungen';
import { ErklaerKnopf, ErklaerPanel, useErklaerung } from './erklaerung';

export const eingabe: CSSProperties = {
  width: '100%', minHeight: 48, boxSizing: 'border-box', background: hauch(.05), border: `1px solid ${RAND.stark}`, borderRadius: ECKE.eingabe,
  padding: '12px 14px', color: C.ink, fontFamily: SCHRIFT.text, fontSize: 16, outline: 'none', WebkitAppearance: 'none', appearance: 'none',
};

/** Kompakt: wie `eingabe`, aber 44 px und 15 px (am Handy erzwingt `.ui-seite` 16 px). */
export const feld: CSSProperties = {
  width: '100%', minHeight: 44, boxSizing: 'border-box', background: hauch(.05), border: `1px solid ${RAND.flaeche}`, borderRadius: ECKE.eingabe,
  padding: '10px 14px', color: C.ink, fontFamily: SCHRIFT.text, fontSize: TYP.body, outline: 'none',
};

/** Auswahlliste (select): wie `feld`, mit sichtbarem Pfeil des Systems (dunkel) — 40 px am Rechner, am Handy 44 px und 16 px über `.ui-seite`. */
export const auswahl: CSSProperties = {
  ...feld, minHeight: 40, width: 'auto', maxWidth: '100%', padding: '8px 12px', fontSize: TYP.bedien, appearance: 'auto', WebkitAppearance: 'menulist', colorScheme: 'dark', cursor: 'pointer',
};

/**
 * Beschriftung über dem Feld, Fehlertext darunter (in ganzen Sätzen). Mit `erklaerung` (10.10.) steht ein „i“ rechts neben der Beschriftung;
 * die Erklärung klappt unter dem Feld auf (das „i“ liegt neben dem `label`, nicht darin — ein Klick darauf soll nicht das Feld fokussieren).
 * `gruppe` (24.10., Bau-Test 2: „Klick auf die Überschrift löst den ersten Chip aus“): für Pillen, Segmente, Schalter, Chips und mehrere Felder — dann ist es
 * KEIN `<label>` (ein Klick auf die Beschriftung würde den ersten Knopf darin drücken), sondern `role="group"` mit `aria-labelledby` auf die Beschriftung.
 * Ein `<label>` nur um GENAU ein Eingabefeld (input, select, textarea).
 */
export function Feldzeile({ label, children, fehler, erklaerung, gruppe }: { label: string; children: ReactNode; fehler?: string; erklaerung?: ErklaerungsQuelle; gruppe?: boolean }) {
  const e = useErklaerung();
  const id = useId();
  const abschnitte = erklaerung ? abschnitteVon(erklaerung) : [];
  const titel = <span id={gruppe ? `${id}-titel` : undefined} style={{ fontSize: TYP.bedien, fontWeight: 600, color: C.inkDim, ...(abschnitte.length ? { paddingRight: 36 } : null) }}>{label}</span>;
  const fehlerText = fehler && <span role="alert" style={{ fontSize: TYP.bedien, color: LEUCHT.achtung, lineHeight: 1.4 }}>{fehler}</span>;
  const kern = gruppe
    ? <div role="group" aria-labelledby={`${id}-titel`} style={{ display: 'grid', gap: 5, minWidth: 0 }}>{titel}{children}{fehlerText}</div>
    : <label style={{ display: 'grid', gap: 5, minWidth: 0 }}>{titel}{children}{fehlerText}</label>;
  if (!abschnitte.length) return kern;
  return (
    <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
      <div style={{ position: 'relative', minWidth: 0 }}>
        {kern}
        <span style={{ position: 'absolute', top: -13, right: -8 }}><ErklaerKnopf offen={e.offen} onClick={e.umschalten} id={e.id} name={label} /></span>
      </div>
      {e.offen && <ErklaerPanel id={e.id} abschnitte={abschnitte} />}
    </div>
  );
}
