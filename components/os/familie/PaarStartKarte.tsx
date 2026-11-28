'use client';

// „Euer Start“ (28.11., nur private Instanz) — ein neues Paar ist in zehn Minuten startklar. Die Karte zeigt die fünf Schritte und den
// jeweils nächsten offen; den Stand rechnet der Server (`/api/familie/start`, aus der Sicht der Person). Geschrieben wird NUR über die
// vorhandenen Wege: Einladung `/api/konto/einladen`, Rituale/Date/Funktionen `PATCH /api/familie`, Tagesfrage auf „Wir zwei“.
// Weg ist die Karte, sobald alles steht oder ihr sie für später ausblendet.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Karte, Ueberschrift, Knopf, Hinweis, Zeile, Liste, Punkt, Fortschritt, Pillen, MehrfachPillen, eingabe } from '../ui';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { istMaki } from '@/lib/make-one/assistent';
import { PAAR_FUNKTIONEN } from '@/lib/familie/paar';
import { ritualAuswahlOps, type StartStand, type StartSchritt } from '@/lib/familie/paar-start';
import type { Ritual, PaarFunktion } from '@/lib/familie/typen';

interface Start { ok?: boolean; stand: StartStand; vorschlaege: { id: string; titel: string }[]; min: number; max: number; darfEinladen: boolean }
interface Fam { ok?: boolean; familie: { rituale: Ritual[]; einstellungen: { paar?: { aus?: PaarFunktion[] } } } }

const TITEL: Record<StartSchritt, string> = {
  partner: 'Partner einladen', rituale: '2–3 Rituale wählen', date: 'Date-Rhythmus festlegen', funktionen: 'Funktionen wählen', tagesfrage: 'Erste Tagesfrage beantworten',
};
const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

const senden = (url: string, method: string, body: unknown) => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async r => ({ ok: r.ok, j: await r.json().catch(() => ({})) as Record<string, unknown> })).catch(() => ({ ok: false, j: {} as Record<string, unknown> }));

export function PaarStartKarte({ i = 0, titel }: { i?: number; titel?: string }) {
  const maki = istMaki();
  const [s, setS] = useState<Start | null>(null);
  const [fam, setFam] = useState<Fam | null>(null);
  const [offen, setOffen] = useState<StartSchritt | null>(null);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'kritisch'; text: string } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [wahl, setWahl] = useState<string[]>([]);
  const [date, setDate] = useState({ proMonat: '1' as '1' | '2', wochentag: 5, uhrzeit: '19:00' });
  const [aus, setAus] = useState<PaarFunktion[] | null>(null);

  const laden = useCallback(async () => {
    const [a, b] = await Promise.all([
      fetch('/api/familie/start', { cache: 'no-store' }).then(r => r.json()).catch(() => null),
      fetch('/api/familie', { cache: 'no-store' }).then(r => r.json()).catch(() => null),
    ]);
    setS(a?.ok ? a : null); setFam(b?.ok ? b : null);
  }, []);
  useEffect(() => { if (maki) void laden(); }, [maki, laden]);

  if (!maki || !s || !s.stand.zeigen) return null;
  const naechster = s.stand.schritte.find(x => !x.fertig)?.id ?? null;
  const aktiv = offen ?? naechster;
  const fertig = (t: string) => { setMeldung({ art: 'gut', text: t }); setOffen(null); void laden(); };
  const fehler = (j: Record<string, unknown>) => setMeldung({ art: 'kritisch', text: String(j.fehler ?? j.error ?? 'Das hat nicht geklappt.') });

  const einladen = async () => {
    const r = await senden('/api/konto/einladen', 'POST', {});
    if (typeof r.j.code === 'string') setLink(`${String(r.j.adresse || window.location.origin)}/anmelden?code=${r.j.code}`); else fehler(r.j);
  };
  const ritualeSpeichern = async () => {
    const ops = fam ? ritualAuswahlOps(fam.familie.rituale, wahl, new Date().toISOString()) : null;
    if (!ops) { setMeldung({ art: 'kritisch', text: `Bitte ${s.min} bis ${s.max} Rituale wählen.` }); return; }
    if (ops.length) { const r = await senden('/api/familie', 'PATCH', { ops }); if (!r.ok) return fehler(r.j); }
    const h = await senden('/api/familie/start', 'POST', { aktion: 'haken', schritt: 'rituale' });
    if (!h.ok) return fehler(h.j);
    fertig('Eure Rituale stehen — ihr findet sie unter Wir zwei.');
  };
  const dateSpeichern = async () => {
    const r = await senden('/api/familie', 'PATCH', { felder: { paar: { dateSlot: { proMonat: Number(date.proMonat), wochentag: date.wochentag, uhrzeit: date.uhrzeit } } } });
    if (r.ok) fertig('Euer Date-Rhythmus steht.'); else fehler(r.j);
  };
  const funktionenSpeichern = async () => {
    const r = await senden('/api/familie', 'PATCH', { felder: { paar: { aus: aus ?? fam?.familie.einstellungen.paar?.aus ?? [] } } });
    if (r.ok) fertig('Eure Auswahl ist gespeichert — jederzeit unter Wir zwei änderbar.'); else fehler(r.j);
  };
  const ausblenden = async () => { const r = await senden('/api/familie/start', 'POST', { aktion: 'ausblenden' }); if (r.ok) void laden(); else fehler(r.j); };

  const anAus = aus ?? fam?.familie.einstellungen.paar?.aus ?? [];
  const inhalt = (id: StartSchritt) => {
    if (id === 'partner') return s.darfEinladen ? (
      <div style={{ display: 'grid', gap: 10 }}>
        <p style={{ margin: 0, color: C.inkDim, fontSize: 14 }}>Erzeugt einen Link, der 48 Stunden gilt. Gebt ihn persönlich weiter.</p>
        {link ? <><input readOnly value={link} style={eingabe} aria-label="Einladungslink" onFocus={e => e.currentTarget.select()} />
          <Knopf onClick={() => { void navigator.clipboard?.writeText(link).catch(() => {}); setMeldung({ art: 'gut', text: 'Link kopiert.' }); }}>Link kopieren</Knopf></>
          : <Knopf haupt onClick={einladen}>Einladungslink erzeugen</Knopf>}
        <p style={{ margin: 0, color: C.inkLeise, fontSize: 13 }}>Nach der Anmeldung ordnet ihr das neue Konto unter <Link href={WEG.konto()}>Konto › Haushalt</Link> eurem Haushalt zu.</p>
      </div>
    ) : <p style={{ margin: 0, color: C.inkDim, fontSize: 14 }}>Einladen kann die Person, die die Instanz eingerichtet hat.</p>;
    if (id === 'rituale') return (
      <div style={{ display: 'grid', gap: 10 }}>
        <MehrfachPillen liste={s.vorschlaege.map(v => ({ id: v.id, label: v.titel }))} aktiv={wahl} onWahl={w => setWahl(w.slice(0, s.max))} farbe={LEUCHT.beziehung} />
        <Knopf haupt aus={wahl.length < s.min} onClick={ritualeSpeichern}>{wahl.length ? `${wahl.length} übernehmen` : 'Auswählen'}</Knopf>
      </div>
    );
    if (id === 'date') return (
      <div style={{ display: 'grid', gap: 10 }}>
        <Pillen liste={[{ id: '1', label: 'einmal im Monat' }, { id: '2', label: 'zweimal im Monat' }]} aktiv={date.proMonat} onWahl={v => setDate(x => ({ ...x, proMonat: v }))} farbe={LEUCHT.beziehung} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select value={date.wochentag} onChange={e => setDate(x => ({ ...x, wochentag: Number(e.target.value) }))} style={{ ...eingabe, width: 'auto' }} aria-label="Wochentag">
            {TAGE.map((t, n) => <option key={t} value={n}>{t}</option>)}
          </select>
          <input type="time" value={date.uhrzeit} onChange={e => setDate(x => ({ ...x, uhrzeit: e.target.value }))} style={{ ...eingabe, width: 'auto' }} aria-label="Uhrzeit" />
        </div>
        <Knopf haupt onClick={dateSpeichern}>Rhythmus speichern</Knopf>
      </div>
    );
    if (id === 'funktionen') return (
      <div style={{ display: 'grid', gap: 10 }}>
        <p style={{ margin: 0, color: C.inkDim, fontSize: 14 }}>Alles ist an. Tippt an, was ihr gerade nicht braucht.</p>
        <MehrfachPillen liste={PAAR_FUNKTIONEN.map(f => ({ id: f.id, label: f.titel }))} aktiv={PAAR_FUNKTIONEN.map(f => f.id).filter(x => !anAus.includes(x))}
          onWahl={an => setAus(PAAR_FUNKTIONEN.map(f => f.id).filter(x => !an.includes(x)))} farbe={LEUCHT.beziehung} />
        <Knopf haupt onClick={funktionenSpeichern}>Passt so</Knopf>
      </div>
    );
    return (
      <div style={{ display: 'grid', gap: 10 }}>
        <p style={{ margin: 0, color: C.inkDim, fontSize: 14 }}>Eine Frage am Tag — die Antwort des anderen seht ihr erst nach der eigenen.</p>
        <Knopf haupt href={WEG.familie('wir')}>Zur Tagesfrage</Knopf>
      </div>
    );
  };

  return (
    <Karte i={i} akzent={LEUCHT.beziehung}>
      <Ueberschrift farbe={LEUCHT.beziehung} rechts={<span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{s.stand.erledigt} von {s.stand.gesamt}</span>}>{titel ?? 'Euer Start'}</Ueberschrift>
      <Fortschritt anteil={s.stand.erledigt / s.stand.gesamt} farbe={LEUCHT.beziehung} />
      <div style={{ marginTop: 12 }}>
        <Liste>
          {s.stand.schritte.map(x => (
            <div key={x.id}>
              <Zeile links={<Punkt farbe={x.fertig ? LEUCHT.beziehung : C.inkLeise} />} titel={x.fertig ? <s style={{ color: C.inkDim }}>{TITEL[x.id]}</s> : TITEL[x.id]}
                unter={x.hinweis} aktiv={aktiv === x.id} onClick={x.fertig ? undefined : () => { setMeldung(null); setOffen(x.id); }} />
              {aktiv === x.id && !x.fertig && <div style={{ padding: '4px 0 12px 22px' }}>{inhalt(x.id)}</div>}
            </div>
          ))}
        </Liste>
      </div>
      {meldung && <div style={{ marginTop: 10 }}><Hinweis art={meldung.art} rolle="status">{meldung.text}</Hinweis></div>}
      <div style={{ marginTop: 10 }}><Knopf leise onClick={ausblenden}>Später</Knopf></div>
    </Karte>
  );
}
