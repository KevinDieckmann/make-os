'use client';

// ─── Vision Control › rechts: „Laufende Aufträge“ (18.12., Punkt 6) ────────────────────────────────────────────────────────────────────
// Größere Aufträge gibt Manni an einen Head — hier steht je Auftrag der Plan in Schritten: was fertig ist, was läuft, was auf dein Ja wartet.
// Nach einer Unterbrechung geht es mit „Weitermachen“ an derselben Stelle weiter (vorhandene Aktion `neu-starten`, der Thread trägt den Stand).
// Die Liste rechnet nichts: alles kommt fertig vom Server (`GET /api/manni/laufend`, nur Business, nur eigene Aufträge). Ohne Aufträge und ohne
// eigene Regeln bleibt der Abschnitt weg (ruhig). Eigene Regeln werden hier nur gezählt — verwaltet werden sie im Agenten-Bereich.

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Erklaert, Hinweis, Knopf } from '../ui';
import { BEDEUTUNG_FARBE, FARBE } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { titelStil, useSichtbarLaden } from './Freigaben';
import type { AuftraegeAntwort } from '@/lib/manni/auftraege-anzeige-server';
import type { AuftragAnzeige, SchrittStatus } from '@/lib/manni/auftraege-anzeige';

type Zeile = AuftraegeAntwort['auftraege'][number];

const SCHRITT: Record<SchrittStatus, { zeichen: string; wort: string; farbe: string }> = {
  fertig: { zeichen: '✓', wort: 'fertig', farbe: BEDEUTUNG_FARBE.gut },
  laeuft: { zeichen: '●', wort: 'läuft', farbe: BEDEUTUNG_FARBE.info },
  wartet: { zeichen: '◐', wort: 'wartet', farbe: BEDEUTUNG_FARBE.achtung },
  offen: { zeichen: '○', wort: 'offen', farbe: FARBE.inkLeise },
  fehler: { zeichen: '!', wort: 'nicht fertig', farbe: BEDEUTUNG_FARBE.kritisch },
};

function standWort(a: AuftragAnzeige): { wort: string; farbe: string } {
  if (a.status === 'fertig') return { wort: 'fertig', farbe: BEDEUTUNG_FARBE.gut };
  if (a.status === 'unterbrochen') return { wort: 'unterbrochen', farbe: BEDEUTUNG_FARBE.kritisch };
  if (a.status === 'wartet') return { wort: a.wartetAuf === 'ja' ? 'wartet auf dein Ja' : a.wartetAuf === 'antwort' ? 'wartet auf deine Antwort' : 'wartet', farbe: BEDEUTUNG_FARBE.achtung };
  return { wort: 'läuft', farbe: BEDEUTUNG_FARBE.info };
}

function Auftrag({ a, offen, neuLaden }: { a: Zeile; offen: boolean; neuLaden: () => void }) {
  const [meldung, setMeldung] = useState<string | null>(null);
  const stand = standWort(a);
  const weiter = async () => {
    setMeldung(null);
    const r = await fetch('/api/agenten/laeufe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'neu-starten', laufId: a.weiter }) })
      .then(async x => ({ ok: x.ok, d: await x.json().catch(() => ({})) as { fehler?: string; error?: string } }))
      .catch(() => ({ ok: false, d: { fehler: 'Nicht erreichbar.' } as { fehler?: string; error?: string } }));
    if (!r.ok) setMeldung(r.d.fehler ?? r.d.error ?? 'Das ging gerade nicht.');
    neuLaden();
  };
  return (
    <details open={offen} style={{ borderTop: `1px solid ${FARBE.linieWeich}` }}>
      <summary style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, cursor: 'pointer', listStyle: 'none' }}>
        <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: stand.farbe, flex: '0 0 auto' }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: FARBE.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.titel}</span>
        <span style={{ fontSize: 13, color: FARBE.inkDim, flex: '0 0 auto' }}>{a.fertig} von {a.gesamt} Schritten</span>
      </summary>
      <div style={{ padding: '0 0 10px 16px', display: 'grid', gap: 6 }}>
        <div style={{ fontSize: 13, color: stand.farbe }}>{a.head} · {stand.wort}</div>
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4 }}>
          {a.schritte.map(s => {
            const z = SCHRITT[s.status];
            return (
              <li key={s.id} style={{ display: 'flex', gap: 8, fontSize: 13, color: s.status === 'offen' ? FARBE.inkLeise : FARBE.ink }}>
                <span aria-hidden style={{ color: z.farbe, width: 14, flex: '0 0 auto', textAlign: 'center' }}>{z.zeichen}</span>
                <span style={{ flex: 1, minWidth: 0 }}>{s.titel}<span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}> — {z.wort}</span></span>
              </li>
            );
          })}
        </ol>
        {a.hinweis && <p style={{ fontSize: 13, color: FARBE.inkDim, margin: 0 }}>{a.hinweis}</p>}
        {a.wartetAuf === 'ja' && <p style={{ fontSize: 13, color: FARBE.inkDim, margin: 0 }}>Der Plan liegt als Karte unter „Freigaben“ — erst dein Ja startet die Mitarbeiter.</p>}
        {meldung && <Hinweis art="kritisch">{meldung}</Hinweis>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {a.weiter && <Knopf leise onClick={async () => { await weiter(); }}>Weitermachen</Knopf>}
          <Link href={a.link} style={{ fontSize: 13, color: FARBE.inkDim, display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>{a.wartetAuf === 'antwort' ? 'Frage beantworten' : 'Verlauf öffnen'}</Link>
        </div>
      </div>
    </details>
  );
}

/** Abschnitt der rechten Spalte — je Modus (18.12.: `space` = Modus von Vision Control, der Server filtert); lädt beim Öffnen, beim Zurückkommen und jede Minute (nur im sichtbaren Tab). */
export function Auftraege({ space = 'business' }: { space?: 'privat' | 'business' }) {
  const [daten, setDaten] = useState<AuftraegeAntwort | null>(null);
  const [fehler, setFehler] = useState(false);
  const laden = useCallback(() => {
    fetch(`/api/manni/laufend?space=${space}`)
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<AuftraegeAntwort>; })
      .then(d => { setDaten({ auftraege: Array.isArray(d.auftraege) ? d.auftraege : [], weitere: Number(d.weitere) || 0, regeln: d.regeln ?? { anzahl: 0, aktiv: 0, grenze: 0 } }); setFehler(false); })
      .catch(() => setFehler(true));
  }, [space]);
  useSichtbarLaden(laden, 60_000);

  // Ruhig: ohne Aufträge und ohne Regeln kein Abschnitt; ein Ladefehler zeigt sich nur, wenn vorher etwas da war.
  if (!daten) return null;
  const leer = !daten.auftraege.length && !daten.regeln.anzahl;
  if (leer) return null;
  const ersterOffen = daten.auftraege.findIndex(a => a.status !== 'fertig');
  return (
    <section style={{ padding: 16, borderBottom: `1px solid ${FARBE.linieWeich}`, maxHeight: '38vh', overflowY: 'auto' }} aria-label="Laufende Aufträge">
      <Erklaert erklaerung="manni.laufendeAuftraege" name="Laufende Aufträge"><h2 style={titelStil}>Laufende Aufträge</h2></Erklaert>
      {fehler && <p style={{ fontSize: 13, color: FARBE.inkDim, margin: '8px 0 0' }}>Stand gerade nicht erreichbar — gezeigt ist der letzte.</p>}
      <div style={{ marginTop: 8 }}>
        {daten.auftraege.map((a, i) => <Auftrag key={a.id} a={a} offen={i === ersterOffen} neuLaden={laden} />)}
        {daten.weitere > 0 && <p style={{ fontSize: 13, color: FARBE.inkDim, margin: '8px 0 0' }}>… und {daten.weitere} weitere im <Link href={WEG.agenten()} style={{ color: 'inherit' }}>Agenten-Bereich</Link>.</p>}
      </div>
      {daten.regeln.anzahl > 0 && (
        <p style={{ fontSize: 13, color: FARBE.inkDim, margin: '10px 0 0' }}>
          {daten.regeln.anzahl === 1 ? 'Eine eigene Regel' : `${daten.regeln.anzahl} eigene Regeln`} ({daten.regeln.aktiv} aktiv) —{' '}
          <Link href={WEG.agenten()} style={{ color: 'inherit', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>pausieren oder löschen</Link>
        </p>
      )}
    </section>
  );
}
