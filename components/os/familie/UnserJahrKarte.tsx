'use client';

// „Unser Jahr“ (28.11., paar-rhythmus) — Rückblick in Familie › Wir zwei: dieser/letzter Monat und „Was wir dieses Jahr hatten“.
// Rein abgeleitet vom Server (/api/familie/rhythmus, lib/familie/rueckblick.ts), nur geteilte Einträge, keine Zahl, keine Bewertung.
import { useState } from 'react';
import { Karte, Ueberschrift, Segmente } from '../ui';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { ART_NAME, type RueckblickMonat } from '@/lib/familie/rueckblick';
import { useRhythmus } from './RhythmusKarte';

type Sicht = 'monat' | 'vormonat' | 'jahr';
interface Rueckblick { monat: RueckblickMonat; vormonat: RueckblickMonat; jahr: { jahr: number; monate: RueckblickMonat[] } }

const monatName = (m: string) => new Intl.DateTimeFormat('de-DE', { month: 'long' }).format(new Date(`${m}-15T12:00:00Z`));

function Monat({ m, mitTitel }: { m: RueckblickMonat; mitTitel?: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {mitTitel && <span style={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: C.inkLeise }}>{monatName(m.monat)}</span>}
      {m.eintraege.map((e, n) => (
        <div key={n} style={{ display: 'grid', gap: 2 }}>
          <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{ART_NAME[e.art]}</span>
          <span style={{ fontSize: TYP.body, color: C.ink, lineHeight: 1.45 }}>{e.text}</span>
        </div>
      ))}
    </div>
  );
}

export function UnserJahrKarte({ i = 0 }: { i?: number }) {
  const d = useRhythmus();
  const [sicht, setSicht] = useState<Sicht>('monat');
  if (!d) return null;
  const r = d.rueckblick as Rueckblick;
  const leer = <span style={{ fontSize: TYP.body, color: C.inkDim }}>Noch nichts Geteiltes hier — Wertschätzungen, Dates und gute Nachrichten erscheinen von selbst.</span>;
  return (
    <Karte i={i}>
      <Ueberschrift farbe={LEUCHT.beziehung}>Unser Jahr</Ueberschrift>
      <div style={{ marginBottom: 12 }}>
        <Segmente<Sicht> aktiv={sicht} onWahl={setSicht} liste={[{ id: 'monat', label: monatName(r.monat.monat) }, { id: 'vormonat', label: monatName(r.vormonat.monat) }, { id: 'jahr', label: String(r.jahr.jahr) }]} />
      </div>
      {sicht === 'jahr'
        ? (r.jahr.monate.length ? <div style={{ display: 'grid', gap: 16 }}><span style={{ fontSize: TYP.body, color: C.inkDim }}>Was wir dieses Jahr hatten</span>{r.jahr.monate.map(m => <Monat key={m.monat} m={m} mitTitel />)}</div> : leer)
        : (r[sicht].eintraege.length ? <Monat m={r[sicht]} /> : leer)}
    </Karte>
  );
}
