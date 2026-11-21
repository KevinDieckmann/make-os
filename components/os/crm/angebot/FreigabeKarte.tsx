'use client';
// ─── Freigabe eines Team-Angebots (14.11., Kevin: „Stellen + senden, Rabatt braucht Freigabe.“) ───────────────────────────────────────
// Ein Team-Konto stellt Katalog-Angebote zum Listenpreis selbst; weicht ein Entwurf ab (Rabatt, eigener Preis, freie Position …), fragt es
// hier an. Die Inhaberin bzw. der Inhaber (oder ein volles Mitglied) entscheidet per Klick — `freigabe-entscheiden` in /api/crm/angebot.
// Die Freigabe gilt für GENAU den Inhalt beim Entscheiden (Fingerabdruck am Server): ändert jemand danach etwas, braucht es eine neue.

import { useState } from 'react';
import type { AngebotFreigabe } from '@/lib/crm/typen';
import { Karte, Knopf, Hinweis, eingabe } from '../../ui';
import { LEUCHT } from '@/lib/make-one/design';
import { angebotPost, type AngebotMitStand } from './angebot-daten';

const datumDe = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** Offen = angefragt und noch nicht entschieden. */
export const freigabeWartet = (f: AngebotFreigabe | undefined): f is AngebotFreigabe => !!f && !f.ergebnis;

export function FreigabeKarte({ a, onNeu }: { a: AngebotMitStand; onNeu: (a: AngebotMitStand) => void }) {
  const [grund, setGrund] = useState('');
  const [ablehnen, setAblehnen] = useState(false);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'kritisch'; text: string } | null>(null);
  const f = a.freigabe;
  if (!f || a.status !== 'entwurf') return null;

  async function entscheiden(ergebnis: 'ja' | 'nein') {
    const r = await angebotPost({ aktion: 'freigabe-entscheiden', id: a.id, stand: a.stand, ergebnis, ...(ergebnis === 'nein' && grund.trim() ? { grund: grund.trim() } : {}) });
    if (!r.ok || !r.angebot) { if (r.aktuell) onNeu(r.aktuell); setMeldung({ art: 'kritisch', text: r.fehler ?? 'Nicht entschieden.' }); return; }
    onNeu(r.angebot);
    setAblehnen(false);
    setMeldung({ art: 'gut', text: String(r.text ?? (ergebnis === 'ja' ? 'Freigegeben.' : 'Abgelehnt.')) });
  }

  if (f.ergebnis) {
    return (
      <Hinweis art={f.ergebnis === 'ja' ? 'gut' : 'achtung'} titel={f.ergebnis === 'ja' ? 'Team-Angebot freigegeben' : 'Freigabe abgelehnt'}>
        {f.ergebnis === 'ja' ? 'Gilt für genau den Stand beim Freigeben — jede spätere Änderung braucht eine neue Freigabe.' : `Das Team sieht die Ablehnung am Angebot.${f.grund ? ` Grund: ${f.grund}` : ''}`}
        {f.entschiedenAm ? ` (${datumDe(f.entschiedenAm)})` : ''}
      </Hinweis>
    );
  }
  return (
    <Karte i={0} akzent={LEUCHT.business}>
      <div style={{ display: 'grid', gap: 10 }}>
        <strong>Ein Team-Konto bittet um Freigabe</strong>
        <span>Angefragt am {datumDe(f.am)}. Abweichungen vom Katalog:</span>
        <ul style={{ margin: 0, paddingLeft: 18 }}>{f.abweichungen.map(x => <li key={x}>{x}</li>)}</ul>
        {ablehnen && <input style={eingabe} value={grund} maxLength={300} placeholder="Grund (optional, sieht das Team)" onChange={e => setGrund(e.target.value)} aria-label="Grund der Ablehnung" />}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Knopf haupt onClick={async () => { await entscheiden('ja'); }}>Freigeben</Knopf>
          {ablehnen
            ? <Knopf onClick={async () => { await entscheiden('nein'); }}>Ablehnen</Knopf>
            : <Knopf leise onClick={() => setAblehnen(true)}>Ablehnen …</Knopf>}
        </div>
        {meldung && <Hinweis art={meldung.art}>{meldung.text}</Hinweis>}
      </div>
    </Karte>
  );
}
