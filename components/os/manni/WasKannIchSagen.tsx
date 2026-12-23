'use client';

// ─── Vision Control › „Was kann ich sagen?“ (22.12., KUNDENGEWINNUNG_MANNI_PLAN.md › 2.3) ─────────────────────────────────────────────────
// Ein kleiner Knopf an der Eingabe öffnet die Befehle für Vertrieb und Marketing nach Gruppen (Daten: lib/manni/befehls-katalog.ts). Ein Klick auf
// einen Satz setzt ihn ins Eingabefeld — er wird NICHT gesendet (die Person ergänzt Namen/Tag und schickt selbst ab). Seit 23.12. (Planen per
// Stimme) in beiden Modi: je Modus nur die Sätze, die dort gehen (`befehleNachGruppe(true, modus)` — Business-Sätze nie im Modus Privat). Am Rechner schwebt die Liste über dem Feld, am Handy liegt sie als Blatt von unten (Klassen des
// Handy-Blatts). Reine Darstellung: kein Bestand, kein Abruf, nichts geht an ein Modell. Farben nur aus den Token.

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquareText } from 'lucide-react';
import { Erklaert, SymbolKnopf } from '../ui';
import { ECKE, FARBE, VISION } from '@/lib/make-one/design';
import { befehleNachGruppe, WIRKUNG_TEXT } from '@/lib/manni/befehls-katalog';

const LISTE_ID = 'manni-was-sagen';

export function WasKannIchSagen({ modus, handy, onWahl }: { modus: 'business' | 'privat'; handy?: boolean; /** Setzt den Satz ins Eingabefeld (ohne Senden). */ onWahl: (satz: string) => void }) {
  const [offen, setOffen] = useState(false);
  useEffect(() => {
    if (!offen) return;
    const zu = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOffen(false); } };
    window.addEventListener('keydown', zu);
    return () => window.removeEventListener('keydown', zu);
  }, [offen]);
  // Am Handy hängt das Blatt am Gespräch selbst (`.mission-dock`), nicht am Formular: dort ist es `position: relative` — das Blatt war darin nur
  // so hoch wie Feld und Knöpfe und dunkelte das Gespräch darüber nicht ab (24.12., Handy-Prüfung). Ohne Dock bleibt es an Ort und Stelle.
  const [dock, setDock] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!offen || !handy || typeof document === 'undefined') return;
    setDock(document.querySelector<HTMLElement>(".mission-dock[data-handy='an']"));
  }, [offen, handy]);
  const gruppen = befehleNachGruppe(true, modus);
  if (!gruppen.length) return null;
  const waehlen = (satz: string) => { setOffen(false); onWahl(satz); };
  const liste = (
    <div style={{ display: 'grid', gap: 12 }}>
      {gruppen.map(g => (
        <section key={g.gruppe} aria-label={g.titel} style={{ display: 'grid', gap: 2 }}>
          <p style={{ margin: '4px 6px', fontSize: 11, letterSpacing: '.06em', textTransform: 'uppercase', color: FARBE.inkLeise }}>{g.titel}</p>
          {g.befehle.map(b => (
            <button key={b.id} type="button" onMouseDown={ev => ev.preventDefault()} onClick={() => waehlen(b.satz)}
              title={b.varianten.length ? `Auch: ${b.varianten.join(' · ')}` : undefined}
              style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, padding: '6px 10px', border: 'none', borderRadius: 8, textAlign: 'left', cursor: 'pointer', font: 'inherit', fontSize: handy ? 15 : 14, color: FARBE.ink, background: 'transparent' }}>
              <span style={{ flex: 1, minWidth: 0 }}>{b.satz}</span>
              <span style={{ flex: 'none', fontSize: 12, color: FARBE.inkLeise }}>{WIRKUNG_TEXT[b.wirkung]}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );

  return (
    <>
      <Erklaert erklaerung="manni.wasKannIchSagen" name="Was kann ich sagen?">
        <SymbolKnopf onClick={() => setOffen(o => !o)} offen={offen} steuert={LISTE_ID} ariaLabel="Was kann ich sagen?" titel="Was kann ich sagen? Befehle — ein Klick setzt den Satz ins Feld">
          <MessageSquareText size={18} aria-hidden />
        </SymbolKnopf>
      </Erklaert>
      {offen && handy && (() => {
        const blatt = (
        <>
          <div className="mission-blatt-hinter" onClick={() => setOffen(false)} aria-hidden />
          <div id={LISTE_ID} className="manni-handy-blatt" role="dialog" aria-modal="true" aria-label="Was kann ich sagen?">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ flex: 1, fontSize: 17, fontWeight: 650, color: FARBE.ink }}>Was kann ich sagen?</span>
              <button type="button" onClick={() => setOffen(false)} aria-label="Schließen"
                style={{ minWidth: 44, minHeight: 44, borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.ink, cursor: 'pointer', font: 'inherit' }}>✕</button>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: FARBE.inkDim }}>Tipp auf einen Satz — er steht dann im Feld, du ergänzt und sendest selbst.</p>
            <div style={{ maxHeight: '60dvh', overflowY: 'auto' }}>{liste}</div>
          </div>
        </>
        );
        return dock ? createPortal(blatt, dock) : blatt;
      })()}
      {offen && !handy && (
        <div id={LISTE_ID} role="dialog" aria-label="Was kann ich sagen?"
          style={{ position: 'absolute', left: 12, right: 12, bottom: '100%', marginBottom: 6, maxHeight: '55vh', overflowY: 'auto', background: FARBE.flaecheHoch, border: `1px solid ${FARBE.linie}`, borderRadius: ECKE.flach, padding: 8, boxShadow: `0 18px 40px -16px ${VISION.schattenTief}`, zIndex: 4 }}>
          <p style={{ margin: '2px 6px 8px', fontSize: 13, color: FARBE.inkDim }}>Ein Klick setzt den Satz ins Feld — ergänzen, dann senden.</p>
          {liste}
        </div>
      )}
    </>
  );
}
