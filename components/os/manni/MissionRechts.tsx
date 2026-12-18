'use client';

// ─── Vision Control › rechts: Plan & Freigaben (13.12., MANNI_PLAN.md › E5) ──────────────────────────────────────────────────────────
// EIN Stapel: was Manni (und die Heads) vorbereitet haben, entscheidet die Person hier mit einem Klick — über dieselbe Route wie die Seite
// Freigaben (`/api/manni/stapel`, Stand/409, Sicht serverseitig). Darüber „Heute wichtig“ (Top 3 des Bereichs, `/api/heute/top3`) und was gerade
// im Hintergrund läuft (`/api/manni/auftraege`). Nichts davon rechnet hier — die Zahlen kommen vom Server.
// Audit 18.12.: Karten mit Was · Wofür · Bezug · Wirkung (FreigabeKarte, dieselbe wie im Dock); jede Antwort wird geprüft (`r.ok`) — Fehler und
// „leer“ sind zwei Zustände; Skelett statt „Lädt …“; abgefragt nur bei sichtbarem Tab und nur ab der Breite, in der die Spalte zu sehen ist
// (darunter zeigt das Dock die Freigaben als Blatt). Der Ticker trägt kein aria-live mehr (er tickt, ohne dass jemand gefragt hat).

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useSpace } from '@/hooks/useSpace';
import { Erklaert, Hinweis, Knopf, useMedien } from '../ui';
import { BEDEUTUNG_FARBE, FARBE } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { useMission } from './useMission';
import { FreigabenListe, Skelett, titelStil, useSichtbarLaden } from './Freigaben';
import { Auftraege } from './Auftraege';
import type { TickerZeile } from '@/lib/manni/ticker';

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
  return an && breit ? <MissionRechtsInhalt /> : null;
}

const abschnitt = { padding: 16, borderBottom: `1px solid ${FARBE.linieWeich}` } as const;

function MissionRechtsInhalt() {
  const { space } = useSpace();
  const [top, setTop] = useState<Laden<TopZeile[]>>({ wert: null, fehler: false });
  const [ticker, setTicker] = useState<Laden<TickerZeile[]>>({ wert: null, fehler: false });
  const [laeuft, setLaeuft] = useState(0);

  const laden = useCallback(() => {
    json<{ bereiche?: Record<string, TopBlock> }>(`/api/heute/top3?space=${space}`).then(d => {
      const b = d.bereiche?.[space];
      setTop({ wert: (b?.festgelegt?.zeilen ?? b?.vorschlag ?? []).slice(0, 3), fehler: false });
    }).catch(() => setTop(t => ({ ...t, fehler: true })));
    // Der Ticker gehört zum Business (die Route sperrt die Sicht Privat) — in Privat bleibt der Abschnitt weg.
    if (space === 'business') json<{ zeilen?: TickerZeile[] }>('/api/manni/ticker?space=business').then(d => setTicker({ wert: Array.isArray(d.zeilen) ? d.zeilen : [], fehler: false })).catch(() => setTicker(t => ({ ...t, fehler: true })));
    json<{ stand?: { laeuft?: number; offen?: number } }>('/api/manni/auftraege').then(d => setLaeuft(Number(d?.stand?.laeuft ?? 0) + Number(d?.stand?.offen ?? 0))).catch(() => undefined);
  }, [space]);
  useSichtbarLaden(laden, 60_000);

  const neuLaden = <Knopf leise onClick={laden}>Neu laden</Knopf>;

  return (
    <aside className="mission-rechts" aria-label="Plan und Freigaben">
      <section style={abschnitt} aria-busy={top.wert === null && !top.fehler}>
        <Erklaert erklaerung="manni.heuteWichtig" name="Heute wichtig"><h2 style={titelStil}>Heute wichtig</h2></Erklaert>
        <div style={{ marginTop: 8 }}>
          {top.fehler && top.wert === null ? <Hinweis art="kritisch" aktion={neuLaden}>Heute wichtig ist gerade nicht erreichbar.</Hinweis>
            : top.wert === null ? <Skelett zeilen={3} hoehe={20} />
              : top.wert.length === 0 ? <p style={{ fontSize: 13, color: FARBE.inkDim, margin: 0 }}>Nichts Dringendes in diesem Bereich.</p>
                : <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {top.wert.map(z => (
                      <li key={z.id} style={{ fontSize: 14, color: z.erledigt ? FARBE.inkLeise : FARBE.ink, textDecoration: z.erledigt ? 'line-through' : 'none' }}>
                        <Link href={WEG.aufgabe(z.id)} className={z.kritisch && !z.erledigt ? 'krit-puls' : undefined} style={{ color: 'inherit', textDecoration: 'inherit', display: 'inline-flex', alignItems: 'center', minHeight: 36 }}>{z.titel}</Link>
                      </li>
                    ))}
                  </ol>}
        </div>
        {laeuft > 0 && <p style={{ fontSize: 13, color: FARBE.inkDim, margin: '10px 0 0' }}>{laeuft === 1 ? 'Ein Auftrag läuft' : `${laeuft} Aufträge laufen`} im Hintergrund.</p>}
      </section>

      {space === 'business' && (
        <section style={{ ...abschnitt, maxHeight: '32vh', overflowY: 'auto' }} aria-busy={ticker.wert === null && !ticker.fehler}>
          <Erklaert erklaerung="manni.geradePassiert" name="Gerade passiert"><h2 style={titelStil}>Gerade passiert</h2></Erklaert>
          <div style={{ marginTop: 8 }}>
            {ticker.fehler && ticker.wert === null ? <Hinweis art="kritisch" aktion={neuLaden}>Der Ticker ist gerade nicht erreichbar.</Hinweis>
              : ticker.wert === null ? <Skelett zeilen={3} hoehe={18} />
                : ticker.wert.length === 0 ? <p style={{ fontSize: 13, color: FARBE.inkDim, margin: 0 }}>Seit drei Tagen nichts Neues in der Firma.</p>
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

      {space === 'business' && <Auftraege />}

      <section style={{ padding: 16, flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <FreigabenListe space={space} />
      </section>
    </aside>
  );
}
