'use client';

// ─── Manni zeigt statt erzählt (22.12., A3) — EIN kleines Bild unter einer Antwort ───────────────────────────────────────────────────
// Zeichnet nur: Anteile, Wörter, Wege und den Satz „Was sehe ich?“ liefert lib/manni/antwort-bild.ts (rein, getestet). Höchstens eine Karte je
// Antwort, ruhig (Glas, Akzent des Modus), jede Zahl mit ihrem Wort, Rot nur für rote Deals. Ein Klick öffnet die passende Ansicht (WEG) über
// `oeffnen` des Docks (am Handy als Blatt über `buehneOeffnen`). Bewegung nur über opacity (Klasse `manni-schritt` gleitet schon herein).

import type { CSSProperties } from 'react';
import { BEDEUTUNG_FARBE, FARBE, ECKE, AKZENT_MODUS, toenung } from '@/lib/make-one/design';
import {
  bildSatz, bildTitel, bildZiel, trichterZeilen, ampelZeilen, zielTeile, zeitstrahlSaeulen, vergleichTeile,
  liquiditaetTeile, lastSaeulen, planZeilen, wegPunkte, euroMitVorzeichen, firmenZeilen,
  type AntwortBild, type AmpelBild, type TrichterBild, type ZielBild, type ZeitstrahlBild, type VergleichBild, type Ton,
  type LiquiditaetBild, type LastBild, type PlanBild, type WegBild, type FirmenBild,
} from '@/lib/manni/antwort-bild';
import { GesundheitBildInhalt } from './AntwortBildGesundheit';
import { LebenBildInhalt } from './AntwortBildLeben';
import { AusblickBildInhalt } from './AntwortBildAusblick';

const TON: Record<Ton, string> = { gut: BEDEUTUNG_FARBE.gut, achtung: BEDEUTUNG_FARBE.achtung, neutral: FARBE.inkDim };
/** 23.12.: dieselben Töne plus „kritisch“ (nur Engpass unter null, zu viel, überfällig). */
const TON4: Record<'gut' | 'achtung' | 'kritisch' | 'neutral', string> = { ...TON, kritisch: BEDEUTUNG_FARBE.kritisch };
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

// ── 23.12. (Planen per Stimme): Liquidität, Last, Plan, Weg ─────────────────────────────────────────────────────────────────────────

function Liquiditaet({ b }: { b: LiquiditaetBild }) {
  const t = liquiditaetTeile(b);
  const B = 300, H = 90, P = 6;
  const px = (x: number) => P + x * (B - 2 * P), py = (y: number) => P + y * (H - 2 * P);
  const linie = (ps: { x: number; y: number }[]) => ps.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join(' ');
  const farbe = TON4[t.ton];
  const tief = t.punkte[t.tief.index];
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <svg viewBox={`0 0 ${B} ${H}`} width="100%" height={H} role="img" aria-label={t.reicht} preserveAspectRatio="none" style={{ overflow: 'visible' }}>
        {t.null0 !== null && <line x1={P} x2={B - P} y1={py(t.null0)} y2={py(t.null0)} stroke={toenung(FARBE.ink, 22)} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />}
        {t.plan && <path d={linie(t.plan)} fill="none" stroke={toenung(FARBE.ink, 45)} strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />}
        <path d={linie(t.punkte)} fill="none" stroke={toenung(farbe, 90)} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        {t.punkte.filter(p => p.unter).map(p => <circle key={p.kw} cx={px(p.x)} cy={py(p.y)} r={2.5} fill={BEDEUTUNG_FARBE.kritisch} />)}
        {tief && <circle cx={px(tief.x)} cy={py(tief.y)} r={4} fill="none" stroke={farbe} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
      </svg>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 13, color: FARBE.inkDim }}>
        <span><b style={{ ...zahlStil, color: FARBE.ink, fontWeight: 600 }}>{euroMitVorzeichen(b.start)}</b> heute</span>
        <span><b style={{ ...zahlStil, color: FARBE.ink, fontWeight: 600 }}>{euroMitVorzeichen(t.tief.stand)}</b> tiefster Stand (KW {t.tief.kw})</span>
        {t.plan && <span>- - - mit Plan: {t.reichtMitPlan}</span>}
        <span style={{ color: farbe, marginLeft: 'auto' }}>{t.reicht}</span>
      </div>
    </div>
  );
}

function Last({ b }: { b: LastBild }) {
  const s = lastSaeulen(b);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${s.length}, minmax(0, 1fr))`, gap: 6, alignItems: 'end' }}>
      {s.map(w => (
        <div key={w.woche} title={`KW ${w.kw}: ${w.text} · ${w.wort}`} style={{ display: 'grid', gap: 3, justifyItems: 'center', fontSize: 12, color: FARBE.inkLeise }}>
          <span aria-hidden style={{ position: 'relative', width: '70%', maxWidth: 22, height: 58, borderBottom: `1px solid ${FARBE.linie}` }}>
            <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: pct(w.belastbar), borderRadius: '3px 3px 0 0', background: toenung(FARBE.ink, 12) }} />
            <span style={{ position: 'absolute', left: '22%', right: '22%', bottom: 0, height: pct(w.bedarf), borderRadius: '3px 3px 0 0', background: toenung(TON4[w.ton], 80) }} />
          </span>
          <span style={{ ...zahlStil }}>KW {w.kw}</span>
          <span style={{ color: TON4[w.ton] }}>{w.wort}</span>
        </div>
      ))}
    </div>
  );
}

function Plan({ b }: { b: PlanBild }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
      {planZeilen(b).map(z => (
        <div key={z.teil} style={{ display: 'grid', gap: 4, padding: '8px 10px', borderRadius: ECKE.flach, background: toenung(AMPEL[z.ampel], 10), border: `1px solid ${toenung(AMPEL[z.ampel], 30)}` }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: FARBE.ink, fontWeight: 600 }}>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: AMPEL[z.ampel] }} />{z.wort}
          </span>
          <span style={{ fontSize: 13, color: FARBE.inkDim, lineHeight: 1.35 }}>{z.text}</span>
        </div>
      ))}
    </div>
  );
}

function Weg({ b, oeffnen }: { b: WegBild; oeffnen: (href: string) => void }) {
  const p = wegPunkte(b);
  return (
    <div style={{ position: 'relative', padding: '6px 10px 0' }}>
      <span aria-hidden style={{ position: 'absolute', left: 18, right: 18, top: 21, height: 2, borderRadius: 1, background: `linear-gradient(90deg, ${toenung(AKZENT_MODUS, 30)}, ${toenung(AKZENT_MODUS, 75)})` }} />
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${p.length}, minmax(0, 1fr))`, gap: 4 }}>
        {p.map(m => (
          <button key={m.id} type="button" onClick={() => oeffnen(bildZiel(b, m.id).href)} aria-label={`Meilenstein öffnen: ${m.wort}, ${m.offen}`}
            style={{ display: 'grid', justifyItems: 'center', gap: 3, minHeight: 44, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 12, color: FARBE.inkDim }}>
            <span aria-hidden style={{ width: 14, height: 14, borderRadius: 7, background: m.lage === 'erledigt' ? TON4[m.ton] : FARBE.flaecheHoch, border: `2px solid ${TON4[m.ton] === FARBE.inkDim ? AKZENT_MODUS : TON4[m.ton]}`, position: 'relative', zIndex: 1 }} />
            <span style={{ color: TON4[m.ton] === FARBE.inkDim ? FARBE.ink : TON4[m.ton] }}>{m.wort}</span>
            <span style={zahlStil}>{m.offen}</span>
            {m.datum && <span style={{ ...zahlStil, color: FARBE.inkLeise }}>{m.datum}</span>}
          </button>
        ))}
      </div>
      {b.weitere > 0 && <span style={{ fontSize: 13, color: FARBE.inkLeise }}>und {b.weitere} weitere</span>}
    </div>
  );
}

/** 24.12.: Aufgaben je Firma — je Space ein Balken (offen), der überfällige Teil rot; Klick öffnet den Space. */
function Firmen({ b, oeffnen }: { b: FirmenBild; oeffnen: (href: string) => void }) {
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      {firmenZeilen(b).map(z => (
        <button key={z.space} type="button" onClick={() => oeffnen(bildZiel(b, z.space).href)} aria-label={`Space öffnen: ${z.wort}, ${z.text}`}
          style={{ display: 'grid', gridTemplateColumns: 'minmax(84px, 120px) 1fr', alignItems: 'center', gap: 8, minHeight: 44, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}>
          <span style={{ fontSize: 13, color: FARBE.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{z.wort}</span>
          <span style={{ display: 'grid', gap: 3 }}>
            <span style={spur}>
              <span style={{ position: 'absolute', inset: 0, width: pct(z.anteil), borderRadius: 5, background: toenung(AKZENT_MODUS, 60) }}>
                {z.anteilRot > 0 && <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pct(z.anteilRot), borderRadius: 5, background: TON4.kritisch }} />}
              </span>
            </span>
            <span style={{ ...zahlStil, fontSize: 13, color: z.ton === 'neutral' ? FARBE.inkDim : TON4[z.ton] }}>{z.text}</span>
          </span>
        </button>
      ))}
      {b.weitere > 0 && <span style={{ fontSize: 13, color: FARBE.inkLeise }}>und {b.weitere} weitere</span>}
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
      {bild.art === 'liquiditaet' && <Liquiditaet b={bild} />}
      {bild.art === 'last' && <Last b={bild} />}
      {bild.art === 'plan' && <Plan b={bild} />}
      {bild.art === 'weg' && <Weg b={bild} oeffnen={oeffnen} />}
      {bild.art === 'firmen' && <Firmen b={bild} oeffnen={oeffnen} />}
      {bild.art === 'lebensrad' && <LebenBildInhalt b={bild} />}
      {bild.art === 'ausblick' && <AusblickBildInhalt b={bild} />}
      {(bild.art === 'gesundheitsplan' || bild.art === 'raster' || bild.art === 'gesundheit-woche' || bild.art === 'koerper' || bild.art === 'tagesform' || bild.art === 'reha-woche' || bild.art === 'wirkung' || bild.art === 'jahr') && <GesundheitBildInhalt b={bild} />}
      <figcaption style={{ marginTop: 8, fontSize: 13, lineHeight: 1.45, color: FARBE.inkLeise }}><b style={{ color: FARBE.inkDim, fontWeight: 600 }}>Was sehe ich?</b> {satz}</figcaption>
    </figure>
  );
}
