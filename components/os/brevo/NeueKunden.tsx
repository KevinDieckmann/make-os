'use client';

// ─── „Neuer Kunde: Projekt starten“ (Brevo Paket C, 13.11.) ──────────────────────────────────────────────────────────────────────────
// Die EINE Stelle der Oberfläche für Karten gewonnener Brevo-Deals (dazu die Glocke). Steht im Überblick der Markttraktion, wenn Brevo das
// CRM führt (Anker `#neue-kunden`). Daten nur über GET /api/brevo/gewonnen — der Server filtert (Inhaber und volle Mitglieder alle, ein Konto
// „nur Business“ nur die eigenen); „Projekt starten“/„Verwerfen“ über POST mit dem Stand der Karte (409 → neu laden). Nichts geht nach außen.
// Ohne Karten rendert die Komponente nichts (keine leere Fläche).

import { useCallback, useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Knopf, Hinweis, Chip, Zeile, Titel, LEUCHT, eingabe } from '../ui';
import { GesellschaftWahl } from '../crm/GesellschaftWahl';
import { WEG } from '@/lib/wege';
import type { GewonnenKarte } from '@/lib/brevo/gewonnen';
import type { Gesellschaft } from '@/lib/crm/typen';

interface Antwort { ok: boolean; karten?: GewonnenKarte[]; uebergangen?: number; gesellschaft?: string | null; fehler?: string }

const euro = (n: number | null): string | null => (n === null ? null : n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }));

export function NeueKunden() {
  const [d, setD] = useState<Antwort | null>(null);
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);

  const laden = useCallback(async () => {
    const r = await fetch('/api/brevo/gewonnen', { cache: 'no-store' }).catch(() => null);
    const x = r ? await r.json().catch(() => null) as Antwort | null : null;
    // Prüfung 13.11. (B6): 503 „nicht lesbar“ bzw. kein Netz → sichtbar statt verschwunden; 403/404 (keine Sicht) → nichts.
    setD(r?.ok ? x : r === null ? { ok: false, fehler: 'MAKE OS ist gerade nicht erreichbar.' } : r.status === 503 ? { ok: false, fehler: x?.fehler ?? 'Neue Kunden aus Brevo sind gerade nicht lesbar.' } : null);
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const offen = (d?.karten ?? []).filter(k => k.status === 'offen');
  const neulich = (d?.karten ?? []).filter(k => k.status === 'gestartet').slice(0, 3);
  if (d && !d.ok && d.fehler) {
    return (
      <Karte id="neue-kunden">
        <div style={{ display: 'grid', gap: 8 }}>
          <Hinweis art="kritisch" titel="Neuer Kunde: Projekt starten" rolle="status">{d.fehler}</Hinweis>
          <div><Knopf onClick={laden}>Neu laden</Knopf></div>
        </div>
      </Karte>
    );
  }
  if (!d?.ok || (!offen.length && !neulich.length && !d.uebergangen)) return null;

  const senden = async (body: Record<string, unknown>): Promise<boolean> => {
    const r = await fetch('/api/brevo/gewonnen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    if (x?.ok) {
      const hinweise: string[] = x.karte?.gestartet?.hinweise ?? [];
      setMeldung({ text: body.aktion === 'starten' ? `Projekt gestartet.${hinweise.length ? ` ${hinweise.join(' ')}` : ''}` : 'Karte verworfen.', gut: true });
    } else setMeldung({ text: x?.fehler ?? x?.error ?? 'Das ging gerade nicht — bitte noch einmal.', gut: false });
    await laden();
    return !!x?.ok;
  };

  return (
    <div id="neue-kunden">
      <Karte i={0}>
        <Titel unter="Gewonnen in Brevo — Mandat, Projekt und Fulfillment entstehen erst mit „Projekt starten“.">Neue Kunden</Titel>
        {meldung && <Hinweis art={meldung.gut ? 'gut' : 'achtung'} rolle="status">{meldung.text}</Hinweis>}
        {!!d.uebergangen && <Hinweis art="achtung">{d.uebergangen} gewonnene Deals wurden nicht übernommen, weil zu viele Karten offen sind — bitte offene Karten starten oder verwerfen.</Hinweis>}
        {offen.map(k => <KarteZeile key={k.id} k={k} vorgabe={d.gesellschaft ?? null} senden={senden} />)}
        {neulich.map(k => (
          <Zeile key={k.id} titel={k.firma?.name ?? k.dealName} unter="Projekt gestartet"
            rechts={k.gestartet?.mandatId ? <Knopf leise href={WEG.mandat(k.gestartet.mandatId)} ariaLabel="Mandat öffnen">Mandat öffnen</Knopf> : undefined} />
        ))}
      </Karte>
    </div>
  );
}

function KarteZeile({ k, vorgabe, senden }: { k: GewonnenKarte; vorgabe: string | null; senden: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [gesellschaft, setGesellschaft] = useState<string>(vorgabe ?? 'offen');
  const [firma, setFirma] = useState('');
  const betrag = euro(k.betrag);
  const ansprech = [k.kontakt?.vorname, k.kontakt?.nachname].filter(Boolean).join(' ');
  return (
    <div style={{ display: 'grid', gap: 8, padding: '12px 0', borderTop: `1px solid ${C.linie}` }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: TYP.body, color: C.ink, fontWeight: 600 }}>{k.firma?.name ?? k.dealName}</span>
        <Chip farbe={LEUCHT.gut}>gewonnen</Chip>
        {betrag && <span style={{ fontSize: TYP.bedien, color: C.inkDim }}>{betrag}</span>}
      </div>
      <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{k.dealName}{ansprech ? ` · ${ansprech}` : ''}</div>
      {k.uebergabe && (
        <Hinweis art="info">
          An die Inhaberin bzw. den Inhaber weitergegeben: {k.uebergabe.grund === 'firma' ? 'die Firma' : 'die Ansprechperson'} steht schon in der Kartei, aber nicht in der Freigabe des Team-Kontos — „Projekt starten“ bitte von einem vollen Konto aus.
        </Hinweis>
      )}
      {!k.firma && (
        <input style={eingabe} value={firma} onChange={e => setFirma(e.target.value)} placeholder="Firmenname (am Deal hängt keine Firma)" aria-label="Firmenname" maxLength={160} />
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <GesellschaftWahl wert={gesellschaft as Gesellschaft} onWahl={g => setGesellschaft(g)} />
        <Knopf haupt onClick={async () => { await senden({ aktion: 'starten', id: k.id, stand: k.geaendert, gesellschaft, ...(k.firma ? {} : { firma }) }); }}>Projekt starten</Knopf>
        <Knopf leise onClick={async () => { await senden({ aktion: 'verwerfen', id: k.id, stand: k.geaendert }); }}>Verwerfen</Knopf>
      </div>
    </div>
  );
}
