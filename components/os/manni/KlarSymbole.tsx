'use client';

// ─── Vision Control › „Klarer Bildschirm“: die kleinen Symbole oben rechts (19.12. spät) ─────────────────────────────────────────────
// Statt fester Spalten: Gespräch · Freigaben (Zahl, roter Punkt bei Geld/Löschen) · Läuft (Zahl) · Heute wichtig. Ein Klick öffnet die Tafel,
// noch ein Klick, Esc oder ein Klick daneben schließt sie (klar-buehne.ts). Die Zahlen melden die Bausteine selbst (MissionRechts, Dock) —
// hier wird nichts abgefragt. Dazu der Umschalter der Ansicht je Gerät (Klar · Alles offen). Nur sichtbar, wenn Vision Control am Rechner an ist.

import { CheckCircle2, Columns3, ListOrdered, MessageSquare, Activity, Maximize2 } from 'lucide-react';
import { useMissionSichtbar } from './useMission';
import { ansichtSetzen, tafelUmschalten, useKlarStand } from './klar-buehne';
import type { KlarTafel } from './klar-zustand';

const SYMBOLE: { tafel: KlarTafel; wort: string; taste?: string; Bild: typeof MessageSquare }[] = [
  { tafel: 'gespraech', wort: 'Gespräch', taste: 'G', Bild: MessageSquare },
  { tafel: 'freigaben', wort: 'Freigaben', Bild: CheckCircle2 },
  { tafel: 'laeuft', wort: 'Läuft', Bild: Activity },
  { tafel: 'heute', wort: 'Heute wichtig', Bild: ListOrdered },
];

export function KlarSymbole() {
  const sichtbar = useMissionSichtbar();
  const s = useKlarStand();
  if (!sichtbar) return null;
  if (s.ansicht !== 'klar') {
    return (
      <span className="klar-symbole klar-symbole-alles">
        <button type="button" className="klar-symbol fassbar" onClick={() => ansichtSetzen('klar')} title="Klarer Bildschirm — nur Manni und die Eingabe" aria-label="Zur klaren Ansicht wechseln">
          <Maximize2 size={16} strokeWidth={1.9} aria-hidden />
        </button>
      </span>
    );
  }
  const zahl = (t: KlarTafel) => (t === 'freigaben' ? s.wartet : t === 'laeuft' ? s.laeuft : 0);
  return (
    <span className="klar-symbole" role="group" aria-label="Tafeln von Vision Control">
      {SYMBOLE.map(({ tafel, wort, taste, Bild }) => {
        const n = zahl(tafel);
        const auf = s.tafel === tafel;
        const rot = tafel === 'freigaben' && s.kritisch > 0;
        return (
          <button key={tafel} type="button" className="klar-symbol fassbar" data-auf={auf ? 'an' : undefined} aria-pressed={auf} onClick={() => tafelUmschalten(tafel)}
            aria-label={`${wort}${n ? ` · ${n}` : ''}${rot ? ' · etwas mit Geld oder Löschen wartet' : ''} — ${auf ? 'schließen' : 'öffnen'}`}
            title={`${wort}${taste ? ` (${taste})` : ''}`}>
            <Bild size={16} strokeWidth={1.9} aria-hidden />
            {n > 0 && <span className="klar-symbol-zahl">{n}</span>}
            {rot && <span className="klar-symbol-punkt krit-puls" aria-hidden />}
          </button>
        );
      })}
      <button type="button" className="klar-symbol fassbar" onClick={() => ansichtSetzen('alles')} title="Alles offen — Gespräch und Freigaben als feste Spalten" aria-label="Alles offen anzeigen">
        <Columns3 size={16} strokeWidth={1.9} aria-hidden />
      </button>
    </span>
  );
}
