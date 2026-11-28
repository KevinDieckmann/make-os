'use client';

// Karte „Maki spielt mit euch“ in Familie › Wir zwei (nur Private App) — öffnet dasselbe Spiel-Fenster wie Maki auf Heute.
import { Karte, Knopf } from '../ui';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { MakiFigur } from './MakiFigur';
import { MakiSpieleHost, makiSpieleOeffnen } from './Spiele';

export function MakiSpieleKarte() {
  return (
    <Karte i={1}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <MakiFigur groesse={64} zustand="bereit" onAntippen={makiSpieleOeffnen} titel="Maki — spielen" />
        <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
          <div style={{ fontSize: TYP.body, color: C.inkDim, lineHeight: 1.45 }}>Wie gut kennst du mich? · Frage des Tages · Date-Glücksrad · Kleine Mutprobe</div>
          <Knopf haupt onClick={makiSpieleOeffnen}>Spielen</Knopf>
        </div>
      </div>
      <MakiSpieleHost />
    </Karte>
  );
}
