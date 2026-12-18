'use client';

// ─── Vision Control › Schritt-Leiste unter der Bühne (18.12., Paket F3b; VISION_CONTROL_BAU.md › 1.4) ──────────────────────────────────
// „Jeder einzelne Schritt muss immer visualisiert werden.“ Die Leiste zeigt den Ablauf, der gerade vorn steht (der zuletzt bewegte laufende,
// `aktiverAblauf`), Schritt für Schritt — und zeichnet NUR, was der Server sagt (`useAblauf`, `/api/manni/ablauf?space=`). Sie schreibt nichts.
//   · Klick auf einen Schritt mit Ziel → der Server prüft und nennt die Adresse (`?id=&schritt=`), der Datensatz öffnet sich auf der Bühne.
//   · `wartet_ja` → zeigt auf die Karte unter „Wartet auf dich“ (oder öffnet die Freigaben). Das Ja selbst gibt es nur dort, per Klick.
//   · Der Schritt, der gerade läuft oder wartet, trägt `data-licht-ziel` — dorthin fließt der Lichtstrom von Manni.
// Kein Ablauf läuft → keine Leiste (nichts erfinden).

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMission } from './useMission';
import { useAblauf, ablaufAdresse } from './useAblauf';
import { buehneOeffnen, freigabeZeigen } from './buehne-oeffnen';
import { fortschritt, schrittBilder, schrittImFokus, type SchrittBild } from '@/lib/manni/huelle';
import { FARBE, VISION } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { Erklaert } from '../ui';

export function SchrittLeiste() {
  const { an, modus } = useMission();
  return an ? <SchrittLeisteInhalt modus={modus} /> : null;
}

function SchrittLeisteInhalt({ modus }: { modus: 'business' | 'privat' }) {
  const router = useRouter();
  const { aktiv } = useAblauf(modus);
  const [meldung, setMeldung] = useState('');
  if (!aktiv) return null;
  const bilder = schrittBilder(aktiv);
  const f = fortschritt(aktiv);
  const fokus = schrittImFokus(aktiv);
  const akzent = VISION[modus].akzent;

  const klicken = async (b: SchrittBild) => {
    setMeldung('');
    if (!b.klick) return;
    if (b.klick.art === 'freigabe') { freigabeZeigen(b.klick.vorschlagId, () => router.push(WEG.freigaben(undefined, modus))); return; }
    const q = new URLSearchParams({ id: aktiv.id, schritt: b.klick.schritt });
    const d = await fetch(`${ablaufAdresse(modus)}&${q.toString()}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null) as { ziel?: { href?: unknown; titel?: unknown } } | null;
    const href = typeof d?.ziel?.href === 'string' ? d.ziel.href : '';
    if (!href || !buehneOeffnen(router, href, typeof d?.ziel?.titel === 'string' ? d.ziel.titel : b.titel)) setMeldung('Das lässt sich gerade nicht öffnen — es ist in dieser Sicht nicht (mehr) da.');
  };

  return (
    <section className="vision-schritte" aria-label={`Ablauf: ${aktiv.titel}`}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <Erklaert erklaerung="manni.schritte" name="Schritte">
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 650, color: FARBE.ink }}>{aktiv.titel}</h2>
        </Erklaert>
        <span style={{ fontSize: 13, color: FARBE.inkDim }}>{f.fertig} von {f.gesamt} erledigt</span>
      </div>
      <ol className="vision-schritte-reihe">
        {bilder.map((b, i) => {
          const farbe = b.ton === 'fertig' || b.ton === 'aktiv' ? akzent : b.ton === 'ja' ? VISION.ja : b.ton === 'fehler' ? VISION.fehler : FARBE.inkLeise;
          const voll = b.ton === 'fertig';
          const inhalt = (
            <>
              <span className="vision-schritt-kreis" data-ton={b.ton} aria-hidden
                style={{ borderColor: farbe, background: voll ? farbe : 'transparent', color: voll ? FARBE.grund : farbe, ['--vision-ton' as string]: farbe }}>{b.zeichen}</span>
              <span style={{ display: 'grid', gap: 2, textAlign: 'left' }}>
                <span style={{ fontSize: 14, color: b.ton === 'leise' ? FARBE.inkDim : FARBE.ink, lineHeight: 1.3 }}>{b.titel}</span>
                {b.zusatz && <span style={{ fontSize: 12, color: b.ton === 'ja' ? VISION.ja : FARBE.inkLeise }}>{b.zusatz}</span>}
              </span>
            </>
          );
          return (
            <li key={b.id} className="vision-schritt" data-licht-ziel={b.id === fokus ? 'an' : undefined} aria-current={b.id === fokus ? 'step' : undefined}>
              {i < bilder.length - 1 && <span className="vision-schritt-linie" aria-hidden style={{ background: b.linieFertig ? akzent : VISION.linie }} />}
              {b.klick
                ? <button type="button" onClick={() => void klicken(b)} aria-label={`${b.vorlesen} — ${b.klick.art === 'freigabe' ? 'zur Freigabe' : 'auf der Bühne öffnen'}`} className="vision-schritt-knopf">{inhalt}</button>
                : <div className="vision-schritt-knopf"><span className="nur-vorleser">{b.vorlesen}</span><span aria-hidden style={{ display: 'contents' }}>{inhalt}</span></div>}
            </li>
          );
        })}
      </ol>
      {meldung && <p role="status" style={{ margin: '8px 0 0', fontSize: 13, color: FARBE.inkDim }}>{meldung}</p>}
    </section>
  );
}
