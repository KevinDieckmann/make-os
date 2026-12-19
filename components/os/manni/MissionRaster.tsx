'use client';

// ─── Vision Control › Bühne als Raster (13.12., MANNI_PLAN.md › 12, B2) ─────────────────────────────────────────────────────────
// Ab zwei Fenstern legt sich das Raster über den Inhalt der Bühne: jede Ansicht ist die ECHTE Seite (eingebettet, `?fenster=1`) — man
// arbeitet darin wie sonst, alle Rechte prüft weiter der Server. Je Fenster: „Groß“ (normale Seite, Raster zu) und „Schließen“.
// Eine Ansicht allein ist kein Raster — dann ist die Seite selbst die Bühne.
// Prüfung 18.12.: das Raster verdeckt die Seite darunter (app/globals.css `.mission-raster ~ *`). Geht die Seite woanders hin (Pfeil im Dock, Link rechts,
// Suche), ist das keine der Ansichten im Raster — dann geht das Raster zu, sonst liefe der Wechsel unsichtbar darunter. Bleibt beim Schließen nur
// eine Ansicht übrig, wird sie zur Seite (kein Raster aus einem Fenster).
// Geschmeidig (19.12. abends, buehne-staffel.ts; app/globals.css › „Vision · Bewegung“): neue Fenster gleiten gestaffelt herein (`--staffel`),
// NUR über transform/opacity; jedes Fenster hält seinen Platz mit einem Platzhalter gleicher Größe, die eingebettete Seite blendet erst nach
// `load` ein (kein weißes Aufblitzen, kein Springen). Schließen gleitet kurz hinaus. Solange etwas gleitet, zeichnen Erde und Licht gedrosselt
// (`bewegungMelden`). „Weniger Bewegung“: alles sofort, ohne Gleiten.

/** Der Pfad einer Fenster-Adresse (ohne Abfrage und Anker). */
const pfadVon = (href: string) => href.split(/[?#]/)[0];

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useMission } from './useMission';
import { fensterAdresse, fensterSetzen, useFenster, type Fenster } from './fenster';
import { BUEHNE_DAUER_MS, neueFenster, rasterLage, staffelVerzug } from './buehne-staffel';
import { bewegungMelden } from '@/lib/make-one/bewegungs-takt';
import { FARBE, ECKE } from '@/lib/make-one/design';
import { useRuhig } from '../kugel/Kugel';

export function MissionRaster() {
  const { an } = useMission();
  const liste = useFenster();
  const router = useRouter();
  const pfad = usePathname();
  const ruhig = useRuhig();
  const vorher = useRef(pfad);
  const listeRef = useRef(liste); listeRef.current = liste;
  useEffect(() => {
    if (vorher.current === pfad) return;
    vorher.current = pfad;
    const offen = listeRef.current;
    if (offen.length && !offen.some(f => pfadVon(f.href) === pfad)) fensterSetzen([]);
  }, [pfad]);

  // Staffel: welche Fenster sind gegenüber dem letzten Bild NEU — nur die gleiten herein (CSS-Animation beim Erscheinen), die stehenden bleiben
  // ruhig. Der Verzug eines Fensters wird EINMAL beim Erscheinen festgelegt und ändert sich danach nie (sonst spränge eine laufende Animation).
  const gezeigt = useRef<Fenster[]>([]);
  const verzug = useRef(new Map<string, number>());
  const staffel = neueFenster(gezeigt.current, liste);
  for (const [href, nr] of staffel) if (!verzug.current.has(href)) verzug.current.set(href, staffelVerzug(nr, ruhig));
  useEffect(() => {
    if (staffel.size) bewegungMelden(BUEHNE_DAUER_MS + staffelVerzug(staffel.size - 1));
    gezeigt.current = liste;
    for (const href of Array.from(verzug.current.keys())) if (!liste.some(f => f.href === href)) verzug.current.delete(href);
  });
  const [geht, setGeht] = useState<string | null>(null);

  if (!an || liste.length < 2) return null;
  const schliessen = (href: string) => {
    const weiter = () => {
      setGeht(null);
      const rest = listeRef.current.filter(x => x.href !== href);
      if (rest.length === 1) { fensterSetzen([]); router.push(rest[0].href); } else fensterSetzen(rest);
    };
    if (ruhig) { weiter(); return; }
    // Kurz hinausgleiten (transform/opacity), dann erst aus dem Raster nehmen.
    setGeht(href); bewegungMelden(BUEHNE_DAUER_MS);
    window.setTimeout(weiter, Math.round(BUEHNE_DAUER_MS * 0.55));
  };
  const lage = rasterLage(liste.length);
  // Ziele ≥ 44 px (19.12., Bewertung): „Groß“ und „Schließen“ sind die einzigen Griffe eines Fensters — auch mit dem Finger sicher zu treffen.
  const knopf = { minHeight: 44, minWidth: 44, padding: '0 12px', borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.inkDim, fontSize: 13, cursor: 'pointer' } as const;
  return (
    <section className="mission-raster" data-staffel={ruhig ? 'aus' : 'an'} aria-label="Bühne mit mehreren Ansichten" style={{ gridTemplateColumns: lage.spalten, gridTemplateRows: lage.zeilen }}>
      {liste.map((f, i) => {
        return (
          <div key={f.href} className="mission-fenster" data-geht={geht === f.href ? 'an' : undefined}
            style={{ '--staffel': `${verzug.current.get(f.href) ?? 0}ms`, display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, border: `1px solid ${FARBE.linie}`, borderRadius: 14, overflow: 'hidden', background: FARBE.grund, gridColumn: lage.breit(i) ? '1 / span 2' : undefined } as CSSProperties}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px 4px 12px', borderBottom: `1px solid ${FARBE.linieWeich}` }}>
              <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: FARBE.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.titel}</span>
              <button type="button" style={knopf} onClick={() => { fensterSetzen([]); router.push(f.href); }} title={`${f.titel} groß öffnen`}>Groß</button>
              <button type="button" style={{ ...knopf, width: 44, padding: 0 }} aria-label={`${f.titel} schließen`} onClick={() => schliessen(f.href)}>✕</button>
            </div>
            <FensterInhalt f={f} />
          </div>
        );
      })}
    </section>
  );
}

/** Die eingebettete Seite über einem Platzhalter derselben Größe — sichtbar erst nach `load` (kein Aufblitzen, kein Springen beim Laden). */
function FensterInhalt({ f }: { f: Fenster }) {
  const [geladen, setGeladen] = useState(false);
  return (
    <div className="mission-fenster-flaeche" style={{ position: 'relative', flex: 1, minHeight: 0 }}>
      {!geladen && <div className="manni-skelett mission-fenster-platz" aria-hidden />}
      <iframe src={fensterAdresse(f.href)} title={f.titel} loading="lazy" data-geladen={geladen ? 'an' : undefined} onLoad={() => setGeladen(true)}
        className="mission-fenster-seite" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none', background: FARBE.grund }} />
    </div>
  );
}
