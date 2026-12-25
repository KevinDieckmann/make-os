'use client';

// ─── MAKE OS — Fläche: eine Seite, die man sich selbst gestaltet (26.09.) ───
// Kevin: „Alle Widgets immer zu bearbeiten, andere hinzufügen; seine eigene
// Seite vorne soll man sich selber gestalten — auch wenn wir am Anfang unsere
// jetzt lassen.“ Entschieden: alle Karten-Seiten, Stift oben + langer Druck,
// Breite ⅓/½/⅔/voll, ✕ ausblenden, ⚙ Einstellungen, „+ Widget“ aus dem Katalog.
//
//   <Flaeche seite="heute" widgets={[{ id: 'aufgaben', art: 'aufgaben', breite: 4 }, …]} />
//   <Flaeche seite="gesundheit-heute">
//     <Kachel id="morgen" titel="Morgen-Check" breite={4}><Karte>…</Karte></Kachel>
//   </Flaeche>
// Feste Karten der Seite (Kachel) und Katalog-Widgets liegen in EINEM Raster:
// 6 Spalten, 8-px-Zeilen, jede Kachel misst ihre Höhe (ResizeObserver) und
// spannt so viele Zeilen — dichtes Packen wie zwei Spalten, aber frei. Unter
// 1180 px eine Spalte. Layout je Person (/api/state/flaeche); der Standard
// der Seite wird nie gespeichert, so entwickelt er sich weiter.

import { Children, createContext, isValidElement, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactElement, type ReactNode } from 'react';
import { anwenden, wende, ausgeblendet, istStandard, mitAbwesendenKarten, BREITEN, type Layout, type Op, type Platz, type StandardPlatz, type Breite, type Wert } from '@/lib/flaeche/modell';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { Karte, Leer, Knopf, useBreit, feld, useRueckfrage, FehlerGrenze } from '../ui';
import { WIDGETS, KATALOG, type EinstellungDef } from './widgets';
import { widgetPasst } from '@/lib/flaeche/sicht';

export interface KachelProps { id: string; titel: string; breite?: Breite; children: ReactNode }
/** Feste Karte einer Seite — nur als Kind von <Flaeche> gültig. */
export function Kachel(_: KachelProps): ReactElement | null { return null; }

interface Ctx { bearbeiten: boolean; dragId: string | null; schmal: boolean; tu: (op: Op) => void; starteZug: (id: string, e: RPointerEvent) => void; langerDruck: (e: RPointerEvent) => void }
const FlaecheCtx = createContext<Ctx | null>(null);

const nackt: CSSProperties = { background: 'none', border: 'none', padding: '4px 6px', cursor: 'pointer', color: C.inkDim, fontSize: TYP.bedien, fontFamily: 'inherit', borderRadius: 8 };
const GAP = 14, ZEILE = 8;
const LEER: Layout = { plaetze: [], versteckt: [], stand: '' };
/** Gespeicherte Layouts je Seite im Browser-Tab (nur Anordnung, keine Inhalte) — Rückkehr auf eine Seite ohne Sprung. */
const LAYOUTS = new Map<string, Layout | null>();

export function Flaeche({ seite, widgets = [], standard: standardProp, children, katalog = true }: { seite: string; widgets?: StandardPlatz[]; standard?: StandardPlatz[]; children?: ReactNode; katalog?: boolean }) {
  const schmal = !useBreit();
  const { bestaetigen, dialog } = useRueckfrage();
  // Feste Karten aus den Kindern einsammeln (Reihenfolge = Standard)
  const kinder = useMemo(() => {
    const m = new Map<string, KachelProps>();
    Children.forEach(children, k => { if (isValidElement<KachelProps>(k) && k.type === Kachel && k.props.id) m.set(k.props.id, k.props); });
    return m;
  }, [children]);
  const standard = useMemo<StandardPlatz[]>(() => standardProp ?? [...[...kinder.values()].map(k => ({ id: k.id, art: 'seite', breite: k.breite ?? 3, titel: k.titel })), ...widgets], [standardProp, kinder, widgets]);
  const standardKey = standard.map(s => `${s.id}:${s.breite}`).join('|');

  // Zwischenspeicher je Seite (30.10.): wer zwischen Reitern wechselt, sieht sein Layout sofort — vorher stand bei jedem Öffnen erst der Standard da
  // und sprang nach der Abfrage um. Die Abfrage läuft trotzdem (frisch vom Server); gespeichert wird weiter nur dort.
  const [gespeichert, setGespeichert] = useState<Layout | null | undefined>(() => LAYOUTS.get(seite));
  const [bearbeiten, setBearbeiten] = useState(false);
  const [katalogOffen, setKatalogOffen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [meld, setMeld] = useState('');
  // Refs für `tu` (30.10.): Standard und Stand ohne neue Funktion je Darstellung — sonst bekam jede Kachel bei jeder Änderung der Seite einen neuen
  // Kontext und rechnete neu; und der Speicher-Aufruf steht nicht mehr im setState-Updater (StrictMode führt den doppelt aus).
  const gespeichertRef = useRef<Layout | null | undefined>(gespeichert);
  const standardRef = useRef(standard);
  standardRef.current = standard;
  // Speichern entprellt (400 ms); beim Verlassen der Seite bzw. des Reiters sofort (keepalive) — nichts bleibt im Zeitgeber liegen.
  const speicherTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ausstehend = useRef<{ seite: string; layout: Layout | null } | null>(null);
  const senden = useCallback((keepalive = false) => {
    clearTimeout(speicherTimer.current);
    const a = ausstehend.current; if (!a) return;
    ausstehend.current = null;
    fetch('/api/state/flaeche', { method: 'PUT', keepalive, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) })
      .then(r => r.json()).then(d => { if (!d?.ok) setMeld(d?.error ?? 'Nicht gespeichert.'); }).catch(() => setMeld('Nicht gespeichert — offline?'));
  }, []);
  useEffect(() => {
    let aktiv = true;
    const bekannt = LAYOUTS.has(seite) ? LAYOUTS.get(seite) : undefined;
    gespeichertRef.current = bekannt; setGespeichert(bekannt);
    fetch(`/api/state/flaeche?seite=${encodeURIComponent(seite)}`, { cache: 'no-store' }).then(r => r.json()).then(d => {
      if (!aktiv || ausstehend.current?.seite === seite) return; // eine eigene, noch nicht gesendete Änderung gewinnt
      const l: Layout | null = d?.layout ?? null;
      LAYOUTS.set(seite, l); gespeichertRef.current = l; setGespeichert(l);
    }).catch(() => { if (aktiv && gespeichertRef.current === undefined) setGespeichert(null); });
    // Seite wechselt (z. B. Heute › Privat → Business): eine noch offene Änderung der alten Seite sofort senden.
    return () => { aktiv = false; senden(true); };
  }, [seite, senden]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => anwenden(standard, gespeichert ?? null), [standardKey, gespeichert]);

  useEffect(() => {
    const weg = () => senden(true);
    window.addEventListener('pagehide', weg);
    return () => { window.removeEventListener('pagehide', weg); senden(true); };
  }, [senden]);
  const tu = useCallback((op: Op) => {
    const std = standardRef.current;
    const alt = gespeichertRef.current ?? null;
    const basis = anwenden(std, alt);
    const neu = wende(basis, op, std);
    if (neu === basis) return;
    // Karten, die die Seite gerade nicht zeigt (Bedingung nicht erfüllt), behalten Platz und „ausgeblendet“ — außer beim Zurücksetzen.
    const voll = op.op === 'zuruecksetzen' ? neu : mitAbwesendenKarten(neu, alt, std);
    const zuSpeichern = op.op === 'zuruecksetzen' || (voll === neu && istStandard(neu, std)) ? null : voll;
    const sicht = zuSpeichern ?? LEER;
    gespeichertRef.current = sicht;
    LAYOUTS.set(seite, sicht);
    setGespeichert(sicht);
    ausstehend.current = { seite, layout: zuSpeichern };
    clearTimeout(speicherTimer.current);
    speicherTimer.current = setTimeout(() => senden(), 400);
  }, [seite, senden]);

  // ── Ziehen am Griff (Maus und Finger): wohin der Zeiger zeigt, dorthin rutscht die Kachel ──
  // Nach jedem Sprung erst wieder ab 16 px Bewegung (30.10.): eine große Kachel, die umspringt, liegt danach oft unter dem Zeiger einer anderen —
  // ohne diese Ruhe pendelte die Reihenfolge hin und her, und das Ziehen fühlte sich zäh an.
  const zug = useRef<{ id: string; letzteVorId: string | null | undefined; x: number; y: number }>({ id: '', letzteVorId: undefined, x: 0, y: 0 });
  const starteZug = useCallback((id: string, e: RPointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    zug.current = { id, letzteVorId: undefined, x: -1e6, y: -1e6 };
    setDragId(id);
  }, []);
  const zugBewegt = (e: RPointerEvent) => {
    if (!dragId) return;
    if (Math.hypot(e.clientX - zug.current.x, e.clientY - zug.current.y) < 16) return;
    const ziel = document.elementsFromPoint(e.clientX, e.clientY).map(el => (el as HTMLElement).closest?.('[data-kachel-id]') as HTMLElement | null).find(el => el && el.dataset.kachelId !== dragId);
    if (!ziel) return;
    const zielId = ziel.dataset.kachelId!;
    const r = ziel.getBoundingClientRect();
    const unten = schmal ? e.clientY > r.top + r.height / 2 : (e.clientY > r.top + r.height / 2 && e.clientX > r.left + r.width * 0.25) || e.clientX > r.left + r.width * 0.75;
    const ids = layout.plaetze.map(p => p.id);
    const idx = ids.indexOf(zielId);
    const vorId = unten ? (ids[idx + 1] === dragId ? ids[idx + 2] ?? null : ids[idx + 1] ?? null) : zielId;
    if (vorId === zug.current.letzteVorId) return;
    zug.current.letzteVorId = vorId;
    zug.current.x = e.clientX; zug.current.y = e.clientY;
    tu({ op: 'verschieben', id: dragId, vorId: vorId === dragId ? null : vorId });
  };
  const zugEnde = () => { if (dragId) setDragId(null); };

  // ── Langer Druck (600 ms, ohne Bewegung) auf eine Kachel öffnet den Bearbeiten-Modus ──
  const druck = useRef<{ t: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const langerDruck = useCallback((e: RPointerEvent) => {
    if (bearbeiten) return;
    const ziel = e.target as HTMLElement;
    // Zeichenflächen (Lichtfäden, Seil, Kugeln) bedient man mit Halten und Ziehen — dort öffnet langer Druck nicht das Anpassen (30.10.).
    if (ziel.closest('input, textarea, select, button, a, label, canvas, [contenteditable], [role="button"], [data-kein-anpassen]')) return;
    const x = e.clientX, y = e.clientY;
    const ende = () => { if (druck.current) { clearTimeout(druck.current.t); druck.current = null; } window.removeEventListener('pointerup', ende); window.removeEventListener('pointercancel', ende); window.removeEventListener('pointermove', bewegt); };
    const bewegt = (ev: PointerEvent) => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 8) ende(); };
    druck.current = { t: setTimeout(() => { ende(); setBearbeiten(true); try { navigator.vibrate?.(12); } catch { /* egal */ } }, 600), x, y };
    window.addEventListener('pointerup', ende); window.addEventListener('pointercancel', ende); window.addEventListener('pointermove', bewegt);
  }, [bearbeiten]);

  const ctx = useMemo<Ctx>(() => ({ bearbeiten, dragId, schmal, tu, starteZug, langerDruck }), [bearbeiten, dragId, schmal, tu, starteZug, langerDruck]);
  const versteckte = ausgeblendet(layout, standard);
  // Sicht Privat · Business (10.10.): „+ Widget“ bietet nur an, was auf diese Fläche gehört (lib/flaeche/sicht.ts — dieselbe Regel prüft der Server).
  const katalogHier = useMemo(() => KATALOG.filter(k => widgetPasst(seite, k.art, k.voreinstellung)), [seite]);
  const zuruecksetzbar = !istStandard(layout, standard);

  return (
    <FlaecheCtx.Provider value={ctx}>
      <div className="flaeche-kopf" style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8, flexWrap: 'wrap', minHeight: 28, margin: '-6px 0 2px' }}>
        {meld && <span style={{ fontSize: TYP.bedien, color: LEUCHT.achtung, marginRight: 'auto' }}>{meld}</span>}
        {bearbeiten ? (
          <>
            <span style={{ fontSize: TYP.bedien, color: C.inkLeise, marginRight: 'auto', ...(schmal ? { order: 9, flex: '1 1 100%' } : {}) }}>{schmal ? 'Am ⋮⋮ ziehen · ✕ ausblenden · ⚙ einstellen' : 'Am ⋮⋮ ziehen · Breite ⅓ ½ ⅔ ▭ · ✕ ausblenden · ⚙ einstellen'}</span>
            {katalog && <Knopf leise onClick={() => setKatalogOffen(o => !o)}>{katalogOffen ? 'Katalog schließen' : '+ Widget'}</Knopf>}
            {zuruecksetzbar && <Knopf leise onClick={async () => { if (await bestaetigen({ titel: 'Diese Seite auf den Standard zurücksetzen?', text: 'Anordnung, Breiten und Widgets dieser Seite gehen auf den Standard zurück.', ja: 'Zurücksetzen' })) { tu({ op: 'zuruecksetzen' }); setKatalogOffen(false); } }}>Zurücksetzen</Knopf>}
            <Knopf farbe={LEUCHT.gut} onClick={() => { setBearbeiten(false); setKatalogOffen(false); }}>Fertig</Knopf>
          </>
        ) : (
          <button type="button" onClick={() => setBearbeiten(true)} title="Seite anpassen — oder eine Karte länger gedrückt halten" className="fassbar" style={{ ...nackt, color: C.inkLeise, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span aria-hidden style={{ fontSize: 13 }}>✎</span> Anpassen
          </button>
        )}
        {dialog}
      </div>

      {bearbeiten && katalogOffen && (
        <Karte i={0} akzent={LEUCHT.gut} style={{ marginBottom: GAP }}>
          <div style={{ display: 'grid', gap: 14 }}>
            {versteckte.length > 0 && (
              <div>
                <div style={{ fontSize: TYP.mikro, letterSpacing: '.1em', textTransform: 'uppercase', color: C.inkLeise, fontWeight: 600, marginBottom: 8 }}>Ausgeblendet auf dieser Seite</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {versteckte.map(v => <button key={v.id} type="button" onClick={() => tu({ op: 'einblenden', id: v.id })} style={{ ...nackt, padding: '7px 12px', background: 'rgba(255,255,255,.05)', color: C.ink, fontSize: TYP.bedien }}>+ {v.titel ?? WIDGETS[v.art ?? '']?.label ?? v.id}</button>)}
                </div>
              </div>
            )}
            {katalog && [...new Set(katalogHier.map(k => k.bereich))].map(bereich => (
              <div key={bereich}>
                <div style={{ fontSize: TYP.mikro, letterSpacing: '.1em', textTransform: 'uppercase', color: C.inkLeise, fontWeight: 600, marginBottom: 8 }}>{bereich}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
                  {katalogHier.filter(k => k.bereich === bereich).map((k, n) => (
                    <button key={`${k.art}-${n}`} type="button" onClick={() => { tu({ op: 'hinzufuegen', art: k.art, breite: k.breite, einstellungen: k.voreinstellung, titel: k.label !== WIDGETS[k.art]?.label ? k.label : undefined }); setMeld(''); }}
                      className="fassbar" style={{ ...nackt, textAlign: 'left', padding: '10px 12px', background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.07)', borderRadius: 12, display: 'grid', gap: 3 }}>
                      <span style={{ color: C.ink, fontSize: TYP.bedien, fontWeight: 600 }}>+ {k.label}</span>
                      <span style={{ color: C.inkLeise, fontSize: TYP.bedien, lineHeight: 1.4 }}>{k.beschreibung}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <p style={{ fontSize: TYP.bedien, color: C.inkLeise, margin: 0 }}>Widgets zeigen nur, was es für dich gibt — ohne Haushalt keine Familie, ohne Werte keine Zahlen.</p>
          </div>
        </Karte>
      )}

      <div className={`flaeche${schmal ? ' flaeche-schmal' : ''}`} onPointerMove={dragId ? zugBewegt : undefined} onPointerUp={dragId ? zugEnde : undefined} onPointerCancel={dragId ? zugEnde : undefined}>
        {layout.plaetze.map((p, i) => {
          const kind = kinder.get(p.id);
          const def = WIDGETS[p.art];
          if (!kind && !def) return null;
          const titel = p.titel ?? kind?.titel ?? def?.label ?? p.id;
          return (
            <Platzhalter key={p.id} platz={p} titel={titel} einstellungen={def?.einstellungen} festeKarte={!!kind} widgetArt={kind ? undefined : p.art} i={Math.min(i, 6)} seite={seite}>
              {kind ? kind.children : null}
            </Platzhalter>
          );
        })}
        {!layout.plaetze.length && <Karte i={0}><Leer>Diese Seite ist leer. {bearbeiten ? 'Über „+ Widget“ kommt etwas drauf.' : 'Über ✎ Anpassen kommt etwas drauf.'}</Leer></Karte>}
      </div>
    </FlaecheCtx.Provider>
  );
}

interface PlatzProps { platz: Platz; titel: string; einstellungen?: EinstellungDef[]; festeKarte: boolean; widgetArt?: string; i: number; seite: string; children: ReactNode }
/**
 * Gleich, wenn sich für diese Kachel nichts geändert hat (30.10.): beim Ziehen, bei der Breite einer ANDEREN Kachel oder beim Umschalten des
 * Katalogs zeichnet React nur die betroffenen Kacheln neu — vorher lief jedes Widget der Seite bei jedem Schritt erneut. Feste Karten bringen
 * ihren Inhalt als Kinder mit (neu, sobald die Seite neu zeichnet); Widgets zeichnen sich selbst aus Art und Einstellungen. Die Reihenfolge (`i`)
 * zählt bei Widgets nur für die Einblend-Verzögerung beim ersten Zeichnen und löst darum keinen Neuaufbau aus.
 */
function platzGleich(a: PlatzProps, b: PlatzProps): boolean {
  return a.platz.id === b.platz.id && a.platz.art === b.platz.art && a.platz.breite === b.platz.breite && a.platz.titel === b.platz.titel
    && JSON.stringify(a.platz.einstellungen) === JSON.stringify(b.platz.einstellungen)
    && a.titel === b.titel && a.festeKarte === b.festeKarte && a.widgetArt === b.widgetArt && a.seite === b.seite && a.einstellungen === b.einstellungen && a.children === b.children;
}

/** Ein Platz im Raster: misst seine Höhe, spannt Zeilen, trägt im Bearbeiten-Modus Griff, Breite, ⚙ und ✕. */
const Platzhalter = memo(function Platzhalter({ platz, titel, einstellungen, festeKarte, widgetArt, i, seite, children }: PlatzProps) {
  const def = widgetArt ? WIDGETS[widgetArt] : undefined;
  const ctx = useContext(FlaecheCtx)!;
  const { bearbeiten, dragId, schmal, tu } = ctx;
  const aussen = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(1);
  const [leer, setLeer] = useState(false);
  const [offen, setOffen] = useState(false);
  useEffect(() => {
    const a = aussen.current, el = inner.current; if (!a || !el) return;
    // Zeilen nach der ganzen Kachel (Leiste + Inhalt + Platzhalter), „leer“ nur nach dem Inhalt.
    const mess = () => { setLeer(el.getBoundingClientRect().height < 2); setRows(Math.max(1, Math.ceil((a.getBoundingClientRect().height + GAP) / ZEILE))); };
    mess();
    const ro = new ResizeObserver(mess); ro.observe(a); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (!bearbeiten) setOffen(false); }, [bearbeiten]);
  const unsichtbar = leer && !bearbeiten;
  const style: CSSProperties = unsichtbar
    ? { position: 'absolute', visibility: 'hidden', pointerEvents: 'none', width: 320, left: 0, top: 0 }
    : schmal ? {} : { gridColumn: `span ${platz.breite}`, gridRowEnd: `span ${rows}` };
  return (
    <div ref={aussen} id={`kachel-${platz.id}`} data-kachel-id={platz.id} className={`kachel${bearbeiten ? ' kachel-bearbeiten' : ''}${dragId === platz.id ? ' kachel-zieht' : ''}`} style={style} onPointerDown={ctx.langerDruck}>
      {bearbeiten && (
        <div className="kachel-leiste">
          <button type="button" className="kachel-griff" onPointerDown={e => ctx.starteZug(platz.id, e)} title="Ziehen" aria-label={`${titel} verschieben`} style={{ ...nackt, fontSize: 15, letterSpacing: '-.1em', color: C.inkDim }}>⋮⋮</button>
          <span style={{ fontSize: TYP.bedien, color: C.inkDim, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{titel}</span>
          {!schmal && BREITEN.map(b => (
            <button key={b.b} type="button" onClick={() => tu({ op: 'breite', id: platz.id, breite: b.b })} title={b.titel} style={{ ...nackt, padding: '3px 6px', color: platz.breite === b.b ? LEUCHT.gut : C.inkLeise, background: platz.breite === b.b ? `${LEUCHT.gut}1A` : 'transparent' }}>{b.label}</button>
          ))}
          {(einstellungen?.length || !festeKarte) && <button type="button" onClick={() => setOffen(o => !o)} title="Einstellungen" style={{ ...nackt, color: offen ? LEUCHT.gut : C.inkLeise }}>⚙</button>}
          <button type="button" onClick={() => tu({ op: 'ausblenden', id: platz.id })} title={festeKarte ? 'Ausblenden (kommt über „+ Widget“ zurück)' : 'Entfernen'} style={{ ...nackt, color: C.inkLeise }}>✕</button>
        </div>
      )}
      <div ref={inner} className="kachel-inhalt">
        {bearbeiten && offen && <Einstellungen platz={platz} defs={einstellungen ?? []} festeKarte={festeKarte} tu={tu} zu={() => setOffen(false)} />}
        {/* Jede Kachel fängt ihren eigenen Fehler (25.12.) — eine kaputte Karte nimmt nie die ganze Seite mit. */}
        <FehlerGrenze name={titel}>{def ? <def.Komponente e={platz.einstellungen} titel={platz.titel} i={i} seite={seite} /> : children}</FehlerGrenze>
      </div>
      {leer && bearbeiten && <Karte i={0}><Leer>{titel}: gerade nichts anzuzeigen — bleibt hier stehen, bis es etwas gibt.</Leer></Karte>}
    </div>
  );
}, platzGleich);

function Einstellungen({ platz, defs, festeKarte, tu, zu }: { platz: Platz; defs: EinstellungDef[]; festeKarte: boolean; tu: (op: Op) => void; zu: () => void }) {
  const [titel, setTitel] = useState(platz.titel ?? '');
  const wert = (d: EinstellungDef): Wert => platz.einstellungen[d.k] ?? d.standard;
  const setz = (k: string, v: Wert) => tu({ op: 'einstellen', id: platz.id, einstellungen: { [k]: v } });
  const feldStil: CSSProperties = { ...feld, minHeight: 40, padding: '6px 10px', fontSize: TYP.bedien, colorScheme: 'dark' };
  return (
    <div style={{ padding: '10px 12px', marginBottom: 8, borderRadius: 12, background: 'rgba(255,255,255,.04)', border: `1px solid ${LEUCHT.gut}33`, display: 'grid', gap: 8, pointerEvents: 'auto' }}>
      {!festeKarte && (
        <label style={{ display: 'grid', gap: 4, fontSize: TYP.bedien, color: C.inkLeise }}>Titel (leer = Standard)
          <input value={titel} onChange={e => setTitel(e.target.value)} onBlur={() => tu({ op: 'einstellen', id: platz.id, titel: titel.trim() || null })} placeholder="eigener Titel" style={feldStil} />
        </label>
      )}
      {defs.map(d => (
        <label key={d.k} style={{ display: 'grid', gap: 4, fontSize: TYP.bedien, color: C.inkLeise }}>{d.label}
          {d.art === 'wahl' && <select value={String(wert(d))} onChange={e => { const o = d.optionen?.find(x => String(x.w) === e.target.value); if (o) setz(d.k, o.w); }} style={feldStil}>{(d.optionen ?? []).map(o => <option key={String(o.w)} value={String(o.w)}>{o.label}</option>)}</select>}
          {d.art === 'schalter' && <button type="button" onClick={() => setz(d.k, !(wert(d) === true))} style={{ ...feldStil, textAlign: 'left', cursor: 'pointer', color: wert(d) === true ? LEUCHT.gut : C.inkDim }}>{wert(d) === true ? '● an' : '○ aus'}</button>}
          {d.art === 'text' && <input value={String(wert(d))} onChange={e => setz(d.k, e.target.value)} style={feldStil} />}
        </label>
      ))}
      <div><button type="button" onClick={zu} style={{ ...nackt, padding: '5px 10px', background: 'rgba(255,255,255,.06)', color: C.ink }}>Fertig</button></div>
    </div>
  );
}
