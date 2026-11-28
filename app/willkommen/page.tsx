// ─── Landingpage der privaten App (28.11.) — `/willkommen` ──────────────────────────────────────────────────────────────────────────
// Ohne Sitzung erreichbar (middleware.ts `landingOffen`; `/` ohne Sitzung leitet hierher). NUR in einer Instanz der Art `privat` mit
// `MAKE_OS_LANDING=an` (lib/instanz/landing.ts) — sonst 404 (not-found.tsx). Kopfdaten ohne Grundgerüst der Anwendung (lib/oeffentlich/metadaten.ts).
// Die Warteliste-Form erscheint nur mit eingerichtetem Verantwortlichen (`wartelisteBereit`) — sonst „öffnet bald“.

import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { OEFFENTLICH_META } from '@/lib/oeffentlich/metadaten';
import { Landing } from '@/components/landing/Landing';
import { pruefe, fehlschlag, adresseAusKoepfen, netzVon } from '@/lib/zugang/drossel';
import { landingAn, landingImpressum, landingName, landingPreise } from '@/lib/instanz/landing';
import { wartelisteBereit, wartelisteStempel } from '@/lib/warteliste/server';
import { SITZUNG_COOKIE, sitzungPruefen, sitzungsGeheimnis } from '@/lib/zugang/sitzung';
import { UG_NAME } from '@/lib/einheiten';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** So viele Aufrufe der Seite je Netz und Viertelstunde frei, danach wächst die Wartezeit (wie Check, Buchung, Kontaktformular). */
const SEITE_FREI = 40;

export async function generateMetadata(): Promise<Metadata> {
  return { ...OEFFENTLICH_META, title: landingAn() ? `${landingName()} · Euer Zuhause für Familie, Beziehung und Zukunft` : 'Seite nicht gefunden' };
}

export default async function Willkommen() {
  if (!landingAn()) notFound();
  const netz = netzVon(adresseAusKoepfen(await headers()));
  const schluessel = `landing-seite:${netz}`;
  if (!pruefe(schluessel).erlaubt) notFound();
  fehlschlag(schluessel, Date.now(), SEITE_FREI);
  const bereit = await wartelisteBereit();
  // Nur für den Knopf oben („Anmelden“ bzw. „Zur App“) — die Middleware reicht hier keine Person weiter; die App prüft selbst.
  let angemeldet = false;
  try { angemeldet = !!(await sitzungPruefen(sitzungsGeheimnis(), (await cookies()).get(SITZUNG_COOKIE)?.value)); } catch { angemeldet = false; }
  return <Landing name={landingName()} absender={UG_NAME} impressum={landingImpressum()} angemeldet={angemeldet} hinweis={bereit?.hinweis ?? null} stempel={bereit ? wartelisteStempel() : null} preise={landingPreise()} />;
}
