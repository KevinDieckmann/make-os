'use client';

// ─── Markttraktion als Kennzahlen-Seite, wenn Brevo das CRM führt (Paket B, 13.11.) ──────────────────────────────────────────────
// Kevin 13.11.: „Alles passiert in Brevo — MAKE OS holt nur die Kennzahlen, zeigt Markttraktion als Kennzahlen und plant Verbesserungen.“
// Der Überblick der Markttraktion zeigt dann NUR den Traktions-Index aus /api/crm/traktion (EIN Abruf über `useTraktion`, dieselbe Ansicht
// `IndexAnsicht` wie Business und Privat: Ampel, Verlauf, „Wie wird das gemessen“ im Fenster der Kachel), dazu den Stand des Abgleichs,
// „Jetzt abgleichen“ und „In Brevo öffnen“. An jeder roten oder gelben Kachel: „Verbesserung planen“ (./VerbesserungPlanen.tsx) und
// „n Maßnahmen offen“. Ohne den Schalter rendert die Markttraktion diese Komponente nie.

import { useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Knopf, Hinweis, Chip, Leer, LEUCHT } from '../ui';
import { IndexAnsicht } from '../kennzahlen/IndexAnsicht';
import { useTraktion, WELT_FARBE } from '../crm/Ueberblick';
import { BREVO_HINWEIS_TEXT } from '@/lib/brevo/sicht';
import { BREVO_LINK } from '@/lib/brevo/traktion';
import { verbesserbar, massnahmenText } from '@/lib/brevo/massnahme';
import type { KennzahlStand } from '@/lib/kennzahlen/kern';
import { VerbesserungPlanen } from './VerbesserungPlanen';
import { NeueKunden } from './NeueKunden';

const FARBEN: Record<string, string> = { ...WELT_FARBE, grundlage: C.inkLeise };

const GRUND: Record<string, string> = { aus: 'Brevo ist nicht eingerichtet.', pause: 'Brevo bremst gerade — der nächste Abgleich läuft nach der Pause.', frisch: 'Die Zahlen sind schon frisch.', abgelehnt: 'Brevo hat den Schlüssel abgelehnt — bitte unter Einstellungen › Verbindungen prüfen.', fehler: 'Der Abgleich ging gerade nicht.' };

const standText = (iso: string | null | undefined): string => {
  if (!iso) return 'Noch kein Abgleich mit Brevo.';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Noch kein Abgleich mit Brevo.';
  return `Letzter Abgleich: ${d.toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
};

export function BrevoKennzahlen({ hinweis }: { hinweis: boolean }) {
  const { d, fehler, laden } = useTraktion();
  const [plan, setPlan] = useState<KennzahlStand | null>(null);
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);

  const abgleichen = async () => {
    const r = await fetch('/api/brevo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'abgleichen' }) }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    setMeldung(x?.ok ? { text: x.lauf?.ok === false ? GRUND[x.lauf.grund] ?? 'Abgleich übersprungen.' : 'Abgleich gelaufen — die Zahlen sind frisch.', gut: x.lauf?.ok !== false || x.lauf?.grund === 'frisch' } : { text: x?.fehler ?? 'Der Abgleich ging gerade nicht.', gut: false });
    await laden();
  };

  if (!d) return <Karte i={0}>{fehler ? <Hinweis art="kritisch" aktion={<Knopf leise onClick={() => laden()}>Noch einmal</Knopf>}>Kennzahlen konnten nicht geladen werden: {fehler}</Hinweis> : <Leer>Lädt …</Leer>}</Karte>;
  const b = d.brevo;
  const massnahmen = b?.massnahmen ?? {};

  return (
    <>
      {hinweis && <Hinweis art="info" titel="Läuft jetzt in Brevo">{BREVO_HINWEIS_TEXT}</Hinweis>}
      {meldung && <Hinweis art={meldung.gut ? 'gut' : 'achtung'} rolle="status">{meldung.text}</Hinweis>}
      <NeueKunden />
      <IndexAnsicht d={{ pi: d.index, ...d.indexVerlauf }} name="Traktion" chip="Traktions-Index" farben={FARBEN} scope="markttraktion" fadenLinie
        chips={<>
          <Chip farbe={b?.zustand === 'fehler' ? LEUCHT.kritisch : LEUCHT.puls}>aus Brevo</Chip>
          <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{standText(b?.letzterErfolg)}</span>
        </>}
        kopfRechts={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Knopf leise onClick={abgleichen} ariaLabel="Kennzahlen jetzt aus Brevo abgleichen">Jetzt abgleichen</Knopf>
          <Knopf leise href={b?.link ?? BREVO_LINK} ariaLabel="Brevo in neuem Tab öffnen">In Brevo öffnen</Knopf>
        </div>}
        schwelleSenden={schwelle => fetch('/api/crm/traktion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ schwelle }) }).then(r => r.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung.' }))}
        onGespeichert={() => void laden()}
        kachelFuss={k => {
          const offen = massnahmenText(massnahmen[k.id]);
          if (!verbesserbar(k.ampel) && !offen) return null;
          return (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {verbesserbar(k.ampel) && <Knopf leise onClick={() => setPlan(k)} ariaLabel={`Verbesserung für ${k.label} planen`}>Verbesserung planen</Knopf>}
              {offen && <span style={{ fontSize: TYP.bedien, color: C.inkDim }}>{offen}</span>}
            </div>
          );
        }}
        hinweis={<>Gezählt wird in Brevo — MAKE OS holt einmal je Stunde nur Summen je Tag (keine Personen, keine Namen). Punkte je Kennzahl: an der roten Schwelle 20, an der grünen 100, dazwischen linear; gesamt als gewichtetes geometrisches Mittel aus Sales, Marketing und Event. Ein Klick auf eine Kachel zeigt, wie sie gemessen wird.</>} />
      {plan && <VerbesserungPlanen k={plan} onZu={() => setPlan(null)} onAngelegt={() => { setPlan(null); void laden(); }} />}
    </>
  );
}
