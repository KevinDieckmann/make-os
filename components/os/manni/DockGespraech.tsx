'use client';

// ─── Vision Control › das Gespräch im Dock (Audit 18.12.) ─────────────────────────────────────────────────────────────────────────────
// Modern wie die großen Assistenten, aber im Haus-Stil: Antworten als Markdown (`Rich`), KI-Marke, welche Werkzeuge liefen (Chips aus `ran`), während
// des Stroms die Arbeitsschritte live („öffnet Rechnungen ✓“), danach eingeklappt; je Nachricht kopieren · nochmal fragen · vorlesen. Tempo: jede
// Nachricht ist gemerkt (`memo`), der wachsende Text lebt in einem eigenen kleinen Speicher (`stromSpeicher`) — nur seine Komponente zeichnet je
// Stück neu, nicht das ganze Dock. Threads kommen über DIESELBEN Wege wie das Chat-Fenster (`/api/agenten/faden`, Sicht serverseitig).

import { memo, useEffect, useState, useSyncExternalStore, type ComponentType } from 'react';
import { Rich } from '../Rich';
import { KiMarke } from '../KiMarke';
import { Chip } from '../ui';
import { BEDEUTUNG_FARBE, FARBE, ECKE } from '@/lib/make-one/design';
import type { FadenKurz, Nachricht } from '@/lib/agenten/typen';
import type { Karte } from './karte';

// ── Werkzeuge in Worten ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Wofür die Werkzeuge stehen — nur der Name, nie eine Eingabe. Unbekannte werden lesbar gemacht. */
const WERKZEUG_TEXT: Readonly<Record<string, string>> = {
  ansicht_zeigen: 'öffnet eine Ansicht', an_head: 'gibt einen Auftrag weiter', head_fragen: 'fragt einen Head', suche_arbeit: 'sucht im Brain',
  lies_notiz: 'liest eine Notiz', create_task: 'legt eine Aufgabe an', aktion_vorbereiten: 'bereitet eine Karte vor', run_agent: 'startet einen Agenten',
};
export const werkzeugText = (name: string): string => WERKZEUG_TEXT[name] ?? name.replace(/[_-]+/g, ' ');

export type SchrittStand = 'laeuft' | 'fertig' | 'fehler' | 'vorgeschlagen';
export interface Schritt { name: string; stand: SchrittStand; titel?: string }
const SCHRITT_ZEICHEN: Record<SchrittStand, string> = { laeuft: '…', fertig: '✓', fehler: '✕', vorgeschlagen: '→ Karte' };
const schrittText = (s: Schritt) => (s.name === 'ansicht_zeigen' && s.titel ? `öffnet ${s.titel}` : werkzeugText(s.name));

// ── Das Gespräch ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Lauf { agent: string; ok: boolean; gestapelt?: boolean }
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
}

/** Ein Thread (Server) als Züge — Person rechts, Manni und Hinweise links. */
export function zuegeAusFaden(ns: readonly Nachricht[]): Zug[] {
  let frage = '';
  return ns.map(n => {
    if (n.rolle === 'person') { frage = n.text; return { id: n.id, wer: 'ich' as const, text: n.text }; }
    return {
      id: n.id, wer: 'manni' as const, text: n.text,
      ...(n.rolle === 'agent' ? { ki: true as const } : {}),
      ...(n.werkzeuge?.length ? { ran: n.werkzeuge.map(w => ({ agent: w.name, ok: w.ok, ...(w.gestapelt ? { gestapelt: true } : {}) })) } : {}),
      ...(frage ? { frage } : {}),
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

export interface StromStand { text: string; schritte: Schritt[] }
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

function SchrittListe({ schritte }: { schritte: readonly Schritt[] }) {
  return (
    <ul style={{ listStyle: 'none', margin: '0 0 6px', padding: 0, display: 'grid', gap: 2 }}>
      {schritte.map((s, i) => (
        <li key={i} style={{ fontSize: 13, color: FARBE.inkDim, display: 'flex', gap: 6 }}>
          <span>{schrittText(s)}</span><span style={{ color: schrittFarbe(s.stand) }}>{SCHRITT_ZEICHEN[s.stand]}</span>
        </li>
      ))}
    </ul>
  );
}

/** Die entstehende Antwort — abonniert NUR den Strom-Speicher; meldet Wachstum (für das Mitscrollen am Ende). */
export function EntstehendeAntwort({ speicher, name, onWachsen }: { speicher: StromSpeicher; name: string; onWachsen: () => void }) {
  const s = useSyncExternalStore(speicher.abo, speicher.lies, speicher.lies);
  useEffect(() => { onWachsen(); }, [s, onWachsen]);
  if (!s.text && !s.schritte.length) {
    return <div aria-hidden style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, color: FARBE.inkDim }}><span className="manni-skelett" style={{ width: 10, height: 10, borderRadius: 5 }} />{name} denkt …</div>;
  }
  return (
    <div style={{ fontSize: 15, lineHeight: 1.55, color: FARBE.ink }}>
      {s.schritte.length > 0 && <SchrittListe schritte={s.schritte} />}
      {s.text && <div className="manni-cursor"><Rich text={s.text} /></div>}
    </div>
  );
}

// ── Eine Nachricht ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const klein = { minHeight: 32, minWidth: 32, padding: '0 8px', borderRadius: 8, border: 'none', background: 'transparent', color: FARBE.inkLeise, cursor: 'pointer', fontSize: 12 } as const;

export interface ZugAktionen {
  kopieren: (text: string) => void;
  nochmal: (frage: string) => void;
  vorlesen: (text: string) => void;
  kannVorlesen: boolean;
  oeffnen: (href: string) => void;
}

/** `KartenTeil`: die Karten zum Ja unter einer Antwort — eine feste Komponente (liest ihre Entscheidungen aus dem Kontext des Docks), damit `memo` hält. */
function ZugAnsichtRoh({ z, aktionen, KartenTeil }: { z: Zug; aktionen: ZugAktionen; KartenTeil: ComponentType<{ z: Zug }> }) {
  const [schritteOffen, setSchritteOffen] = useState(false);
  const [kopiert, setKopiert] = useState(false);
  if (z.wer === 'ich') {
    return (
      <div className="manni-zug" style={{ alignSelf: 'flex-end', maxWidth: '88%', background: FARBE.flaecheHoch, border: `1px solid ${FARBE.linieWeich}`, borderRadius: ECKE.flach, padding: '8px 12px', fontSize: 15, lineHeight: 1.5, color: FARBE.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {z.text}
      </div>
    );
  }
  return (
    <div className="manni-zug" style={{ alignSelf: 'stretch', fontSize: 15, lineHeight: 1.55, color: FARBE.ink, overflowWrap: 'anywhere' }}>
      {z.schritte && z.schritte.length > 0 && (
        <button type="button" onClick={() => setSchritteOffen(o => !o)} aria-expanded={schritteOffen} style={{ ...klein, padding: 0, marginBottom: 4, color: FARBE.inkLeise }}>
          {schritteOffen ? '▾' : '▸'} {z.schritte.length === 1 ? 'Ein Arbeitsschritt' : `${z.schritte.length} Arbeitsschritte`}
        </button>
      )}
      {schritteOffen && z.schritte && <SchrittListe schritte={z.schritte} />}
      <Rich text={z.text} />
      {z.ran && z.ran.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          {z.ran.map((x, i) => (
            <Chip key={i} farbe={x.gestapelt ? BEDEUTUNG_FARBE.achtung : x.ok ? BEDEUTUNG_FARBE.gut : BEDEUTUNG_FARBE.kritisch}>
              {werkzeugText(x.agent)} · {x.gestapelt ? 'als Karte' : x.ok ? '✓' : 'fehlgeschlagen'}
            </Chip>
          ))}
        </div>
      )}
      {z.ansicht && (
        <button type="button" onClick={() => aktionen.oeffnen(z.ansicht!.href)} style={{ ...klein, display: 'inline-flex', alignItems: 'center', minHeight: 36, marginTop: 6, color: FARBE.aktiv, border: `1px solid ${FARBE.linie}`, fontSize: 13, padding: '0 12px' }}>↗ {z.ansicht.titel}</button>
      )}
      {z.karten && z.karten.length > 0 && <KartenTeil z={z} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginTop: 4 }}>
        {/* KI-Marke immer sichtbar (KI-VO Art. 50) — nur die Knöpfe daneben erscheinen erst beim Zeigen. */}
        {z.ki && <span style={{ marginRight: 6 }}><KiMarke text="" /></span>}
        <span className="manni-zug-aktionen" style={{ display: 'inline-flex', gap: 2 }}>
        <button type="button" style={klein} aria-label="Antwort kopieren" title="Kopieren" onClick={() => { aktionen.kopieren(z.text); setKopiert(true); setTimeout(() => setKopiert(false), 1500); }}>{kopiert ? '✓ kopiert' : '⧉'}</button>
        {z.frage && <button type="button" style={klein} aria-label="Nochmal fragen" title="Nochmal fragen" onClick={() => aktionen.nochmal(z.frage!)}>↻</button>}
        {aktionen.kannVorlesen && <button type="button" style={klein} aria-label="Vorlesen" title="Vorlesen" onClick={() => aktionen.vorlesen(z.text)}>▶</button>}
        </span>
      </div>
    </div>
  );
}

/** Gemerkt: ein Zug zeichnet nur neu, wenn sich er selbst (oder eine seiner Karten) ändert. */
export const ZugAnsicht = memo(ZugAnsichtRoh);
