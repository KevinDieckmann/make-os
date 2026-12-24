'use client';

// ─── Standard · Knöpfe, Wahl, Reiter (03.10., DESIGN_STANDARD.md) ───────────
// Abgeleitet aus Netzwerken (Gross, Wahl, Aktionsleiste) und schlank.tsx (Knopf mit Doppelklick-Sperre, Pillen, Segmente).
// Ziele: Hauptaktion 48 px, alles andere am Handy ≥ 44 px (Klassen `ui-knopf`/`ui-wahl` in globals.css, mit Medienabfrage —
// Inline-Stil kann das nicht). Farben nur aus lib/make-one/design.ts.

import { hauch } from '@/lib/make-one/hauch';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { klickSperren, type KlickSperre } from '@/lib/make-one/klick-sperre';
import { useHandy } from './medien';
import { Erklaert, useAnZeileMelden, type ErklaerungsQuelle } from './erklaerung';
import { FARBE as C, SCHRIFT, TIEF, TYP, LEUCHT, RAND, ECKE, AKZENT, GLAS, toenung, WERKZEUG_STIL, WERKZEUG_WAHL } from '@/lib/make-one/design';
import { useBereichFarbe, anRing } from './bereich-farbe';

export type KnopfTon = 'haupt' | 'leise' | 'gut' | 'warn';

/** Die Tönung eines Knopfes: Hauptaktion getönt mit farbiger Kontur (Rezept TIEF), leise = Weißhauch, aus = flach. */
function knopfFarbe(ton: KnopfTon, farbe: string | undefined, leise: boolean | undefined, aus: boolean | undefined): CSSProperties {
  const f = farbe ?? (ton === 'gut' ? LEUCHT.gut : ton === 'warn' ? LEUCHT.achtung : C.aktiv);
  if (aus) return { border: '1px solid transparent', background: hauch(.08), color: C.inkLeise };
  if (leise || ton === 'leise') return { border: `1px solid ${RAND.stark}`, background: hauch(.05), color: C.ink };
  // Vision-Stil (18.12., D1): ohne eigene Farbe trägt die Hauptaktion die Stimmung des Modus (AKZENT = `var(--ui-akzent, aktiv)`) — dasselbe
  // TIEF-Rezept, nur über color-mix (Hex-Alpha geht an einer Variable nicht). Ohne Stimmung sieht er aus wie vorher.
  if (GLAS.an && !farbe && ton === 'haupt') return { background: toenung(AKZENT, 14), border: `1px solid ${toenung(AKZENT, 50)}`, color: AKZENT };
  return TIEF.knopf(f);
}

export interface KnopfProps {
  children: ReactNode;
  /** Liefert die Handlung ein Promise, ist der Knopf bis zu dessen Ende gesperrt (kein Doppelklick, `aria-busy`). */
  onClick?: () => unknown;
  /** Zurückhaltend (Abbrechen, Zweitaktion). */
  leise?: boolean;
  aus?: boolean;
  /** Akzentfarbe (Bereichsfarbe) — Standard POINCAP-Petrol. */
  farbe?: string;
  /** Die EINE Hauptaktion der Ansicht: 48 px hoch, 16 px Schrift. */
  haupt?: boolean;
  /** Über die ganze Breite. */
  voll?: boolean;
  /** Netzwerken-Schreibweise: haupt · leise · gut · warn. */
  ton?: KnopfTon;
  href?: string;
  titel?: string;
  typ?: 'button' | 'submit';
  ariaLabel?: string;
  style?: CSSProperties;
}

/**
 * EIN Knopf für alles. `haupt` = die Hauptaktion (48 px), sonst 40 px am Rechner und 44 px am Handy. Mit `href` ein Link (intern über next/link).
 * Hinweis: Ein Knopf ohne `haupt` sieht auch mit Tönung wie eine Nebenaktion aus — je Ansicht höchstens EIN `haupt`.
 */
export function Knopf({ children, onClick, leise, aus, farbe, haupt, voll, ton = 'haupt', href, titel, typ = 'button', ariaLabel, style }: KnopfProps) {
  const sperre = useRef<KlickSperre>({ laeuft: false });
  const [laeuft, setLaeuft] = useState(false);
  const lebt = useRef(true);
  useEffect(() => { lebt.current = true; return () => { lebt.current = false; }; }, []);
  const klick = () => { void klickSperren(sperre.current, onClick, l => { if (lebt.current) setLaeuft(l); }); };
  const klasse = `ui-knopf fassbar${haupt ? ' ui-knopf-haupt' : ''}${haupt && !leise && !aus && ton === 'haupt' ? ' ui-knopf-schein' : ''}${voll ? ' ui-knopf-voll' : ''}`;
  const stil: CSSProperties = { ...knopfFarbe(ton, farbe, leise, aus), cursor: aus ? 'default' : laeuft ? 'progress' : 'pointer', ...(laeuft ? { opacity: 0.6 } : {}), ...style };
  if (href && !aus) {
    const extern = /^(https?:|mailto:|tel:)/.test(href);
    return extern
      ? <a href={href} onClick={onClick ? () => { void onClick(); } : undefined} className={klasse} style={stil} title={titel} aria-label={ariaLabel} {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>
      : <Link href={href} onClick={onClick ? () => { void onClick(); } : undefined} className={klasse} style={stil} title={titel} aria-label={ariaLabel}>{children}</Link>;
  }
  return <button type={typ} onClick={klick} disabled={aus} aria-busy={laeuft || undefined} aria-label={ariaLabel} className={klasse} style={stil} title={titel}>{children}</button>;
}

/** Netzwerken-Name für den großen Knopf: über die ganze Breite; `haupt` = die Hauptaktion (52 px), sonst 48. */
export function Gross({ children, onClick, ton = 'leise', aus, href, kleinerAbstand, titel }: { children: ReactNode; onClick?: () => unknown; ton?: KnopfTon; aus?: boolean; href?: string; kleinerAbstand?: boolean; titel?: string }) {
  return <Knopf voll haupt ton={ton} aus={aus} href={href} onClick={onClick} titel={titel} style={{ minHeight: kleinerAbstand ? 48 : 52, borderRadius: 14 }}>{children}</Knopf>;
}

/** Wahl-Chip (ein Wert aus mehreren) — Tippziel wie ein Knopf. */
export function Wahl({ an, onClick, children, farbe: eigene, klein }: { an: boolean; onClick: () => void; children: ReactNode; farbe?: string; klein?: boolean }) {
  // Ohne eigene Farbe: die Farbe des Bereichs (31.10.); aktiv mit dem „hier bist du“-Ring (ui-an, ./bereich-farbe.tsx).
  const bereich = useBereichFarbe();
  const farbe = eigene ?? bereich;
  return (
    <button type="button" onClick={onClick} aria-pressed={an} className={`ui-wahl fassbar${klein ? ' ui-wahl-klein' : ''}${an && !WERKZEUG_STIL ? ' ui-an' : ''}`} style={
      an && WERKZEUG_STIL ? WERKZEUG_WAHL : {
        border: `1px solid ${an ? TIEF.rand(farbe) : RAND.flaeche}`, background: an ? TIEF.flaeche(farbe) : hauch(.04), color: an ? farbe : C.ink,
        ...(an ? anRing(farbe) : {}),
      }}>{children}</button>
  );
}

type Eintrag<T extends string> = { id: T; label: string };

/** Eine Reihe Wahl-Chips, genau einer an (Filter, Ansichten). `einzeilig` wischt am Handy seitwärts, statt umzubrechen. */
export function Pillen<T extends string>({ liste, aktiv, onWahl, farbe, einzeilig }: { liste: Eintrag<T>[]; aktiv: T | null | undefined; onWahl: (id: T) => void; farbe?: string; einzeilig?: boolean }) {
  return (
    <div className={`ui-pillen${einzeilig ? ' ui-pillen-einzeilig' : ''}`}>
      {liste.map(l => <Wahl key={l.id} klein an={l.id === aktiv} farbe={farbe} onClick={() => onWahl(l.id)}>{l.label}</Wahl>)}
    </div>
  );
}

/** Mehrere Chips zugleich an (Kevin 26.09.: „immer alles mehrfach klickbar“). */
export function MehrfachPillen<T extends string>({ liste, aktiv, onWahl, farbe }: { liste: Eintrag<T>[]; aktiv: T[]; onWahl: (ids: T[]) => void; farbe?: string }) {
  return (
    <div className="ui-pillen">
      {liste.map(l => {
        const an = aktiv.includes(l.id);
        return <Wahl key={l.id} klein an={an} farbe={farbe} onClick={() => onWahl(an ? aktiv.filter(x => x !== l.id) : [...aktiv, l.id])}>{l.label}</Wahl>;
      })}
    </div>
  );
}

/** Anzeige-Pille in Kennzahlfarbe („Prio A“, „3 offen“) — nicht anklickbar, deshalb ohne Tippziel. */
export function Chip({ farbe, children, umbrechen }: { farbe: string; children: ReactNode; umbrechen?: boolean }) {
  return <span className="ui-chip" style={{ background: `${farbe}22`, color: farbe, borderRadius: umbrechen ? 14 : 999, ...(umbrechen ? { whiteSpace: 'normal', overflowWrap: 'anywhere', maxWidth: '100%', minWidth: 0 } : { whiteSpace: 'nowrap' }) }}>{children}</span>;
}

/** Segment-Umschalter (zwei bis fünf Ansichten): eine Fläche, die aktive Wahl getönt — wie die Reiter in Netzwerken. */
export function Segmente<T extends string>({ liste, aktiv, onWahl, umbrechen, farbe: eigene }: { liste: { id: T; label: ReactNode }[]; aktiv: T; onWahl: (id: T) => void; umbrechen?: boolean; farbe?: string }) {
  const bereich = useBereichFarbe();
  const farbe = eigene ?? bereich;
  return (
    <div className={`ui-segmente${umbrechen ? ' ui-segmente-umbrechen' : ''}`}>
      {liste.map(s => {
        const an = s.id === aktiv;
        return <button key={s.id} type="button" onClick={() => onWahl(s.id)} aria-pressed={an} className={`ui-segment fassbar${an && !WERKZEUG_STIL ? ' ui-an' : ''}`}
          style={an && WERKZEUG_STIL ? WERKZEUG_WAHL : { border: `1px solid ${an ? TIEF.rand(farbe) : 'transparent'}`, background: an ? TIEF.flaeche(farbe) : 'transparent', color: an ? farbe : C.inkDim, ...(an ? anRing(farbe) : {}) }}>{s.label}</button>;
      })}
    </div>
  );
}

export interface ReiterEintrag<T extends string = string> { id: T; label: ReactNode; farbe?: string }

/**
 * Reiterleiste (Rolle tablist): alle Reiter in EINER wischbaren Zeile, der aktive wird sichtbar gehalten. `gruppe` = leise Rahmung für die zweite
 * Gruppe (z. B. die Welten rechts). Aktiv = Bereichsfarbe getönt (Rezept TIEF) — nie Vollfläche.
 */
export function Reiter<T extends string>({ liste, aktiv, onWahl, farbe: eigene, gruppe, ariaLabel }: { liste: ReiterEintrag<T>[]; aktiv: T | null | undefined; onWahl: (id: T) => void; farbe?: string; gruppe?: boolean; ariaLabel?: string }) {
  const bereich = useBereichFarbe();
  const farbe = eigene ?? bereich;
  const wurzel = useRef<HTMLDivElement>(null);
  // Der aktive Reiter bleibt im sichtbaren Ausschnitt der wischbaren Zeile (nur waagerecht — die Seite scrollt nicht mit).
  useEffect(() => {
    const w = wurzel.current; const el = w?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!w || !el) return;
    const scroller = w.closest<HTMLElement>('.ui-reiter-zeile');
    if (!scroller) return;
    const a = el.getBoundingClientRect(); const s = scroller.getBoundingClientRect();
    if (a.left < s.left + 8 || a.right > s.right - 8) scroller.scrollTo({ left: scroller.scrollLeft + (a.left - s.left) - 16, behavior: 'smooth' });
  }, [aktiv]);
  return (
    <div ref={wurzel} role="tablist" aria-label={ariaLabel} className={`ui-reiter${gruppe ? ' ui-reiter-gruppe' : ''}`}>
      {liste.map(b => {
        const an = aktiv === b.id;
        const f = b.farbe ?? farbe;
        return (
          <button key={b.id} type="button" role="tab" aria-selected={an} onClick={() => onWahl(b.id)} className={`ui-reiter-knopf fassbar${an && !WERKZEUG_STIL ? ' ui-an' : ''}`}
            style={{ ...(an && WERKZEUG_STIL ? WERKZEUG_WAHL : { border: `1px solid ${an ? TIEF.rand(f) : 'transparent'}`, background: an ? TIEF.flaeche(f) : 'transparent', color: an ? C.ink : C.inkDim, ...(an ? anRing(f) : {}) }), fontFamily: SCHRIFT.text }}>
            {b.farbe && <span aria-hidden className="ui-reiter-punkt" style={{ background: b.farbe }} />}
            {b.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * DER Ein/Aus-Schalter (Rolle switch) — der einzige in MAKE OS (Review 03.10.; Wächter: kein `role="switch"` außerhalb von ui/).
 * Sichtbar klein und ruhig (Schiene 40 × 24), die Tippfläche mindestens 44 hoch. `onChange(v)` bekommt den NEUEN Zustand.
 * Drei Formen:
 *   · ohne Beschriftung — dann ist `ariaLabel` Pflicht (der Typ erzwingt es): Tabellen, Zeilen mit eigenem Titel.
 *   · mit Beschriftung (`children`) — Schiene, dann der Text; der Text ist der Name des Schalters.
 *   · `karte` — eine ganze Zeile als Fläche (fett die Beschriftung, darunter `beschreibung`, optional `symbol` vorn), Schiene
 *     rechts; für Entscheidungen mit Folgen (Netzwerken: „Wir haben persönlich gesprochen“).
 * Farbe der Schiene im „an“-Zustand = Bereichsfarbe (Standard Aktiv-Türkis).
 * ERKLÄRUNG (10.10., Kevin: „Wenn man auf die einzelnen Sachen klickt, möchte ich die Erklärung dahinter, mit Fallbeispiel“): jeder Schalter
 * verlangt `erklaerung` (Schlüssel aus lib/erklaerungen oder fertige Abschnitte) — daneben steht ein „i“, das „Was es bedeutet · Beispiel ·
 * Wenn an · Wenn aus“ darunter aufklappt. In einer `Zeile` klappt stattdessen deren Titel die Erklärung auf. Wo ein Schalter wirklich nichts
 * zu erklären hat (ein Erledigt-Haken, eine Tabellenzelle), steht `erklaerungOhne` mit dem Grund — der Wächter (tests/erklaerungen.test.ts) zählt sie.
 */
interface SchalterBasis { an: boolean; onChange: (v: boolean) => void; aus?: boolean; farbe?: string; titel?: string; testId?: string }
type Beschriftet = { children: NonNullable<ReactNode>; ariaLabel?: string };
type MitErklaerung = { erklaerung: ErklaerungsQuelle; erklaerungOhne?: undefined } | { erklaerungOhne: string; erklaerung?: undefined };
export type SchalterProps = SchalterBasis & MitErklaerung & (
  | (Beschriftet & { karte?: false; beschreibung?: undefined; symbol?: undefined })
  | (Beschriftet & { karte: true; beschreibung?: ReactNode; symbol?: ReactNode })
  | { children?: undefined; ariaLabel: string; karte?: false; beschreibung?: undefined; symbol?: undefined }
);

function Schiene({ an, farbe, aus }: { an: boolean; farbe: string; aus?: boolean }) {
  return (
    <span aria-hidden className="ui-schalter-schiene" style={{ position: 'relative', flex: '0 0 auto', width: 40, height: 24, borderRadius: 12, background: an ? farbe : C.linie, opacity: aus ? 0.55 : 1, transition: 'background .18s ease' }}>
      <span style={{ position: 'absolute', top: 3, left: an ? 19 : 3, width: 18, height: 18, borderRadius: '50%', background: an ? C.grund : C.inkDim, transition: 'left .18s cubic-bezier(.22,1,.36,1)' }} />
    </span>
  );
}

/** Der Schalter ohne Erklärung — bewusst ohne Hooks (tests/schalter-eine-quelle.test.ts ruft `Schalter(...)` als Funktion auf). */
function SchalterKern(p: SchalterProps) {
  const { an, onChange, aus, farbe = C.aktiv, titel, testId } = p;
  const gemeinsam = { type: 'button' as const, role: 'switch', 'aria-checked': an, 'aria-label': p.ariaLabel, title: titel, disabled: aus, onClick: () => onChange(!an), 'data-testid': testId };
  if (p.karte) {
    return (
      <button {...gemeinsam} className="fassbar ui-schalter ui-schalter-karte"
        style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 44, padding: '10px 14px', borderRadius: 14, textAlign: 'left', fontFamily: SCHRIFT.text, fontSize: TYP.body, color: aus ? C.inkLeise : C.ink, cursor: aus ? 'default' : 'pointer',
          border: `1px solid ${an ? TIEF.rand(farbe) : hauch(.12)}`, background: an ? TIEF.flaeche(farbe) : hauch(.04) }}>
        {p.symbol}
        <span style={{ flex: 1, minWidth: 0 }}><b>{p.children}</b>{p.beschreibung && <span style={{ display: 'block', fontSize: TYP.bedien, color: C.inkDim, marginTop: 2 }}>{p.beschreibung}</span>}</span>
        <Schiene an={an} farbe={farbe} aus={aus} />
      </button>
    );
  }
  if (p.children !== undefined) {
    return (
      <button {...gemeinsam} className="fassbar ui-schalter"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minHeight: 44, background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: aus ? 'default' : 'pointer', color: aus ? C.inkLeise : C.inkDim, fontSize: TYP.bedien, fontFamily: SCHRIFT.text }}>
        <Schiene an={an} farbe={farbe} aus={aus} />
        <span style={{ minWidth: 0 }}>{p.children}</span>
      </button>
    );
  }
  return (
    <button {...gemeinsam} className="treffer44 ui-schalter"
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 56, height: 44, minHeight: 44, border: 'none', padding: 0, flex: '0 0 auto', background: 'none', cursor: aus ? 'default' : 'pointer' }}>
      <Schiene an={an} farbe={farbe} aus={aus} />
    </button>
  );
}

function SchalterErklaert(p: SchalterProps & { erklaerung: ErklaerungsQuelle }) {
  // In einer Zeile meldet der Schalter seine Erklärung an die Zeile (deren Titel klappt sie auf); sonst zeigt er sein eigenes „i“.
  const inZeile = useAnZeileMelden(p.erklaerung);
  if (inZeile) return SchalterKern(p);
  const name = typeof p.children === 'string' ? p.children : p.ariaLabel;
  return <Erklaert erklaerung={p.erklaerung} name={name} breit={!!p.karte}>{SchalterKern(p)}</Erklaert>;
}

export function Schalter(p: SchalterProps) {
  return p.erklaerung === undefined ? SchalterKern(p) : <SchalterErklaert {...p} erklaerung={p.erklaerung} />;
}

/** Die Hauptaktion des Schritts: am Handy unten mitlaufend (globals.css › .ui-aktion), sonst ganz normal am Ende. */
export function Aktionsleiste({ children }: { children: ReactNode }) {
  const ueber = useTastaturHoehe();
  return <div className={ueber ? 'ui-aktion ui-aktion-tastatur' : 'ui-aktion'} style={ueber ? { bottom: ueber } : undefined}>{children}</div>;
}

/** Am iPhone schiebt die Bildschirmtastatur die Seite nicht hoch — `visualViewport` sagt, wie viel sie verdeckt. Solange ein
 *  Feld getippt wird, sitzt die Hauptaktion direkt über der Tastatur (statt am Ende der Seite). 0 = keine Tastatur/kein Handy. */
function useTastaturHoehe(): number {
  const [h, setH] = useState(0);
  // Handy-Breite live (Drehen, Split View, Fenster ziehen) — über den EINEN Hook (ui/medien.ts); ändert sie sich, wird neu gemessen.
  const handy = useHandy();
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const messen = () => {
      if (!handy) { setH(0); return; }
      const a = document.activeElement;
      const tippt = !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !!a.closest('.ui-seite');
      const verdeckt = Math.round(document.documentElement.clientHeight - (vv.offsetTop + vv.height));
      setH(tippt && verdeckt > 120 ? verdeckt : 0);
    };
    // Fokuswechsel kommt vor dem Ausfahren der Tastatur — kurz danach noch einmal messen. Der Timer wird gemerkt und beim Aufräumen gelöscht (kein Setzen nach dem Abbau).
    const spaeter = () => { messen(); if (timer) clearTimeout(timer); timer = setTimeout(messen, 350); };
    vv.addEventListener('resize', messen);
    vv.addEventListener('scroll', messen);
    document.addEventListener('focusin', spaeter);
    document.addEventListener('focusout', spaeter);
    messen();
    return () => {
      if (timer) clearTimeout(timer);
      vv.removeEventListener('resize', messen); vv.removeEventListener('scroll', messen);
      document.removeEventListener('focusin', spaeter); document.removeEventListener('focusout', spaeter);
    };
  }, [handy]);
  return h;
}

/**
 * Abhaken-Kreis mit echter Trefferfläche (03.10., Kern): sichtbar bleibt das 24-px-Feld, tippbar ist ein 44-px-Quadrat (Rechner 40) —
 * kein Hilfs-Pseudoelement mehr, das sich mit dem Nachbarn überlagert. Dieselbe Optik wie `Haken` (schlank.tsx), Bedeutung der Farbe = Priorität/Zustand.
 */
export function HakenZiel({ an, onChange, farbe, label, ariaLabel }: { an: boolean; onChange: () => void; farbe?: string; label?: string; /** Der ganze Satz für Vorleser, wenn der Haken nicht „erledigt“ bedeutet (25.10.: „Option … ins Angebot“). */ ariaLabel?: string }) {
  const f = farbe ?? C.inkLeise;
  return (
    <button type="button" onClick={e => { e.stopPropagation(); onChange(); }} aria-pressed={an} className="ui-haken-ziel fassbar"
      aria-label={ariaLabel ?? (label ? `„${label}“ ${an ? 'wieder öffnen' : 'als erledigt markieren'}` : an ? 'erledigt' : 'offen')}>
      <span aria-hidden style={{ width: 24, height: 24, borderRadius: ECKE.eingabe - 4, display: 'grid', placeItems: 'center', boxSizing: 'border-box', transition: 'background .2s ease', border: `2px solid ${an ? TIEF.rand(LEUCHT.gut) : f}`, background: an ? TIEF.flaeche(LEUCHT.gut) : 'transparent', color: LEUCHT.gut, fontSize: 13, fontWeight: 800 }}>{an ? '✓' : ''}</span>
    </button>
  );
}

/**
 * Kleiner Symbolknopf (✕, Stift, Mehr ⋯) mit Tippziel 40 px (Handy 44) — Zweitaktionen stehen mit Abstand (`ui-symbole`), gefährliche (löschen) nie
 * direkt neben der häufigen. `gefahr` färbt die Beschriftung rot, `ariaLabel` ist Pflicht (das Zeichen allein sagt nichts).
 */
export function SymbolKnopf({ children, onClick, ariaLabel, titel, gefahr, aus, eingebettet, gedrueckt, offen, steuert }: { children: ReactNode; onClick?: () => unknown; ariaLabel: string; titel?: string; gefahr?: boolean; aus?: boolean; /** In einer Pille/Chip: das Tippziel ragt über die Pille hinaus, statt sie aufzublähen. */ eingebettet?: boolean;
  /** Umschalter (z. B. „Info“): an/aus als `aria-pressed`, an = Akzentfarbe (09.10.). */ gedrueckt?: boolean;
  /** Klappt etwas auf (Seitenfeld, Menü): `aria-expanded`, mit `steuert` = Kennung des Bereichs (`aria-controls`). */ offen?: boolean; steuert?: string }) {
  return (
    <button type="button" onClick={() => { void onClick?.(); }} disabled={aus} aria-label={ariaLabel} title={titel ?? ariaLabel} className={`ui-symbol fassbar${eingebettet ? ' ui-symbol-ein' : ''}`}
      aria-pressed={gedrueckt} aria-expanded={offen} aria-controls={steuert}
      style={{ color: gefahr ? LEUCHT.kritisch : gedrueckt ? C.aktiv : C.inkDim }}>{children}</button>
  );
}
