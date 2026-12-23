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
import { fensterAdresse, fensterSetzen, istGruppe, useFenster, type Fenster } from './fenster';
import { BUEHNE_DAUER_MS, gruppenLage, neueFenster, rasterLage, staffelVerzug } from './buehne-staffel';
import { bewegungMelden } from '@/lib/make-one/bewegungs-takt';
import { AKZENT_MODUS, FARBE, ECKE } from '@/lib/make-one/design';
import { useRuhig } from '../kugel/Kugel';
import { SchrittMarke } from './ArbeitsPlan';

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
  // Zusammenhang (22.12., A2): welches Fenster im Fokus steht (groß links) und welche Bezüge eingeklappt sind — nur Darstellung, nichts gespeichert.
  const [fokus, setFokus] = useState<string | null>(null);
  const [zu, setZu] = useState<ReadonlySet<string>>(new Set());

  if (!an || liste.length < 2) return null;
  const gruppe = istGruppe(liste);
  const schliessen = (href: string) => {
    const weiter = () => {
      setGeht(null);
      // Geht das Hauptobjekt eines Zusammenhangs zu, ist der Rest keine Gruppe mehr (`fensterSetzen` nimmt die Rollen dann weg).
      const rest = listeRef.current.filter(x => x.href !== href).map(x => (gruppe && href === listeRef.current[0]?.href ? { titel: x.titel, href: x.href } : x));
      if (rest.length === 1) { fensterSetzen([]); router.push(rest[0].href); } else fensterSetzen(rest);
    };
    if (ruhig) { weiter(); return; }
    // Kurz hinausgleiten (transform/opacity), dann erst aus dem Raster nehmen.
    setGeht(href); bewegungMelden(BUEHNE_DAUER_MS);
    window.setTimeout(weiter, Math.round(BUEHNE_DAUER_MS * 0.55));
  };
  if (gruppe) {
    return <ZusammenhangRaster liste={liste} fokus={fokus && liste.some(f => f.href === fokus) ? fokus : liste[0].href} setFokus={setFokus}
      zu={zu} umschalten={href => setZu(z => { const n = new Set(z); if (n.has(href)) n.delete(href); else n.add(href); return n; })}
      geht={geht} verzug={verzug.current} ruhig={ruhig} schliessen={schliessen} gross={f => { fensterSetzen([]); router.push(f.href); }} />;
  }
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
              {f.schritt && <SchrittMarke ziel={f.schritt} />}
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

// ── Zusammenhang (22.12., MANNI_5X_PLAN.md › A2) ─────────────────────────────────────────────────────────────────────────────────────────────
// Das Hauptobjekt groß links (Fokus), die Bezüge rechts untereinander; ein Lichtfaden (statische Linie im Ton des Modus) führt vom Fokus-Fenster
// zu jedem Bezug — so sieht man, was wozu gehört. Klick auf den Titel eines Bezugs holt ihn in den Fokus (die Plätze tauschen über die Raster-
// Lage, die eingebetteten Seiten bleiben im DOM stehen und laden nicht neu). „▾“ klappt einen Bezug auf seine Kopfzeile ein. Keine Bewegung außer
// der vorhandenen Staffel; der Faden blendet nur ein (opacity), bei „weniger Bewegung“ sofort.

interface FadenStrecke { d: string; x2: number; y2: number; x1: number; y1: number }

function ZusammenhangRaster(p: {
  liste: Fenster[]; fokus: string; setFokus: (h: string) => void; zu: ReadonlySet<string>; umschalten: (h: string) => void;
  geht: string | null; verzug: Map<string, number>; ruhig: boolean; schliessen: (h: string) => void; gross: (f: Fenster) => void;
}) {
  const { liste, fokus, zu } = p;
  const lage = gruppenLage(liste.map(f => f.href), fokus, zu);
  const flaeche = useRef<HTMLElement | null>(null);
  const [faeden, setFaeden] = useState<FadenStrecke[]>([]);
  const schluessel = `${liste.map(f => f.href).join('|')}#${fokus}#${Array.from(zu).join('|')}`;
  useEffect(() => {
    const el = flaeche.current;
    if (!el) return;
    const messen = () => {
      const r = el.getBoundingClientRect();
      const quelle = el.querySelector<HTMLElement>(`[data-zusammenhang-platz="fokus"]`)?.getBoundingClientRect();
      if (!quelle) { setFaeden([]); return; }
      const linien: FadenStrecke[] = [];
      el.querySelectorAll<HTMLElement>('[data-zusammenhang-platz="bezug"] [data-zusammenhang-kopf]').forEach(k => {
        const b = k.getBoundingClientRect();
        const x1 = quelle.right - r.left, x2 = b.left - r.left, y2 = b.top + b.height / 2 - r.top;
        const y1 = Math.min(Math.max(y2, quelle.top - r.top + 24), quelle.bottom - r.top - 24);
        const mitte = (x1 + x2) / 2;
        linien.push({ d: `M ${x1} ${y1} C ${mitte} ${y1}, ${mitte} ${y2}, ${x2} ${y2}`, x1, y1, x2, y2 });
      });
      setFaeden(linien);
    };
    messen();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(messen) : null;
    ro?.observe(el);
    // Nach der Staffel noch einmal messen (die Fenster gleiten über transform herein — gemessen wird der Endstand).
    const t = window.setTimeout(messen, BUEHNE_DAUER_MS + 120);
    return () => { ro?.disconnect(); window.clearTimeout(t); };
  }, [schluessel]);

  const knopf = { minHeight: 44, minWidth: 44, padding: '0 12px', borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.inkDim, fontSize: 13, cursor: 'pointer' } as const;
  const haupt = liste[0];
  return (
    <section ref={flaeche} className="mission-raster mission-zusammenhang" data-staffel={p.ruhig ? 'aus' : 'an'} aria-label="Zusammenhang: Hauptansicht mit Bezügen"
      style={{ position: 'relative', gridTemplateColumns: lage.spalten, gridTemplateRows: lage.zeilen, columnGap: 28 }}>
      {liste.map(f => {
        const platz = lage.platz.get(f.href)!;
        const imFokus = f.href === fokus;
        const eingeklappt = !imFokus && zu.has(f.href);
        const istHaupt = f.href === haupt.href;
        return (
          <div key={f.href} className="mission-fenster" data-geht={p.geht === f.href ? 'an' : undefined} data-zusammenhang-platz={imFokus ? 'fokus' : 'bezug'} data-zu={eingeklappt ? 'an' : undefined}
            style={{ '--staffel': `${p.verzug.get(f.href) ?? 0}ms`, gridColumn: platz.spalte, gridRow: platz.zeile, display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0,
              border: `1px solid ${imFokus ? AKZENT_MODUS : FARBE.linie}`, borderRadius: 14, overflow: 'hidden', background: FARBE.grund } as CSSProperties}>
            <div data-zusammenhang-kopf style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px 4px 8px', borderBottom: eingeklappt ? 'none' : `1px solid ${FARBE.linieWeich}` }}>
              <span aria-hidden style={{ width: 8, height: 8, flex: '0 0 8px', borderRadius: 99, background: AKZENT_MODUS, opacity: imFokus ? 1 : 0.6, marginLeft: 4 }} />
              {f.schritt && <SchrittMarke ziel={f.schritt} />}
              <button type="button" onClick={() => p.setFokus(f.href)} disabled={imFokus} aria-pressed={imFokus}
                title={imFokus ? `${f.titel} steht im Fokus` : `${f.titel} in den Fokus holen`}
                style={{ flex: 1, minWidth: 0, minHeight: 44, textAlign: 'left', background: 'transparent', border: 'none', padding: '0 4px', cursor: imFokus ? 'default' : 'pointer',
                  fontSize: 13, fontWeight: 600, color: FARBE.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.titel}</button>
              {istHaupt && haupt.mehr ? (
                <span title={`${haupt.mehr} weitere Bezüge — sag Manni, welche du sehen willst`} style={{ fontSize: 12, color: FARBE.inkDim, border: `1px solid ${FARBE.linie}`, borderRadius: 99, padding: '2px 8px', whiteSpace: 'nowrap' }}>+{haupt.mehr}</span>
              ) : null}
              {!imFokus && (
                <button type="button" style={{ ...knopf, width: 44, padding: 0 }} aria-expanded={!eingeklappt} aria-label={`${f.titel} ${eingeklappt ? 'aufklappen' : 'einklappen'}`} onClick={() => p.umschalten(f.href)}>{eingeklappt ? '▸' : '▾'}</button>
              )}
              <button type="button" style={knopf} onClick={() => p.gross(f)} title={`${f.titel} groß öffnen`}>Groß</button>
              <button type="button" style={{ ...knopf, width: 44, padding: 0 }} aria-label={`${f.titel} schließen`} onClick={() => p.schliessen(f.href)}>✕</button>
            </div>
            {/* Eingeklappt bleibt die Seite geladen — nur verborgen (kein Neuladen beim Aufklappen). */}
            <div style={{ display: eingeklappt ? 'none' : 'flex', flex: 1, minHeight: 0, flexDirection: 'column' }}><FensterInhalt f={f} /></div>
          </div>
        );
      })}
      <svg className="mission-zusammenhang-faden" aria-hidden width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
        {faeden.map((l, i) => (
          <g key={i}>
            <path d={l.d} fill="none" stroke={AKZENT_MODUS} strokeWidth={1.5} strokeOpacity={0.55} strokeLinecap="round" />
            <circle cx={l.x1} cy={l.y1} r={3} fill={AKZENT_MODUS} fillOpacity={0.8} />
            <circle cx={l.x2} cy={l.y2} r={3} fill={AKZENT_MODUS} fillOpacity={0.8} />
          </g>
        ))}
      </svg>
    </section>
  );
}
