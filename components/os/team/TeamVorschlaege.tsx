'use client';

// ─── Team-Vorschläge (14.11., M8) — die EINE Stelle der Oberfläche, an der Inhaber über Eingaben von Team-Konten entscheiden ────────────
// „+ Person“ eines Team-Kontos traf eine vorhandene Person außerhalb seiner Freigabe; die Eingabe liegt als Vorschlag (lib/crm/team-vorschlaege.ts).
// Steht im Überblick der Markttraktion (Anker `#team-vorschlaege`, Ziel der Glocke). Daten nur über GET /api/team/vorschlaege (nur Inhaber —
// alle anderen bekommen 403, dann rendert die Karte nichts). Ohne offene Vorschläge: nichts.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Karte, Knopf, Hinweis, Zeile, Titel } from '../ui';
import { WEG } from '@/lib/wege';
import type { TeamVorschlag, TeamVorschlagAktion } from '@/lib/crm/team-vorschlaege';

type Eintrag = TeamVorschlag & { treffer: string | null };

const eingabeText = (v: Eintrag) => {
  const e = v.eingabe;
  return [`${e.vorname ?? ''} ${e.nachname ?? ''}`.trim(), e.email, e.telefon ?? e.mobil, e.position].filter(Boolean).join(' · ');
};

export function TeamVorschlaege() {
  const [liste, setListe] = useState<Eintrag[] | null>(null);
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);

  const laden = useCallback(async () => {
    const r = await fetch('/api/team/vorschlaege', { cache: 'no-store' }).catch(() => null);
    const x = r?.ok ? await r.json().catch(() => null) as { vorschlaege?: Eintrag[] } | null : null;
    setListe(x?.vorschlaege ?? null);
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const offen = (liste ?? []).filter(v => v.status === 'offen');
  if (!offen.length && !meldung) return null;

  const entscheiden = async (id: string, aktion: TeamVorschlagAktion) => {
    const r = await fetch('/api/team/vorschlaege', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, aktion }) }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    setMeldung(x?.ok
      ? { gut: true, text: aktion === 'freigeben' ? 'Person dem Team-Konto zugeordnet — sie steht jetzt in seiner Sicht.' : aktion === 'anhaengen' ? (x.gefuellt?.length ? 'Leere Felder ergänzt.' : 'Nichts zu ergänzen — alle Felder waren schon gefüllt.') : 'Vorschlag verworfen.' }
      : { gut: false, text: x?.fehler ?? 'Das ging gerade nicht — bitte noch einmal.' });
    await laden();
  };

  return (
    <div id="team-vorschlaege">
      <Karte i={0}>
        <div style={{ display: 'grid', gap: 8 }}>
          <Titel>Vorschläge von Team-Konten</Titel>
          {meldung && <Hinweis art={meldung.gut ? 'gut' : 'achtung'} rolle="status">{meldung.text}</Hinweis>}
          {offen.map(v => (
            <Zeile key={v.id} umbrechen
              titel={<>{eingabeText(v) || 'Ohne Angaben'}</>}
              unter={<>von {v.von} · steht schon in der Kartei als {v.treffer ? <Link href={WEG.akte(v.trefferId)}>{v.treffer}</Link> : 'Person (eingeschränkt oder nicht mehr vorhanden)'}</>}
              rechts={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Knopf leise onClick={async () => { await entscheiden(v.id, 'anhaengen'); }} ariaLabel="Leere Felder der vorhandenen Person ergänzen">Anhängen</Knopf>
                <Knopf leise onClick={async () => { await entscheiden(v.id, 'freigeben'); }} ariaLabel="Vorhandene Person dem Team-Konto zuordnen">Team-Konto zuordnen</Knopf>
                <Knopf leise onClick={async () => { await entscheiden(v.id, 'verwerfen'); }}>Verwerfen</Knopf>
              </div>} />
          ))}
        </div>
      </Karte>
    </div>
  );
}
