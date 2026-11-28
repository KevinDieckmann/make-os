'use client';

// ─── Einstellungen › Warteliste (28.11., Landingpage der privaten App) ──────────────────────────────────────────────────────────────
// Nur der Inhaber: die Anfragen von `/willkommen` lesen und einzeln löschen. Die Route filtert serverseitig (GET/DELETE `nurInhaber`) —
// ein anderes Konto bekommt 403 und sieht hier nur den Hinweis. Nichts wird verschickt: geantwortet wird von Hand (Adresse kopieren).

import { useCallback, useEffect, useState } from 'react';
import { Inbox } from 'lucide-react';
import { Seite, Karte, Hinweis, Knopf, Leerzustand, useRueckfrage } from './ui';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import type { WartelisteEintrag } from '@/lib/warteliste/regeln';

type Stand = { art: 'laedt' } | { art: 'gesperrt' } | { art: 'fehler'; text: string } | { art: 'da'; an: boolean; eintraege: WartelisteEintrag[] };

const tag = (iso: string) => { try { return new Date(iso).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }); } catch { return iso.slice(0, 10); } };

export function WartelisteView() {
  const [stand, setStand] = useState<Stand>({ art: 'laedt' });
  const [meldung, setMeldung] = useState<string | null>(null);
  const { bestaetigen, dialog } = useRueckfrage();
  const laden = useCallback(async () => {
    try {
      const r = await fetch('/api/warteliste', { cache: 'no-store' });
      if (r.status === 403) { setStand({ art: 'gesperrt' }); return; }
      const j = await r.json().catch(() => null) as { ok?: boolean; an?: boolean; eintraege?: WartelisteEintrag[]; fehler?: string } | null;
      if (!r.ok || !j?.ok) { setStand({ art: 'fehler', text: j?.fehler ?? `Fehler ${r.status}` }); return; }
      setStand({ art: 'da', an: !!j.an, eintraege: j.eintraege ?? [] });
    } catch { setStand({ art: 'fehler', text: 'Keine Verbindung.' }); }
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const loeschen = async (e: WartelisteEintrag) => {
    if (!(await bestaetigen({ titel: 'Eintrag löschen?', text: 'Der Eintrag wird endgültig von der Warteliste entfernt.', ja: 'Löschen', gefahr: true }))) return;
    const r = await fetch('/api/warteliste', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: e.id }) });
    const j = await r.json().catch(() => null) as { fehler?: string } | null;
    setMeldung(r.ok ? 'Gelöscht.' : (j?.fehler ?? `Nicht gelöscht (Fehler ${r.status}).`));
    await laden();
  };

  return (
    <Seite titel="Warteliste">
      {dialog}
      {stand.art === 'laedt' && <Hinweis art="info">Lädt …</Hinweis>}
      {stand.art === 'gesperrt' && <Hinweis art="achtung">Die Warteliste sieht nur der Inhaber.</Hinweis>}
      {stand.art === 'fehler' && <Hinweis art="kritisch">{stand.text}</Hinweis>}
      {meldung && <Hinweis art="info">{meldung}</Hinweis>}
      {stand.art === 'da' && !stand.an && <Hinweis art="info">Die Landingpage ist in dieser Instanz gerade aus — es kommen keine neuen Anfragen.</Hinweis>}
      {stand.art === 'da' && !stand.eintraege.length && (
        <Leerzustand symbol={<Inbox size={26} />} titel="Noch keine Anfragen">Neue Anfragen von der Landingpage erscheinen hier — und als Hinweis in der Glocke.</Leerzustand>
      )}
      {stand.art === 'da' && stand.eintraege.map((e, i) => (
        <Karte key={e.id} i={i}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0, flex: '1 1 220px' }}>
              <div style={{ fontSize: TYP.body, color: C.ink, fontWeight: 600, overflowWrap: 'anywhere' }}>{e.namen}</div>
              <div style={{ fontSize: TYP.bedien, color: C.inkDim, marginTop: 4, overflowWrap: 'anywhere' }}><a href={`mailto:${e.email}`} style={{ color: C.aktiv }}>{e.email}</a></div>
              {e.wer && <p style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.5, margin: '8px 0 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{e.wer}</p>}
              <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginTop: 8 }}>
                Eingetragen {tag(e.angelegt)}{e.geaendert !== e.angelegt ? ` · zuletzt ${tag(e.geaendert)}` : ''} · Hinweis zur Kenntnis genommen (Fassung {e.kenntnisnahme.fassung})
              </div>
            </div>
            <Knopf leise onClick={async () => { await loeschen(e); }}>Löschen</Knopf>
          </div>
        </Karte>
      ))}
    </Seite>
  );
}
