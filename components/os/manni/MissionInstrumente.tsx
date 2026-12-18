'use client';

// ─── Vision Control › Instrumente oben (13.12., MANNI_PLAN.md › 11, B1) ───────────────────────────────────────────────────────────
// Fünf Instrumente über der Bühne: Nordstern (Ring) · MRR · Runway · Pipeline-Deckung · Überfällig. Gerechnet wird nichts hier — die Werte
// kommen aus dem Business-Index und dem Jahresziel (lib/manni/instrumente.ts). Klick = die Ansicht öffnet sich auf der Bühne; mit ⌘/Strg-Klick
// kommt sie als weiteres Fenster daneben. Nur eingeschaltet geladen, im Hintergrund alle 5 Minuten neu (nur sichtbar).
// Audit 18.12.: jede Antwort wird geprüft — eine gescheiterte Quelle heißt „nicht geladen“ (nie eine falsche Lücke); scheitern beide, steht ein
// Hinweis mit „Neu laden“ da. Skelett-Kacheln statt „…“, aria-busy; jedes Instrument trägt sein „i“ (Wie gerechnet · Beispiel · Was tun).

import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useMission } from './useMission';
import { fensterDazu, fensterSetzen } from './fenster';
import { instrumenteAus, type Instrument, type InstrumentTon } from '@/lib/manni/instrumente';
import type { PrivatInstrument } from '@/lib/manni/instrumente-privat';
import { FARBE, ECKE } from '@/lib/make-one/design';
import { SEITEN_SUCHE } from '@/lib/make-one/seiten';
import { kennzahlTextVon } from '@/lib/erklaerungen/kennzahlen';
import { Hinweis, Knopf } from '../ui';
import { ErklaerKnopf, ErklaerPanel, type ErklaerAbschnitt } from '../ui/erklaerung';

const TON: Record<InstrumentTon, string> = { gruen: FARBE.aktiv, gelb: FARBE.achtung, rot: FARBE.kritisch, grau: FARBE.inkLeise };
const ERKLAERUNG: Record<Instrument['id'], ReturnType<typeof kennzahlTextVon>> = {
  nordstern: kennzahlTextVon('manni.nordstern'),
  mrr: kennzahlTextVon('manni.mrr'),
  runway: kennzahlTextVon('manni.runway'),
  pipeline: kennzahlTextVon('manni.pipeline'),
  ueberfaellig: kennzahlTextVon('manni.ueberfaellig'),
};
const ERKLAERUNG_PRIVAT: Record<PrivatInstrument['id'], ErklaerAbschnitt[]> = {
  'privat-score': kennzahlTextVon('manni.privat-score'),
  routinen: kennzahlTextVon('manni.routinen'),
  erholung: kennzahlTextVon('manni.erholung'),
  haushalt: kennzahlTextVon('manni.haushalt'),
  familie: kennzahlTextVon('manni.familie'),
};

/**
 * Die Zahl eines Segments (Prüf-Schleife 19.12.): „7.750 € / 20.000 €“ steht als große Zahl + kleines „von 20.000 €“ darunter; ein Satz statt
 * einer Zahl („kein Verbrauch“) wird kleiner und darf zwei Zeilen nehmen — nie abgeschnitten mitten im Wort.
 */
function SegmentZahl({ anzeige }: { anzeige: string | null }) {
  if (!anzeige) return <span className="vision-segment-zahl" style={{ color: FARBE.inkLeise }}>fehlt</span>;
  const [haupt, ziel] = anzeige.split(' / ');
  const satz = !/\d/.test(haupt) || haupt.length > 11;
  return (
    <>
      <span className={`vision-segment-zahl${satz ? ' vision-segment-zahl-satz' : ''}`} style={{ color: FARBE.ink }}>{haupt}</span>
      {ziel && <span className="vision-segment-von">von {ziel}</span>}
    </>
  );
}

/** Was die Leiste je Segment braucht — Business und Privat liefern dieselbe Form. */
interface Segment { id: string; titel: string; anzeige: string | null; luecke?: string; ton: InstrumentTon; anteil?: number | null; erklaerung: ErklaerAbschnitt[] }

/**
 * Die Instrumenten-Leiste (Prüf-Schleife 19.12.): EINE gläserne Leiste mit fünf gleich breiten Segmenten, feine Trennlinien statt fünf Kacheln —
 * bricht nie um. Je Segment: Ring bzw. Punkt in der Zustandsfarbe, Wort (eine Zeile), Zahl (eine Zeile, voller Wert im Titel) und das „i“ in der
 * Ecke (44 × 44 Tippfläche über dem Rand). Die geöffnete Erklärung steht unter der Leiste, volle Breite. Rechnet nichts.
 */
function InstrumentLeiste({ segmente, oeffnen }: { segmente: Segment[] | null; oeffnen: (id: string, e: MouseEvent) => void }) {
  const [offen, setOffen] = useState<string | null>(null);
  const offenesSegment = segmente?.find(s => s.id === offen);
  return (
    <div className="mission-instrumente" role="group" aria-label="Instrumente" aria-busy={segmente === null}>
      <div className="vision-instrumentleiste">
        {segmente === null
          ? Array.from({ length: 5 }, (_, n) => <div key={n} className="vision-segment"><div className="manni-skelett" style={{ height: 40, borderRadius: ECKE.flach }} aria-hidden /></div>)
          : segmente.map(i => (
            <div key={i.id} className="vision-segment" data-ton={i.ton}>
              <button type="button" onClick={e => oeffnen(i.id, e)} className="vision-segment-knopf"
                title={i.luecke ? `${i.titel}: ${i.luecke}` : `${i.titel}: ${i.anzeige ?? 'fehlt'} — öffnen`}
                aria-label={`${i.titel}: ${i.anzeige ?? i.luecke ?? 'fehlt'} — öffnen`}>
                {typeof i.anteil === 'number' ? <Ring anteil={i.anteil} farbe={TON[i.ton]} /> : <span aria-hidden className="vision-segment-punkt" style={{ background: TON[i.ton], boxShadow: `0 0 10px ${TON[i.ton]}66` }} />}
                <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span className="vision-segment-wort">{i.titel}</span>
                  <SegmentZahl anzeige={i.anzeige} />
                </span>
              </button>
              {i.erklaerung.length > 0 && (
                <span className="vision-segment-i">
                  <ErklaerKnopf offen={offen === i.id} onClick={() => setOffen(o => (o === i.id ? null : i.id))} id={`erkl-instrument-${i.id}`} name={i.titel} />
                </span>
              )}
            </div>
          ))}
      </div>
      {offenesSegment && <ErklaerPanel id={`erkl-instrument-${offenesSegment.id}`} abschnitte={offenesSegment.erklaerung} style={{ marginTop: 8 }} />}
    </div>
  );
}

function Ring({ anteil, farbe }: { anteil: number; farbe: string }) {
  const r = 15, u = 2 * Math.PI * r;
  return (
    <svg width={38} height={38} viewBox="0 0 38 38" aria-hidden style={{ flex: '0 0 auto' }}>
      <circle cx={19} cy={19} r={r} fill="none" stroke={FARBE.linie} strokeWidth={4} />
      <circle cx={19} cy={19} r={r} fill="none" stroke={farbe} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${u * anteil} ${u}`} transform="rotate(-90 19 19)" />
    </svg>
  );
}

export function MissionInstrumente() {
  const { an, modus } = useMission();
  // Zwei Modi (18.12., lib/manni/modus.ts): im Modus Privat kommen die Instrumente fertig vom Server (`/api/manni/instrumente?space=privat`) —
  // der Business-Index und die Business-Ziele werden dort gar nicht erst angefragt.
  return !an ? null : modus === 'privat' ? <InstrumentePrivat /> : <InstrumenteInhalt />;
}

/** Die fünf Instrumente des Privat-Modus — nur zeichnen, was der Server sagt (Zahl oder der Satz, was fehlt). Das neue Layout baut Paket F3b. */
function InstrumentePrivat() {
  const router = useRouter();
  const [liste, setListe] = useState<PrivatInstrument[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const laden = useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    holen('/api/manni/instrumente?space=privat').then(d => { setFehler(d === undefined); if (Array.isArray(d?.instrumente)) setListe(d.instrumente as PrivatInstrument[]); });
  }, []);
  useEffect(() => {
    laden();
    const iv = setInterval(laden, 300_000);
    window.addEventListener('make-mission-neu', laden);
    document.addEventListener('visibilitychange', laden);
    return () => { clearInterval(iv); window.removeEventListener('make-mission-neu', laden); document.removeEventListener('visibilitychange', laden); };
  }, [laden]);
  if (fehler && liste === null) {
    return (
      <div className="mission-instrumente mission-instrumente-hinweis" role="group" aria-label="Instrumente">
        <Hinweis art="kritisch" aktion={<Knopf leise onClick={() => { setFehler(false); laden(); }}>Neu laden</Knopf>}>Die Instrumente sind gerade nicht erreichbar.</Hinweis>
      </div>
    );
  }
  return (
    <InstrumentLeiste
      segmente={liste?.map(i => ({ id: i.id, titel: i.titel, anzeige: i.anzeige, luecke: i.luecke, ton: i.ton, anteil: i.anteil, erklaerung: ERKLAERUNG_PRIVAT[i.id] ?? [] })) ?? null}
      oeffnen={id => { const i = liste?.find(x => x.id === id); if (i) { fensterSetzen([]); router.push(i.href); } }} />
  );
}

/** JSON einer Quelle oder `undefined`, wenn sie scheitert (Netz, 4xx/5xx) — „nicht geladen“ ist etwas anderes als „leer“. */
const holen = (url: string) => fetch(url).then(r => (r.ok ? r.json() : undefined)).catch(() => undefined);

function InstrumenteInhalt() {
  const router = useRouter();
  const pfad = usePathname() ?? '/os';
  const [liste, setListe] = useState<Instrument[] | null>(null);
  const [beideFehlen, setBeideFehlen] = useState(false);

  const laden = useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    const jahr = new Date().getFullYear();
    Promise.all([holen('/api/business?space=business'), holen('/api/state/ziele?space=business')]).then(([b, z]) => {
      setBeideFehlen(b === undefined && z === undefined);
      setListe(instrumenteAus({ bi: b?.bi ?? null, mrr: typeof b?.modell?.mrr === 'number' ? b.modell.mrr : null, jahresziele: Array.isArray(z?.jahr) ? z.jahr : [], jahr, nichtGeladen: { index: b === undefined, ziele: z === undefined } }));
    });
  }, []);

  useEffect(() => {
    laden();
    const iv = setInterval(laden, 300_000);
    window.addEventListener('make-mission-neu', laden);
    document.addEventListener('visibilitychange', laden);
    return () => { clearInterval(iv); window.removeEventListener('make-mission-neu', laden); document.removeEventListener('visibilitychange', laden); };
  }, [laden]);

  const oeffnen = (i: Instrument, daneben: boolean) => {
    if (daneben) {
      const jetzt = SEITEN_SUCHE.find(s => s.href.split(/[?#]/)[0] === pfad);
      fensterDazu({ titel: i.titel, href: i.href }, { titel: jetzt?.titel ?? 'Aktuelle Ansicht', href: pfad });
    } else { fensterSetzen([]); router.push(i.href); }
  };

  if (beideFehlen) {
    return (
      <div className="mission-instrumente mission-instrumente-hinweis" role="group" aria-label="Instrumente">
        <Hinweis art="kritisch" aktion={<Knopf leise onClick={() => { setBeideFehlen(false); setListe(null); laden(); }}>Neu laden</Knopf>}>
          Die Instrumente sind gerade nicht erreichbar — Business-Index und Ziele antworten nicht.
        </Hinweis>
      </div>
    );
  }

  return (
    <InstrumentLeiste
      segmente={liste?.map(i => ({ id: i.id, titel: i.titel, anzeige: i.anzeige, luecke: i.luecke, ton: i.ton, anteil: i.id === 'nordstern' ? i.anteil : undefined, erklaerung: ERKLAERUNG[i.id] ?? [] })) ?? null}
      oeffnen={(id, e) => { const i = liste?.find(x => x.id === id); if (i) oeffnen(i, e.metaKey || e.ctrlKey); }} />
  );
}
