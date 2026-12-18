'use client';

// ─── Antwort zuerst: der Kopf einer Seite im Vision-Stil (18.12.; Daten rein in lib/make-one/antwort-kopf.ts) ─────────────────────────────
// EINE große Zahl (`EineZahl`, Stufe „Halo“), höchstens zwei Zahlen daneben (`Kennzahl`), darunter höchstens drei Handgriffe als ruhige Zeilen
// (Punkt in der Bedeutung bzw. im Akzent der Stimmung, Ziel ≥ 44 px) — der Rest nur gezählt. Jede Zahl trägt ihr „i“ (Texte lib/erklaerungen).
// Reine Darstellung: gerechnet wird in lib/<bereich>/antwort-kopf.ts, gelesen nur, was die Seite schon lädt (der Server filtert).

import Link from 'next/link';
import type { ReactNode } from 'react';
import { FARBE as C, TYP, AKZENT, ECKE, ABSTAND, ZIEL, BEWEGUNG, LEUCHT, toenung } from '@/lib/make-one/design';
import { Karte, EineZahl, Kennzahl } from './flaechen';
import type { ErklaerAbschnitt } from '@/lib/erklaerungen/typen';
import type { AntwortKopfDaten, AntwortTon } from '@/lib/make-one/antwort-kopf';

const TON: Record<AntwortTon, string> = { gut: LEUCHT.gut, achtung: LEUCHT.achtung, kritisch: LEUCHT.kritisch };

/** Ein Punkt in der Bedeutung — ohne Bedeutung im Akzent der Stimmung (Variable, darum `toenung` statt Hex-Alpha). */
function Licht({ ton }: { ton?: AntwortTon }) {
  const f = ton ? TON[ton] : AKZENT;
  return <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: f, boxShadow: `0 0 8px ${toenung(f, 40)}`, flex: '0 0 auto', display: 'inline-block' }} />;
}

export function AntwortKopf({ daten, erklaerung, oben, aktion, i = 0, label = 'Antwort zuerst' }: {
  daten: AntwortKopfDaten;
  /** Die Abschnitte für das „i“ einer Zahl (nach ihrer Kennung). */
  erklaerung?: (id: string) => ErklaerAbschnitt[] | undefined;
  /** Optional eine Zeile darüber (z. B. ein laufender Ablauf). */
  oben?: ReactNode;
  /** Optional die eine Hauptaktion darunter. */
  aktion?: ReactNode;
  i?: number;
  label?: string;
}) {
  const h = daten.haupt;
  return (
    <Karte i={i} className="ui-antwort-kopf" ariaLabel={label}>
      <div style={{ display: 'grid', gap: ABSTAND.l }}>
        {oben}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${ABSTAND.l}px ${ABSTAND.xl}px`, alignItems: 'flex-end' }}>
          <div style={{ flex: '2 1 260px', minWidth: 0 }}>
            <EineZahl wort={h.wort} wert={h.wert} unter={h.unter} ton={h.ton ? TON[h.ton] : undefined} erklaerung={erklaerung?.(h.id)} />
          </div>
          {daten.neben.length > 0 && (
            <div style={{ flex: '1 1 300px', minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: ABSTAND.m }}>
              {daten.neben.map(k => <Kennzahl key={k.id} klein label={k.wort} wert={k.wert} unter={k.unter} ton={k.ton ? TON[k.ton] : undefined} erklaerung={erklaerung?.(k.id)} />)}
            </div>
          )}
        </div>
        {daten.handgriffe.length > 0 && (
          <ul aria-label="Als Nächstes" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: ABSTAND.xs }}>
            {daten.handgriffe.map(g => (
              <li key={g.id}>
                <Link href={g.href} className="ui-handgriff fassbar" style={{ display: 'flex', alignItems: 'center', gap: ABSTAND.s, minHeight: ZIEL.handy, padding: `${ABSTAND.xs}px ${ABSTAND.m}px`,
                  borderRadius: ECKE.flach, background: toenung(g.ton ? TON[g.ton] : AKZENT, 8), border: `1px solid ${toenung(g.ton ? TON[g.ton] : AKZENT, 22)}`,
                  color: C.ink, fontSize: TYP.bedien + 1, textDecoration: 'none', transition: `background ${BEWEGUNG.kurz} ${BEWEGUNG.kurve}` }}>
                  <Licht ton={g.ton} />
                  <span style={{ minWidth: 0, flex: 1 }}>{g.text}</span>
                  <span aria-hidden style={{ color: C.inkDim }}>›</span>
                </Link>
              </li>
            ))}
            {daten.mehr > 0 && <li style={{ fontSize: TYP.bedien, color: C.inkDim, padding: `${ABSTAND.xs}px ${ABSTAND.m}px` }}>und {daten.mehr} weitere darunter</li>}
          </ul>
        )}
        {aktion}
      </div>
    </Karte>
  );
}
