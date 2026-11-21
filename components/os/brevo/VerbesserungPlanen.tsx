'use client';

// ─── „Verbesserung planen“ — Fenster an einer roten oder gelben Kennzahl (Paket B, 13.11.) ────────────────────────────────────────
// Ein Klick legt EINE Maßnahme an: Ziel, Meilenstein oder Aufgabe im Bereich Business, Titel „<Kennzahl> verbessern“. Geschrieben wird nur über
// die vorhandenen Schreibwege (Körper aus lib/brevo/massnahme.ts `massnahmeAnfrage`); die Kennung der Kennzahl steht als Marke im Text.

import { useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Knopf, Segmente, Hinweis } from '../ui';
import { Fenster } from '../Fenster';
import { neueKennung } from '@/lib/kennung';
import { MASSNAHME_ARTEN, massnahmeAnfrage, massnahmeTitel, type MassnahmeArt } from '@/lib/brevo/massnahme';
import type { KennzahlStand } from '@/lib/kennzahlen/kern';
import { WEG } from '@/lib/wege';

export function VerbesserungPlanen({ k, onZu, onAngelegt }: { k: KennzahlStand; onZu: () => void; onAngelegt: () => void }) {
  const [art, setArt] = useState<MassnahmeArt>('aufgabe');
  const [fehler, setFehler] = useState<string | null>(null);
  const [fertig, setFertig] = useState<{ art: MassnahmeArt; href: string; schonDa: boolean } | null>(null);
  const wahl = MASSNAHME_ARTEN.find(a => a.id === art)!;

  const anlegen = async () => {
    setFehler(null);
    const id = neueKennung(art === 'ziel' ? 'z' : 'ms');
    const a = massnahmeAnfrage(art, { id: k.id, label: k.label, ampel: k.ampel, anzeige: k.anzeige }, id);
    const r = await fetch(a.url, { method: a.method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a.body) }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || x?.ok === false) { setFehler(x?.error ?? x?.fehler ?? 'Nicht angelegt — bitte noch einmal versuchen.'); return; }
    // Die Aufgaben-Route legt eine gleichnamige offene Aufgabe nicht doppelt an (`duplikat`) — dann zeigt der Link auf die vorhandene.
    setFertig({ art, schonDa: !!x?.duplikat, href: art === 'aufgabe' ? (typeof x?.id === 'string' && x.id ? WEG.aufgabe(x.id) : WEG.aufgaben({ space: 'business' })) : art === 'ziel' ? WEG.ziel(id) : WEG.meilenstein(id) });
  };

  return (
    <Fenster breit={520} onZu={fertig ? onAngelegt : onZu} titel={massnahmeTitel(k.label)}>
      {fertig ? (
        <>
          <Hinweis art="gut" rolle="status">{fertig.schonDa ? 'Diese Aufgabe gibt es schon offen — nicht doppelt angelegt.' : `${MASSNAHME_ARTEN.find(a => a.id === fertig.art)?.label} angelegt — im Bereich Business.`}</Hinweis>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Knopf haupt onClick={onAngelegt}>Fertig</Knopf>
            <Knopf leise href={fertig.href}>Ansehen</Knopf>
          </div>
        </>
      ) : (
        <>
          <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.5 }}>Als was soll die Verbesserung geplant werden? Die Kennzahl steht im Text — so zählt die Kachel „Maßnahmen offen“.</div>
          <Segmente liste={MASSNAHME_ARTEN.map(a => ({ id: a.id, label: a.label }))} aktiv={art} onWahl={setArt} />
          <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{wahl.satz}</div>
          {fehler && <Hinweis art="kritisch" rolle="alert">{fehler}</Hinweis>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Knopf haupt onClick={anlegen}>{wahl.label} anlegen</Knopf>
            <Knopf leise onClick={onZu}>Abbrechen</Knopf>
          </div>
        </>
      )}
    </Fenster>
  );
}
