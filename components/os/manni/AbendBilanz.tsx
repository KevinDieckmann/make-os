'use client';

// ─── Vision Control › Tagesbilanz am Abend (19.12.) ─────────────────────────────────────────────────────────────────────────────────────
// Ab 17 Uhr (Berliner Zeit) steht in der Ruhe statt des Morgen-Briefings eine ruhige Karte: „Heute erledigt · Noch offen · Morgen“ — gerechnet auf dem
// Server aus den Daten der Person (lib/manni/tagesbericht.ts), je Modus getrennt. Jede Zeile trägt Zahl + Wort und öffnet ihren Ort; „Für heute weg“
// merkt sich NUR das Gerät (Schlüssel aus Person, Tag und Modus, keine Inhalte — liefert der Server als `weg`). Zeichnet nur, rechnet nichts.
// Liest nur: GET /api/manni/tagesbilanz?space= (ETag) — beim Öffnen, bei `make-mission-neu`, beim Zurückkehren in den Tab und alle fünf Minuten.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Knopf, Erklaert } from '../ui';
import { FARBE, VISION } from '@/lib/make-one/design';
import { BLOCK_NAME, type BilanzBlock, type BilanzZeile } from '@/lib/manni/tagesbericht';
import type { MissionModus } from '@/lib/manni/modus';

interface Antwort { ok: boolean; tag: string; abend: boolean; bloecke: BilanzBlock[]; satz: string; weg: string }

/** Höchstens so oft fragt die Karte nach (die Bilanz ändert sich am Abend langsam). */
export const BILANZ_TAKT_MS = 300_000;

const weggeklickt = (schluessel: string) => { try { return window.localStorage.getItem(schluessel) === '1'; } catch { return false; } };

export function AbendBilanz({ modus }: { modus: MissionModus }) {
  const [daten, setDaten] = useState<Antwort | null>(null);
  const [weg, setWeg] = useState(false);

  const laden = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    const r = await fetch(`/api/manni/tagesbilanz?space=${modus}`).then(x => (x.ok ? x.json() as Promise<Antwort> : null)).catch(() => null);
    setDaten(r);
    setWeg(!!r?.weg && weggeklickt(r.weg));
  }, [modus]);

  useEffect(() => {
    void laden();
    const iv = window.setInterval(() => void laden(), BILANZ_TAKT_MS);
    const neu = () => void laden();
    window.addEventListener('make-mission-neu', neu);
    document.addEventListener('visibilitychange', neu);
    return () => { window.clearInterval(iv); window.removeEventListener('make-mission-neu', neu); document.removeEventListener('visibilitychange', neu); };
  }, [laden]);

  if (!daten?.ok || !daten.abend || weg) return null;
  const akzent = VISION[modus].akzent;
  const wegklicken = () => { try { window.localStorage.setItem(daten.weg, '1'); } catch { /* ohne Speicher bleibt sie stehen */ } setWeg(true); };

  return (
    <section aria-label="Tagesbilanz" style={{ marginTop: 18, width: 'min(560px, 92%)', textAlign: 'left', display: 'grid', gap: 12, padding: '20px 24px', borderRadius: 22, background: `linear-gradient(160deg, ${VISION.lese.oben}, ${VISION.lese.unten})`, border: `1px solid ${VISION.rand}`, backdropFilter: 'blur(14px) saturate(1.1)', WebkitBackdropFilter: 'blur(14px) saturate(1.1)', boxShadow: `0 20px 60px ${VISION.schatten}` }}>
      <Erklaert erklaerung="manni.tagesbilanz" name="Tagesbilanz">
        <span style={{ fontSize: 12, letterSpacing: '.14em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: akzent }}>Dein Tag in Zahlen</span>
      </Erklaert>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: FARBE.ink }}>{daten.satz}</p>
      {daten.bloecke.map(b => <Block key={b.art} b={b} akzent={akzent} />)}
      <div><Knopf leise onClick={wegklicken} ariaLabel="Tagesbilanz für heute ausblenden">Für heute weg</Knopf></div>
    </section>
  );
}

function Block({ b, akzent }: { b: BilanzBlock; akzent: string }) {
  return (
    <div>
      <div style={{ fontSize: 13, letterSpacing: '.12em', textTransform: 'uppercase', color: FARBE.inkDim, marginBottom: 4 }}>{BLOCK_NAME[b.art]}</div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
        {b.zeilen.map(z => <Zeile key={z.schluessel} z={z} morgen={b.art === 'morgen'} akzent={akzent} />)}
        {!!b.weitere && <li style={{ fontSize: 13, color: FARBE.inkLeise, padding: '4px 0' }}>und {b.weitere} {b.weitere === 1 ? 'weitere Fälligkeit' : 'weitere Fälligkeiten'}</li>}
      </ul>
    </div>
  );
}

function Zeile({ z, morgen, akzent }: { z: BilanzZeile; morgen: boolean; akzent: string }) {
  const zahl = morgen ? (z.zeit ? `${z.zeit} Uhr` : '·') : `${z.mindestens ? 'mind. ' : ''}${z.anzahl}`;
  const inhalt = (
    <span style={{ display: 'flex', alignItems: 'baseline', gap: 10, minHeight: 44, padding: '6px 0', color: FARBE.ink }}>
      <span style={{ minWidth: morgen ? 72 : 40, textAlign: 'right', fontSize: morgen ? 14 : 20, fontWeight: morgen ? 400 : 300, color: akzent, fontVariantNumeric: 'tabular-nums' }}>{zahl}</span>
      <span style={{ fontSize: 15, lineHeight: 1.4 }}>
        {z.wort}
        {!!z.zahlen?.length && <span style={{ color: FARBE.inkDim, fontSize: 13 }}> — {z.zahlen.map(x => `${x.anzahl} ${x.wort}`).join(', ')}</span>}
      </span>
    </span>
  );
  return <li>{z.href ? <Link href={z.href} style={{ textDecoration: 'none', color: 'inherit' }}>{inhalt}</Link> : inhalt}</li>;
}
