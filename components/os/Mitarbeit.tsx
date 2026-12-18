'use client';

// ─── Wer ist gerade da? (24.09., zu zweit arbeiten) ─────────────────────────
// Kevin: „Wenn wir beide in der Software arbeiten, müssen wir alles perfekt
// zusammen ausarbeiten können.“ Einzeländerungen verhindern, dass sich zwei
// ganze Listen überschreiben. Ändern beide DENSELBEN Eintrag, gewinnt der
// letzte Klick — deshalb sichtbar machen: „Malin ist gerade hier.“
// Meldet alle 30 Sekunden die eigene Seite (Person kommt serverseitig aus der
// Sitzung) und zeigt, wer sonst gerade in MAKE OS ist.

import { hauch } from '@/lib/make-one/hauch';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { FARBE as C, SCHRIFT } from '@/lib/make-one/design';
import { LEUCHT } from '@/lib/make-one/design';
import { useSpace } from '@/hooks/useSpace';

interface Aktiv { person: string; name: string; pfad: string; seitSek: number }

const BEREICH: [RegExp, string][] = [
  [/^\/os\/finanzen/, 'Finanzen'], [/^\/os\/controlling/, 'Controlling'], [/^\/os\/aufgaben/, 'Aufgaben'], [/^\/os\/gesundheit/, 'Gesundheit'],
  [/^\/os\/inbox/, 'Inbox'], [/^\/os\/(markttraktion|crm)/, 'Markttraktion'], [/^\/os\/(netzwerk|kontakte)/, 'Kontakte'], [/^\/os\/wissen/, 'Brain'], [/^\/os\/?$/, 'Heute'],
];
const bereich = (pfad: string) => BEREICH.find(([r]) => r.test(pfad))?.[1] ?? 'MAKE OS';

export function Mitarbeit() {
  const pfad = usePathname() ?? '/os';
  const { space } = useSpace();
  const [andere, setAndere] = useState<Aktiv[]>([]);
  useEffect(() => {
    let weg = false;
    const melden = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        // Seit 26.09. spät auch Abfrage und Modus: daraus misst der Server die Zeit je Space und Bereich (Zeit & Fokus).
        // Tempo (27.09.): die Meldung bringt die Antwort gleich mit — ein Aufruf statt zwei, jede Minute statt alle 30 s.
        const d = await fetch('/api/state/anwesenheit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pfad: pfad.startsWith('/os/markttraktion') ? `${pfad}${window.location.search}` : pfad, suche: window.location.search, space }) }).then(r => r.json());
        if (!weg) setAndere(((d.aktiv ?? []) as Aktiv[]).filter(a => a.person !== d.ich));
      } catch { /* still */ }
    };
    void melden();
    const t = setInterval(melden, 60_000);
    return () => { weg = true; clearInterval(t); };
  }, [pfad, space]);
  // Auf der Netzwerken-Seite (Handy, eine Hand, Aktionsleiste unten) stört die schwebende Pille nur.
  if (!andere.length || pfad.startsWith('/os/netzwerken')) return null;
  return (
    // Immer sichtbar (18.10.): im Streifen der Ablage unten neben der Manni-Kugel (`.os-mitarbeit` in app/globals.css), mehrere in einer
    // Reihe — `<main>` endet über dem Streifen, die Plakette liegt nie auf einem Knopf (vorher wich sie beim Lesen aus).
    <div style={{ position: 'fixed', zIndex: 60, display: 'flex', alignItems: 'center', gap: 6, pointerEvents: 'none' }} className="os-mitarbeit">
      {andere.map(a => {
        const hier = a.pfad.split('?')[0] === pfad;
        return (
          <Link key={a.person} href={a.pfad} className={hier ? undefined : 'os-mitarbeit-fern'} style={{ pointerEvents: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8, padding: '7px 12px', borderRadius: 999, textDecoration: 'none', flex: '0 0 auto', whiteSpace: 'nowrap',
            background: 'rgba(20,24,26,.92)', border: `1px solid ${hier ? LEUCHT.beziehung : hauch(.08)}`, color: C.ink, fontFamily: SCHRIFT.text, fontSize: 12.5, boxShadow: '0 6px 20px -8px rgba(0,0,0,.6)' }}
            title={hier ? 'Ihr seid auf derselben Seite — ändert nicht gleichzeitig denselben Eintrag.' : 'Klick: dorthin wechseln'}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: LEUCHT.beziehung, boxShadow: `0 0 8px ${LEUCHT.beziehung}33` }} />
            {hier ? <><b>{a.name}</b>&nbsp;ist auch hier</> : <><b>{a.name}</b>&nbsp;ist in {bereich(a.pfad)}</>}
          </Link>
        );
      })}
    </div>
  );
}
