'use client';

// ─── Vision Control › rechts: Plan & Freigaben (13.12., MANNI_PLAN.md › E5) ──────────────────────────────────────────────────────────
// EIN Stapel: was Manni (und die Heads) vorbereitet haben, entscheidet die Person hier mit einem Klick — über dieselbe Route wie die Seite
// Freigaben (`/api/manni/stapel`, Stand/409, Sicht serverseitig). Darüber „Heute wichtig“ (Top 3 des Bereichs, `/api/heute/top3`) und was gerade
// im Hintergrund läuft (`/api/manni/auftraege`). Nichts davon rechnet hier — die Zahlen kommen vom Server.
// Audit 18.12.: Karten mit Was · Wofür · Bezug · Wirkung (FreigabeKarte, dieselbe wie im Dock); jede Antwort wird geprüft (`r.ok`) — Fehler und
// „leer“ sind zwei Zustände; Skelett statt „Lädt …“; abgefragt nur bei sichtbarem Tab und nur ab der Breite, in der die Spalte zu sehen ist
// (darunter zeigt das Dock die Freigaben als Blatt). Der Ticker trägt kein aria-live mehr (er tickt, ohne dass jemand gefragt hat).

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useSpace } from '@/hooks/useSpace';
import { Erklaert, Hinweis, Knopf, useMedien } from '../ui';
import { BEDEUTUNG_FARBE, FARBE, AKZENT_MODUS } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { useMission } from './useMission';
import { useVisionSeiten, visionSeiteSetzen, visionSeiteUmschalten } from './vision-seiten';
import { FreigabenListe, Skelett, titelStil, useSichtbarLaden } from './Freigaben';
import { Auftraege } from './Auftraege';
import { TICKER_LEER, type TickerZeile } from '@/lib/manni/ticker';
import { useAblauf } from './useAblauf';
import { fortschritt } from '@/lib/manni/huelle';
import { VISION } from '@/lib/make-one/design';
import type { MissionModus } from '@/lib/manni/modus';
import { klarMelden, tafelUmschalten, useKlarStand } from './klar-buehne';

interface TopZeile { id: string; titel: string; kritisch?: boolean; erledigt?: boolean; faellig?: string }
interface TopBlock { vorschlag?: TopZeile[]; festgelegt?: { zeilen?: TopZeile[] } | null }

/** „vor 5 Min.“ · „vor 3 Std.“ · „gestern“ · Datum — rein aus dem Zeitstempel. */
function wann(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 60) return `vor ${Math.max(1, min)} Min.`;
  if (min < 24 * 60) return `vor ${Math.round(min / 60)} Std.`;
  if (min < 48 * 60) return 'gestern';
  return new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Berlin' });
}

/** Eine Antwort als JSON — oder ein Fehler, wenn der Server nicht 2xx sagt (nie still „leer“). */
const json = <T,>(url: string, init?: RequestInit): Promise<T> => fetch(url, init).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<T>; });

type Laden<T> = { wert: T | null; fehler: boolean };

/** Nur eingeschaltet UND breit genug geladen — ausgeschaltet (oder als Blatt im Dock) holt die Spalte nichts vom Server. */
export function MissionRechts() {
  const { an } = useMission();
  const breit = useMedien('(min-width: 1280px)');
  // Klarer Bildschirm (19.12. spät): ab 1024 px als Blatt von rechts (über die Symbole oben) — geladen, damit Zahlen und roter Punkt stimmen.
  const rechner = useMedien('(min-width: 1024px)');
  const klar = useKlarStand().ansicht === 'klar';
  return an && (breit || (klar && rechner)) ? <MissionRechtsInhalt /> : null;
}

const abschnitt = { padding: 16, borderBottom: `1px solid ${FARBE.linieWeich}` } as const;

function MissionRechtsInhalt() {
  const { space } = useSpace();
  const [top, setTop] = useState<Laden<TopZeile[]>>({ wert: null, fehler: false });
  const [ticker, setTicker] = useState<Laden<TickerZeile[]>>({ wert: null, fehler: false });
  const [tickerLeer, setTickerLeer] = useState<string>(TICKER_LEER[space]);
  const [laeuft, setLaeuft] = useState(0);

  const laden = useCallback(() => {
    json<{ bereiche?: Record<string, TopBlock> }>(`/api/heute/top3?space=${space}`).then(d => {
      const b = d.bereiche?.[space];
      setTop({ wert: (b?.festgelegt?.zeilen ?? b?.vorschlag ?? []).slice(0, 3), fehler: false });
    }).catch(() => setTop(t => ({ ...t, fehler: true })));
    // Der Ticker je Modus (18.12.): die Route filtert selbst — im Modus Privat nur private Ereignisse, sonst der ehrliche Leerzustand (`leer`).
    json<{ zeilen?: TickerZeile[]; leer?: string }>(`/api/manni/ticker?space=${space}`).then(d => { setTicker({ wert: Array.isArray(d.zeilen) ? d.zeilen : [], fehler: false }); setTickerLeer(typeof d.leer === 'string' ? d.leer : TICKER_LEER[space]); }).catch(() => setTicker(t => ({ ...t, fehler: true })));
    json<{ stand?: { laeuft?: number; offen?: number } }>('/api/manni/auftraege').then(d => setLaeuft(Number(d?.stand?.laeuft ?? 0) + Number(d?.stand?.offen ?? 0))).catch(() => undefined);
  }, [space]);
  useSichtbarLaden(laden, 60_000);

  const seiten = useVisionSeiten();
  const [wartet, setWartet] = useState(0);
  const [kritisch, setKritisch] = useState(0);
  // Zahlen für die Symbole oben (klar-buehne.ts) — gemeldet, nicht neu abgefragt.
  useEffect(() => { klarMelden({ wartet, laeuft, kritisch }); }, [wartet, laeuft, kritisch]);
  const neuLaden = <Knopf leise onClick={laden}>Neu laden</Knopf>;

  return (
    <aside className="mission-rechts" aria-label="Wartet auf dich und Läuft">
      {/* Griff am Rand: klappt die Seite ein bzw. auf (⌥2). Eingeklappt bleibt eine Schiene mit der Zahl der wartenden Freigaben. */}
      <button type="button" className="vision-griff vision-griff-rechts" onClick={() => visionSeiteUmschalten('rechts')} aria-expanded={!seiten.rechts}
        aria-label={seiten.rechts ? '„Wartet auf dich“ aufklappen' : '„Wartet auf dich“ einklappen'} title={seiten.rechts ? '„Wartet auf dich“ aufklappen (⌥2)' : '„Wartet auf dich“ einklappen (⌥2) · nur die Bühne: ⌥0'}>
        <span aria-hidden>{seiten.rechts ? '‹' : '›'}</span>
      </button>
      <div className="vision-schiene">
        <button type="button" className="vision-schiene-knopf" onClick={() => visionSeiteSetzen('rechts', false)} aria-label={wartet > 0 ? `${wartet} Freigaben warten — aufklappen` : '„Wartet auf dich“ aufklappen'} title="„Wartet auf dich“ aufklappen (⌥2)">
          <span className="vision-schiene-zahl" data-leer={wartet > 0 ? undefined : 'an'}>{wartet > 0 ? wartet : '✓'}</span>
        </button>
        <span className="vision-schiene-wort">{wartet > 0 ? 'warten' : 'frei'}</span>
      </div>
      {/* Neue Hülle (18.12., F3b): oben „Wartet auf dich“ (die Freigaben) und „Läuft“ (Abläufe des Modus + Aufträge an die Heads) — Antwort zuerst. */}
      {/* Grafik 19.12.: der Abschnitt rollt in sich und läuft unten weich aus (`.vision-auslauf`) — keine hart abgeschnittene Karte mehr. */}
      {/* Klarer Bildschirm: das Blatt trägt oben einen Knopf zum Schließen (Esc und ein Klick daneben schließen auch). */}
      <div className="klar-tafel-kopf">
        <button type="button" className="klar-symbol fassbar" onClick={() => tafelUmschalten(null)} aria-label="Schließen (Esc)" title="Schließen (Esc)">✕</button>
      </div>
      <section data-klar-teil="freigaben" style={{ ...abschnitt, paddingBottom: 0 }}>
        <div className="vision-auslauf" style={{ maxHeight: '46vh', overflowY: 'auto' }}>
          <FreigabenListe space={space} titel="Wartet auf dich" erklaerung="manni.wartetAufDich" onZahl={setWartet} onKritisch={setKritisch} />
        </div>
      </section>
      <div className="klar-teil" data-klar-teil="laeuft">
        <LaeuftAbschnitt space={space} />
        <Auftraege space={space} />
      </div>
      <section data-klar-teil="heute" style={abschnitt} aria-busy={top.wert === null && !top.fehler}>
        <Erklaert erklaerung="manni.heuteWichtig" name="Heute wichtig"><h2 style={titelStil}>Heute wichtig</h2></Erklaert>
        <div style={{ marginTop: 8 }}>
          {top.fehler && top.wert === null ? <Hinweis art="kritisch" aktion={neuLaden}>Heute wichtig ist gerade nicht erreichbar.</Hinweis>
            : top.wert === null ? <Skelett zeilen={3} hoehe={20} />
              : top.wert.length === 0 ? <p style={{ fontSize: 13, color: FARBE.inkDim, margin: 0 }}>Nichts Dringendes in diesem Bereich.</p>
                : <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {/* Grafik 19.12.: sichtbare Rangziffer im Ton des Modus — vorher lief die Liste ohne Marke zu einem Textblock zusammen. */}
                    {top.wert.map((z, i) => (
                      <li key={z.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.35, color: z.erledigt ? FARBE.inkLeise : FARBE.ink, textDecoration: z.erledigt ? 'line-through' : 'none' }}>
                        <span aria-hidden style={{ flex: '0 0 22px', height: 22, marginTop: 7, borderRadius: 11, border: `1px solid ${VISION.linie}`, display: 'grid', placeItems: 'center',
                          fontSize: 12, fontWeight: 650, fontVariantNumeric: 'tabular-nums', color: z.erledigt ? FARBE.inkLeise : AKZENT_MODUS }}>{i + 1}</span>
                        <Link href={WEG.aufgabe(z.id)} className={z.kritisch && !z.erledigt ? 'krit-puls' : undefined} style={{ color: 'inherit', textDecoration: 'inherit', display: 'inline-flex', alignItems: 'center', minHeight: 36, minWidth: 0 }}>{z.titel}</Link>
                      </li>
                    ))}
                  </ol>}
        </div>
        {laeuft > 0 && <p style={{ fontSize: 13, color: FARBE.inkDim, margin: '10px 0 0' }}>{laeuft === 1 ? 'Ein Auftrag läuft' : `${laeuft} Aufträge laufen`} im Hintergrund.</p>}
      </section>

      {(
        <section data-klar-teil="heute" style={{ ...abschnitt, paddingBottom: 0 }} aria-busy={ticker.wert === null && !ticker.fehler}>
          <Erklaert erklaerung="manni.geradePassiert" name="Gerade passiert"><h2 style={titelStil}>Gerade passiert</h2></Erklaert>
          <div className="vision-auslauf" style={{ marginTop: 8, maxHeight: '32vh', overflowY: 'auto' }}>
            {ticker.fehler && ticker.wert === null ? <Hinweis art="kritisch" aktion={neuLaden}>Der Ticker ist gerade nicht erreichbar.</Hinweis>
              : ticker.wert === null ? <Skelett zeilen={3} hoehe={18} />
                : ticker.wert.length === 0 ? <p style={{ fontSize: 13, color: FARBE.inkDim, margin: 0 }}>{tickerLeer}</p>
                  : <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {ticker.wert.map(z => {
                        const farbe = z.ton === 'gut' ? BEDEUTUNG_FARBE.gut : z.ton === 'achtung' ? BEDEUTUNG_FARBE.achtung : FARBE.inkLeise;
                        const zeile = <><span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: farbe, flex: '0 0 auto', marginTop: 6 }} /><span style={{ flex: 1 }}>{z.text}</span><span style={{ color: FARBE.inkLeise, fontSize: 12 }}>{wann(z.am)}</span></>;
                        const stil = { display: 'flex', gap: 8, color: 'inherit', textDecoration: 'none', minHeight: 32, alignItems: 'flex-start', paddingTop: 4 } as const;
                        return (
                          <li key={z.id} style={{ fontSize: 13, color: FARBE.ink }}>
                            {z.href ? <Link href={z.href} style={stil}>{zeile}</Link> : <div style={stil}>{zeile}</div>}
                          </li>
                        );
                      })}
                    </ul>}
          </div>
        </section>
      )}

    </aside>
  );
}

/** „Läuft“: die geführten Abläufe dieses Modus mit Fortschritt — nur, was der Server sagt (`useAblauf`). Ohne laufende bleibt der Abschnitt weg. */
function LaeuftAbschnitt({ space }: { space: MissionModus }) {
  const { laufend, fehler, laden } = useAblauf(space);
  if (fehler && laufend === null) return <section style={abschnitt}><Hinweis art="kritisch" aktion={<Knopf leise onClick={laden}>Neu laden</Knopf>}>Die Abläufe sind gerade nicht erreichbar.</Hinweis></section>;
  const liste = (laufend ?? []).filter(a => a.zustand === 'laeuft' || a.zustand === 'wartet');
  if (!liste.length) return null;
  const akzent = VISION[space].akzent;
  return (
    <section style={abschnitt} aria-label="Läuft">
      <Erklaert erklaerung="manni.laeuft" name="Läuft"><h2 style={titelStil}>Läuft · {liste.length}</h2></Erklaert>
      <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 12 }}>
        {liste.map(a => {
          const f = fortschritt(a);
          const wartet = a.schritte.some(x => x.zustand === 'wartet_ja');
          return (
            <li key={a.id}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: FARBE.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.titel}</span>
                <span style={{ fontSize: 13, color: wartet ? VISION.ja : FARBE.inkDim, whiteSpace: 'nowrap' }}>{wartet ? 'wartet auf dein Ja' : `${f.fertig} von ${f.gesamt}`}</span>
              </div>
              <div role="progressbar" aria-label={`${a.titel}: ${f.fertig} von ${f.gesamt} Schritten`} aria-valuemin={0} aria-valuemax={f.gesamt} aria-valuenow={f.fertig}
                style={{ marginTop: 6, height: 3, borderRadius: 2, background: VISION.rand, overflow: 'hidden' }}>
                <div style={{ width: `${Math.round(f.anteil * 100)}%`, height: '100%', background: akzent, transition: 'width .6s ease' }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
