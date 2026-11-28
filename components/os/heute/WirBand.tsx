'use client';

// ─── MAKE OS — Wir-Band: der Kopf von „Heute“ in der privaten Instanz (28.11., Abendlicht) ─────────────────────────────────────
// Statt des Privat-Scores (eine Zahl) steht oben das Paar: zwei Herzen, verbunden durch einen warmen Lichtfaden, darunter ein Satz
// in Worten (lib/familie/wir-satz.ts) und höchstens ein sanfter Vorschlag. Daten nur aus /api/familie (Sicht-Filter des Servers) —
// ohne Haushalt oder Familie zeichnet die Karte nichts. Namen kommen aus den Konten, nie aus dem Code.

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { ABENDLICHT_PAAR } from '@/lib/make-one/abendlicht';
import { wirSatz } from '@/lib/familie/wir-satz';
import type { Rhythmus } from '@/lib/familie/logik';
import { Karte } from '../ui';

interface FamilieKurz { ok?: boolean; person?: string; rhythmus?: Rhythmus; mitglieder?: { person: string; name: string }[] }

function Herz({ name, farbe }: { name: string; farbe: string }) {
  return (
    <span aria-hidden style={{ width: 44, height: 44, borderRadius: '50%', display: 'grid', placeItems: 'center', flex: '0 0 auto',
      background: `radial-gradient(circle at 35% 30%, ${farbe}55, ${farbe}22 70%)`, border: `1px solid ${farbe}99`, boxShadow: `0 0 22px -6px ${farbe}`,
      color: C.ink, fontFamily: SCHRIFT.display, fontSize: 18, fontWeight: 600 }}>{name.charAt(0).toUpperCase()}</span>
  );
}

export function WirBand() {
  const [d, setD] = useState<FamilieKurz | null | undefined>(undefined);
  useEffect(() => {
    let aus = false;
    fetch('/api/familie').then(r => (r.ok ? r.json() : null)).then(x => { if (!aus) setD(x?.ok ? x : null); }).catch(() => { if (!aus) setD(null); });
    return () => { aus = true; };
  }, []);
  if (!d?.rhythmus) return null;
  const ich = d.mitglieder?.find(m => m.person === d.person);
  const andere = d.mitglieder?.find(m => m.person !== d.person);
  const { satz, vorschlag } = wirSatz(d.rhythmus);
  const namen = ich && andere ? `${ich.name} & ${andere.name}` : 'Wir';
  return (
    <Karte i={0} style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', flex: '0 0 auto' }} aria-hidden>
          <Herz name={ich?.name ?? '♥'} farbe={ABENDLICHT_PAAR.eins} />
          <span style={{ width: 46, height: 2, borderRadius: 2, background: `linear-gradient(90deg, ${ABENDLICHT_PAAR.eins}, ${ABENDLICHT_PAAR.zwei})`, boxShadow: `0 0 12px ${ABENDLICHT_PAAR.zwei}` }} />
          {andere ? <Herz name={andere.name} farbe={ABENDLICHT_PAAR.zwei} /> : <span style={{ width: 44 }} />}
        </div>
        <div style={{ display: 'grid', gap: 4, minWidth: 0, flex: '1 1 240px' }}>
          <span style={{ fontSize: TYP.mikro, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: C.aktiv }}>{namen}</span>
          <span style={{ fontFamily: SCHRIFT.display, fontSize: TYP.titel, lineHeight: 1.3, color: C.ink }}>{satz}</span>
          {vorschlag && <span style={{ fontSize: TYP.body, color: C.inkDim }}>{vorschlag}</span>}
        </div>
        <Link href="/os/familie" style={{ color: C.aktiv, fontSize: TYP.body, fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}>Zu euch ›</Link>
      </div>
    </Karte>
  );
}
