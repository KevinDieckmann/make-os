'use client';

// ─── MAKE OS — Familie & Partnerschaft (24.09.) ─────────────────────────────
// Kevin: „Man muss eine Familie darüber managen. Wichtig ist mir, dass ein
// klarer Fokus auf den Ehepartner gelegt wird, ansonsten geht das Fundament
// kaputt.“ Deshalb zuerst „Wir zwei“, dann „Familie“, dann der „Rahmen“.
// Konzept: docs/konzepte/familie-und-partnerschaft.md
// Werkzeug (22.10. abends, lib/make-one/werkzeuge.ts `FAMILIE_WERKZEUG`): Wir zwei · Familie · Rahmen · Kontakte (/os/menschen) · Automationen & Head im Menü
// links — die Reiterzeile der Seite ist weg; der Bereich steht in der Adresse (`?b=`) und die Seite folgt ihr (vorher las sie ihn nur beim Öffnen).

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Seite, Karte, Ueberschrift, Leer, Knopf, Hinweis, ZielBezug, Wahl as UiWahl, feld, LEUCHT, FlussKarte } from '../ui';
import { BereichAutomationen } from '../werkzeug/BereichAutomationen';
import { FAMILIE_WERKZEUG } from '@/lib/make-one/werkzeuge';
import { Flaeche, Kachel } from '../flaeche/Flaeche';
import { useFamilie, WOCHENTAGE, type FamilieApi } from './daten';
import { WirZwei } from './WirZwei';
import { KonfliktHinweis } from './KonfliktHinweis';
import { PaarEinstellungenKarte } from './Paar';
import { Gespraech } from './Gespraech';
import { FamilieOrga } from './FamilieOrga';
import { Auswahl, Klein, Reihe, Wahl } from './teile';
import { EigeneBusinessFrei } from '../arbeitsrahmen/BusinessFrei';
import { assistentName } from '@/lib/make-one/assistent';

type Bereich = 'wir' | 'familie' | 'rahmen' | 'automationen';

export function FamilieView() {
  const api = useFamilie();
  const params = useSearchParams();
  // `?b=` (WEG.familie, 08.10.; seit 22.10. abends aus dem Werkzeug-Menü): der Bereich folgt der Adresse — `?b=rahmen` führt z. B. aus Kalender und Kapazität
  // direkt zu den Business-freien Zeiten.
  const b = params?.get('b') ?? null;
  const bereich: Bereich = b === 'familie' || b === 'rahmen' || b === 'automationen' ? b : 'wir';
  const [gespraech, setGespraech] = useState(false);
  const d = api.d;
  // Ein anderer Bereich schließt das Paar-Gespräch (wie früher der Reiter) — Eingaben dort speichert das Gespräch selbst.
  useEffect(() => { setGespraech(false); }, [bereich]);
  useEffect(() => {
    if (!d || bereich !== 'rahmen' || window.location.hash !== '#business-frei') return;
    const t = setTimeout(() => document.getElementById('business-frei')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 150);
    return () => clearTimeout(t);
  }, [d, bereich]);

  return (
    <Seite titel="Familie & Partnerschaft" unter="Erst wir zwei, dann die Familie. Gemessen wird, was ihr gemeinsam tut — nie eine Person.">
      {/* Die Bereiche stehen seit 22.10. abends im Werkzeug-Menü links (am Handy im Blatt „Menü“) — keine zweite Reiterzeile. */}
      <ZielBezug bereich="beziehung" />
      {/* Überblick „Für dich“ (04.10. abends): Ist der letzten 3 Monate → heute → Prognose aus echten Daten; serverseitig gefiltert (FlussKarte, /api/fluss). */}
      {d && !gespraech && <FlussKarte bereich="familie" farbe={LEUCHT.beziehung} />}
      {!d ? (
        api.fehler
          ? <Hinweis art="kritisch" titel="Familie & Partnerschaft konnte nicht geladen werden">{api.fehler}</Hinweis>
          : <Karte i={0}><Leer>Lädt …</Leer></Karte>
      ) : bereich === 'automationen' ? (
        <BereichAutomationen werkzeug={FAMILIE_WERKZEUG} space="privat" />
      ) : gespraech ? (
        <Gespraech api={api} onZu={() => setGespraech(false)} />
      ) : bereich === 'wir' ? (
        <WirZwei api={api} onGespraech={() => setGespraech(true)} />
      ) : bereich === 'familie' ? (
        <FamilieOrga api={api} />
      ) : (
        <Rahmen api={api} />
      )}
      {d && <KonfliktHinweis api={api} />}
      {d && api.fehler && <Hinweis art="kritisch">{api.fehler}</Hinweis>}
    </Seite>
  );
}

function Rahmen({ api }: { api: FamilieApi }) {
  const d = api.d!;
  const e = d.familie.einstellungen;
  const setze = (teil: Partial<typeof e>) => api.felder({ einstellungen: { ...e, ...teil } });
  const [ausnahme, setAusnahme] = useState(e.ausnahmeBis ?? '');
  const zeit = (v: string, onW: (x: string) => void, label: string) => <input type="time" value={v} aria-label={label} onChange={x => onW(x.target.value)} style={{ ...feld, width: 'auto', colorScheme: 'dark' }} />;
  return (
    <>
      <Flaeche seite="familie-rahmen">
      <Kachel id="paar" titel="Paar-Funktionen" breite={3}><PaarEinstellungenKarte api={api} /></Kachel>

      <Kachel id="gespraech" titel="Unser Paar-Gespräch" breite={3}>
      <Karte i={0} ton={LEUCHT.beziehung}>
        <Ueberschrift farbe={LEUCHT.beziehung}>Unser Paar-Gespräch</Ueberschrift>
        <Klein>Ein fester Termin pro Woche, 30 bis 45 Minuten, immer mit derselben Agenda. Er ist wichtiger als jedes Business-Meeting — und wird genauso geschützt.</Klein>
        <div style={{ marginTop: 12 }}>
          <Reihe>
            <Auswahl label="Wochentag" wert={e.gespraech.wochentag} liste={WOCHENTAGE.map((w, i) => ({ id: i, label: w }))} onWahl={wochentag => setze({ gespraech: { ...e.gespraech, wochentag } })} />
            {zeit(e.gespraech.uhrzeit, uhrzeit => setze({ gespraech: { ...e.gespraech, uhrzeit } }), 'Uhrzeit')}
            <Auswahl label="Dauer" wert={e.gespraech.dauerMin} liste={[30, 45, 60].map(n => ({ id: n, label: `${n} Minuten` }))} onWahl={dauerMin => setze({ gespraech: { ...e.gespraech, dauerMin } })} />
          </Reihe>
        </div>
      </Karte>
      </Kachel>

      <Kachel id="business-frei" titel="Business-freie Zeiten" breite={3}>
      <Karte i={1}>
        <div id="business-frei" style={{ scrollMarginTop: 80 }} />
        <Ueberschrift farbe={LEUCHT.beziehung}>Business-freie Zeiten</Ueberschrift>
        <Klein>Ehe ist kein Business. In diesen Zeiten bietet der Kalender keine Business-Zeiten an und fragt bei Business-Terminen nach, die Kapazität zählt sie nicht als Arbeitszeit, {assistentName()} und die Heads halten Business-Vorschläge zurück, und die Glocke sammelt Business-Hinweise bis danach. Gilt für alle im Haushalt — MAKE OS fragt im Paar-Gespräch, ob es geklappt hat.</Klein>
        <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
          {e.businessFrei.map((b, i) => (
            <Reihe key={i}>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {WOCHENTAGE.map((w, t) => {
                  const an = b.tage.includes(t);
                  return <UiWahl key={w} klein an={an} farbe={LEUCHT.beziehung} onClick={() => setze({ businessFrei: e.businessFrei.map((x, j) => (j === i ? { ...x, tage: an ? x.tage.filter(y => y !== t) : [...x.tage, t].sort() } : x)) })}>{w.slice(0, 2)}</UiWahl>;
                })}
              </div>
              {zeit(b.von, von => setze({ businessFrei: e.businessFrei.map((x, j) => (j === i ? { ...x, von } : x)) }), 'von')}
              {zeit(b.bis, bis => setze({ businessFrei: e.businessFrei.map((x, j) => (j === i ? { ...x, bis } : x)) }), 'bis')}
              <Knopf leise onClick={() => setze({ businessFrei: e.businessFrei.filter((_, j) => j !== i) })}>Entfernen</Knopf>
            </Reihe>
          ))}
          <div><Knopf leise onClick={() => setze({ businessFrei: [...e.businessFrei, { tage: [6], von: '18:00', bis: '23:59' }] })}>+ Zeitfenster</Knopf></div>
        </div>
        <EigeneBusinessFrei />
      </Karte>
      </Kachel>

      <Kachel id="ausnahme" titel="Ausnahmezeit" breite={3}>
      <Karte i={2}>
        <Ueberschrift>Ausnahmezeit</Ueberschrift>
        <Klein>Urlaub, Krankheit, Geburt, Umzug: Der Rhythmus pausiert, statt euch zu bewerten. Die Business-freien Zeiten gelten auch dann weiter.</Klein>
        <Reihe>
          <input type="date" value={ausnahme} aria-label="Pausiert bis" onChange={x => setAusnahme(x.target.value)} style={{ ...feld, width: 'auto', colorScheme: 'dark', marginTop: 10 }} />
          <Knopf leise onClick={() => setze({ ausnahmeBis: ausnahme || null })}>Pausieren bis dahin</Knopf>
          {e.ausnahmeBis && <Knopf leise onClick={() => { setAusnahme(''); setze({ ausnahmeBis: null }); }}>Pause beenden</Knopf>}
        </Reihe>
      </Karte>
      </Kachel>

      <Kachel id="kinder" titel="Kinder" breite={3}>
      <Karte i={3}>
        <Ueberschrift>Kinder</Ueberschrift>
        <Reihe>
          <Wahl liste={[{ id: 'nein', label: 'Keine Kinder' }, { id: 'ja', label: 'Mit Kindern' }]} aktiv={e.kinder ? 'ja' : 'nein'} onWahl={x => setze({ kinder: x === 'ja' })} farbe={LEUCHT.beziehung} />
          <Klein>Mit Kindern kommen eigene Aufgabenkarten dazu (Kita, Bringen, Kinderarzt, Einzelzeit).</Klein>
        </Reihe>
      </Karte>
      </Kachel>
      </Flaeche>
    </>
  );
}
