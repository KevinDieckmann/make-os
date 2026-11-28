// ─── Landingpage — Rahmen der Rechtstexte (28.11. abends): Impressum und Datenschutz der Instanz ──────────────────────────────────────
// Eigene Seiten unter /willkommen (middleware.ts `landingOffen` öffnet genau diese zwei Pfade), damit die Landingpage nie auf eine Seite
// hinter einer Anmeldung verlinkt. Inhalte NUR aus der Datenschutz-Einrichtung bzw. der Umgebung (Plattform-Regel) — nie fest im Code.

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { LANDING_PFAD } from '@/lib/instanz/landing';
import s from './landing.module.css';

export function Rechtsseite({ name, titel, children }: { name: string; titel: string; children: ReactNode }) {
  return (
    <main className={s.seite}>
      <div className={s.innen}>
        <header className={s.kopf}>
          <span className={s.marke}>{name.toLocaleLowerCase('de-DE')}</span>
          <Link className={s.zurueck} href={LANDING_PFAD}><ArrowLeft size={18} aria-hidden="true" />Zur Startseite</Link>
        </header>
        <article className={s.text}>
          <h1>{titel}</h1>
          {children}
        </article>
      </div>
    </main>
  );
}
