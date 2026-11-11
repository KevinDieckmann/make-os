// Ausgeschalteter Check (oder gedrosselt): neutrale Seite ohne Namen der Anwendung — auch unter der Adresse der Website (30.10.).
// Seit 11.11. in der dunklen Fassung des Checks (vorher hell wie die Buchung — ein Bruch, wenn der Check mitten im Besuch nicht erreichbar ist).
// Dieselben zwei Sätze wie components/oeffentlich/NichtDa.tsx, keine Links ins Innere, kein Name, kein Zeichen der Anwendung.
import type { Metadata } from 'next';
import s from '@/components/check/check.module.css';
import { OEFFENTLICH_META } from '@/lib/oeffentlich/metadaten';

export const metadata: Metadata = { ...OEFFENTLICH_META, title: 'Seite nicht gefunden' };

export default function CheckNichtDa() {
  return (
    <main className={`${s.seite} ${s.nichtDa}`}>
      <div className={s.nichtDaInnen}>
        <span className={s.nichtDaZeichen} aria-hidden />
        <h1 className={s.nichtDaTitel}>Diese Seite gibt es gerade nicht.</h1>
        <p className={s.nichtDaText}>Der Check ist im Moment nicht erreichbar. Bitte versuchen Sie es später noch einmal.</p>
      </div>
    </main>
  );
}
