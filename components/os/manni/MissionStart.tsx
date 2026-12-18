'use client';

// ─── /os/manni — Vision Control: der digitale CEO (13.12., MANNI_PLAN.md › E5 + 8) ──────────────────────────────────────────────────
// Kevin 13.12.: „MAKE OS wird dann zum digitalen CEO … nichts reinnehmen, was privat ist … die Sales-Zahlen kommen über das Akquise-System.“
// Die Seite gehört zum Business: im Privat-Bereich bietet sie nur den Wechsel an (Vision Control ist dort aus, useMission). Am Rechner schaltet
// sie Vision Control ein; darunter die festen CEO-Läufe (CeoLaeufe) und die Zonen kurz erklärt. Am Handy: der bekannte Chat unten rechts.

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Seite, Karte, Knopf } from '../ui';
import { ManniFigur } from './Figur';
import { useMission } from './useMission';
import { CeoLaeufe } from './CeoLaeufe';
import { CockpitUebernahme } from './CockpitUebernahme';
import { assistentName } from '@/lib/make-one/assistent';
import { FARBE } from '@/lib/make-one/design';

const ASSISTENT_NAME = assistentName();

const ZONEN: { titel: string; text: string; beispiel: string }[] = [
  { titel: `Links: ${ASSISTENT_NAME}`, text: 'Sprich oder schreib, was zu tun ist. Er kennt Brain, Aufgaben, Termine, Markttraktion, Mandate und Finanzen des Business und gibt Fachaufträge an die Heads weiter.', beispiel: '„Was brennt diese Woche, und was ist die eine Sache für heute?“' },
  { titel: 'Mitte: die Bühne', text: `Hier öffnet ${ASSISTENT_NAME} die Ansicht, über die ihr sprecht — echte Seiten von MAKE OS, in denen du direkt weiterarbeiten kannst.`, beispiel: '„Zeig mir die offenen Rechnungen.“' },
  { titel: 'Rechts: Plan & Freigaben', text: `Was heute wichtig ist und alles, was ${ASSISTENT_NAME} vorbereitet hat — Aufgaben, Entscheidungen, Entwürfe. Nichts verlässt das System ohne deinen Klick.`, beispiel: 'Die Top 3 der Woche warten auf deine Bestätigung.' },
];

export function MissionStart() {
  const { an, moeglich, setzen } = useMission();
  const router = useRouter();
  useEffect(() => { if (moeglich) setzen(true); }, [moeglich, setzen]);

  if (!moeglich) {
    return (
      <Seite titel="Vision Control">
        <Karte>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
            <ManniFigur zustand="ruhig" groesse={96} />
            <div style={{ flex: '1 1 260px', fontSize: 15, lineHeight: 1.55, color: FARBE.ink }}>
              Vision Control ist dein digitaler CEO und arbeitet nur im Business. Privates bleibt draußen.
            </div>
          </div>
          <div style={{ marginTop: 14 }}><Knopf haupt onClick={() => router.push('/os/manni?space=business')}>Zum Business wechseln</Knopf></div>
        </Karte>
      </Seite>
    );
  }

  return (
    <Seite titel="Vision Control" unter={`Dein digitaler CEO: mit ${ASSISTENT_NAME} die Vision weiterbauen und die Firma im Gespräch führen.`}
      rechts={<Knopf leise onClick={() => setzen(!an)}>{an ? 'Vision Control verlassen' : 'Vision Control einschalten'}</Knopf>}>
      <Karte>
        <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          <ManniFigur zustand="freut" groesse={120} />
          <div style={{ flex: '1 1 280px', fontSize: 16, lineHeight: 1.55, color: FARBE.ink }}>
            Hallo, ich bin {ASSISTENT_NAME}, dein digitaler CEO. Sag mir links, woran wir arbeiten — ich hole die passende Ansicht in die Mitte,
            warne früh, wenn etwas brennt, und lege alles, was deine Zustimmung braucht, rechts bereit.
          </div>
        </div>
      </Karte>
      <CeoLaeufe />
      <CockpitUebernahme />
      {/* Die Zonen gibt es nur am Rechner (Vision Control ab 1024 px) — am Handy erklären sie nichts, was man sieht (Audit 18.12., app/globals.css). */}
      <div className="mission-zonen">
        {ZONEN.map((z, i) => (
          <Karte key={z.titel} i={i + 2}>
            <div style={{ fontSize: 16, fontWeight: 650, color: FARBE.ink }}>{z.titel}</div>
            <p style={{ fontSize: 14, lineHeight: 1.55, color: FARBE.inkDim, margin: '6px 0 0' }}>{z.text}</p>
            <p style={{ fontSize: 13, color: FARBE.inkLeise, margin: '8px 0 0' }}>Zum Beispiel: {z.beispiel}</p>
          </Karte>
        ))}
        <Karte i={5}>
          <div style={{ fontSize: 16, fontWeight: 650, color: FARBE.ink }}>Tastatur</div>
          <p style={{ fontSize: 14, lineHeight: 1.7, color: FARBE.inkDim, margin: '6px 0 0' }}>
            ⌘J ins Eingabefeld · ⌘⇧M Vision Control an/aus · Esc hält eine Antwort an · / zeigt Befehle · ↑ holt die letzte Frage · Leertaste halten (Feld leer) = sprechen · ⌘↵ gibt die markierte Karte frei · ⌘K „{ASSISTENT_NAME} fragen“.
          </p>
        </Karte>
      </div>
    </Seite>
  );
}
