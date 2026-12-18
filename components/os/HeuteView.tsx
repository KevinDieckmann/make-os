'use client';

// ─── MAKE OS — Heute: die eine Startseite (Aufräumen Etappe 1, 08.10.) ──────
// Kevin (08.10.): „Die Software wirkt unaufgeräumt und überladen, ich weiß gar nicht mehr wo alles ist.“ Bis dahin gab es
// vier Startseiten — Home (/os), Heute (/os/heute), Übersicht je Space (/os/uebersicht?space=) und Wachstum. Jetzt ist /os
// „Heute“: Gruß und Datum EINMAL oben, darunter die gestaltbare Fläche (Kevin 26.09.: „seine eigene Seite vorne soll man sich
// selber gestalten“) — je Bereich des Kopf-Schalters (`?space=` gewinnt; seit 09.10. immer Privat oder Business). Standard: Steht an, Fokus,
// Termine, Aufgaben, Index und Wachstums-Score als Karten (der Score und der Index standen bis 08.10. im Kopf).
//
// Die gespeicherten Layouts bleiben: die Flächen-Kennungen sind die alten (`home` = bis 09.10. zusammen, `uebersicht-privat`,
// `uebersicht-business`), neue Karten rutschen über `anwenden` an ihre Standardstelle. /os/heute und /os/uebersicht leiten
// hierher (next.config.mjs, der Space-Parameter wandert mit). Wachstum bleibt eine eigene Seite (Score-Karte, Planung).
//
// Nachbesserung 08.10. (Kevin: „ein Schalter, oben“): Heute hat KEINE eigene Umschaltung mehr — die Sicht folgt dem Schalter im
// Kopf (`useSpace().wahl`).
//
// Die zwei Scores (21.10., Kevin: „Privat wie auch im Business einen Score, der alles zusammenbringt“): ganz oben, vor der gestaltbaren Fläche,
// steht der Score des Bereichs — Privat → Privat-Score, Business → Business-Score (components/os/scores/BereichScores.tsx); antippen öffnet alles
// (/os/score). Der Wachstums-Score (gemischt) ist weg: das Widget `score` gibt es nicht mehr (ein gespeicherter Platz zeigt nichts), und der
// Business-Index steht nicht mehr doppelt als Karte im Business-Standard (er IST der Business-Score; als Widget bleibt er im Katalog).
//
// Nur zwei Bereiche (09.10., Kevin: „Oben der Knopf ‚Alles‘ kann raus — es gibt nur Business oder Privat. Und die Zeit wird jedes
// Mal im Hintergrund gemessen, und dann sehen wir das Ganze.“): Heute ist immer Privat ODER Business. Die Fläche `home` (die
// frühere Sicht „Alles“) wird nicht mehr gezeigt — gespeicherte Layouts darunter bleiben liegen, nichts wird gelöscht. „Das Ganze“
// zeigt in beiden Sichten die Zeit-Karte Privat gegen Business (Widget `zeit` mit `space: 'beide'`: heute, 7 Tage, Anteil).

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ZuhauseRaum } from '@/components/privat/raeume/Raeume';
import { raumAus } from '@/lib/make-one/zuhause-raeume';
import { FARBE as C } from '@/lib/make-one/design';
import { Seite, ZielBezug } from './ui';
import { Flaeche } from './flaeche/Flaeche';
import { Anlaesse } from './kalender/Anlaesse';
import { BusinessFreiStatus } from './arbeitsrahmen/BusinessFrei';
import { BereichScores } from './scores/BereichScores';
import { WirBand } from './heute/WirBand';
import { MakiBegleiter } from './maki/MakiBegleiter';
import { useSpace } from '@/hooks/useSpace';
import { useOperativ, useFreigabeModule } from './useInhaber';
import { TEAM_FLAECHE, TEAM_WIDGETS } from '@/lib/zugang/freigabe';
import type { StandardPlatz } from '@/lib/flaeche/modell';
import type { SpaceId } from '@/lib/make-one/space-regeln';
import { instanzArt, zeigtPrivat, type InstanzArt } from '@/lib/instanz/art';

/** Die Sicht von Heute = der Bereich im Kopf (seit 09.10. nur Privat oder Business). */
export type HeuteSicht = SpaceId;

/**
 * Flächen-Kennung je Sicht — die alten Namen, damit kein gespeichertes Layout verloren geht. Die frühere Sicht „Alles“ hieß `home`;
 * sie wird seit 09.10. nicht mehr gezeigt, ihre gespeicherten Layouts bleiben liegen (`HEUTE_FLAECHE_FRUEHER_ALLES`, nie löschen).
 */
export const HEUTE_FLAECHE: Record<HeuteSicht, string> = { privat: 'uebersicht-privat', business: 'uebersicht-business' };
export const HEUTE_FLAECHE_FRUEHER_ALLES = 'home';

/**
 * Der Standard je Sicht (wird nie gespeichert). Kennungen der bisherigen Übersichts-Standards bleiben gleich; neue Karten (Briefing, Top 3) rutschen über
 * `anwenden` auch in gespeicherte Layouts an ihre Standardstelle (lib/flaeche/modell.ts). „Zeit“ (09.10.) steht
 * in beiden Sichten gleich hinter dem Index: Privat gegen Business, heute und 7 Tage — so sieht man „das Ganze“ in jedem Bereich.
 * Jedes Widget hier muss in seine Sicht passen (lib/flaeche/sicht.ts `widgetPasst`, Wächter tests/sicht-business-privat.test.ts) — der Server
 * zeigt ein gespeichertes Layout nur mit passenden Widgets.
 */
export const HEUTE_STANDARD: Record<HeuteSicht, StandardPlatz[]> = {
  privat: [
    // Einrichtung (08.10. spät, Onboarding B5): vorne, solange die eigene Einrichtung offen ist — `anwenden` setzt sie auch in angepasste Layouts.
    { id: 'einrichtung', art: 'einrichtung', breite: 6 },
    // Der Tag in einem Blick (10.10., Kevin 08.10.: „Top-3 Prioritäten, von Manni vorgeschlagen; kurzes Tages-Briefing als Text; offene Freigaben von Manni;
    // Fortschritt der Jahresziele“): Briefing und Fokus, Top 3 und Freigaben, dann was ansteht — die Jahresziele stehen weiter unten bei den Zielen.
    { id: 'briefing', art: 'briefing', breite: 4 },
    { id: 'fokus', art: 'fokus', breite: 2, einstellungen: { space: 'privat' } },
    { id: 'top3', art: 'top3', breite: 4 },
    { id: 'zoe', art: 'zoe', breite: 2, einstellungen: { inbox: true } },
    { id: 'anstehend', art: 'anstehend', breite: 4 },
    { id: 'termine', art: 'termine', breite: 4, einstellungen: { tage: 3, space: 'privat' }, titel: 'Nächste 3 Tage · Privat' },
    { id: 'index', art: 'index', breite: 2, einstellungen: { saeule: 'privat' } },
    { id: 'zeit', art: 'zeit', breite: 2, einstellungen: { space: 'beide' } },
    // Ziele (09.10., Kevin: „zusammen unsere Ziele — und jeder für sich … sonst macht es keinen Sinn“): Unsere · Meine · <Name>; seit 10.10. als „Jahresziele“
    // mit dem wirksamen Fortschritt und einem Link je Ziel.
    { id: 'ziele', art: 'ziele', breite: 4 },
    { id: 'aufgaben', art: 'aufgaben', breite: 4, einstellungen: { space: 'privat', nur: 'dran' } },
    { id: 'koerper', art: 'koerper', breite: 2 },
    // Erholung (10.10., Kevin): die eigene Erholung des Tages — zeichnet nichts, solange die Person keine pflegt.
    { id: 'erholung', art: 'erholung', breite: 2 },
    { id: 'finanzen-privat', art: 'finanzen-privat', breite: 2 },
    { id: 'familie', art: 'familie', breite: 2 },
    // Paar (27.11., Stufe 1): Tagesfrage + Wertschätzung — zeichnet nichts, solange nichts ansteht.
    { id: 'paar', art: 'paar', breite: 2 },
    { id: 'essen', art: 'essen', breite: 2 },
    { id: 'routinen', art: 'routinen', breite: 2 },
  ],
  business: [
    { id: 'einrichtung', art: 'einrichtung', breite: 6 },
    { id: 'briefing', art: 'briefing', breite: 4 },
    { id: 'fokus', art: 'fokus', breite: 2, einstellungen: { space: 'business' } },
    { id: 'top3', art: 'top3', breite: 4 },
    { id: 'zoe', art: 'zoe', breite: 2, einstellungen: { inbox: true } },
    // Heute im Fulfillment (17.10. spät, Kevin: „maximal einfach für uns“): was in den Fällen jetzt dran ist, mit dem Handgriff in der Zeile — ohne Punkt keine Karte.
    { id: 'fulfillment', art: 'fulfillment', breite: 4 },
    // Prozesse heute (22.10., Punkt 69): eine Tageszeile „n gelaufen, m warten auf dich“ mit Link zu Prozesse — ohne Lauf keine Karte.
    { id: 'prozesse', art: 'prozesse', breite: 2 },
    { id: 'anstehend', art: 'anstehend', breite: 4 },
    { id: 'termine', art: 'termine', breite: 4, einstellungen: { tage: 3, space: 'business', business: true }, titel: 'Nächste 3 Tage · Business' },
    { id: 'zeit', art: 'zeit', breite: 2, einstellungen: { space: 'beide' } },
    // Jahresziele auch im Business (10.10.): der Fortschritt der Business-Ziele — der Server liefert hier nur Business (`?space=business`).
    { id: 'ziele', art: 'ziele', breite: 4 },
    { id: 'aufgaben', art: 'aufgaben', breite: 4, einstellungen: { space: 'business', nur: 'dran' } },
    { id: 'traktion', art: 'index', breite: 2, einstellungen: { saeule: 'traktion' } },
    { id: 'dran', art: 'dran', breite: 2 },
    // Kein Wachstums-Score mehr (21.10.: nur noch zwei Scores) — der Business-Score steht über der Fläche (BereichScores), nicht als Karte.
  ],
};

/**
 * Der Standard in einer Instanz mit nur einem Bereich (27.11., Private App — lib/instanz/art.ts; rein, getestet in tests/instanz-art.test.ts):
 * `privat` — keine Inbox (Manni-Karte ohne Postfach), Beziehung nach vorne (Kevin 27.11.: „Beziehung und Sport nach vorne“), Zeit nur Privat;
 * `business` — Zeit nur Business (Privates gibt es dort nicht). `voll`: der Standard wie bisher.
 */
/** Zahlenkarten, die die private Instanz nicht im Standard zeigt (Abendlicht, 28.11.). */
export const PRIVAT_OHNE = new Set(['index', 'zeit', 'finanzen-privat']);

export function heuteStandardFuer(sicht: HeuteSicht, art: InstanzArt = instanzArt()): StandardPlatz[] {
  const basis = HEUTE_STANDARD[sicht];
  if (art === 'voll') return basis;
  const plaetze = basis.map(p => (p.id === 'zoe' ? { ...p, einstellungen: { ...p.einstellungen, inbox: art !== 'privat' } }
    : p.id === 'zeit' ? { ...p, einstellungen: { ...p.einstellungen, space: sicht } } : p));
  if (art !== 'privat') return plaetze;
  // Abendlicht (28.11., Kevin: „nicht … überall Zahlen, Zahlen, Zahlen, sondern … Verbindungen aufbauen“): die reinen Zahlenkarten (Index,
  // Zeit, Finanzen) stehen nicht mehr im Standard — sie bleiben im Katalog und in gespeicherten Layouts. Oben steht das Wir-Band (statt Score).
  // Die vier Schwerpunkte (28.11., Kevin: „Gesundheit, Sport, Routinen und Beziehung Hauptfokus“): nach dem Fokus zuerst Beziehung (Wir zwei,
  // Familie, Wochen-Check, feste Zeiten), dann Ziele je Person und Körper/Erholung/Routinen/Essen — der Tagesrest (Top 3, Termine, Aufgaben) danach.
  const ohneZahlen: StandardPlatz[] = [...plaetze.filter(p => !PRIVAT_OHNE.has(p.id)), ...PRIVAT_SCHWERPUNKT];
  const rang = (id: string) => { const n = PRIVAT_REIHE.indexOf(id); return n < 0 ? PRIVAT_REIHE.length : n; };
  return ohneZahlen.map((p, n) => ({ p, n })).sort((a, b) => rang(a.p.id) - rang(b.p.id) || a.n - b.n).map(x => x.p);
}

/** Karten, die nur die private Instanz im Standard trägt (28.11.) — in `voll` bleiben sie im Katalog. */
const PRIVAT_SCHWERPUNKT: StandardPlatz[] = [
  { id: 'paar-start', art: 'paar-start', breite: 3 },
  { id: 'paar-rhythmus', art: 'paar-rhythmus', breite: 3 },
  { id: 'wochen-check', art: 'wochen-check', breite: 3 },
  { id: 'paarzeiten', art: 'paarzeiten', breite: 3 },
  { id: 'chat', art: 'chat', breite: 3 },
];
/** Reihenfolge der privaten Instanz; nicht genannte Karten folgen in ihrer Standard-Reihenfolge. */
const PRIVAT_REIHE = ['einrichtung', 'paar-start', 'briefing', 'fokus', 'paar', 'paar-rhythmus', 'chat', 'familie', 'wochen-check', 'paarzeiten', 'ziele', 'koerper', 'erholung', 'routinen', 'essen'];

/**
 * Heute eines Team-Kontos (13.11., Team-Freigaben): nur Karten der freigegebenen Module (Fulfillment, Aufgaben, Jahresziele) auf einer eigenen
 * Fläche — kein Score, kein Briefing, keine Termine, kein Manni, keine Anlässe. Der Server liefert/speichert dort ohnehin nur diese Karten.
 */
const TEAM_STANDARD: StandardPlatz[] = [
  { id: 'fulfillment', art: 'fulfillment', breite: 6 },
  { id: 'aufgaben', art: 'aufgaben', breite: 4, einstellungen: { space: 'business', nur: 'dran' } },
  { id: 'ziele', art: 'ziele', breite: 2, einstellungen: { space: 'business' } },
];
export const teamStandard = (module: readonly string[]): StandardPlatz[] => TEAM_STANDARD.filter(p => module.includes((p.art && TEAM_WIDGETS[p.art]) || ''));

function TeamHeute({ module }: { module: readonly string[] }) {
  const [vorname, setVorname] = useState('');
  useEffect(() => { fetch('/api/konto/ich').then(r => r.json()).then(d => setVorname((d.ich?.name ?? '').split(' ')[0])).catch(() => {}); }, []);
  return (
    <Seite titel="Heute" unter={vorname ? `Hallo, ${vorname}` : undefined}>
      <Flaeche key={TEAM_FLAECHE} seite={TEAM_FLAECHE} widgets={teamStandard(module)} />
    </Seite>
  );
}

export function HeuteView() {
  const operativ = useOperativ();
  const freigaben = useFreigabeModule();
  if (operativ === null) return null;
  if (operativ) return <TeamHeute module={freigaben ?? []} />;
  // Private Instanz (28.11., „Unser Zuhause“): die vier Räume auf `/os?raum=…` statt der Karten-Fläche — components/privat/raeume/Raeume.tsx.
  if (instanzArt() === 'privat') return <ZuhauseRaeume />;
  return <HeuteVoll />;
}

function ZuhauseRaeume() {
  const raum = raumAus(useSearchParams()?.get('raum'));
  return <ZuhauseRaum raum={raum} />;
}

function HeuteVoll() {
  // Die Sicht folgt dem Schalter im Kopf (die Adresse `?space=` gewinnt dort schon) — kein zweiter Schalter hier.
  const sicht: HeuteSicht = useSpace().wahl;
  const [datum, setDatum] = useState('');
  const [gruss, setGruss] = useState('Hallo');
  const [vorname, setVorname] = useState('');
  const [abend, setAbend] = useState(false);
  useEffect(() => {
    const jetzt = new Date();
    setDatum(jetzt.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }));
    setGruss(jetzt.getHours() < 11 ? 'Guten Morgen' : jetzt.getHours() < 18 ? 'Guten Tag' : 'Guten Abend');
    setAbend(jetzt.getHours() >= 17);
    fetch('/api/konto/ich').then(r => r.json()).then(d => setVorname((d.ich?.name ?? '').split(' ')[0])).catch(() => {});
  }, []);
  const paar = instanzArt() === 'privat';
  return (
    <Seite titel={paar ? 'Schön, dass ihr da seid' : 'Heute'}
      unter={<span suppressHydrationWarning>{gruss}{vorname ? `, ${vorname}` : ''} · {datum}{zeigtPrivat() && <> · <Link href={`/os/ritual?modus=${abend ? 'abend' : 'morgen'}`} style={{ color: C.inkDim }}>{abend ? 'Tagesende' : 'Tagesstart'} ›</Link></>}</span>}
      // Business-frei (08.10., Lücke 7): nur die eigene Person, nur solange es gilt — seit 11.10. ruhig als Pille im Kopf rechts statt einer
      // eigenen Zeile über den Karten; das Wichtigste des Tages steht trotzdem darunter (die Regel, was wartet, bleibt unverändert).
      rechts={<BusinessFreiStatus kompakt />}
>
      {/* Die zwei Scores (21.10.): oben der Score des Bereichs — antippen öffnet alles (Säulen, Kennzahlen, größter Hebel). */}
      {/* Private Instanz (Abendlicht, 28.11.): das Paar in Worten statt einer Zahl — der Score bleibt unter /os/score erreichbar. */}
      {paar && <MakiBegleiter />}
      {paar ? <WirBand /> : <BereichScores key={`score-${sicht}`} sicht={sicht} />}
      {/* K2 (29.09.): Feiertag NRW heute/morgen. Geburtstage stehen nur in „Steht an“ (F2 M2, eine Stelle). */}
      <Anlaesse geburtstage={false} space={sicht} />
      {sicht === 'privat' && <ZielBezug bereich="privat" max={2} />}
      <Flaeche key={sicht} seite={HEUTE_FLAECHE[sicht]} widgets={heuteStandardFuer(sicht)} />
    </Seite>
  );
}
