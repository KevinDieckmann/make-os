// ─── Landingpage — Datenschutzhinweis der Seite (28.11. abends) ──────────────────────────────────────────────────────────────────────
// Was beim Besuch der Landingpage und mit der Warteliste geschieht — Text der Warteliste aus EINER Stelle (`hinweisZeilen`,
// lib/warteliste/regeln.ts), Verantwortlicher aus der Datenschutz-Einrichtung. Nur Aussagen, die zum Verhalten passen: keine Tracker,
// keine fremden Schriften, auf dieser Seite keine Cookies (nur die Anmeldung setzt einen). Hinweis, keine Rechtsberatung.

import type { Metadata } from 'next';
import { OEFFENTLICH_META } from '@/lib/oeffentlich/metadaten';
import { Rechtsseite } from '@/components/landing/Rechtsseite';
import { rechtsseiteEingang } from '@/lib/instanz/rechtsseite-server';
import { landingAn, landingName } from '@/lib/instanz/landing';
import { verantwortlicherLaden } from '@/lib/datenschutz/einrichtung-server';
import { verantwortlicherText } from '@/lib/datenschutz/einrichtung';
import { hinweisZeilen } from '@/lib/warteliste/regeln';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function generateMetadata(): Promise<Metadata> {
  return { ...OEFFENTLICH_META, title: landingAn() ? `Datenschutz · ${landingName()}` : 'Seite nicht gefunden' };
}

export default async function Datenschutz() {
  await rechtsseiteEingang('datenschutz');
  const { v } = await verantwortlicherLaden();
  return (
    <Rechtsseite name={landingName()} titel="Datenschutz">
      {v ? (
        <>
          <h2>Verantwortlich</h2>
          <address>{v.name}{'\n'}{v.anschrift}{'\n'}{v.mail}</address>
          {v.dsb?.name && <p>Datenschutzbeauftragte Person: {v.dsb.name}{v.dsb.mail ? ` (${v.dsb.mail})` : ''}</p>}
          <h2>Beim Besuch dieser Seite</h2>
          <p>Diese Seite setzt keine Cookies, nutzt keine Analyse- oder Werbedienste und lädt keine Inhalte von fremden Servern — Schriften und Bilder liegen auf unserem eigenen Server.</p>
          <p>Damit die Seite sicher erreichbar bleibt, verarbeitet der Server beim Aufruf technisch notwendige Angaben wie eure IP-Adresse kurz im Arbeitsspeicher, um Missbrauch zu begrenzen (Art. 6 Abs. 1 lit. f DSGVO). Gespeichert wird dabei nichts.</p>
          <h2>Warteliste</h2>
          {hinweisZeilen(verantwortlicherText(v), v.mail).map(z => <p key={z}>{z}</p>)}
          {v.aufsicht && <><h2>Zuständige Aufsichtsbehörde</h2><address>{v.aufsicht}</address></>}
          <h2>Anmeldung</h2>
          <p>Wer schon dabei ist und sich anmeldet, bekommt einen technisch notwendigen Cookie für die Sitzung. Er gilt nur für die Anmeldung und dient keinem anderen Zweck.</p>
        </>
      ) : (
        <p>Der Datenschutzhinweis wird gerade eingerichtet. Solange nimmt die Warteliste keine Anfragen an.</p>
      )}
    </Rechtsseite>
  );
}
