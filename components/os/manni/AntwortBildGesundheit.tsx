'use client';

// ─── Manni zeigt die eigene Gesundheit (24.12.) — Zeichner der drei Gesundheitsbilder ───────────────────────────────────────────────
// Zeichnet nur: Positionen, Anteile, Wörter und Töne liefert lib/manni/antwort-bild-gesundheit.ts (rein, getestet). Nur Modus Privat (das Bild kommt
// ausschließlich von `gesundheit_lage`). Ruhig: Akzent des Modus, Rot NUR für Überfälliges; jede Zahl mit ihrem Wort; Ziele ≥ 44 px; „i“ mit Erklärung.

import { useState, type CSSProperties } from 'react';
import { BEDEUTUNG_FARBE, FARBE, AKZENT_MODUS, toenung } from '@/lib/make-one/design';
import { Erklaert, Segmente } from '../ui';
import {
  planStufenPunkte, planFortschritt, rasterZellen, wocheTeile, koerperLinien, tagesformTeile, rehaTeile, wirkungTeile, jahrTeile,
  type GesundheitBild, type GesundheitsplanBild, type RasterBild, type GesundheitWocheBild, type KoerperBild, type TagesformBild, type RehaWocheBild, type WirkungBild, type JahrBild, type GTon,
} from '@/lib/manni/antwort-bild-gesundheit';

const TON: Record<GTon, string> = { gut: BEDEUTUNG_FARBE.gut, achtung: BEDEUTUNG_FARBE.achtung, kritisch: BEDEUTUNG_FARBE.kritisch, neutral: FARBE.inkDim };
const zahl: CSSProperties = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
const pct = (a: number) => `${Math.round(a * 1000) / 10}%`;

function Stufen({ b }: { b: GesundheitsplanBild }) {
  const p = planStufenPunkte(b);
  const pfad = b.planArt === 'ziel';
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {/* Reha/Wiedereinstieg: Leiste mit Fortschritt · Gesundheitsziel: Pfad mit Meilensteinen (gleiche Punkte, andere Linie). */}
      <div style={{ position: 'relative', padding: '6px 10px 0' }}>
        <span aria-hidden style={{ position: 'absolute', left: 18, right: 18, top: 21, height: pfad ? 2 : 6, marginTop: pfad ? 0 : -2, borderRadius: 3, background: toenung(FARBE.ink, 9) }} />
        {!pfad && <span aria-hidden style={{ position: 'absolute', left: 18, top: 19, height: 6, width: `calc((100% - 36px) * ${planFortschritt(b)})`, borderRadius: 3, background: `linear-gradient(90deg, ${toenung(AKZENT_MODUS, 45)}, ${toenung(BEDEUTUNG_FARBE.gut, 80)})` }} />}
        {pfad && <span aria-hidden style={{ position: 'absolute', left: 18, right: 18, top: 21, height: 2, borderRadius: 1, background: `linear-gradient(90deg, ${toenung(AKZENT_MODUS, 30)}, ${toenung(AKZENT_MODUS, 75)})` }} />}
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, p.length)}, minmax(0, 1fr))`, gap: 4 }}>
          {p.map(s => (
            <div key={s.id} style={{ display: 'grid', justifyItems: 'center', gap: 3, minHeight: 44, fontSize: 12, color: FARBE.inkDim }} aria-label={`Stufe ${s.nr}: ${s.wort}${s.datum ? `, bis ${s.datum}` : ''}`}>
              <span aria-hidden style={{ width: s.aktuell ? 18 : 14, height: s.aktuell ? 18 : 14, marginTop: s.aktuell ? -2 : 0, borderRadius: 9, position: 'relative', zIndex: 1,
                background: s.ton === 'gut' ? TON.gut : FARBE.flaecheHoch, border: `2px solid ${s.ton === 'neutral' ? toenung(AKZENT_MODUS, 70) : TON[s.ton]}`,
                boxShadow: s.aktuell ? `0 0 0 4px ${toenung(AKZENT_MODUS, 18)}` : undefined }} />
              <span style={{ ...zahl, color: FARBE.ink }}>{pfad ? `Ziel ${s.nr}` : `Stufe ${s.nr}`}</span>
              <span style={{ color: s.ton === 'neutral' ? FARBE.inkDim : TON[s.ton] }}>{s.wort}</span>
              {s.datum && <span style={{ ...zahl, color: FARBE.inkLeise }}>{s.datum}</span>}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 13, color: FARBE.inkDim }}>
        {b.checkin && <span style={{ color: b.checkinUeberfaellig ? TON.kritisch : FARBE.inkDim }}>Check-in <b style={{ ...zahl, color: b.checkinUeberfaellig ? TON.kritisch : FARBE.ink, fontWeight: 600 }}>{Number(b.checkin.slice(8, 10))}.{Number(b.checkin.slice(5, 7))}.</b>{b.checkinUeberfaellig ? ' überfällig' : ''}</span>}
        <span style={{ marginLeft: 'auto', color: b.abgestimmt ? TON.gut : FARBE.inkLeise }}>{b.abgestimmt ? '✓ abgestimmt' : 'mit Ärztin/Arzt bzw. Therapie abstimmen'}</span>
      </div>
      {b.weitere > 0 && <span style={{ fontSize: 13, color: FARBE.inkLeise }}>und {b.weitere} weitere {pfad ? 'Meilensteine' : 'Stufen'}</span>}
    </div>
  );
}

function Raster({ b }: { b: RasterBild }) {
  const r = rasterZellen(b);
  const spalten = 'minmax(64px, 84px) repeat(7, minmax(0, 1fr)) auto';
  return (
    <div style={{ display: 'grid', gap: 4 }} role="table" aria-label="Routinen dieser Woche">
      <div role="row" style={{ display: 'grid', gridTemplateColumns: spalten, gap: 4, fontSize: 12, color: FARBE.inkLeise }}>
        <span role="columnheader" />
        {r.kopf.map(k => <span role="columnheader" key={k.tag} style={{ textAlign: 'center', color: k.heute ? AKZENT_MODUS : FARBE.inkLeise, fontWeight: k.heute ? 600 : 400 }}>{k.wt}</span>)}
        <span role="columnheader" style={{ textAlign: 'right' }}>Serie</span>
      </div>
      {r.zeilen.map(z => (
        <div role="row" key={z.id} style={{ display: 'grid', gridTemplateColumns: spalten, gap: 4, alignItems: 'center', minHeight: 28, fontSize: 13 }}>
          <span role="rowheader" style={{ color: FARBE.inkDim }}>Routine {z.nr}</span>
          {z.felder.map((f, i) => (
            <span role="cell" key={i} aria-label={`${r.kopf[i].wt}: ${f.wort}`} title={f.wort}
              style={{ height: 22, borderRadius: 6, background: f.zustand === 'erledigt' ? toenung(TON.gut, 75) : f.zustand === 'offen' ? toenung(TON.achtung, 14) : 'transparent',
                border: f.zustand === 'offen' ? `1px solid ${toenung(TON.achtung, 60)}` : f.zustand === 'kommt' ? `1px dashed ${toenung(FARBE.ink, 25)}` : f.zustand === 'frei' ? `1px solid ${toenung(FARBE.ink, 8)}` : 'none',
                outline: r.kopf[i].heute ? `1px solid ${toenung(AKZENT_MODUS, 45)}` : undefined, outlineOffset: 1 }} />
          ))}
          <span role="cell" style={{ ...zahl, textAlign: 'right', color: FARBE.ink }}>{z.streak}</span>
        </div>
      ))}
      {b.weitere > 0 && <span style={{ fontSize: 13, color: FARBE.inkLeise }}>und {b.weitere} weitere Routinen</span>}
    </div>
  );
}

function Woche({ b }: { b: GesundheitWocheBild }) {
  const t = wocheTeile(b);
  if (t.leer) return <p style={{ margin: 0, fontSize: 13, color: FARBE.inkDim }}>Noch keine Werte in dieser Woche — Morgen-Check, Routinen oder Erholung eintragen, dann füllt sich das Bild.</p>;
  const punkt = (anteil: number | null, farbe: string, wort: string) => anteil === null
    ? <span aria-hidden style={{ height: 8 }} />
    : <span title={wort} aria-hidden style={{ justifySelf: 'center', width: 10, height: 10, borderRadius: 5, background: toenung(farbe, Math.round(25 + anteil * 70)) }} />;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 13, color: FARBE.inkDim }}>
        {t.schnitt.map(s => <span key={s.wort}><b style={{ ...zahl, color: FARBE.ink, fontWeight: 600 }}>{s.text}</b> {s.wort}</span>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
        {t.tage.map(d => (
          <div key={d.tag} aria-label={`${d.wt}: ${d.text}`} style={{ display: 'grid', gap: 4, justifyItems: 'stretch', opacity: d.zukunft ? 0.45 : 1, fontSize: 12, color: FARBE.inkLeise }}>
            <span style={{ textAlign: 'center', color: d.heute ? AKZENT_MODUS : FARBE.inkLeise, fontWeight: d.heute ? 600 : 400 }}>{d.wt}</span>
            {punkt(d.schlaf, AKZENT_MODUS, 'Schlaf')}
            {punkt(d.recovery, BEDEUTUNG_FARBE.gut, 'Recovery')}
            {punkt(d.routinen, BEDEUTUNG_FARBE.achtung, 'Routinen')}
            <span aria-hidden style={{ position: 'relative', height: 28, borderRadius: 4, background: toenung(FARBE.ink, 6), overflow: 'hidden' }}>
              <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: pct(d.erholung), background: toenung(AKZENT_MODUS, 55) }} />
            </span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px', fontSize: 12, color: FARBE.inkLeise }}>
        <span><span aria-hidden style={{ color: AKZENT_MODUS }}>●</span> Schlaf</span>
        <span><span aria-hidden style={{ color: BEDEUTUNG_FARBE.gut }}>●</span> Recovery</span>
        <span><span aria-hidden style={{ color: BEDEUTUNG_FARBE.achtung }}>●</span> Routinen</span>
        <span>▮ Erholung (Min.)</span>
      </div>
    </div>
  );
}

function Koerper({ b }: { b: KoerperBild }) {
  const linien = koerperLinien(b);
  if (!linien.length) return <p style={{ margin: 0, fontSize: 13, color: FARBE.inkDim }}>Noch keine Körperwerte in den letzten 30 Tagen — WHOOP verbinden (Einstellungen › Verbindungen) oder den Morgen-Check eintragen.</p>;
  const W = 300, H = 40;
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {linien.map(l => (
        <div key={l.g} style={{ display: 'grid', gridTemplateColumns: 'minmax(132px, 40%) minmax(0, 1fr)', gap: 12, alignItems: 'center' }}>
          {/* 24.12. (Bildprüfung): Beschriftung bricht um statt unter die Linie zu laufen */}
          <div style={{ display: 'grid', gap: 1, fontSize: 12, color: FARBE.inkLeise, minWidth: 0, overflowWrap: 'anywhere' }}>
            <span style={{ fontSize: 13, color: FARBE.ink }}>{l.wort}</span>
            <span style={zahl}>{l.text}</span>
            <span style={{ color: l.ton === 'neutral' ? FARBE.inkLeise : TON[l.ton] }}>{l.lageText}</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${l.wort}: ${l.text}, ${l.lageText}`} style={{ width: '100%', height: 44 }}>
            {l.grundlinie !== null && <line x1={0} x2={W} y1={l.grundlinie * H} y2={l.grundlinie * H} stroke={toenung(FARBE.ink, 30)} strokeDasharray="4 4" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
            {l.abschnitte.map((a, i) => a.length === 1
              ? <circle key={i} cx={a[0].x * W} cy={a[0].y * H} r={2} fill={toenung(AKZENT_MODUS, 85)} />
              : <polyline key={i} points={a.map(p => `${p.x * W},${p.y * H}`).join(' ')} fill="none" stroke={toenung(AKZENT_MODUS, 85)} strokeWidth={1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
          </svg>
        </div>
      ))}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 13, color: FARBE.inkDim }}>
        {b.schuld && <span>Schlafschuld <b style={{ ...zahl, color: FARBE.ink, fontWeight: 600 }}>{String(b.schuld.stunden).replace('.', ',')} h</b> über {b.schuld.naechte} Nächte</span>}
        <span><b style={{ ...zahl, color: FARBE.ink, fontWeight: 600 }}>{b.trainings.anzahl}</b> Trainings in 14 Tagen · <span style={zahl}>{b.trainings.minuten} Min.</span></span>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: FARBE.inkLeise }}>– – eigener Schnitt</span>
      </div>
    </div>
  );
}

function Tagesform({ b }: { b: TagesformBild }) {
  const t = tagesformTeile(b);
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ fontSize: 13, color: FARBE.inkDim }}>Tagesform <b style={{ color: t.stufe ? AKZENT_MODUS : FARBE.inkDim, fontWeight: 600 }}>{t.stufe ?? 'noch nicht einzuordnen'}</b></div>
      {t.teile.map(x => (
        <div key={x.id} style={{ display: 'grid', gap: 4 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
            <span style={{ color: FARBE.ink }}>{x.wort}</span>
            <span style={{ ...zahl, color: x.ton === 'neutral' ? FARBE.inkDim : TON[x.ton] }}>{x.text}</span>
          </div>
          <span aria-hidden style={{ position: 'relative', height: 8, borderRadius: 4, background: toenung(FARBE.ink, 8), overflow: 'visible' }}>
            {x.anteil !== null && <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pct(x.anteil), borderRadius: 4, background: x.ton === 'neutral' ? toenung(AKZENT_MODUS, 70) : toenung(TON[x.ton], 75) }} />}
            {x.grundlinie !== null && <span title="eigener Schnitt" style={{ position: 'absolute', left: pct(x.grundlinie), top: -3, bottom: -3, width: 2, marginLeft: -1, background: FARBE.ink, opacity: 0.6 }} />}
          </span>
        </div>
      ))}
      <span style={{ fontSize: 12, color: FARBE.inkLeise }}>Der Strich ist dein eigener Schnitt der letzten 30 Tage — keine medizinische Bewertung.</span>
    </div>
  );
}

/** Reha-Woche (24.12.): Säulen je Tag (Übungen gegen Soll), kleine Check-in-Leiste (Befinden/Belastbarkeit 1–5), Zeilen mit Wort und Zahl. */
function Reha({ b }: { b: RehaWocheBild }) {
  const r = rehaTeile(b);
  if (r.leer) return <p style={{ margin: 0, fontSize: 13, color: FARBE.inkDim }}>{r.satz}</p>;
  const stufe = (n: number | null, farbe: string, wort: string) => (
    <span title={n === null ? `${wort}: —` : `${wort}: ${n} von 5`} aria-hidden style={{ position: 'relative', width: 6, height: 30, borderRadius: 3, background: toenung(FARBE.ink, 8) }}>
      {n !== null && <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: pct(n / 5), borderRadius: 3, background: toenung(farbe, 75) }} />}
    </span>
  );
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
        {r.tage.map(d => (
          <div key={d.tag} aria-label={`${d.wt}: ${d.text}`} style={{ display: 'grid', gap: 4, opacity: d.zukunft ? 0.45 : 1, fontSize: 12, color: FARBE.inkLeise }}>
            <span style={{ textAlign: 'center', color: d.heute ? AKZENT_MODUS : FARBE.inkLeise, fontWeight: d.heute ? 600 : 400 }}>{d.wt}</span>
            <span aria-hidden style={{ position: 'relative', height: 32, borderRadius: 4, background: toenung(FARBE.ink, 6), overflow: 'hidden' }}>
              {d.anteil !== null && <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: pct(d.anteil), background: d.ton === 'neutral' ? toenung(AKZENT_MODUS, 55) : toenung(TON[d.ton], 70) }} />}
            </span>
            <span style={{ ...zahl, textAlign: 'center' }}>{d.text.replace(' von ', '/').replace(' erledigt', '').replace('nichts geplant', '—')}</span>
          </div>
        ))}
      </div>
      {r.checkins.length > 0 && (
        <div style={{ display: 'grid', gap: 4 }}>
          <span style={{ fontSize: 12, color: FARBE.inkLeise }}>Check-ins zuletzt</span>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            {r.checkins.map(c => (
              <div key={c.tag} aria-label={`${c.tag}: Befinden ${c.befinden ?? '—'}, belastbar ${c.belastbar ?? '—'}`} style={{ display: 'grid', gap: 3, justifyItems: 'center', fontSize: 11, color: FARBE.inkLeise }}>
                <span style={{ display: 'flex', gap: 3 }}>{stufe(c.befinden, AKZENT_MODUS, 'Befinden')}{stufe(c.belastbar, BEDEUTUNG_FARBE.gut, 'belastbar')}</span>
                <span style={zahl}>{Number(c.tag.slice(8, 10))}.{Number(c.tag.slice(5, 7))}.</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, fontSize: 12, color: FARBE.inkLeise }}>
            <span><span aria-hidden style={{ color: AKZENT_MODUS }}>▮</span> Befinden</span>
            <span><span aria-hidden style={{ color: BEDEUTUNG_FARBE.gut }}>▮</span> belastbar</span>
          </div>
        </div>
      )}
      <div style={{ display: 'grid', gap: 4 }}>
        {r.zeilen.map(z => (
          <div key={z.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
            <span style={{ color: FARBE.ink }}>{z.wort}</span>
            <span style={{ ...zahl, whiteSpace: 'normal', textAlign: 'right', color: z.ton === 'neutral' ? FARBE.inkDim : TON[z.ton] }}>{z.text}</span>
          </div>
        ))}
      </div>
      <span style={{ fontSize: 12, color: FARBE.inkLeise }}>Nur deine eigenen Angaben — keine medizinische Bewertung; mit Ärztin/Arzt bzw. Therapie abstimmen.</span>
    </div>
  );
}

/** Wirkungs-Liste (24.12.): je Verhalten zwei Balken — Recovery am Morgen danach an Tagen mit (voll) und ohne (hell) —, Unterschied und festes Wort.
 *  Nie Rot; der Satz „Zusammenhang, keine Ursache …“ steht immer darunter. */
function Wirkung({ b }: { b: WirkungBild }) {
  const w = wirkungTeile(b);
  // Leer: der Satz (mit „Zusammenhang, keine Ursache …“) steht in „Was sehe ich?“ der Karte — hier nichts doppelt.
  if (w.leer) return null;
  const balken = (anteil: number, farbe: string) => (
    <span aria-hidden style={{ position: 'relative', display: 'block', height: 6, borderRadius: 3, background: toenung(FARBE.ink, 7), overflow: 'hidden' }}>
      <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pct(anteil), borderRadius: 3, background: farbe }} />
    </span>
  );
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {w.zeilen.map(z => (
        <div key={z.schluessel} aria-label={`${z.wort}: ${z.textJa}, ${z.textNein} — ${z.klasseWort} (${z.diffText})`} style={{ display: 'grid', gap: 4 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
            <span style={{ color: FARBE.ink }}>{z.wort}</span>
            <span style={{ ...zahl, color: z.ton === 'neutral' ? FARBE.inkDim : TON[z.ton] }}>{z.klasseWort} · {z.diffText}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', gap: '3px 10px', fontSize: 12, color: FARBE.inkLeise }}>
            {balken(z.anteilJa, toenung(AKZENT_MODUS, 80))}<span style={zahl}>mit: {z.textJa}</span>
            {balken(z.anteilNein, toenung(FARBE.ink, 30))}<span style={zahl}>ohne: {z.textNein}</span>
          </div>
        </div>
      ))}
      {b.weitere > 0 && <span style={{ fontSize: 13, color: FARBE.inkLeise }}>und {b.weitere} weitere</span>}
      <span style={{ fontSize: 12, color: FARBE.inkLeise }}>{w.hinweis}</span>
    </div>
  );
}

/** Jahres-Raster (24.12.): 52 Spalten × 7 Felder wie ein Beitrags-Kalender. Umschalten Einheiten · Recovery nur in der Anzeige (nichts gespeichert).
 *  Pausen sind ruhig grau — nie Rot, keine Serie. */
function Jahr({ b }: { b: JahrBild }) {
  const [sicht, setSicht] = useState<'einheiten' | 'recovery'>('einheiten');
  const j = jahrTeile(b, sicht);
  const STUFE_ALPHA = [0, 30, 50, 72, 95];
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <Segmente<'einheiten' | 'recovery'> liste={[{ id: 'einheiten', label: 'Übungen & Training' }, { id: 'recovery', label: 'Recovery' }]} aktiv={sicht} onWahl={setSicht} farbe={AKZENT_MODUS} />
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${j.wochen.length}, 10px)`, gap: 2, minWidth: j.wochen.length * 12 }}>
          {j.wochen.map((w, i) => (
            <span key={`m-${i}`} aria-hidden style={{ fontSize: 11, color: FARBE.inkLeise, whiteSpace: 'nowrap', overflow: 'visible', height: 14 }}>{j.monate.find(m => m.spalte === i)?.wort ?? ''}</span>
          ))}
          {j.wochen.map((w, i) => (
            <div key={`w-${i}`} style={{ display: 'grid', gridTemplateRows: 'repeat(7, 10px)', gap: 2 }}>
              {w.zellen.map(z => (
                <span key={z.tag} title={z.text} aria-label={z.text} style={{
                  width: 10, height: 10, borderRadius: 2, opacity: z.zukunft ? 0.25 : 1,
                  background: z.stufe ? toenung(AKZENT_MODUS, STUFE_ALPHA[z.stufe]) : toenung(FARBE.ink, 7),
                  outline: z.heute ? `1px solid ${toenung(AKZENT_MODUS, 90)}` : undefined,
                }} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: FARBE.inkLeise }}>
        <span>{sicht === 'einheiten' ? 'Pause' : 'kein Wert'}</span>
        {STUFE_ALPHA.map((a, i) => <span key={i} aria-hidden style={{ width: 10, height: 10, borderRadius: 2, background: i ? toenung(AKZENT_MODUS, a) : toenung(FARBE.ink, 7) }} />)}
        <span>{sicht === 'einheiten' ? 'mehr Einheiten' : 'höhere Recovery'}</span>
      </div>
      {/* Der Satz zu „Übungen & Training“ steht in „Was sehe ich?“ der Karte; für die zweite Sicht hier. */}
      {sicht === 'recovery' && <span style={{ fontSize: 13, color: FARBE.inkDim }}>{j.satz}</span>}
    </div>
  );
}

const ERKLAERUNG = {
  gesundheitsplan: { erklaerung: 'manni.bildplan' },
  raster: { erklaerung: 'manni.bildroutinen' },
  'gesundheit-woche': { erklaerung: 'manni.bildwoche' },
  koerper: { erklaerung: 'manni.bildkoerper' },
  tagesform: { erklaerung: 'manni.bildtagesform' },
  'reha-woche': { erklaerung: 'manni.bildreha' },
  wirkung: { erklaerung: 'manni.bildwirkung' },
  jahr: { erklaerung: 'manni.bildjahr' },
} as const satisfies Record<GesundheitBild['art'], { erklaerung: string }>;

/** Das Gesundheitsbild in der Antwort-Karte (components/os/manni/AntwortBild.tsx) — mit „i“ zur Erklärung. */
export function GesundheitBildInhalt({ b }: { b: GesundheitBild }) {
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      {b.art === 'gesundheitsplan' && <Stufen b={b} />}
      {b.art === 'raster' && <Raster b={b} />}
      {b.art === 'gesundheit-woche' && <Woche b={b} />}
      {b.art === 'koerper' && <Koerper b={b} />}
      {b.art === 'tagesform' && <Tagesform b={b} />}
      {b.art === 'reha-woche' && <Reha b={b} />}
      {b.art === 'wirkung' && <Wirkung b={b} />}
      {b.art === 'jahr' && <Jahr b={b} />}
      <Erklaert erklaerung={ERKLAERUNG[b.art].erklaerung} name="dieses Bild"><span style={{ fontSize: 12, color: FARBE.inkLeise }}>Wie lese ich das?</span></Erklaert>
    </div>
  );
}
