'use client';

// ─── Vision Control › die Hülle (18.12., Paket F3b; VISION_CONTROL_BAU.md › 1.4, Entwurf prototype/vision-control) ────────────────────────
// Was hinter und über Vision Control liegt — reine Darstellung, kein Bestand, kein eigener Abruf:
//   · die echte Erde als ruhiger Hintergrund (components/os/welt) — in Ruhe hinter Manni in der Mitte, offen groß und angeschnitten unten links;
//     Business mit Vernetzungen (Grundnetz zwischen Weltstädten), Privat ohne Netz und in warmem Licht;
//   · die Stimmung des Modus (`data-vision-modus` am <html> → Glas, Himmel, Akzent in app/globals.css; Licht-Manni überblendet seine Farben),
//     beim bewussten Wechsel ein kurzes, sichtbares Aufatmen der Farbe;
//   · der Lichtstrom von Manni (Gespräch links) zur aktiven Fläche (Schritt im Fokus, sonst die Bühne) — dezent, still bei „weniger Bewegung“;
//   · am Handy (Vollbild-Gespräch): die Erde gedimmt und fast still, die Bühne als Blatt von unten (`buehneOeffnen`).
// Leistung: die Erde zeichnet höchstens 30 (offen 24) Bilder je Sekunde, pausiert bei verborgenem Tab (Motor) und rechnet die Auflösung nach
// der Pixeldichte (WELT_DPR_MAX). Der Lichtstrom misst nur bei Größe/Rollen/Seitenwechsel und alle 1,5 s — kein Abruf beim Server.

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Erde } from '../welt/Erde';
import { useMission } from './useMission';
import { useFenster, fensterAdresse } from './fenster';
import { BLATT_EREIGNIS, type BlattWunsch } from './buehne-oeffnen';
import { erdBlick, huellenLage } from '@/lib/manni/huelle';
import { FARBE, VISION, WELT_PRIVAT } from '@/lib/make-one/design';
import { useMedien } from '../ui';
import { useRuhig } from '../kugel/Kugel';
import { WELT_FOKUS_EREIGNIS, briefingBlick, type WeltFokus } from './welt-fokus';
import { StadtBlick } from './StadtBlick';
import { useVisionSeiten, useVisionSeitenTasten } from './vision-seiten';

const VARIABLEN = ['--vision-akzent', '--vision-glas', '--vision-buehne'] as const;

/** Privat: Sonne seitlich warm (weiche Dämmerung am Rand), Business: Licht von links oben wie im Entwurf. */
const SONNE = { privat: [0.75, 0.35, 0.55] as [number, number, number], business: undefined };

export function VisionHuelle() {
  const { an, modus } = useMission();
  const pfad = usePathname();
  const fenster = useFenster();
  const such = useSearchParams();
  // Ansicht Brain (18.12.): offen — Manni im Gespräch, die Kugel bzw. das Netz auf der Bühne.
  const lage = huellenLage(pfad, fenster.length, such?.get('ansicht'));
  // Am Handy gibt es Vision Control nur als Vollbild-Gespräch (`/os/manni?chat=1`) — sonst bleibt das Handy, wie es ist.
  const chat = such?.get('chat') === '1' && (pfad ?? '').replace(/\/+$/, '') === '/os/manni';
  const handy = useMedien('(max-width: 720px)') && chat;
  const breit = useMedien('(min-width: 1024px)');
  // Seiten einklappen (19.12.): Merker am <html> aktuell halten, Tasten ⌥1 · ⌥2 · ⌥0 — nur wenn Vision Control an ist.
  useVisionSeiten();
  useVisionSeitenTasten(an && breit);

  // Merkmale am <html>: Modus (Stimmung) und Lage (Ruhe/offen) — die Regeln in app/globals.css › „Vision Control · Hülle“.
  useEffect(() => {
    const h = document.documentElement;
    const weg = () => { delete h.dataset.visionModus; delete h.dataset.visionLage; for (const v of VARIABLEN) h.style.removeProperty(v); };
    if (!an) { weg(); return; }
    h.dataset.visionModus = modus; h.dataset.visionLage = lage;
    // Die Stimmung als Variablen — die Werte stehen NUR in den Token (VISION), app/globals.css liest sie.
    const v = VISION[modus];
    h.style.setProperty('--vision-akzent', v.akzent); h.style.setProperty('--vision-glas', v.glas); h.style.setProperty('--vision-buehne', v.buehne);
    return weg;
  }, [an, modus, lage]);

  // Sichtbarer Stimmungswechsel: nur bei einem echten Wechsel (nicht beim ersten Bild).
  const [welle, setWelle] = useState(0);
  const vorher = useRef(modus);
  useEffect(() => { if (vorher.current !== modus) { vorher.current = modus; setWelle(w => w + 1); } }, [modus]);

  if (!an) return null;
  // Ohne Hülle (Handy ohne Vollbild-Gespräch, schmale Fenster) bleibt nur der Stadt-Blick — das Briefing öffnet ihn auch dort.
  if (!breit && !handy) return <StadtBlick modus={modus} />;
  return (
    <>
      <ErdHintergrund lage={lage} modus={modus} handy={handy} />
      {welle > 0 && <div key={welle} className="vision-welle" aria-hidden style={{ background: `radial-gradient(70% 60% at 50% 45%, ${VISION[modus].akzent}33 0%, transparent 70%)` }} />}
      {breit && <Lichtstrom lage={lage} modus={modus} />}
      {handy && <BuehnenBlatt />}
      <StadtBlick modus={modus} />
    </>
  );
}

function ErdHintergrund({ lage, modus, handy }: { lage: 'ruhe' | 'offen'; modus: 'business' | 'privat'; handy: boolean }) {
  const [flaeche, setFlaeche] = useState({ breite: 1440, hoehe: 900, mitteX: 720 });
  useEffect(() => {
    const messen = () => {
      // Mitte der Bühne: zwischen Gespräch (links) und rechter Spalte — so steht die Erde in Ruhe genau hinter Manni.
      const main = document.querySelector('main');
      const r = main?.getBoundingClientRect();
      setFlaeche({ breite: window.innerWidth, hoehe: window.innerHeight, mitteX: r && r.width ? r.left + r.width / 2 : window.innerWidth / 2 });
    };
    messen();
    window.addEventListener('resize', messen);
    const t = window.setTimeout(messen, 400);
    return () => { window.removeEventListener('resize', messen); window.clearTimeout(t); };
  }, [lage]);
  // Morgen-Briefing (18.12., B1): das Briefing sagt über `weltFokus` (welt-fokus.ts), wohin die Erde dreht — nur in Ruhe und nicht am Handy.
  const [fokus, setFokus] = useState<WeltFokus | null>(null);
  useEffect(() => {
    const an = (e: Event) => setFokus((e as CustomEvent<WeltFokus | null>).detail ?? null);
    window.addEventListener(WELT_FOKUS_EREIGNIS, an);
    return () => window.removeEventListener(WELT_FOKUS_EREIGNIS, an);
  }, []);
  const imBriefing = !!fokus && lage === 'ruhe' && !handy;
  const blick = handy
    ? { lon: modus === 'privat' ? 11 : -18, lat: 30, radius: flaeche.hoehe * 0.6, x: flaeche.breite * 0.5, y: flaeche.hoehe * 1.05, alpha: 0.5 }
    : imBriefing ? briefingBlick(fokus!, flaeche) : erdBlick(lage, modus, flaeche);
  return (
    <div className="vision-himmel" aria-hidden style={{ background: VISION[modus].himmel }}>
      <Erde blick={blick} ton={modus === 'privat' ? WELT_PRIVAT : undefined} netz={modus === 'business' && !handy} sonne={SONNE[modus]} fps={handy ? 4 : lage === 'ruhe' ? 30 : 24}
        orte={imBriefing ? fokus!.orte : undefined} boegen={imBriefing ? fokus!.boegen : undefined}
        qualitaet={handy ? '2k' : 'auto'} style={{ position: 'absolute', inset: 0 }} />
      <div className="vision-himmel-schleier" />
    </div>
  );
}

/** Lichtstrom: eine weiche Kurve von Manni (Gespräch) zur aktiven Fläche — nur offen (in Ruhe IST Manni die Mitte). */
function Lichtstrom({ lage, modus }: { lage: 'ruhe' | 'offen'; modus: 'business' | 'privat' }) {
  const ruhig = useRuhig();
  const pfad = useRef<SVGPathElement>(null), funke = useRef<SVGPathElement>(null);
  const [da, setDa] = useState(false);
  const messen = useCallback(() => {
    // Eingeklappt sitzt das Licht in der Schiene — es zählt der Anker, der gerade zu sehen ist.
    const von = Array.from(document.querySelectorAll('[data-licht-anker="dock"]')).map(el => el.getBoundingClientRect()).find(r => r.width > 0);
    const zielEl = Array.from(document.querySelectorAll('[data-licht-ziel="an"]')).find(el => el.getClientRects().length > 0) ?? document.querySelector('main');
    const nach = zielEl?.getBoundingClientRect();
    if (!von || !nach || !von.width || !nach.width || lage === 'ruhe') { setDa(false); return; }
    // Der Strom tritt am rechten Rand des Gesprächs auf Höhe des Lichts aus (Prüf-Schleife 19.12.) — er läuft nie über Knöpfe oder Text im Gespräch.
    const dock = document.querySelector('.mission-dock')?.getBoundingClientRect();
    const x1 = dock && dock.width ? dock.right : von.right, y1 = von.top + von.height / 2;
    const istSchritt = zielEl?.hasAttribute('data-licht-ziel');
    const x2 = istSchritt ? nach.left + 22 : nach.left + 2, y2 = istSchritt ? nach.top + 22 : Math.min(window.innerHeight * 0.4, nach.top + 140);
    const dx = Math.max(40, (x2 - x1) * 0.55);
    const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    pfad.current?.setAttribute('d', d); funke.current?.setAttribute('d', d);
    setDa(true);
  }, [lage]);
  useEffect(() => {
    messen();
    const iv = window.setInterval(() => { if (document.visibilityState === 'visible') messen(); }, 1500);
    window.addEventListener('resize', messen);
    window.addEventListener('scroll', messen, true);
    window.addEventListener('make-mission-neu', messen);
    return () => { window.clearInterval(iv); window.removeEventListener('resize', messen); window.removeEventListener('scroll', messen, true); window.removeEventListener('make-mission-neu', messen); };
  }, [messen]);
  const farbe = VISION[modus].strom;
  return (
    <svg className="vision-strom" aria-hidden style={{ opacity: da ? 1 : 0 }}>
      <defs>
        <linearGradient id="vision-strom-verlauf" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={farbe} stopOpacity=".75" />
          <stop offset="1" stopColor={farbe} stopOpacity=".12" />
        </linearGradient>
      </defs>
      <path ref={pfad} fill="none" stroke="url(#vision-strom-verlauf)" strokeWidth={1.4} strokeLinecap="round" />
      {!ruhig && <path ref={funke} className="vision-strom-funke" fill="none" stroke={FARBE.ink} strokeOpacity={0.8} strokeWidth={2} strokeLinecap="round" />}
    </svg>
  );
}

/** Handy: die Bühne als Blatt von unten — das Gespräch bleibt dahinter stehen. Schließen mit ✕, Wischen nach unten ist nicht nötig. */
function BuehnenBlatt() {
  const [blatt, setBlatt] = useState<BlattWunsch | null>(null);
  useEffect(() => {
    const auf = (e: Event) => setBlatt((e as CustomEvent<BlattWunsch>).detail ?? null);
    const zu = (e: KeyboardEvent) => { if (e.key === 'Escape') setBlatt(null); };
    window.addEventListener(BLATT_EREIGNIS, auf);
    window.addEventListener('keydown', zu);
    return () => { window.removeEventListener(BLATT_EREIGNIS, auf); window.removeEventListener('keydown', zu); };
  }, []);
  if (!blatt) return null;
  return (
    <>
      <div className="mission-blatt-hinter" onClick={() => setBlatt(null)} aria-hidden />
      <div className="vision-blatt" role="dialog" aria-modal="true" aria-label={blatt.titel || 'Bühne'}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 8px 8px 16px' }}>
          <span aria-hidden className="vision-blatt-griff" />
          <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 650, color: FARBE.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{blatt.titel}</span>
          <button type="button" onClick={() => setBlatt(null)} aria-label="Bühne schließen"
            style={{ minWidth: 44, minHeight: 44, borderRadius: 12, border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.ink, fontSize: 16, cursor: 'pointer' }}>✕</button>
        </div>
        <iframe src={fensterAdresse(blatt.href)} title={blatt.titel || 'Bühne'} style={{ flex: 1, width: '100%', border: 'none', background: FARBE.grund }} />
      </div>
    </>
  );
}
