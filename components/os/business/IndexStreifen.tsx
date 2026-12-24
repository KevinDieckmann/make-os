'use client';

// ─── Business-Index auf den Fachseiten (25.09.) ─────────────────────────────
// Kevin: „tiefer verankern“. Zahlen, Markttraktion und Mandate zeigen die
// Kennzahlen des Index, die zu ihnen gehören — dieselbe Zahl wie im Cockpit
// (eine Wahrheit), ein Klick öffnet sie dort mit Formel, Quelle und Verlauf.
// Seit 21.10. (zwei Scores): der Business-Index IST der Business-Score — Kopf und Kacheln führen auf /os/score?space=business. Unter Finanzen
// (`saeule="fh"`) steht im Kopf nur die Finanzielle Gesundheit, nie die Zahl des ganzen Scores.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FARBE as C, SCHRIFT, TYP, WERKZEUG_STIL } from '@/lib/make-one/design';
import { Karte, Ueberschrift, LEUCHT } from '../ui';
import { AMPEL_FARBE, scoreFarbe } from './teile';
import type { BusinessIndex, KennzahlStand } from '@/lib/business/index';
import { WEG } from '@/lib/wege';
import { indexStatus } from '@/lib/kennzahlen/kern';

/** Welche Kennzahlen eine Fachseite zeigt. */
export const STREIFEN = {
  zahlen: ['liquiditaet', 'runway', 'deckung13', 'ueberfaellig', 'dso', 'kostenquote', 'plan_ist', 'kapitaldienst'],
  markttraktion: ['traktion', 'run_rate', 'pipeline', 'win_rate', 'sales_cycle', 'cac'],
  mandate: ['konzentration', 'churn', 'nrr', 'ueberfaellig', 'dso'],
} as const;

export function IndexStreifen({ ids, titel = 'Business-Score', i = 0, saeule }: { ids: readonly string[]; titel?: string; i?: number; saeule?: string }) {
  const [bi, setBi] = useState<BusinessIndex | null>(null);
  const [kein, setKein] = useState(false);
  useEffect(() => {
    fetch('/api/business?scope=gesamt&kompakt=1', { cache: 'no-store' }).then(r => r.json())
      .then(d => { if (d.ok) setBi(d.bi); else setKein(true); }).catch(() => setKein(true));
  }, []);
  if (kein) return null; // kein Zugang (anderer Haushalt) oder nicht erreichbar — die Seite bleibt, wie sie war
  const alle = bi?.saeulen.flatMap(s => s.kennzahlen) ?? [];
  const liste = ids.map(id => alle.find(k => k.id === id)).filter((k): k is KennzahlStand => !!k);
  // Unter Finanzen nur die Zahl der Säule (21.10.) — sonst der Business-Score.
  const s = saeule ? bi?.saeulen.find(x => x.id === saeule) ?? null : null;
  const zahl = saeule ? (s && !s.zuDuenn ? s.score : null) : bi?.index ?? null;
  const farbe = scoreFarbe(zahl);
  return (
    <Karte i={i}>
      <Ueberschrift farbe={farbe} rechts={<Link href={WEG.score('business')} style={{ color: C.inkLeise, textDecoration: 'none' }}>Business-Score ›</Link>}>
        {titel}{zahl != null && <span style={{ color: C.ink, marginLeft: 6, letterSpacing: 0 }}>{zahl}</span>}{bi && !saeule && <span title={indexStatus(bi).satz} style={{ color: C.inkLeise, fontWeight: 600, letterSpacing: 0, textTransform: 'none', marginLeft: 6 }}>{indexStatus(bi).titel}</span>}
      </Ueberschrift>
      {/* 11.10.: 140 px Mindestbreite — am Handy zwei Kacheln je Zeile statt fünf Zeilen untereinander. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 140px), 1fr))', gap: 8 }}>
        {(bi ? liste : ids.map(id => ({ id }))).map((x: KennzahlStand | { id: string }) => {
          // Solange geladen wird: dieselben Kacheln, leer — nichts springt.
          const k = 'label' in x ? (x as KennzahlStand) : null;
          const f = k ? AMPEL_FARBE[k.ampel] : C.inkLeise;
          return (
            <Link key={x.id} href={WEG.score('business', { k: x.id })} className="fassbar" title={k ? `${k.label}: ${k.quelle}` : undefined}
              style={{ display: 'grid', gap: 3, padding: '9px 11px', borderRadius: 12, textDecoration: 'none', minWidth: 0,
                background: k?.gemessen ? (WERKZEUG_STIL ? 'rgba(255,255,255,.035)' : `color-mix(in srgb, ${f} 7%, ${C.flaecheHoch})`) : 'rgba(255,255,255,.025)', border: `1px solid ${k?.gemessen ? (WERKZEUG_STIL ? 'rgba(255,255,255,.08)' : `${f}33`) : 'rgba(255,255,255,.07)'}` }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: TYP.bedien, fontWeight: 600, color: C.inkDim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {/* Eigene Spanne für die Ellipse (16.10., Abnahme 2 · C2): Text direkt im Flex-Kasten wurde ohne „…“ abgeschnitten („Kundenkonzentra“). */}
                <span aria-hidden style={{ width: 7, height: 7, borderRadius: '50%', background: f, flex: '0 0 auto' }} /><span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k ? k.label : '…'}</span>
              </span>
              <span style={{ fontFamily: SCHRIFT.display, fontSize: TYP.body, fontWeight: 700, color: k?.gemessen ? (k.ampel === 'gruen' ? C.ink : f) : C.inkLeise, fontVariantNumeric: 'tabular-nums', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {k ? (k.gemessen ? k.anzeige : 'fehlt') : '—'}
              </span>
            </Link>
          );
        })}
      </div>
      {bi && !saeule && indexStatus(bi).vorlaeufig && <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginTop: 8 }}>{indexStatus(bi).satz}</div>}
      {bi && liste.some(k => !k.gemessen) && <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginTop: 8 }}>„fehlt“ = Messlücke — im Business-Score steht je Kennzahl, wie ihr sie schließt.</div>}
      {bi && liste.some(k => k.ampel === 'rot') && <div style={{ fontSize: TYP.bedien, color: LEUCHT.kritisch, marginTop: 4 }}>Rot: {liste.filter(k => k.ampel === 'rot').map(k => k.label).join(', ')}</div>}
    </Karte>
  );
}
