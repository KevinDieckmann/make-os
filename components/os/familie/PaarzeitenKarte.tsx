'use client';

// Unsere festen Zeiten (28.11.) — EINE Karte für die Zeiten, die das Paar fest hält. Liest nur, was es schon gibt:
//   • Paargespräch (Familie › Einstellungen `gespraech`, nächster Termin über `naechstesGespraech`),
//   • Date-Abende (`paar.dateSlot` → `naechsteDateSlots`), handyfreies Fenster (`paar.handyfrei`).
// Neu: „Feste Zeit zu zweit“ (z. B. Sport zusammen, Spaziergang) legt eine wöchentliche Serie im gemeinsamen Kalender an —
// über den vorhandenen Termin-Weg (/api/kalender/termin, `wer: 'beide'`); der Kalender bleibt die eine Wahrheit, hier wird nichts gespeichert.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Karte, Ueberschrift, Knopf, Hinweis, Zeile, Liste, Punkt, eingabe } from '../ui';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import type { Wochentag } from '@/lib/kalender/wiederholung';

interface Stand {
  ok?: boolean; heute: string;
  familie: { einstellungen: { gespraech: { wochentag: number; uhrzeit: string; dauerMin: number } } };
  gespraech: { datum: string };
  paar?: { aus: string[]; slots: string[]; handyfrei: { fenster: { von: string; bis: string } | null } | null };
}

const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const ICS: Wochentag[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const datum = (t: string) => new Date(`${t}T12:00:00Z`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const plusTage = (t: string, n: number) => new Date(Date.parse(`${t}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const plusMin = (uhr: string, min: number) => { const [h, m] = uhr.split(':').map(Number); const z = Math.min(h * 60 + m + min, 23 * 60 + 59); return `${String(Math.floor(z / 60)).padStart(2, '0')}:${String(z % 60).padStart(2, '0')}`; };

export function PaarzeitenKarte({ i = 0, titel }: { i?: number; titel?: string }) {
  const [d, setD] = useState<Stand | null | undefined>(undefined);
  const [neu, setNeu] = useState(false);
  const [f, setF] = useState({ titel: '', tag: 6, uhr: '18:00', dauer: 60 });
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'kritisch'; text: string } | null>(null);

  useEffect(() => { fetch('/api/familie', { cache: 'no-store' }).then(x => x.json()).then(x => setD(x?.ok ? x : null)).catch(() => setD(null)); }, []);
  if (!d) return null;

  const g = d.familie.einstellungen.gespraech;
  const aus = new Set(d.paar?.aus ?? []);
  const zeilen = [
    <Zeile key="g" links={<Punkt farbe={LEUCHT.beziehung} />} titel={`Paargespräch · ${TAGE[g.wochentag]} ${g.uhrzeit}`} unter={`nächstes ${datum(d.gespraech.datum)} · ${g.dauerMin} Min.`} />,
  ];
  if (!aus.has('date-slot') && d.paar?.slots.length) zeilen.push(<Zeile key="d" links={<Punkt farbe={LEUCHT.beziehung} />} titel="Date-Abend" unter={d.paar.slots.map(datum).join(' · ')} />);
  if (!aus.has('date-slot') && d.paar?.handyfrei?.fenster) zeilen.push(<Zeile key="h" links={<Punkt farbe={C.inkLeise} />} titel={`Handyfrei ${d.paar.handyfrei.fenster.von}–${d.paar.handyfrei.fenster.bis}`} unter="jeden Abend" />);

  const anlegen = async () => {
    setMeldung(null);
    const titelText = f.titel.trim();
    if (!titelText) { setMeldung({ art: 'kritisch', text: 'Bitte einen Namen eingeben, z. B. „Sport zusammen“.' }); return; }
    const wt = new Date(`${d.heute}T12:00:00Z`).getUTCDay();
    const tag = plusTage(d.heute, (f.tag - wt + 7) % 7);
    const body = {
      titel: titelText, start: `${tag}T${f.uhr}:00`, ende: `${tag}T${plusMin(f.uhr, f.dauer)}:00`, wer: 'beide', bereich: 'privat',
      art: 'termin', wiederholung: { freq: 'WEEKLY', tage: [ICS[f.tag]] }, erinnerungenMin: [30],
    };
    const r = await fetch('/api/kalender/termin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(async x => ({ status: x.status, j: await x.json().catch(() => ({})) })).catch(() => ({ status: 0, j: {} as Record<string, unknown> }));
    if (r.status >= 200 && r.status < 300) {
      setMeldung({ art: 'gut', text: `„${titelText}“ steht jetzt jeden ${TAGE[f.tag]} um ${f.uhr} in eurem gemeinsamen Kalender.` });
      setNeu(false); setF(x => ({ ...x, titel: '' }));
    } else setMeldung({ art: 'kritisch', text: String((r.j as { fehler?: string }).fehler ?? 'Nicht angelegt — ist der Kalender verbunden?') });
  };

  return (
    <Karte i={i}>
      <Ueberschrift farbe={LEUCHT.beziehung} rechts={<Link href={WEG.familie('wir')} style={{ fontSize: TYP.bedien, color: C.inkDim, textDecoration: 'none' }}>Einstellen ›</Link>}>{titel ?? 'Unsere festen Zeiten'}</Ueberschrift>
      <Liste>{zeilen}</Liste>
      {meldung && <Hinweis art={meldung.art}>{meldung.text}</Hinweis>}
      {neu ? (
        <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
          <input value={f.titel} maxLength={80} onChange={e => setF({ ...f, titel: e.target.value })} placeholder="z. B. Sport zusammen" style={eingabe} aria-label="Name der festen Zeit" />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            <select value={f.tag} onChange={e => setF({ ...f, tag: Number(e.target.value) })} style={eingabe} aria-label="Wochentag">
              {[1, 2, 3, 4, 5, 6, 0].map(t => <option key={t} value={t}>{TAGE[t]}</option>)}
            </select>
            <input type="time" value={f.uhr} onChange={e => setF({ ...f, uhr: e.target.value })} style={eingabe} aria-label="Uhrzeit" />
            <select value={f.dauer} onChange={e => setF({ ...f, dauer: Number(e.target.value) })} style={eingabe} aria-label="Dauer">
              {[30, 45, 60, 90, 120].map(m => <option key={m} value={m}>{m} Min.</option>)}
            </select>
          </div>
          <Knopf haupt onClick={anlegen}>Jede Woche eintragen</Knopf>
        </div>
      ) : (
        <div style={{ marginTop: 10 }}><Knopf onClick={() => { setNeu(true); setMeldung(null); }}>+ Feste Zeit zu zweit</Knopf></div>
      )}
    </Karte>
  );
}
