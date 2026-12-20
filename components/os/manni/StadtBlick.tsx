// ─── Vision Control › Stadt-Blick (19.12.) — in die Stadt hineinsehen ─────────────────────────────────────────────────────────────────
// Über der Hülle: die ganze Stadt als Luftbild (offene Orthophotos, bis 8192 px), darauf leuchten die Orte aus lib/welt/staedte.json. Ein Klick
// auf einen Ort fliegt hinein: das scharfe Luftbild des Ortes (≈ 0,2 m je Pixel) blendet ein, unten steht ein kurzer, öffentlich bekannter
// Fakt. Ziehen, Mausrad, Zwei-Finger-Zoom, Doppelklick, Tasten (+ − Pfeile Esc). „Rundgang“ geht die Orte von selbst ab (nicht bei „weniger
// Bewegung“). Erst die Vorschau (2k), dann das scharfe Bild darüber — am Handy bleibt es bei der Vorschau (Speicher).
// Reine Darstellung: liest nur GET /api/welt/stadt (Verzeichnis + Bilder), schreibt nichts, kein Modell, keine Person, kein Bestand.
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMedien } from '../ui';
import { useRuhig } from '../kugel/Kugel';
import { STADT_BLICK_EREIGNIS, useStaedte, useStadtMeldungen, type StadtBlickWunsch, type StadtMitBildern } from './stadt-blick';
import { FARBE, STADT_BLICK, VISION } from '@/lib/make-one/design';
import { KARTE, bildAdresse, imBild } from '@/lib/welt/staedte';
import type { MissionModus } from '@/lib/manni/modus';

const RUNDGANG_MS = 14_000;
const NATUR = 8192;

type Lage = { s: number; x: number; y: number };
interface Pin { id: string; name: string; x: number; y: number; rand: boolean; pfeil: string; neu?: boolean }

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ── Ein Luftbild mit Fahrt ───────────────────────────────────────────────────────────────────────────────────────────────────────────
interface LuftbildProps {
  vorschau: string;
  scharf: string | null;
  /** Breite / Höhe des Bildes. */
  format: number;
  pins?: Pin[];
  aktiv?: string | null;
  hover?: string | null;
  beiPin?: (id: string) => void;
  beiHover?: (id: string | null) => void;
  /** Ziel einer Fahrt: Stelle im Bild (0…1) und Zoom (1 = ganzes Bild sichtbar). Neue Kennung → neue Fahrt. */
  ziel?: { id: string; x: number; y: number; zoom: number; ms: number } | null;
  /** Beim Erscheinen von etwas weiter weg heranfliegen und danach langsam treiben (Ort). */
  einflug?: boolean;
  ruhig: boolean;
  akzent: string;
  label: string;
}

/** Uhrzeit einer Meldung in Berliner Zeit („ · 14:15“), ohne Zeit leer. */
function uhrzeit(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : ` · ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })}`;
}

function Luftbild({ vorschau, scharf, format, pins = [], aktiv, hover, beiPin, beiHover, ziel, einflug, ruhig, akzent, label }: LuftbildProps) {
  const rahmen = useRef<HTMLDivElement>(null);
  const traeger = useRef<HTMLDivElement>(null);
  const lage = useRef<Lage>({ s: 1, x: 0, y: 0 });
  const masse = useRef({ w: 1, h: 1, W0: 1, H0: 1 });
  const fahrt = useRef<number | null>(null);
  const [scharfDa, setScharfDa] = useState(false);
  const [bereit, setBereit] = useState(false);
  /** Luftbild auf dieser Instanz nicht vorhanden (Ordner leer, 404) — dann ein ruhiger Satz statt leerer Fläche. */
  const [fehlt, setFehlt] = useState(false);

  const grenzen = useCallback(() => {
    const { w, h, W0, H0 } = masse.current;
    const deckend = Math.max(w / W0, h / H0);
    return { min: Math.min(1, deckend) * 0.98, max: Math.max(deckend, (NATUR / W0) * 1.6), deckend };
  }, []);

  const klemmen = useCallback((l: Lage): Lage => {
    const { w, h, W0, H0 } = masse.current;
    const g = grenzen();
    const s = Math.min(g.max, Math.max(g.min, l.s));
    const iw = W0 * s, ih = H0 * s;
    const x = iw <= w ? (w - iw) / 2 : Math.min(0, Math.max(w - iw, l.x));
    const y = ih <= h ? (h - ih) / 2 : Math.min(0, Math.max(h - ih, l.y));
    return { s, x, y };
  }, [grenzen]);

  const zeichnen = useCallback(() => {
    const t = traeger.current;
    if (!t) return;
    const { s, x, y } = lage.current;
    t.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
    t.style.setProperty('--gegen', String(1 / s));
  }, []);

  const setzen = useCallback((l: Lage) => { lage.current = klemmen(l); zeichnen(); }, [klemmen, zeichnen]);
  const anhalten = useCallback(() => { if (fahrt.current) cancelAnimationFrame(fahrt.current); fahrt.current = null; }, []);

  /** Fahrt zu einer Lage (Zoom logarithmisch, damit es gleichmäßig wirkt). */
  const fliegen = useCallback((ziel: Lage, ms: number, form: (t: number) => number = ease) => {
    anhalten();
    const von = { ...lage.current }, nach = klemmen(ziel);
    if (ruhig || ms <= 0) { setzen(nach); return; }
    const t0 = performance.now();
    const schritt = (jetzt: number) => {
      const t = Math.min(1, (jetzt - t0) / ms), e = form(t);
      const s = Math.exp(Math.log(von.s) + (Math.log(nach.s) - Math.log(von.s)) * e);
      lage.current = klemmen({ s, x: von.x + (nach.x - von.x) * e, y: von.y + (nach.y - von.y) * e });
      zeichnen();
      fahrt.current = t < 1 ? requestAnimationFrame(schritt) : null;
    };
    fahrt.current = requestAnimationFrame(schritt);
  }, [anhalten, klemmen, setzen, zeichnen, ruhig]);

  const lageFuer = useCallback((px: number, py: number, zoom: number): Lage => {
    const { w, h, W0, H0 } = masse.current;
    return { s: zoom, x: w / 2 - px * W0 * zoom, y: h / 2 - py * H0 * zoom };
  }, []);

  // Größe messen: Grundgröße = ganzes Bild sichtbar („contain“).
  useEffect(() => {
    const el = rahmen.current;
    if (!el) return;
    const messen = (erstes: boolean) => {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      const W0 = Math.min(w, h * format), H0 = W0 / format;
      const alt = masse.current;
      // Mitte beibehalten, wenn sich die Fläche ändert.
      const mx = (alt.w / 2 - lage.current.x) / (alt.W0 * lage.current.s), my = (alt.h / 2 - lage.current.y) / (alt.H0 * lage.current.s);
      masse.current = { w, h, W0, H0 };
      if (erstes) {
        const deckend = Math.max(w / W0, h / H0);
        setzen(lageFuer(0.5, 0.5, einflug ? deckend * 0.62 : 1));
        if (einflug) fliegen(lageFuer(0.5, 0.5, deckend * 1.04), 1400);
      } else setzen(lageFuer(Number.isFinite(mx) ? mx : 0.5, Number.isFinite(my) ? my : 0.5, lage.current.s));
    };
    messen(true);
    const ro = new ResizeObserver(() => messen(false));
    ro.observe(el);
    return () => { ro.disconnect(); anhalten(); };
    // Nur beim Aufbau: Format und Einflug ändern sich für dieses Bild nicht.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Langsames Treiben im Ort (Ken-Burns), solange niemand eingreift.
  useEffect(() => {
    if (!einflug || ruhig) return;
    const t = window.setTimeout(() => {
      const { s } = lage.current;
      fliegen(lageFuer(0.47 + Math.random() * 0.06, 0.47 + Math.random() * 0.06, s * 1.18), RUNDGANG_MS + 4000, x => x);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [einflug, ruhig, fliegen, lageFuer]);

  // Fahrt von außen (Ort gewählt, zurück zur Übersicht).
  const zielId = ziel?.id;
  useEffect(() => {
    if (!ziel) return;
    fliegen(lageFuer(ziel.x, ziel.y, ziel.zoom * (ziel.zoom > 1 ? 1 : 1)), ziel.ms);
  }, [zielId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mausrad (nicht passiv, sonst rollt die Seite).
  useEffect(() => {
    const el = rahmen.current;
    if (!el) return;
    const rad = (e: WheelEvent) => {
      e.preventDefault();
      anhalten();
      const r = el.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
      const l = lage.current, f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      const s = Math.min(grenzen().max, Math.max(grenzen().min, l.s * f)), k = s / l.s;
      setzen({ s, x: cx - (cx - l.x) * k, y: cy - (cy - l.y) * k });
    };
    el.addEventListener('wheel', rad, { passive: false });
    return () => el.removeEventListener('wheel', rad);
  }, [anhalten, grenzen, setzen]);

  // Ziehen und Zwei-Finger-Zoom.
  const zeiger = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ l: Lage; abstand: number; mitte: { x: number; y: number }; px: { x: number; y: number } } | null>(null);
  const bewegt = useRef(false);
  const runter = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    anhalten();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    zeiger.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    bewegt.current = false;
    neuStart();
  };
  const neuStart = () => {
    const p = [...zeiger.current.values()];
    if (!p.length) { start.current = null; return; }
    const mitte = p.length > 1 ? { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } : p[0];
    start.current = { l: { ...lage.current }, abstand: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0, mitte, px: mitte };
  };
  const ziehen = (e: React.PointerEvent) => {
    if (!zeiger.current.has(e.pointerId) || !start.current) return;
    zeiger.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...zeiger.current.values()], st = start.current;
    const r = rahmen.current!.getBoundingClientRect();
    const mitte = p.length > 1 ? { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } : p[0];
    if (Math.hypot(mitte.x - st.mitte.x, mitte.y - st.mitte.y) > 4) bewegt.current = true;
    let s = st.l.s;
    if (p.length > 1 && st.abstand > 0) { s = Math.min(grenzen().max, Math.max(grenzen().min, st.l.s * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / st.abstand)); bewegt.current = true; }
    const k = s / st.l.s, ax = st.mitte.x - r.left, ay = st.mitte.y - r.top;
    setzen({ s, x: ax - (ax - st.l.x) * k + (mitte.x - st.mitte.x), y: ay - (ay - st.l.y) * k + (mitte.y - st.mitte.y) });
  };
  const hoch = (e: React.PointerEvent) => { zeiger.current.delete(e.pointerId); neuStart(); };
  const doppelt = (e: React.MouseEvent) => {
    const r = rahmen.current!.getBoundingClientRect(), l = lage.current, cx = e.clientX - r.left, cy = e.clientY - r.top;
    const s = l.s * 2.2, k = Math.min(grenzen().max, s) / l.s;
    fliegen({ s: l.s * k, x: cx - (cx - l.x) * k, y: cy - (cy - l.y) * k }, 650);
  };
  const taste = (e: React.KeyboardEvent) => {
    const l = lage.current, { w, h } = masse.current;
    const zoom = (f: number) => { const k = Math.min(grenzen().max, Math.max(grenzen().min, l.s * f)) / l.s; fliegen({ s: l.s * k, x: w / 2 - (w / 2 - l.x) * k, y: h / 2 - (h / 2 - l.y) * k }, 380); };
    if (e.key === '+' || e.key === '=') zoom(1.6);
    else if (e.key === '-') zoom(1 / 1.6);
    else if (e.key === 'ArrowLeft') fliegen({ ...l, x: l.x + w * 0.25 }, 380);
    else if (e.key === 'ArrowRight') fliegen({ ...l, x: l.x - w * 0.25 }, 380);
    else if (e.key === 'ArrowUp') fliegen({ ...l, y: l.y + h * 0.25 }, 380);
    else if (e.key === 'ArrowDown') fliegen({ ...l, y: l.y - h * 0.25 }, 380);
    else return;
    e.preventDefault();
  };

  if (fehlt) {
    return (
      <div role="note" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', color: FARBE.inkDim, fontSize: 15 }}>
        Das Luftbild ist auf dieser Instanz noch nicht geladen.
      </div>
    );
  }
  return (
    <div ref={rahmen} role="img" aria-label={label} tabIndex={0} onKeyDown={taste}
      onPointerDown={runter} onPointerMove={ziehen} onPointerUp={hoch} onPointerCancel={hoch} onDoubleClick={doppelt}
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', touchAction: 'none', cursor: 'grab', outline: 'none', opacity: bereit ? 1 : 0, transition: 'opacity .7s ease' }}>
      <div ref={traeger} style={{ position: 'absolute', left: 0, top: 0, width: masse.current.W0, height: masse.current.H0, transformOrigin: '0 0' }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Luftbilder kommen aus der eigenen Route, Größe steuert die Fahrt */}
        <img src={vorschau} alt="" draggable={false} decoding="async" onLoad={() => setBereit(true)} onError={() => setFehlt(true)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', userSelect: 'none' }} />
        {scharf && (
          // eslint-disable-next-line @next/next/no-img-element -- das scharfe Bild liegt über der Vorschau und blendet ein, sobald es geladen ist
          <img src={scharf} alt="" draggable={false} decoding="async" onLoad={() => setScharfDa(true)}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: scharfDa ? 1 : 0, transition: 'opacity 1.2s ease', userSelect: 'none' }} />
        )}
        {pins.map(p => {
          const an = p.id === aktiv || p.id === hover;
          return (
            <button key={p.id} type="button" onClick={() => { if (!bewegt.current) beiPin?.(p.id); }} onPointerEnter={() => beiHover?.(p.id)} onPointerLeave={() => beiHover?.(null)}
              aria-label={p.name} title={p.name}
              style={{ position: 'absolute', left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: 'translate(-50%, -50%) scale(var(--gegen, 1))', width: 44, height: 44,
                padding: 0, border: 0, background: 'transparent', cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
              {p.neu && <span aria-hidden className="stadt-pin-neu" style={{ position: 'absolute', width: 30, height: 30, borderRadius: '50%', border: `2px solid ${akzent}` }} />}
              <span aria-hidden className="stadt-pin" data-an={an ? 'an' : undefined}
                style={{ width: an ? 16 : 11, height: an ? 16 : 11, borderRadius: '50%', background: an ? akzent : STADT_BLICK.pin, boxShadow: `0 0 0 3px ${STADT_BLICK.schatten}, 0 0 18px 4px ${an ? akzent : STADT_BLICK.pin}`, transition: 'all .25s ease' }} />
              <span aria-hidden style={{ position: 'absolute', left: '50%', top: 34, transform: 'translateX(-50%)', whiteSpace: 'nowrap', fontSize: 13, fontWeight: 500, letterSpacing: '.01em',
                color: FARBE.ink, background: STADT_BLICK.glasLeicht, border: `1px solid ${STADT_BLICK.rand}`, borderRadius: 999, padding: '3px 10px', pointerEvents: 'none',
                opacity: an || p.rand || p.neu ? 1 : 0, transition: 'opacity .2s ease' }}>{p.rand ? `${p.pfeil} ` : ''}{p.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Der Stadt-Blick ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function StadtBlick({ modus }: { modus: MissionModus }) {
  const staedte = useStaedte();
  const handy = useMedien('(max-width: 720px)');
  const ruhig = useRuhig();
  const akzent = VISION[modus].akzent;
  const [offen, setOffen] = useState<{ stadt: string; ort: string | null; rundgang: boolean } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [kartenZiel, setKartenZiel] = useState<LuftbildProps['ziel']>(null);
  const [zeigeOrt, setZeigeOrt] = useState<string | null>(null);
  const [faktNr, setFaktNr] = useState(0);
  // „Heute in …“: zuerst nur die neueste Meldung (die Karte bleibt klein und verdeckt keine Orte) — der Rest klappt auf Wunsch auf.
  const [alleMeldungen, setAlleMeldungen] = useState(false);
  const zurueckRef = useRef<HTMLButtonElement>(null);
  const zaehler = useRef(0);

  useEffect(() => {
    const an = (e: Event) => {
      const w = (e as CustomEvent<StadtBlickWunsch>).detail;
      if (w?.stadt) setOffen({ stadt: w.stadt, ort: w.ort ?? null, rundgang: !!w.rundgang });
    };
    window.addEventListener(STADT_BLICK_EREIGNIS, an);
    return () => window.removeEventListener(STADT_BLICK_EREIGNIS, an);
  }, []);

  const stadt: StadtMitBildern | null = useMemo(() => (offen ? staedte.find(s => s.id === offen.stadt) ?? null : null), [offen, staedte]);
  // „Heute in <Stadt>“: die Meldungen des Stadt-Kapitels aus dem Briefing; ein genannter Ort leuchtet auf der Karte.
  const meldungen = useStadtMeldungen(stadt?.id ?? null, modus);
  const mitMeldung = useMemo(() => new Set(meldungen.map(m => m.ortId).filter((x): x is string => !!x)), [meldungen]);
  const pins: Pin[] = useMemo(() => (stadt ? stadt.orte.map(o => {
    const p = imBild(stadt.karte, o.lat, o.lon);
    const rand = p.x < 0.01 || p.x > 0.99 || p.y < 0.01 || p.y > 0.99;
    // Richtung des Ortes außerhalb des Bildes — der Pfeil zeigt, wo er weiterliegt.
    const pfeil = !rand ? '' : (p.y > 0.99 ? (p.x < 0.01 ? '↙' : p.x > 0.99 ? '↘' : '↓') : p.y < 0.01 ? (p.x < 0.01 ? '↖' : p.x > 0.99 ? '↗' : '↑') : p.x < 0.01 ? '←' : '→');
    return { id: o.id, name: o.name, x: Math.min(0.985, Math.max(0.015, p.x)), y: Math.min(0.985, Math.max(0.015, p.y)), rand, pfeil, neu: mitMeldung.has(o.id) };
  }) : []), [stadt, mitMeldung]);

  // Ort wählen: erst die Übersicht zum Ort fliegen lassen, dann das Luftbild des Ortes darüber einblenden.
  const ortWaehlen = useCallback((id: string | null) => {
    setFaktNr(0);
    setAlleMeldungen(false);
    zaehler.current += 1;
    if (!id) {
      setZeigeOrt(null);
      setKartenZiel({ id: `zurueck-${zaehler.current}`, x: 0.5, y: 0.5, zoom: 1, ms: 1100 });
      setOffen(o => (o ? { ...o, ort: null } : o));
      return;
    }
    const p = pins.find(x => x.id === id);
    if (p) setKartenZiel({ id: `hin-${zaehler.current}`, x: p.x, y: p.y, zoom: 7, ms: ruhig ? 0 : 1100 });
    setOffen(o => (o ? { ...o, ort: id } : o));
    const t = window.setTimeout(() => setZeigeOrt(id), ruhig ? 0 : 750);
    return () => window.clearTimeout(t);
  }, [pins, ruhig]);

  // Wunsch mit Ort (aus dem Briefing) erst ausführen, wenn die Stadt geladen ist.
  const ersterOrt = useRef<string | null>(null);
  useEffect(() => {
    if (!stadt || !offen) { ersterOrt.current = null; return; }
    // Ein Ort ohne Luftbild auf dieser Instanz bleibt auf der Karte (sonst stünde ein leerer Ort da).
    if (offen.ort && stadt.orte.some(o => o.id === offen.ort) && ersterOrt.current !== offen.ort && zeigeOrt !== offen.ort) { ersterOrt.current = offen.ort; const id = offen.ort; window.setTimeout(() => ortWaehlen(id), 500); }
  }, [stadt, offen, zeigeOrt, ortWaehlen]);

  const schliessen = useCallback(() => { setOffen(null); setZeigeOrt(null); setKartenZiel(null); setHover(null); }, []);
  const index = stadt && zeigeOrt ? stadt.orte.findIndex(o => o.id === zeigeOrt) : -1;
  const naechster = useCallback((r: 1 | -1) => {
    if (!stadt?.orte.length) return;
    const i = index < 0 ? (r > 0 ? 0 : stadt.orte.length - 1) : (index + r + stadt.orte.length) % stadt.orte.length;
    ortWaehlen(stadt.orte[i].id);
  }, [stadt, index, ortWaehlen]);

  // Tasten: Esc = zurück zur Übersicht bzw. schließen; Bild ab/auf = nächster/voriger Ort.
  useEffect(() => {
    if (!offen) return;
    const taste = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); if (zeigeOrt) ortWaehlen(null); else schliessen(); }
      else if (e.key === 'PageDown' || e.key === 'n') naechster(1);
      else if (e.key === 'PageUp' || e.key === 'p') naechster(-1);
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [offen, zeigeOrt, ortWaehlen, schliessen, naechster]);

  // Rundgang: alle 14 s der nächste Ort (nie bei „weniger Bewegung“).
  useEffect(() => {
    if (!offen?.rundgang || ruhig) return;
    const t = window.setTimeout(() => naechster(1), zeigeOrt ? RUNDGANG_MS : 1200);
    return () => window.clearTimeout(t);
  }, [offen?.rundgang, ruhig, zeigeOrt, naechster]);

  // Mehrere Fakten eines Ortes wechseln sich ab.
  const ort = stadt && zeigeOrt ? stadt.orte.find(o => o.id === zeigeOrt) ?? null : null;
  useEffect(() => {
    if (!ort || ort.fakten.length < 2 || ruhig) return;
    const t = window.setInterval(() => setFaktNr(n => (n + 1) % ort.fakten.length), 7000);
    return () => window.clearInterval(t);
  }, [ort, ruhig]);

  useEffect(() => { if (offen) zurueckRef.current?.focus(); }, [offen]);

  if (!offen || !stadt) return null;
  const knopf: React.CSSProperties = { minHeight: 44, minWidth: 44, whiteSpace: 'nowrap', padding: '0 16px', borderRadius: 999, border: `1px solid ${STADT_BLICK.rand}`, background: STADT_BLICK.glas, color: FARBE.ink, fontSize: 14, cursor: 'pointer', backdropFilter: 'blur(10px)' };
  const fakten = ort ? ort.fakten : stadt.fakten;
  const fakt = fakten.length ? fakten[faktNr % fakten.length] : '';
  const zuZeigen = ort ? meldungen.filter(m => m.ortId === ort.id) : meldungen;

  return (
    <div role="dialog" aria-modal="true" aria-label={`Stadt-Blick ${stadt.name}`} data-stadt-blick={zeigeOrt ? 'ort' : 'stadt'}
      style={{ position: 'fixed', inset: 0, zIndex: 80, background: STADT_BLICK.grund, overflow: 'hidden', animation: 'vision-einblenden .5s ease both' }}>
      {/* Am Handy liegt die Karte der Stadt im oberen Teil — die Infokarte unten verdeckt sie nicht (das Ortsbild darüber bleibt Vollbild). */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: handy ? '42%' : 0 }}>
        <Luftbild key={`karte-${stadt.id}`} vorschau={bildAdresse(stadt.id, KARTE, '2k')} scharf={handy ? null : bildAdresse(stadt.id, KARTE, '8k')}
          format={stadt.karte.breiteM / stadt.karte.hoeheM} pins={zeigeOrt ? [] : pins.filter(p => !p.rand)} aktiv={offen.ort} hover={hover} beiPin={ortWaehlen} beiHover={setHover}
          ziel={kartenZiel} ruhig={ruhig} akzent={akzent} label={`Luftbild ${stadt.name}`} />
      </div>
      {ort && (
        <div key={ort.id} style={{ position: 'absolute', inset: 0, animation: 'vision-einblenden .9s ease both' }}>
          <Luftbild vorschau={bildAdresse(stadt.id, ort.id, '2k')} scharf={handy || !ort.scharf ? null : bildAdresse(stadt.id, ort.id, '8k')}
            format={ort.breiteM / ort.hoeheM} einflug ruhig={ruhig} akzent={akzent} label={`Luftbild ${ort.name}`} />
        </div>
      )}
      <div aria-hidden style={{ position: 'absolute', inset: 0, background: STADT_BLICK.vignette, pointerEvents: 'none' }} />
      <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 140, background: STADT_BLICK.schleierOben, pointerEvents: 'none' }} />
      <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 260, background: STADT_BLICK.schleierUnten, pointerEvents: 'none' }} />

      {/* Kopf */}
      <div style={{ position: 'absolute', left: handy ? 14 : 32, right: handy ? 14 : 32, top: handy ? 12 : 24, display: 'flex', alignItems: 'center', gap: 12 }}>
        <button ref={zurueckRef} type="button" style={knopf} onClick={() => (zeigeOrt ? ortWaehlen(null) : schliessen())} aria-label={zeigeOrt ? `Zurück zur Übersicht ${stadt.name}` : 'Stadt-Blick schließen'}>
          {zeigeOrt ? `← ${stadt.name}` : '← Zurück'}
        </button>
        <div style={{ fontSize: handy ? 11 : 13, letterSpacing: handy ? '.14em' : '.22em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: akzent, textShadow: `0 1px 8px ${STADT_BLICK.schatten}` }}>
          {stadt.name}{ort ? ` · ${index + 1} von ${stadt.orte.length}` : ` · ${stadt.orte.length} Orte`}
        </div>
        <span style={{ flex: 1 }} />
        <button type="button" style={{ ...knopf, borderColor: offen.rundgang ? akzent : STADT_BLICK.rand }} aria-pressed={offen.rundgang} aria-label={offen.rundgang ? 'Rundgang anhalten' : 'Rundgang starten'} onClick={() => setOffen(o => (o ? { ...o, rundgang: !o.rundgang } : o))}>
          {offen.rundgang ? '❚❚' : '▶'}{handy ? '' : ' Rundgang'}
        </button>
      </div>

      {/* Orte außerhalb des Kartenbilds: eigene Knöpfe mit Richtung — nie abgeschnitten, nie unter der Karte verdeckt */}
      {!zeigeOrt && pins.some(p => p.rand) && (
        <div style={{ position: 'absolute', left: handy ? 14 : 32, right: handy ? 14 : 330, top: handy ? 76 : 86, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {pins.filter(p => p.rand).map(p => (
            <button key={p.id} type="button" onClick={() => ortWaehlen(p.id)} onPointerEnter={() => setHover(p.id)} onPointerLeave={() => setHover(null)}
              style={{ ...knopf, minHeight: 44, padding: '0 14px', fontSize: 13, borderColor: hover === p.id ? akzent : STADT_BLICK.rand }}>
              <span aria-hidden style={{ color: akzent, marginRight: 6 }}>{p.pfeil}</span>{p.name}
            </button>
          ))}
        </div>
      )}

      {/* Orte (Übersicht, breite Fläche) */}
      {!zeigeOrt && !handy && (
        <nav aria-label={`Orte in ${stadt.name}`} className="vision-auslauf"
          style={{ position: 'absolute', right: 32, top: 92, bottom: 110, width: 270, overflowY: 'auto', padding: 8, borderRadius: 18, background: STADT_BLICK.glas, border: `1px solid ${STADT_BLICK.rand}`, backdropFilter: 'blur(14px)' }}>
          {stadt.orte.map(o => (
            <button key={o.id} type="button" onClick={() => ortWaehlen(o.id)} onPointerEnter={() => setHover(o.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(o.id)} onBlur={() => setHover(null)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 44, padding: '6px 10px', border: 0, borderRadius: 12, textAlign: 'left', cursor: 'pointer', fontSize: 14,
                color: hover === o.id ? FARBE.ink : FARBE.inkDim, background: hover === o.id ? STADT_BLICK.glasLeicht : 'transparent' }}>
              <i aria-hidden style={{ flex: 'none', width: 8, height: 8, borderRadius: '50%', background: hover === o.id ? akzent : STADT_BLICK.pin }} />
              {o.name}
            </button>
          ))}
        </nav>
      )}

      {/* Fakt */}
      <div aria-live="polite" style={{ position: 'absolute', left: handy ? 14 : 32, right: handy ? 14 : undefined, bottom: handy ? 16 : 36, maxWidth: handy ? undefined : 'min(520px, 38vw)' }}>
        <div style={{ padding: handy ? '16px 18px' : '22px 26px', borderRadius: 22, background: STADT_BLICK.glas, border: `1px solid ${STADT_BLICK.rand}`, backdropFilter: 'blur(16px)', maxHeight: handy ? '50vh' : '62vh', overflowY: 'auto' }}>
          <div style={{ fontSize: 12, letterSpacing: '.2em', textTransform: 'uppercase', color: akzent }}>{ort ? 'Wusstest du?' : 'Die Stadt'}</div>
          <h2 style={{ margin: '8px 0 10px', fontSize: handy ? 24 : 'clamp(26px, 2.4vw, 38px)', fontWeight: 300, letterSpacing: '-.02em', lineHeight: 1.1, color: FARBE.ink }}>{ort ? ort.name : stadt.name}</h2>
          {fakt && <p key={`${zeigeOrt}-${faktNr}`} style={{ margin: 0, fontSize: 16, lineHeight: 1.55, color: FARBE.inkDim, animation: 'vision-einblenden .6s ease both' }}>{fakt}</p>}
          {zuZeigen.length > 0 && (
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${STADT_BLICK.rand}` }}>
              <div style={{ fontSize: 12, letterSpacing: '.2em', textTransform: 'uppercase', color: akzent }}>{ort ? 'Heute hier' : `Heute in ${stadt.name}`}</div>
              {(alleMeldungen ? zuZeigen : zuZeigen.slice(0, 1)).map((m, i) => {
                const ziel = !ort && m.ortId ? stadt.orte.find(o => o.id === m.ortId) ?? null : null;
                return (
                  <div key={i} style={{ marginTop: 10, fontSize: 15, lineHeight: 1.45, color: FARBE.inkDim }}>
                    {m.link ? <a href={m.link} target="_blank" rel="noopener noreferrer" style={{ color: FARBE.ink, textDecoration: 'none' }}>{m.titel}</a> : <span style={{ color: FARBE.ink }}>{m.titel}</span>}
                    <span style={{ fontSize: 12, color: FARBE.inkLeise }}>{m.quelle ? ` · ${m.quelle}` : ''}{uhrzeit(m.zeit)}</span>
                    {ziel && <button type="button" onClick={() => ortWaehlen(ziel.id)} style={{ ...knopf, minHeight: 32, padding: '2px 12px', fontSize: 13, marginLeft: 8 }}>◎ {ziel.name}</button>}
                  </div>
                );
              })}
              {zuZeigen.length > 1 && (
                <button type="button" aria-expanded={alleMeldungen} onClick={() => setAlleMeldungen(x => !x)}
                  style={{ ...knopf, minHeight: 44, marginTop: 10, padding: '0 14px', fontSize: 13, color: akzent }}>
                  {alleMeldungen ? 'Weniger zeigen' : `+ ${zuZeigen.length - 1} weitere Meldung${zuZeigen.length - 1 === 1 ? '' : 'en'}`}
                </button>
              )}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
            <button type="button" style={knopf} onClick={() => naechster(-1)} aria-label="Voriger Ort">‹</button>
            <button type="button" style={{ ...knopf, background: akzent, color: STADT_BLICK.grund, borderColor: akzent, fontWeight: 600 }} onClick={() => naechster(1)}>
              {ort ? 'Nächster Ort ›' : 'Erster Ort ›'}
            </button>
          </div>
          {handy && <div style={{ marginTop: 12, fontSize: 11, lineHeight: 1.4, color: FARBE.inkLeise }}>{stadt.nachweise.join(' · ')}</div>}
        </div>
      </div>

      {/* Nachweis der Luftbilder (Lizenz verlangt die Namensnennung) */}
      {!handy && (
        <div style={{ position: 'absolute', right: 32, bottom: 12, fontSize: 11, color: FARBE.inkLeise, textAlign: 'right', maxWidth: 520, pointerEvents: 'none' }}>
          {stadt.nachweise.join(' · ')}
        </div>
      )}
    </div>
  );
}
