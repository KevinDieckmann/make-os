'use client';

// ─── Private App — Makis Freigaben an Ort und Stelle (29.11., Go-live privat) ─────────────────────────────────────────────────────────
// In der privaten Instanz gibt es die Seite `/os/stapel` nicht (SEITEN_NICHT_PRIVAT) — der Chip „✋ n“ im Maki-Fenster führte ins Leere.
// Hier werden Makis offene Vorschläge deshalb dort entschieden, wo man sie sieht: im Maki-Fenster und im Raum „Heute“. KEIN neuer
// Schreibweg: dieselbe Route `/api/manni/stapel` wie Manni › Freigaben (GET mit `?space=privat`, POST `{ id, entscheidung, stand }`).
// Ohne Bereich (409 `bereich-fehlt`) setzt der Knopf zuerst `privat` (POST `{ aktion: 'bereich' }`, wie in Manni › Freigaben) und gibt dann
// frei — in der privaten App gibt es nur diesen einen Bereich. Veraltet (409) → neu laden, nie still übernehmen.

import { useCallback, useEffect, useState } from 'react';
import { vorschlagAnzeige, type VorschlagFuerAnzeige } from '@/lib/manni/vorschlag-anzeige';

interface Offen extends VorschlagFuerAnzeige { id: string; status?: string; stand?: string }

export function MakiFreigaben({ zuhause, onGeaendert, titel }: { zuhause?: boolean; onGeaendert?: () => void; titel?: string }) {
  const [liste, setListe] = useState<Offen[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState<string | null>(null);

  const laden = useCallback(async () => {
    try {
      const r = await fetch('/api/manni/stapel?space=privat', { cache: 'no-store' });
      const d = (await r.json()) as { vorschlaege?: Offen[] };
      setListe((d.vorschlaege ?? []).filter(v => v.status === 'offen'));
    } catch { setListe([]); }
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const post = async (body: Record<string, unknown>) => {
    const r = await fetch('/api/manni/stapel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; code?: string; text?: string; vorschlag?: { stand?: string } };
    return { status: r.status, ...d };
  };

  const entscheide = async (v: Offen, entscheidung: 'freigeben' | 'ablehnen') => {
    setLaeuft(v.id); setFehler(null);
    try {
      let a = await post({ id: v.id, entscheidung, stand: v.stand });
      if (a.status === 409 && a.code === 'bereich-fehlt') {
        const b = await post({ aktion: 'bereich', id: v.id, bereich: 'privat', stand: a.vorschlag?.stand ?? v.stand });
        a = b.ok ? await post({ id: v.id, entscheidung, stand: b.vorschlag?.stand }) : b;
      }
      if (!a.ok) setFehler(a.error ?? a.text ?? 'Das hat nicht geklappt — bitte noch einmal.');
    } catch { setFehler('Keine Verbindung — nichts entschieden.'); }
    setLaeuft(null);
    await laden();
    onGeaendert?.();
  };

  if (!liste?.length && !fehler) return null;
  const knopf = zuhause ? 'zh-knopf' : undefined;
  const pille = zuhause ? 'zh-pille' : undefined;
  const ziel = { minHeight: 44, padding: '0 14px', borderRadius: 12, cursor: 'pointer' } as const;
  return (
    <section aria-label="Makis Vorschläge" style={{ display: 'grid', gap: 10 }}>
      <h3 className={zuhause ? 'zh-abschnitt-titel' : undefined} style={zuhause ? undefined : { fontSize: 13, margin: 0 }}>{titel ?? 'Maki fragt dich'}</h3>
      {fehler && <p role="alert" className={zuhause ? 'zh-hinweis' : undefined} style={{ margin: 0 }}>{fehler}</p>}
      {(liste ?? []).map(v => {
        const a = vorschlagAnzeige(v);
        return (
          <div key={v.id} style={{ display: 'grid', gap: 6, ...(zuhause ? { padding: '14px 16px', background: '#FFFFFF', borderRadius: 18 } : { padding: '8px 0' }) }}>
            <strong style={{ fontSize: 15 }}>{a.titel}</strong>
            <span className={zuhause ? 'zh-klein' : undefined} style={{ fontSize: 13 }}>{a.was}</span>
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className={knopf} style={zuhause ? undefined : ziel} disabled={laeuft === v.id} aria-busy={laeuft === v.id} onClick={() => void entscheide(v, 'freigeben')}>Ja, machen</button>
              <button type="button" className={pille} style={zuhause ? undefined : ziel} disabled={laeuft === v.id} onClick={() => void entscheide(v, 'ablehnen')}>Nein</button>
            </span>
          </div>
        );
      })}
    </section>
  );
}
