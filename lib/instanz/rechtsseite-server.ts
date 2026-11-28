// ─── Rechtsseiten der Landingpage (28.11. abends) — gemeinsame Eingangsprüfung ───────────────────────────────────────────────────────
// Nur mit eingeschalteter Landingpage (sonst 404), gedrosselt wie /willkommen (eigener Schlüssel je Netz).

import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { pruefe, fehlschlag, adresseAusKoepfen, netzVon } from '@/lib/zugang/drossel';
import { landingAn } from './landing';

const FREI = 40;

export async function rechtsseiteEingang(art: 'impressum' | 'datenschutz'): Promise<void> {
  if (!landingAn()) notFound();
  const schluessel = `landing-${art}:${netzVon(adresseAusKoepfen(await headers()))}`;
  if (!pruefe(schluessel).erlaubt) notFound();
  fehlschlag(schluessel, Date.now(), FREI);
}
