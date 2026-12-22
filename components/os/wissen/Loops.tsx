'use client';

// ─── Brain › Loops: die Wissens-Loops des Brains (22.12.) ───────────────────────────────────────────────────────────────────────
// Liste je Loop (Titel, Bereich, Takt, letzter Lauf, an/aus, „Jetzt laufen“), dazu Tagesbudget und Region. Der Server filtert nach Bereich
// (`?space=`) und Instanz — die Oberfläche blendet nichts aus. Ändern dürfen nur Inhaber (der Server antwortet sonst 403).
// Ergebnisse landen NUR als Vorschläge in „Inbox“ — angenommen wird dort.

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { useSpace } from '@/hooks/useSpace';
import { WEG } from '@/lib/wege';
import { Karte, Ueberschrift, Liste, Zeile, Leer, Knopf, Schalter, Wahl, Hinweis, Punkt, feld, LEUCHT } from '../ui';

type Takt = 'taeglich' | 'woechentlich' | 'monatlich';
interface LoopZeile {
  id: string; titel: string; bereich: 'business' | 'privat' | 'beide'; takt: Takt; taktVorgabe: Takt; an: boolean; mitWeb: boolean; ohneModell: boolean;
  zielOrdner: string; braucht?: 'standort'; zuletzt?: string; status?: string; ergebnis?: string; sperre: string | null;
}
interface Stand {
  ok: boolean; fehler?: string; fassung: number; budget: { laeufeJeTag: number; zeichenJeTag: number }; standort: string;
  heute: { tag: string; laeufe: number; zeichen: number }; schalter: { hintergrundKi: boolean; websuche: boolean; modellDa: boolean }; loops: LoopZeile[];
}

const TAKTE: { id: Takt; label: string }[] = [{ id: 'taeglich', label: 'täglich' }, { id: 'woechentlich', label: 'wöchentlich' }, { id: 'monatlich', label: 'monatlich' }];
const BEREICH: Record<LoopZeile['bereich'], string> = { business: 'Business', privat: 'Privat', beide: 'Beide' };
const takt = (t: Takt) => TAKTE.find(x => x.id === t)?.label ?? t;
const wann = (iso?: string) => (iso ? new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Berlin' }) : 'noch nie');
const farbeVon = (l: LoopZeile) => (l.status === 'fehler' ? LEUCHT.achtung : l.an ? LEUCHT.gut : C.inkLeise);

export function Loops({ oeffneInbox }: { oeffneInbox: () => void }) {
  const { wahl } = useSpace();
  const [stand, setStand] = useState<Stand | null>(null);
  const [offen, setOffen] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'achtung' | 'info'; text: string } | null>(null);
  const [budget, setBudget] = useState({ laeufe: '', zeichen: '' });
  const [standort, setStandort] = useState('');

  const uebernehmen = useCallback((d: Stand) => {
    setStand(d);
    if (d.ok) { setBudget({ laeufe: String(d.budget.laeufeJeTag), zeichen: String(d.budget.zeichenJeTag) }); setStandort(d.standort); }
  }, []);
  const laden = useCallback(async () => {
    try { uebernehmen(await fetch(`/api/brain/loops?space=${wahl}`, { cache: 'no-store' }).then(r => r.json())); } catch { setMeldung({ art: 'achtung', text: 'Loops nicht erreichbar.' }); }
  }, [wahl, uebernehmen]);
  useEffect(() => { void laden(); }, [laden]);

  const senden = async (koerper: Record<string, unknown>, ok: string) => {
    const r = await fetch(`/api/brain/loops?space=${wahl}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(koerper) });
    const d = await r.json().catch(() => ({ ok: false, fehler: 'Keine Antwort.' }));
    if (r.status === 409) { setMeldung({ art: 'achtung', text: d.fehler ?? 'Inzwischen geändert — neu geladen.' }); await laden(); return; }
    if (!d.ok && !d.ergebnis) { setMeldung({ art: 'achtung', text: d.fehler ?? 'Nicht gespeichert.' }); return; }
    if (d.ergebnis) { setMeldung({ art: d.ergebnis.ok ? 'gut' : 'achtung', text: d.ergebnis.text }); await laden(); return; }
    uebernehmen(d); setMeldung({ art: 'gut', text: ok });
  };
  const einstellen = (teil: Record<string, unknown>, ok: string) => senden({ fassung: stand?.fassung, ...teil }, ok);

  if (!stand) return <Karte i={1}><Leer>Lese die Loops …</Leer></Karte>;
  if (!stand.ok) return <Karte i={1}><Hinweis art="achtung">{stand.fehler ?? 'Loops nicht lesbar.'}</Hinweis></Karte>;
  const anZahl = stand.loops.filter(l => l.an).length;

  return (
    <>
      <Karte i={1} ton={LEUCHT.agenten}>
        <Ueberschrift erklaerung="brain.loops" rechts={`${anZahl} von ${stand.loops.length} an`}>Wissens-Loops</Ueberschrift>
        <div style={{ fontSize: TYP.bedien, color: C.inkDim, marginBottom: 10 }}>
          Die Loops recherchieren im Takt und legen ihre Funde als Vorschläge in die <button type="button" onClick={oeffneInbox} style={{ background: 'none', border: 'none', padding: 0, color: C.aktiv, cursor: 'pointer', font: 'inherit' }}>Inbox</button> — ins Brain kommt nur, was ihr annehmt.
          Heute: {stand.heute.laeufe} von {stand.budget.laeufeJeTag} Läufen, {stand.heute.zeichen.toLocaleString('de-DE')} von {stand.budget.zeichenJeTag.toLocaleString('de-DE')} Zeichen.
        </div>
        {(!stand.schalter.hintergrundKi || !stand.schalter.websuche) && (
          <div style={{ marginBottom: 10 }}>
            <Hinweis art="info" aktion={<Link href={WEG.datenschutz('ki')} style={{ color: C.aktiv }}>KI-Schalter</Link>}>
              {!stand.schalter.hintergrundKi ? 'Die Hintergrund-KI der Instanz ist aus — im Takt läuft nur die Vault-Pflege (ohne Modell).' : 'Die Web-Suche der Instanz ist aus — Recherche-Loops laufen nicht.'}
            </Hinweis>
          </div>
        )}
        {meldung && <div style={{ marginBottom: 10 }}><Hinweis art={meldung.art}>{meldung.text}</Hinweis></div>}
        {!stand.loops.length && <Leer>In diesem Bereich gibt es keine Loops.</Leer>}
        <Liste>
          {stand.loops.map(l => (
            <div key={l.id}>
              <Zeile
                onClick={() => setOffen(o => (o === l.id ? null : l.id))} aktiv={offen === l.id} links={<Punkt farbe={farbeVon(l)} />}
                titel={l.titel}
                unter={`${BEREICH[l.bereich]} · ${takt(l.takt)}${l.ohneModell ? ' · ohne Modell' : l.mitWeb ? ' · Web' : ''} · zuletzt ${wann(l.zuletzt)}${l.an && l.sperre ? ` · ${l.sperre}` : ''}`}
                rechts={<Schalter an={l.an} ariaLabel={`${l.titel} an oder aus`} erklaerung="brain.loopAn" onChange={v => void einstellen({ loops: { [l.id]: { an: v } } }, `${l.titel} ${v ? 'an' : 'aus'}.`)} />}
              />
              {offen === l.id && (
                <div style={{ padding: '6px 4px 14px', display: 'grid', gap: 10 }}>
                  <Ueberschrift erklaerung="brain.loopTakt">Takt</Ueberschrift>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {TAKTE.map(t => <Wahl key={t.id} klein an={l.takt === t.id} onClick={() => void einstellen({ loops: { [l.id]: { takt: t.id === l.taktVorgabe ? null : t.id } } }, `${l.titel}: ${t.label}.`)}>{t.label}</Wahl>)}
                  </div>
                  <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>Zielordner (Vorschlag): {l.zielOrdner}{l.ergebnis ? ` · Letztes Ergebnis: ${l.ergebnis}` : ''}</div>
                  <Ueberschrift erklaerung="brain.loopJetzt">Jetzt laufen</Ueberschrift>
                  <div><Knopf onClick={async () => { await senden({ aktion: 'jetzt', id: l.id }, 'Gelaufen.'); }}>Jetzt laufen</Knopf></div>
                </div>
              )}
            </div>
          ))}
        </Liste>
      </Karte>
      <Karte i={2}>
        <Ueberschrift erklaerung="brain.loopBudget">Tagesbudget</Ueberschrift>
        <form onSubmit={e => { e.preventDefault(); void einstellen({ budget: { laeufeJeTag: Number(budget.laeufe), zeichenJeTag: Number(budget.zeichen) } }, 'Budget gespeichert.'); }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: 4, fontSize: TYP.bedien, color: C.inkDim }}>Läufe am Tag
            <input inputMode="numeric" value={budget.laeufe} onChange={e => setBudget(b => ({ ...b, laeufe: e.target.value }))} style={{ ...feld, width: 120 }} />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: TYP.bedien, color: C.inkDim }}>Zeichen am Tag
            <input inputMode="numeric" value={budget.zeichen} onChange={e => setBudget(b => ({ ...b, zeichen: e.target.value }))} style={{ ...feld, width: 160 }} />
          </label>
          <Knopf typ="submit">Speichern</Knopf>
        </form>
        {stand.loops.some(l => l.braucht === 'standort') && (
          <>
            <div style={{ height: 14 }} />
            <Ueberschrift erklaerung="brain.loopStandort">Region</Ueberschrift>
            <form onSubmit={e => { e.preventDefault(); void einstellen({ standort }, 'Region gespeichert.'); }} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input aria-label="Region" value={standort} onChange={e => setStandort(e.target.value)} placeholder="z. B. eine Stadt" style={{ ...feld, flex: '1 1 220px' }} />
              <Knopf typ="submit">Speichern</Knopf>
            </form>
          </>
        )}
      </Karte>
    </>
  );
}
