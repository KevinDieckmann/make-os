'use client';

// ─── Stammdaten › Einwand-Antworten (19.12.) — eigene Sätze je Einwand-Art, die Manni im Gespräch vorschlägt ───────────────────
// Liest/schreibt nur über /api/crm/einwaende (Stand/409, 413). Leer speichern = zurück auf den Standard. Nichts wird gesendet.

import { useCallback, useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Chip, Knopf, Liste, Zeile, LEUCHT, feld, Hinweis } from '../../ui';

interface ArtZeile { art: string; name: string; standard: string[]; eigene: string[] | null }
interface Daten { arten: ArtZeile[]; stand: string; grenzen: { jeArt: number; zeichen: number } }

export function Einwaende({ i = 0 }: { i?: number }) {
  const [d, setD] = useState<Daten | null>(null);
  const [offen, setOffen] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [meldung, setMeldung] = useState<string | null>(null);

  const laden = useCallback(async () => {
    const r = await fetch('/api/crm/einwaende', { cache: 'no-store' });
    const j = await r.json().catch(() => null);
    if (r.ok && j?.ok) setD({ arten: j.arten, stand: j.stand, grenzen: j.grenzen }); else setMeldung(j?.fehler ?? 'Einwand-Antworten nicht geladen.');
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const speichern = async (art: string, antworten: string[] | null) => {
    if (!d) return;
    const r = await fetch('/api/crm/einwaende', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ art, antworten, stand: d.stand }) });
    const j = await r.json().catch(() => null);
    if (r.ok && j?.ok) { setMeldung(antworten ? 'Gespeichert.' : 'Zurück auf den Standard.'); setOffen(null); await laden(); return; }
    setMeldung(j?.fehler ?? 'Nicht gespeichert.');
    if (r.status === 409) await laden();
  };

  if (!d) return <Karte i={i}><Ueberschrift>Einwand-Antworten</Ueberschrift><div style={{ fontSize: TYP.bedien, color: C.inkDim }}>{meldung ?? 'Lädt …'}</div></Karte>;
  return (
    <Karte i={i}>
      <Ueberschrift rechts={`${d.arten.filter(a => a.eigene).length} eigene`}>Einwand-Antworten</Ueberschrift>
      <div style={{ fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.5, marginBottom: 10 }}>
        Diese Sätze schlägt Manni vor, wenn im Gespräch ein Einwand fällt. Eigene Sätze ersetzen den Standard der Art — je Zeile ein Satz, höchstens {d.grenzen.jeArt} Sätze mit je {d.grenzen.zeichen} Zeichen.
      </div>
      {meldung && <Hinweis art="info">{meldung}</Hinweis>}
      <Liste>
        {d.arten.map(a => (
          <div key={a.art}>
            <Zeile titel={a.name} unter={(a.eigene ?? a.standard)[0]}
              rechts={<div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Chip farbe={a.eigene ? LEUCHT.gut : C.inkDim}>{a.eigene ? 'eigene' : 'Standard'}</Chip>
                <Knopf leise onClick={() => { setOffen(offen === a.art ? null : a.art); setText((a.eigene ?? a.standard).join('\n')); setMeldung(null); }}>{offen === a.art ? 'Schließen' : 'Bearbeiten'}</Knopf>
              </div>} />
            {offen === a.art && (
              <div style={{ display: 'grid', gap: 8, padding: '4px 0 12px' }}>
                <textarea value={text} onChange={e => setText(e.target.value)} rows={Math.max(3, text.split('\n').length + 1)} aria-label={`Antworten für ${a.name}, je Zeile ein Satz`}
                  style={{ ...feld, fontSize: 16, lineHeight: 1.5, padding: '10px 12px', resize: 'vertical' }} />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Knopf haupt onClick={async () => { await speichern(a.art, text.split('\n').map(x => x.trim()).filter(Boolean)); }}>Speichern</Knopf>
                  {a.eigene && <Knopf leise onClick={async () => { await speichern(a.art, null); }}>Auf Standard zurück</Knopf>}
                </div>
              </div>
            )}
          </div>
        ))}
      </Liste>
    </Karte>
  );
}
