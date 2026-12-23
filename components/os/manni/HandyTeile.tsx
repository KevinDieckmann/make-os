'use client';

// ─── Vision Control am Handy › die Bausteine des EINEN Bildschirms (19.12.; Regeln rein in ./handy.ts) ────────────────────────────────────
// Nur im Vollbild-Gespräch am Handy (`/os/manni?chat=1`, ≤ 720 px) gebaut — am Rechner und am Tablet gibt es keinen dieser Bausteine:
//   · `HandyKopf`        EINE Kopfzeile: zurück · Licht klein (zeigt, ob er zuhört, denkt, spricht) · Name + Zustand · „N warten“ · Menü.
//   · `HandyMenue`       Blatt von unten: Privat · Business (bewusster Wechsel) + Brain, Gespräche, neues Gespräch, Vorlesen, Weckwort, Stadt-Blick.
//   · `HandyVorschlaege` höchstens vier Vorschläge über dem Feld (lib/manni/einstiege.ts › HANDY_EINSTIEGE).
//   · `HandyMikro`       der große Mikrofon-Knopf: antippen = Start/Stopp, halten = sprechen bis zum Loslassen; erklärt Berechtigung und Fehler.
//   · `HandySchritt`     der aktuelle Schritt eines Ablaufs (Power Hour …) als kompakte Karte über dem Feld, mit den Ergebnis-Knöpfen; Rest eingeklappt.
//   · `useHandyTastatur` hält das Gespräch im sichtbaren Teil, wenn die Bildschirm-Tastatur aufgeht.
// Geschrieben wird hier nichts Eigenes: Ergebnis-Knöpfe sind `SchrittZuege` (Route mit Stand), Ziele öffnet der Server (`?id=&schritt=`).

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Mic, MicOff } from 'lucide-react';
import { Hinweis, Knopf, useMedien } from '../ui';
import { AKZENT_MODUS, BEDEUTUNG_FARBE, ECKE, FARBE, VISION } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { wannText } from '@/lib/make-one/manni-verlauf';
import type { FadenKurz } from '@/lib/agenten/typen';
import type { HandyEinstieg } from '@/lib/manni/einstiege';
import type { MissionModus } from '@/lib/manni/modus';
import { fortschritt, schrittBilder, schrittImFokus, type SchrittBild } from '@/lib/manni/huelle';
import { VisionModusKurz, VisionModusSchalter } from './VisionModusSchalter';
import { SchrittZuege } from './SchrittZuege';
import { useAblauf, ablaufAdresse } from './useAblauf';
import { buehneOeffnen, freigabeZeigen } from './buehne-oeffnen';
import { HANDY_MEDIEN, MIKRO_AUS_TEXT, MIKRO_ERSTES_MAL, geraetAus, mikroBeimDruecken, mikroBeimLoslassen, mikroHilfe, mikroWort, tastaturLage, type MikroLage } from './handy';

/** Läuft gerade das Vollbild-Gespräch am Handy? (Adresse `/os/manni?chat=1` UND Handybreite — dieselbe Bedingung wie das CSS.) */
export function useHandyGespraech(): boolean {
  const pfad = usePathname();
  const such = useSearchParams();
  const schmal = useMedien(HANDY_MEDIEN);
  return schmal && such?.get('chat') === '1' && (pfad ?? '').replace(/\/+$/, '') === '/os/manni';
}

/**
 * Bildschirm-Tastatur: iOS und Android legen sie ÜBER die Seite, ohne das Fenster zu verkleinern — das Feld unten läge dann darunter. Solange
 * sie offen ist, bekommt das Gespräch genau den sichtbaren Teil (Merkmal `data-manni-tastatur` + zwei Variablen am <html>; die Regel steht in
 * app/globals.css › „Vision Control · Handy“). `beiWechsel` meldet auf/zu (das Gespräch rollt dann ans Ende).
 */
export function useHandyTastatur(aktiv: boolean, beiWechsel?: (offen: boolean) => void): void {
  const melden = useRef(beiWechsel); melden.current = beiWechsel;
  useEffect(() => {
    if (!aktiv || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;
    const h = document.documentElement;
    let war = false;
    const weg = () => { delete h.dataset.manniTastatur; h.style.removeProperty('--manni-sicht-hoehe'); h.style.removeProperty('--manni-sicht-oben'); };
    const neu = () => {
      const l = tastaturLage({ fensterHoehe: Math.max(window.innerHeight, h.clientHeight), sichtHoehe: vv.height, sichtOben: vv.offsetTop });
      if (l.offen) {
        h.dataset.manniTastatur = 'an';
        h.style.setProperty('--manni-sicht-hoehe', `${l.hoehe}px`);
        h.style.setProperty('--manni-sicht-oben', `${l.oben}px`);
      } else weg();
      if (l.offen !== war) { war = l.offen; melden.current?.(l.offen); }
    };
    neu();
    vv.addEventListener('resize', neu);
    vv.addEventListener('scroll', neu);
    return () => { vv.removeEventListener('resize', neu); vv.removeEventListener('scroll', neu); weg(); };
  }, [aktiv]);
}

const rund = { minWidth: 44, minHeight: 44, borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.ink, cursor: 'pointer', font: 'inherit', fontSize: 18, padding: 0, flex: 'none' } as const;

// ── Kopfzeile ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function HandyKopf({ name, zeile, achtung, licht, wartet, menueOffen, onFreigaben, onMenue }: {
  name: string; zeile: string; achtung?: boolean; licht: ReactNode; wartet: number; menueOffen: boolean;
  onFreigaben: () => void; onMenue: () => void;
}) {
  // 22.12. (Kevin: „oben nur Schalter Business/Privat kompakt + Manni klein“): Licht · Name/Zustand · Schalter · Zahl der Freigaben · Menü — EINE
  // Zeile. „Zur Übersicht“ steht im Menü. Ein Fehler (offline) bekommt eine eigene Zeile darunter, damit er ganz lesbar bleibt.
  return (
    <header className="manni-handy-kopf" style={{ flex: 'none', borderBottom: `1px solid ${FARBE.linieWeich}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px 6px 12px' }}>
        <span aria-hidden style={{ flex: 'none', display: 'inline-flex' }}>{licht}</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 650, color: FARBE.ink, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
          {!achtung && <div role="status" style={{ fontSize: 13, lineHeight: 1.25, color: FARBE.inkDim, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{zeile}</div>}
        </div>
        <VisionModusKurz />
        {wartet > 0 && (
          <button type="button" onClick={onFreigaben} aria-haspopup="dialog" aria-label={`${wartet} ${wartet === 1 ? 'Freigabe wartet' : 'Freigaben warten'} — öffnen`} title="Wartet auf dein Ja"
            style={{ ...rund, fontSize: 14, fontWeight: 650, padding: '0 10px', borderRadius: 999, color: BEDEUTUNG_FARBE.achtung, borderColor: BEDEUTUNG_FARBE.achtung, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            {wartet}
          </button>
        )}
        <button type="button" onClick={onMenue} aria-haspopup="dialog" aria-expanded={menueOffen} aria-label="Menü des Gesprächs" style={rund}>⋯</button>
      </div>
      {achtung && <div role="status" style={{ padding: '0 12px 8px', fontSize: 13, lineHeight: 1.35, color: BEDEUTUNG_FARBE.achtung }}>{zeile}</div>}
    </header>
  );
}

// ── Menü (Blatt von unten) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const zeileKnopf = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%', minHeight: 52, padding: '0 14px', borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linieWeich}`, background: FARBE.flaeche, color: FARBE.ink, cursor: 'pointer', font: 'inherit', fontSize: 16, textAlign: 'left' } as const;
const abschnitt = { fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: FARBE.inkLeise, fontWeight: 600, margin: '6px 2px 0' } as const;

export function HandyMenue({ name, faeden, aktuell, heute, gesperrt, vorlesen, kannVorlesen, wach, kannHoeren, mitStadt, onGespraech, onNeu, onVorlesen, onWeckwort, onStadt, onUebersicht, onZu }: {
  name: string; faeden: FadenKurz[] | null; aktuell: string; heute: string; gesperrt: boolean;
  vorlesen: boolean; kannVorlesen: boolean; wach: boolean; kannHoeren: boolean; mitStadt: boolean;
  onGespraech: (f: FadenKurz) => void; onNeu: () => void; onVorlesen: () => void; onWeckwort: () => void; onStadt: () => void; onUebersicht: () => void; onZu: () => void;
}) {
  useEffect(() => {
    const zu = (e: KeyboardEvent) => { if (e.key === 'Escape') onZu(); };
    window.addEventListener('keydown', zu);
    return () => window.removeEventListener('keydown', zu);
  }, [onZu]);
  return (
    <>
      <div className="mission-blatt-hinter" onClick={onZu} aria-hidden />
      <div className="manni-handy-blatt" role="dialog" aria-modal="true" aria-label="Menü des Gesprächs">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ flex: 1, fontSize: 17, fontWeight: 650, color: FARBE.ink }}>Menü</span>
          <button type="button" onClick={onZu} aria-label="Menü schließen" style={rund}>✕</button>
        </div>
        {/* Bewusster Wechsel Privat · Business (Manni wechselt nie von selbst) — und hier, nur hier, das Brain. */}
        <p style={abschnitt}>Bereich</p>
        <VisionModusSchalter />
        <p style={abschnitt}>Gespräch</p>
        <button type="button" onClick={onNeu} disabled={gesperrt} style={{ ...zeileKnopf, opacity: gesperrt ? 0.6 : 1 }}>Neues Gespräch <span aria-hidden style={{ color: FARBE.inkLeise }}>＋</span></button>
        {/* Block statt Grid (24.12.): im Grid mit Höchsthöhe schrumpften die Zeilen auf 52 px und schnitten den Titel ab. */}
        <nav aria-label="Gespräche" style={{ display: 'block', maxHeight: '32dvh', overflowY: 'auto', border: `1px solid ${FARBE.linieWeich}`, borderRadius: ECKE.flach }}>
          {faeden === null ? <div style={{ padding: 12 }}><div className="manni-skelett" style={{ height: 36 }} /></div>
            : faeden.length === 0 ? <p style={{ fontSize: 14, color: FARBE.inkDim, margin: 0, padding: 12 }}>Noch keine Gespräche in diesem Bereich.</p>
              : faeden.map(f => (
                <button key={f.id} type="button" onClick={() => onGespraech(f)} disabled={gesperrt} aria-current={f.id === aktuell || undefined}
                  style={{ display: 'grid', width: '100%', textAlign: 'left', gap: 2, padding: '8px 12px', minHeight: 52, border: 'none', borderBottom: `1px solid ${FARBE.linieWeich}`, background: f.id === aktuell ? FARBE.flaecheHoch : 'transparent', color: FARBE.ink, cursor: 'pointer', font: 'inherit' }}>
                  <span style={{ fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.titel || 'Gespräch'}</span>
                  <span style={{ fontSize: 13, color: FARBE.inkLeise }}>{wannText(f.aktualisiert, heute)}</span>
                </button>
              ))}
        </nav>
        {(kannVorlesen || kannHoeren) && <p style={abschnitt}>Stimme</p>}
        {kannVorlesen && <button type="button" onClick={onVorlesen} aria-pressed={vorlesen} style={zeileKnopf}>Antworten vorlesen <span style={{ color: vorlesen ? AKZENT_MODUS : FARBE.inkLeise, fontSize: 14 }}>{vorlesen ? 'an' : 'aus'}</span></button>}
        {kannHoeren && (
          <>
            <button type="button" onClick={onWeckwort} aria-pressed={wach} style={zeileKnopf}>Auf „{name}“ hören <span style={{ color: wach ? AKZENT_MODUS : FARBE.inkLeise, fontSize: 14 }}>{wach ? 'an' : 'aus'}</span></button>
            <p style={{ fontSize: 13, lineHeight: 1.4, color: FARBE.inkLeise, margin: '0 2px' }}>An: das Mikrofon bleibt offen, solange diese Seite offen ist, und er reagiert nur auf Sätze, die mit „{name}“ beginnen — alles andere wird verworfen, nichts gespeichert. Das kostet Akku.</p>
          </>
        )}
        {/* Zurück zur Übersicht (Gruß, die eine Zahl, Briefing) — seit 22.12. hier statt als „‹“ in der Kopfzeile. */}
        <p style={abschnitt}>Vision Control</p>
        <button type="button" onClick={onUebersicht} aria-label="Zur Übersicht" style={zeileKnopf}>Übersicht <span aria-hidden style={{ color: FARBE.inkLeise }}>‹</span></button>
        {mitStadt && <><p style={abschnitt}>Ansichten</p><button type="button" onClick={onStadt} style={zeileKnopf}>Stadt-Blick <span aria-hidden style={{ color: FARBE.inkLeise }}>↗</span></button></>}
      </div>
    </>
  );
}

// ── Vorschläge über dem Feld ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export function HandyVorschlaege({ liste, wartet, onWahl }: { liste: readonly HandyEinstieg[]; wartet: number; onWahl: (e: HandyEinstieg) => void }) {
  if (!liste.length) return null;
  return (
    <div className="manni-handy-vorschlaege" role="group" aria-label="Vorschläge" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -12px', padding: '0 12px 2px' }}>
      {liste.map(e => (
        <button key={e.id} type="button" onClick={() => onWahl(e)}
          style={{ flex: 'none', minHeight: 44, padding: '0 14px', borderRadius: 22, border: `1px solid ${FARBE.linie}`, background: FARBE.flaeche, color: FARBE.ink, cursor: 'pointer', font: 'inherit', fontSize: 15, whiteSpace: 'nowrap' }}>
          {e.etikett}{e.art === 'freigaben' && wartet > 0 ? ` · ${wartet}` : ''}
        </button>
      ))}
    </div>
  );
}

// ── Mikrofon ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Der Mikrofon-Knopf am Handy. `gross`: die Hauptaktion (Feld leer) — breit, mit Wort; sonst ein 52-px-Symbol neben „Senden“.
 * Antippen startet; noch einmal antippen (oder Stille) beendet und schickt ab. Halten und loslassen geht auch. Per Tastatur/Vorleser: ein
 * Druck schaltet um. Kann der Server nicht zuhören, erklärt ein Tipp, was trotzdem geht (kein toter Knopf).
 */
export function HandyMikro({ lage, gross, laut, gesperrt, onStart, onStopp, onFertig, onAus }: {
  lage: MikroLage; gross: boolean; laut: boolean; gesperrt?: boolean;
  onStart: () => void; onStopp: () => void; onFertig: () => void; /** Tipp auf den Knopf, wenn Zuhören nicht möglich ist: Erklärung zeigen. */ onAus: () => void;
}) {
  const druck = useRef<{ t: number; gestartet: boolean } | null>(null);
  const aktiv = lage === 'hoert' || lage === 'spricht';
  const wartetNur = lage === 'unbekannt' || lage === 'schreibt' || !!gesperrt;
  const runter = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (wartetNur || e.button > 0) return;
    if (lage === 'aus') return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ältere Browser: ohne */ }
    const tat = mikroBeimDruecken(lage);
    if (tat === 'starten') { druck.current = { t: Date.now(), gestartet: true }; onStart(); }
    else if (tat === 'beenden') druck.current = { t: Date.now(), gestartet: false };
  };
  const hoch = () => {
    const d = druck.current; druck.current = null;
    if (!d) return;
    if (!d.gestartet) { onStopp(); return; }
    if (mikroBeimLoslassen(Date.now() - d.t) === 'fertig') onFertig();
  };
  // Ohne Zeiger (Tastatur, Vorleser — `detail` 0) und für „geht hier nicht“: der Klick.
  const klick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (lage === 'aus') { onAus(); return; }
    if (e.detail !== 0 || wartetNur) return;
    const tat = mikroBeimDruecken(lage);
    if (tat === 'starten') onStart(); else if (tat === 'beenden') onStopp();
  };
  const wort = mikroWort(lage);
  const farbig = gross && (lage === 'bereit' || aktiv);
  return (
    <button type="button" className="manni-handy-mikro" data-lage={lage} data-gross={gross ? 'an' : undefined}
      onPointerDown={runter} onPointerUp={hoch} onPointerCancel={hoch} onClick={klick} onContextMenu={e => e.preventDefault()}
      aria-label={wort} aria-pressed={lage === 'aus' ? undefined : aktiv} aria-disabled={wartetNur || undefined} title={wort}
      style={{
        flex: gross ? 1 : 'none', minWidth: 52, minHeight: 52, padding: gross ? '0 16px' : 0, borderRadius: gross ? ECKE.knopf : 26, cursor: wartetNur ? 'default' : 'pointer',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 10, font: 'inherit', fontSize: 16, fontWeight: 600,
        border: farbig ? 'none' : `1px solid ${aktiv ? AKZENT_MODUS : FARBE.linie}`, background: farbig ? AKZENT_MODUS : FARBE.flaeche,
        color: farbig ? FARBE.grund : aktiv ? AKZENT_MODUS : lage === 'aus' ? FARBE.inkLeise : FARBE.ink, opacity: wartetNur ? 0.7 : 1,
        touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
      }}>
      {lage === 'aus' ? <MicOff size={22} aria-hidden />
        : aktiv ? <span className="manni-pegel" data-laut={laut ? 'an' : 'aus'} aria-hidden><span /><span /><span /></span>
          : <Mic size={22} aria-hidden />}
      {gross && <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{wort}</span>}
    </button>
  );
}

/**
 * Unter dem Feld: beim ersten Mal, was gleich passiert (Berechtigung, was mit dem Ton geschieht) · ein Fehler mit dem Weg, ihn zu beheben ·
 * „geht hier nicht“ mit dem, was trotzdem geht. Nichts davon → nichts.
 */
export function MikroHinweis({ lage, fehler, ersterBlick, ausErklaert, vorlage }: { lage: MikroLage; fehler: string; ersterBlick: boolean; ausErklaert: boolean; /** Satz zur Vorlage im Feld („Sag oder tipp: …“). */ vorlage?: string }) {
  const hilfe = mikroHilfe(fehler, typeof navigator === 'undefined' ? 'sonst' : geraetAus(navigator.userAgent));
  if (hilfe) return <div data-manni="mikro-fehler"><Hinweis art="achtung" rolle="alert" titel={hilfe.titel}>{hilfe.text}</Hinweis></div>;
  if (lage === 'aus' && ausErklaert) return <div data-manni="mikro-aus"><Hinweis art="info" rolle="status" titel="Sprechen geht hier nicht">{MIKRO_AUS_TEXT}</Hinweis></div>;
  if (vorlage) return <p role="status" style={{ margin: 0, fontSize: 14, lineHeight: 1.4, color: FARBE.inkDim }}>{vorlage}</p>;
  if (ersterBlick && lage === 'bereit') return <p data-manni="mikro-erstes-mal" style={{ margin: 0, fontSize: 13, lineHeight: 1.4, color: FARBE.inkLeise }}>{MIKRO_ERSTES_MAL}</p>;
  return null;
}

// ── Der aktuelle Schritt eines Ablaufs ─────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Läuft ein Ablauf (Power Hour, Follow-up-Runde …): der aktuelle Schritt als kompakte Karte über dem Feld — Titel und Stand, das Ziel des
 * Schritts, „Öffnen“ (der Datensatz als Blatt), die Ergebnis-Knöpfe (`SchrittZuege`, unverändert). Alle weiteren Schritte sind eingeklappt.
 * Am Handy folgt die Akte nicht von selbst (kein Blatt, das ungefragt über das Gespräch springt) — geöffnet wird per Tipp.
 */
export function HandySchritt({ modus }: { modus: MissionModus }) {
  const router = useRouter();
  const { aktiv, uebernehmen } = useAblauf(modus);
  // 24.12. (Handy-Prüfung): eingeklappt beginnen — offen nahm die Karte rund ein Viertel des Bildschirms und schob das Gespräch weg. Geht der
  // Ablauf danach einen Schritt weiter (oder startet einer, während das Gespräch offen ist), klappt sie von selbst auf.
  const [offen, setOffen] = useState(false);
  const [alle, setAlle] = useState(false);
  const [meldung, setMeldung] = useState('');
  const schrittKennung = aktiv ? `${aktiv.id}:${aktiv.stelle}` : '';
  const zuletzt = useRef<string | null>(null);
  useEffect(() => {
    if (!schrittKennung) return;
    if (zuletzt.current !== null && zuletzt.current !== schrittKennung) setOffen(true);
    zuletzt.current = schrittKennung;
  }, [schrittKennung]);
  if (!aktiv) return null;
  const bilder = schrittBilder(aktiv);
  const f = fortschritt(aktiv);
  const fokus = schrittImFokus(aktiv);
  const bild = bilder.find(b => b.id === fokus) ?? null;
  const akzent = VISION[modus].akzent;

  /** Das Ziel eines Schritts öffnen — der Server prüft und nennt die Adresse; am Handy liegt es dann als Blatt über dem Gespräch. */
  const oeffnen = async (b: SchrittBild) => {
    setMeldung('');
    if (!b.klick) return;
    if (b.klick.art === 'freigabe') { freigabeZeigen(b.klick.vorschlagId, () => router.push(WEG.freigaben(undefined, modus))); return; }
    const q = new URLSearchParams({ id: aktiv.id, schritt: b.klick.schritt });
    const d = await fetch(`${ablaufAdresse(modus)}&${q.toString()}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null) as { ziel?: { href?: unknown; titel?: unknown } } | null;
    const href = typeof d?.ziel?.href === 'string' ? d.ziel.href : '';
    if (!href || !buehneOeffnen(router, href, typeof d?.ziel?.titel === 'string' ? d.ziel.titel : b.titel)) setMeldung('Das lässt sich gerade nicht öffnen — es ist in dieser Sicht nicht (mehr) da.');
  };

  return (
    <section className="manni-handy-schritt" aria-label={`Ablauf: ${aktiv.titel}`} style={{ flex: 'none', margin: '0 12px 8px', border: `1px solid ${VISION.linie}`, borderRadius: ECKE.flach, background: VISION.hauch }}>
      <button type="button" onClick={() => setOffen(o => !o)} aria-expanded={offen}
        style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, padding: '0 12px', border: 'none', background: 'transparent', color: FARBE.ink, cursor: 'pointer', font: 'inherit', textAlign: 'left' }}>
        <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: bild?.ton === 'ja' ? VISION.ja : akzent, flex: 'none' }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 650, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{aktiv.titel}</span>
        <span style={{ fontSize: 13, color: FARBE.inkDim, whiteSpace: 'nowrap' }}>{bild ? `Schritt ${bild.nummer} von ${f.gesamt}` : `${f.fertig} von ${f.gesamt} erledigt`}</span>
        <span aria-hidden style={{ color: FARBE.inkLeise }}>{offen ? '▾' : '▸'}</span>
      </button>
      {offen && (
        <div className="manni-handy-schritt-rumpf" style={{ padding: '0 12px 10px', display: 'grid', gap: 8 }}>
          {bild && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              <p style={{ flex: 1, minWidth: 0, margin: 0, fontSize: 16, fontWeight: 600, lineHeight: 1.3, color: FARBE.ink, borderLeft: `3px solid ${akzent}`, paddingLeft: 10 }}>
                {bild.auftrag || bild.titel}
                {bild.auftrag && <span style={{ display: 'block', fontSize: 13, fontWeight: 400, color: FARBE.inkDim, marginTop: 2 }}>{bild.titel}{bild.zusatz ? ` · ${bild.zusatz}` : ''}</span>}
              </p>
              {bild.klick && <Knopf leise onClick={() => oeffnen(bild)} style={{ minHeight: 44, flex: 'none' }}>{bild.klick.art === 'freigabe' ? 'Zur Karte' : 'Öffnen'}</Knopf>}
            </div>
          )}
          {/* Die Ergebnisse dieses Schritts — derselbe Baustein wie am Rechner (Route mit Stand, kein Modell). Der Zustand gehört zum Schritt (`key`). */}
          <SchrittZuege key={`${aktiv.id}:${aktiv.schritte[aktiv.stelle]?.id ?? 'ende'}`} ablauf={aktiv} modus={modus} uebernehmen={uebernehmen} />
          {meldung && <p role="status" style={{ margin: 0, fontSize: 13, color: FARBE.inkDim }}>{meldung}</p>}
          <button type="button" onClick={() => setAlle(a => !a)} aria-expanded={alle}
            style={{ justifySelf: 'start', minHeight: 44, padding: 0, border: 'none', background: 'transparent', color: FARBE.inkDim, cursor: 'pointer', font: 'inherit', fontSize: 13 }}>
            {alle ? '▾' : '▸'} Alle Schritte · {f.fertig} von {f.gesamt} erledigt
          </button>
          {alle && (
            <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
              {bilder.map(b => {
                const farbe = b.ton === 'fertig' || b.ton === 'aktiv' ? akzent : b.ton === 'ja' ? VISION.ja : b.ton === 'fehler' ? VISION.fehler : FARBE.inkLeise;
                const inhalt = (
                  <>
                    <span aria-hidden style={{ width: 26, height: 26, borderRadius: 13, border: `2px solid ${farbe}`, color: b.ton === 'fertig' ? FARBE.grund : farbe, background: b.ton === 'fertig' ? farbe : 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 650, flex: 'none' }}>{b.zeichen}</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: b.ton === 'leise' ? FARBE.inkDim : FARBE.ink, textAlign: 'left' }}>{b.titel}{b.zusatz ? <span style={{ color: FARBE.inkLeise }}> · {b.zusatz}</span> : null}</span>
                  </>
                );
                return (
                  <li key={b.id} aria-current={b.id === fokus ? 'step' : undefined}>
                    {b.klick
                      ? <button type="button" onClick={() => void oeffnen(b)} aria-label={`${b.vorlesen} — öffnen`} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 44, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', font: 'inherit' }}>{inhalt}</button>
                      : <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44 }}><span className="nur-vorleser">{b.vorlesen}</span><span aria-hidden style={{ display: 'contents' }}>{inhalt}</span></div>}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
