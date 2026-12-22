'use client';

// ─── Manni zeigt statt erzählt (22.12., A3) — EIN kleines Bild unter einer Antwort ───────────────────────────────────────────────────
// Zeichnet nur: Anteile, Wörter, Wege und den Satz „Was sehe ich?“ liefert lib/manni/antwort-bild.ts (rein, getestet). Höchstens eine Karte je
// Antwort, ruhig (Glas, Akzent des Modus), jede Zahl mit ihrem Wort, Rot nur für rote Deals. Ein Klick öffnet die passende Ansicht (WEG) über
// `oeffnen` des Docks (am Handy als Blatt über `buehneOeffnen`). Bewegung nur über opacity (Klasse `manni-schritt` gleitet schon herein).

import type { CSSProperties } from 'react';
import { BEDEUTUNG_FARBE, FARBE, ECKE, AKZENT_MODUS, toenung } from '@/lib/make-one/design';
import {
  bildSatz, bildTitel, bildZiel, trichterZeilen, ampelZeilen, zielTeile, zeitstrahlSaeulen, vergleichTeile,
  type AntwortBild, type AmpelBild, type TrichterBild, type ZielBild, type ZeitstrahlBild, type VergleichBild, type Ton,
} from '@/lib/manni/antwort-bild';

const TON: Record<Ton, string> = { gut: BEDEUTUNG_FARBE.gut, achtung: BEDEUTUNG_FARBE.achtung, neutral: FARBE.inkDim };
const AMPEL: Record<'rot' | 'gelb' | 'gruen', string> = { rot: BEDEUTUNG_FARBE.kritisch, gelb: BEDEUTUNG_FARBE.achtung, gruen: BEDEUTUNG_FARBE.gut };
const zahlStil: CSSProperties = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
const spur: CSSProperties = { position: 'relative', height: 10, borderRadius: 5, background: toenung(FARBE.ink, 7), overflow: 'hidden' };
const pct = (a: number) => `${Math.round(a * 1000) / 10}%`;

function Trichter({ b }: { b: TrichterBild }) {
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {trichterZeilen(b).map(z => (
        <div key={z.stufe} style={{ display: 'grid', gridTemplateColumns: 'minmax(72px, 96px) 1fr auto', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <span style={{ color: FARBE.inkDim }}>{z.wort}</span>
          <span aria-hidden style={{ display: 'flex', justifyContent: 'center', height: 14 }}>
            <span style={{ width: pct(z.anteil), height: '100%', borderRadius: 4, background: `linear-gradient(90deg, ${toenung(AKZENT_MODUS, 55)}, ${toenung(AKZENT_MODUS, 85)})` }} />
          </span>
          <span style={{ ...zahlStil, color: FARBE.ink }}>{z.text}</span>
        </div>
      ))}
    </div>
  );
}

function AmpelListe({ b, oeffnen }: { b: AmpelBild; oeffnen: (href: string) => void }) {
  return (
    <div style={{ display: 'grid', gap: 2 }}>
      <div style={{ display: 'flex', gap: 12, fontSize: 13, marginBottom: 2 }}>
        <span style={{ color: b.zaehler.rot ? AMPEL.rot : FARBE.inkDim }}>● {b.zaehler.rot} rot</span>
        <span style={{ color: b.zaehler.gelb ? AMPEL.gelb : FARBE.inkDim }}>● {b.zaehler.gelb} gelb</span>
      </div>
      {ampelZeilen(b).map(z => (
        <button key={z.id} type="button" onClick={() => oeffnen(bildZiel(b, z.id).href)} aria-label={`Deal öffnen: ${z.wort}, ${z.text}`}
          style={{ display: 'grid', gridTemplateColumns: '10px 1fr minmax(60px, 34%) auto', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 4px', border: 'none', background: 'transparent', color: FARBE.ink, cursor: 'pointer', textAlign: 'left', fontSize: 13, borderRadius: 8 }}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: AMPEL[z.ampel] }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{z.wort}</span>
          <span aria-hidden style={spur}><span style={{ position: 'absolute', inset: 0, width: pct(z.anteil), borderRadius: 5, background: toenung(AMPEL[z.ampel], 70) }} /></span>
          <span style={{ ...zahlStil, color: FARBE.inkDim }}>{z.text}</span>
        </button>
      ))}
      {b.weitere > 0 && <span style={{ fontSize: 13, color: FARBE.inkLeise, paddingLeft: 22 }}>und {b.weitere} weitere</span>}
    </div>
  );
}

function ZielBalken({ b }: { b: ZielBild }) {
  const t = zielTeile(b);
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div aria-hidden style={{ ...spur, height: 16, borderRadius: 8, overflow: 'visible' }}>
        <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pct(t.gewonnen), borderRadius: '8px 0 0 8px', background: toenung(BEDEUTUNG_FARBE.gut, 80) }} />
        <span style={{ position: 'absolute', left: pct(t.gewonnen), top: 0, bottom: 0, width: pct(t.offen), background: toenung(AKZENT_MODUS, 55) }} />
        <span title="bester Fall" style={{ position: 'absolute', left: pct(t.best), top: 2, bottom: 2, width: 2, background: toenung(FARBE.ink, 35) }} />
        {t.ziel !== null && <span title="Ziel" style={{ position: 'absolute', left: pct(t.ziel), top: -4, bottom: -4, width: 2, borderRadius: 1, background: FARBE.ink }} />}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 13, color: FARBE.inkDim }}>
        {t.zeilen.map(z => <span key={z.wort}><b style={{ ...zahlStil, color: FARBE.ink, fontWeight: 600 }}>{z.text}</b> {z.wort}</span>)}
        <span style={{ color: TON[t.ton], marginLeft: 'auto' }}>{t.urteil}</span>
      </div>
    </div>
  );
}

function Zeitstrahl({ b }: { b: ZeitstrahlBild }) {
  const s = zeitstrahlSaeulen(b);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${s.length}, minmax(0, 1fr))`, gap: 4, alignItems: 'end' }}>
      {s.map(t => (
        <div key={t.tag} title={`${t.wt} ${t.datum}: ${t.text}`} style={{ display: 'grid', gap: 3, justifyItems: 'center', fontSize: 12, color: t.heute ? FARBE.ink : FARBE.inkLeise }}>
          <span aria-hidden style={{ position: 'relative', width: '62%', maxWidth: 18, height: 54, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', borderBottom: `1px solid ${FARBE.linie}` }}>
            {t.belegt > 0 && <span style={{ height: pct(t.belegt), borderRadius: '3px 3px 0 0', background: toenung(FARBE.ink, 18) }} />}
            {t.anteil > 0 && <span style={{ height: pct(t.anteil), borderRadius: t.belegt ? 0 : '3px 3px 0 0', background: toenung(AKZENT_MODUS, 80) }} />}
          </span>
          <span>{t.wt}</span>
        </div>
      ))}
    </div>
  );
}

function Vergleich({ b }: { b: VergleichBild }) {
  const t = vergleichTeile(b);
  const zeile = (wort: string, a: number, text: string, farbe: string) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(84px, 110px) 1fr auto', alignItems: 'center', gap: 8, fontSize: 13 }}>
      <span style={{ color: FARBE.inkDim }}>{wort}</span>
      <span aria-hidden style={spur}><span style={{ position: 'absolute', inset: 0, width: pct(a), borderRadius: 5, background: farbe }} /></span>
      <span style={{ ...zahlStil, color: FARBE.ink }}>{text}</span>
    </div>
  );
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {zeile(t.wann, t.vorher, t.vorherText, toenung(FARBE.ink, 25))}
      {zeile('heute', t.jetzt, t.jetztText, toenung(AKZENT_MODUS, 80))}
      <span style={{ fontSize: 13, color: TON[t.ton] }}>{t.richtung === 'auf' ? '↗' : t.richtung === 'ab' ? '↘' : '→'} {t.delta}</span>
    </div>
  );
}

/** Die Karte: Überschrift + Öffnen, das Bild, „Was sehe ich?“. Ein Bild = eine Karte. */
export function AntwortBildKarte({ bild, oeffnen }: { bild: AntwortBild; oeffnen: (href: string) => void }) {
  const ziel = bildZiel(bild);
  const satz = bildSatz(bild);
  return (
    <figure data-manni="antwort-bild" data-art={bild.art} className="manni-schritt" aria-label={`${bildTitel(bild)}. ${satz}`}
      style={{ margin: '8px 0 2px', padding: '10px 12px 10px', borderRadius: ECKE.flach, border: `1px solid ${FARBE.linieWeich}`, background: toenung(FARBE.flaecheHoch, 70), maxWidth: 520 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', color: FARBE.inkDim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{bildTitel(bild)}</span>
        <button type="button" onClick={() => oeffnen(ziel.href)}
          style={{ marginLeft: 'auto', minHeight: 44, padding: '0 10px', border: 'none', background: 'transparent', color: AKZENT_MODUS, cursor: 'pointer', fontSize: 13, whiteSpace: 'nowrap' }}>↗ {ziel.titel}</button>
      </div>
      {bild.art === 'trichter' && <Trichter b={bild} />}
      {bild.art === 'ampel' && <AmpelListe b={bild} oeffnen={oeffnen} />}
      {bild.art === 'ziel' && <ZielBalken b={bild} />}
      {bild.art === 'zeitstrahl' && <Zeitstrahl b={bild} />}
      {bild.art === 'vergleich' && <Vergleich b={bild} />}
      <figcaption style={{ marginTop: 8, fontSize: 13, lineHeight: 1.45, color: FARBE.inkLeise }}><b style={{ color: FARBE.inkDim, fontWeight: 600 }}>Was sehe ich?</b> {satz}</figcaption>
    </figure>
  );
}
