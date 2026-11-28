'use client';

// Monats-Check-up zu zweit „Wie geht es uns?“ (28.11., paar-rhythmus) — Karte in Familie › Wir zwei.
// Vier feste Fragen; die Antworten der anderen Person zeigt der Server erst nach den eigenen (/api/familie/monats-check).
// Ergebnis nur per Klick: Aufgabe (/api/tasks/create), Vereinbarung oder Date (PATCH /api/familie — die vorhandenen Schreibwege).
import { useCallback, useEffect, useState } from 'react';
import { Karte, Ueberschrift, Knopf, Hinweis, eingabe } from '../ui';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { neueKennung } from '@/lib/kennung';
import type { Antworten, Frage, MonatsEintragSicht } from '@/lib/familie/monats-check';

interface Antwort {
  ok: boolean; fehler?: string; person: string; monat: string; satz: string; hilfe: string;
  mitglieder: { person: string; name: string }[];
  fragen: { id: Frage; text: string }[];
  jetzt: { monat: string; eintraege: MonatsEintragSicht[] };
}

const heute = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());

async function familieSetzen(liste: 'vereinbarungen' | 'dates', eintrag: Record<string, unknown>) {
  const r = await fetch('/api/familie', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops: [{ liste, op: 'upsert', eintrag }] }) });
  const j = await r.json().catch(() => ({}));
  return r.ok && j.ok;
}

export function MonatsCheckKarte({ i = 0, titel }: { i?: number; titel?: string }) {
  const [d, setD] = useState<Antwort | null | undefined>(undefined);
  const [werte, setWerte] = useState<Antworten>({});
  const [bearbeiten, setBearbeiten] = useState(false);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'kritisch'; text: string } | null>(null);

  const laden = useCallback(async () => {
    const r: Antwort = await fetch('/api/familie/monats-check', { cache: 'no-store' }).then(x => x.json()).catch(() => ({ ok: false }));
    setD(r.ok ? r : null);
    const eigen = r.ok ? r.jetzt.eintraege.find(e => e.person === r.person) : undefined;
    if (eigen?.antworten) setWerte(eigen.antworten);
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  if (!d) return null;
  const name = (p: string) => d.mitglieder.find(m => m.person === p)?.name ?? 'Dein Gegenüber';
  const eigen = d.jetzt.eintraege.find(e => e.person === d.person);
  const andere = d.jetzt.eintraege.filter(e => e.person !== d.person);
  const zeigeForm = !eigen || bearbeiten;
  const monatName = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(new Date(`${d.monat}-15T12:00:00Z`));

  const speichern = async () => {
    setMeldung(null);
    const r: Antwort = await fetch('/api/familie/monats-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ antworten: werte }) })
      .then(x => x.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung — nichts gespeichert.' }));
    if (!r.ok) { setMeldung({ art: 'kritisch', text: r.fehler ?? 'Nicht gespeichert.' }); return; }
    setD(r); setBearbeiten(false);
  };

  // Ergebnis per Klick — nichts entsteht von selbst.
  const alsAufgabe = async (text: string) => {
    const r = await fetch('/api/tasks/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: text.slice(0, 300), owner: d.person, space: 'privat', spaceId: 'privat', priority: 'medium' }) });
    const j = await r.json().catch(() => ({}));
    setMeldung(r.ok && j.ok ? { art: 'gut', text: 'Als Aufgabe angelegt.' } : { art: 'kritisch', text: j.error ?? 'Aufgabe nicht angelegt.' });
  };
  const alsVereinbarung = async (text: string) => {
    const ok = await familieSetzen('vereinbarungen', { id: neueKennung('v'), text, wer: 'beide', faellig: null, status: 'offen' });
    setMeldung(ok ? { art: 'gut', text: 'Als Vereinbarung gespeichert.' } : { art: 'kritisch', text: 'Vereinbarung nicht gespeichert.' });
  };
  const alsDate = async (text: string) => {
    const ok = await familieSetzen('dates', { id: neueKennung('d'), titel: text.slice(0, 120), ideeId: null, datum: heute(), planer: d.person, status: 'geplant', neuesErlebnis: false, nachklang: [] });
    setMeldung(ok ? { art: 'gut', text: 'Als Date vorgemerkt — Datum unter „Zeit zu zweit“ anpassen.' } : { art: 'kritisch', text: 'Date nicht gespeichert.' });
  };

  return (
    <Karte i={i}>
      <Ueberschrift farbe={LEUCHT.beziehung} rechts={<span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{monatName}</span>}>{titel ?? 'Wie geht es uns?'}</Ueberschrift>
      <div style={{ fontSize: TYP.body, color: C.inkDim, marginBottom: 12 }}>{d.satz}</div>
      {zeigeForm ? (
        <form style={{ display: 'grid', gap: 12 }} onSubmit={e => { e.preventDefault(); void speichern(); }}>
          {d.fragen.map(f => (
            <label key={f.id} style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: TYP.body, color: C.ink }}>{f.text}</span>
              <textarea value={werte[f.id] ?? ''} maxLength={600} rows={2} onChange={e => setWerte(w => ({ ...w, [f.id]: e.target.value }))} style={{ ...eingabe, resize: 'vertical' }} />
            </label>
          ))}
          <Knopf haupt typ="submit">{eigen ? 'Aktualisieren' : 'Antworten'}</Knopf>
        </form>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {[eigen, ...andere].map(e => e && (
            <div key={e.person} style={{ display: 'grid', gap: 8 }}>
              <span style={{ fontSize: TYP.body, color: C.ink, fontWeight: 600 }}>{e.person === d.person ? 'Du' : name(e.person)}</span>
              {e.verborgen ? <span style={{ fontSize: TYP.body, color: C.inkDim }}>hat geantwortet</span> : d.fragen.filter(f => e.antworten?.[f.id]).map(f => (
                <div key={f.id} style={{ display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{f.text}</span>
                  <span style={{ fontSize: TYP.body, color: C.ink }}>{e.antworten![f.id]}</span>
                  {(f.id === 'wunsch' || f.id === 'thema') && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <Knopf leise onClick={() => alsAufgabe(e.antworten![f.id]!)}>Als Aufgabe</Knopf>
                      <Knopf leise onClick={() => alsVereinbarung(e.antworten![f.id]!)}>Als Vereinbarung</Knopf>
                      {f.id === 'wunsch' && <Knopf leise onClick={() => alsDate(e.antworten![f.id]!)}>Als Date</Knopf>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
          <Knopf onClick={() => setBearbeiten(true)}>Meine Antworten ändern</Knopf>
        </div>
      )}
      {meldung && <div style={{ marginTop: 10 }}><Hinweis art={meldung.art}>{meldung.text}</Hinweis></div>}
      <div style={{ marginTop: 12, fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.45 }}>{d.hilfe}</div>
    </Karte>
  );
}
