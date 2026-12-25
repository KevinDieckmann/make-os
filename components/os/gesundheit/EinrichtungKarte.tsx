'use client';

// ─── Gesundheit einrichten — die Karte oben unter Gesundheit › Heute (25.12.) ──────────────────────────────────────────────────────────────────
// Antwort zuerst: ein Ring „x von y Grundschritten“, daneben der nächste Schritt; darunter alle Einstellungen in fünf Gruppen als Zeilen mit Stand
// (Punkt grün = steht, leer = offen, Schloss = braucht erst die Einwilligung). Jede Zeile führt zur Seite, auf der sie eingestellt wird.
// „Mit Manni einrichten“ (nur mit Einwilligung (b)) startet den Ablauf `gesundheit-einrichten` und öffnet Manni — eingetragen wird erst mit dem Ja.
// Die Karte rechnet nichts: Lage und Texte kommen vom Server (GET /api/gesundheit/einrichtung, nur die eigene Person). Steht alles, schrumpft sie
// auf eine Zeile. Nur in der EIGENEN Ansicht eingebunden.

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Ring, Knopf, LEUCHT, Hinweis } from '../ui';
import { EINRICHTUNG_GRUPPEN, type EinrichtungGruppe, type EinrichtungLage, type EinrichtungSchritt } from '@/lib/gesundheit/einrichtung';
import { ablaufPerKnopf } from '../manni/entscheiden';
import { MANNI_FRAGEN_EREIGNIS } from '@/lib/manni/crm-bezug';

const GRUPPEN = Object.keys(EINRICHTUNG_GRUPPEN) as EinrichtungGruppe[];

function Zeichen({ s }: { s: EinrichtungSchritt }) {
  const fertig = s.status === 'fertig';
  const grau = s.status === 'gesperrt' || s.status === 'entfaellt';
  return (
    <span aria-hidden style={{
      width: 18, height: 18, borderRadius: 9, flex: '0 0 18px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: fertig ? `${LEUCHT.gut}26` : 'transparent', border: `1.5px solid ${fertig ? LEUCHT.gut : grau ? C.linie : C.inkLeise}`,
      color: fertig ? LEUCHT.gut : C.inkLeise, fontSize: 11, lineHeight: 1,
    }}>{fertig ? '✓' : s.status === 'gesperrt' ? '·' : ''}</span>
  );
}

function SchrittZeile({ s, naechster }: { s: EinrichtungSchritt; naechster: boolean }) {
  const leise = s.status === 'gesperrt' || s.status === 'entfaellt';
  return (
    <li style={{ minWidth: 0 }}>
      <Link href={s.weg} style={{
        display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, minHeight: 44, padding: '6px 10px', borderRadius: 10, textDecoration: 'none',
        background: naechster ? `${LEUCHT.gut}12` : 'transparent', opacity: leise ? 0.55 : 1,
      }}>
        <Zeichen s={s} />
        <span style={{ flex: '1 1 auto', minWidth: 0, color: C.ink, fontSize: TYP.bedien, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {s.titel}{s.optional && <span style={{ color: C.inkLeise }}> · zusätzlich</span>}
        </span>
        <span style={{ flex: '0 0 auto', color: s.status === 'fertig' ? LEUCHT.gut : C.inkLeise, fontSize: 13, whiteSpace: 'nowrap' }}>
          {s.status === 'gesperrt' ? 'nach der Einwilligung' : s.befund}
        </span>
      </Link>
    </li>
  );
}

export function EinrichtungKarte({ i = 0 }: { i?: number }) {
  const [lage, setLage] = useState<EinrichtungLage | null>(null);
  const [offen, setOffen] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const laden = useCallback(() => {
    fetch('/api/gesundheit/einrichtung', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(d => { if (d?.ok) setLage(d as EinrichtungLage); }).catch(() => undefined);
  }, []);
  useEffect(() => {
    laden();
    // Nach einem Ja auf eine Karte bzw. einem Schritt in der Leiste neu lesen (vorhandene Signale, kein Abfrage-Takt).
    const neu = () => laden();
    window.addEventListener('make-mission-neu', neu);
    window.addEventListener('focus', neu);
    return () => { window.removeEventListener('make-mission-neu', neu); window.removeEventListener('focus', neu); };
  }, [laden]);
  if (!lage) return null;

  const alles = lage.fertig === lage.gesamt;
  const naechster = lage.schritte.find(s => s.id === lage.naechster) ?? null;
  const mitManni = async () => {
    setMeldung(null);
    const r = await ablaufPerKnopf('privat', 'gesundheit-einrichten');
    if (!r.ok) { setMeldung(r.fehler ?? 'Nicht gestartet.'); return; }
    window.dispatchEvent(new CustomEvent(MANNI_FRAGEN_EREIGNIS, { detail: { ziel: 'zoe', text: 'Lass uns meinen Bereich Gesundheit zusammen einrichten — fang mit dem ersten offenen Schritt an.' } }));
    setMeldung(r.meldung ?? 'Gestartet — die Schritte stehen in der Schritt-Leiste.');
  };

  if (alles && !offen) {
    return (
      <Karte i={i} flach>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <Zeichen s={{ status: 'fertig' } as EinrichtungSchritt} />
          <span style={{ flex: '1 1 auto', minWidth: 0, color: C.ink, fontSize: TYP.bedien }}>
            Gesundheit eingerichtet<span style={{ color: C.inkLeise }}> · {lage.extraFertig} von {lage.extraGesamt} zusätzlichen</span>
          </span>
          <Knopf leise onClick={() => setOffen(true)}>Alle Einstellungen</Knopf>
        </div>
      </Karte>
    );
  }

  return (
    <Karte i={i}>
      <Ueberschrift erklaerung="gesundheit.einrichtung" rechts={alles ? <Knopf leise onClick={() => setOffen(false)}>Einklappen</Knopf> : undefined}>Gesundheit einrichten</Ueberschrift>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 20, minWidth: 0 }}>
        <Ring wert={String(lage.fertig)} einheit={`/${lage.gesamt}`} label="Grundschritte" farbe={LEUCHT.gut} anteil={lage.gesamt ? lage.fertig / lage.gesamt : 0} groesse="klein" />
        <div style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ color: C.inkLeise, fontSize: 13 }}>{naechster ? 'Als Nächstes' : 'Alles Wichtige steht'}</span>
          <span style={{ color: C.ink, fontSize: 17, fontWeight: 600 }}>{naechster ? naechster.titel : `${lage.extraFertig} von ${lage.extraGesamt} zusätzlichen Einstellungen`}</span>
          {naechster && <span style={{ color: C.inkLeise, fontSize: 13 }}>{naechster.warum}</span>}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {lage.manni
            ? <Knopf haupt onClick={mitManni}>Mit Manni einrichten</Knopf>
            : naechster && <Knopf haupt href={naechster.weg}>Jetzt einstellen</Knopf>}
        </div>
      </div>
      {!lage.manni && <div style={{ marginTop: 12 }}><Hinweis art="info" titel="Selbst einrichten oder mit Manni">Gemeinsam mit Manni geht es, sobald du „An die KI geben“ erlaubt hast (Einstellungen › Datenschutz › Gesundheit). Bis dahin führt jede Zeile zur passenden Seite.</Hinweis></div>}
      {meldung && <p style={{ margin: '10px 0 0', color: C.inkLeise, fontSize: 13 }}>{meldung}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '14px 24px', marginTop: 16 }}>
        {GRUPPEN.map(g => {
          const zeilen = lage.schritte.filter(s => s.gruppe === g);
          if (!zeilen.length) return null;
          const fertig = zeilen.filter(s => s.status === 'fertig').length;
          return (
            <section key={g} style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: C.inkLeise, fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase', margin: '0 10px 4px' }}>
                <span>{EINRICHTUNG_GRUPPEN[g]}</span><span>{fertig}/{zeilen.length}</span>
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
                {zeilen.map(s => <SchrittZeile key={s.id} s={s} naechster={s.id === lage.naechster} />)}
              </ul>
            </section>
          );
        })}
      </div>
    </Karte>
  );
}
