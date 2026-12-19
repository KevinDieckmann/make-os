'use client';

// ─── Kopf-Knopf „Manni“ (13.12.): schaltet Vision Control ein und aus — nur am Rechner (am Handy gibt es Vision Control nicht). ────────

import { useEffect } from 'react';
import { ManniFigur } from './Figur';
import { FIGUR_FARBEN_MODUS } from '@/lib/manni/figur-zeichnung';
import { useMission } from './useMission';
import { assistentName } from '@/lib/make-one/assistent';

const ASSISTENT_NAME = assistentName();
import { FARBE, TIEF, TYP, VISION } from '@/lib/make-one/design';

export function MissionKnopf() {
  const { an, moeglich, modus, umschalten } = useMission();
  // Grafik 19.12.: der Knopf trägt den Ton des Modus (Business Petrol, Privat warm) — wie Vision Control selbst.
  const ton = VISION[modus].akzent;
  // ⌘⇧M (Strg⇧M) schaltet Vision Control von überall (Audit 18.12.) — nur, wo es möglich ist (Business).
  useEffect(() => {
    if (!moeglich) return;
    const taste = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'm') { e.preventDefault(); umschalten(); } };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [moeglich, umschalten]);
  // Der digitale CEO arbeitet nur im Business — im Privat-Bereich gibt es den Knopf nicht (13.12.).
  if (!moeglich) return null;
  return (
    <button type="button" onClick={umschalten} aria-pressed={an} className="mission-knopf kopf-knopf"
      title={an ? 'Vision Control verlassen (⌘⇧M)' : `Vision Control — alles im Gespräch mit ${ASSISTENT_NAME} (⌘⇧M)`} aria-keyshortcuts="Meta+Shift+M"
      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
        <div className="kopf-rund" style={{ display: 'grid', placeItems: 'center', borderRadius: '50%', border: `1px solid ${an ? TIEF.rand(ton) : FARBE.linieWeich}`, background: an ? TIEF.flaeche(ton) : FARBE.flaeche }}>
          <ManniFigur zustand={an ? 'freut' : 'ruhig'} groesse={30} farben={FIGUR_FARBEN_MODUS[modus]} />
        </div>
        <span className="wachstum-kopf-label" style={{ fontSize: TYP.mikro, color: an ? ton : FARBE.inkLeise }}>{ASSISTENT_NAME}</span>
      </div>
    </button>
  );
}
