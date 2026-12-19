'use client';

// ─── Vision Control am Handy › Freigaben als Blatt von unten (19.12.; Regeln rein in ./handy.ts) ─────────────────────────────────────────
// Eine Karte nach der anderen („Durchgehen“): groß lesbar, der ganze Text zum Ausklappen, darunter zwei große Knöpfe „Ja, freigeben“ / „Nein“.
// Entschieden wird NUR durch Tippen auf einen Knopf — dieses Blatt kennt keine Wisch-Geste (`FREIGABE_NUR_TIPPEN`; der Wächter prüft, dass hier
// kein Berührungs-/Zieh-Ereignis hängt). Nach einem Ja bleibt die Karte mit Ergebnis und „Rückgängig“ stehen, bis man „Weiter“ tippt.
// Gelesen und entschieden wird über DIESELBEN Wege wie rechts am Rechner: `GET /api/manni/stapel?space=` (Sicht serverseitig) und
// `karteEntscheiden` (Stand + `per: 'klick'`). „Liste“ zeigt alle auf einmal (die vorhandene `FreigabenListe`).

import { useCallback, useEffect, useRef, useState } from 'react';
import { Hinweis, Knopf } from '../ui';
import { BEDEUTUNG_FARBE, ECKE, FARBE } from '@/lib/make-one/design';
import { assistentName } from '@/lib/make-one/assistent';
import { FreigabeKarte } from './FreigabeKarte';
import { FreigabenListe, Skelett, useSichtbarLaden } from './Freigaben';
import { karteEntscheiden } from './entscheiden';
import { karteAus, KARTE_RUECKNAHME_MS, type Karte, type Per, type StapelZeile } from './karte';
import { blattStand, kartenVolltext } from './handy';

const ASSISTENT_NAME = assistentName();
const rund = { minWidth: 44, minHeight: 44, borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.ink, cursor: 'pointer', font: 'inherit', fontSize: 14, padding: '0 12px', flex: 'none' } as const;

export function FreigabenBlatt({ space, start, onZahl, onZu }: { space: 'privat' | 'business'; /** Bei dieser Karte beginnen (z. B. aus der Schritt-Karte). */ start?: string; onZahl?: (n: number) => void; onZu: () => void }) {
  const [karten, setKarten] = useState<Karte[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [aktuell, setAktuell] = useState<string | null>(start ?? null);
  const [liste, setListe] = useState(false);
  const zeilen = useRef(new Map<string, StapelZeile>());
  const entschieden = useRef(new Map<string, Karte>());
  const zahlRef = useRef(onZahl); zahlRef.current = onZahl;
  const koerper = useRef<HTMLDivElement>(null);

  const laden = useCallback(() => {
    fetch(`/api/manni/stapel?space=${space}`, { cache: 'no-store' })
      .then(async r => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<{ vorschlaege?: StapelZeile[] }>; })
      .then(d => {
        const roh = (Array.isArray(d.vorschlaege) ? d.vorschlaege : []).filter(v => v.status === 'offen');
        for (const v of roh) zeilen.current.set(v.id, v);
        const offen = roh.map(karteAus);
        const ids = new Set(offen.map(k => k.id));
        // Was in DIESEM Durchgang entschieden wurde, bleibt an seiner Stelle stehen (Ergebnis, „Rückgängig“) — die Reihenfolge springt nicht.
        setKarten(alt => {
          const reihe = (alt ?? []).map(k => entschieden.current.get(k.id) ?? (ids.has(k.id) ? offen.find(o => o.id === k.id)! : null)).filter((k): k is Karte => !!k);
          const da = new Set(reihe.map(k => k.id));
          return [...reihe, ...offen.filter(k => !da.has(k.id))];
        });
        setFehler(false);
        zahlRef.current?.(offen.length);
      })
      .catch(() => setFehler(true));
  }, [space]);
  useSichtbarLaden(laden, 60_000);

  useEffect(() => {
    const zu = (e: KeyboardEvent) => { if (e.key === 'Escape') onZu(); };
    window.addEventListener('keydown', zu);
    return () => window.removeEventListener('keydown', zu);
  }, [onZu]);

  const setzen = (id: string, p: Partial<Karte>) => setKarten(l => (l ? l.map(k => (k.id === id ? { ...k, ...p } : k)) : l));
  const entscheiden = useCallback(async (k: Karte, entscheidung: 'freigeben' | 'ablehnen', per: Per) => {
    setAktuell(k.id);
    setzen(k.id, { zustand: 'arbeit', meldung: undefined });
    const e = await karteEntscheiden(k, entscheidung, per);
    const neu = { ...k, ...e.patch };
    if (neu.zustand !== 'offen') entschieden.current.set(k.id, { ...neu, rueckgaengigBis: neu.rueckgaengigBis ?? Date.now() + KARTE_RUECKNAHME_MS / 2 });
    setzen(k.id, e.patch);
    window.dispatchEvent(new Event('make-mission-neu'));
  }, []);

  const s = blattStand(karten ?? [], aktuell);
  const k = s.karte;
  const fertig = !!k && k.zustand !== 'offen' && k.zustand !== 'arbeit';
  const offenZahl = (karten ?? []).filter(x => x.zustand === 'offen' || x.zustand === 'arbeit').length;
  const zeile = k ? zeilen.current.get(k.id) : undefined;
  const voll = zeile && k ? kartenVolltext(zeile, k.anzeige.was.endsWith('…') ? k.nachher : k.anzeige.was) : [];
  const geheZu = (id: string | null) => { setAktuell(id); koerper.current?.scrollTo({ top: 0 }); };

  return (
    <>
      <div className="mission-blatt-hinter" onClick={onZu} aria-hidden />
      <div className="manni-handy-blatt manni-handy-freigaben" role="dialog" aria-modal="true" aria-label="Freigaben" ref={koerper}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 650, color: FARBE.ink }}>
            Freigaben{!liste && k ? <span style={{ fontWeight: 400, color: FARBE.inkDim }}> · {s.nr} von {s.von}</span> : offenZahl ? <span style={{ fontWeight: 400, color: FARBE.inkDim }}> · {offenZahl}</span> : null}
          </span>
          {(karten?.length ?? 0) > 1 && <button type="button" onClick={() => setListe(l => !l)} aria-pressed={liste} style={rund}>{liste ? 'Durchgehen' : 'Liste'}</button>}
          <button type="button" onClick={onZu} aria-label="Freigaben schließen" style={{ ...rund, padding: 0, fontSize: 16 }}>✕</button>
        </div>

        {liste ? <FreigabenListe space={space} onZahl={onZahl} ueberschrift={false} />
          : fehler && karten === null
            ? <Hinweis art="kritisch" titel="Freigaben nicht geladen" aktion={<Knopf leise onClick={laden}>Neu laden</Knopf>}>Der Stapel war gerade nicht erreichbar. Es ist nichts verloren.</Hinweis>
            : karten === null ? <Skelett zeilen={1} hoehe={160} />
              : !k ? (
                <div style={{ display: 'grid', gap: 12 }}>
                  <p style={{ fontSize: 16, lineHeight: 1.5, color: FARBE.ink, margin: 0 }}>Nichts wartet auf dich. Was {ASSISTENT_NAME} vorbereitet, landet hier.</p>
                  <Knopf haupt voll onClick={onZu}>Zurück zum Gespräch</Knopf>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  <FreigabeKarte key={k.id} karte={k} space={space} onEntscheiden={entscheiden} />
                  {voll.length > 0 && (
                    <details className="manni-handy-volltext">
                      <summary>Alles lesen</summary>
                      <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
                        {voll.map(v => (
                          <div key={v.wort}>
                            <div style={{ fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: FARBE.inkLeise, fontWeight: 600 }}>{v.wort}</div>
                            <div style={{ fontSize: 16, lineHeight: 1.5, color: FARBE.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{v.text}</div>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                  {fertig
                    ? (s.naechste
                      ? <Knopf haupt voll onClick={() => geheZu(s.naechste)}>Weiter zur nächsten</Knopf>
                      : <Knopf haupt voll onClick={onZu}>Alles durch — zurück zum Gespräch</Knopf>)
                    : s.naechste && <button type="button" onClick={() => geheZu(s.naechste)} style={{ ...rund, width: '100%', minHeight: 48, color: FARBE.inkDim }}>Später — nächste Karte</button>}
                  {fehler && <p role="status" style={{ fontSize: 13, color: BEDEUTUNG_FARBE.achtung, margin: 0 }}>Stand nicht aktuell — die Verbindung fehlt gerade.</p>}
                </div>
              )}
      </div>
    </>
  );
}
