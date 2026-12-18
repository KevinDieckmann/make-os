'use client';

// ─── Vertriebs-Seiten: Kopf „Antwort zuerst“ + laufender Manni-Ablauf (18.12., Paket D2; Daten rein in lib/crm/vertrieb-kopf.ts) ────────────
// Oben auf Power Hour, Deals, Kontakt-Akte und Angebote: EINE große Zahl (`EineZahl`) und höchstens zwei daneben (`Kennzahl`), jede mit „i“
// (Texte lib/erklaerungen/vertrieb.ts). Läuft über /api/manni/ablauf ein Ablauf, der diese Seite betrifft, steht darüber eine ruhige Zeile im
// Akzent der Stimmung („Manni führt …“). Reine Darstellung — gerechnet wird nichts hier, gelesen nur über `useAblauf` (der Server filtert).

import type { ReactNode } from 'react';
import { FARBE as C, TYP, AKZENT, ECKE, ABSTAND, toenung } from '@/lib/make-one/design';
import { Karte, EineZahl, Kennzahl, LEUCHT } from '../ui';
import { useAblauf } from '../manni/useAblauf';
import { ablaufAufSeite, ablaufSatz, type AblaufAufSeite, type KachelTon, type VertriebKopfDaten, type VertriebSeite } from '@/lib/crm/vertrieb-kopf';
import { vertriebKopfErklaerung } from '@/lib/erklaerungen/vertrieb';

const TON: Record<KachelTon, string> = { gut: LEUCHT.gut, achtung: LEUCHT.achtung, kritisch: LEUCHT.kritisch };

/** Der laufende Ablauf (Business — Vertrieb gibt es nur dort), sofern er diese Seite bzw. diesen Datensatz betrifft. */
export function useVertriebAblauf(seite: VertriebSeite, kennung?: string | null): AblaufAufSeite | null {
  const { aktiv } = useAblauf('business');
  return ablaufAufSeite(aktiv, seite, kennung);
}

/** Ein Punkt im Akzent der Stimmung (Variable — darum kein `Punkt`, der Hex-Alpha anhängt). */
function Licht({ groesse }: { groesse: number }) {
  return <span aria-hidden style={{ width: groesse, height: groesse, borderRadius: '50%', background: AKZENT, boxShadow: `0 0 8px ${toenung(AKZENT, 40)}`, flex: '0 0 auto', display: 'inline-block' }} />;
}

/** Die dezente Zeile „Manni führt …“ — Punkt im Akzent, getönte Glasfläche, nie rot. */
export function AblaufZeile({ ablauf }: { ablauf: AblaufAufSeite }) {
  return (
    <div role="status" className="ui-ablauf-zeile" style={{ display: 'flex', alignItems: 'center', gap: ABSTAND.s, minHeight: 44, padding: `${ABSTAND.s}px ${ABSTAND.m}px`, borderRadius: ECKE.flach,
      background: toenung(AKZENT, 10), border: `1px solid ${toenung(AKZENT, 35)}`, fontSize: TYP.bedien, color: C.ink }}>
      <Licht groesse={8} />
      <span style={{ color: C.inkDim }}>Manni führt</span>
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{ablaufSatz(ablauf)}</span>
    </div>
  );
}

/** Klasse für den Datensatz, den der Ablauf gerade zeigt: ruhiger Rahmen im Akzent (app/globals.css `.vision-hervor`, „weniger Bewegung“ ohne Puls). */
export const ABLAUF_HERVOR = 'vision-hervor';

/** Kleines Schild „gerade dran“ an der hervorgehobenen Karte. */
export function GeradeDran() {
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: ABSTAND.xs, fontSize: TYP.bedien, color: AKZENT }}><Licht groesse={7} />Manni · gerade dran</span>;
}

/** Der Kopf: große Zahl + bis zu zwei Zahlen daneben, optional die Ablauf-Zeile darüber und eine Aktion darunter. */
export function VertriebKopf({ daten, ablauf, aktion, i = 0 }: { daten: VertriebKopfDaten; ablauf?: AblaufAufSeite | null; aktion?: ReactNode; i?: number }) {
  const h = daten.haupt;
  return (
    <Karte i={i} className="ui-vertrieb-kopf">
      <div style={{ display: 'grid', gap: ABSTAND.l }}>
        {ablauf && <AblaufZeile ablauf={ablauf} />}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${ABSTAND.l}px ${ABSTAND.xl}px`, alignItems: 'flex-end' }}>
          <div style={{ flex: '2 1 260px', minWidth: 0 }}>
            <EineZahl wort={h.wort} wert={h.wert} unter={h.unter} ton={h.ton ? TON[h.ton] : undefined} erklaerung={vertriebKopfErklaerung(h.id)} />
          </div>
          {daten.neben.length > 0 && (
            <div style={{ flex: '1 1 300px', minWidth: 0, display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, 140px), 1fr))`, gap: ABSTAND.m }}>
              {daten.neben.map(k => <Kennzahl key={k.id} klein label={k.wort} wert={k.wert} unter={k.unter} ton={k.ton ? TON[k.ton] : undefined} erklaerung={vertriebKopfErklaerung(k.id)} />)}
            </div>
          )}
        </div>
        {aktion}
      </div>
    </Karte>
  );
}
