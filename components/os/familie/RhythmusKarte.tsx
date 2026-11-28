'use client';

// „Unser Rhythmus“ (28.11., paar-rhythmus) — Karte auf Heute (Privat) und oben in Familie › Wir zwei.
// Vier Ebenen täglich · wöchentlich · monatlich · jährlich, abgeleitet vom Server (/api/familie/rhythmus, lib/familie/rhythmus.ts).
// Ruhig: keine Zähler, keine Streaks, kein „verpasst“ — offen heißt „wenn ihr mögt“. Eine offene Konflikt-Pause steht oben.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Karte, Ueberschrift } from '../ui';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import type { Rhythmus } from '@/lib/familie/rhythmus';

const uhr = (iso: string) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export function useRhythmus() {
  const [d, setD] = useState<{ rhythmus: Rhythmus; rueckblick: unknown } | null | undefined>(undefined);
  useEffect(() => {
    let lebt = true;
    fetch('/api/familie/rhythmus', { cache: 'no-store' }).then(r => r.json()).then(j => { if (lebt) setD(j?.ok ? j : null); }).catch(() => lebt && setD(null));
    return () => { lebt = false; };
  }, []);
  return d;
}

export function RhythmusKarte({ i = 0, titel }: { i?: number; titel?: string }) {
  const d = useRhythmus();
  if (!d) return null;
  const { rhythmus: r } = d;
  return (
    <Karte i={i}>
      <Ueberschrift farbe={LEUCHT.beziehung}>{titel ?? 'Unser Rhythmus'}</Ueberschrift>
      {r.pause && (
        <div style={{ padding: 12, borderRadius: 14, background: `${LEUCHT.beziehung}14`, marginBottom: 12, fontSize: TYP.body, color: C.ink }}>
          {r.pause.vorbei ? 'Ihr wolltet weiterreden — wenn ihr bereit seid.' : `Pause — ihr redet um ${uhr(r.pause.bis)} Uhr weiter.`}
        </div>
      )}
      <div style={{ fontSize: TYP.body, color: C.inkDim, marginBottom: 12 }}>{r.satz}</div>
      <div style={{ display: 'grid', gap: 14 }}>
        {r.ebenen.filter(e => e.punkte.length).map(e => (
          <div key={e.ebene} style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: C.inkLeise }}>{e.name}</span>
            {e.punkte.map(p => (
              <Link key={p.id} href={p.link} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, textDecoration: 'none', color: C.ink, fontSize: TYP.body }}>
                <span aria-hidden style={{ width: 10, height: 10, borderRadius: 999, flexShrink: 0, border: `1px solid ${LEUCHT.beziehung}`, background: p.stand === 'getan' ? LEUCHT.beziehung : 'transparent' }} />
                <span style={{ flex: 1 }}>{p.titel}</span>
                <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{p.stand === 'getan' ? 'schon da' : p.wann ?? ''}</span>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </Karte>
  );
}
