'use client';

// ─── Vision Control › Ergebnis-Knöpfe an der Schritt-Leiste (19.12., Tempo) ───────────────────────────────────────────────────────────
// Die möglichen Ergebnisse des AKTUELLEN Schritts als Knöpfe — aus dem Katalog der Art (lib/ablauf/zuege.ts; nichts Erfundenes, nur Aktionen,
// die die Art schon kennt). Ein Klick macht den Zug über die vorhandene Route: POST /api/manni/ablauf, Aktion `weiter`, mit `stand` (409 bei
// einem veralteten Stand) — die Person kommt aus der Sitzung, kein Modell, keine KI-Kosten.
//   · Pflichtangaben (nächster Schritt mit Datum, Tag, Notiz) klappen als kleines Formular direkt hier auf.
//   · `wirkung: 'karte'`: die Art legt eine Karte zum Ja (Geld, Kalender, Ziel) — der Klick führt nichts aus; die Leiste zeigt auf die Karte.
//   · `weg: 'manni'`: nur das Eingabefeld von Manni wird vorgefüllt (Werbesperre, Entwürfe, Starten …) — im Gespräch wird daraus eine Karte.
//   · Doppelklick-sicher: `Knopf` sperrt sich selbst, dazu sperrt ein laufender Zug alle Knöpfe; zwei Züge nacheinander fängt der Stand ab.
//   · Fehler stehen sichtbar da (der Satz des Servers); bei einem Konflikt zeigt die Leiste den aktuellen Stand, nichts wurde festgehalten.
// Der Zustand (offenes Formular, Meldung) gehört zu EINEM Schritt: die Leiste setzt `key` aus Ablauf und Schritt.

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { zuegeFuer, zugEingabe, zugMitFeld, zugPruefen, type ZugDirekt, type ZugKnopf, type ZugUeberManni } from '@/lib/ablauf/zuege';
import type { AblaufMitStand } from '@/lib/ablauf/typen';
import type { MissionModus } from '@/lib/manni/modus';
import { MANNI_FRAGEN_EREIGNIS } from '@/lib/manni/crm-bezug';
import { assistentName } from '@/lib/make-one/assistent';
import { BEDEUTUNG_FARBE, ECKE, FARBE, VISION } from '@/lib/make-one/design';
import { localDay } from '@/lib/zeit';
import { WEG } from '@/lib/wege';
import { Knopf, feld } from '../ui';
import { ablaufAdresse } from './useAblauf';
import { freigabeZeigen } from './buehne-oeffnen';
import { visionSeiteSetzen } from './vision-seiten';

const ASSISTENT_NAME = assistentName();
const NICHTS_FESTGEHALTEN = 'Das ging gerade nicht — nichts festgehalten. Bitte noch einmal.';
const KEINE_VERBINDUNG = 'Keine Verbindung — nichts festgehalten. Bitte noch einmal.';
const ALS_KARTE = 'Liegt als Karte unter „Wartet auf dich“ — ausgeführt wird erst mit deinem Ja.';

type Antwort = { ok?: boolean; ablauf?: AblaufMitStand; fehler?: unknown; error?: unknown; vorschlagId?: unknown } | null;

export function SchrittZuege({ ablauf, modus, uebernehmen }: { ablauf: AblaufMitStand; modus: MissionModus; uebernehmen: (a: AblaufMitStand) => void }) {
  const router = useRouter();
  const jetzt = zuegeFuer(ablauf);
  const [offen, setOffen] = useState<string | null>(null);
  const [werte, setWerte] = useState<Record<string, string>>({});
  const [fehler, setFehler] = useState('');
  const [hinweis, setHinweis] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const sperre = useRef(false);
  const lebt = useRef(true);
  useEffect(() => { lebt.current = true; return () => { lebt.current = false; }; }, []);

  const karteZeigen = (id: string) => freigabeZeigen(id, () => router.push(WEG.freigaben(undefined, modus)));
  const wartendeKarte = jetzt.lage === 'wartet' ? ablauf.schritte[ablauf.stelle]?.vorschlagId ?? '' : '';

  /** Ein Zug über die Route — mit dem Stand, den die Leiste gerade zeigt. Nie zwei zugleich. */
  const senden = async (k: ZugDirekt, eingaben: Record<string, string>) => {
    if (sperre.current) return;
    const fehlt = zugPruefen(k, eingaben, localDay());
    if (fehlt) { setFehler(fehlt); return; }
    sperre.current = true; setLaeuft(true); setFehler(''); setHinweis('');
    try {
      const r = await fetch(ablaufAdresse(modus), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ aktion: 'weiter', space: modus, id: ablauf.id, stand: ablauf.stand, schritt: zugEingabe(k, eingaben) }),
      });
      const d = await r.json().catch(() => null) as Antwort;
      if (r.ok && d?.ok && d.ablauf) {
        const karte = typeof d.vorschlagId === 'string' ? d.vorschlagId : '';
        if (lebt.current) { setOffen(null); setWerte({}); setHinweis(karte ? ALS_KARTE : 'Festgehalten.'); }
        uebernehmen(d.ablauf);
        // Rechte Spalte, „Läuft“, Freigaben: alle lesen neu (dieselbe Meldung wie nach einer Antwort von Manni).
        window.dispatchEvent(new Event('make-mission-neu'));
        // Die Karte steht erst nach dem Neuladen der Freigaben im Bild — kurz warten, dann hervorheben (ohne Seitenwechsel, wenn sie fehlt).
        if (karte) window.setTimeout(() => freigabeZeigen(karte, () => {}), 900);
        return;
      }
      // Konflikt (409): der Server schickt den aktuellen Stand mit — zeigen, nichts wurde festgehalten.
      if (d?.ablauf) uebernehmen(d.ablauf);
      const satz = typeof d?.fehler === 'string' && d.fehler ? d.fehler : typeof d?.error === 'string' && d.error ? d.error : NICHTS_FESTGEHALTEN;
      if (lebt.current) setFehler(satz);
    } catch {
      if (lebt.current) setFehler(KEINE_VERBINDUNG);
    } finally {
      sperre.current = false;
      if (lebt.current) setLaeuft(false);
    }
  };

  /** Kein Zug: der Satz kommt ins Eingabefeld von Manni (das Gespräch klappt dafür auf) — die Person ergänzt und sendet selbst. */
  const anManni = (k: ZugUeberManni) => {
    setFehler(''); setOffen(null);
    visionSeiteSetzen('links', false);
    window.dispatchEvent(new CustomEvent(MANNI_FRAGEN_EREIGNIS, { detail: { ziel: 'zoe', text: k.satz } }));
    setHinweis(`Steht im Eingabefeld von ${ASSISTENT_NAME} — ergänzen und senden; daraus wird eine Karte zum Ja.`);
  };

  const klick = (k: ZugKnopf) => {
    if (k.weg === 'manni') { anManni(k); return undefined; }
    if (zugMitFeld(k)) { setFehler(''); setHinweis(''); setWerte({}); setOffen(o => (o === k.id ? null : k.id)); return undefined; }
    setOffen(null);
    return senden(k, {});
  };

  if (jetzt.lage === 'keine' || (!jetzt.knoepfe.length && !wartendeKarte)) return null;
  const formular = jetzt.knoepfe.find((k): k is ZugDirekt => k.id === offen && zugMitFeld(k));
  const heute = localDay();

  return (
    <div className="vision-schritt-zuege" data-lage={jetzt.lage} style={{ margin: '0 0 12px', display: 'grid', gap: 8 }}>
      <div role="group" aria-label={jetzt.lage === 'abschluss' ? 'Ablauf abschließen' : 'Ergebnis dieses Schritts'} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {jetzt.lage === 'wartet' && (
          <>
            <span style={{ fontSize: 14, color: VISION.ja }}>Wartet auf dein Ja.</span>
            {wartendeKarte && <Knopf leise onClick={() => karteZeigen(wartendeKarte)} style={{ minHeight: 44 }}>Zur Karte</Knopf>}
          </>
        )}
        {jetzt.knoepfe.map(k => {
          const mitFeld = zugMitFeld(k);
          const titel = k.weg === 'manni' ? `Füllt das Eingabefeld von ${ASSISTENT_NAME} vor — daraus wird eine Karte zum Ja`
            : k.wirkung === 'karte' ? 'Legt eine Karte zum Ja — ausgeführt wird erst mit deinem Klick dort'
              : mitFeld ? 'Braucht noch eine Angabe' : undefined;
          return (
            <Knopf key={k.id} leise={k.wo !== 'abschluss'} aus={laeuft} titel={titel} style={{ minHeight: 44 }}
              ariaLabel={k.weg === 'manni' ? `${k.wort} — über ${ASSISTENT_NAME}, als Karte` : k.weg === 'zug' && k.wirkung === 'karte' ? `${k.wort} — als Karte zum Ja` : undefined}
              onClick={() => klick(k)}>
              {k.wort}{k.weg === 'manni' ? ' …' : k.wirkung === 'karte' ? ' → Karte' : mitFeld ? (offen === k.id ? ' ▴' : ' ▾') : ''}
            </Knopf>
          );
        })}
      </div>

      {formular && (
        <form onSubmit={e => { e.preventDefault(); void senden(formular, werte); }} aria-label={`${formular.wort} festhalten`}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, alignItems: 'end', padding: 10, border: `1px solid ${VISION.linie}`, borderRadius: ECKE.eingabe, background: VISION.hauch }}>
          {formular.felder!.map((f, i) => (
            <label key={f.pfad} style={{ display: 'grid', gap: 4, minWidth: 0, ...(f.art === 'text' ? { gridColumn: '1 / -1' } : null) }}>
              <span style={{ fontSize: 13, color: FARBE.inkDim }}>{f.wort}</span>
              <input
                // Das erste Feld nimmt den Cursor — die Person hat das Formular gerade selbst geöffnet.
                autoFocus={i === 0}
                type={f.art === 'tag' ? 'date' : f.art === 'zahl' ? 'number' : 'text'}
                {...(f.art === 'zahl' ? { inputMode: 'numeric' as const, min: f.min, max: f.max, step: 1 } : {})}
                {...(f.art === 'tag' && f.ab === 'heute' ? { min: heute } : {})}
                {...(f.art === 'tag' && f.bis === 'heute' ? { max: heute } : {})}
                required={!!f.pflicht} aria-required={!!f.pflicht} disabled={laeuft}
                value={werte[f.pfad] ?? ''} onChange={e => { const v = e.target.value; setWerte(w => ({ ...w, [f.pfad]: v })); }}
                style={{ ...feld, fontSize: 16, colorScheme: 'dark' }} />
            </label>
          ))}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', gridColumn: '1 / -1' }}>
            <Knopf typ="submit" aus={laeuft} style={{ minHeight: 44 }}>{laeuft ? 'Läuft …' : `${formular.wort} ${formular.wirkung === 'karte' ? 'vorschlagen' : 'festhalten'}`}</Knopf>
            <Knopf leise aus={laeuft} onClick={() => { setOffen(null); setFehler(''); }} style={{ minHeight: 44 }}>Abbrechen</Knopf>
          </div>
        </form>
      )}

      {fehler && <p role="alert" style={{ margin: 0, fontSize: 14, lineHeight: 1.4, color: BEDEUTUNG_FARBE.achtung }}>{fehler}</p>}
      {!fehler && hinweis && <p role="status" style={{ margin: 0, fontSize: 13, color: FARBE.inkDim }}>{hinweis}</p>}
    </div>
  );
}
