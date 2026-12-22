'use client';

// ─── Vision Control › Schritt-Leiste unter der Bühne (18.12., Paket F3b; VISION_CONTROL_BAU.md › 1.4) ──────────────────────────────────
// „Jeder einzelne Schritt muss immer visualisiert werden.“ Die Leiste zeigt den Ablauf, der gerade vorn steht (der zuletzt bewegte laufende,
// `aktiverAblauf`), Schritt für Schritt — und zeichnet NUR, was der Server sagt (`useAblauf`, `/api/manni/ablauf?space=`). Sie schreibt nichts.
// 19.12. (Tempo): unter „Ziel dieses Schritts“ hängen die Ergebnis-Knöpfe des aktuellen Schritts (`SchrittZuege` — NUR dort wird geschrieben, über
// die Route mit Stand), und „Akte folgt“: wechselt der Schritt, öffnet sich sein Ziel von selbst (Regel rein in lib/manni/akte-folgt.ts, je Gerät abschaltbar).
//   · Klick auf einen Schritt mit Ziel → der Server prüft und nennt die Adresse (`?id=&schritt=`), der Datensatz öffnet sich auf der Bühne.
//   · `wartet_ja` → zeigt auf die Karte unter „Wartet auf dich“ (oder öffnet die Freigaben). Das Ja selbst gibt es nur dort, per Klick.
//   · Der Schritt, der gerade läuft oder wartet, trägt `data-licht-ziel` — dorthin fließt der Lichtstrom von Manni.
// Kein Ablauf läuft → keine Leiste (nichts erfinden).

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMission } from './useMission';
import { useAblauf, ablaufAdresse } from './useAblauf';
import { useAkteFolgt, tipptInSeite } from './useAkteFolgt';
import { SchrittZuege } from './SchrittZuege';
import { buehneOeffnen, freigabeZeigen } from './buehne-oeffnen';
import { bilanzBild, fortschritt, schrittBilder, schrittImFokus, type SchrittBild } from '@/lib/manni/huelle';
import { akteDarfFolgen } from '@/lib/manni/akte-folgt';
import type { AblaufMitStand } from '@/lib/ablauf/typen';
import type { NaechsterAblauf } from '@/lib/ablauf/naechstes';
import { ablaufPerKnopf } from './entscheiden';
import { BEDEUTUNG_FARBE, FARBE, VISION } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { Erklaert, Knopf, Schalter } from '../ui';
import { useHandyGespraech } from './HandyTeile';
import { ablaufAufklappen, klarMelden, useKlarStand } from './klar-buehne';
import { BRIEFING_STARTEN } from './stadt-blick';
import { istMorgenArt } from '@/lib/ablauf/morgen-regeln';

export function SchrittLeiste() {
  const { an, modus } = useMission();
  return an ? <SchrittLeisteInhalt modus={modus} /> : null;
}

function SchrittLeisteInhalt({ modus }: { modus: 'business' | 'privat' }) {
  const router = useRouter();
  // Am Handy im Vollbild-Gespräch zeigt das Gespräch den aktuellen Schritt selbst (HandySchritt, 19.12.) — diese Leiste (per CSS dort ohnehin verborgen)
  // liest dann nichts und öffnet nichts von selbst („Akte folgt“ spränge sonst als Blatt über das Gespräch).
  const handy = useHandyGespraech();
  const { aktiv, beendet, laufend, uebernehmen } = useAblauf(modus, !handy);
  const [meldung, setMeldung] = useState('');
  const [weg, setWeg] = useState<string | null>(null);

  /** Das Ziel eines Schritts auf die Bühne holen — der Server prüft und nennt die Adresse. `leise` (Akte folgt): ohne Meldung, wenn es nicht geht. */
  const oeffnen = async (von: Pick<AblaufMitStand, 'id'>, b: SchrittBild, leise = false) => {
    if (!leise) setMeldung('');
    if (!b.klick) return;
    if (b.klick.art === 'freigabe') { freigabeZeigen(b.klick.vorschlagId, () => router.push(WEG.freigaben(undefined, modus))); return; }
    const aktiv = von;
    const q = new URLSearchParams({ id: aktiv.id, schritt: b.klick.schritt });
    const d = await fetch(`${ablaufAdresse(modus)}&${q.toString()}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null) as { ziel?: { href?: unknown; titel?: unknown } } | null;
    const href = typeof d?.ziel?.href === 'string' ? d.ziel.href : '';
    if ((!href || !buehneOeffnen(router, href, typeof d?.ziel?.titel === 'string' ? d.ziel.titel : b.titel)) && !leise) setMeldung('Das lässt sich gerade nicht öffnen — es ist in dieser Sicht nicht (mehr) da.');
  };

  // ── Akte folgt (19.12.): wechselt der aktuelle Schritt, öffnet sich sein Ziel von selbst — nie beim ersten Blick, nie während in einer Seite getippt wird.
  const folgt = useAkteFolgt();
  const gesehen = useRef<{ ablauf: string; schritt: string } | null>(null);
  const stand = useRef({ aktiv, an: folgt.an, oeffnen });
  stand.current = { aktiv, an: folgt.an, oeffnen };
  const geladen = laufend !== null;
  const aktivId = aktiv?.id ?? '';
  const fokusId = aktiv ? schrittImFokus(aktiv) ?? '' : '';
  useEffect(() => {
    // Noch nichts geladen (Aufbau, Moduswechsel): der nächste Stand ist wieder ein „erster Blick“.
    if (!geladen) { gesehen.current = null; return; }
    const vorher = gesehen.current;
    gesehen.current = { ablauf: aktivId, schritt: fokusId };
    const a = stand.current.aktiv;
    const s = a?.schritte.find(x => x.id === fokusId);
    const bild = a && s ? schrittBilder(a).find(b => b.id === fokusId) : undefined;
    if (!a || !s || !bild) return;
    const darf = akteDarfFolgen({
      an: stand.current.an, vorher, jetzt: { ablauf: aktivId, schritt: fokusId, zustand: s.zustand, mitZiel: bild.klick?.art === 'buehne', start: a.start },
      sichtbar: document.visibilityState === 'visible', tipptInSeite: tipptInSeite(), jetztMs: Date.now(),
    });
    if (darf) void stand.current.oeffnen(a, bild, true);
  }, [geladen, aktivId, fokusId]);

  // Morgen mit Manni (22.12., A4): steht der Morgen auf „Welt“, läuft das Welt-Briefing auf der Erde (dasselbe Ereignis wie „Starte das Briefing“) —
  // einmal je Eintritt in den Schritt, nie von selbst wieder.
  const weltJetzt = !!aktiv && istMorgenArt(aktiv.art) && fokusId === 'welt';
  useEffect(() => { if (weltJetzt) window.dispatchEvent(new Event(BRIEFING_STARTEN)); }, [weltJetzt, aktivId]);

  // Klarer Bildschirm (19.12. spät): melden, ob eine Leiste steht — sie schwebt dann kompakt über der Eingabe und lässt den Gruß frei.
  const zeigt = !!aktiv || beendet.some(b => b.id !== weg && !!b.ende && Date.now() - Date.parse(b.ende) < bilanzFrist()
    && (!!bilanzBild(b) || (b.zustand === 'fertig' && Date.now() - Date.parse(b.ende) < NUR_VORSCHLAG_MS)));
  useEffect(() => { klarMelden({ ablauf: zeigt }); }, [zeigt]);
  useEffect(() => () => klarMelden({ ablauf: false }), []);
  const klarOffen = useKlarStand().ablaufOffen;

  // Kein Ablauf läuft: der zuletzt beendete zeigt seine Bilanz (nur wenn er eine hat und höchstens 12 Stunden alt) — bis die Person sie schließt.
  // 19.12. (Assists): unter der Bilanz EIN Vorschlag „Als Nächstes“ (Regel lib/ablauf/naechstes.ts, der Server prüft, ob es dort wirklich etwas zu tun
  // gibt) — auch nach Abläufen ohne eigene Bilanz (z. B. Tag starten), dann nur der Vorschlag. Gestartet wird erst per Klick.
  if (!aktiv) {
    const frisch = (b: AblaufMitStand) => b.id !== weg && !!b.ende && Date.now() - Date.parse(b.ende) < bilanzFrist();
    const letzter = beendet.find(b => frisch(b) && bilanzBild(b));
    if (letzter) return <BilanzKarte ablauf={letzter} modus={modus} schliessen={() => setWeg(letzter.id)} />;
    const ohneBilanz = beendet.find(b => frisch(b) && b.zustand === 'fertig' && Date.now() - Date.parse(b.ende!) < NUR_VORSCHLAG_MS);
    return ohneBilanz ? <NurVorschlag key={ohneBilanz.id} ablauf={ohneBilanz} modus={modus} schliessen={() => setWeg(ohneBilanz.id)} /> : null;
  }
  const bilder = schrittBilder(aktiv);
  const f = fortschritt(aktiv);
  const fokus = schrittImFokus(aktiv);
  const akzent = VISION[modus].akzent;
  const ziel = bilder.find(b => b.id === fokus)?.auftrag ?? '';

  const klicken = (b: SchrittBild) => oeffnen(aktiv, b);
  const mitZiel = aktiv.schritte.some(x => !!x.ziel?.seite);

  return (
    <section className="vision-schritte" aria-label={`Ablauf: ${aktiv.titel}`}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <Erklaert erklaerung="manni.schritte" name="Schritte">
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 650, color: FARBE.ink }}>{aktiv.titel}</h2>
        </Erklaert>
        <span style={{ fontSize: 13, color: FARBE.inkDim }}>{f.fertig} von {f.gesamt} erledigt</span>
        {/* Je Gerät abschaltbar — nur bei Abläufen, deren Schritte etwas zum Öffnen haben. */}
        {/* Nur im klaren Bildschirm: die kompakte Leiste aufklappen (oder Maus darüber). */}
        <button type="button" className="klar-ablauf-knopf klar-symbol fassbar" onClick={() => ablaufAufklappen(!klarOffen)} aria-expanded={klarOffen}
          aria-label={klarOffen ? 'Ablauf zuklappen' : 'Ablauf aufklappen'} title={klarOffen ? 'Zuklappen' : 'Alle Schritte zeigen'}>{klarOffen ? '▾' : '▴'}</button>
        {mitZiel && <span style={{ marginLeft: 'auto' }}><Schalter an={folgt.an} onChange={folgt.setzen} erklaerung="manni.akteFolgt">Akte folgt</Schalter></span>}
      </div>
      {/* Ziel dieses Schritts groß (19.12.): was jetzt zu erreichen ist — aus der Anzeige der Art, eigene Worte, nie Text Dritter. */}
      {ziel && (
        <p className="vision-schritt-auftrag" style={{ margin: '0 0 12px', display: 'grid', gap: 2 }}>
          <span className="vision-segment-wort">Ziel dieses Schritts</span>
          <span style={{ fontSize: 20, fontWeight: 600, color: FARBE.ink, lineHeight: 1.3, borderLeft: `3px solid ${akzent}`, paddingLeft: 10 }}>{ziel}</span>
        </p>
      )}
      {/* Die Ergebnisse dieses Schritts als Knöpfe — ein Klick, ohne Modell. Der Zustand gehört zum Schritt (`key`). */}
      <SchrittZuege key={`${aktiv.id}:${aktiv.schritte[aktiv.stelle]?.id ?? 'ende'}`} ablauf={aktiv} modus={modus} uebernehmen={uebernehmen} />
      <ol className="vision-schritte-reihe">
        {bilder.map((b, i) => {
          const farbe = b.ton === 'fertig' || b.ton === 'aktiv' ? akzent : b.ton === 'ja' ? VISION.ja : b.ton === 'fehler' ? VISION.fehler : FARBE.inkLeise;
          const voll = b.ton === 'fertig';
          const inhalt = (
            <>
              <span className="vision-schritt-kreis" data-ton={b.ton} aria-hidden
                style={{ borderColor: farbe, background: voll ? farbe : 'transparent', color: voll ? FARBE.grund : farbe, ['--vision-ton' as string]: farbe }}>{b.zeichen}</span>
              <span style={{ display: 'grid', gap: 2, textAlign: 'left' }}>
                <span style={{ fontSize: 14, color: b.ton === 'leise' ? FARBE.inkDim : FARBE.ink, lineHeight: 1.3 }}>{b.titel}</span>
                {b.zusatz && <span style={{ fontSize: 12, color: b.ton === 'ja' ? VISION.ja : FARBE.inkLeise }}>{b.zusatz}</span>}
              </span>
            </>
          );
          return (
            <li key={b.id} className="vision-schritt" data-licht-ziel={b.id === fokus ? 'an' : undefined} aria-current={b.id === fokus ? 'step' : undefined}>
              {i < bilder.length - 1 && <span className="vision-schritt-linie" aria-hidden style={{ background: b.linieFertig ? akzent : VISION.linie }} />}
              {b.klick
                ? <button type="button" onClick={() => void klicken(b)} aria-label={`${b.vorlesen} — ${b.klick.art === 'freigabe' ? 'zur Freigabe' : 'auf der Bühne öffnen'}`} className="vision-schritt-knopf">{inhalt}</button>
                : <div className="vision-schritt-knopf"><span className="nur-vorleser">{b.vorlesen}</span><span aria-hidden style={{ display: 'contents' }}>{inhalt}</span></div>}
            </li>
          );
        })}
      </ol>
      {meldung && <p role="status" style={{ margin: '8px 0 0', fontSize: 13, color: FARBE.inkDim }}>{meldung}</p>}
    </section>
  );
}

/** Ein Ablauf ohne eigene Bilanz zeigt seinen Vorschlag nur kurz nach dem Abschluss (danach wäre er ein Fremdkörper). */
const NUR_VORSCHLAG_MS = 30 * 60_000;
/** Wie lange die Bilanz des zuletzt beendeten Ablaufs stehen bleibt: im klaren Bildschirm 30 Minuten (Inhaber 20.12.: „er soll immer nur die
 *  wichtigsten Sachen laden“ — eine Bilanz von gestern Abend gehört nicht mehr auf den ruhigen Start), sonst 12 Stunden. */
export const BILANZ_KLAR_MS = 30 * 60_000;
const bilanzFrist = (): number => (typeof document !== 'undefined' && document.documentElement.dataset.visionAnsicht === 'klar' ? BILANZ_KLAR_MS : 12 * 3600_000);

/** Der Vorschlag des Servers für den nächsten Ablauf nach diesem — einmal je Ablauf gefragt; null = keiner (oder nicht geladen). */
function useNaechstes(ablauf: Pick<AblaufMitStand, 'id' | 'zustand'>, modus: 'business' | 'privat'): NaechsterAblauf | null {
  const [n, setN] = useState<NaechsterAblauf | null>(null);
  const id = ablauf.zustand === 'fertig' ? ablauf.id : '';
  useEffect(() => {
    setN(null);
    if (!id) return;
    let lebt = true;
    fetch(`${ablaufAdresse(modus)}&${new URLSearchParams({ id, naechstes: '1' }).toString()}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null)).then((d: { naechstes?: NaechsterAblauf | null } | null) => {
        const x = d?.naechstes;
        if (lebt && x && typeof x.art === 'string' && typeof x.titel === 'string' && x.bereich === modus) setN(x);
      }).catch(() => {});
    return () => { lebt = false; };
  }, [id, modus]);
  return n;
}

/** Der Knopf „Als Nächstes“ — startet über die vorhandene Route (ohne Modell), erst auf den Klick. */
function AlsNaechstes({ n, modus }: { n: NaechsterAblauf; modus: 'business' | 'privat' }) {
  const [meldung, setMeldung] = useState('');
  return (
    <div className="vision-als-naechstes" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
      <span className="vision-segment-wort">Als Nächstes</span>
      <Knopf style={{ minHeight: 44 }} titel="Startet diesen Ablauf — die Schritte stehen dann hier in der Leiste"
        onClick={async () => { setMeldung(''); const r = await ablaufPerKnopf(modus, n.art); if (!r.ok) setMeldung(r.fehler); }}>{n.titel} starten</Knopf>
      <span style={{ fontSize: 13, color: FARBE.inkDim }}>{n.anzahl} {n.anzahl === 1 ? 'Eintrag wartet' : 'Einträge warten'}</span>
      {meldung && <span role="alert" style={{ fontSize: 13, color: BEDEUTUNG_FARBE.achtung }}>{meldung}</span>}
    </div>
  );
}

/** Abschluss ohne Bilanz: nur der Vorschlag — gibt es keinen, steht hier nichts. */
function NurVorschlag({ ablauf, modus, schliessen }: { ablauf: AblaufMitStand; modus: 'business' | 'privat'; schliessen: () => void }) {
  const n = useNaechstes(ablauf, modus);
  if (!n) return null;
  return (
    <section className="vision-schritte vision-bilanz" aria-label={`Abgeschlossen: ${ablauf.titel}`}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 650, color: FARBE.ink }}>{ablauf.titel} · abgeschlossen</h2>
        <button type="button" onClick={schliessen} className="fassbar" aria-label="Hinweis schließen"
          style={{ marginLeft: 'auto', minHeight: 44, padding: '0 12px', border: 0, background: 'transparent', color: FARBE.inkLeise, cursor: 'pointer', font: 'inherit', fontSize: 13 }}>Schließen</button>
      </div>
      <AlsNaechstes n={n} modus={modus} />
    </section>
  );
}

/** Die Bilanz des zuletzt beendeten Ablaufs: Ziel-Zeile, höchstens vier Zahlen, „für morgen“. Zeichnet nur, was der Server abgelegt hat. */
function BilanzKarte({ ablauf, modus, schliessen }: { ablauf: AblaufMitStand; modus: 'business' | 'privat'; schliessen: () => void }) {
  const b = bilanzBild(ablauf);
  const naechstes = useNaechstes(ablauf, modus);
  if (!b) return null;
  const farbe = b.zielErreicht === true ? VISION[modus].akzent : b.zielErreicht === false ? VISION.ja : FARBE.inkDim;
  return (
    <section className="vision-schritte vision-bilanz" aria-label={`Bilanz: ${ablauf.titel}`}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 650, color: FARBE.ink }}>{ablauf.titel} · Bilanz</h2>
        <span style={{ fontSize: 14, fontWeight: 600, color: farbe }}>{b.satz}</span>
        <button type="button" onClick={schliessen} className="fassbar" aria-label="Bilanz schließen"
          style={{ marginLeft: 'auto', minHeight: 44, padding: '0 12px', border: 0, background: 'transparent', color: FARBE.inkLeise, cursor: 'pointer', font: 'inherit', fontSize: 13 }}>Schließen</button>
      </div>
      <div className="vision-bilanz-zahlen">
        {b.zahlen.map(z => (
          <div key={z.wort} className="vision-bilanz-zahl">
            <span className="vision-segment-wort">{z.wort}</span>
            <span style={{ fontSize: 22, fontWeight: 600, color: FARBE.ink, fontVariantNumeric: 'tabular-nums' }}>{z.wert}</span>
          </div>
        ))}
        <div className="vision-bilanz-zahl">
          <span className="vision-segment-wort">Für morgen</span>
          <span style={{ fontSize: 22, fontWeight: 600, color: b.morgen ? VISION.ja : FARBE.inkDim, fontVariantNumeric: 'tabular-nums' }}>{b.morgen}</span>
        </div>
      </div>
      {naechstes && <AlsNaechstes n={naechstes} modus={modus} />}
    </section>
  );
}
