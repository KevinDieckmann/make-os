'use client';

// ─── MAKE OS — Bausteine der lebendigen Oberfläche ──────────────────────────
// 23.09.: schlank (eine Ebene, keine Rahmen, große Zahlen, nie eine Null).
// 24.09.: lebendig — Kevin: „das sieht tot aus, ich soll doch Spaß haben, da
// reinzugucken." Whoops Rezept dazu: dunkle Karten mit Tiefe, leuchtende
// Kennzahlfarben, Ringe mit Glow, Zahlen, die hochzählen, Trendbalken, und
// alles erscheint gestaffelt. Wer eine Seite baut, nimmt das hier.

import { hauch } from '@/lib/make-one/hauch';
import { useEffect, useId, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import Link from 'next/link';
import { klickSperren, type KlickSperre } from '@/lib/make-one/klick-sperre';
import { FARBE as C, LEUCHT, SCHRIFT, TYP, TIEF, leuchtFarbe } from '@/lib/make-one/design';

export { LEUCHT };

/**
 * Breite der Arbeitsfläche (24.09., Kevin: „das Ganze ist jetzt nur in der
 * Mitte"). Vorher 900 px und eine Kartenspalte — auf einem breiten Bildschirm
 * blieb links und rechts die Hälfte leer. Jetzt bis 1440 px; der
 * Wachstums-Kopf nimmt dieselbe Breite, damit beide Kanten übereinander stehen.
 */
export const SEITE_BREIT = 1440;
const HAAR = hauch(.06);

export function Seite({ titel, unter, rechts, children, breit = SEITE_BREIT }: { titel: ReactNode; unter?: ReactNode; rechts?: ReactNode; children: ReactNode; breit?: number }) {
  return (
    <div style={{ maxWidth: breit, margin: '0 auto', padding: '30px clamp(18px,4vw,48px) 72px', color: C.ink, fontFamily: SCHRIFT.text }}>
      <div className="os-auf" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontFamily: SCHRIFT.display, fontWeight: 700, fontSize: 'clamp(24px,3vw,30px)', letterSpacing: '-.025em', margin: 0, lineHeight: 1.1 }}>{titel}</h1>
          {unter && <div style={{ fontSize: TYP.body, color: C.inkDim, marginTop: 6 }}>{unter}</div>}
        </div>
        {rechts}
      </div>
      <div className="karten">{children}</div>
    </div>
  );
}

/** Eine Karte — dunkle Fläche mit Tiefe. `i` staffelt das Erscheinen, `akzent` legt einen farbigen Hauch an den Rand. */
export function Karte({ children, i = 0, akzent, style, id }: { children: ReactNode; i?: number; akzent?: string; style?: CSSProperties; id?: string }) {
  return (
    <section id={id} className="karte os-auf" style={{ ['--i' as string]: i, ...(akzent ? { boxShadow: `inset 0 1px 0 ${hauch(.06)}, 0 12px 32px rgba(0,0,0,.35), inset 0 0 0 1px ${akzent}1F, 0 0 44px -18px ${akzent}40` } : {}), ...style }}>
      {children}
    </section>
  );
}

/**
 * Dashboard-Aufteilung: zwei Spalten, die auf dem Handy untereinander stehen.
 * `verhaeltnis` 2:1 für Hauptsache + Seitenleiste, 1:1 für Gleichgewichtiges.
 * Jede Spalte stapelt ihre Karten für sich — nichts springt, wenn eine Karte
 * aufklappt, und es entstehen keine Löcher wie in einem starren Raster.
 */
export function Spalten({ children, verhaeltnis = '1:1' }: { children: ReactNode; verhaeltnis?: '1:1' | '2:1' | '1:2' | '3:2' }) {
  return <div className={`spalten spalten-${verhaeltnis.replace(':', '-')}`}>{children}</div>;
}
/** Eine Spalte in `Spalten`. `klebt` hält sie beim Scrollen oben (Lesefenster). */
export function Spalte({ children, klebt }: { children: ReactNode; klebt?: boolean }) {
  return <div className={`spalte${klebt ? ' spalte-klebt' : ''}`}>{children}</div>;
}
/** Gleich breite Karten nebeneinander, so viele, wie passen (`min` = Mindestbreite je Karte). */
export function Raster({ children, min = 360 }: { children: ReactNode; min?: number }) {
  return <div className="raster" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${min}px), 1fr))` }}>{children}</div>;
}
/** Teilt eine Liste abwechselnd auf zwei Spalten — für viele gleichartige Karten (Abteilungen, Gruppen). */
export function aufZwei<T>(liste: T[]): [T[], T[]] {
  return [liste.filter((_, i) => i % 2 === 0), liste.filter((_, i) => i % 2 === 1)];
}

export function Ueberschrift({ children, rechts, farbe }: { children: ReactNode; rechts?: ReactNode; farbe?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, margin: '0 0 10px' }}>
      <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, color: C.inkDim, letterSpacing: '.08em', textTransform: 'uppercase', margin: 0 }}>
        {farbe && <span style={{ width: 8, height: 8, borderRadius: '50%', background: farbe, boxShadow: `0 0 8px ${farbe}33` }} />}{children}
      </h2>
      {rechts && <span style={{ fontSize: 12, color: C.inkLeise, display: 'flex', gap: 12, alignItems: 'center' }}>{rechts}</span>}
    </div>
  );
}

export function Liste({ children }: { children: ReactNode }) {
  return <div>{children}</div>;
}

export function Zeile({ links, titel, unter, rechts, onClick, aktiv, umbrechen }: {
  links?: ReactNode; titel: ReactNode; unter?: ReactNode; rechts?: ReactNode; onClick?: () => void; aktiv?: boolean;
  /** Lange Titel/Zusätze brechen um, statt abgeschnitten zu werden (Dialoge am Handy, Praxis-Prüfung 03.10.). */
  umbrechen?: boolean;
}) {
  const kurz = umbrechen ? { overflowWrap: 'anywhere' as const } : { overflow: 'hidden' as const, textOverflow: 'ellipsis' as const, whiteSpace: 'nowrap' as const };
  return (
    <div onClick={onClick} className={`zeile${onClick ? ' zeile-klick fassbar' : ''}`} style={{
      display: 'flex', alignItems: 'center', gap: 14, padding: onClick ? '11px 6px' : '11px 2px', margin: onClick ? '0 -6px' : 0, borderBottom: `1px solid ${HAAR}`, minHeight: 50,
      cursor: onClick ? 'pointer' : 'default', background: aktiv ? hauch(.05) : 'transparent', borderRadius: aktiv ? 10 : 0,
    }}>
      {links}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: TYP.body, fontWeight: 500, ...kurz }}>{titel}</div>
        {unter && <div style={{ fontSize: 12.5, color: C.inkLeise, marginTop: 2, ...kurz }}>{unter}</div>}
      </div>
      {rechts}
    </div>
  );
}

/**
 * Segment-Umschalter. `umbrechen` (F3, 29.09.): für schmale Spalten (Kalender-Seitenleiste 280 px, Handy) — die Knöpfe
 * teilen sich die Breite und brechen in eine zweite Zeile um, statt abgeschnitten zu werden („Gemeinsam“).
 */
export function Segmente<T extends string>({ liste, aktiv, onWahl, umbrechen }: { liste: { id: T; label: string }[]; aktiv: T; onWahl: (id: T) => void; umbrechen?: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 2, background: hauch(.06), borderRadius: 12, padding: 3, ...(umbrechen ? { flexWrap: 'wrap' as const } : {}) }}>
      {liste.map(s => (
        <button key={s.id} onClick={() => onWahl(s.id)} aria-pressed={aktiv === s.id} style={{ padding: umbrechen ? '7px 10px' : '7px 14px', ...(umbrechen ? { flex: '1 1 auto', whiteSpace: 'nowrap' as const } : {}), borderRadius: 10, border: 'none', cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: TYP.bedien, fontWeight: 600, transition: 'background .2s ease, color .2s ease', background: aktiv === s.id ? C.ink : 'transparent', color: aktiv === s.id ? C.grund : C.inkDim }}>{s.label}</button>
      ))}
    </div>
  );
}

export function Leer({ children }: { children: ReactNode }) {
  return <div style={{ padding: '14px 2px', color: C.inkLeise, fontSize: TYP.bedien, lineHeight: 1.55 }}>{children}</div>;
}

/** Ein Punkt in Zustandsfarbe — tief, ohne Leuchtkranz (25.09.). */
export function Punkt({ farbe, groesse = 9 }: { farbe: string; groesse?: number }) {
  const leise = farbe === C.inkLeise || farbe === C.linie;
  return <span style={{ width: groesse, height: groesse, borderRadius: '50%', background: farbe, flex: '0 0 auto', display: 'inline-block', boxShadow: leise ? undefined : `0 0 8px ${farbe}55` }} />;
}

/** Pille in Kennzahlfarbe — „Grün", „Prio A", „3 offen". */
export function Chip({ farbe, children, umbrechen }: { farbe: string; children: ReactNode; umbrechen?: boolean }) {
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: `${farbe}22`, color: farbe, borderRadius: umbrechen ? 14 : 999, padding: '4px 11px', fontSize: 12, fontWeight: 700, letterSpacing: '.02em', ...(umbrechen ? { whiteSpace: 'normal' as const, overflowWrap: 'anywhere' as const, maxWidth: '100%', minWidth: 0 } : { whiteSpace: 'nowrap' as const }) }}>{children}</span>;
}

/** Haken (erledigt ↔ offen). Mit `label` (Titel der Aufgabe) sagt er dem Screenreader, WAS er abhakt (#62); Trefferfläche 44 px (#90). */
export function Haken({ an, onChange, farbe, label }: { an: boolean; onChange: () => void; farbe?: string; label?: string }) {
  const f = farbe ?? C.inkLeise;
  return (
    <button onClick={e => { e.stopPropagation(); onChange(); }} aria-label={label ? `„${label}“ ${an ? 'wieder öffnen' : 'als erledigt markieren'}` : an ? 'erledigt' : 'offen'} aria-pressed={an} className="fassbar treffer44" style={{
      width: 24, height: 24, borderRadius: 8, flex: '0 0 auto', cursor: 'pointer', display: 'grid', placeItems: 'center', transition: 'background .2s ease, box-shadow .2s ease',
      border: `2px solid ${an ? TIEF.rand(LEUCHT.gut) : f}`, background: an ? TIEF.flaeche(LEUCHT.gut) : 'transparent', color: LEUCHT.gut, fontSize: 13, fontWeight: 800,
    }}>{an ? '✓' : ''}</button>
  );
}

/**
 * Knopf. Liefert `onClick` ein Promise (async), ist er bis zu dessen Ende gesperrt (28.09., K4, #19): kein zweiter
 * Klick, `aria-busy`, leicht gedimmt — so legt ein Doppelklick nichts doppelt an (lib/make-one/klick-sperre.ts).
 */
export function Knopf({ children, onClick, leise, aus, farbe }: { children: ReactNode; onClick?: () => unknown; leise?: boolean; aus?: boolean; farbe?: string }) {
  const f = farbe ?? C.aktiv;
  const sperre = useRef<KlickSperre>({ laeuft: false });
  const [laeuft, setLaeuft] = useState(false);
  const lebt = useRef(true);
  useEffect(() => { lebt.current = true; return () => { lebt.current = false; }; }, []);
  const klick = () => { void klickSperren(sperre.current, onClick, l => { if (lebt.current) setLaeuft(l); }); };
  return (
    <button onClick={klick} disabled={aus} aria-busy={laeuft || undefined} className="fassbar" style={{
      ...(laeuft ? { opacity: 0.6 } : {}),
      fontFamily: SCHRIFT.text, fontSize: TYP.bedien, fontWeight: 700, padding: '9px 15px', borderRadius: 11, cursor: aus ? 'default' : laeuft ? 'progress' : 'pointer', transition: 'transform .15s ease, box-shadow .2s ease',
      // Tiefe Akzente (25.09.): der Hauptknopf getönt mit farbiger Kontur — nicht mehr Vollfarbe mit Leuchtschatten.
      ...(leise ? { border: `1px solid ${hauch(.1)}`, background: hauch(.04), color: C.ink }
        : aus ? { border: '1px solid transparent', background: hauch(.08), color: C.inkLeise }
        : TIEF.knopf(f)),
    }}>{children}</button>
  );
}

export const feld: CSSProperties = {
  width: '100%', background: hauch(.05), border: `1px solid ${hauch(.06)}`, borderRadius: 12, padding: '11px 14px',
  color: C.ink, fontFamily: SCHRIFT.text, fontSize: TYP.body, outline: 'none',
};

/** Zahl, die beim Öffnen hochzählt — „6,2" bleibt „6,2", „81" wird von 0 an gezählt. */
export function useHochzaehlen(text?: string, dauer = 900): string | undefined {
  const [anzeige, setAnzeige] = useState<string | undefined>(text);
  useEffect(() => {
    if (text == null) { setAnzeige(undefined); return; }
    const ruhig = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (ruhig || !/^-?\d+([.,]\d+)?$/.test(text)) { setAnzeige(text); return; }
    const komma = text.includes(','); const dez = (text.split(/[.,]/)[1] ?? '').length; const ziel = Number(text.replace(',', '.'));
    const start = performance.now(); let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dauer); const e = 1 - Math.pow(1 - p, 3);
      const v = (ziel * e).toFixed(dez); setAnzeige(komma ? v.replace('.', ',') : v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, dauer]);
  return anzeige;
}

/** Der Ring — Zahl innen, Glow in der Kennzahlfarbe, füllt sich beim Öffnen. */
/** Der Rahmen des Rings: mit `href` ein Link (Grafik führt weiter, `data-grafik-weiter`), sonst ein schlichter Kasten. */
function RingRahmen({ href, hinweis, px, children }: { href?: string; hinweis: string; px: string; children: ReactNode }) {
  const stil: CSSProperties = { position: 'relative', width: px, aspectRatio: '1', display: 'block' };
  if (!href) return <div style={stil}>{children}</div>;
  return <Link href={href} data-grafik-weiter="" className="fassbar" title={hinweis} aria-label={hinweis} style={{ ...stil, color: 'inherit', textDecoration: 'none', borderRadius: '50%' }}>{children}</Link>;
}

export function Ring({ wert, einheit, label, farbe, anteil, groesse = 'normal', unter, href, hinweis }: {
  wert?: string; einheit?: string; label: string; farbe: string; anteil?: number; groesse?: 'klein' | 'normal' | 'gross'; unter?: ReactNode;
  /** Wohin der Ring führt (16.10., Abnahme 2 · B7: „jede Grafik führt weiter“) — z. B. der Verlauf oder die Ist-Monate dahinter. */
  href?: string;
  /** Was der Klick öffnet (title + Vorleser), z. B. „Verlauf des Index öffnen“. */
  hinweis?: string;
}) {
  const [an, setAn] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setAn(true)); return () => cancelAnimationFrame(t); }, []);
  const zahl = useHochzaehlen(wert);
  const r = 52, u = 2 * Math.PI * r;
  const ziel = anteil != null ? Math.max(0.02, Math.min(1, anteil)) : 0;
  const px = groesse === 'gross' ? 'clamp(150px, 20vw, 190px)' : groesse === 'klein' ? 'clamp(58px, 9vw, 72px)' : 'clamp(104px, 13vw, 128px)';
  const fs = groesse === 'gross' ? 'clamp(40px,5vw,52px)' : groesse === 'klein' ? 'clamp(15px,2vw,18px)' : 'clamp(26px,3.4vw,32px)';
  const hat = wert != null && anteil != null;
  const verlaufId = `ring-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: groesse === 'klein' ? 6 : 10 }}>
      <RingRahmen href={href} hinweis={hinweis ?? label} px={px}>
        <svg viewBox="0 0 120 120" style={{ width: '100%', height: '100%', display: 'block', filter: hat ? TIEF.svgSchein(farbe, groesse === 'klein' ? 6 : 12) : undefined }} aria-hidden>
          {/* Tiefe Akzente (25.09.): kräftige Farbe mit Tiefe — Verlauf von der vollen Farbe in den tieferen
              Ton, getönte Scheibe mit feiner Kontur (wie das Kürzel in der Akte), weicher Schein statt Neon. */}
          <defs>
            <linearGradient id={verlaufId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={farbe} />
              <stop offset="100%" style={{ stopColor: TIEF.tiefer(farbe, 60) }} />
            </linearGradient>
          </defs>
          {hat && <circle cx="60" cy="60" r={r - 7} fill={TIEF.flaeche(farbe)} stroke={`${farbe}26`} strokeWidth="1" />}
          <circle cx="60" cy="60" r={r} fill="none" stroke={hauch(.07)} strokeWidth={groesse === 'klein' ? 8 : 9} />
          {hat && <circle cx="60" cy="60" r={r} fill="none" stroke={`url(#${verlaufId})`} strokeWidth={groesse === 'klein' ? 8 : 9} strokeLinecap="round"
            strokeDasharray={u.toFixed(1)} strokeDashoffset={(u * (1 - (an ? ziel : 0))).toFixed(1)} transform="rotate(-90 60 60)"
            style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.22,1,.36,1)' }} />}
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <div style={{ fontFamily: SCHRIFT.display, fontWeight: 700, fontSize: fs, letterSpacing: '-.04em', lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: wert == null ? C.inkLeise : C.ink }}>
            {zahl ?? '—'}{wert != null && einheit && <span style={{ fontSize: '.42em', fontWeight: 600, color: C.inkDim, marginLeft: 1 }}>{einheit}</span>}
          </div>
        </div>
      </RingRahmen>
      <div style={{ fontSize: groesse === 'klein' ? 11.5 : TYP.bedien, fontWeight: 600, color: groesse === 'klein' ? C.inkDim : C.ink, letterSpacing: groesse === 'klein' ? '.02em' : undefined, textAlign: 'center' }}>{label}</div>
      {unter}
    </div>
  );
}

/** Trendbalken — sieben oder vierzehn Tage, der letzte leuchtet. */
export function Balken({ werte, max, farbe, hoehe = 44, titel }: { werte: (number | null)[]; max: number; farbe: string; hoehe?: number; titel?: string[] }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: hoehe }}>
      {werte.map((w, i) => {
        const letzte = i === werte.length - 1;
        const h = w == null ? 3 : Math.max(3, Math.round((Math.min(w, max) / max) * hoehe));
        return <div key={i} className="balken-auf" title={titel?.[i]} style={{ ['--i' as string]: i, flex: 1, height: h, borderRadius: 3, background: w == null ? hauch(.08) : letzte ? `linear-gradient(180deg, ${farbe}, ${TIEF.tiefer(farbe, 60)})` : `${farbe}66`, boxShadow: letzte && w != null ? TIEF.schein(farbe, 16) : undefined }} />;
      })}
    </div>
  );
}

/** Große Zahl mit Beschriftung — hochzählend. */
export function Zahl({ wert, label, farbe, gross }: { wert?: string; label: ReactNode; farbe?: string; gross?: boolean }) {
  const z = useHochzaehlen(wert);
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: SCHRIFT.display, fontWeight: 700, fontSize: gross ? 'clamp(38px,5.5vw,52px)' : 'clamp(20px,2.6vw,24px)', letterSpacing: '-.03em', lineHeight: 1.05, fontVariantNumeric: 'tabular-nums', color: wert == null ? C.inkLeise : farbe ?? C.ink }}>{z ?? '—'}</div>
      <div style={{ fontSize: 12.5, color: C.inkDim, marginTop: 4 }}>{label}</div>
    </div>
  );
}

/** Fortschrittsbalken in Kennzahlfarbe. */
export function Fortschritt({ anteil, farbe }: { anteil: number; farbe: string }) {
  const [an, setAn] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setAn(true)); return () => cancelAnimationFrame(t); }, []);
  return (
    <div style={{ height: 8, background: hauch(.07), borderRadius: 4, overflow: 'hidden' }}>
      <div style={{ width: `${Math.round(Math.max(0, Math.min(1, an ? anteil : 0)) * 100)}%`, height: '100%', background: TIEF.verlauf(farbe), borderRadius: 4, boxShadow: TIEF.schein(farbe, 14), transition: 'width 1s cubic-bezier(.22,1,.36,1)' }} />
    </div>
  );
}

export const zoneFarbe = (v?: number | null) => leuchtFarbe(v);
/**
 * Farbe eines SCORES (Klarheit 22.12., Inhaber: „Rot nur bei Dringlichkeit“): gut ab 60, darunter gelb (`achtung`) — nie rot. Ein niedriger Score ist
 * ein Hebel, keine Frist; Rot bleibt Überfälligem und verstrichenen Fristen. `zoneFarbe` (mit Rot) bleibt für echte Zonen (Recovery, Kurs).
 */
export const scoreZoneFarbe = (v?: number | null) => (v == null ? C.inkLeise : v >= 60 ? LEUCHT.gut : LEUCHT.achtung);
export const prioFarbe = (p: string) => (p === 'critical' ? LEUCHT.kritisch : p === 'high' ? LEUCHT.achtung : p === 'medium' ? LEUCHT.puls : C.inkLeise);
