'use client';

// ─── Vision Control › Ansicht Brain (18.12.; Kevin: „Baue bitte auch einen Button Brain ein, neben Privat · Business … da haben wir schon eine
// geile Visualisierung. Schau, dass da alle Infos aus dem Obsidian-Brain auch drin sind.“ · Nachtrag: „interaktiv sehen, welche Infos miteinander
// verknüpft sind … ist halt am Ende ein Brain“) ────────────────────────────────────────────────────────────────────────────────────────────
// KEIN dritter Modus: die Bühne zeigt das Brain des GEWÄHLTEN Modus (`?space=` — der Server filtert, lib/brain/kugel.ts `kugelPunkteFuer`).
// Drei Darstellungen derselben Punkte (22.12.: „System“ dazu, Netz und Kugel bleiben — Inhaber: „beide Varianten drin lassen“): „System“ = Sonnensystem
// um die echte Erde (components/os/kugel/BrainSystem, mit „gerade aktiv“), „Netz“ (wie Obsidians Graph: Knoten, Verlinkungen, Gruppen, ziehen/zoomen — components/os/kugel/BrainNetz)
// und „Kugel“ (die vorhandene Brain-Kugel). Zeigen hebt die Verbindungen hervor, Klick holt den Datensatz auf die Bühne (`buehneOeffnen`),
// „Manni fragen“ legt die Frage ins Gespräch links (gesendet wird erst per Enter). Esc bzw. ✕ führt zurück in die Ruhe.
// Die Antwort trägt nur Kennung, Art, Bereich, Titel, Datum, Verknüpfungen (+ Gruppe/Stichworte an Notizen) — keine Notiztexte.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FARBE, VISION } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { nachbarn, type BrainPunkt, type GeistPunkt, type KugelArt } from '@/lib/brain/kugel';
import { MANNI_FRAGEN_EREIGNIS } from '@/lib/manni/crm-bezug';
import { assistentName } from '@/lib/make-one/assistent';
import type { MissionModus } from '@/lib/manni/modus';
import { BrainNetz } from '../kugel/BrainNetz';
import { BrainKugel } from '../kugel/BrainKugel';
import { BrainSystem } from '../kugel/BrainSystem';
import type { AktivPunkt } from '@/lib/brain/system';
import { buehneOeffnen } from './buehne-oeffnen';
import { Erklaert, Leer } from '../ui';
import { WasSeheIch } from './ArbeitsPlan';

const ASSISTENT_NAME = assistentName();
const MERKER = 'make-vision-brain-darstellung';
type Darstellung = 'system' | 'netz' | 'kugel';
const DARSTELLUNGEN: readonly Darstellung[] = ['system', 'netz', 'kugel'];
const DARSTELLUNG_NAME: Record<Darstellung, string> = { system: 'System', netz: 'Netz', kugel: 'Kugel' };
/** „Was sehe ich?“ je Darstellung — mit einem erfundenen Beispiel (23.12., Erklärung unter jedem Bild). */
const WAS_SEHE_ICH: Record<Darstellung, string> = {
  system: 'Jeder Stern ist ein Eintrag, jede Bahn ein Bereich — innen das Schnelle (Termine, Aufgaben), außen das Gewachsene (Wissen). Große, helle Sterne sind gut verknüpft und frisch; ein Ring heißt: hier ist gerade etwas passiert. Beispiel: Du klickst auf die Bahn „Markttraktion“ — sie leuchtet auf, und die Namen ihrer neuesten Einträge erscheinen.',
  netz: 'Jeder Punkt ist eine Notiz oder ein Datensatz, jede Linie eine Verlinkung; die Farbe zeigt die Gruppe. Namen stehen zuerst an den meistverbundenen Punkten, beim Hineinzoomen kommen weitere dazu. Beispiel: Du zeigst auf „Preisstrategie“ — nur ihre Verbindungen bleiben hell, und du liest sofort, welche Notizen und Deals daran hängen.',
  kugel: 'Alle Einträge als Sternenkugel, sortiert nach Bereich; nahe Sterne gehören zusammen. Beispiel: Du drehst die Kugel zum Bereich Planung und siehst, wie dicht dort Aufgaben und Ziele liegen.',
};

interface Antwort {
  ok: boolean; punkte?: BrainPunkt[]; gekuerzt?: number; linksGekuerzt?: number; deckel?: number; notizDeckel?: number; jeArt?: Record<KugelArt, number>; fehler?: string;
  /** 19.12.: Geisterknoten (Links auf Notizen, die es nicht gibt) und was über den Deckeln bzw. zu groß war — die Zeile oben nennt es, nie still. */
  geister?: GeistPunkt[]; geisterGekuerzt?: number; tagsGekuerzt?: number; grossUngelesen?: number;
  /** 22.12.: Einträge mit frischem Ereignis (nur Kennung, Art, Zeit) — leuchten im System. */
  aktiv?: AktivPunkt[];
}

const zahl = (n: number) => n.toLocaleString('de-DE');

export function VisionBrain({ modus }: { modus: MissionModus }) {
  const router = useRouter();
  const [antwort, setAntwort] = useState<Antwort | null>(null);
  const [darstellung, setDarstellung] = useState<Darstellung>('system');
  useEffect(() => { try { const d = localStorage.getItem(MERKER); if (d && (DARSTELLUNGEN as readonly string[]).includes(d)) setDarstellung(d as Darstellung); } catch { /* egal */ } }, []);
  const waehle = (d: Darstellung) => { setDarstellung(d); try { localStorage.setItem(MERKER, d); } catch { /* egal */ } };

  useEffect(() => {
    let weg = false;
    setAntwort(null);
    const laden = (erst: boolean) => fetch(`/api/brain/punkte?space=${modus}`).then(r => r.json()).then((d: Antwort) => { if (!weg) setAntwort(d); })
      .catch(() => { if (!weg && erst) setAntwort({ ok: false, fehler: 'Das Brain ist gerade nicht erreichbar.' }); });
    void laden(true);
    // Live (22.12.): alle 60 s und beim Zurückkehren auf die Seite frisch — die Route antwortet mit 304, wenn sich nichts geändert hat.
    const takt = window.setInterval(() => { if (document.visibilityState === 'visible') void laden(false); }, 60_000);
    const sicht = () => { if (document.visibilityState === 'visible') void laden(false); };
    document.addEventListener('visibilitychange', sicht);
    return () => { weg = true; window.clearInterval(takt); document.removeEventListener('visibilitychange', sicht); };
  }, [modus]);

  const zurueck = useCallback(() => router.push(WEG.manni(modus)), [router, modus]);
  // Esc schließt das Brain — nur, wenn kein Eingabefeld (Gespräch, Suche) den Fokus hat; dort gehört Esc dem Feld.
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      zurueck();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [zurueck]);

  const oeffnen = useCallback((href: string, titel: string) => { buehneOeffnen(router, href, titel); }, [router]);
  const fragen = useCallback((p: BrainPunkt) => {
    window.dispatchEvent(new CustomEvent(MANNI_FRAGEN_EREIGNIS, { detail: { ziel: 'zoe', text: `Was steht im Brain zu „${p.titel}“, und womit hängt es zusammen?` } }));
  }, []);

  const punkte = useMemo(() => antwort?.punkte ?? [], [antwort]);
  const lage = useMemo(() => {
    const notizen = punkte.filter(p => p.art === 'notiz').length;
    let verbindungen = 0;
    for (const l of nachbarn(punkte).values()) verbindungen += l.length;
    return { notizen, datensaetze: punkte.length - notizen, verbindungen: verbindungen / 2, gross: punkte.filter(p => p.gross).length };
  }, [punkte]);
  const geister = useMemo(() => antwort?.geister ?? [], [antwort]);
  const akzent = VISION[modus].akzent;
  const knopf = { minHeight: 44, minWidth: 44, padding: '0 16px', borderRadius: 999, fontFamily: 'inherit', fontSize: 14, fontWeight: 650, cursor: 'pointer' } as const;

  return (
    <section className="vision-brain" aria-label="Brain" data-licht-ziel="an" style={{ display: 'grid', gap: 12, padding: '8px 4px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Erklaert erklaerung="manni.brain" name="Brain">
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: FARBE.ink }}>Brain</h1>
        </Erklaert>
        {/* Antwort zuerst: was drin ist, in Zahlen — und was der Deckel weglässt, sichtbar. */}
        <div role="status" style={{ flex: '1 1 260px', fontSize: 14, color: FARBE.inkDim }}>
          {antwort?.ok ? <>
            {zahl(lage.notizen)} {lage.notizen === 1 ? 'Notiz' : 'Notizen'} aus Obsidian · {zahl(lage.datensaetze)} Datensätze · {zahl(lage.verbindungen)} Verbindungen
            {antwort.gekuerzt ? <span style={{ color: FARBE.achtung }}> · +{zahl(antwort.gekuerzt)} ältere nicht gezeigt</span> : null}
            {antwort.linksGekuerzt ? <span style={{ color: FARBE.achtung }}> · +{zahl(antwort.linksGekuerzt)} {antwort.linksGekuerzt === 1 ? 'Verbindung' : 'Verbindungen'} an sehr dicht verlinkten Einträgen nicht gezeigt</span> : null}
            {geister.length ? <> · {zahl(geister.length)} {geister.length === 1 ? 'fehlende Notiz' : 'fehlende Notizen'} (blass)</> : null}
            {antwort.geisterGekuerzt ? <span style={{ color: FARBE.achtung }}> · +{zahl(antwort.geisterGekuerzt)} weitere fehlende nicht gezeigt</span> : null}
            {lage.gross ? <span style={{ color: FARBE.achtung }}> · {zahl(lage.gross)} {lage.gross === 1 ? 'große Notiz' : 'große Notizen'} ohne ausgewertete Verbindungen</span> : null}
            {antwort.grossUngelesen ? <span style={{ color: FARBE.achtung }}> · {zahl(antwort.grossUngelesen)} {antwort.grossUngelesen === 1 ? 'Notiz' : 'Notizen'} zu groß zum Lesen</span> : null}
            {antwort.tagsGekuerzt ? <span style={{ color: FARBE.achtung }}> · +{zahl(antwort.tagsGekuerzt)} Stichworte nicht gezeigt</span> : null}
          </> : antwort ? null : 'Lädt …'}
        </div>
        <Erklaert erklaerung="manni.brainDarstellung" name="Darstellung">
          <span role="group" aria-label="Darstellung" style={{ display: 'inline-flex', gap: 2, padding: 3, borderRadius: 999, border: `1px solid ${VISION.rand}`, background: VISION.hauch }}>
            {DARSTELLUNGEN.map(d => (
              <button key={d} type="button" aria-pressed={darstellung === d} onClick={() => waehle(d)}
                style={{ ...knopf, border: `1px solid ${darstellung === d ? `${akzent}80` : 'transparent'}`, background: darstellung === d ? `${akzent}24` : 'transparent', color: darstellung === d ? akzent : FARBE.inkDim }}>
                {DARSTELLUNG_NAME[d]}
              </button>
            ))}
          </span>
        </Erklaert>
        <button type="button" onClick={zurueck} aria-label="Brain schließen (Esc)" title="Zurück zu Vision Control (Esc)"
          style={{ ...knopf, padding: 0, border: `1px solid ${VISION.rand}`, background: VISION.hauch, color: FARBE.ink }}>✕</button>
      </div>

      {antwort && !antwort.ok ? <Leer symbol="◌">{antwort.fehler ?? 'Das Brain konnte nicht geladen werden.'}</Leer>
        : antwort && punkte.length === 0 ? <Leer symbol="◌">{modus === 'privat' ? 'Im Modus Privat liegen noch keine Notizen oder Einträge.' : 'Im Brain liegen noch keine Notizen oder Einträge.'}</Leer>
        : darstellung === 'system'
          ? (antwort ? <BrainSystem punkte={punkte} aktiv={antwort.aktiv ?? []} modus={modus} oeffnen={oeffnen} fragen={fragen} hoehe="min(760px, calc(100vh - 200px))" /> : <div className="manni-skelett" style={{ height: 'min(760px, calc(100vh - 200px))', borderRadius: 18 }} aria-hidden />)
        : darstellung === 'netz'
          ? (antwort ? <BrainNetz punkte={punkte} geister={geister} modus={modus} oeffnen={oeffnen} fragen={fragen} /> : <div className="manni-skelett" style={{ height: 'min(720px, calc(100vh - 220px))', borderRadius: 18 }} aria-hidden />)
          : <BrainKugel oeffnen={oeffnen} space={modus} hoehe="min(720px, calc(100vh - 220px))" />}

      {darstellung !== 'system' && <p style={{ margin: 0, fontSize: 13, color: FARBE.inkLeise }}>
        Zeigen hebt die Verbindungen hervor · Klick öffnet auf der Bühne · Ziehen verschiebt, Mausrad zoomt · Frag {ASSISTENT_NAME} links, was womit zusammenhängt.
      </p>}
      {antwort?.ok && punkte.length > 0 && <WasSeheIch>{WAS_SEHE_ICH[darstellung]}</WasSeheIch>}
    </section>
  );
}
