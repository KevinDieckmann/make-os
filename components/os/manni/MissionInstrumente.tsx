'use client';

// ─── Vision Control › Instrumente oben (13.12., MANNI_PLAN.md › 11, B1) ───────────────────────────────────────────────────────────
// Fünf Instrumente über der Bühne: Nordstern (Ring) · MRR · Runway · Pipeline-Deckung · Überfällig. Gerechnet wird nichts hier — die Werte
// kommen aus dem Business-Index und dem Jahresziel (lib/manni/instrumente.ts). Klick = die Ansicht öffnet sich auf der Bühne; mit ⌘/Strg-Klick
// kommt sie als weiteres Fenster daneben. Nur eingeschaltet geladen, im Hintergrund alle 5 Minuten neu (nur sichtbar).
// Audit 18.12.: jede Antwort wird geprüft — eine gescheiterte Quelle heißt „nicht geladen“ (nie eine falsche Lücke); scheitern beide, steht ein
// Hinweis mit „Neu laden“ da. Skelett-Kacheln statt „…“, aria-busy; jedes Instrument trägt sein „i“ (Wie gerechnet · Beispiel · Was tun).

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useMission } from './useMission';
import { fensterDazu, fensterSetzen } from './fenster';
import { instrumenteAus, type Instrument, type InstrumentTon } from '@/lib/manni/instrumente';
import type { PrivatInstrument } from '@/lib/manni/instrumente-privat';
import { FARBE, ECKE } from '@/lib/make-one/design';
import { SEITEN_SUCHE } from '@/lib/make-one/seiten';
import { kennzahlTextVon } from '@/lib/erklaerungen/kennzahlen';
import { Erklaert, Hinweis, Knopf } from '../ui';

const TON: Record<InstrumentTon, string> = { gruen: FARBE.aktiv, gelb: FARBE.achtung, rot: FARBE.kritisch, grau: FARBE.inkLeise };
const ERKLAERUNG: Record<Instrument['id'], ReturnType<typeof kennzahlTextVon>> = {
  nordstern: kennzahlTextVon('manni.nordstern'),
  mrr: kennzahlTextVon('manni.mrr'),
  runway: kennzahlTextVon('manni.runway'),
  pipeline: kennzahlTextVon('manni.pipeline'),
  ueberfaellig: kennzahlTextVon('manni.ueberfaellig'),
};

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
    <div className="mission-instrumente" role="group" aria-label="Instrumente" aria-busy={liste === null}>
      {liste === null
        ? Array.from({ length: 5 }, (_, n) => <div key={n} className="manni-skelett" style={{ minHeight: 56, borderRadius: ECKE.flach }} aria-hidden />)
        : liste.map(i => (
          <button key={i.id} type="button" onClick={() => { fensterSetzen([]); router.push(i.href); }}
            title={i.luecke ? `${i.titel}: ${i.luecke}` : `${i.titel} öffnen`}
            aria-label={`${i.titel}: ${i.anzeige ?? i.luecke ?? 'fehlt'} — öffnen`}
            style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minWidth: 0, minHeight: 56, padding: '8px 12px', borderRadius: ECKE.flach, border: `1px solid ${FARBE.linieWeich}`, background: FARBE.flaeche, color: FARBE.ink, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
            {typeof i.anteil === 'number' ? <Ring anteil={i.anteil} farbe={TON[i.ton]} /> : <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, flex: '0 0 auto', background: TON[i.ton] }} />}
            <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 11, letterSpacing: '.06em', textTransform: 'uppercase', color: FARBE.inkLeise, lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{i.titel}</span>
              <span style={{ fontSize: 16, fontWeight: 650, lineHeight: 1.25, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: i.anzeige ? FARBE.ink : FARBE.inkLeise }}>{i.anzeige ?? 'fehlt'}</span>
            </span>
          </button>
        ))}
    </div>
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
    <div className="mission-instrumente" role="group" aria-label="Instrumente" aria-busy={liste === null}>
      {liste === null
        ? Array.from({ length: 5 }, (_, n) => <div key={n} className="manni-skelett" style={{ minHeight: 56, borderRadius: ECKE.flach }} aria-hidden />)
        : liste.map(i => (
          <Erklaert key={i.id} erklaerung={ERKLAERUNG[i.id]} name={i.titel} breit>
            <button type="button" onClick={e => oeffnen(i, e.metaKey || e.ctrlKey)}
              title={i.luecke ? `${i.titel}: ${i.luecke}` : `${i.titel} öffnen (⌘-Klick: daneben)`}
              aria-label={`${i.titel}: ${i.anzeige ?? i.luecke ?? 'fehlt'} — öffnen`}
              style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minWidth: 0, minHeight: 56, padding: '8px 12px', borderRadius: ECKE.flach, border: `1px solid ${FARBE.linieWeich}`, background: FARBE.flaeche, color: FARBE.ink, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
              {i.id === 'nordstern' && typeof i.anteil === 'number' ? <Ring anteil={i.anteil} farbe={TON[i.ton]} /> : <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, flex: '0 0 auto', background: TON[i.ton] }} />}
              <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 11, letterSpacing: '.06em', textTransform: 'uppercase', color: FARBE.inkLeise, lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{i.titel}</span>
                <span style={{ fontSize: 16, fontWeight: 650, lineHeight: 1.25, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: i.anzeige ? FARBE.ink : FARBE.inkLeise }}>{i.anzeige ?? 'fehlt'}</span>
              </span>
            </button>
          </Erklaert>
        ))}
    </div>
  );
}
