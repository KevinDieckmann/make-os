import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { MarkttraktionSeite } from '@/components/os/crm/Markttraktion';
import { aliasWeiterleitung } from '@/lib/crm/kennung-alias';
import { crmQuelleLesen } from '@/lib/brevo/quelle-server';
import { brevoUmleitung } from '@/lib/brevo/sicht';

// Kennungs-Umzug (29.09., Paket D-C #35): alte Links auf eine Kontakt-Kennung (`?k=c-<alt>`, `?kontakt=`, aus Notizen,
// Lesezeichen, WEG.akte/kontakt) leiten auf die neue Kennung weiter (lib/crm/kennung-alias.ts). Nachgeschlagen wird nur,
// wenn `k`/`kontakt` wie eine Kontakt-Kennung aussieht.
// Brevo (13.11., Paket B): führt Brevo das CRM, landen Kontakte, Firmen, Deals, Follow-up, Qualifizierung, CRM-nahes Marketing, Auswertung und
// neue Angebote mit Hinweis auf der Kennzahlen-Seite — serverseitig, nie nur ausgeblendet (lib/brevo/sicht.ts `brevoUmleitung`).
export default async function MarkttraktionPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await props.searchParams;
  const ziel = await aliasWeiterleitung('/os/markttraktion', sp);
  if (ziel) redirect(ziel);
  if ((await crmQuelleLesen()) === 'brevo') {
    const eins = (n: string) => { const v = sp[n]; return Array.isArray(v) ? v[0] ?? null : v ?? null; };
    const brevo = brevoUmleitung({ s: eins('s'), a: eins('a'), k: eins('k') });
    if (brevo) redirect(brevo);
  }
  return <Suspense><MarkttraktionSeite /></Suspense>;
}
