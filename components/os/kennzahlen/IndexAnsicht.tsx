'use client';

// ─── Kennzahlen-Index — die eine Ansicht für alle Indizes (25.09.) ──────────
// Business, Privat, Gesundheit und Markttraktion sehen gleich aus und verhalten
// sich gleich: oben der Ring mit den Säulen und dem größten Hebel, dann je
// Säule ihre Kacheln (Wert, Ampel, die Punkte dahinter mit Link), dazwischen
// eigene Karten des Bereichs, unten der Verlauf. Ein Klick auf eine Kachel
// öffnet Formel, Schwellen, alle Punkte und den Verlauf der Kennzahl (?k=).
// 11.10.: je Säule erst die gemessenen Kennzahlen, die Messlücken eingeklappt (./SaeuleKacheln.tsx).

import { hauch } from '@/lib/make-one/hauch';
import { type ReactNode } from 'react';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { Erklaert, Karte, Ueberschrift, Ring, Fortschritt, Chip, LEUCHT, FadenLinie } from '../ui';
import { useLinkAuswahl } from '../Verlauf';
import { KennzahlFenster, AMPEL_FARBE, scoreFarbe, type SchwelleSenden } from '../business/teile';
import { SaeuleKacheln } from './SaeuleKacheln';
import { VerlaufKarte, type Serie } from '../business/Verlauf';
import { MIN_ABDECKUNG, indexStatus, type IndexErgebnis, type SaeulenStand, type KennzahlStand } from '@/lib/kennzahlen/kern';
import type { Wechsel, VerlaufPunkt } from '@/lib/kennzahlen/speicher';
import { anzahl } from '@/lib/text/zahlwort';

export interface IndexDaten { pi: IndexErgebnis; vor30: number | null; wechsel: Wechsel[]; verlauf: VerlaufPunkt[] }

export function verlaufSerien(saeulen: { id: string; label: string }[], farben: Record<string, string>): Serie[] {
  return [{ id: 'index', label: 'Index', farbe: C.ink, dick: 2.6 }, ...saeulen.map(s => ({ id: s.id, label: s.label, farbe: farben[s.id] ?? C.inkLeise, dick: 1.8 }))];
}

/** Die letzten (höchstens `max`) Tage mit Indexwert — die Reihe der FadenLinie im Kopf (Fokus-Signatur). */
export function indexReihe(verlauf: readonly VerlaufPunkt[], max = 30): { tag: string; wert: number }[] {
  return verlauf.filter((v): v is VerlaufPunkt & { index: number } => typeof v.index === 'number' && Number.isFinite(v.index)).slice(-max).map(v => ({ tag: v.tag, wert: v.index }));
}

/** Der Verlauf eines Index (letzte 30 Tage mit Wert) als FadenLinie — erst ab drei Tagen, sonst nichts (nie Schmuck ohne Daten). */
export function IndexFadenLinie({ verlauf, name, farbe }: { verlauf: readonly VerlaufPunkt[]; name: string; farbe: string }) {
  const r = indexReihe(verlauf);
  if (r.length < 3) return null;
  const kurz = (t: string) => `${Number(t.slice(8, 10))}.${Number(t.slice(5, 7))}.`;
  return <FadenLinie reihe={r.map(x => x.wert)} heute={r.length - 1} label={`${name}-Index, Verlauf der letzten ${anzahl(r.length, 'Tag', 'Tage')}`} beschriftung={i => kurz(r[i].tag)}
    farbe={farbe} hoehe={40} achse={[kurz(r[0].tag), `Verlauf · ${anzahl(r.length, 'Tag', 'Tage')}`, kurz(r[r.length - 1].tag)]} />;
}

export function IndexAnsicht({ d, name, chip, farben, scope, schwelleSenden, onGespeichert, chips, kopfRechts, kopfId, saeuleKopf, zwischen, hinweis, i0 = 0, verlaufAb = 2, ohneVerlauf, fadenLinie, kachelFuss }: {
  d: IndexDaten | null;
  /** Name im Ring-Label („Privat · Solide“) und im Verlauf. */
  name: string;
  chip: string;
  farben: Record<string, string>;
  scope: string;
  schwelleSenden: SchwelleSenden;
  onGespeichert: () => void;
  /** Weitere Chips im Kopf (z. B. „Buchungen älter als 45 Tage“). */
  chips?: ReactNode;
  kopfRechts?: ReactNode;
  kopfId?: string;
  /** Eigener Inhalt oben in jeder Säulen-Karte (z. B. der Head der Welt). */
  saeuleKopf?: (s: SaeulenStand) => ReactNode;
  /** Eigene Karten zwischen den Säulen und dem Verlauf. */
  zwischen?: ReactNode;
  hinweis?: ReactNode;
  i0?: number;
  /** Verlauf erst ab so vielen Tagen zeigen. */
  verlaufAb?: number;
  ohneVerlauf?: boolean;
  /** Fokus-Signatur (04.10.): der Verlauf des Index der letzten 30 Tage als Mini-Strahl im Kopf (ab drei Tagen mit Wert). */
  fadenLinie?: boolean;
  /** Eigener Inhalt unter jeder gemessenen Kachel (Brevo, 13.11.: „Verbesserung planen“, „n Maßnahmen offen“). */
  kachelFuss?: (k: KennzahlStand) => ReactNode;
}) {
  const [offen, setOffen] = useLinkAuswahl('k');
  const pi = d?.pi ?? null;
  const farbe = scoreFarbe(pi?.index ?? null);
  const trend = pi?.index != null && d?.vor30 != null ? pi.index - d.vor30 : null;
  const alleK = pi?.saeulen.flatMap(s => s.kennzahlen) ?? [];
  const offeneK = pi && offen ? pi.saeulen.flatMap(s => s.kennzahlen.map(k => ({ k, s }))).find(x => x.k.id === offen) : undefined;
  const zaehlende = pi?.saeulen.filter(s => s.gewicht > 0) ?? [];

  return (
    <>
      <Karte i={i0} ton={farbe} id={kopfId} style={kopfId ? { scrollMarginTop: 90 } : undefined}>
        {kopfRechts && <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>{kopfRechts}</div>}
        <div style={{ display: 'flex', gap: 'clamp(18px, 4vw, 44px)', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Der Ring führt weiter (16.10., B7): zum Verlauf darunter, sobald es ihn gibt. */}
          <Ring groesse="gross" wert={pi?.index != null ? String(pi.index) : undefined} anteil={pi?.index != null ? pi.index / 100 : undefined} farbe={farbe} label={pi ? `${name} · ${indexStatus(pi).titel}` : 'lädt …'}
            href={d && !ohneVerlauf && d.verlauf.length >= verlaufAb ? '#index-verlauf' : undefined} hinweis={`Verlauf des ${name}-Index öffnen`} />
          <div style={{ flex: '1 1 320px', minWidth: 0, display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Erklaert erklaerung="index.gesamt" name={`${name}-Index`}><Chip farbe={farbe}>{chip}</Chip></Erklaert>
              {trend != null && trend !== 0 && <Chip farbe={trend > 0 ? LEUCHT.gut : LEUCHT.kritisch}>{trend > 0 ? '▲' : '▼'} {Math.abs(trend)} in 30 Tagen</Chip>}
              {chips}
              {/* Ein Status für alle Orte (14.10., B1): lib/kennzahlen/kern.ts indexStatus — derselbe Satz wie auf Heute. */}
              {pi && <Erklaert erklaerung="index.abdeckung" name="Abdeckung"><span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{indexStatus(pi).satz}</span></Erklaert>}
              {pi?.teil && <span style={{ fontSize: TYP.bedien, color: C.inkDim }}>Erst {pi.teil.saeulen} von {pi.teil.von} Säulen haben genug Daten (Teilwert {pi.teil.wert}) — der Index zählt ab {Math.round(MIN_ABDECKUNG * 100)} % des Gewichts.</span>}
              {/* Anlaufphase (08.10., 7.1): gerechnet wie immer, aber noch nicht belastbar — die Daten laufen erst an. (Das Datum steht im Status-Satz.) */}
              {pi?.vorlaeufig && <span style={{ fontSize: TYP.bedien, color: C.inkDim }}>Anlaufphase nach dem ersten Lauf — die Zahl ist noch nicht belastbar.</span>}
            </div>
            {zaehlende.map(s => (
              <div key={s.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(70px, 2fr) 40px', gap: 12, alignItems: 'center' }}>
                <span style={{ fontSize: TYP.bedien, fontWeight: 600, color: C.ink }}>{s.label} <span style={{ color: C.inkLeise, fontWeight: 400 }}>{Math.round(s.gewicht * 100)} %</span></span>
                <Fortschritt anteil={(s.score ?? 0) / 100} farbe={s.zuDuenn ? C.inkLeise : farben[s.id] ?? C.inkLeise} />
                <span style={{ fontFamily: SCHRIFT.display, fontWeight: 700, fontSize: TYP.body, textAlign: 'right', color: s.score == null || s.zuDuenn ? C.inkLeise : C.ink, fontVariantNumeric: 'tabular-nums' }} title={s.zuDuenn ? 'zu wenig Daten — zählt nicht in den Index' : undefined}>{s.score ?? '—'}{s.zuDuenn ? '*' : ''}</span>
              </div>
            ))}
            {fadenLinie && d && <IndexFadenLinie verlauf={d.verlauf} name={name} farbe={farbe} />}
            {pi?.hebel && <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>Größter Hebel: <button onClick={() => setOffen(pi.hebel!.id)} style={{ background: 'none', border: 'none', padding: 0, color: C.ink, fontWeight: 700, cursor: 'pointer', fontSize: TYP.bedien, textDecoration: 'underline', textDecorationColor: hauch(.25) }}>{pi.hebel.label}</button> ({pi.hebel.saeule})</div>}
            {pi?.saeulen.some(s => s.zuDuenn) && <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>* zu wenig Daten (unter 40 % gemessen) — zählt noch nicht in den Index.</div>}
          </div>
        </div>
        {!!d?.wechsel.length && (
          <div style={{ marginTop: 16, paddingTop: 12, borderTop: `1px solid ${hauch(.06)}`, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: TYP.bedien }}>
            <span style={{ color: C.inkLeise }}>Seit {d.wechsel[0].seit.slice(8)}.{d.wechsel[0].seit.slice(5, 7)}.:</span>
            {d.wechsel.map(w => <button key={w.id} onClick={() => setOffen(w.id)} style={{ background: `${AMPEL_FARBE[w.nach]}1c`, border: 'none', borderRadius: 999, padding: '4px 10px', color: AMPEL_FARBE[w.nach], cursor: 'pointer', fontSize: TYP.bedien, fontWeight: 600 }}>{alleK.find(x => x.id === w.id)?.label ?? w.id}: {w.von} → {w.nach}</button>)}
          </div>
        )}
      </Karte>

      {pi?.saeulen.map((s, i) => {
        return (
          // Anker je Säule (17.10., Abnahme 3 · C1): der Verlauf darunter springt beim Klick auf eine Linie hierher (VerlaufKarte `oeffne`).
          <Karte key={s.id} i={i0 + i + 1} akzent={farben[s.id]} id={`saeule-${s.id}`} style={{ scrollMarginTop: 90 }}>
            <Ueberschrift farbe={farben[s.id]} rechts={<span>{s.kennzahlen.filter(k => k.gemessen).length} von {s.kennzahlen.length} gemessen{s.zuDuenn ? ' · zählt noch nicht' : s.gewicht === 0 ? ' · zählt nicht in den Index' : ''}</span>}>
              {s.label}{s.gewicht > 0 && <> · {Math.round(s.gewicht * 100)} %</>} {s.score != null && <span style={{ color: C.ink, marginLeft: 6, letterSpacing: 0 }}>{s.score}</span>}
            </Ueberschrift>
            <div style={{ fontSize: TYP.bedien, color: C.inkLeise, margin: '-4px 0 12px' }}>{s.satz}</div>
            {saeuleKopf?.(s)}
            {/* 11.10.: Gemessenes als Kacheln, die Messlücken als eine aufklappbare Zeile (SaeuleKacheln) — statt einer Wand aus „—“. */}
            <SaeuleKacheln kennzahlen={s.kennzahlen} onOeffnen={setOffen} fuss={kachelFuss} />
          </Karte>
        );
      })}

      {zwischen}
      {d && !ohneVerlauf && d.verlauf.length >= verlaufAb && <VerlaufKarte punkte={d.verlauf} serien={verlaufSerien(zaehlende, farben)} i={i0 + (pi?.saeulen.length ?? 0) + 2} name={name} />}
      {hinweis && <div style={{ fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.6 }}>{hinweis}</div>}

      {offeneK && d && (
        <KennzahlFenster key={offeneK.k.id} k={offeneK.k} saeule={offeneK.s.label} scope={scope} onZu={() => setOffen(null)} onGespeichert={onGespeichert}
          schwelleSenden={schwelleSenden} verlauf={d.verlauf.map(v => ({ tag: v.tag, wert: v.werte?.[offeneK.k.id] ?? null }))} />
      )}
    </>
  );
}
