'use client';

// ─── Einstellungen › Erde — Vorführung der Welt-Ansicht (18.12.2026 · Vision Control F3a) ─────────────────────────
// Zum Ansehen und Abnehmen der Komponente `Erde`: große Fläche, Knöpfe fahren die Kamera zu einer Gegend, Orte pulsieren, zwei Bögen
// laufen, die Namen hängen über `beiOrt` an den Orten. Alles hier ist Geografie aus dem neutralen Verzeichnis (orte.ts) — keine Daten
// der Instanz, keine Personen, keine Firmen.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FARBE as C, TYP, ECKE, RAND, WELT } from '@/lib/make-one/design';
import { Seite, Karte, Ueberschrift, Segmente, Hinweis } from '../ui';
import { Erde } from './Erde';
import type { ErdeMotor } from './erde-motor';
import { blickAuf, type Qualitaet } from '@/lib/welt/geo';
import { WELT_GEGENDEN, ortKoordinate, weltGegend, weltOrt } from '@/lib/welt/orte';

type GegendId = 'welt' | 'europa' | 'dach' | 'nordamerika' | 'asien';
const KNOEPFE: { id: GegendId; label: string }[] = [
  { id: 'europa', label: 'Europa' }, { id: 'dach', label: 'DACH' }, { id: 'nordamerika', label: 'Nordamerika' }, { id: 'asien', label: 'Asien' }, { id: 'welt', label: 'Welt' },
];
/** Was je Gegend gezeigt wird: Orte (aus dem Verzeichnis) und zwei Bögen — reine Vorführung. */
const BILD: Record<GegendId, { orte: string[]; boegen: [string, string, ('achtung')?][] }> = {
  welt: { orte: ['frankfurt', 'new-york', 'tokio', 'sao-paulo', 'nairobi', 'sydney'], boegen: [['frankfurt', 'new-york'], ['frankfurt', 'tokio']] },
  europa: { orte: ['berlin', 'frankfurt', 'london', 'paris', 'madrid', 'stockholm', 'istanbul'], boegen: [['berlin', 'london'], ['frankfurt', 'istanbul']] },
  dach: { orte: ['berlin', 'hamburg', 'frankfurt', 'muenchen', 'wien', 'zuerich'], boegen: [['berlin', 'muenchen'], ['frankfurt', 'wien']] },
  nordamerika: { orte: ['new-york', 'washington', 'chicago', 'san-francisco', 'austin', 'toronto'], boegen: [['washington', 'san-francisco'], ['new-york', 'austin']] },
  asien: { orte: ['shenzhen', 'seoul', 'tokio', 'singapur', 'delhi', 'dubai'], boegen: [['shenzhen', 'seoul'], ['singapur', 'delhi', 'achtung']] },
};
const SCHAERFE: { id: Qualitaet; label: string }[] = [{ id: 'auto', label: 'Automatisch' }, { id: '2k', label: '2K' }, { id: '4k', label: '4K' }, { id: '8k', label: '8K' }];
const LICHT: { id: 'tag' | 'nacht'; label: string }[] = [{ id: 'tag', label: 'Tagseite' }, { id: 'nacht', label: 'Nachtseite' }];
/** Sonne hinter der Kugel, leicht seitlich: vorn liegt die Nacht, am Rand dämmert es. */
const SONNE_NACHT: [number, number, number] = [0.55, 0.25, -0.8];

export function WeltVorfuehrung() {
  const rahmen = useRef<HTMLDivElement>(null);
  const schilder = useRef(new Map<string, HTMLSpanElement>());
  const motor = useRef<ErdeMotor | null>(null);
  const [flaeche, setFlaeche] = useState({ breite: 960, hoehe: 600 });
  const [gegend, setGegend] = useState<GegendId>('europa');
  const [schaerfe, setSchaerfe] = useState<Qualitaet>('auto');
  const [licht, setLicht] = useState<'tag' | 'nacht'>('tag');
  const [mess, setMess] = useState('');

  useEffect(() => {
    const el = rahmen.current;
    if (!el) return;
    const messe = () => { const r = el.getBoundingClientRect(); setFlaeche(f => (Math.abs(f.breite - r.width) < 1 && Math.abs(f.hoehe - r.height) < 1 ? f : { breite: r.width, hoehe: r.height })); };
    messe();
    const ro = new ResizeObserver(messe);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const t = window.setInterval(() => { const m = motor.current?.messung(); setMess(m ? `Bildstufe ${m.stufe ?? '…'} · Puffer ${m.puffer.replace('x', ' × ')} · WebGL ${m.webgl}` : ''); }, 1000);
    return () => window.clearInterval(t);
  }, []);

  const g = weltGegend(gegend) ?? WELT_GEGENDEN[0];
  const blick = useMemo(() => blickAuf([g.lat, g.lon], flaeche, g.weite, 0.86), [g, flaeche]);
  const orte = useMemo(() => BILD[gegend].orte.map(id => { const o = weltOrt(id)!; return { id, lat: o.lat, lon: o.lon, puls: true }; }), [gegend]);
  const boegen = useMemo(() => BILD[gegend].boegen.map(([a, b, ton]) => ({ von: [...ortKoordinate(a)] as [number, number], nach: [...ortKoordinate(b)] as [number, number], ...(ton ? { ton } : {}) })), [gegend]);
  // Die Namen folgen den Orten im Takt des Motors — ohne React-Zustand je Bild.
  const beiOrt = useCallback((o: Record<string, { x: number; y: number; vorne: boolean }>) => {
    schilder.current.forEach((el, id) => {
      const p = o[id];
      el.style.opacity = p?.vorne ? '1' : '0';
      if (p) el.style.transform = `translate(${Math.round(p.x + 10)}px, ${Math.round(p.y - 9)}px)`;
    });
  }, []);

  return (
    <Seite titel="Erde" unter="Vorführung der Welt-Ansicht — die Fläche, auf der Vision Control die Lage zeigt.">
      <Karte i={0}>
        <Ueberschrift>Blick</Ueberschrift>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <Segmente<GegendId> umbrechen liste={KNOEPFE} aktiv={gegend} onWahl={setGegend} />
          <Segmente<'tag' | 'nacht'> liste={LICHT} aktiv={licht} onWahl={setLicht} />
          <Segmente<Qualitaet> umbrechen liste={SCHAERFE} aktiv={schaerfe} onWahl={setSchaerfe} />
        </div>
        <div ref={rahmen} style={{ position: 'relative', marginTop: 16, height: 'min(72vh, 900px)', minHeight: 360, borderRadius: ECKE.karte, overflow: 'hidden', border: `1px solid ${RAND.flaeche}`, background: WELT.rueckfallRand }}>
          <Erde blick={blick} orte={orte} boegen={boegen} netz qualitaet={schaerfe} beiOrt={beiOrt} onMotor={m => { motor.current = m; }} sonne={licht === 'nacht' ? SONNE_NACHT : undefined}
            ariaLabel={`Die Erde, Blick auf ${g.name}`} style={{ position: 'absolute', inset: 0 }} />
          {orte.map(o => (
            <span key={o.id} ref={el => { if (el) schilder.current.set(o.id, el); else schilder.current.delete(o.id); }}
              style={{ position: 'absolute', left: 0, top: 0, opacity: 0, transition: 'opacity .3s', pointerEvents: 'none', fontSize: TYP.bedien, color: C.ink, textShadow: `0 1px 6px ${WELT.rueckfallRand}`, whiteSpace: 'nowrap' }}>
              {weltOrt(o.id)?.name}
            </span>
          ))}
        </div>
        <p style={{ fontSize: TYP.bedien, color: C.inkDim, margin: '10px 0 0' }} aria-live="off">{mess || 'Die Erde wird geladen …'}</p>
      </Karte>
      <Hinweis art="info" titel="Was sehe ich?">
        Die Erde aus Satellitenbildern: links die Tagseite, im Schatten leuchten die Städte, darüber ziehen berechnete Wolken. Die Punkte sind Orte, die
        Linien Verbindungen — hier nur Beispiele aus einem neutralen Verzeichnis großer Städte. Die Knöpfe fahren die Kamera zu einer Gegend;
        „Automatisch“ lädt das Bild so scharf, wie dieser Bildschirm es zeigen kann (erst klein, dann scharf nach).
      </Hinweis>
    </Seite>
  );
}
