// ─── Landingpage — Impressum der Instanz (28.11. abends) ─────────────────────────────────────────────────────────────────────────────
// Angaben nach § 5 DDG aus dem Verantwortlichen der Datenschutz-Einrichtung (System › Datenschutz bzw. MAKE_OS_VERANTWORTLICHER_*),
// Register und USt-IdNr. aus MAKE_OS_IMPRESSUM_REGISTER / MAKE_OS_IMPRESSUM_USTID. Ohne Verantwortlichen: „wird gerade eingerichtet“.
// Hinweis, keine Rechtsberatung — Text einmal gegenlesen lassen.

import type { Metadata } from 'next';
import { OEFFENTLICH_META } from '@/lib/oeffentlich/metadaten';
import { Rechtsseite } from '@/components/landing/Rechtsseite';
import { rechtsseiteEingang } from '@/lib/instanz/rechtsseite-server';
import { impressumZusatz, landingAn, landingName } from '@/lib/instanz/landing';
import { verantwortlicherLaden } from '@/lib/datenschutz/einrichtung-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function generateMetadata(): Promise<Metadata> {
  return { ...OEFFENTLICH_META, title: landingAn() ? `Impressum · ${landingName()}` : 'Seite nicht gefunden' };
}

export default async function Impressum() {
  await rechtsseiteEingang('impressum');
  const { v } = await verantwortlicherLaden();
  const zusatz = impressumZusatz();
  return (
    <Rechtsseite name={landingName()} titel="Impressum">
      {v ? (
        <>
          <h2>Angaben nach § 5 DDG</h2>
          <address>{v.name}{'\n'}{v.anschrift}</address>
          {v.vertretung && <p>Vertreten durch: {v.vertretung}</p>}
          <h2>Kontakt</h2>
          <p>E-Mail: <a href={`mailto:${v.mail}`}>{v.mail}</a>{v.telefon ? <><br />Telefon: {v.telefon}</> : null}</p>
          {zusatz.register && <><h2>Registereintrag</h2><p>{zusatz.register}</p></>}
          {zusatz.ustId && <><h2>Umsatzsteuer</h2><p>Umsatzsteuer-Identifikationsnummer: {zusatz.ustId}</p></>}
          <h2>Verantwortlich für den Inhalt</h2>
          <p>{v.vertretung || v.name}, Anschrift wie oben.</p>
        </>
      ) : (
        <p>Das Impressum wird gerade eingerichtet. Bitte schaut bald wieder vorbei.</p>
      )}
    </Rechtsseite>
  );
}
