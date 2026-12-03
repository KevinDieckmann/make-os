'use client';

// ─── Persönlicher Begrüßungs-Link (03.12., lib/zugang/begruessung.ts) ─────────────────────────────────────────────────
// Ein Inhaber erzeugt für ein bestehendes Konto seines Haushalts einen Link, der die Person mit Vornamen begrüßt. Anmelden geht
// damit nur mit ihrem eigenen Passwort; der Link gilt 14 Tage, ein neuer ersetzt den alten. Der Link wird nur hier einmal gezeigt.
import { useState } from 'react';
import { Karte, Knopf, Liste, Zeile, Leer, Ueberschrift, LEUCHT } from './ui';
import { FARBE as C, TYP } from '@/lib/make-one/design';

export function BegruessungsLink({ andere, i = 4 }: { andere: { speicher: string; name: string }[]; i?: number }) {
  const [link, setLink] = useState<{ fuer: string; name: string; link: string; bis: string } | null>(null);
  const [meldung, setMeldung] = useState('');
  async function erzeugen(speicher: string) {
    setMeldung('');
    const r = await fetch('/api/konto/begruessung', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ person: speicher }) })
      .then(x => x.json()).catch(() => ({ error: 'Der Server ist nicht erreichbar.' }));
    if (r.link) setLink({ fuer: speicher, name: r.name, link: r.link, bis: r.bis }); else setMeldung(r.error ?? 'Das hat nicht geklappt.');
  }
  const kopieren = async (t: string) => { try { await navigator.clipboard.writeText(t); setMeldung('Link kopiert — nur an diese Person weitergeben.'); } catch { setMeldung(t); } };
  const bis = link ? new Date(link.bis).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'long' }) : '';
  return (
    <Karte i={i} akzent={LEUCHT.schlaf}>
      <Ueberschrift farbe={LEUCHT.schlaf} erklaerung="konto.begruessung">Begrüßungs-Link</Ueberschrift>
      <Liste>
        {andere.length === 0 && <Leer>Noch niemand sonst hier. Wer schon ein Konto hat, bekommt hier einen persönlichen Link.</Leer>}
        {link && (
          <div style={{ padding: '14px 2px', borderBottom: `1px solid ${C.linie}`, display: 'grid', gap: 10 }}>
            <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>Für {link.name} · gilt bis {bis} · Anmelden nur mit dem eigenen Passwort</div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <Knopf onClick={() => kopieren(link.link)}>Link kopieren</Knopf>
              <span style={{ fontSize: TYP.bedien, color: C.inkLeise, wordBreak: 'break-all' }}>{link.link}</span>
            </div>
          </div>
        )}
        {andere.map(a => (
          <Zeile key={a.speicher} titel={a.name} unter="begrüßt mit Vornamen — das Passwort bleibt Pflicht"
            rechts={<Knopf leise onClick={async () => { await erzeugen(a.speicher); }}>{link?.fuer === a.speicher ? 'Neuer Link' : 'Link erzeugen'}</Knopf>} />
        ))}
        {meldung && <div style={{ fontSize: TYP.bedien, color: C.inkDim, padding: '8px 2px' }}>{meldung}</div>}
      </Liste>
    </Karte>
  );
}
