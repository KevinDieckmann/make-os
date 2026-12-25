'use client';

// ─── Vision Control › das Gespräch im Dock (Audit 18.12.) ─────────────────────────────────────────────────────────────────────────────
// Modern wie die großen Assistenten, aber im Haus-Stil: Antworten als Markdown (`Rich`), KI-Marke, welche Werkzeuge liefen (Chips aus `ran`), während
// des Stroms die Arbeitsschritte live („öffnet Rechnungen ✓“), danach eingeklappt; je Nachricht kopieren · nochmal fragen · vorlesen. Tempo: jede
// Nachricht ist gemerkt (`memo`), der wachsende Text lebt in einem eigenen kleinen Speicher (`stromSpeicher`) — nur seine Komponente zeichnet je
// Stück neu, nicht das ganze Dock. Threads kommen über DIESELBEN Wege wie das Chat-Fenster (`/api/agenten/faden`, Sicht serverseitig).

import { AnhangAnNachricht } from './DockAnhang';
import { memo, useEffect, useState, useSyncExternalStore, type ComponentType } from 'react';
import { Rich } from '../Rich';
import { KiMarke } from '../KiMarke';
import Link from 'next/link';
import { Chip } from '../ui';
import { quelleHref } from '@/lib/manni/quellen';
import type { Rueckfrage } from '@/lib/manni/rueckfrage';
import { BEDEUTUNG_FARBE, FARBE, ECKE, AKZENT_MODUS } from '@/lib/make-one/design';
import type { FadenKurz, Nachricht } from '@/lib/agenten/typen';
import type { Karte } from './karte';
import { belegHinweis } from '@/lib/manni/beleg';
import { ANTWORT_GRUENDE } from '@/lib/manni/antwort-gruende';
import { euroText, inEuroCent, USD_EUR_VORGABE } from '@/lib/ki/kosten';
import { werkzeugWort } from '@/lib/manni/werkzeug-worte';
import { direktGetan } from './handy';
import { schritteLage } from './buehne-staffel';
import { externErlaubt, externNeuerTab, type ExternKnopf } from '@/lib/manni/extern-adresse';
import { antwortBildAus, type AntwortBild } from '@/lib/manni/antwort-bild';
import { AntwortBildKarte } from './AntwortBild';
import { ArbeitsPlanAnsicht, type ArbeitAktionen } from './ArbeitsPlan';
import { planAusLauf, type ArbeitsPlan } from '@/lib/manni/arbeit-plan';
import { assistentName } from '@/lib/make-one/assistent';

// ── Werkzeuge in Worten ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Wofür die Werkzeuge stehen — nur der Name, nie eine Eingabe. Seit 19.12. für ALLE Werkzeuge aus EINER reinen Stelle (lib/manni/werkzeug-worte.ts,
 * an die Werkzeug-Beschreibungen gebunden); ein unbekannter Name erscheint nie roh, sondern als „arbeitet“.
 */
export const werkzeugText = (name: string): string => werkzeugWort(name);

export type SchrittStand = 'laeuft' | 'fertig' | 'fehler' | 'vorgeschlagen';
export interface Schritt { name: string; stand: SchrittStand; titel?: string }
const SCHRITT_ZEICHEN: Record<SchrittStand, string> = { laeuft: '…', fertig: '✓', fehler: '✕', vorgeschlagen: '→ Karte' };
const schrittText = (s: Schritt) => (s.name === 'ansicht_zeigen' && s.titel ? `öffnet ${s.titel}` : werkzeugText(s.name));

// ── Das Gespräch ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Lauf { agent: string; ok: boolean; gestapelt?: boolean }

/**
 * Knöpfe nach außen (19.12.): LinkedIn/WhatsApp im neuen Tab (`noopener noreferrer`), Anruf/Mail über die App des Geräts. Nie von selbst geöffnet —
 * nur der Klick der Person. Vor dem Zeichnen noch einmal durch die Allowlist (`externErlaubt`); was nicht passt, erscheint nicht.
 */
function ExternKnoepfe({ knoepfe }: { knoepfe: readonly ExternKnopf[] }) {
  const gut = knoepfe.filter(k => externErlaubt(k.href));
  if (!gut.length) return null;
  return (
    <div data-manni="extern" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
      {gut.map((k, i) => (
        <span key={i} style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
          <a href={k.href} {...(externNeuerTab(k.href) ? { target: '_blank' } : {})} rel="noopener noreferrer"
            style={{ ...klein, display: 'inline-flex', alignItems: 'center', minHeight: 44, color: AKZENT_MODUS, border: `1px solid ${FARBE.linie}`, fontSize: 13, padding: '0 12px', textDecoration: 'none' }}>↗ {k.titel}</a>
          {k.hinweis && <span style={{ fontSize: 12, color: BEDEUTUNG_FARBE.achtung }}>{k.hinweis}</span>}
        </span>
      ))}
    </div>
  );
}
export interface Zug {
  id: string;
  wer: 'ich' | 'manni';
  text: string;
  /** Vom Modell geschrieben (KI-Marke) — nicht bei eigenen Sätzen des Docks („Geöffnet …“, „Erledigt.“). */
  ki?: true;
  ansicht?: { titel: string; href: string };
  karten?: Karte[];
  ran?: Lauf[];
  schritte?: Schritt[];
  /** Die Frage, auf die das die Antwort ist („nochmal fragen“). */
  frage?: string;
  /** Kennung der Nachricht im Thread (Server) — nur damit lässt sich die Antwort bewerten. */
  nachrichtId?: string;
  /** Gemessene Kosten dieser Antwort in US-Cent. */
  kostenCent?: number;
  /** Zahlen, die nicht in den abgerufenen Daten standen (Belegpflicht). */
  ohneBeleg?: string[];
  /** Knöpfe „LinkedIn/WhatsApp/Anruf/Mail öffnen“ (19.12., lib/manni/extern-oeffnen.ts) — nur dieser Zug, nur geprüfte Adressen, öffnen nur per Klick. */
  extern?: ExternKnopf[];
  /** 25.12.: Rückfrage mit 2–4 Antworten als Knöpfe (lib/manni/rueckfrage.ts) — nur live, nicht gespeichert. */
  rueckfrage?: Rueckfrage;
  /** EIN Bild zur Antwort (22.12., A3, lib/manni/antwort-bild.ts) — seit 22.12. spät an der Antwort im Faden gespeichert und beim Laden wieder gezeigt. */
  bild?: AntwortBild;
  daumen?: { wert: 'hoch' | 'runter'; grund?: string };
  /** „Woran Manni arbeitet“ (23.12., lib/manni/arbeit-plan.ts): der Arbeitsplan dieses Zugs — nur im laufenden Gespräch; nach dem Neuladen rechnet
   *  `planFuerZug` ihn aus den gespeicherten Werkzeug-Läufen (`ran`). */
  arbeit?: ArbeitsPlan;
  /** Dateien an der eigenen Nachricht (18.12.): nur Kennung und Name aus der Ablage — nie Inhalt. */
  anhaenge?: { id: string; name?: string }[];
}

/** Kosten als Text in Euro („ca. 0,03 €“) — die Messung läuft in US-Cent. */
export const kostenText = (usdCent: number): string => euroText(inEuroCent(usdCent, USD_EUR_VORGABE), true);
/** Summe der gemessenen Kosten eines Gesprächs in US-Cent. */
export const gespraechKosten = (zuege: readonly Zug[]): number => zuege.reduce((s, z) => s + (z.kostenCent ?? 0), 0);

/** Ein Thread (Server) als Züge — Person rechts, Manni und Hinweise links. */
export function zuegeAusFaden(ns: readonly Nachricht[]): Zug[] {
  let frage = '';
  return ns.map(n => {
    if (n.rolle === 'person') { frage = n.text; return { id: n.id, wer: 'ich' as const, text: n.text, ...(n.anhaenge?.length ? { anhaenge: n.anhaenge.filter(a => a.art === 'datei').map(a => ({ id: a.id, ...(a.name ? { name: a.name } : {}) })) } : {}) }; }
    return {
      id: n.id, wer: 'manni' as const, text: n.text,
      ...(n.rolle === 'agent' ? { ki: true as const } : {}),
      ...(n.werkzeuge?.length ? { ran: n.werkzeuge.map(w => ({ agent: w.name, ok: w.ok, ...(w.gestapelt ? { gestapelt: true } : {}) })) } : {}),
      ...(frage ? { frage } : {}),
      ...(n.rolle === 'agent' ? { nachrichtId: n.id } : {}),
      ...(n.kosten?.cent ? { kostenCent: n.kosten.cent } : {}),
      ...(n.ohneBeleg?.length ? { ohneBeleg: n.ohneBeleg } : {}),
      // 22.12. (A3): das gespeicherte Bild — beim Laden erneut durch die Prüfstelle; was nicht passt, erscheint nicht.
      ...(n.bild && antwortBildAus(n.bild) ? { bild: antwortBildAus(n.bild)! } : {}),
      ...(n.daumen ? { daumen: { wert: n.daumen.wert, ...(n.daumen.grund ? { grund: n.daumen.grund } : {}) } } : {}),
    };
  });
}

/** Die Threads des Bereichs (Kopf: Titel, Zeit) — oder null bei einem Fehler. */
export async function faedenLaden(space: 'privat' | 'business'): Promise<FadenKurz[] | null> {
  try {
    const r = await fetch(`/api/agenten/faden?agent=zoe&space=${space}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json() as { faeden?: FadenKurz[] };
    return Array.isArray(d.faeden) ? d.faeden : [];
  } catch { return null; }
}

/** Einen eigenen Thread laden — nur aus dem Bereich `space` (der Server filtert). */
export async function fadenLaden(id: string, space: 'privat' | 'business'): Promise<Nachricht[] | null> {
  try {
    const r = await fetch(`/api/agenten/faden?id=${encodeURIComponent(id)}&space=${space}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json() as { faden?: { nachrichten?: Nachricht[] } };
    return Array.isArray(d.faden?.nachrichten) ? d.faden!.nachrichten : null;
  } catch { return null; }
}

// ── Der wachsende Text: ein kleiner Speicher außerhalb von React-Zuständen ────────────────────────────────────────────────────────────

export interface StromStand { text: string; schritte: Schritt[]; /** Der Arbeitsplan des laufenden Zugs (23.12.). */ plan?: ArbeitsPlan }
export const STROM_LEER: StromStand = { text: '', schritte: [] };
export interface StromSpeicher { lies(): StromStand; setze(w: StromStand): void; abo(h: () => void): () => void }
export function stromSpeicher(): StromSpeicher {
  let wert = STROM_LEER;
  const hoerer = new Set<() => void>();
  return { lies: () => wert, setze: w => { wert = w; hoerer.forEach(h => h()); }, abo: h => { hoerer.add(h); return () => { hoerer.delete(h); }; } };
}

/** Ein Werkzeug-Ereignis im Strom → Schritte (der jüngste laufende gleichen Namens wird fertig). */
export function schrittNach(schritte: readonly Schritt[], name: string, stand: SchrittStand): Schritt[] {
  if (stand === 'laeuft') return [...schritte, { name, stand }];
  const i = schritte.map(s => s.name === name && s.stand === 'laeuft').lastIndexOf(true);
  return i < 0 ? [...schritte, { name, stand }] : schritte.map((s, j) => (j === i ? { ...s, stand } : s));
}

const schrittFarbe = (s: SchrittStand) => (s === 'fertig' ? BEDEUTUNG_FARBE.gut : s === 'fehler' ? BEDEUTUNG_FARBE.kritisch : s === 'vorgeschlagen' ? BEDEUTUNG_FARBE.achtung : FARBE.inkDim);

/**
 * Die Arbeitsschritte einer Antwort. Laufen mehrere GLEICHZEITIG (parallele Werkzeuge: „öffnet Pipeline ✓ · liest Rechnungen …“), steht darüber EINE
 * Zeile mit Zähler (`schritteLage`, buehne-staffel.ts); jeder laufende Schritt trägt einen ruhigen Lichtpunkt, neue Zeilen gleiten herein (nur
 * transform/opacity, `.manni-schritt`; „weniger Bewegung“: ohne). Für Vorleser: die Liste meldet Änderungen höflich (`aria-live`).
 */
function SchrittListe({ schritte, live = false }: { schritte: readonly Schritt[]; live?: boolean }) {
  const lage = live ? schritteLage(schritte) : null;
  return (
    <div style={{ margin: '0 0 6px' }}>
      {lage?.satz && <div className="manni-schritte-lage" style={{ fontSize: 12, color: FARBE.inkLeise, marginBottom: 2 }}>{lage.satz}</div>}
      <ul aria-live={live ? 'polite' : undefined} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
        {schritte.map((s, i) => (
          <li key={i} className="manni-schritt" data-stand={s.stand} style={{ fontSize: 13, color: FARBE.inkDim, display: 'flex', alignItems: 'center', gap: 6 }}>
            {live && <span aria-hidden className="manni-schritt-punkt" style={{ background: schrittFarbe(s.stand) }} />}
            <span>{schrittText(s)}</span><span style={{ color: schrittFarbe(s.stand) }}>{SCHRITT_ZEICHEN[s.stand]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Die entstehende Antwort — abonniert NUR den Strom-Speicher; meldet Wachstum (für das Mitscrollen am Ende). */
export function EntstehendeAntwort({ speicher, name, onWachsen, aktionen }: { speicher: StromSpeicher; name: string; onWachsen: () => void; aktionen?: ArbeitAktionen }) {
  const s = useSyncExternalStore(speicher.abo, speicher.lies, speicher.lies);
  useEffect(() => { onWachsen(); }, [s, onWachsen]);
  if (!s.text && !s.schritte.length && !(s.plan && aktionen && planZeigen(s.plan, true))) {
    return <div aria-hidden style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, color: FARBE.inkDim }}><span className="manni-skelett" style={{ width: 10, height: 10, borderRadius: 5 }} />{name} denkt …</div>;
  }
  return (
    <div style={{ fontSize: 15, lineHeight: 1.55, color: FARBE.ink }}>
      {/* 23.12.: mit Plan „Woran Manni arbeitet“ (Schritte in Reihenfolge, der laufende hervorgehoben) — sonst die schlichte Liste. */}
      {s.plan && aktionen && planZeigen(s.plan, true)
        ? <ArbeitsPlanAnsicht plan={s.plan} live aktionen={aktionen} name={name} />
        : s.schritte.length > 0 && <SchrittListe schritte={s.schritte} live />}
      {s.text && <div className="manni-cursor"><Rich text={s.text} /></div>}
    </div>
  );
}

/** Lohnt der Plan? Live immer (man sieht ihn entstehen), danach nur mit mindestens einem Werkzeug-Schritt. */
export function planZeigen(p: ArbeitsPlan, live = false): boolean {
  return live || p.schritte.some(x => x.art !== 'verstehen' && x.art !== 'antwort');
}
/** Der Plan einer Antwort: der live gemessene, sonst aus den gespeicherten Werkzeug-Läufen. */
export function planFuerZug(z: Zug): ArbeitsPlan | null {
  if (z.arbeit) return z.arbeit;
  return z.ran?.length ? planAusLauf(z.id, z.ran) : null;
}

// ── Eine Nachricht ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const klein = { minHeight: 44, minWidth: 44, padding: '0 8px', borderRadius: 8, border: 'none', background: 'transparent', color: FARBE.inkLeise, cursor: 'pointer', fontSize: 12 } as const;

export interface ZugAktionen {
  kopieren: (text: string) => void;
  nochmal: (frage: string) => void;
  vorlesen: (text: string) => void;
  kannVorlesen: boolean;
  oeffnen: (href: string) => void;
  /** Die Ansicht einer Antwort NEBEN die gerade gezeigte Seite legen (Raster der Bühne, `fensterDazu`). */
  daneben: (f: { href: string; titel: string }) => void;
  /** Daumen an einer Antwort setzen bzw. zurücknehmen (`null`) — nur Metadaten, optional ein Grund aus der festen Liste. */
  bewerten: (z: Zug, wert: 'hoch' | 'runter' | null, grund?: string) => void;
  /** 22.12. (A6): „Warum?“ wurde geöffnet — nur der Zeitpunkt geht an den Server (Manni lernt daraus, Begründungen mitzuliefern). */
  warum?: (z: Zug) => void;
  /** Nur am Handy gesetzt (19.12.): der Weg zum Zurücknehmen, wenn in der Antwort etwas direkt erledigt wurde (z. B. eine eigene Aufgabe). */
  rueckgaengig?: () => void;
}

/** `KartenTeil`: die Karten zum Ja unter einer Antwort — eine feste Komponente (liest ihre Entscheidungen aus dem Kontext des Docks), damit `memo` hält. */
function ZugAnsichtRoh({ z, aktionen, KartenTeil }: { z: Zug; aktionen: ZugAktionen; KartenTeil: ComponentType<{ z: Zug }> }) {
  const [schritteOffen, setSchritteOffen] = useState(false);
  const [kopiert, setKopiert] = useState(false);
  const [warum, setWarum] = useState(false);
  const [gruende, setGruende] = useState(false);
  if (z.wer === 'ich') {
    return (
      <div className="manni-zug" style={{ alignSelf: 'flex-end', maxWidth: '88%', background: FARBE.flaecheHoch, border: `1px solid ${FARBE.linieWeich}`, borderRadius: ECKE.flach, padding: '8px 12px', fontSize: 15, lineHeight: 1.5, color: FARBE.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {z.text}
        {z.anhaenge && z.anhaenge.length > 0 && <AnhangAnNachricht anhaenge={z.anhaenge} />}
      </div>
    );
  }
  const plan = planFuerZug(z);
  const mitPlan = !!plan && planZeigen(plan);
  return (
    <div className="manni-zug" style={{ alignSelf: 'stretch', fontSize: 15, lineHeight: 1.55, color: FARBE.ink, overflowWrap: 'anywhere' }}>
      {mitPlan && <ArbeitsPlanAnsicht plan={plan!} aktionen={aktionen} name={assistentName()} />}
      {!mitPlan && z.schritte && z.schritte.length > 0 && (
        <button type="button" onClick={() => setSchritteOffen(o => !o)} aria-expanded={schritteOffen} style={{ ...klein, padding: 0, marginBottom: 4, color: FARBE.inkLeise }}>
          {schritteOffen ? '▾' : '▸'} {z.schritte.length === 1 ? 'Ein Arbeitsschritt' : `${z.schritte.length} Arbeitsschritte`}
        </button>
      )}
      {!mitPlan && schritteOffen && z.schritte && <SchrittListe schritte={z.schritte} />}
      <Rich text={z.text} />
      {z.bild && <AntwortBildKarte bild={z.bild} oeffnen={aktionen.oeffnen} />}
      {z.rueckfrage && (
        <div data-manni="rueckfrage" role="group" aria-label={z.rueckfrage.frage} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {z.rueckfrage.optionen.map(o => (
            <button key={o} type="button" onClick={() => aktionen.nochmal(o)}
              style={{ ...klein, display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 14px', fontSize: 14, color: FARBE.ink, border: `1px solid ${AKZENT_MODUS}66`, background: `${AKZENT_MODUS}14` }}>{o}</button>
          ))}
        </div>
      )}
      {!mitPlan && z.ran && z.ran.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          {z.ran.map((x, i) => {
            // Quellen-Marke (25.12.): eine gelungene Marke führt dorthin, woher die Antwort ihre Daten hat.
            const href = quelleHref(x.agent, { ok: x.ok, gestapelt: x.gestapelt });
            const chip = (
              <Chip farbe={x.gestapelt ? BEDEUTUNG_FARBE.achtung : x.ok ? BEDEUTUNG_FARBE.gut : BEDEUTUNG_FARBE.kritisch}>
                {werkzeugText(x.agent)} · {x.gestapelt ? 'als Karte' : x.ok ? (href ? 'öffnen ↗' : '✓') : 'fehlgeschlagen'}
              </Chip>
            );
            return href
              ? <Link key={i} href={href} data-manni="quelle" title={`Quelle öffnen: ${werkzeugText(x.agent)}`} style={{ textDecoration: 'none' }}>{chip}</Link>
              : <span key={i}>{chip}</span>;
          })}
        </div>
      )}
      {aktionen.rueckgaengig && direktGetan(z.ran) && (
        <button type="button" data-manni="rueckgaengig" onClick={aktionen.rueckgaengig} style={{ ...klein, display: 'inline-flex', alignItems: 'center', minHeight: 44, marginTop: 6, color: AKZENT_MODUS, border: `1px solid ${FARBE.linie}`, fontSize: 14, padding: '0 14px' }}>Rückgängig</button>
      )}
      {z.ohneBeleg && z.ohneBeleg.length > 0 && (
        <div role="note" style={{ marginTop: 6, fontSize: 13, lineHeight: 1.45, color: BEDEUTUNG_FARBE.achtung }}>⚠ {belegHinweis(z.ohneBeleg)}</div>
      )}
      {z.extern && z.extern.length > 0 && <ExternKnoepfe knoepfe={z.extern} />}
      {z.ansicht && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          <button type="button" onClick={() => aktionen.oeffnen(z.ansicht!.href)} style={{ ...klein, display: 'inline-flex', alignItems: 'center', minHeight: 44, color: AKZENT_MODUS, border: `1px solid ${FARBE.linie}`, fontSize: 13, padding: '0 12px' }}>↗ {z.ansicht.titel}</button>
          {/* „Daneben“ (19.12.): dieselbe Ansicht neben der gerade gezeigten Seite — das Raster der Bühne, ohne dass die aktuelle Seite weggeht. */}
          <button type="button" className="manni-daneben" onClick={() => aktionen.daneben(z.ansicht!)} title={`${z.ansicht.titel} neben der aktuellen Ansicht öffnen`} aria-label={`${z.ansicht.titel} daneben öffnen`}
            style={{ ...klein, display: 'inline-flex', alignItems: 'center', minHeight: 44, color: FARBE.inkDim, border: `1px solid ${FARBE.linie}`, fontSize: 13, padding: '0 12px' }}>◫ Daneben</button>
        </div>
      )}
      {z.karten && z.karten.length > 0 && <KartenTeil z={z} />}
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2, marginTop: 4 }}>
        {/* KI-Marke immer sichtbar (KI-VO Art. 50) — nur die Knöpfe daneben erscheinen erst beim Zeigen. 19.12.: Marke und „Warum?“ brechen nie um. */}
        {z.ki && <span style={{ marginRight: 6, flexShrink: 0 }}><KiMarke text="" /></span>}
        <span className="manni-zug-aktionen" style={{ display: 'inline-flex', gap: 2 }}>
        <button type="button" style={klein} aria-label="Antwort kopieren" title="Kopieren" onClick={() => { aktionen.kopieren(z.text); setKopiert(true); setTimeout(() => setKopiert(false), 1500); }}>{kopiert ? '✓ kopiert' : '⧉'}</button>
        {z.frage && <button type="button" style={klein} aria-label="Nochmal fragen" title="Nochmal fragen" onClick={() => aktionen.nochmal(z.frage!)}>↻</button>}
        {aktionen.kannVorlesen && <button type="button" style={klein} aria-label="Vorlesen" title="Vorlesen" onClick={() => aktionen.vorlesen(z.text)}>▶</button>}
        {z.nachrichtId && <>
          <button type="button" style={{ ...klein, color: z.daumen?.wert === 'hoch' ? BEDEUTUNG_FARBE.gut : klein.color }} aria-label="Antwort war gut" aria-pressed={z.daumen?.wert === 'hoch'} title="Gut" onClick={() => { setGruende(false); aktionen.bewerten(z, z.daumen?.wert === 'hoch' ? null : 'hoch'); }}>▲</button>
          <button type="button" style={{ ...klein, color: z.daumen?.wert === 'runter' ? BEDEUTUNG_FARBE.kritisch : klein.color }} aria-label="Antwort war nicht gut" aria-pressed={z.daumen?.wert === 'runter'} title="Nicht gut" onClick={() => { if (z.daumen?.wert === 'runter') { setGruende(false); aktionen.bewerten(z, null); } else { setGruende(true); aktionen.bewerten(z, 'runter'); } }}>▼</button>
        </>}
        </span>
        {(z.ki || z.ran?.length) && <button type="button" style={{ ...klein, marginLeft: 'auto', whiteSpace: 'nowrap', flexShrink: 0 }} aria-expanded={warum} onClick={() => { if (!warum) aktionen.warum?.(z); setWarum(o => !o); }}>Warum?{z.kostenCent ? ` · ${kostenText(z.kostenCent)}` : ''}</button>}
      </div>
      {gruende && z.daumen?.wert === 'runter' && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }} role="group" aria-label="Was hat nicht gepasst?">
          {ANTWORT_GRUENDE.map(g => (
            <button key={g.id} type="button" onClick={() => { aktionen.bewerten(z, 'runter', g.id); setGruende(false); }}
              style={{ ...klein, border: `1px solid ${z.daumen?.grund === g.id ? BEDEUTUNG_FARBE.kritisch : FARBE.linie}`, color: FARBE.inkDim, fontSize: 13, padding: '0 10px' }}>{g.label}</button>
          ))}
        </div>
      )}
      {warum && (
        <div style={{ marginTop: 6, padding: '8px 10px', border: `1px solid ${FARBE.linieWeich}`, borderRadius: ECKE.flach, fontSize: 13, lineHeight: 1.5, color: FARBE.inkDim, display: 'grid', gap: 4 }}>
          <div><b style={{ color: FARBE.ink }}>Woher:</b> {z.ran?.length
            ? z.ran.map(x => `${werkzeugText(x.agent)}${x.gestapelt ? ' (als Karte vorbereitet)' : x.ok ? '' : ' (fehlgeschlagen)'}`).join(' · ')
            : 'Ohne Abruf aus den Daten — aus dem Gespräch und dem, was er sich gemerkt hat.'}</div>
          <div><b style={{ color: FARBE.ink }}>Zahlen:</b> {z.ohneBeleg?.length ? `${z.ohneBeleg.join(' · ')} ohne Beleg in den abgerufenen Daten.` : z.ran?.length ? 'Alle geprüften Zahlen stehen in den abgerufenen Daten.' : 'Keine Daten abgerufen — Zahlen bitte nachfragen.'}</div>
          <div><b style={{ color: FARBE.ink }}>Kosten:</b> {z.kostenCent ? `${kostenText(z.kostenCent)} für diese Antwort.` : 'Für diese Antwort nicht gemessen.'}</div>
          <div><b style={{ color: FARBE.ink }}>Wirkung:</b> {z.karten?.length || z.ran?.some(x => x.gestapelt) ? 'Geändert wird erst nach deinem Ja an der Karte.' : 'Nichts geändert, nur gelesen.'}</div>
        </div>
      )}
    </div>
  );
}

/** Gemerkt: ein Zug zeichnet nur neu, wenn sich er selbst (oder eine seiner Karten) ändert. */
export const ZugAnsicht = memo(ZugAnsichtRoh);
