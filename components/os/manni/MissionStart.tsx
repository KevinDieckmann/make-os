'use client';

// ─── /os/manni — Vision Control: der Start (13.12., MANNI_PLAN.md › E5 + 8; seit 18.12. die neue Hülle, Paket F3b) ─────────────────────
// Ruhe (VISION_CONTROL_BAU.md › 1.4, Entwurf prototype/vision-control): die Erde als ruhiger Hintergrund, Manni als Licht groß in der Mitte,
// darunter der Gruß und die EINE Zahl, die heute zählt (Antwort zuerst) — alles andere eingeklappt. Sobald etwas geöffnet wird (eine Seite, ein
// Raster), gleitet Manni nach links ins Gespräch (`lichtGleiten`). Zwei Modi (lib/manni/modus.ts): feste CEO-Läufe und Cockpit-Übernahme gibt es
// nur im Business — privat läuft nichts von selbst. Am Handy: das Gespräch im Vollbild (`?chat=1`), Manni klein im Kopf.
// Bewertung 19.12.: am Handy steht „Mit <Assistent> sprechen“ direkt unter der einen Zahl und VOR dem Briefing, dazu „N warten auf dein Ja“; beim
// ersten Start (keine Zahl, keine Karten — beides wirklich gelesen, nicht bloß nicht geladen) ein Leerzustand mit drei Wegen (lib/manni/einstiege.ts).

import { AutonomieKarte } from './AutonomieKarte';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Seite, Karte, Knopf, Erklaert, Leerzustand, Schalter, useMedien } from '../ui';
import { ansichtSetzen, useKlarStand } from './klar-buehne';
import { Compass } from 'lucide-react';
import { useSichtbarLaden } from './Freigaben';
import { ersteWegeFuer } from '@/lib/manni/einstiege';
import { ManniFigur } from './Figur';
import { LichtManni, lichtGleiten } from './LichtManni';
import { useMission } from './useMission';
import { useFenster } from './fenster';
import { CeoLaeufe } from './CeoLaeufe';
import { CockpitUebernahme } from './CockpitUebernahme';
import { VisionBrain } from './VisionBrain';
import { MorgenBriefing } from './MorgenBriefing';
import { MorgenAngebot } from './MorgenAngebot';
import { AbendBilanz } from './AbendBilanz';
import { assistentName } from '@/lib/make-one/assistent';
import { BEDEUTUNG_FARBE, FARBE, VISION } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { berlinerStunde, datumZeile, grussFuer, istBrainAnsicht, wichtigeZahl, type WichtigeZahl } from '@/lib/manni/huelle';
import { istAbend } from '@/lib/manni/tagesbericht';
import { instrumenteAus } from '@/lib/manni/instrumente';
import type { PrivatInstrument } from '@/lib/manni/instrumente-privat';
import type { MissionModus } from '@/lib/manni/modus';

const ASSISTENT_NAME = assistentName();

const ZONEN: { titel: string; text: string; beispiel: string }[] = [
  { titel: `Links: ${ASSISTENT_NAME}`, text: 'Sprich oder schreib, was zu tun ist. Er kennt Brain, Aufgaben, Termine und die Bereiche des gewählten Modus und gibt Fachaufträge an die Heads weiter.', beispiel: '„Was brennt diese Woche, und was ist die eine Sache für heute?“' },
  { titel: 'Mitte: die Bühne', text: `Hier öffnet ${ASSISTENT_NAME} die Ansicht, über die ihr sprecht — echte Seiten von MAKE OS, in denen du direkt weiterarbeiten kannst. Darunter zeigt die Schritt-Leiste jeden Schritt eines Ablaufs.`, beispiel: '„Zeig mir die offenen Rechnungen.“' },
  { titel: 'Rechts: Wartet auf dich · Läuft', text: `Alles, was ${ASSISTENT_NAME} vorbereitet hat und dein Ja braucht, und was gerade läuft. Nichts verlässt das System ohne deinen Klick.`, beispiel: 'Die Top 3 der Woche warten auf deine Bestätigung.' },
];

/** `?chat=1` in der Adresse — das Gespräch im Vollbild (nur am Handy wirksam). */
function useSearchParamsChat(): boolean {
  return useSearchParams()?.get('chat') === '1';
}

export function MissionStart() {
  const { an, moeglich, modus, setzen } = useMission();
  const privat = modus === 'privat';
  const router = useRouter();
  const klarStand = useKlarStand();
  const fenster = useFenster();
  useEffect(() => { if (moeglich) setzen(true); }, [moeglich, setzen]);
  // Vision Control als Handy-App (18.12.): mit `?chat=1` füllt das Gespräch am Handy (≤ 720 px) den Bildschirm — dasselbe Dock wie am Rechner,
  // nur per CSS groß gezogen (app/globals.css › „Vision Control am Handy“). Der Kurzbefehl der installierten App führt direkt hierher.
  const chatWunsch = useSearchParamsChat();
  // Ansicht Brain (18.12., `?ansicht=brain`): kein Modus — das Brain des gewählten Modus groß auf der Bühne (auch in der Bühnen-Fassung am Handy).
  const brain = istBrainAnsicht(useSearchParams()?.get('ansicht'));
  const chat = moeglich && chatWunsch;
  // Am Handy im Vollbild-Gespräch liegt die Ruhe unsichtbar HINTER dem Gespräch — sie wird dort gar nicht erst gebaut (kein zweites Licht, keine
  // Abrufe für Zahl und Briefing, die niemand sieht; 19.12.). Zurück zur Übersicht führt „‹“ in der Kopfzeile des Gesprächs.
  const hinterGespraech = useMedien('(max-width: 720px)') && chat;
  useEffect(() => {
    if (!chat) return;
    document.documentElement.dataset.missionChat = 'an';
    return () => { delete document.documentElement.dataset.missionChat; };
  }, [chat]);

  // Gleiten: kommt man in die Ruhe, schwebt Manni aus dem Gespräch in die Mitte; geht etwas auf, gleitet er zurück nach links.
  const ruhe = an && fenster.length < 2 && !brain && !hinterGespraech;
  useEffect(() => {
    if (!ruhe) return;
    lichtGleiten('dock', 'gross');
    return () => lichtGleiten('gross', 'dock');
  }, [ruhe]);

  if (!moeglich) {
    return (
      <Seite titel="Vision Control">
        <Karte>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
            <ManniFigur zustand="ruhig" groesse={96} />
            <div style={{ flex: '1 1 260px', fontSize: 15, lineHeight: 1.55, color: FARBE.ink }}>
              Vision Control gibt es in zwei Modi — Business und Privat. Wähle oben den Bereich.
            </div>
          </div>
          <div style={{ marginTop: 14 }}><Knopf haupt onClick={() => router.push('/os/manni?space=business')}>Zum Business wechseln</Knopf></div>
        </Karte>
      </Seite>
    );
  }

  if (brain) return <VisionBrain modus={modus} />;

  return (
    <div className="vision-start-seite">
      {/* Ruhe: Manni groß, Gruß, die eine Zahl. Ausgeschaltet (Vision Control verlassen) bleibt die Seite schlicht mit dem Knopf zum Einschalten. */}
      {an ? (hinterGespraech ? null : <Ruhe modus={modus} />) : (
        <Seite titel="Vision Control" rechts={<Knopf haupt onClick={() => setzen(true)}>Vision Control einschalten</Knopf>}>
          <Karte><p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: FARBE.ink }}>Vision Control ist auf diesem Gerät aus. Schalte es ein, um mit {ASSISTENT_NAME} zu steuern.</p></Karte>
        </Seite>
      )}
      {/* Nur am Handy: das Gespräch im Vollbild öffnen — eingeschaltet steht der Knopf in der Ruhe direkt unter der einen Zahl (`HandyEinstieg`). */}
      {!an && <div className="mission-handy"><Knopf haupt voll onClick={() => router.push(WEG.manniChat(modus))}>Mit {ASSISTENT_NAME} sprechen</Knopf></div>}
      {/* Die Kopfzeile des Vollbild-Gesprächs (zurück · Licht · Zustand · „N warten“ · Menü) zeichnet seit 19.12. das Gespräch selbst (HandyKopf im Dock) —
          EINE Kopfzeile statt zweier. */}
      {/* Einzelheiten eingeklappt (Antwort zuerst): die festen Läufe, die Cockpit-Übernahme und wie Vision Control aufgebaut ist. */}
      <details className="vision-mehr">
        <summary>Mehr zu Vision Control</summary>
        <div style={{ display: 'grid', gap: 16, marginTop: 12 }}>
          {/* Ansicht je Gerät (19.12. spät): Klar (Vorgabe) — nur Manni und die Eingabe, alles andere blendet bei Bedarf ein · Alles offen — die festen Spalten. */}
          <div><Schalter an={klarStand.ansicht === 'klar'} onChange={an => ansichtSetzen(an ? 'klar' : 'alles')} erklaerung="manni.ansichtKlar">Ansicht: Klar</Schalter></div>
          <AutonomieKarte privat={privat} />
          {!privat && <CeoLaeufe />}
          {!privat && <CockpitUebernahme />}
          <div className="mission-zonen">
            {ZONEN.map((z, i) => (
              <Karte key={z.titel} i={i + 2}>
                <div style={{ fontSize: 16, fontWeight: 650, color: FARBE.ink }}>{z.titel}</div>
                <p style={{ fontSize: 14, lineHeight: 1.55, color: FARBE.inkDim, margin: '6px 0 0' }}>{z.text}</p>
                <p style={{ fontSize: 13, color: FARBE.inkLeise, margin: '8px 0 0' }}>Zum Beispiel: {z.beispiel}</p>
              </Karte>
            ))}
            <Karte i={5}>
              <div style={{ fontSize: 16, fontWeight: 650, color: FARBE.ink }}>Tastatur</div>
              <p style={{ fontSize: 14, lineHeight: 1.7, color: FARBE.inkDim, margin: '6px 0 0' }}>
                ⌘J ins Eingabefeld · ⌘⇧M Vision Control an/aus · Esc hält eine Antwort an · / zeigt Befehle · ↑ holt die letzte Frage · Leertaste halten (Feld leer) = sprechen · ⌘↵ gibt die markierte Karte frei · J/N = Ja/Nein an der markierten Karte (nie bei Geld, Außenwirkung, Löschen) · ⌘K „{ASSISTENT_NAME} fragen“ · ⌘⇧Leertaste Gespräch an/aus. Klarer Bildschirm: „/“ ins Feld · G ganzes Gespräch · Esc schließt die Tafel.
              </p>
            </Karte>
          </div>
          <div><Knopf leise onClick={() => setzen(false)}>Vision Control verlassen</Knopf></div>
        </div>
      </details>
    </div>
  );
}

/** Die Ruhe: Manni groß in der Mitte, Gruß, Datum und die eine Zahl. */
function Ruhe({ modus }: { modus: MissionModus }) {
  const gross = useMedien('(min-width: 1800px)');
  // Handy (22.12., Kevin: „Am Handy einfacher — das Wichtigste klar“): Manni klein, damit Zahl und „Mit … sprechen“ ohne Rollen erreichbar sind.
  const handy = useMedien('(max-width: 720px)');
  const [jetzt, setJetzt] = useState<Date | null>(null);
  useEffect(() => { setJetzt(new Date()); const iv = window.setInterval(() => setJetzt(new Date()), 60_000); return () => window.clearInterval(iv); }, []);
  // Morgen-Briefing (18.12., B1): läuft es, steht nur die Meldung links und die Erde rechts — Gruß und Zahl warten (feste Stelle, damit es nicht neu startet).
  const [briefing, setBriefing] = useState(false);
  // Tagesbilanz (19.12.): ab 17 Uhr Berliner Zeit statt des Briefings die Bilanz des Tages — ein laufendes Briefing wird dabei nie unterbrochen.
  const abend = !!jetzt && istAbend(jetzt) && !briefing;
  return (
    <section className="vision-ruhe" aria-label="Vision Control" data-briefing={briefing ? 'an' : undefined} style={briefing ? { alignItems: 'flex-start' } : undefined}>
      {!briefing && <LichtManni zustand="ruhig" groesse={handy ? 96 : gross ? 300 : 220} modus={modus} anker="gross" />}
      {!briefing && <h1 className="vision-gruss">{jetzt ? grussFuer(berlinerStunde(jetzt)) : ' '}</h1>}
      {!briefing && <p className="vision-datum">{jetzt ? datumZeile(jetzt) : ' '}</p>}
      {!briefing && <EineZahl modus={modus} />}
      {/* Morgen mit Manni (22.12., A4): einmal am Tag morgens anbieten — erst nach dem Welt-Briefing, gestartet nur per Klick. */}
      {!briefing && !abend && <MorgenAngebot modus={modus} />}
      <HandyEinstieg modus={modus} />
      {abend ? <div className="vision-tagesbilanz" style={{ width: '100%', display: 'contents' }}><AbendBilanz modus={modus} /></div> : <MorgenBriefing modus={modus} beiLauf={setBriefing} />}
      {!briefing && <p className="vision-hinweis">{modus === 'privat' ? `Sag ${ASSISTENT_NAME} links, worum es geht — Gesundheit, Routinen, Familie oder Haushalt.` : `Sag ${ASSISTENT_NAME} links, was zu tun ist — er holt die Ansicht in die Mitte und zeigt jeden Schritt.`}</p>}
    </section>
  );
}

/** Wie viele Karten im Bereich auf ein Ja warten — `null` = (noch) nicht bekannt. Liest den Stapel der Sicht (der Server filtert); nur, wenn `an`. */
function useWartet(modus: MissionModus, an: boolean): number | null {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => { setN(null); }, [modus]);
  const laden = useCallback(() => {
    if (!an) return;
    fetch(`/api/manni/stapel?space=${modus}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null))
      .then((d: { offen?: unknown } | null) => { if (d) setN(Number(d.offen) || 0); }).catch(() => undefined);
  }, [modus, an]);
  useSichtbarLaden(laden, 60_000);
  return n;
}

/**
 * Nur am Handy (per CSS `.mission-handy`): der Einstieg ins Gespräch direkt unter der einen Zahl und VOR dem Briefing — und schon hier, wie viel
 * auf ein Ja wartet (führt zu den Freigaben des Bereichs). Am Rechner steht beides links im Gespräch bzw. rechts in „Wartet auf dich“.
 */
function HandyEinstieg({ modus }: { modus: MissionModus }) {
  const router = useRouter();
  const handy = useMedien('(max-width: 720px)');
  const wartet = useWartet(modus, handy);
  return (
    // Am Handy (22.12.) unten fest über der Handy-Leiste (`.vision-handy-einstieg`, app/globals.css): immer mit dem Daumen erreichbar, egal wie weit
    // Briefing oder Bilanz darunter reichen — EINE Zeile: die Hauptaktion breit, daneben klein, was auf ein Ja wartet.
    <div className="mission-handy" style={{ width: '100%', maxWidth: 420, margin: '14px 0 6px' }}><div className="vision-handy-einstieg">
      <div style={{ flex: 1, minWidth: 0 }}><Knopf haupt voll onClick={() => router.push(WEG.manniChat(modus))}>Mit {ASSISTENT_NAME} sprechen</Knopf></div>
      {!!wartet && (
        <Link href={WEG.freigaben(undefined, modus)} aria-label={`${wartet} ${wartet === 1 ? 'Freigabe wartet' : 'Freigaben warten'} auf dein Ja — öffnen`}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '0 14px', borderRadius: 999, border: `1px solid ${BEDEUTUNG_FARBE.achtung}`, color: BEDEUTUNG_FARBE.achtung, fontSize: 14, textDecoration: 'none', whiteSpace: 'nowrap', flex: 'none' }}>
          {wartet} {wartet === 1 ? 'wartet' : 'warten'} ›
        </Link>
      )}
    </div></div>
  );
}

/**
 * Erster Start: keine Zahl UND keine Karte — statt einer leeren Mitte drei Wege (Einrichtung · erstes Jahresziel · Kontakte), je Modus passend.
 * Nur, wenn der Stapel wirklich gelesen und leer ist (`0`); „nicht bekannt“ zeigt nichts.
 */
function ErsterStart({ modus }: { modus: MissionModus }) {
  const handy = useMedien('(max-width: 720px)');
  const wartet = useWartet(modus, true);
  if (wartet !== 0) return null;
  return (
    <div data-vision="erster-start" style={{ width: 'min(520px, 100%)', marginTop: 10 }}>
      <Leerzustand symbol={<Compass size={22} />} titel="Hier fängt es an"
        aktion={(
          <div style={{ display: 'grid', gap: 8 }}>
            {/* Eine Hauptaktion: am Rechner die Einrichtung — am Handy ist es „Mit … sprechen“ direkt darunter. */}
            {ersteWegeFuer(modus).map((w, i) => <Knopf key={w.id} href={w.href} voll haupt={i === 0 && !handy} leise={i > 0 || handy} titel={w.warum}>{w.etikett}</Knopf>)}
          </div>
        )}>
        Noch gibt es keine Zahl, an der sich der Tag misst, und nichts wartet auf dein Ja. Drei Wege für den Anfang.
      </Leerzustand>
    </div>
  );
}

/** JSON einer Quelle oder `undefined`, wenn sie scheitert — „nicht geladen“ ist nicht „leer“. */
const holen = (url: string) => fetch(url).then(r => (r.ok ? r.json() : undefined)).catch(() => undefined);

/** Die eine Zahl (Halo-Anleihe): aus den Instrumenten, die es schon gibt — rechnet nichts neu. Fehlt alles, steht nichts (kein Platzhalter). */
function EineZahl({ modus }: { modus: MissionModus }) {
  const [zahl, setZahl] = useState<WichtigeZahl | null | undefined>(undefined);
  // „Leer“ heißt: alle Quellen sind gelesen und es gibt wirklich keine Zahl — eine nicht erreichbare Quelle ist kein erster Start.
  const [leer, setLeer] = useState(false);
  const laden = useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    const zahlSetzen = (z: WichtigeZahl | null, geladen: boolean) => { setZahl(z); setLeer(z === null && geladen); };
    if (modus === 'privat') {
      void holen('/api/manni/instrumente?space=privat').then(d => zahlSetzen(wichtigeZahl('privat', Array.isArray(d?.instrumente) ? d.instrumente as PrivatInstrument[] : []), d !== undefined));
      return;
    }
    const jahr = new Date().getFullYear();
    void Promise.all([holen('/api/business?space=business'), holen('/api/state/ziele?space=business')]).then(([b, z]) =>
      zahlSetzen(wichtigeZahl('business', instrumenteAus({ bi: b?.bi ?? null, mrr: typeof b?.modell?.mrr === 'number' ? b.modell.mrr : null, jahresziele: Array.isArray(z?.jahr) ? z.jahr : [], jahr, nichtGeladen: { index: b === undefined, ziele: z === undefined } })), b !== undefined && z !== undefined));
  }, [modus]);
  useEffect(() => {
    setZahl(undefined); setLeer(false);
    laden();
    const iv = window.setInterval(laden, 300_000);
    window.addEventListener('make-mission-neu', laden);
    return () => { window.clearInterval(iv); window.removeEventListener('make-mission-neu', laden); };
  }, [laden]);
  if (zahl === undefined) return <div className="manni-skelett" style={{ width: 220, height: 88, margin: '8px auto 0' }} aria-hidden />;
  if (zahl === null) return leer ? <ErsterStart modus={modus} /> : null;
  const farbe = zahl.ton === 'rot' ? BEDEUTUNG_FARBE.kritisch : zahl.ton === 'gelb' ? BEDEUTUNG_FARBE.achtung : VISION[modus].akzent;
  return (
    <div className="vision-zahl">
      <Erklaert erklaerung="manni.eineZahl" name={zahl.titel}>
        <span className="vision-zahl-titel">{zahl.titel}</span>
      </Erklaert>
      <Link href={zahl.href} className="vision-zahl-wert" style={{ color: zahl.ton === 'grau' ? FARBE.ink : farbe }} aria-label={`${zahl.titel}: ${zahl.anzeige} — öffnen`}>{zahl.anzeige}</Link>
      {zahl.warum && <span className="vision-zahl-warum">{zahl.warum}</span>}
    </div>
  );
}
