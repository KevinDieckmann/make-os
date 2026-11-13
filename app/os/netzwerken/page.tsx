import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { NetzwerkenSeite } from '@/components/os/netzwerken/Netzwerken';
import { crmQuelleLesen } from '@/lib/brevo/quelle-server';
import { BREVO_KENNZAHLEN_HINWEIS } from '@/lib/brevo/sicht';

// Netzwerken (02.10.): Karte fotografieren, Person erfassen, Abendbericht — handyzuerst. `?bericht=<Event>` öffnet den Abendbericht.
// Brevo (13.11., Paket B): führt Brevo das CRM, leitet die Seite auf die Kennzahlen der Markttraktion (mit Hinweis). Der Abendbericht
// (`?bericht=`) bleibt offen — bestehende Danke-Mails lassen sich so noch vermerken; neue Erfassungen lehnt der Server ab (409).
export default async function NetzwerkenPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await props.searchParams;
  if (!sp.bericht && (await crmQuelleLesen()) === 'brevo') redirect(BREVO_KENNZAHLEN_HINWEIS);
  return <Suspense><NetzwerkenSeite /></Suspense>;
}
