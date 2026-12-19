'use client';

// ─── Markttraktion · Follow-up & Power Hour — Follow-up-Regeln (19.12., lib/crm/followup-regel.ts) ──────────────────────────────────
// Zeigt NUR die eigenen laufenden Regeln (Kontakt, Stichtag, Zustand, eigener Betreff — nie Mailtext) mit „Abbrechen“, dazu den Schalter der Instanz
// „Automatische Follow-ups“ (umschalten nur ein Inhaber; Vorgabe aus). Angelegt wird eine Regel im Gespräch mit Manni und per Klick an der Karte im
// Freigabe-Stapel — nie hier. Ohne Regeln und ohne Schalt-Recht zeigt die Karte nichts.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Hinweis, Schalter, Liste, Zeile, Knopf } from '../ui';
import { WEG } from '@/lib/wege';
import { datum } from './daten';
import type { RegelLage } from '@/lib/crm/followup-regel';

interface Stand { schalter: { an: boolean }; darfSchalten: boolean; regeln: RegelLage[] }
const ZUSTAND: Record<string, string> = { wartet: 'wartet', sendet: 'wird gesendet', gesendet: 'gesendet', karte: 'als Karte vorgelegt', entfaellt: 'entfällt' };

export function FollowupRegelnKarte({ heute }: { heute: string }) {
  const [d, setD] = useState<Stand | null>(null);
  const [fehler, setFehler] = useState('');
  const laden = useCallback(async () => {
    const r = await fetch('/api/crm/followup-regel', { cache: 'no-store' }).catch(() => null);
    if (r?.ok) setD(await r.json() as Stand);
  }, []);
  useEffect(() => { void laden(); }, [laden]);
  if (!d || (!d.regeln.length && !d.darfSchalten)) return null;
  const senden = async (body: Record<string, unknown>) => {
    setFehler('');
    const r = await fetch('/api/crm/followup-regel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setFehler(String(j.fehler ?? 'Nicht gespeichert.'));
    await laden();
  };
  return (
    <Karte i={1}>
      <Ueberschrift rechts={<span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{d.regeln.length ? `${d.regeln.length} laufend` : 'keine laufend'}</span>}>Follow-up-Regeln</Ueberschrift>
      <div style={{ display: 'grid', gap: 8 }}>
        <Schalter an={d.schalter.an} aus={!d.darfSchalten} onChange={an => void senden({ aktion: 'schalter', an })} erklaerung="followup.automatik">Automatische Follow-ups</Schalter>
        <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Eine Regel entsteht im Gespräch mit Manni („schick nach 3 Tagen ein Follow-up, falls keine Antwort kommt“) und erst mit deinem Klick an der Karte. Eine Antwort beendet sie.</span>
        {d.regeln.length > 0 && (
          <Liste>
            {d.regeln.map(r => {
              const s = r.stufen.find(x => x.zustand === 'wartet' || x.zustand === 'sendet') ?? r.stufen[r.stufen.length - 1];
              return (
                <Zeile key={r.id}
                  titel={<Link href={WEG.kontakt(r.kontakt)} style={{ color: C.ink }}>{s.betreff}</Link>}
                  unter={`${r.automatik ? 'automatisch' : 'als Karte zum Klick'} · Stufe ${s.nr} von ${r.stufen.length} · ${datum(s.faellig, heute)} · ${ZUSTAND[s.zustand] ?? s.zustand}`}
                  rechts={<Knopf leise onClick={async () => { await senden({ aktion: 'abbrechen', id: r.id }); }}>Abbrechen</Knopf>} />
              );
            })}
          </Liste>
        )}
        {!d.darfSchalten && <Hinweis art="info">Die Automatik schaltet ein Inhaber ein — bis dahin liegt am Stichtag eine Karte zum Klick bereit.</Hinweis>}
        {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
      </div>
    </Karte>
  );
}
