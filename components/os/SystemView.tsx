'use client';

// ─── MAKE OS — Einstellungen (bis 08.10. „System“, Adresse bleibt /os/system) ─
// Aufräumen Etappe 1 (Kevin 08.10.: „ich weiß gar nicht mehr wo alles ist“): vier klare Gruppen, jede Seite genau einmal —
// Konto & Sicherheit · Verbindungen · Daten & Datenschutz · Betrieb (Liste in lib/make-one/einstellungen.ts). Manni, Agenten,
// Freigaben, Loops und Brain liegen unter Manni in der Leiste; Research, Content, Meeting, Board und Prospecting über Manni › Agenten.

import { hauch } from '@/lib/make-one/hauch';
import Link from 'next/link';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Seite, Karte, Ueberschrift, Liste, Zeile } from './ui';
import { Flaeche, Kachel } from './flaeche/Flaeche';
import { MeldenKnopf } from './Leiste';
import { DemoKarte } from './DemoKarte';
import { einstellungenFuer } from '@/lib/make-one/einstellungen';
import { useNurBusiness } from './useInhaber';
import { instanzArt } from '@/lib/instanz/art';

export function SystemView() {
  // Head of IT und Wege ins Private nur für volle Mitglieder, nie für ein Konto „nur Business“ (15.10., Abnahme 2 B8 — die Routen lehnen ab).
  const gruppen = einstellungenFuer({ nurBusiness: useNurBusiness() });
  return (
    <Seite titel="Einstellungen"
      // Am Handy steht in der Leiste unten Netzwerken — „Problem oder Idee melden“ bleibt hier und im Blatt von Privat/Business erreichbar.
      rechts={instanzArt() === 'privat' ? undefined : <MeldenKnopf zu={false} stil={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 14px', borderRadius: 11, border: `1px solid ${hauch(.1)}`, background: hauch(.04), color: C.ink, cursor: 'pointer', fontSize: TYP.bedien, fontWeight: 600 }} />}>
      {/* Nur in einer Demo-Instanz und nur für ihren Inhaber (GET /api/demo — sonst 404, die Karte bleibt weg). */}
      <DemoKarte />
      {/* Fläche „system“ wie bisher: die alten Kacheln (andere Kennungen) fallen beim Lesen weg, eigene Widgets bleiben. */}
      <Flaeche seite="system">
      {gruppen.map((g, i) => (
        <Kachel key={g.id} id={g.id} titel={g.titel} breite={3}>
        <Karte i={i}>
          <Ueberschrift>{g.titel}</Ueberschrift>
          <Liste>
            {g.eintraege.map(e => (
              <Link key={e.href} href={e.href} style={{ textDecoration: 'none', color: 'inherit' }}>
                <Zeile onClick={() => {}} titel={e.label} unter={e.was} rechts={<span style={{ color: C.inkLeise }}>›</span>} />
              </Link>
            ))}
          </Liste>
        </Karte>
        </Kachel>
      ))}
      </Flaeche>
    </Seite>
  );
}
