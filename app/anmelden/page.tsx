import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Anmelden } from '@/components/zugang/Anmelden';
import { instanzArt } from '@/lib/instanz/art';
import { landingName } from '@/lib/instanz/landing';

export const dynamic = 'force-dynamic';

// Private App (29.11., Klicktest): Name und Ton der Instanz statt „MAKE OS“ und Betriebs-Wörtern.
const appName = () => (instanzArt() === 'privat' ? landingName() : 'MAKE OS');
export function generateMetadata(): Metadata {
  return { title: `Anmelden · ${appName()}` };
}

// Suspense, weil useSearchParams beim Vorrendern sonst die ganze Seite
// dynamisch macht — hier soll nur das Formular auf die Adresse schauen.
export default function AnmeldenSeite() {
  return <Suspense><Anmelden name={appName()} privat={instanzArt() === 'privat'} /></Suspense>;
}
