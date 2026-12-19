'use client';

// ─── Vision Control › Freigaben (Audit 18.12.) — rechts in der Spalte und am schmalen Rechner als Blatt aus dem Dock ─────────────────────
// Liest den Stapel der Sicht (`/api/manni/stapel?space=`, Sicht serverseitig), zeigt jede offene Karte mit Was · Wofür · Bezug · Wirkung und
// entscheidet über `karteEntscheiden` (Stand + `per: 'klick'`). Ehrliche Zustände: Laden (Skelett, aria-busy) · Fehler (Hinweis + „Neu laden“)
// · leer. Frisch: beim Öffnen, bei „make-mission-neu“, beim Zurückkommen in den Tab und alle 60 s — nur, solange der Tab sichtbar ist.

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Erklaert, Hinweis, Knopf } from '../ui';
import { FARBE, AKZENT_MODUS } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { assistentName } from '@/lib/make-one/assistent';
import { FreigabeKarte } from './FreigabeKarte';
import { karteEntscheiden } from './entscheiden';
import type { EinstellungsSchluessel } from '@/lib/erklaerungen';
import { karteAus, KARTE_RUECKNAHME_MS, type Karte, type Per, type StapelZeile } from './karte';

const ASSISTENT_NAME = assistentName();
export const titelStil = { fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase' as const, color: FARBE.inkLeise, margin: 0, fontWeight: 600 };

/** Laden im Hintergrund: sofort, bei Ereignis, beim Zurückkommen, alle `ms` — nie im verborgenen Tab. */
export function useSichtbarLaden(laden: () => void, ms: number) {
  useEffect(() => {
    laden();
    const iv = setInterval(() => { if (document.visibilityState === 'visible') laden(); }, ms);
    const sicht = () => { if (document.visibilityState === 'visible') laden(); };
    window.addEventListener('make-mission-neu', laden);
    document.addEventListener('visibilitychange', sicht);
    return () => { clearInterval(iv); window.removeEventListener('make-mission-neu', laden); document.removeEventListener('visibilitychange', sicht); };
  }, [laden, ms]);
}

/** Zwei ruhige Platzhalter statt „Lädt …“. */
export function Skelett({ zeilen = 2, hoehe = 72 }: { zeilen?: number; hoehe?: number }) {
  return (
    <div aria-hidden style={{ display: 'grid', gap: 8 }}>
      {Array.from({ length: zeilen }, (_, i) => <div key={i} className="manni-skelett" style={{ height: hoehe }} />)}
    </div>
  );
}

/** Überschrift der Liste, wenn nichts anderes gesagt ist (rechts in Vision Control heißt sie „Wartet auf dich“). */
const LISTE_STANDARD = { titel: 'Freigaben', erklaerung: 'manni.freigaben' } as const;

export function FreigabenListe({ space, onZahl, ueberschrift = true, titel = LISTE_STANDARD.titel, erklaerung = LISTE_STANDARD.erklaerung }: { space: 'privat' | 'business'; onZahl?: (n: number) => void; ueberschrift?: boolean; /** Neue Hülle (F3b): rechts heißt der Abschnitt „Wartet auf dich“. */ titel?: string; erklaerung?: EinstellungsSchluessel }) {
  const [karten, setKarten] = useState<Karte[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const entschieden = useRef(new Map<string, Karte>());
  const zahlRef = useRef(onZahl); zahlRef.current = onZahl;

  const laden = useCallback(() => {
    fetch(`/api/manni/stapel?space=${space}`, { cache: 'no-store' })
      .then(async r => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<{ vorschlaege?: StapelZeile[] }>; })
      .then(d => {
        const offen = (Array.isArray(d.vorschlaege) ? d.vorschlaege : []).filter(v => v.status === 'offen').map(karteAus);
        // Gerade Entschiedenes bleibt kurz stehen (Ergebnis, „Rückgängig“), dann fällt es weg.
        const jetzt = Date.now();
        for (const [id, k] of entschieden.current) if ((k.rueckgaengigBis ?? 0) < jetzt && k.zustand !== 'fehlgeschlagen') entschieden.current.delete(id);
        const ids = new Set(offen.map(k => k.id));
        setKarten([...offen.map(k => entschieden.current.get(k.id) ?? k), ...[...entschieden.current.values()].filter(k => !ids.has(k.id))]);
        setFehler(false);
        zahlRef.current?.(offen.length);
      })
      .catch(() => setFehler(true));
  }, [space]);
  useSichtbarLaden(laden, 60_000);

  const setzen = (id: string, p: Partial<Karte>) => setKarten(l => (l ? l.map(k => (k.id === id ? { ...k, ...p } : k)) : l));
  const entscheiden = useCallback(async (k: Karte, entscheidung: 'freigeben' | 'ablehnen', per: Per) => {
    setzen(k.id, { zustand: 'arbeit', meldung: undefined });
    const e = await karteEntscheiden(k, entscheidung, per);
    const neu = { ...k, ...e.patch };
    if (neu.zustand !== 'offen') entschieden.current.set(k.id, { ...neu, rueckgaengigBis: neu.rueckgaengigBis ?? Date.now() + KARTE_RUECKNAHME_MS / 2 });
    setzen(k.id, e.patch);
    // Neu lesen — hier und im Dock links, das seine Karten nachzieht (entschieden ist entschieden).
    window.dispatchEvent(new Event('make-mission-neu'));
  }, []);

  const offen = karten?.filter(k => k.zustand === 'offen' || k.zustand === 'arbeit').length ?? 0;
  return (
    <div aria-busy={karten === null && !fehler} style={{ display: 'grid', gap: 10 }}>
      {ueberschrift && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Erklaert erklaerung={erklaerung} name={titel}><h2 style={titelStil}>{titel}{offen ? ` · ${offen}` : ''}</h2></Erklaert>
          <Link href={WEG.freigaben(undefined, space)} style={{ fontSize: 13, color: AKZENT_MODUS, minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>Alle</Link>
        </div>
      )}
      {fehler && karten === null
        ? <Hinweis art="kritisch" titel="Freigaben nicht geladen" aktion={<Knopf leise onClick={laden}>Neu laden</Knopf>}>Der Stapel war gerade nicht erreichbar. Es ist nichts verloren.</Hinweis>
        : karten === null ? <Skelett />
          : karten.length === 0 ? <p style={{ fontSize: 13, color: FARBE.inkDim, margin: 0 }}>Nichts wartet auf dich. Was {ASSISTENT_NAME} vorbereitet, landet hier.</p>
            : karten.map(k => <FreigabeKarte key={k.id} karte={k} space={space} onEntscheiden={entscheiden} />)}
      {fehler && karten !== null && <p role="status" style={{ fontSize: 13, color: FARBE.inkLeise, margin: 0 }}>Stand nicht aktuell — <button type="button" onClick={laden} style={{ background: 'none', border: 'none', color: AKZENT_MODUS, cursor: 'pointer', padding: 0, font: 'inherit', minHeight: 44 }}>neu laden</button></p>}
    </div>
  );
}
