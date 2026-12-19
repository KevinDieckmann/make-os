'use client';

// ─── Vision Control › Bühne als Raster (13.12., MANNI_PLAN.md › 12, B2) ─────────────────────────────────────────────────────────
// Ab zwei Fenstern legt sich das Raster über den Inhalt der Bühne: jede Ansicht ist die ECHTE Seite (eingebettet, `?fenster=1`) — man
// arbeitet darin wie sonst, alle Rechte prüft weiter der Server. Je Fenster: „Groß“ (normale Seite, Raster zu) und „Schließen“.
// Eine Ansicht allein ist kein Raster — dann ist die Seite selbst die Bühne.
// Prüfung 18.12.: das Raster verdeckt die Seite darunter (app/globals.css `.mission-raster ~ *`). Geht die Seite woanders hin (Pfeil im Dock, Link rechts,
// Suche), ist das keine der Ansichten im Raster — dann geht das Raster zu, sonst liefe der Wechsel unsichtbar darunter. Bleibt beim Schließen nur
// eine Ansicht übrig, wird sie zur Seite (kein Raster aus einem Fenster).

/** Der Pfad einer Fenster-Adresse (ohne Abfrage und Anker). */
const pfadVon = (href: string) => href.split(/[?#]/)[0];

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useMission } from './useMission';
import { fensterAdresse, fensterSetzen, useFenster } from './fenster';
import { FARBE, ECKE } from '@/lib/make-one/design';

export function MissionRaster() {
  const { an } = useMission();
  const liste = useFenster();
  const router = useRouter();
  const pfad = usePathname();
  const vorher = useRef(pfad);
  const listeRef = useRef(liste); listeRef.current = liste;
  useEffect(() => {
    if (vorher.current === pfad) return;
    vorher.current = pfad;
    const offen = listeRef.current;
    if (offen.length && !offen.some(f => pfadVon(f.href) === pfad)) fensterSetzen([]);
  }, [pfad]);
  if (!an || liste.length < 2) return null;
  const schliessen = (href: string) => {
    const rest = liste.filter(x => x.href !== href);
    if (rest.length === 1) { fensterSetzen([]); router.push(rest[0].href); } else fensterSetzen(rest);
  };
  const spalten = '1fr 1fr';
  const zeilen = liste.length <= 2 ? '1fr' : '1fr 1fr';
  // Ziele ≥ 44 px (19.12., Bewertung): „Groß“ und „Schließen“ sind die einzigen Griffe eines Fensters — auch mit dem Finger sicher zu treffen.
  const knopf = { minHeight: 44, minWidth: 44, padding: '0 12px', borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.inkDim, fontSize: 13, cursor: 'pointer' } as const;
  return (
    <section className="mission-raster" aria-label="Bühne mit mehreren Ansichten" style={{ gridTemplateColumns: spalten, gridTemplateRows: zeilen }}>
      {liste.map((f, i) => (
        <div key={f.href} style={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, border: `1px solid ${FARBE.linie}`, borderRadius: 14, overflow: 'hidden', background: FARBE.grund, gridColumn: liste.length === 3 && i === 2 ? '1 / span 2' : undefined }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px 4px 12px', borderBottom: `1px solid ${FARBE.linieWeich}` }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: FARBE.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.titel}</span>
            <button type="button" style={knopf} onClick={() => { fensterSetzen([]); router.push(f.href); }} title={`${f.titel} groß öffnen`}>Groß</button>
            <button type="button" style={{ ...knopf, width: 44, padding: 0 }} aria-label={`${f.titel} schließen`} onClick={() => schliessen(f.href)}>✕</button>
          </div>
          <iframe src={fensterAdresse(f.href)} title={f.titel} loading="lazy" style={{ flex: 1, width: '100%', border: 'none', background: FARBE.grund }} />
        </div>
      ))}
    </section>
  );
}
