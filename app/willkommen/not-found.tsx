// Landingpage aus (lib/instanz/landing.ts) oder gedrosselt: neutrale Seite ohne Namen der Anwendung (28.11.).
import type { Metadata } from 'next';
import { NichtDa } from '@/components/oeffentlich/NichtDa';
import { OEFFENTLICH_META } from '@/lib/oeffentlich/metadaten';

export const metadata: Metadata = { ...OEFFENTLICH_META, title: 'Seite nicht gefunden' };

export default function LandingNichtDa() {
  return <NichtDa text="Diese Seite ist im Moment nicht erreichbar." />;
}
