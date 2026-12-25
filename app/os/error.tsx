'use client';
// Fehlerseite für alles unter /os (25.12., Bewertung „10/10“): bisher zeigte ein Absturz die nackte Next-Meldung. Jetzt ruhig, im eigenen
// Design, mit zwei Wegen — erneut versuchen oder zu Heute. Keine technische Meldung für die Nutzer, die Einzelheiten nur in der Konsole.
import { useEffect } from 'react';
import Link from 'next/link';
import { Seite, Leerzustand, Knopf } from '@/components/os/ui';
import { WEG } from '@/lib/wege';

export default function OsFehler({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.warn('[MAKE OS] Seite konnte nicht gezeichnet werden:', error?.digest ?? error); }, [error]);
  return (
    <Seite titel={null}>
      <Leerzustand symbol="↻" titel="Diese Seite konnte gerade nicht geladen werden"
        aktion={<div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}><Knopf haupt onClick={() => reset()}>Erneut versuchen</Knopf><Link href={WEG.heute()}><Knopf leise>Zu Heute</Knopf></Link></div>}>
        Eure Daten sind sicher — beim Zeichnen ist etwas schiefgegangen. Meist hilft ein zweiter Versuch.
      </Leerzustand>
    </Seite>
  );
}
