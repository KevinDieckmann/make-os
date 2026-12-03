import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Anmelden } from '@/components/zugang/Anmelden';
import { instanzArt } from '@/lib/instanz/art';
import { landingName } from '@/lib/instanz/landing';
import { begruessungKonto } from '@/lib/zugang/begruessung-server';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';

export const dynamic = 'force-dynamic';

// Persönlicher Begrüßungs-Link (03.12., lib/zugang/begruessung.ts): gültig → „Hallo <Vorname>“ + nur Passwort; sonst ein neutraler Satz,
// ohne Namen, ohne Hinweis, ob es den Link je gab. Die Adresse der Person steht nie in der Seite.
const appName = () => (instanzArt() === 'privat' ? landingName() : 'MAKE OS');
export function generateMetadata(): Metadata {
  return { title: `Anmelden · ${appName()}`, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

export default async function BegruessungSeite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const konto = await begruessungKonto(token).catch(() => null);
  if (!konto) {
    return (
      <div style={{ minHeight: '100dvh', background: C.grund, color: C.ink, fontFamily: SCHRIFT.text, display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="karte" style={{ width: 'min(420px, 100%)', padding: '30px 28px', textAlign: 'center', display: 'grid', gap: 14 }}>
          <div style={{ fontFamily: SCHRIFT.display, fontSize: 22, fontWeight: 700 }}>Dieser Link gilt nicht mehr</div>
          <p style={{ fontSize: TYP.bedien, color: C.inkDim, margin: 0, lineHeight: 1.5 }}>Melde dich einfach ganz normal an.</p>
          <Link href="/anmelden" style={{ color: C.aktiv, fontSize: TYP.bedien }}>Zur Anmeldung</Link>
        </div>
      </div>
    );
  }
  const vorname = (konto.name ?? '').trim().split(/\s+/)[0] || '';
  return <Suspense><Anmelden name={appName()} privat={instanzArt() === 'privat'} hallo={{ token, vorname }} /></Suspense>;
}
