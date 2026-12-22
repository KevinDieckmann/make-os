'use client';

// ─── Vision Control › „Morgen mit Manni“ anbieten (22.12., MANNI_5X_PLAN.md › A4) ─────────────────────────────────────────────────────────
// Einmal am Tag, morgens, in der Ruhe: ein ruhiges Angebot „Morgen starten“ — nie von selbst gestartet, nie über ein laufendes Briefing gelegt (die Ruhe
// zeigt es erst, wenn das Welt-Briefing durch ist). Die Regel ist rein (`morgenAnbieten`, lib/ablauf/morgen-regeln.ts): nur morgens, nur wenn heute in
// DIESEM Bereich noch kein Morgen gestartet wurde (der Server sagt es über GET /api/manni/ablauf), nie solange ein Ablauf läuft, nie nach „Heute nicht“.
// Gestartet wird per Klick über `ablaufPerKnopf` (POST /api/manni/ablauf, ohne Modell). „Heute nicht“ ist nur ein Merker in diesem Gerät.

import { useCallback, useEffect, useState } from 'react';
import { Knopf } from '../ui';
import { ablaufAdresse } from './useAblauf';
import { ablaufPerKnopf } from './entscheiden';
import { FARBE } from '@/lib/make-one/design';
import { localDay, tagVon } from '@/lib/zeit';
import { berlinerStunde } from '@/lib/manni/huelle';
import { morgenAnbieten, morgenArtFuer, morgenNeinSchluessel } from '@/lib/ablauf/morgen-regeln';
import type { MissionModus } from '@/lib/manni/modus';

const nein = (modus: MissionModus): string | null => { try { return window.localStorage.getItem(morgenNeinSchluessel(modus)); } catch { return null; } };

export function MorgenAngebot({ modus }: { modus: MissionModus }) {
  const [zeigen, setZeigen] = useState(false);
  const [meldung, setMeldung] = useState('');

  const pruefen = useCallback(async () => {
    const jetzt = new Date();
    const basis = { bereich: modus, heute: localDay(jetzt), stunde: berlinerStunde(jetzt), neinAm: nein(modus) };
    // Erst die reine Regel ohne Abruf (Nachmittag, „Heute nicht“) — nur dann lesen, ob heute schon ein Morgen lief.
    if (!morgenAnbieten({ ...basis, ablaeufe: [] })) { setZeigen(false); return; }
    const d = await fetch(ablaufAdresse(modus), { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null) as
      { laufend?: { art: string; start: string; zustand: string }[]; beendet?: { art: string; start: string; zustand: string }[] } | null;
    if (!d) { setZeigen(false); return; } // nicht gelesen ≠ „lief noch nicht“ — dann lieber nichts anbieten
    const ablaeufe = [...(d.laufend ?? []), ...(d.beendet ?? [])].map(a => ({ art: a.art, startTag: tagVon(a.start), zustand: a.zustand }));
    setZeigen(morgenAnbieten({ ...basis, ablaeufe }));
  }, [modus]);

  useEffect(() => {
    void pruefen();
    const neu = () => { void pruefen(); };
    window.addEventListener('make-mission-neu', neu);
    return () => window.removeEventListener('make-mission-neu', neu);
  }, [pruefen]);

  if (!zeigen && !meldung) return null;
  if (!zeigen) return <p className="vision-hinweis" role="status">{meldung}</p>;

  const starten = async () => {
    const r = await ablaufPerKnopf(modus, morgenArtFuer(modus));
    setMeldung(r.ok ? r.meldung : r.fehler);
    setZeigen(false);
  };
  const heuteNicht = () => {
    try { window.localStorage.setItem(morgenNeinSchluessel(modus), localDay()); } catch { /* ohne Speicher bleibt es bis zum Neuladen weg */ }
    setZeigen(false);
  };

  return (
    <div className="vision-morgen-angebot" role="region" aria-label="Morgen mit Manni" style={{ display: 'grid', gap: 10, justifyItems: 'center', textAlign: 'center', maxWidth: 520 }}>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: FARBE.inkDim }}>
        {modus === 'privat'
          ? 'Morgen mit Manni: kurz die Welt, dann dein Tag, Routinen, Familie und die offenen Freigaben.'
          : 'Morgen mit Manni: kurz die Welt, dann dein Tag, die Sales-Top-3 und die offenen Freigaben.'}
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Knopf haupt onClick={starten}>Morgen starten</Knopf>
        <Knopf leise onClick={heuteNicht}>Heute nicht</Knopf>
      </div>
    </div>
  );
}
