'use client';

// ─── Vision Control › „Woran Manni arbeitet“ (23.12.) ────────────────────────────────────────────────────────────────────────────────────
// Wunsch des Inhabers: „wie bei Claude — eine sichtbare Liste mit Schritten, der aktuelle hervorgehoben, jeder Werkzeug-Schritt live … ich will verstehen,
// woran er arbeitet, damit ich es bewerten kann.“ Dieser Baustein ZEICHNET nur den Arbeitsplan (gerechnet in lib/manni/arbeit-plan.ts):
//   · oben die Lage in einer Zeile („Schritt 3 von 5 · liest die Pipeline“), darunter die Schritte in Reihenfolge — wartet ○ · läuft (atmender Punkt,
//     hervorgehoben) · fertig ✓ · ging nicht ✕ · wartet auf dein Ja →;
//   · jeder Schritt klappt auf: was passiert ist (fester Satz je Art), Dauer, die Ansichten, die er auf der Bühne geöffnet hat (↗ Titel · ◫ daneben),
//     die Karte, die auf dein Ja wartet (→ zur Karte), und — baut er einen Ablauf — den Ablauf als kleiner Fluss;
//   · am Ende „Das habe ich gemacht“ in einem Satz mit Zahlen, darunter die Wege zu Geöffnetem und wartenden Karten.
// Hover/Fokus auf einen Schritt mit Ansicht zieht den Lichtfaden zum Fenster mit derselben Nummer (`arbeitZeigen` → ArbeitsFaden.tsx).
// Nie Text Dritter, nie Eingaben/Ergebnisse von Werkzeugen, kein Markdown, kein HTML aus Daten — nur Texte aus festen Stellen und Titel eigener Ansichten.

import { memo, useEffect, useId, useState } from 'react';
import { Erklaert } from '../ui';
import { AKZENT_MODUS, BEDEUTUNG_FARBE, ECKE, FARBE } from '@/lib/make-one/design';
import { ART_ETIKETT, STAND_TEXT, dauerText, planBilanz, planLage, schrittWirkung, type ArbeitsPlan as Plan, type PlanSchritt, type PlanStand } from '@/lib/manni/arbeit-plan';
import { prozessSatz, type ProzessBild, type ProzessKanal } from '@/lib/manni/arbeit-prozess';
import { freigabeZeigen } from './buehne-oeffnen';

// ── Lichtfaden Schritt ↔ Fenster: nur ein Ereignis im Tab ─────────────────────────────────────────────────────────────────────────────────
export const ARBEIT_ZEIGEN = 'manni-arbeit-zeigen';
export interface ArbeitZiel { lauf: string; nr: number }
/** Den Faden zu einem Schritt zeigen (oder `null` = keinen). */
export function arbeitZeigen(z: ArbeitZiel | null) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ArbeitZiel | null>(ARBEIT_ZEIGEN, { detail: z }));
}
/** Schlüssel, unter dem Schritt-Zeile und Fenster-Marke einander finden. */
export const arbeitSchluessel = (z: ArbeitZiel) => `${z.lauf}:${z.nr}`;

const ZEICHEN: Record<PlanStand, string> = { wartet: '○', laeuft: '', fertig: '✓', gescheitert: '✕', karte: '→' };
const standFarbe = (s: PlanStand): string => (s === 'fertig' ? BEDEUTUNG_FARBE.gut : s === 'gescheitert' ? BEDEUTUNG_FARBE.kritisch : s === 'karte' ? BEDEUTUNG_FARBE.achtung : s === 'laeuft' ? AKZENT_MODUS : FARBE.inkLeise);

const leise = { fontSize: 12, color: FARBE.inkLeise } as const;
const knopf = { minHeight: 44, padding: '0 12px', borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linie}`, background: 'transparent', color: AKZENT_MODUS, fontSize: 13, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 } as const;

/** Der Satz unter einem Bild: was man sieht (wie `WasSeheIch` im Unternehmen, hier im Ton des Docks). */
export function WasSeheIch({ children }: { children: React.ReactNode }) {
  return <p style={{ fontSize: 13, lineHeight: 1.45, color: FARBE.inkDim, margin: '6px 0 0' }}><strong style={{ color: FARBE.ink, fontWeight: 600 }}>Was sehe ich?</strong> {children}</p>;
}

// ── Ein Ablauf als kleiner Fluss (oben → unten, Lichtfaden in der Mitte) ─────────────────────────────────────────────────────────────────

const KANAL_ZEICHEN: Record<ProzessKanal, string> = { mail: '✉', anruf: '☎', linkedin: 'in', instagram: '◎', takt: '⟳', pruefen: '◇', karte: '✓' };
const KANAL_FARBE: Record<ProzessKanal, string> = {
  mail: BEDEUTUNG_FARBE.achtung, anruf: BEDEUTUNG_FARBE.gut, linkedin: BEDEUTUNG_FARBE.info, instagram: BEDEUTUNG_FARBE.info, takt: FARBE.inkDim, pruefen: FARBE.inkDim, karte: BEDEUTUNG_FARBE.gut,
};

export function ProzessFluss({ bild, entsteht = false, mitErklaerung = true }: { bild: ProzessBild | null; entsteht?: boolean; mitErklaerung?: boolean }) {
  // Während Manni baut, ist die Form noch nicht da: drei ruhige Platzhalter (Skelett), dann der echte Fluss.
  if (!bild) {
    return (
      <div data-arbeit="fluss-entsteht" aria-label="Der Ablauf entsteht gerade" style={{ display: 'grid', gap: 6, padding: '6px 0' }}>
        {[0, 1, 2].map(i => <span key={i} className="manni-skelett" style={{ height: 22, borderRadius: 8, width: `${80 - i * 12}%` }} />)}
        {entsteht && <span style={leise}>Der Ablauf entsteht — gleich steht hier seine Form.</span>}
      </div>
    );
  }
  return (
    <figure data-arbeit="fluss" aria-label={prozessSatz(bild)} style={{ margin: '6px 0 0' }}>
      <Erklaert erklaerung="manni.arbeitProzess" name="Ablauf als Fluss">
        <div style={{ ...leise, textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 11, marginBottom: 4 }}>{bild.titel}</div>
      </Erklaert>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, position: 'relative' }}>
        {/* Der Lichtfaden: eine ruhige Linie im Ton des Modus, hinter den Knoten. */}
        <span aria-hidden style={{ position: 'absolute', left: 13, top: 12, bottom: 12, width: 2, borderRadius: 1, background: `linear-gradient(${AKZENT_MODUS}, transparent)`, opacity: 0.55 }} />
        {bild.knoten.map(k => {
          const rand = k.art === 'schritt' ? (k.kanal ? KANAL_FARBE[k.kanal] : FARBE.linie) : FARBE.linie;
          return (
            <li key={k.nr} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8, minHeight: 32, padding: '2px 0' }}>
              <span aria-hidden style={{
                flex: '0 0 auto', width: 28, height: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 600,
                borderRadius: k.kanal === 'pruefen' ? 4 : k.art === 'schritt' ? 8 : 14, transform: k.kanal === 'pruefen' ? 'rotate(45deg) scale(.8)' : undefined,
                border: `1px solid ${rand}`, background: FARBE.flaeche, color: k.art === 'schritt' && k.kanal ? KANAL_FARBE[k.kanal] : FARBE.inkDim,
              }}><span style={{ transform: k.kanal === 'pruefen' ? 'rotate(-45deg)' : undefined }}>{k.art === 'start' ? '▶' : k.art === 'ende' ? '■' : k.kanal ? KANAL_ZEICHEN[k.kanal] : '•'}</span></span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: k.art === 'schritt' ? FARBE.ink : FARBE.inkDim, overflowWrap: 'anywhere' }}>{k.text}</span>
              {k.wann && <span style={{ ...leise, flex: '0 0 auto', border: `1px solid ${FARBE.linieWeich}`, borderRadius: 999, padding: '1px 8px' }}>{k.wann}</span>}
            </li>
          );
        })}
      </ol>
      {mitErklaerung && <WasSeheIch>Die Reihenfolge, in der dieser Ablauf je Person läuft — von oben nach unten, mit dem Tag ab dem Start. Es wirkt erst nach deinem Ja an der Karte.</WasSeheIch>}
    </figure>
  );
}

// ── Ein Schritt ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ArbeitAktionen {
  oeffnen: (href: string) => void;
  daneben?: (f: { href: string; titel: string }) => void;
}

function SchrittZeile({ s, lauf, aktionen, kompakt }: { s: PlanSchritt; lauf: string; aktionen: ArbeitAktionen; kompakt: boolean }) {
  // Ein Ablauf, der gebaut wird, steht von selbst offen — das ist das, was man bewerten will.
  const [offen, setOffen] = useState(!!s.prozess);
  useEffect(() => { if (s.prozess) setOffen(true); }, [s.prozess]);
  const id = useId();
  const ziel = { lauf, nr: s.nr };
  const mitFenster = !!s.ansichten?.length;
  const laeuft = s.stand === 'laeuft';
  const dauer = dauerText(s);
  const baut = s.werkzeug && !s.prozess && laeuft && /(ablauf_vorbereiten|regel_vorbereiten|aus_gespraechen_vorbereiten|^regel_anlegen$)/.test(s.werkzeug);
  return (
    <li className="manni-schritt" data-stand={s.stand} data-arbeit-zeile={arbeitSchluessel(ziel)}
      onMouseEnter={mitFenster ? () => arbeitZeigen(ziel) : undefined} onMouseLeave={mitFenster ? () => arbeitZeigen(null) : undefined}
      style={{
        borderRadius: 10, padding: '0 6px', margin: '0 -6px',
        // Der laufende Schritt ist hervorgehoben: Kante im Ton des Modus und eine leicht getönte Fläche.
        background: laeuft ? FARBE.flaecheHoch : 'transparent', boxShadow: laeuft ? `inset 2px 0 0 ${AKZENT_MODUS}` : 'none',
      }}>
      <button type="button" aria-expanded={offen} aria-controls={id} onClick={() => setOffen(o => !o)}
        onFocus={mitFenster ? () => arbeitZeigen(ziel) : undefined} onBlur={mitFenster ? () => arbeitZeigen(null) : undefined}
        aria-label={`Schritt ${s.nr}: ${s.text} — ${STAND_TEXT[s.stand]}`}
        style={{ width: '100%', minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', color: FARBE.ink }}>
        <span aria-hidden style={{ flex: '0 0 auto', width: 20, textAlign: 'center', fontSize: 12, color: FARBE.inkLeise, fontVariantNumeric: 'tabular-nums' }}>{s.nr}</span>
        <span aria-hidden style={{ flex: '0 0 auto', width: 16, display: 'inline-flex', justifyContent: 'center', color: standFarbe(s.stand), fontSize: 13 }}>
          {laeuft ? <span className="manni-schritt-punkt" style={{ width: 8, height: 8, background: AKZENT_MODUS }} /> : ZEICHEN[s.stand]}
        </span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: s.stand === 'wartet' ? FARBE.inkLeise : laeuft ? FARBE.ink : FARBE.inkDim, fontWeight: laeuft ? 600 : 400, overflowWrap: 'anywhere' }}>
          {s.text}{s.ansichten?.length === 1 && s.art === 'oeffnet' ? `: ${s.ansichten[0].titel}` : ''}
        </span>
        {!kompakt && s.art !== 'verstehen' && s.art !== 'antwort' && <span style={{ ...leise, flex: '0 0 auto' }}>{ART_ETIKETT[s.art]}</span>}
        <span style={{ ...leise, flex: '0 0 auto', color: standFarbe(s.stand), minWidth: kompakt ? 0 : 46, textAlign: 'right' }}>{laeuft ? 'läuft …' : s.stand === 'karte' ? 'dein Ja' : s.stand === 'gescheitert' ? 'ging nicht' : dauer || STAND_TEXT[s.stand]}</span>
        <span aria-hidden style={{ ...leise, flex: '0 0 auto' }}>{offen ? '▾' : '▸'}</span>
      </button>
      {(offen || baut) && (
        <div id={id} style={{ padding: '0 0 8px 44px', display: 'grid', gap: 6 }}>
          {offen && <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: FARBE.inkDim }}>{schrittWirkung(s)}{dauer && !laeuft ? ` · ${dauer}` : ''}</p>}
          {offen && s.ansichten?.map(a => (
            <div key={a.href} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button type="button" style={knopf} onClick={() => aktionen.oeffnen(a.href)} onMouseEnter={() => arbeitZeigen(ziel)} onMouseLeave={() => arbeitZeigen(null)}>↗ {a.titel}</button>
              {aktionen.daneben && <button type="button" style={{ ...knopf, color: FARBE.inkDim }} onClick={() => aktionen.daneben!(a)} aria-label={`${a.titel} daneben öffnen`}>◫ Daneben</button>}
            </div>
          ))}
          {offen && s.karte && (
            <button type="button" style={{ ...knopf, color: BEDEUTUNG_FARBE.achtung, justifySelf: 'start' }} onClick={() => freigabeZeigen(s.karte!.id, () => undefined)}>→ Zur Karte: {s.karte.titel}</button>
          )}
          {(s.prozess || baut) && <ProzessFluss bild={s.prozess ?? null} entsteht={!!baut} />}
        </div>
      )}
    </li>
  );
}

// ── Der ganze Plan ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ArbeitsPlanProps {
  plan: Plan;
  /** Läuft der Zug gerade (Strom)? Dann stehen die Schritte offen und die Lage wird höflich angesagt. */
  live?: boolean;
  /** Schritte von Anfang an aufgeklappt (der jüngste Zug) — ältere stehen zu, die Bilanz bleibt sichtbar. */
  offen?: boolean;
  aktionen: ArbeitAktionen;
  /** Name des Assistenten (aus der Instanz). */
  name: string;
}

function istKompakt(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 720px)').matches;
}

function ArbeitsPlanRoh({ plan, live = false, offen: anfangsOffen = false, aktionen, name }: ArbeitsPlanProps) {
  const [offen, setOffen] = useState(live || anfangsOffen);
  const [kompakt, setKompakt] = useState(false);
  useEffect(() => { setKompakt(istKompakt()); }, []);
  useEffect(() => { if (live) setOffen(true); }, [live]);
  const lage = planLage(plan);
  const bilanz = plan.zu ? planBilanz(plan) : null;
  const zeigen = kompakt && live && !offen ? plan.schritte.filter(s => s.stand === 'laeuft') : plan.schritte;
  const id = useId();
  return (
    <section data-arbeit="plan" data-live={live ? 'an' : undefined} aria-label={live ? `Woran ${name} arbeitet` : 'Das habe ich gemacht'}
      style={{ margin: '0 0 8px', padding: '8px 10px', border: `1px solid ${live ? FARBE.linie : FARBE.linieWeich}`, borderRadius: ECKE.flach, background: live ? FARBE.flaeche : 'transparent' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <Erklaert erklaerung="manni.arbeit" name={live ? `Woran ${name} arbeitet` : 'Das habe ich gemacht'}>
          <span style={{ fontSize: 13, fontWeight: 600, color: FARBE.ink }}>{live ? `Woran ${name} arbeitet` : 'Das habe ich gemacht'}</span>
        </Erklaert>
        <span aria-live={live ? 'polite' : undefined} style={{ ...leise, flex: '1 1 140px', minWidth: 0 }}>{bilanz ? '' : lage.satz}</span>
      </div>
      {bilanz && (
        <div style={{ display: 'grid', gap: 6, marginTop: 2 }}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: FARBE.inkDim }}>{bilanz.satz}</p>
          {(bilanz.geoeffnet.length > 0 || bilanz.karten.length > 0) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {bilanz.geoeffnet.map(a => (
                <button key={`${a.nr}:${a.href}`} type="button" style={knopf} onClick={() => aktionen.oeffnen(a.href)}
                  onMouseEnter={() => arbeitZeigen({ lauf: plan.lauf, nr: a.nr })} onMouseLeave={() => arbeitZeigen(null)}
                  onFocus={() => arbeitZeigen({ lauf: plan.lauf, nr: a.nr })} onBlur={() => arbeitZeigen(null)}>↗ {a.titel}</button>
              ))}
              {bilanz.karten.map(k => (
                <button key={k.id} type="button" style={{ ...knopf, color: BEDEUTUNG_FARBE.achtung }} onClick={() => freigabeZeigen(k.id, () => undefined)}>→ {k.titel}</button>
              ))}
            </div>
          )}
        </div>
      )}
      {!live && (
        <button type="button" aria-expanded={offen} aria-controls={id} onClick={() => setOffen(o => !o)}
          style={{ minHeight: 44, background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', ...leise, fontSize: 13 }}>
          {offen ? '▾' : '▸'} {plan.schritte.length} Schritte {offen ? 'zuklappen' : 'ansehen'}
        </button>
      )}
      {(offen || (kompakt && live)) && (
        <ol id={id} style={{ listStyle: 'none', margin: '4px 0 0', padding: 0, display: 'grid', gap: 0 }}>
          {zeigen.map(s => <SchrittZeile key={`${s.nr}:${s.werkzeug ?? s.art}`} s={s} lauf={plan.lauf} aktionen={aktionen} kompakt={kompakt} />)}
        </ol>
      )}
      {kompakt && live && !offen && plan.schritte.length > zeigen.length && (
        <button type="button" onClick={() => setOffen(true)} style={{ minHeight: 44, background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', ...leise, fontSize: 13 }}>▸ alle {plan.schritte.length} Schritte</button>
      )}
      {offen && !kompakt && (
        <WasSeheIch>Jeder Arbeitsschritt dieser Antwort in Reihenfolge: grau wartet, der hervorgehobene läuft gerade, ✓ ist fertig, → wartet als Karte auf dein Ja. Ein Klick klappt auf, was gelesen, geöffnet oder vorbereitet wurde.</WasSeheIch>
      )}
    </section>
  );
}

/** Gemerkt: zeichnet nur neu, wenn sich der Plan ändert. */
export const ArbeitsPlanAnsicht = memo(ArbeitsPlanRoh);

// ── Marke am Fenster der Bühne: „Schritt 2“ ────────────────────────────────────────────────────────────────────────────────────────────

/** Die Marke im Kopf eines Fensters, das ein Arbeitsschritt geöffnet hat. Hover/Fokus zieht den Lichtfaden zum Schritt im Gespräch. */
export function SchrittMarke({ ziel }: { ziel: ArbeitZiel }) {
  return (
    <span tabIndex={0} data-arbeit-fenster={arbeitSchluessel(ziel)} title={`Geöffnet von Schritt ${ziel.nr} — im Gespräch unter „Woran Manni arbeitet“`}
      onMouseEnter={() => arbeitZeigen(ziel)} onMouseLeave={() => arbeitZeigen(null)} onFocus={() => arbeitZeigen(ziel)} onBlur={() => arbeitZeigen(null)}
      style={{ flex: '0 0 auto', fontSize: 12, color: AKZENT_MODUS, border: `1px solid ${FARBE.linie}`, borderRadius: 99, padding: '2px 8px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
      Schritt {ziel.nr}
    </span>
  );
}

/** Kurz zeigen, welcher Schritt ein Fenster geöffnet hat (beim Öffnen), danach wieder aus. */
export function arbeitKurzZeigen(z: ArbeitZiel, ms = 1800) {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => arbeitZeigen(z), 450);
  window.setTimeout(() => arbeitZeigen(null), 450 + ms);
}

// ── Der Lichtfaden Schritt ↔ Fenster (eine Ebene über allem, fängt keine Klicks) ───────────────────────────────────────────────────────

const sichtbar = (sel: string): HTMLElement | null =>
  Array.from(document.querySelectorAll<HTMLElement>(sel)).find(el => el.getClientRects().length > 0) ?? null;

/** Einmal im Dock gesetzt: zeichnet den Faden, solange ein Schritt oder ein Fenster „gezeigt“ wird. Nur Darstellung, nichts gespeichert. */
export function ArbeitsFaden() {
  const [ziel, setZiel] = useState<ArbeitZiel | null>(null);
  const [linie, setLinie] = useState<{ d: string; rahmen: { x: number; y: number; w: number; h: number } } | null>(null);
  useEffect(() => {
    const hoere = (e: Event) => setZiel((e as CustomEvent<ArbeitZiel | null>).detail ?? null);
    window.addEventListener(ARBEIT_ZEIGEN, hoere);
    return () => window.removeEventListener(ARBEIT_ZEIGEN, hoere);
  }, []);
  useEffect(() => {
    if (!ziel) { setLinie(null); return; }
    let lauf = 0;
    const key = CSS.escape(arbeitSchluessel(ziel));
    const rechne = () => {
      const zeile = sichtbar(`[data-arbeit-zeile="${key}"]`);
      const marke = sichtbar(`[data-arbeit-fenster="${key}"]`);
      const fenster = marke?.closest<HTMLElement>('.mission-fenster') ?? marke;
      if (!zeile || !fenster) { setLinie(null); return; }
      const a = zeile.getBoundingClientRect(); const b = fenster.getBoundingClientRect();
      // Vom rechten Rand des Schritts zum nächsten Rand des Fensters — eine weiche Kurve.
      const links = b.left >= a.right;
      const x1 = links ? a.right : a.left, y1 = a.top + a.height / 2;
      const x2 = links ? b.left : b.right, y2 = b.top + Math.min(28, b.height / 2);
      const mx = (x1 + x2) / 2;
      setLinie({ d: `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`, rahmen: { x: b.left, y: b.top, w: b.width, h: b.height } });
      lauf = window.requestAnimationFrame(rechne);
    };
    rechne();
    return () => window.cancelAnimationFrame(lauf);
  }, [ziel]);
  if (!linie) return null;
  return (
    <svg aria-hidden data-arbeit="faden" className="arbeit-faden" style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 60 }}>
      <path d={linie.d} fill="none" stroke={AKZENT_MODUS} strokeWidth={2} strokeLinecap="round" opacity={0.8} />
      <rect x={linie.rahmen.x + 1} y={linie.rahmen.y + 1} width={Math.max(0, linie.rahmen.w - 2)} height={Math.max(0, linie.rahmen.h - 2)} rx={14} fill="none" stroke={AKZENT_MODUS} strokeWidth={2} opacity={0.9} />
    </svg>
  );
}
